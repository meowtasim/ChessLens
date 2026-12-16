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
    /^\/(?:analysis\/)?game\/(?:live|daily)\/([A-Za-z0-9_-]+)(?:\/|$)/
  );
  return match ? { gameId: match[1], isAnalysisRoute: window.location.pathname.startsWith("/analysis/") } : null;
}

function c2lFinishedResult() {
  const isVisible = (element) => {
    if (!element || !element.getClientRects().length) return false;
    const style = window.getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden";
  };
  const gameOverElement = document.querySelector(
    ".game-over-modal-container, [data-cy='game-over-modal']"
  );
  const resultElement = document.querySelector(".game-result, .game-result-header");
  const resultText = isVisible(resultElement) ? resultElement.textContent || "" : "";
  const result = resultText.match(/1\/2-1\/2|1-0|0-1/)?.[0];
  return { finished: isVisible(gameOverElement) || Boolean(result), result: result || "*" };
}

function c2lPlayerColor() {
  return document.querySelector("wc-chess-board.flipped, .board.flipped")
    ? "black"
    : "white";
}

function c2lBuildPgnFromDom(result) {
  const moveNodes = document.querySelectorAll(
    "wc-simple-move-list [data-ply], .move-list [data-ply]"
  );
  if (!moveNodes.length) return null;

  const moves = [];
  for (const node of moveNodes) {
    const ply = Number(node.getAttribute("data-ply"));
    const san = c2lSanFromMoveNode(node);
    if (!Number.isInteger(ply) || ply < 1 || !san) return null;
    moves.push({ ply, san });
  }
  moves.sort((a, b) => a.ply - b.ply);
  if (moves.length < 4) return null;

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
  const route = c2lGameRoute();
  if (!route) return null;

  const completion = c2lFinishedResult();
  if (!route.isAnalysisRoute && !completion.finished) {
    return { status: "IN_PROGRESS", gameId: route.gameId };
  }

  const playerColor = c2lPlayerColor();
  const domPgn = !archiveOnly && c2lBuildPgnFromDom(completion.result);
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
      "[data-test-element='black-username'], .user-username-component"
    )
  )
    .map((element) => element.textContent?.trim())
    .filter(Boolean);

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
