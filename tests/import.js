// Run from the project root with JavaScriptCore: jsc tests/import.js
// Simulate the page, worker and remote services without uploading a game.
var window = globalThis;
var location = { pathname: "/analysis/game/live/123456789/analysis" };
var importScripts = () => {};
var addEventListener = () => {};
var MutationObserver = class {};
var setInterval = () => {};
var clearTimeout = () => {};
var scheduled;
var setTimeout = callback => { scheduled = callback; };
var AbortSignal = { timeout() {} };
var URLSearchParams = class { constructor(fields) { Object.assign(this, fields); } };
var analyze, status;
function addListener() {}
const attempts = [];
const archive = "1. e4 e5 2. Nf3 Nc6 1-0";
const sender = { url: "https://www.chess.com" + location.pathname, tab: { id: 1 } };
function move(textContent, ply, icon) {
  return {
    textContent,
    getAttribute: key => key === "data-ply" ? String(ply) : null,
    querySelector: key => key === "[data-figurine]" && icon ? { getAttribute: () => icon } : null
  };
}
var document = {
  querySelector: () => null,
  querySelectorAll: selector => selector.includes("data-ply")
    ? [move("e4", 1), move("e5", 2), move("f3", 3, "N"), move("Nc6", 4)]
    : [{ textContent: "player" }]
};
var chrome = {
  storage: { local: { setAccessLevel: async () => {}, get: async () => ({ lichessAccount: { accessToken: "mock" } }) } },
  alarms: { onAlarm: { addListener } },
  runtime: {
    onMessage: { addListener },
    async sendMessage(message) {
      if (message.type === "GET_CACHED_REPORT") return { ok: true };
      if (message.type === "FETCH_CHESSCOM_PGN") return { ok: true, pgn: archive };
      attempts.push(message.pgn);
      if (attempts.length === 1) return { ok: true, ...await importChesscomGame(message, sender) };
      return { ok: true, status: "PENDING" };
    }
  }
};
var fetch = async () => ({
  ok: false, status: 400,
  json: async () => ({ error: { pgn: ["Invalid PGN"] } })
});
function check(value, label) {
  if (!value) throw new Error(label);
  print("PASS " + label);
}
load("src/background/service-worker.js");
load("src/content/chesscom/pgn-extractor.js");
window.__C2L.panel = {
  mount(_, handlers) { analyze = handlers.onAnalyze; },
  showMessage(text) { status = text; },
  setLichessUrl() {}
};
load("src/content/chesscom/observer.js");
(async () => {
  check(c2lSanFromMoveNode(move("♘f3?!")) === "Nf3", "figurine and annotation");
  check(c2lSanFromMoveNode(move("0-0+")) === "O-O+", "castling");
  check(c2lSanFromMoveNode(move("e4 0:31")) === "", "reject clock");
  await scheduled();
  await analyze();
  check(attempts[0].includes("2. Nf3 Nc6"), "preserve piece icon");
  check(attempts.length === 2 && attempts[1] === archive, "retry once with archive");
  check(status.includes("Checking Lichess"), "pending after retry");
  // The fake timer holds the latest scheduled callback. Drop the worker push
  // and let the panel discover the completed report in local storage.
  let recovered;
  window.__C2L.panel.showReport = report => { recovered = report; };
  chrome.runtime.sendMessage = async () => ({ ok: true, report: { lichessGameId: "abcdefgh" } });
  await scheduled();
  check(recovered?.lichessGameId === "abcdefgh", "recover missed report notification");
  chrome.runtime.sendMessage = async message => message.type === "FETCH_CHESSCOM_PGN"
    ? { ok: true, pgn: attempts[0] } : { ok: true, status: "INVALID_PGN" };
  await analyze();
  check(status.includes("No alternative PGN"), "skip identical archive");
  const calls = [];
  chrome.runtime.sendMessage = async message => {
    calls.push(message.type);
    return { ok: true, status: "NOT_CONNECTED" };
  };
  await analyze();
  check(calls.join(",") === "ANALYZE_CHESSCOM_GAME,CONNECT_LICHESS" && status.includes("Connected"),
    "sign in from board and wait for explicit submission");
  location.pathname = "/game/live/123";
  window.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  document.querySelector = selector => selector.includes(".game-result")
    ? { textContent: "*", getClientRects: () => [{}] } : null;
  check((await window.__C2L.extractFinishedGame()).status === "IN_PROGRESS", "unfinished result cannot trigger review");
})().catch(error => { print(error, error.stack); quit(1); });
