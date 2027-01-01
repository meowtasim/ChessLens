window.__C2L = window.__C2L || {};

window.__C2L.panel = (() => {
  const review = window.__C2L.review;
  const symbols = { Brilliant: "!!", Great: "!", Tricky: "⁉", Book: "B", Best: "★", Excellent: "✓", Good: "✓", Miss: "×", Inaccuracy: "?!", Mistake: "?", "Missed mate": "×", Blunder: "??" };
  const colors = { brilliant: "#2cd6bb", great: "#77b9eb", tricky: "#c4a3eb", book: "#dcb686", best: "#a5d65b", excellent: "#90c674", good: "#acd29c", warning: "#f7c631", mistake: "#ffa45b", blunder: "#ff4735", miss: "#ff766b" };
  const categories = { brilliant: "Brilliant", great: "Great", tricky: "Tricky", book: "Book", best: "Best", excellent: "Excellent", good: "Good", inaccuracy: "Inaccuracy", mistake: "Mistake", miss: "Miss", mate: "Missed mate", blunder: "Blunder" };
  let reportData;
  let stopFollowing;
  let jumping = false;
  let navigationId = 0;
  let cursor;
  let layoutObserver;
  let host;
  let elements;
  let context;
  let handlers = {};

  function view(details) {
    elements.overview.hidden = details;
    elements.movesView.hidden = !details;
    elements.summary.setAttribute("aria-pressed", String(!details));
    elements.details.setAttribute("aria-pressed", String(details));
    elements.body.scrollTop = 0;
  }

  function ensurePanel() {
    if (host?.isConnected && Object.values(elements).every(element => element.isConnected)) return;
    remove();

    host = document.createElement("div");
    host.id = "c2l-review-panel";
    host.style.position = "fixed";
    host.style.top = "80px";
    host.style.right = "16px";
    host.style.zIndex = "1000";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; color-scheme: dark; font: 14px/1.45 system-ui, sans-serif; }
        * { box-sizing: border-box; }
        .panel { width: min(var(--width, 382px), calc(100vw - 24px)); max-height: var(--height, calc(100dvh - 96px)); display: flex; flex-direction: column; overflow: hidden; overflow-wrap: anywhere; border: 1px solid #ffffff16; border-radius: 15px; background: #262522; color: #f4f2ec; box-shadow: 0 14px 40px #0006; font-variant-numeric: tabular-nums; }
        .panel { container-type: inline-size; }
        .panel.complete:not(.collapsed) { height: var(--height, auto); }
        header { display: flex; align-items: center; gap: 5px; padding: 11px 14px; background: #312f2c; }
        h2 { flex: 1; margin: 0; font-size: clamp(14px, 4cqi, 17px); letter-spacing: -.4px; }
        h2::before { content: "♞"; color: #b1de78; font-size: 24px; margin-right: 8px; vertical-align: middle; }
        button { border: 0; border-radius: 8px; padding: 10px; background: #a4d66c; color: #18230f; font: inherit; font-weight: 700; cursor: pointer; }
        button:hover:not(:disabled) { filter: brightness(1.16); }
        button:disabled { opacity: .35; cursor: default; }
        button:focus-visible { outline: 2px solid #f0c75e; outline-offset: -2px; }
        .icon { padding: 0; width: 32px; height: 32px; font-size: 20px; background: #ffffff0b; color: #d7d3cb; }
        .body { padding: 14px 16px; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; }
        .message { margin: 0 0 12px; color: #d7d3cb; }
        .complete .message { display: none; }
        .error { color: #ff9a8f; }
        .muted { color: #bab6af; font-size: 12px; }
        .actions { display: grid; gap: 8px; }
        .complete .actions { margin-top: 12px; }
        .secondary { background: #403d39; color: #eee; }
        .compare { display: grid; align-items: center; text-align: center; row-gap: 7px; font-weight: 700; }
        .compare small { color: #d0ccc5; font-size: 12px; font-weight: 550; }
        .score { display: grid; place-items: center; text-align: center; width: min(76px, 96%); height: 32px; font-size: 19px; line-height: 1; font-weight: 850; letter-spacing: -.4px; border-radius: 6px; background: white; color: #302e2c; }
        .dark { background: #34322f; color: white; }
        ${Object.entries(colors).map(([name, color]) =>
          `.${name} { color: ${color}; } .badge.${name} { background: ${color}; }`).join("")}
        .rule { grid-column: 1 / -1; height: 1px; background: #ffffff14; margin: 4px 0; }
        .compare .phase-title { grid-column: 1 / -1; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #b9b5ac; }
        .phase { background: linear-gradient(90deg,#9bcd5e30 var(--value,0%),#ffffff07 0); border-radius: 5px; font-size: 13px; padding: 3px; }
        .opening { margin: 0 0 12px; text-align: center; font-size: 12px; color: #b7d990; }
        .graph { width: 100%; height: auto; aspect-ratio: 5.6; display: block; background: #4b4847; border-radius: 8px; cursor: crosshair; }
        .section-title { display: flex; justify-content: space-between; align-items: center; margin: 8px 0 7px; font-size: 14px; }
        .moves { display: grid; grid-template-columns: 44px 1fr 44px; gap: 8px; align-items: center; text-align: center; margin-top: 9px; }
        .moves button { font-size: 24px; line-height: 1; }
        .moves strong { font-size: 17px; }
        .note { margin: 8px 0; font-size: 13px; }
        .note.blunder, .jump.blunder, .jump.miss { color: #ff8275; }
        .mistakes { display: grid; gap: 6px; padding: 0; margin: 0; list-style: none; }
        .jump { width: 100%; display: grid; grid-template-columns: 23px minmax(0, 1fr) auto 14px; align-items: center; gap: 9px; text-align: left; font-size: 14px; padding: 6px 10px; background: #ffffff09; }
        .jump strong { color: #f3f1ea; }
        .jump small { display: block; font-weight: 500; font-size: 11px; }
        .jump .value { font-size: 13px; color: #dfdcd7; }
        .jump::after { content: "›"; color: #a49f97; font-size: 20px; text-align: center; }
        .jump[aria-current=true] { background: #ffffff12; }
        .breakdown { padding: 6px 0; margin: 4px 0 8px; border-block: 1px solid #ffffff20; }
        .players, .tally, .compare { display: grid; grid-template-columns: minmax(0,1fr) minmax(112px,38%) minmax(0,1fr); align-items: center; justify-items: center; }
        .sources { text-align: center; margin: 8px 0 0; }
        .compare .phase { width: 90%; }
        .players .side { display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 650; }
        .side::before { content: ""; width: 10px; height: 10px; background: #faf9f6; border-radius: 50%; border: 1px solid #bbb6ae; }
        .side.black::before { background: #151513; }
        .tabs { display: grid; grid-template-columns: 1fr 1fr; border-bottom: 1px solid #ffffff18; background: #302f2b; }
        .tabs button { color: #bfbbb4; background: transparent; border-radius: 0; border-bottom: 3px solid transparent; padding: 9px 2px; }
        .tabs button[aria-pressed=true] { border-color: #a4d66c; color: #bce78b; }
        .tabs, header { flex: none; }
        .collapsed .tabs { display: none; }
        .body { min-height: 0; }
        .summary .players { position: sticky; top: -14px; z-index: 1; background: #262522; padding-block: 8px; }
        .tally:nth-child(even) { background: #ffffff04; border-radius: 7px; }
        .jump-nav { display: flex; gap: 5px; }
        .jump-nav button { width: 32px; padding: 5px; }
        .section-title h3 { font-size: 14px; margin: 0; }
        @container (max-width: 335px) {
          .body { padding-inline: 9px; }
          .name, .label { font-size: 12px; }
          .filters button { padding-inline: 4px; }
          .score { font-size: 16px; }
        }
        .tally { position: relative; min-height: 30px; }
        .label { display: flex; gap: 6px; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; color: #fff; letter-spacing: -.3px; }
        .tally button { background: transparent; padding: 0; width: 46px; line-height: 30px; font-size: 17px; font-weight: 850; }
        .tally button:disabled { opacity: 1; color: #928f88; }
        .tally button:hover:not(:disabled) { background: #ffffff10; }
        .tally .badge { flex: none; width: 18px; height: 18px; font-size: 12px; }
        .key-title { scroll-margin-top: 110px; }
        .filters { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr) auto; padding: 3px; gap: 3px; margin: 8px 0 10px; background: #191917; border-radius: 10px; }
        .filters button { background: transparent; color: #c5c2bb; font-size: 12px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; padding: 7px 9px; }
        .filters [aria-pressed=true] { background: #43413c; color: white; box-shadow: 0 1px 3px #0004; }
        .filters button:first-child::before { content: "○ "; }
        .filters button:nth-child(2)::before { content: "● "; }
        .jump .owner { margin-left: 6px; font-size: 11px; font-weight: 500; color: #c5c2bb; }
        .arrow { position: fixed; display: none; pointer-events: none; }
        .jump[aria-current=true] { box-shadow: inset 0 0 0 1px currentColor; }
        .tools { position: sticky; top: -14px; padding: 1px 0 6px; background: #262522; z-index: 1; }
        .pending { display: flex; align-items: center; gap: 10px; margin: 0; }
        .pending::before { content: ""; flex: none; width: 14px; height: 14px; border: 2px solid #ffffff38; border-top-color: #a4d66c; border-radius: 50%; }
        @media (prefers-reduced-motion: no-preference) {
          .pending::before { animation: spin 900ms linear infinite; }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .pending:has(+ .actions button:not([hidden])) { margin-bottom: 10px; }
        .players { row-gap: 4px; margin-top: 4px; }
        .name { max-width: 96%; font-size: 14px; font-weight: 750; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
        .avatar { position: relative; display: grid; place-items: center; width: 36px; aspect-ratio: 1; background: #4c5448; border-radius: 7px; color: #e1f0d1; font-size: 18px; font-weight: 700; }
        .avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
        .avatar.selected { outline: 3px solid #89b64c; outline-offset: -3px; }
        .badge { display: inline-grid; place-items: center; border-radius: 50%; width: 21px; height: 21px; font: 950 15px/1 system-ui; letter-spacing: -.8px; color: white; text-shadow: 0 1px 0 #0003; box-shadow: 0 1px 0 #0006; }
        .graph { overflow: hidden; border: 1px solid #ffffff20; }
        .graph:focus-visible { outline: 2px solid #a4d66c; }
        .collapsed .body { display: none; }
        [hidden] { display: none !important; }
      </style>
      <svg class="arrow" data-role="arrow" viewBox="0 0 8 8" aria-hidden="true"></svg>
      <section class="panel" data-role="panel" aria-label="Lichess game review">
        <header>
          <h2>Chess Game Review Free</h2>
          <button class="icon" data-action="collapse" aria-expanded="true" aria-label="Collapse panel">−</button>
          <button class="icon" data-action="close" aria-label="Close panel">×</button>
        </header>
        <div class="tabs" data-role="tabs" hidden>
          <button data-action="summary">Overview</button>
          <button data-action="details">Key moves</button>
        </div>
        <div class="body" data-role="body">
          <p class="message" role="status" data-role="message"></p>
          <section data-role="report" hidden>
            <p class="opening" data-role="opening"></p>
            <svg class="graph" data-role="graph" viewBox="0 0 300 110" preserveAspectRatio="none" tabindex="0" role="slider" aria-valuemin="1" aria-label="Evaluation by move"></svg>
            <div class="summary" data-role="overview">
            <div class="players">
              <span class="side">White</span><span></span><span class="side black">Black</span>
              <span class="avatar" data-role="white-avatar" aria-hidden="true"></span>
              <span></span>
              <span class="avatar" data-role="black-avatar" aria-hidden="true"></span>
              <span class="name" data-role="white-name"></span><span></span>
              <span class="name" data-role="black-name"></span>
              <strong class="score" data-role="white-accuracy"></strong>
              <span class="label">Accuracy</span>
              <strong class="score dark" data-role="black-accuracy"></strong>
            </div>
            <div class="breakdown">
              ${Object.entries(categories).map(([key, severity]) => {
                const style = tone(severity);
                return `<div class="tally" data-role="row-${key}">
                  <button class="${style}" data-role="white-${key}"></button>
                  <span class="label"><b class="badge ${style}" aria-hidden="true">${symbols[severity]}</b><span class="category">${severity}</span></span>
                  <button class="${style}" data-role="black-${key}"></button>
                </div>`;
              }).join("")}
            </div>
            <div class="compare" data-role="phases">
              <small class="phase-title" title="Mean move accuracy from consecutive evaluations, grouped by Lichess phase boundaries">Phase accuracy · estimated</small>
              ${["Opening","Middlegame","Endgame"].map((label,i) =>
                `<span class="phase" data-role="white-${i}"></span><small data-role="phase-${i}">${label}</small><span class="phase" data-role="black-${i}"></span>`).join("")}
            </div>
            <p class="muted sources" data-role="sources"></p>
            </div>
            <div data-role="movesView" hidden>
            <div class="tools" data-role="tools">
              <small class="muted">Evaluation · White’s perspective</small>
              <div class="moves">
                <button class="secondary" data-action="prev" aria-label="Previous move">‹</button>
                <div aria-live="polite"><strong data-role="move"></strong> · <strong data-role="eval"></strong><div class="muted" data-role="progress"></div></div>
                <button class="secondary" data-action="next" aria-label="Next move">›</button>
              </div>
              <div class="note" data-role="note"></div>
            </div>
            <div class="section-title">
              <h3 class="key-title" data-role="key-title">Key moves</h3>
              <div class="jump-nav">
                <button class="secondary" data-action="earlier" title="Previous key move" aria-label="Previous key move">↑</button>
                <button class="secondary" data-action="later" title="Next key move" aria-label="Next key move">↓</button>
              </div>
            </div>
            <div class="filters" role="group" aria-label="Filter key moves by player">
              <button data-action="filter-white"></button>
              <button data-action="filter-black"></button>
              <button data-action="filter-all">All</button>
            </div>
            <ul class="mistakes" data-role="mistakes"></ul>
            </div>
          </section>
          <div class="actions">
            <div class="muted" data-role="disclosure">Selecting Analyze sends this game’s moves, player names and game details to Lichess. The imported game may be public.</div>
            <button data-action="analyze">Analyze with Lichess</button>
            <button class="secondary" data-action="export">Download PGN</button>
            <button class="secondary" data-action="open" hidden>Open on Lichess ↗</button>
          </div>
        </div>
      </section>
    `;

    // Resolve the template once, before publishing the panel to the page.
    elements = Object.create(null);
    for (const node of shadow.querySelectorAll("[data-role], [data-action]")) {
      elements[node.dataset.role || node.dataset.action] = node;
    }
    for (const key of ["panel", "message", "analyze", "open", "report", "graph", "mistakes",
                       "white-accuracy", "black-accuracy", "white-name", "black-name", "prev", "next", "move", "eval"]) {
      if (!elements[key]) throw new Error(`Missing review panel control: ${key}`);
    }
    document.documentElement.append(host);
    dock();
    shadow.addEventListener("keydown", event => {
      if (elements.report.hidden || event.altKey || event.metaKey || event.ctrlKey) return;
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (elements.movesView.hidden) view(true);
      selectMove(context.ply + (event.key === "ArrowLeft" ? -1 : 1));
    });
    elements.graph.addEventListener("click", event => {
      view(true);
      const rect = elements.graph.getBoundingClientRect();
      selectMove(1 + Math.round((event.clientX - rect.left) / rect.width * (reportData.evals.length - 1)));
    });

    shadow.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;

      switch (button.dataset.action) {
        case "summary":
          view(false);
          break;
        case "details":
          view(true);
          break;
        case "earlier":
        case "later": {
          const rows = [...elements.mistakes.querySelectorAll("button")];
          const next = button.dataset.action === "later"
            ? rows.find(row => Number(row.dataset.ply) > context.ply)
            : rows.reverse().find(row => Number(row.dataset.ply) < context.ply);
          if (next) {
            selectMove(Number(next.dataset.ply));
            next.scrollIntoView({ block: "nearest" });
          }
          break;
        }
        case "analyze":
          handlers.onAnalyze?.();
          break;
        case "export":
          handlers.onExport?.(button);
          break;
        case "open":
          handlers.onOpen?.(context?.ply || 0);
          break;
        case "collapse": {
          const collapsed = elements.panel.classList.toggle("collapsed");
          if (collapsed) {
            jumping = false;
            navigationId++;
            hideOverlay();
          }
          button.setAttribute("aria-expanded", String(!collapsed));
          if (!collapsed && !elements.report.hidden) selectMove(context.ply, false);
          button.setAttribute("aria-label", collapsed ? "Expand panel" : "Collapse panel");
          button.textContent = collapsed ? "+" : "−";
          break;
        }
        case "close":
          remove();
          break;
        case "prev":
        case "next":
          selectMove(context.ply + (button.dataset.action === "prev" ? -1 : 1));
          break;
        case "tally": {
          const [side, category] = button.dataset.role.split("-");
          renderKeyMoves(side, category);
          const first = matchingMoves(side, category)[0];
          view(true);
          if (first) selectMove(first.ply);
          break;
        }
        case "filter-white":
        case "filter-black":
        case "filter-all":
          renderKeyMoves(button.dataset.action.slice(7));
          break;
        case "mistake":
          selectMove(Number(button.dataset.ply));
          break;
      }
    });
  }

  function dock() {
    if (!window.ResizeObserver) return;
    const board = review.boardElement();
    const sidebar = document.querySelector("#board-layout-sidebar, .board-layout-sidebar, .analysis-sidebar, [data-cy='analysis-sidebar']");
    function position() {
      const rect = sidebar?.getBoundingClientRect();
      const game = board?.getBoundingClientRect();
      const beside = rect && rect.width >= 285 && rect.height > 300 && rect.left >= (game?.right || 0) - 8;
      const left = beside ? rect.left : (game?.right ?? window.innerWidth) + 12;
      const width = Math.min(beside ? rect.width : 390, window.innerWidth - left - 10);
      const top = Math.max(8, beside ? rect.top : game?.top || 64);
      const height = Math.min(beside ? rect.height : game?.height || 0, window.innerHeight - top - 10);
      const fits = left >= 0 && width >= 280 && height > 300;
      const below = !fits && game && window.innerHeight - game.bottom >= 245;
      host.style.left = fits ? left + "px" : "auto";
      host.style.top = fits ? top + "px" : "auto";
      host.style.right = fits ? "auto" : "12px";
      host.style.bottom = fits ? "auto" : "12px";
      host.style.setProperty("--width", fits ? width + "px" : "382px");
      host.style.setProperty("--height", fits ? height + "px" : below ? (window.innerHeight - game.bottom - 20) + "px" : "min(48dvh, 600px)");
    }
    layoutObserver = new ResizeObserver(position);
    for (const node of [board, sidebar, document.documentElement]) if (node) layoutObserver.observe(node);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    host.cleanup = () => {
      layoutObserver.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
    position();
  }

  function remove() {
    navigationId++;
    stopFollowing?.();
    jumping = false;
    hideOverlay();
    host?.cleanup?.();
    host?.remove();
    host = undefined;
    elements = undefined;
  }

  function setState(message, { error = false, report = false, pending = false } = {}) {
    // Late worker replies must respect a user's dismissal.
    if (!host) return;
    ensurePanel();
    if (!report) {
      stopFollowing?.();
      navigationId++;
      hideOverlay();
    }
    elements.message.textContent = message;
    elements.message.classList.toggle("error", error);
    elements.message.classList.toggle("pending", pending);
    elements.disclosure.hidden = report || pending;
    elements.analyze.hidden = report || pending;
    elements.export.hidden = pending || !handlers.onExport;
    elements.report.hidden = !report;
    elements.tabs.hidden = !report;
    elements.panel.classList.toggle("complete", report);
    elements.open.hidden = !context.lichessUrl;
  }

  function accuracyText(value) {
    return typeof value === "number" ? value.toFixed(1) : "—";
  }

  function tone(severity) {
    return { Inaccuracy: "warning", "Missed mate": "miss" }[severity] || severity.toLowerCase();
  }

  let clearOverlay;

  function hideOverlay() {
    clearOverlay?.();
    clearOverlay = null;
    if (elements?.arrow) elements.arrow.style.display = "none";
  }

  function bestLabel(uci) {
    return uci.slice(0, 2) + " → " + uci.slice(2, 4) +
      (uci.length === 5 ? "=" + uci[4].toUpperCase() : "");
  }

  function showOverlay(mistake, id) {
    if (!mistake || elements.collapse.getAttribute("aria-expanded") === "false") return;
    const board = review.boardElement();
    if (!board || review.obscured(board)) return;
    const ply = mistake.ply;
    const annotation = {
      best: mistake.best,
      square: review.destination(review.moveLabel(reportData, ply), ply),
      symbol: symbols[mistake.severity],
      color: colors[tone(mistake.severity)] || "#b9db78"
    };
    const position = review.boardState().signature;
    const redraw = () => {
      if (id !== navigationId) return;
      if (!board.isConnected || review.obscured(board) || review.boardState().signature !== position ||
          !review.drawOverlay(elements.arrow, board, annotation)) hideOverlay();
    };
    if (!review.drawOverlay(elements.arrow, board, annotation)) return;
    const resize = new ResizeObserver(redraw);
    resize.observe(board);
    // Suppress the layer in the dialog insertion task, before the next paint.
    // Coalesce board geometry changes separately during piece animations.
    let frame;
    const orientation = new MutationObserver(records => {
      if (records.some(record => !board.contains(record.target) || record.type === "childList") &&
          review.obscured(board)) {
        hideOverlay();
        return;
      }
      if (!frame) frame = requestAnimationFrame(() => { frame = null; redraw(); });
    });
    orientation.observe(document.body, { subtree: true, childList: true, attributes: true,
      attributeFilter: ["class", "orientation", "flipped", "hidden", "open", "aria-hidden", "style", "role", "aria-modal"] });
    window.addEventListener("scroll", redraw, true);
    window.addEventListener("resize", redraw);
    const dismiss = event => {
      if (event.target !== host && event.type === "pointerdown") hideOverlay();
    };
    document.addEventListener("pointerdown", dismiss, true);
    clearOverlay = () => {
      resize.disconnect();
      orientation.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", redraw, true);
      window.removeEventListener("resize", redraw);
      document.removeEventListener("pointerdown", dismiss, true);
    };
  }

  function missedMate(report, ply) {
    const sign = ply % 2 ? 1 : -1;
    const before = report.evals[ply - 2];
    const after = report.evals[ply - 1];
    return sign * before?.mate > 0 && review.score(after) !== null &&
      !(sign * after?.mate > 0) && after.mate !== 0;
  }

  function updateJumpButtons() {
    const plies = [...elements.mistakes.querySelectorAll("button")].map(row => Number(row.dataset.ply));
    elements.earlier.disabled = !plies.some(ply => ply < context.ply);
    elements.later.disabled = !plies.some(ply => ply > context.ply);
  }

  function selectMove(ply, sync = true) {
    const count = reportData.evals.length;
    if (ply < 1 || ply > count) return;
    const id = ++navigationId;
    jumping = sync;
    const previous = context.confirmedPly;
    hideOverlay();
    context.ply = ply;
    updateJumpButtons();
    elements.prev.disabled = ply === 1;
    elements.next.disabled = ply === count;
    elements.move.textContent = review.moveLabel(reportData, ply);
    elements.eval.textContent = review.evaluation(reportData.evals[ply - 1]);
    elements.progress.textContent = ply + " / " + count;
    const mistake = reportData.classified.find(item => item.ply === ply);
    const highlight = mistake || { ply, severity: "Move" };
    elements.note.textContent = mistake
      ? (symbols[mistake.severity] || "") + " " + (mistake.comment || mistake.severity) +
        (mistake.best ? " · Best " + bestLabel(mistake.best) : "") : "";
    if (mistake?.source) elements.note.textContent += " · " + mistake.source;
    elements.note.className = mistake ? "note " + tone(mistake.severity) : "note";
    elements.graph.setAttribute("aria-valuenow", String(ply));
    elements.graph.setAttribute("aria-valuemax", String(count));
    elements.graph.setAttribute("aria-valuetext", elements.move.textContent + " " + elements.eval.textContent);
    for (const button of elements.mistakes.querySelectorAll("button")) {
      button.setAttribute("aria-current", String(Number(button.dataset.ply) === ply));
    }
    const x = count === 1 ? 150 : 300 * (ply - 1) / (count - 1);
    cursor.setAttribute("x1", String(x));
    cursor.setAttribute("x2", String(x));
    const path = window.location.pathname;
    const active = () => id === navigationId && host?.isConnected &&
      !elements.report.hidden && window.location.pathname === path;
    const progress = elements.progress.textContent;
    const finish = moved => {
      if (!active()) return;
      jumping = false;
      const covered = review.obscured();
      if (!moved && sync && previous && previous !== ply && review.confirmed(reportData, previous)) {
        selectMove(previous, false);
        elements.progress.textContent += covered ? " · Close the board dialog and retry" : " · Move unavailable";
        return;
      }
      context.confirmedPly = moved ? ply : null;
      if (!moved) {
        for (const row of elements.mistakes.querySelectorAll("button")) row.setAttribute("aria-current", "false");
      }
      elements.progress.textContent = progress + (covered ? " · Close the board dialog and retry" :
        moved ? "" : " · Board out of sync");
      if (moved && !covered) showOverlay(highlight, id);
    };
    if (!sync) return finish(review.confirmed(reportData, ply));
    elements.progress.textContent += " · Moving board…";
    review.jump(reportData, ply, previous, active).then(finish, () => finish(false));
  }

  function buildGraph(report) {
    const svg = elements.graph;
    svg.replaceChildren();
    function add(tag, attributes) {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
      svg.append(node);
      return node;
    }
    const values = report.evals.map(review.score);
    let y = 55;
    const points = values.map((value, index) => {
      if (value !== null) y = 55 - 52 * Math.tanh(value / 410);
      const x = index * 300 / Math.max(1, values.length - 1);
      return x.toFixed(2) + "," + y.toFixed(2);
    });
    if (points.length === 1) points.push("300," + y);
    add("polygon", { points: "0,110 " + points.join(" ") + " 300,110", fill: "#fff" });
    add("line", { x1: 0, x2: 300, y1: 55, y2: 55, stroke: "#888681", opacity: .55 });
    cursor = add("line", { y1: 0, y2: 110, stroke: "#81b64c", "stroke-width": 2.5 });
  }

  function showPlayer(side) {
    const { display, src, username } = review.player(side, context);
    const name = elements[side + "-name"];
    name.textContent = display;
    name.title = display;
    const avatar = elements[side + "-avatar"];
    avatar.textContent = display.slice(0, 1).toUpperCase();
    const filter = elements["filter-" + side];
    filter.textContent = display;
    filter.title = display + (side === "white" ? " (White)" : " (Black)");
    const game = context;
    async function fallback() {
      if (!username || !window.chrome?.runtime?.id) return;
      try {
        const result = await chrome.runtime.sendMessage({ type: "FETCH_CHESSCOM_AVATAR", username });
        const url = review.avatarUrl(result?.avatar);
        if (result?.ok && url && url !== src && context === game && avatar.isConnected) load(url, false);
      } catch {
        // A missing photo must never block a report.
      }
    }
    function load(url, retry) {
      const image = document.createElement("img");
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => {
        image.remove();
        if (retry) fallback();
      });
      image.src = url;
      avatar.append(image);
    }
    if (src) load(src, true);
    else fallback();
  }

  function renderReport(report) {
    if (!host) return;
    context.lichessUrl = report.lichessUrl || context.lichessUrl;
    setState("Analysis complete.", { report: true });

    const keyMistakes = review.classify(report);
    const known = new Set(keyMistakes.map(item => item.ply));
    report.evals.forEach((_, i) => {
      if (!known.has(i + 1) && missedMate(report, i + 1)) {
        keyMistakes.push({ ply: i + 1, severity: "Missed mate" });
      }
    });
    reportData = { ...report, classified: keyMistakes.sort((a,b) => a.ply - b.ply) };
    elements.sources.textContent = "Select a count to review moves. ~ marks estimates.";
    for (const [key, title] of Object.entries(categories)) {
      const row = elements["row-" + key];
      const items = matchingMoves("all", key);
      row.hidden = !items.length && !["inaccuracy", "mistake", "blunder", "mate"].includes(key);
      const estimated = items.some(move => move.source?.toLowerCase().includes("estimate"));
      row.querySelector(".category").textContent = (estimated ? "~ " : "") + title;
    }
    elements.opening.textContent = report.opening?.name || "Lichess analysis";
    for (const side of ["white", "black"]) {
      const stats = report[side];
      elements[side + "-accuracy"].textContent = accuracyText(stats?.accuracy);
      showPlayer(side);
      const username = elements[side + "-name"].textContent;
      elements[side + "-accuracy"].setAttribute("aria-label", username + " accuracy " +
        (Number.isFinite(stats?.accuracy) ? accuracyText(stats.accuracy) + "%" : "unavailable"));
      for (const [key, title] of Object.entries(categories)) {
        const count = matchingMoves(side, key).length;
        const button = elements[side + "-" + key];
        button.dataset.action = "tally";
        button.textContent = String(count);
        button.disabled = count === 0;
        button.title = username + " · " + title + " (" + button.textContent + ")";
        button.setAttribute("aria-label", button.title);
      }
      review.phaseScores(report, side).forEach((value, i) => {
        const cell = elements[side + "-" + i];
        cell.textContent = value === null ? "—" : value + "%";
        cell.style.setProperty("--value", (value || 0) + "%");
      });
    }

    let hasPhase = false;
    for (let i = 0; i < 3; i++) {
      const cells = [elements["white-" + i], elements["black-" + i]];
      const empty = cells.every(cell => cell.textContent === "—");
      for (const cell of [...cells, elements["phase-" + i]]) cell.hidden = empty;
      if (!empty) hasPhase = true;
    }
    elements.phases.hidden = !hasPhase;
    view(false);
    buildGraph(report);
    renderKeyMoves(context.playerColor || "all");
    const current = review.currentPly();
    selectMove(current && current <= report.evals.length ? current : 1, false);
    stopFollowing?.();
    const path = location.pathname;
    stopFollowing = review.followReplay(ply => {
      if (!jumping && host?.isConnected && !elements.report.hidden && path === location.pathname &&
          ply !== context.ply && ply <= reportData.evals.length) selectMove(ply, false);
    }, () => context.ply);
  }

  function matchingMoves(filter, category) {
    return reportData.classified.filter(move => {
      const side = move.ply % 2 ? "white" : "black";
      if (filter !== "all" && filter !== side) return false;
      if (category === "mate") return missedMate(reportData, move.ply);
      if (!category) return ["Inaccuracy", "Mistake", "Miss", "Missed mate", "Blunder"].includes(move.severity)
        || missedMate(reportData, move.ply);
      return move.severity === categories[category];
    });
  }

  function renderKeyMoves(filter, category) {
    elements["key-title"].textContent = category ? "Key moves · " + categories[category] : "Key moves";
    for (const side of ["white", "black"]) {
      elements[side + "-avatar"].classList.toggle("selected", side === filter);
    }
    const report = reportData;
    for (const side of ["white", "black", "all"]) {
      elements["filter-" + side].setAttribute("aria-pressed", String(filter === side));
    }
    const list = elements.mistakes;
    list.replaceChildren();
    for (const mistake of matchingMoves(filter, category)) {
      const side = mistake.ply % 2 ? "white" : "black";
      const player = elements[side + "-name"].textContent;
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.className = "jump " + tone(mistake.severity);
      button.dataset.action = "mistake";
      button.dataset.ply = String(mistake.ply);
      button.setAttribute("aria-current", String(context.ply === mistake.ply));
      const label = review.moveLabel(report, mistake.ply);
      const badge = document.createElement("span");
      badge.className = "badge " + tone(mistake.severity);
      badge.textContent = symbols[mistake.severity] || "!";
      const info = document.createElement("span");
      const move = document.createElement("strong");
      move.textContent = label;
      const detail = document.createElement("small");
      detail.textContent = mistake.severity + (mistake.source ? " · " + mistake.source : "") + (mistake.severity !== "Missed mate" && missedMate(report, mistake.ply) ? " · Missed mate" : "");
      info.append(move);
      if (filter === "all") {
        const owner = document.createElement("span");
        owner.className = "owner";
        owner.textContent = player;
        info.append(owner);
      }
      info.append(detail);
      const value = document.createElement("span");
      value.className = "value";
      value.textContent = review.evaluation(report.evals[mistake.ply - 1]);
      button.append(badge);
      button.append(info);
      button.append(value);
      button.setAttribute("aria-label", player + " " + label + " " + detail.textContent + " " + value.textContent);
      button.title = mistake.comment || mistake.severity;
      item.append(button);
      list.append(item);
    }
    if (!list.childElementCount) {
      const item = document.createElement("li");
      item.className = "muted";
      item.textContent = filter === "all" ? "No classified mistakes in the report."
        : "No flagged moves for " + elements[filter + "-name"].textContent + ". Select All to see both players.";
      list.append(item);
    }
    updateJumpButtons();
  }

  return {
    reveal() {
      if (!host?.isConnected) return false;
      if (elements.panel.classList.contains("collapsed")) elements.collapse.click();
      return true;
    },
    mount(gameContext, panelHandlers) {
      context = { ...gameContext, ply: 0 };
      handlers = panelHandlers || {};
      ensurePanel();
      setState("Game over. Review your moves or save a PGN file.");
    },
    showMessage(message, options) {
      setState(message, options);
    },
    remove,
    showReport(report) {
      renderReport(report);
    },
    setGamePgn(pgn) { context.pgn = pgn; },
    setLichessUrl(url) {
      context.lichessUrl = url;
      if (elements) elements.open.hidden = !url;
    }
  };
})();
