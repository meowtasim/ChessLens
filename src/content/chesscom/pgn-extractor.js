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
    if (!element?.getClientRects?.().length) return false;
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
  const modal = visible(".game-over-modal-container, [data-cy='game-over-modal'], [data-test-element='game-over-modal'], .game-over-modal, .game-over-modal-content, .game-over-header").length;
  const results = visible(".game-result, .game-result-header, [data-cy='game-result'], [data-test-element='game-result'], .move-list-result, wc-simple-move-list .result, .result-component");
  for (const element of results) {
    const text = element.textContent.replace(/[–—−]/g, "-").replace(/½/g, "1/2").trim();
    const result = text.match(/(?:^|\s)(1\/2\s*-\s*1\/2|1\s*-\s*0|0\s*-\s*1)(?=$|\s)/)?.[1];
    if (result) return { finished: true, result: result.replace(/\s/g, "") };
  }
  return { finished: Boolean(modal), result: "*" };
}

// A game-over dialog can close before the user clicks Analyze.
let completedPath;
let completedResult;
function c2lReviewContext() {
  const path = window.location.pathname;
  if (completedPath !== path) {
    completedPath = path;
    completedResult = null;
  }
  const route = c2lGameRoute();
  if (!route) return null;
  const clock = document.querySelector(".clock-running, [data-cy='clock'][data-running='true'], .clock-player-turn:not(.clock-stopped)");
  if (clock?.getClientRects?.().length) {
    completedResult = null;
    return { gameId: route.gameId, status: "IN_PROGRESS" };
  }
  const completion = c2lFinishedResult(route.gameId);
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

  const white =
    document.querySelector("[data-test-element='white-username'], .player-white .user-username-component")
      ?.textContent?.trim() || "White";
  const black =
    document.querySelector("[data-test-element='black-username'], .player-black .user-username-component")
      ?.textContent?.trim() || "Black";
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

  const usernames = Array.from(
    document.querySelectorAll(
      "[data-test-element='user-tagline-username'], [data-test-element='white-username'], " +
      "[data-test-element='black-username'], .user-username-component, " +
      "#player-top a[href*='/member/'], #player-bottom a[href*='/member/']"
    )
  )
    .map(element => element.pathname?.match(/^\/member\/([^/]+)/)?.[1] || element.textContent?.trim())
    .filter(name => /^@?[a-z0-9_-]{1,50}$/i.test(name));

  for (const username of new Set(usernames)) {
    const apiPgn = await c2lFetchPgnFromPubApi(username, route.gameId);
    if (apiPgn) {
      return {
        status: "READY",
        gameId: route.gameId,
        playerColor,
        pgn: apiPgn,
        source: "pubapi"
      };
    }
  }

  return {
    status: "NO_PGN",
    gameId: route.gameId,
    playerColor
  };
};
