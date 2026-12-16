// Run from the project root with jsc tests/sync.js. No network or browser required.
var importScripts = () => {};
var AbortSignal = { timeout() {} };
var URL = class { constructor(url) { this.origin = url.split("/").slice(0, 3).join("/"); } };
var URLSearchParams = class {};
var setTimeout = callback => callback();
const store = { lichessAccount: { accessToken: "fixture" } };
const storage = {
  setAccessLevel: async () => {},
  get: async key => ({ [key]: store[key] }),
  set: async values => Object.assign(store, values)
};
const listener = { addListener() {} };
const messages = [];
var chrome = {
  storage: { local: storage, session: storage },
  runtime: { onMessage: listener },
  alarms: { onAlarm: listener, create: async () => {}, clear: async () => {} },
  tabs: {
    create: async () => ({ id: 99 }),
    sendMessage: async (id, message) => messages.push({ id, ...message })
  }
};
let imports = 0;
let exportsRead = 0;
let completed = true;
var fetch = async (url, options) => {
  if (options.method === "POST") {
    imports++;
    return { ok: true, json: async () => ({ id: "abcdefgh", url: "https://lichess.org/abcdefgh" }) };
  }
  if (options.cache !== "no-store") throw Error("stale export possible");
  exportsRead++;
  const data = completed && exportsRead > 1 ? { analysis: [{ eval: 0 }, { mate: 2, best: "c7c5", judgment: {name: "Mistake"} }] } : {};
  return { ok: true, status: 200, json: async () => data };
};
load("src/background/service-worker.js");
function check(ok, label) {
  if (!ok) throw Error(label);
  print("PASS " + label);
}
async function analyze(tab) {
  await analyzeChesscomGame({ chesscomGameId: "123", playerColor: "white", pgn: "1. e4 e5 *" },
    { url: "https://www.chess.com/game/live/123", tab: { id: tab } });
  for (let i = 0; activePolls.size && i < 500; i++) await Promise.resolve();
  check(!activePolls.size, "polling stopped");
  return messages.pop();
}
(async () => {
  const normalFetch = fetch;
  fetch = async url => {
    check(url === "https://api.chess.com/pub/player/rook123", "public profile URL");
    return { ok: true, json: async () => ({ avatar: "https://images.chesscomfiles.com/photo.png" }) };
  };
  const profile = await handleMessage({type:"FETCH_CHESSCOM_AVATAR", username:"Rook123"}, {url:"https://www.chess.com/game/live/123"});
  check(profile.avatar.endsWith("photo.png"), "avatar fallback");
  fetch = normalFetch;
  const first = await analyze(1);
  check(first.type === "CHESSCOM_REPORT_READY" && exportsRead === 2, "import polls without a button notification");
  check(store.cache_123.evals[0].eval === 0 && first.report.white === null, "cache evaluations without player statistics");
  check(first.report.keyMistakes[0].best === "c7c5", "keep engine move");
  delete store.cache_123.keyMistakes[0].best;
  const upgraded = await getCachedReport({chesscomGameId:"123"}, {url:"https://www.chess.com/game/live/123"});
  check(upgraded.report.keyMistakes[0].best === "c7c5" && imports === 1, "upgrade old report without import");
  delete store.cache_123;
  completed = false;
  check((await analyze(2)).type === "CHESSCOM_REPORT_TIMEOUT", "bounded wait for absent analysis");
  completed = true;
  const retry = await analyze(3);
  check(retry.type === "CHESSCOM_REPORT_READY" && retry.id === 3 && imports === 1, "retry existing game in current tab without another import");
})().catch(error => { print(error, error.stack); quit(1); });
