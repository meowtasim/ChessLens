// Run with jsc tests/overlay.js. Fake SVG elements record the drawing commands.
var window = globalThis;
var document = {
  createElementNS(_, tag) {
    return { tag, setAttribute(name, value) { this[name] = value; } };
  }
};
load("src/content/chesscom/review.js");
const review = window.__C2L.review;
const svg = {
  style: {}, children: [],
  append(child) { this.children.push(child); },
  replaceChildren() { this.children = []; },
  get childElementCount() { return this.children.length; }
};
const board = {
  matches: () => false, closest: () => null,
  getBoundingClientRect: () => ({ left: 20, top: 40, width: 560, height: 560 })
};
function check(value, name) {
  if (!value) throw Error(name);
  print("PASS " + name);
}
for (const [move, ply, expected] of [
  ["1… e5", 2, "e5"], ["Nxf6+", 7, "f6"], ["exd8=Q#", 43, "d8"],
  ["O-O", 9, "g1"], ["0-0-0+", 18, "c8"], ["Black", 4, undefined]
]) check(review.destination(move, ply) === expected, move);
const mark = { best: "c7c5", square: "e5", symbol: "??", color: "#ff6262" };
review.drawOverlay(svg, board, mark);
const [arrow, badge, text] = svg.children;
check(arrow.tag === "path" && !arrow.stroke && arrow["fill-opacity"] < 1, "borderless translucent arrow");
check(badge.cx > 4.5 && badge.cy < 3.5 && text.textContent === "??", "badge at upper right");
board.matches = () => true;
review.drawOverlay(svg, board, { ...mark, best: null });
check(svg.childElementCount === 2 && svg.children[0].cx > 3.5 && svg.children[0].cx < 4 &&
  svg.children[0].cy < 4.5, "flipped badge without recommendation");
review.drawOverlay(svg, board, { ...mark, square: "a1" });
check(svg.children[1].cx + .215 <= 8 && svg.children[1].cy >= .215, "corner stays visible");
