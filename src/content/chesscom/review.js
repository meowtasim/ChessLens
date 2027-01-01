window.__C2L = window.__C2L || {};

window.__C2L.review = (() => {
  function score(item) {
    if (Number.isFinite(item?.mate)) return Math.sign(item.mate || 1) * 10000;
    return Number.isFinite(item?.eval) ? item.eval : null;
  }

  function evaluation(item) {
    if (Number.isFinite(item?.mate)) return (item.mate < 0 ? "−" : "") + "M" + Math.abs(item.mate);
    if (!Number.isFinite(item?.eval)) return "—";
    return (item.eval > 0 ? "+" : "") + (item.eval / 100).toFixed(2);
  }

  function phaseAt(division, ply) {
    if (Number.isInteger(division?.end) && ply >= division.end) return "end";
    if (!Number.isInteger(division?.middle)) return null;
    return ply >= division.middle ? "middle" : "opening";
  }

  // Mean move accuracy per phase, not the weighted whole-game metric.
  // https://lichess.org/page/accuracy
  function phaseScores(report, side) {
    const groups = { opening: [], middle: [], end: [] };
    const sign = side === "white" ? 1 : -1;
    const win = cp => 100 / (1 + Math.exp(-0.00368208 * sign * cp));
    report.evals.forEach((item, i) => {
      if (i % 2 !== (side === "white" ? 0 : 1)) return;
      const phase = phaseAt(report.division, i + 1);
      const before = score(report.evals[i - 1]);
      const after = score(item);
      if (!phase || before === null || after === null) return;
      const loss = Math.max(0, win(before) - win(after));
      groups[phase].push(Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
    });
    return Object.values(groups).map(values => values.length
      ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
      : null);
  }

  function boardElement() {
    return document.querySelector?.("wc-chess-board, chess-board") || document.querySelector?.(".board");
  }

  function flipped(board = boardElement()) {
    return !!(board?.matches(".flipped, [orientation=black], [flipped=true], [flipped='']") ||
      board?.closest(".board.flipped, .board-layout-board.flipped"));
  }

  function obscured(board = boardElement()) {
    if (!board) return false;
    const rect = board.getBoundingClientRect();
    const dialogs = document.querySelectorAll([
      "dialog[open]", "[role=dialog]", "[aria-modal=true]", ".board-modal-container",
      ".game-over-modal-container", ".game-over-modal", "wc-game-over-modal", ".game-over-modal-component",
      "[data-cy='game-over-modal']", "[data-test-element='game-over-modal']", ".modal-backdrop"
    ].join(","));
    return [...dialogs].some(dialog => {
      if (dialog.closest("[hidden], [aria-hidden=true]") || !dialog.getClientRects().length ||
          window.getComputedStyle(dialog).visibility === "hidden") return false;
      const box = dialog.getBoundingClientRect();
      return box.width && box.height && box.left < rect.right && box.right > rect.left &&
        box.top < rect.bottom && box.bottom > rect.top;
    });
  }

  function mainLine() {
    const selectors = [
      ".main-line [data-node], [data-node].main-line, .main-line [data-ply], .main-line-row [data-node]",
      "wc-simple-move-list [data-node], .move-list-row [data-node], .analysis-move-list [data-node]",
      "wc-simple-move-list [data-ply], .move-list [data-ply], wc-move-list [data-ply]",
      "wc-move-list [data-node], .move-list [data-node], .node[data-node], .move-node[data-node]",
      "wc-simple-move-list .node, wc-move-list .node, .move-list-row .move-text-component",
      ".main-line .node, .main-line .move-text-component, .main-line .move-node, .main-line-row .node, .main-line-row .move-text-component"
    ];
    for (const selector of selectors) {
      const nodes = [...document.querySelectorAll(selector)].filter(node =>
        node.getClientRects().length && !node.closest(".variation, .variation-line, .sub-line") &&
        !node.querySelector(selector));
      if (!nodes.length) continue;
      const main = nodes.filter(node => !node.dataset.node || !/^\d+-\d+$/.test(node.dataset.node) ||
        node.dataset.node.startsWith("0-"));
      return main.length ? main : nodes;
    }
    return [];
  }

  function moveNode(ply, nodes = mainLine()) {
    const first = nodes[0]?.dataset.ply;
    if (first != null) {
      const index = ply - (first === "0" ? 1 : 0);
      return nodes.find(node => Number(node.dataset.ply) === index);
    }
    return nodes[ply - 1];
  }

  function selectedPly(nodes) {
    const selected = ".selected, .active, .highlight, .is-selected, [aria-selected=true], [data-selected=true], [aria-current=step], [aria-current=true]";
    const index = nodes.findIndex(node => node.matches(selected) || node.querySelector(selected));
    if (index < 0) return 0;
    const value = nodes[index].dataset.ply;
    return value == null ? index + 1 : Number(value) + (nodes[0].dataset.ply === "0" ? 1 : 0);
  }

  // Page classifications are optional. Only use explicit, visible annotations
  // on the matching main-line move, never inferred tactical labels.
  const labels = ["Brilliant", "Great", "Tricky", "Book", "Best", "Excellent", "Good",
    "Inaccuracy", "Mistake", "Miss", "Blunder"];

  function annotation(node) {
    if (!node) return null;
    const icon = node.querySelector("[data-classification], [data-move-classification], [class*='analysis-'], [aria-label*='move' i]");
    for (const element of [node, icon]) {
      if (!element || !element.getClientRects().length) continue;
      const explicit = element.dataset.classification || element.dataset.moveClassification ||
        element.getAttribute("aria-label") || element.getAttribute("title") || "";
      const value = explicit.trim().replace(/ move$/i, "").toLowerCase();
      const match = labels.find(label => label.toLowerCase() === value ||
        element.classList?.contains("analysis-" + label.toLowerCase()));
      if (match) return match;
    }
    return null;
  }

  function classify(report, nodes = mainLine()) {
    const judgments = new Map((report.keyMistakes || []).map(item => [item.ply, item]));
    const moves = [];
    report.evals.forEach((item, i) => {
      const ply = i + 1;
      const judgment = judgments.get(ply);
      const node = moveNode(ply, nodes);
      const san = node?.dataset.san;
      const page = san && report.moves?.[i] && san !== report.moves[i] ? null : annotation(node);
      if (page || judgment) {
        moves.push({ ...judgment, ply, severity: page || judgment.severity,
          source: page ? "Chess.com" : "Lichess" });
        return;
      }
      const before = score(report.evals[i - 1]);
      const after = score(item);
      if (after === null) return;
      if (ply <= report.opening?.ply) {
        moves.push({ ply, severity: "Book", source: "Opening estimate" });
      } else if (before !== null && !Number.isFinite(item.mate) && !Number.isFinite(report.evals[i - 1]?.mate)) {
        const loss = (before - after) * (ply % 2 ? 1 : -1);
        if (loss <= 35) moves.push({ ply, severity: loss <= 10 ? "Excellent" : "Good", source: "Estimate" });
      }
    });
    return moves;
  }

  function followReplay(onMove, currentPly) {
    let timer;
    let fallback = null;
    const onKey = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.target?.closest?.("input, textarea, select, [contenteditable], #c2l-review-panel") ||
          !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      // Let the site handle the key. Use relative movement only when it has
      // no selected-row marker, and never click the board a second time.
      fallback = (fallback ?? currentPly()) + (event.key === "ArrowRight" ? 1 : -1);
      refresh();
    };
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const ply = selectedPly(mainLine()) || fallback;
        fallback = null;
        if (ply) onMove(ply);
      }, 45);
    };
    const observer = new MutationObserver(records => {
      if (records.some(record => record.type === "childList" ||
          record.target.closest("[data-ply], [data-node], .main-line, .move-list, .main-line-row"))) refresh();
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true,
      attributeFilter: ["aria-current", "aria-selected", "class", "data-selected"] });
    document.addEventListener("keydown", onKey, true);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey, true);
    };
  }

  function control(direction) {
    const action = { next: "forward", previous: "backward", last: "end", first: "start" }[direction];
    const selector = [
      `button[data-cy="${direction}-move"]`, `button[data-cy="move-${action}"]`,
      `button[data-cy="game-controls-move-${action}"]`, `button[data-cy="move-${direction}"]`,
      `button[data-cy="game-controls-${direction}"]`, `button.game-controls-move-${action}`,
      `button[aria-label="${direction} move" i]`, `button[title="${direction} move" i]`,
      `button[aria-label="go to ${direction} move" i]`
    ].join(", ");
    return [...document.querySelectorAll(selector)].find(button =>
      button.getClientRects().length && !button.disabled && button.getAttribute("aria-disabled") !== "true");
  }

  function moveTarget(node) {
    return node.querySelector(".node, .move-text-component, .move-text, [data-san]") || node;
  }

  function navigate(report, ply, previous) {
    const nodes = mainLine();
    const current = selectedPly(nodes);
    const node = moveNode(ply, nodes);
    const from = current || previous;
    // Prefer Chess.com's own controls when stepping through a known position.
    if (from && (current || !node) && Math.abs(ply - from) === 1) {
      const button = control(ply > from ? "next" : "previous");
      if (button) {
        button.click();
        return true;
      }
    }
    if (!node) {
      const edge = ply === 1 ? control("first") : ply === report.evals.length && control("last");
      if (!edge) return false;
      edge.click();
      if (ply === 1) {
        const next = control("next");
        if (!next) return false;
        next.click();
      }
      return true;
    }
    const expected = report.moves?.[ply - 1];
    const actual = node.dataset.san || node.querySelector("[data-san]")?.dataset.san;
    if (expected && actual && expected.replace(/[+#]$/, "") !== actual.replace(/[+#]$/, "")) return false;
    moveTarget(node).click();
    return true;
  }

  const settle = () => new Promise(resolve => setTimeout(resolve, 80));

  // A DOM click alone cannot establish that the board has moved. Check the
  // selected row against native piece locations whenever the board exposes them.
  function boardState() {
    const board = boardElement();
    const pieces = [...(board?.querySelectorAll(".piece[class*='square-']") || [])]
      .map(piece => {
        const square = piece.className.match(/\bsquare-([1-8])([1-8])\b/);
        const type = piece.className.match(/\b([wb][kqrbnp])\b/);
        return square && type && type[1] + String.fromCharCode(96 + Number(square[1])) + square[2];
      }).filter(Boolean).sort();
    return { pieces, signature: pieces.join(" "), selected: selectedPly(mainLine()) };
  }

  function confirmed(report, ply, state = boardState(), before) {
    if (state.selected && state.selected !== ply) return false;
    if (before?.signature && !state.signature) return false;
    if (!state.signature) return state.selected === ply;
    const san = report.moves?.[ply - 1] || moveNode(ply)?.dataset.san;
    const square = destination(san, ply);
    if (!square) return false;
    const type = san.match(/=([QRBN])/)?.[1] || (/^[O0]-/.test(san) ? "K" : san.match(/^[KQRBN]/)?.[0] || "P");
    if (!state.pieces.includes((ply % 2 ? "w" : "b") + type.toLowerCase() + square)) return false;
    if (before && before.selected !== ply && before.signature === state.signature) return false;
    return state.selected === ply || !!before?.signature && before.signature !== state.signature;
  }

  async function waitForMove(report, ply, before, active) {
    for (let attempt = 0; attempt < 5 && active(); attempt++) {
      await settle();
      if (!active()) return false;
      if (confirmed(report, ply, boardState(), before)) return true;
    }
    return false;
  }

  async function jump(report, ply, previous, active) {
    if (!active() || obscured()) return false;
    const before = boardState();
    if (confirmed(report, ply, before)) return true;
    const target = moveNode(ply);
    if (target) {
      if (!navigate(report, ply, previous)) return false;
      if (await waitForMove(report, ply, before, active)) return true;
      if (!active() || obscured()) return false;
      // Never step from an uncertain position after a partial update.
      const unchanged = () => {
        const now = boardState();
        return now.signature === before.signature && now.selected === before.selected;
      };
      if (!unchanged()) return false;
      // Some move lists act on a press, ignoring click(). Only retry the
      // requested absolute move, never a relative step that might fire twice.
      const row = moveNode(ply);
      if (row?.isConnected) {
        const label = moveTarget(row);
        label.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, buttons: 1 }));
        label.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
        if (await waitForMove(report, ply, before, active)) return true;
        if (!active() || obscured() || !unchanged()) return false;
      }
    }

    let from = before.selected;
    if (!from) {
      const last = control("last");
      const first = control("first");
      const useLast = last && (!first || report.evals.length - ply < ply);
      const edge = useLast ? last : first;
      if (edge) {
        edge.click();
        await settle();
        if (!active()) return false;
        from = useLast ? report.evals.length : 0;
        if (from === ply) return confirmed(report, ply, boardState(), before);
      } else if (previous && !target) {
        from = previous;
      } else return false;
    }
    if (from === ply) return false;
    const step = ply > from ? 1 : -1;
    for (let position = from; position !== ply; position += step) {
      if (!active() || obscured()) return false;
      const button = control(step === 1 ? "next" : "previous");
      if (!button) return false;
      const prior = boardState();
      button.click();
      if (!await waitForMove(report, position + step, prior, active)) return false;
    }
    return true;
  }

  function squareCenter(square, flipped) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return [(flipped ? 7 - file : file) + 0.5, (flipped ? rank : 7 - rank) + 0.5];
  }

  function destination(san, ply) {
    const move = (san || "").replace(/^\d+(?:\.+|…)\s*/, "").replace(/[+#!?]+$/, "").replaceAll("0", "O");
    if (/^O-O(-O)?$/.test(move)) {
      return (move === "O-O" ? "g" : "c") + (ply % 2 ? "1" : "8");
    }
    return move.match(/([a-h][1-8])(?:=[QRBN])?$/)?.[1];
  }

  function drawArrow(svg, best, flipped) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best)) return;
    const [x, y] = squareCenter(best.slice(0, 2), flipped);
    const [endX, endY] = squareCenter(best.slice(2, 4), flipped);
    const length = Math.hypot(endX - x, endY - y);
    if (!length) return false;
    const angle = Math.atan2(endY - y, endX - x) * 180 / Math.PI;
    const neck = length - 0.42;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("transform", `translate(${x} ${y}) rotate(${angle})`);
    path.setAttribute("d", `M0 -.09 H${neck} V-.25 L${length} 0 L${neck} .25 V.09 H0 Z`);
    path.setAttribute("fill", "#53c459");
    path.setAttribute("fill-opacity", ".77");
    svg.append(path);
  }

  function drawOverlay(svg, board, { best, square, symbol, color }) {
    const rect = board.getBoundingClientRect();
    svg.replaceChildren();
    if (!rect.width || !rect.height) return false;
    const reversed = flipped(board);
    if (square) {
      const [cx, cy] = squareCenter(square, reversed);
      // Only trust native last-move highlights when they include this destination.
      const highlights = [...(board.querySelectorAll?.(".highlight[class*='square-']") || [])]
        .map(node => String(node.className).match(/square-([1-8])([1-8])/))
        .filter(Boolean)
        .map(match => String.fromCharCode(96 + Number(match[1])) + match[2]);
      if (highlights.length === 2 && highlights.includes(square)) {
        const origin = highlights.find(value => value !== square);
        if (origin) {
          const [x, y] = squareCenter(origin, reversed);
          const start = document.createElementNS("http://www.w3.org/2000/svg", "rect");
          for (const [key, value] of Object.entries({
            x: x - .5, y: y - .5, width: 1, height: 1, fill: color, "fill-opacity": .18
          })) start.setAttribute(key, value);
          svg.append(start);
        }
      }
      const frame = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      for (const [key, value] of Object.entries({
        x: cx - .47, y: cy - .47, width: .94, height: .94, rx: .09,
        fill: color, "fill-opacity": .2, stroke: color, "stroke-width": .055
      })) frame.setAttribute(key, value);
      svg.append(frame);
    }
    drawArrow(svg, best, reversed);
    if (square && symbol) {
      const [file, rank] = squareCenter(square, reversed);
      const x = Math.min(7.77, file + .37);
      const y = Math.max(.23, rank - .37);
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", x);
      circle.setAttribute("cy", y);
      circle.setAttribute("r", ".215");
      circle.setAttribute("fill", color);
      circle.setAttribute("stroke", "#fff");
      circle.setAttribute("stroke-width", ".025");
      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("x", x);
      text.setAttribute("y", y + .086);
      text.setAttribute("font-size", ".25");
      text.setAttribute("font-weight", "900");
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("fill", "#241e18");
      text.textContent = symbol;
      svg.append(circle);
      svg.append(text);
    }
    if (!svg.childElementCount) return false;
    Object.assign(svg.style, {
      left: rect.left + "px", top: rect.top + "px",
      width: rect.width + "px", height: rect.height + "px", display: "block"
    });
    return true;
  }

  function avatarUrl(src) {
    return typeof src === "string" && /^https:\/\/(?:images\.chesscomfiles\.com|(?:[\w-]+\.)*chess\.com)\//i.test(src)
      ? src : null;
  }

  function player(side, context) {
    const label = side === "white" ? "White" : "Black";
    const tag = context.pgn?.match(new RegExp('^\\[' + label + ' "([^"]+)"\\]', "m"))?.[1];
    const name = tag && tag !== label && tag !== "?" ? tag : "";
    // Color is authoritative. A selector list would return the first card in
    // DOM order, even if a different card matched the explicit color selector.
    const bottom = boardElement() ? (flipped() ? "black" : "white") : context.playerColor;
    const position = bottom === side ? "bottom" : "top";
    const container = document.querySelector(`.player-${side}, [data-cy="player-${side}"], .player-component[data-color="${side}"]`) ||
      document.querySelector(`#player-${position}, .player-${position}, [data-cy="player-${position}"]`);
    const selector = "[data-test-element='user-tagline-username'], .user-username-component, .cc-user-username-component, a[href*='/member/']";
    const username = document.querySelector(`[data-test-element="${side}-username"]`) ||
      container?.querySelector(selector);
    const pageName = username?.pathname?.match(/^\/member\/([^/]+)/)?.[1] || username?.textContent?.trim();
    const display = name || pageName || label;
    const match = [...document.querySelectorAll(selector)].find(el =>
      el.textContent.trim().toLowerCase() === display.toLowerCase());
    const card = match?.closest(".player-component, .player-row, .player-tagline, .player-info, .user-tagline, .player-top, .player-bottom, #player-top, #player-bottom") ||
      (username?.textContent?.trim() === display ? container : null);
    const image = card?.querySelector("img[class*='avatar'], [class*='avatar'] img, img[src*='/avatars/'], img[src*='/uploads/v1/user/']");
    const src = avatarUrl(image?.currentSrc) || avatarUrl(image?.src) || avatarUrl(image?.dataset?.src);
    return { display, src, username: name || pageName };

  }

  function moveLabel(report, ply) {
    let san = report.moves?.[ply - 1];
    if (!san) {
      const node = moveNode(ply);
      if (node) san = typeof c2lSanFromMoveNode === "function"
        ? c2lSanFromMoveNode(node) : node.getAttribute("data-san");
    }
    const side = ply % 2 ? "White" : "Black";
    return Math.ceil(ply / 2) + (ply % 2 ? ". " : "… ") + (san || side);
  }

  return { boardElement, flipped, obscured, confirmed, boardState, mainLine, classify, followReplay, avatarUrl, drawOverlay, destination, squareCenter, score, evaluation, phaseScores, moveLabel, navigate, jump, player, currentPly: () => selectedPly(mainLine()) };
})();
