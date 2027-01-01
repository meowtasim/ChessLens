// JavaScriptCore fixture for reversed boards, conflicting position labels and dialogs.
var window = globalThis;
let reverse = true, colorLabels = false, dialog;
const card = name => ({querySelector: sel => sel.includes("username") ? {textContent:name} : null});
const board = {
  matches: selector => reverse && selector.includes("[orientation=black]"),
  closest: () => null, getBoundingClientRect: () => ({left:40,top:30,right:540,bottom:530})
};
var getComputedStyle = () => ({visibility:"visible"});
var document = {
  querySelector(selector) {
    if (selector.includes("wc-chess-board")) return board;
    if (colorLabels && selector.includes(".player-white")) return card("Alba");
    if (colorLabels && selector.includes(".player-black")) return card("Onyx");
    if (selector.includes("#player-bottom")) return card("Onyx");
    if (selector.includes("#player-top")) return card("Alba");
    return null;
  },
  querySelectorAll: s => s.includes("[role=dialog]") && dialog ? [dialog] : []
};
load("src/content/chesscom/review.js");
load("src/content/chesscom/pgn-extractor.js");
const review = window.__C2L.review;
function check(value, label) { if (!value) throw Error(label); print("PASS " + label); }
const name = side => review.player(side, {playerColor:"white"}).display;
check(c2lPlayerColor() === "black", "orientation attribute matches arrow direction");
check(name("white")==="Alba" && name("black")==="Onyx", "bottom player is Black on a rotated board");
colorLabels = true;
reverse = false;
check(name("white")==="Alba" && name("black")==="Onyx", "explicit color takes precedence over top and bottom");
check(review.player("black", {pgn:'[Black "Eclipse"]'}).display === "Eclipse", "PGN has priority");
dialog = { closest: () => null, getClientRects: () => [{}],
  getBoundingClientRect: () => ({left:70,right:380,top:50,bottom:300,width:310,height:250}) };
check(review.obscured(), "dialog covering board suppresses arrows");
dialog.getBoundingClientRect = () => ({left:550,right:800,top:40,bottom:200,width:250,height:160});
check(!review.obscured(), "sidebar dialog outside board leaves replay available");
