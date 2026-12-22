// jsc tests/finished-game.js
var window = globalThis;
var location = { pathname: "/game/190402315526" };
let result, modal, reads = 0, mounts = 0, timer, notify, running;
function visible(textContent) { return { textContent, getClientRects: () => [{}] }; }
var document = {
  body: {},
  querySelector: selector => selector.includes("clock") && running ? visible("") : null,
  querySelectorAll(selector) {
    if (selector.includes("game-over")) return modal ? [modal] : [];
    if (selector.includes("game-result")) return result ? [result] : [];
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
var chrome = { runtime: { onMessage: { addListener() {} }, sendMessage: async () => ({ok:true}) } };
load("src/content/chesscom/pgn-extractor.js");
window.__C2L.panel = { mount() { mounts++; }, remove() {} };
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
