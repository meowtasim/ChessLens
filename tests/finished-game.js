// jsc tests/finished-game.js
var window = globalThis;
var location = { pathname: "/game/190402315526" };
let exportGame, saved, receive, result, modal, reads = 0, mounts = 0, timer, notify, running;
function visible(textContent) { return { textContent, getClientRects: () => [{}] }; }
var document = {
  body: {},
  querySelector: selector => selector.includes("clock") && running ? visible("") : null,
  querySelectorAll(selector) {
    if (selector.includes("game-over-modal")) return modal ? [modal] : [];
    if (selector.includes("game-result")) return result ? [result] : [];
    if (selector.includes("clock")) return running ? [visible("")] : [];
    if (selector.includes("href")) return [];
    reads++;
    return [];
  }
};
var getComputedStyle = () => ({display:"block", visibility:"visible"});
var setTimeout = fn => { timer = fn; return 1; };
var clearTimeout = () => {};
var setInterval = () => {};
var addEventListener = () => {};
var MutationObserver = class { constructor(fn) { notify = fn; } observe() {} };
var chrome = { runtime: { onMessage: { addListener(fn) { receive = fn; } }, sendMessage: async () => ({ok:true}) } };
load("src/content/chesscom/pgn-extractor.js");
window.__C2L.panel = { mount(_, handlers) { mounts++; exportGame = handlers.onExport; }, remove() {} };
load("src/content/chesscom/observer.js");
function check(value, label) { if (!value) throw Error(label); print("PASS " + label); }
timer();
check(!mounts && !reads, "no moves or panel during a game");
result = visible("*");
notify(); timer();
check(!mounts, "unfinished marker ignored");
result = visible("1–0");
notify(); notify(); timer();
check(mounts === 1 && !reads, "result on short route mounts once without waiting for PGN");
result = null;
check(window.__C2L.reviewContext().result === "1-0", "dismissed result remembered on same page");
location.pathname = "/game/190402315527";
notify(); timer();
check(mounts === 1, "new game resets completion");
modal = visible("Game over");
notify(); timer();
check(mounts === 2, "game-over modal mounts the review");
location.pathname = "/game/daily/123";
notify(); timer();
check(mounts === 2, "stale game-over modal ignored");
modal = null;
result = visible("½–½");
running = true;
notify(); timer();
check(mounts === 2, "running clock prevents review");
running = false;
notify(); timer();
check(mounts === 3, "draw result detected on daily route");
running = true;
notify(); timer();
check(window.__C2L.reviewContext().running, "clock restart invalidates completion");
running = false;
location.pathname = "/game/191156442014";
result = null;
let link = { ...visible("Review"), pathname: "/analysis/game/live/123/review" };
document.querySelectorAll = selector => {
  if (selector.includes("analysis/game")) return [link];
  if (selector.includes("user-tagline")) return [{ textContent: "test" }];
  return [];
};
notify(); timer();
check(mounts === 3, "link to another game ignored");
link.pathname = "/analysis/game/live/191156442014/review";
notify(); timer();
check(mounts === 4, "game-specific review link on the board");
location.pathname = "/game/live/2222";
notify(); timer();
let archived = '[Result "*"]';
chrome.runtime.sendMessage = async msg => ({ ok: true, pgn: archived });
window.__C2L.panel.reveal = () => false;
const show = () => new Promise(resolve => receive({type:"SHOW_REVIEW"}, {}, resolve));
(async () => {
  check((await show()).error && mounts === 4, "no review for unfinished PGN");
  archived = '[Result "0-1"]\n\n1. e4 e5 0-1';
  check((await show()).ok && mounts === 5, "toolbar recovers completed game from archive");
  check((await window.__C2L.extractFinishedGame()).pgn === archived, "verified archive reused");
  check((await show()).ok && mounts === 6, "toolbar restores dismissed panel");
  globalThis.Blob = class { constructor([value]) { this.value = value; } };
  globalThis.URL = { createObjectURL: blob => blob.value };
  document.createElement = () => ({ click() { saved = this; } });
  chrome.runtime.sendMessage = async () => { throw Error("unexpected network request"); };
  await exportGame({});
  check(saved?.href === archived && saved.download === "chess-2222.pgn", "local PGN download without sign-in");
})().catch(error => { print(error); quit(1); });
