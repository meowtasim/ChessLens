// Run with jsc tests/navigation.js
var window = globalThis;
let nodes = [], controls = [], clicked;
var document = {
  querySelectorAll(selector) {
    if (selector.startsWith("button")) return controls.filter(button => selector.includes(button.label));
    return nodes.filter(node => selector.includes(node.selector));
  }
};
load("src/content/chesscom/review.js");
const review = window.__C2L.review;
const report = { moves: ["e4", "e5", "Nf3"], evals: [{}, {}, {}] };
function node(i, dataset, selector) {
  return {
    selector, dataset, getClientRects: () => [{}], querySelector: () => null,
    closest: () => null, matches: () => false, getAttribute: () => null,
    click: () => { clicked = i; }
  };
}
function check(expected, label) {
  if (clicked !== expected) throw Error(label + " got " + clicked);
  print("PASS " + label);
  clicked = undefined;
}
nodes = report.moves.map((san, i) => node(i, { node: "0-" + i, san }, "[data-node]"));
nodes.splice(1, 0, node(99, { node: "1-0" }, "[data-node]"));
review.navigate(report, 2);
check(1, "data-node excludes variation");
for (const offset of [0, 1]) {
  nodes = report.moves.map((san, i) => node(i, { ply: String(i + offset), san }, "[data-ply]"));
  review.navigate(report, 3);
  check(2, "data-ply offset " + offset);
}
nodes[1].dataset.san = "c5";
if (review.navigate(report, 2)) throw Error("wrong SAN");
check(undefined, "skip conflicting move");
controls = ["next", "previous"].map(name => ({ ...node(name, {}), label: name + " move" }));
nodes[1].matches = () => true;
review.navigate(report, 3);
check("next", "native next");
nodes = [];
review.navigate(report, 2, 3);
check("previous", "native previous without list");

// Simulate the board's position independently of the review panel.
var setTimeout = callback => callback();
(async () => {
  const game = { evals: Array(10).fill({}), moves: "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7".split(" ") };
  const pieces = ["wp square-54","bp square-55","wn square-63","bn square-36","wb square-25",
    "bp square-16","wb square-14","bn square-66","wk square-71","bb square-57"];
  let position = 2;
  let frozen;
  const board = {
    querySelectorAll: () => [{className: "piece " + pieces[(frozen || position)-1]}],
    getBoundingClientRect: () => ({left:0,top:0,right:400,bottom:400})
  };
  document.querySelector = () => board;
  controls[0].click = () => position++;
  controls[1].click = () => position--;
  async function jump(to, active = () => true) {
    return review.jump(game, to, position, active);
  }
  if (!await jump(9) || position !== 9) throw Error("forward jump");
  if (!await jump(3) || position !== 3) throw Error("backward jump");
  print("PASS multi-step jumps both ways without a move list");
  nodes = game.evals.map((_, i) => ({
    ...node(i, { ply: String(i + 1) }, "[data-ply]"),
    matches: () => position === i + 1,
    click() {} // Ignore a direct click, as on a non-interactive move label.
  }));
  if (!await jump(8) || position !== 8) throw Error("ignored click");
  print("PASS ignored click recovered via board controls");
  if (await jump(2, () => position > 6) || position !== 6) throw Error("cancel");
  print("PASS interrupted jump stops immediately");
  nodes[1].click = () => { position = 2; };
  if (!await jump(2) || position !== 2) throw Error("direct jump");
  print("PASS direct jump to Black's first move");
  frozen = 2;
  nodes[7].click = () => { position = 8; };
  if (await jump(8)) throw Error("label moved but pieces did not");
  print("PASS stale board rejects a changed selection");
  nodes = [node(1, {ply:"1"}, "[data-ply]")];
  controls = [];
  if (await jump(1)) throw Error("unverified click");
  print("PASS ignored clicks never confirm a jump");
})().catch(error => { print(error, error.stack); quit(1); });
for (const flipped of [false, true]) {
  const expected = flipped ? "3.5,1.5" : "4.5,6.5";
  if (review.squareCenter("e2", flipped).join(",") !== expected) throw Error("wrong arrow origin");
}
print("PASS arrow orientation");

const photo = "https://images.chesscomfiles.com/uploads/v1/user/example.png";
if (review.avatarUrl(photo) !== photo || review.avatarUrl("https://images.chesscomfiles.com.example.org/image")) {
  throw Error("avatar host validation");
}
print("PASS Chess.com image CDN and host validation");
