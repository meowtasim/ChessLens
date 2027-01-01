// Open tests/panel.html directly. Capture the closed root only in this fixture.
(() => {
  const original = Element.prototype.attachShadow;
  let root;
  Element.prototype.attachShadow = function (options) {
    root = original.call(this, options);
    return root;
  };
  const result = document.getElementById("result");
  const panel = window.__C2L.panel;
  const action = name => root.querySelector(`[data-action="${name}"]`);
  const role = name => root.querySelector(`[data-role="${name}"]`);
  let count = 0;
  function check(condition, label) {
    if (!condition) throw new Error(label);
    count++;
  }

  try {
    let opened;
    const mount = () => panel.mount({ playerColor: "black", pgn: '[White "Aster"]\n[Black "Nova"]' }, {
      onAnalyze: () => panel.showMessage("Preparing", { pending: true }),
      onOpen: ply => { opened = ply; }
    });
    mount();
    check(!action("analyze").hidden && action("open").hidden && role("report").hidden, "ready");
    check(!role("disclosure").hidden && role("disclosure").textContent.includes("public"), "public import notice before Analyze");
    action("analyze").click();
    check(action("analyze").hidden && role("message").textContent === "Preparing", "pending");
    action("open").remove();
    panel.showMessage("Retry", { error: true });
    check(!action("analyze").hidden && action("open").hidden, "repair missing button");
    panel.setLichessUrl("https://lichess.org/aaaaaaaa");
    check(!action("open").hidden, "open link");
    const report = {
      white: { accuracy: 94, acpl: 32, inaccuracy: 2, blunder: 0 },
      moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"],
      division: { middle: 3, end: 5 },
      evals: [{ eval: 35 }, { eval: 120 }, { eval: -20 }, { eval: -50 }, { eval: 30 }, { mate: -3 }],
      keyMistakes: [{ ply: 3, severity: "Inaccuracy" }, { ply: 2, moveNumber: 1, severity: "Mistake", best: "c7c5" }]
    };
    panel.showReport(report);
    check(action("filter-black").getAttribute("aria-pressed") === "true" &&
      role("mistakes").childElementCount === 1, "bottom player only by default");
    check(!role("overview").hidden && role("movesView").hidden, "overview opens first");
    for (const side of ["white", "black"]) {
      const center = key => {
        const rect = role(side + "-" + key).getBoundingClientRect();
        return rect.left + rect.width / 2;
      };
      check(["accuracy", "mistake", "0"].every(key => Math.abs(center("name") - center(key)) < 1),
        side + " counts and phase scores align with username");
    }
    action("details").click();
    check(role("overview").hidden && !role("movesView").hidden, "key moves tab");
    action("filter-all").click();
    check(role("mistakes").childElementCount === 2, "all players");
    action("filter-white").click();
    check(role("mistakes").childElementCount === 1 && action("filter-white").textContent === "Aster", "white player only");
    action("filter-black").click();
    check(role("disclosure").hidden, "hide import notice on report");
    check(!role("report").hidden && role("white-accuracy").textContent === "94.0", "report");
    if (typeof getComputedStyle === "function") {
      for (const side of ["white", "black"]) {
        const style = getComputedStyle(role(side + "-accuracy"));
        check(style.display === "grid" && style.alignItems === "center" &&
          style.justifyItems === "center" && style.textAlign === "center", side + " score alignment");
      }
    }
    check(role("white-name").textContent === "Aster" && role("black-name").textContent === "Nova", "PGN names");
    check(!role("graph").querySelector("circle") && role("graph").querySelector("polygon"), "two-tone chart");
    check(!role("white-acpl"), "no centipawn loss");
    root.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    check(role("eval").textContent === "+1.20" && !opened, "keyboard selection stays local");
    check(!action("best") && role("note").textContent.includes("c7 → c5"), "automatic recommendation");
    check(role("black-mistake").textContent === "1" && role("white-blunder").textContent === "0", "counts");
    check(role("black-0").textContent !== "—" && role("white-0").textContent === "—", "skip missing baseline");
    check(role("white-1").textContent !== "100%" && role("black-1").textContent === "100%", "phase perspective");
    action("prev").click();
    check(!role("note").textContent, "no recommendation on ordinary moves");
    check(action("prev").disabled && role("eval").textContent === "+0.35", "centipawns and first move");
    action("next").click();
    check(role("move").textContent === "1… e5", "black move label");
    action("open").click();
    check(opened === 2, "open selected move");
    for (let i = 0; i < 4; i++) action("next").click();
    check(action("next").disabled && role("eval").textContent === "−M3", "mate and last move");
    panel.showReport({
      ...report, evals: [{eval:10}, {mate:3}, {eval:0}, {eval:50}, {eval:-100}, {eval:0}],
      keyMistakes: [...report.keyMistakes, {ply: 5, severity: "Blunder"}]
    });
    role("white-blunder").click();
    check(action("filter-white").getAttribute("aria-pressed") === "true" &&
      role("mistakes").childElementCount === 1 && role("key-title").textContent.includes("Blunder"),
      "count filters by player and category");
    check(role("graph").getAttribute("aria-valuenow") === "5", "jump to first blunder");
    role("white-mate").click();
    check(role("graph").getAttribute("aria-valuenow") === "3", "jump to first missed mate");
    check(role("mistakes").childElementCount === 1 && role("key-title").textContent.includes("Missed mate"), "missed mate tally");
    action("filter-white").click();
    check(role("mistakes").childElementCount === 2, "player filter clears category");
    action("later").click();
    check(role("graph").getAttribute("aria-valuenow") === "5" && action("later").disabled, "next filtered mistake");
    action("earlier").click();
    check(role("graph").getAttribute("aria-valuenow") === "3" && action("earlier").disabled, "previous filtered mistake");
    check(role("black-blunder").disabled, "empty counts disabled");
    action("collapse").click();
    check(action("collapse").getAttribute("aria-expanded") === "false", "collapse");
    check(panel.reveal() && action("collapse").getAttribute("aria-expanded") === "true", "toolbar expands collapsed panel");
    action("close").click();
    check(!panel.reveal(), "closed panel needs fresh mount");
    panel.showMessage("Late response");
    panel.showReport(report);
    check(!document.getElementById("c2l-review-panel"), "dismissal");
    mount();
    check(action("open").hidden && role("report").hidden, "fresh game");
    result.textContent = count + " checks passed";
  } catch (error) {
    result.textContent = "Failed: " + error;
    throw error;
  } finally {
    Element.prototype.attachShadow = original;
  }
})();
