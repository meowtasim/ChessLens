window.__C2L = window.__C2L || {};

const C2L_PIECE_SYMBOLS = {
  "♔": "K",
  "♕": "Q",
  "♖": "R",
  "♗": "B",
  "♘": "N",
  "♙": "",
  "♚": "K",
  "♛": "Q",
  "♜": "R",
  "♝": "B",
  "♞": "N",
  "♟": ""
};

function c2lEscapePgnTag(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"').trim();
}

function c2lSanFromMoveNode(node) {
  const explicitSan =
    node.getAttribute("data-san") ||
    node.querySelector("[data-san]")?.getAttribute("data-san") ||
    node.querySelector(".san")?.textContent;
  // Chess.com can render the piece as an icon outside the move text.
  let san = (explicitSan || node.textContent || "")
    .replace(/[\s\uFE0E\uFE0F]/g, "")
    .replace(/^\d+\.(?:\.\.)?/, "")
    .replace(/[!?]+$/, "")
    .replace(/^0-0(-0)?/, (_, long) => long ? "O-O-O" : "O-O");
  for (const [symbol, piece] of Object.entries(C2L_PIECE_SYMBOLS)) {
    san = san.replaceAll(symbol, piece);
  }
  const icon = node.querySelector("[data-figurine]")?.getAttribute("data-figurine");
  if (icon && /^[KQRBN]$/.test(icon) && !/^[KQRBN]/.test(san) && !san.includes("=")) {
    san = icon + san;
  }

  // Reject clocks, commentary and partial tokens. Legality still needs a board.
  const valid = /^(?:O-O(?:-O)?|[KQRBN](?:[a-h][1-8]?|[1-8])?x?[a-h][1-8]|(?:[a-h]x)?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
  return valid.test(san) ? san : "";
}

function c2lGameRoute() {
  const match = window.location.pathname.match(
    /^\/(?:analysis\/)?game\/(?:(?:live|daily)\/)?(\d+)(?:\/|$)/
  );
  return match ? { gameId: match[1], isAnalysisRoute: window.location.pathname.startsWith("/analysis/") } : null;
}

const resultOwners = new WeakMap();

function c2lFinishedResult(gameId) {
  const isVisible = (element) => {
    if (element?.closest?.("[hidden], [aria-hidden='true']") || !element?.getClientRects?.().length) return false;
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  };
  const visible = selector => [...document.querySelectorAll(selector)].filter(element => {
    if (!isVisible(element)) return false;
    // Ignore a previous game's dialog left in the DOM during SPA navigation.
    const owner = resultOwners.get(element);
    if (owner && owner.id !== gameId && owner.text === element.textContent) return false;
    resultOwners.set(element, { id: gameId, text: element.textContent });
    return true;
  });
  const modal = visible([
    ".game-over-modal-container", "[data-cy='game-over-modal']", "[data-test-element='game-over-modal']",
    ".game-over-modal", ".game-over-modal-content", ".game-over-header", ".game-over-modal-component",
    ".game-over-header-component", ".game-over-buttons-component", ".game-over-component",
    ".board-modal-container [class*='game-over-']", "wc-game-over-modal",
    "#board-layout-sidebar [data-cy='rematch-button']",
    ".board-modal-container [data-cy='rematch-button']", "#board-layout-sidebar [data-cy='game-over']"
  ].join(", ")).length;
  const results = visible([
    ".game-result", ".game-result-header", "[data-cy='game-result']", "[data-test-element='game-result']",
    ".move-list-result", "wc-simple-move-list .result", "wc-move-list .result",
    "#board-layout-sidebar .result-component", ".board-modal-container .result-component", ".game-result-component", ".move-list-row-result", ".game-over-score",
    "wc-simple-move-list .move-result", ".game-over-header-score"
  ].join(", "));
  for (const element of results) {
    const text = element.textContent.replace(/[–—−]/g, "-").replace(/½/g, "1/2").trim();
    const result = text.match(/(?:^|\s)(1\/2\s*-\s*1\/2|1\s*-\s*0|0\s*-\s*1)(?=$|\s)/)?.[1];
    if (result) return { finished: true, result: result.replace(/\s/g, "") };
  }
  // A finished board can keep a review link after the dialog is dismissed.
  const reviewLink = visible(
    "#board-layout-sidebar a[href*='/analysis/game/'], .board-modal-container a[href*='/analysis/game/']"
  ).some(link => link.pathname?.match(/^\/analysis\/game\/(?:(?:live|daily)\/)?(\d+)\/review(?:\/|$)/)?.[1] === gameId);
  return { finished: Boolean(modal || reviewLink), result: "*" };
}

// A game-over dialog can close before the user clicks Analyze.
let completedPath;
let completedResult;
let archivedPgn;
function c2lReviewContext() {
  const path = window.location.pathname;
  if (completedPath !== path) {
    completedPath = path;
    completedResult = archivedPgn = null;
  }
  const route = c2lGameRoute();
  if (!route) return null;
  const clocks = document.querySelectorAll(".clock-running, [data-cy='clock'][data-running='true'], .clock-component[data-running='true']");
  if ([...clocks].some(clock => clock.getClientRects?.().length && !clock.closest?.("[hidden], [aria-hidden='true']"))) {
    completedResult = archivedPgn = null;
    return { gameId: route.gameId, status: "IN_PROGRESS", running: true };
  }
  const completion = c2lFinishedResult(route.gameId);
  // A turn highlight sometimes outlives the clock in a game-over dialog.
  const turn = document.querySelector(".clock-player-turn:not(.clock-stopped)");
  if (turn?.getClientRects?.().length && !completion.finished && !completedResult) {
    return { gameId: route.gameId, status: "IN_PROGRESS", running: true };
  }
  if (completion.finished && (!completedResult || completion.result !== "*")) {
    completedResult = completion.result;
  }
  if (!completedResult && !route.isAnalysisRoute) return { gameId: route.gameId, status: "IN_PROGRESS" };
  return { gameId: route.gameId, status: "READY", result: completedResult || "*", playerColor: c2lPlayerColor() };
}
window.__C2L.reviewContext = c2lReviewContext;

function c2lPlayerColor() {
  return document.querySelector("wc-chess-board.flipped, .board.flipped")
    ? "black"
    : "white";
}

function c2lBuildPgnFromDom(result) {
  const moveNodes = window.__C2L.review?.mainLine() ?? document.querySelectorAll(
    "wc-simple-move-list [data-ply], .move-list [data-ply]"
  );
  if (!moveNodes.length) return null;

  const moves = [];
  const first = moveNodes[0].getAttribute("data-ply");
  for (const [index, node] of [...moveNodes].entries()) {
    const raw = node.getAttribute("data-ply");
    const ply = raw === null ? index + 1 : Number(raw) + (first === "0" ? 1 : 0);
    const san = c2lSanFromMoveNode(node);
    if (!Number.isInteger(ply) || ply < 1 || !san) return null;
    moves.push({ ply, san });
  }
  moves.sort((a, b) => a.ply - b.ply);
  if (!moves.length) return null;

  const playerColor = c2lPlayerColor();
  const white = window.__C2L.review?.player?.("white", { playerColor }).display || "White";
  const black = window.__C2L.review?.player?.("black", { playerColor }).display || "Black";
  const headers = [
    '[Event "Chess.com Game"]',
    '[Site "Chess.com"]',
    `[White "${c2lEscapePgnTag(white)}"]`,
    `[Black "${c2lEscapePgnTag(black)}"]`,
    `[Result "${result}"]`
  ];

  const tokens = [];
  let previousPly = 0;
  for (const move of moves) {
    if (move.ply !== previousPly + 1) return null;
    if (move.ply % 2 === 1) tokens.push(`${Math.ceil(move.ply / 2)}.`);
    tokens.push(move.san);
    previousPly = move.ply;
  }
  tokens.push(result);
  return `${headers.join("\n")}\n\n${tokens.join(" ")}`;
}

async function c2lFetchPgnFromPubApi(username, gameId) {
  const response = await chrome.runtime.sendMessage({
    type: "FETCH_CHESSCOM_PGN",
    username,
    gameId
  });
  if (!response?.ok) {
    throw new Error(response?.error || "Chess.com PubAPI lookup failed.");
  }
  return response.pgn || null;
}

window.__C2L.extractFinishedGame = async function extractFinishedGame({ archiveOnly = false } = {}) {
  const route = c2lReviewContext();
  if (!route || route.status !== "READY") return route;
  const { playerColor } = route;
  if (archivedPgn) return { ...route, pgn: archivedPgn, source: "pubapi" };
  const domPgn = !archiveOnly && c2lBuildPgnFromDom(route.result);
  if (domPgn) {
    return {
      status: "READY",
      gameId: route.gameId,
      playerColor,
      pgn: domPgn,
      source: "dom"
    };
  }

  const pgn = await c2lFindArchivedGame(route.gameId);
  if (pgn) return { ...route, pgn, source: "pubapi" };
  return { status: "NO_PGN", gameId: route.gameId, playerColor };
};

async function c2lFindArchivedGame(gameId) {
  const usernames = Array.from(
    document.querySelectorAll(
      "[data-test-element='user-tagline-username'], [data-test-element='white-username'], " +
      "[data-test-element='black-username'], .user-username-component, " +
      "#player-top a[href*='/member/'], #player-bottom a[href*='/member/'], " +
      ".player-component a[href*='/member/'], .player-component .cc-user-username-component"
    )
  )
    .map(element => element.pathname?.match(/^\/member\/([^/]+)/)?.[1] || element.textContent?.trim())
    .filter(name => /^@?[a-z0-9_-]{1,50}$/i.test(name));

  for (const username of [...new Set(usernames)].slice(0, 2)) {
    const pgn = await c2lFetchPgnFromPubApi(username, gameId);
    if (pgn) return pgn;
  }
  return null;
}

// Only a toolbar click can trigger this fallback. Never infer completion from
// a quiet board, a missing clock or the numeric URL alone.
window.__C2L.checkArchive = async function () {
  const path = window.location.pathname;
  const game = c2lReviewContext();
  if (!game || game.running || game.status === "READY") return game;
  const pgn = await c2lFindArchivedGame(game.gameId);
  const current = c2lReviewContext();
  if (path !== window.location.pathname || current?.running || current?.status === "READY") return current;
  const result = pgn?.match(/^\[Result "(1-0|0-1|1\/2-1\/2)"\]/m)?.[1];
  if (!result) return current;
  archivedPgn = pgn;
  completedResult = result;
  return c2lReviewContext();
};
