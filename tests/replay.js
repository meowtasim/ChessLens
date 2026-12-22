// jsc tests/replay.js
var window = globalThis;
let selected = 0, callback, timer, listener, seen;
var MutationObserver = class { constructor(fn) { callback = fn; } observe() {} disconnect() {} };
var setTimeout = fn => { timer = fn; };
var clearTimeout = () => {};
const nodes = ["e4","e5","Nf3","Nc6","Bb5","a6"].map((san, i) => ({
  dataset: { ply: String(i + 1), san }, matches: () => selected === i + 1,
  closest: () => null, getClientRects: () => [{}], querySelector: () => null,
  getAttribute: () => null
}));
var document = {
  body: {}, querySelectorAll: selector => selector.includes("[data-ply]") ? nodes : [],
  addEventListener(_,fn) { listener = fn; }, removeEventListener() { listener = null; }
};
load("src/content/chesscom/review.js");
const review = window.__C2L.review;
function check(value, label) { if (!value) throw Error(label); print("PASS " + label); }
const stop = review.followReplay(ply => seen = ply, () => 2);
listener({ key:"ArrowRight" }); timer();
check(seen === 3, "arrow fallback with no selection marker");
listener({ key:"ArrowLeft" }); selected = 5; timer();
check(seen === 5, "native position wins over an arrow estimate");
selected = 2;
callback([{type:"childList"}]); timer();
check(seen === 2, "native move click updates panel");
timer = null;
listener({ key:"ArrowLeft", target: {closest: () => true} });
check(timer === null, "typing does not navigate");
stop();
check(!listener, "replay listener detached");
nodes[1].dataset.classification = "brilliant";
const data = { moves: nodes.map(n=>n.dataset.san), opening:{ply:2}, evals:[30,50,40,60,0,50].map(value=>({eval:value})),
  keyMistakes:[{ply:5,severity:"Blunder"}] };
const ranked = review.classify(data).map(m => m.severity).join(",");
check(ranked === "Book,Brilliant,Excellent,Good,Blunder", "source labels and estimates with unclassified moves left out");
