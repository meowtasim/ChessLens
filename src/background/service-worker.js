importScripts("oauth.js");

const ACCOUNT_STORAGE_KEY = "lichessAccount";
const ANALYSIS_DELAY_MS = 2500;
const MAX_ANALYSIS_POLLS = 16;
const activePolls = new Set();
const inFlightImports = new Map();

chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }).catch((error) => {
  console.error("Could not restrict extension storage access:", error);
});

function cacheKey(chesscomGameId) {
  return `cache_${chesscomGameId}`;
}

function contextKey(lichessGameId) {
  return `analysis_context_${lichessGameId}`;
}

function linkKey(chesscomGameId) {
  return `analysis_link_${chesscomGameId}`;
}

function alarmName(lichessGameId) {
  return `c2l-analysis-retry-${lichessGameId}`;
}

function isValidChesscomGameId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value);
}

function isValidLichessGameId(value) {
  return typeof value === "string" && /^[A-Za-z0-9]{6,16}$/.test(value);
}

function assertChesscomSender(sender) {
  if (!sender.url || new URL(sender.url).origin !== "https://www.chess.com") {
    throw new Error("This request is only available to Chess.com pages.");
  }
}

async function clearAnalysisCache() {
  const stored = await chrome.storage.local.get(null);
  const keys = Object.keys(stored).filter((key) => key.startsWith("cache_"));
  if (keys.length) await chrome.storage.local.remove(keys);
  return { cleared: keys.length };
}

async function fetchAvatar(username) {
  if (typeof username !== "string" || !/^[a-z0-9_-]{1,50}$/i.test(username)) return { avatar: null };
  const response = await fetch(`https://api.chess.com/pub/player/${username.toLowerCase()}`, {
    credentials: "omit",
    signal: AbortSignal.timeout(6000)
  });
  if (!response.ok) return { avatar: null };
  const profile = await response.json();
  return { avatar: profile.avatar || null };
}

async function fetchChesscomPgn(username, gameId) {
  if (typeof username !== "string" || !username.trim() || username.length > 100) {
    throw new Error("A valid Chess.com username is required for the PGN lookup.");
  }
  if (!isValidChesscomGameId(gameId)) {
    throw new Error("The Chess.com game ID is invalid.");
  }

  const normalizedUsername = username.trim().replace(/^@/, "").toLowerCase();
  const archivesResponse = await fetch(
    `https://api.chess.com/pub/player/${encodeURIComponent(normalizedUsername)}/games/archives`,
    { headers: { Accept: "application/json" } }
  );
  if (!archivesResponse.ok) {
    throw new Error(`Chess.com archive lookup failed (${archivesResponse.status}).`);
  }

  const archiveData = await archivesResponse.json();
  const archives = Array.isArray(archiveData.archives) ? archiveData.archives : [];
  for (const archiveUrl of archives.slice(-2).reverse()) {
    const parsedArchiveUrl = new URL(archiveUrl);
    if (parsedArchiveUrl.origin !== "https://api.chess.com") {
      throw new Error("Chess.com returned an unexpected archive URL.");
    }
    const response = await fetch(parsedArchiveUrl, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      throw new Error(`Chess.com game archive lookup failed (${response.status}).`);
    }

    const archive = await response.json();
    const game = archive.games?.find((entry) => {
      if (typeof entry.url !== "string") return false;
      try {
        return new URL(entry.url).pathname.replace(/\/+$/, "").endsWith(`/${gameId}`);
      } catch {
        return false;
      }
    });
    if (game?.pgn) return { pgn: game.pgn };
  }

  return { pgn: null };
}

async function getAccount() {
  const stored = await chrome.storage.local.get(ACCOUNT_STORAGE_KEY);
  const account = stored[ACCOUNT_STORAGE_KEY];
  return account?.accessToken ? account : null;
}

async function analyzeChesscomGame(message, sender) {
  assertChesscomSender(sender);
  const { chesscomGameId, pgn, playerColor } = message;
  if (!isValidChesscomGameId(chesscomGameId)) {
    throw new Error("The Chess.com game ID is invalid.");
  }
  if (typeof pgn !== "string" || !pgn.trim() || pgn.length > 200_000) {
    throw new Error("A valid PGN under 200 KB is required.");
  }
  if (playerColor !== "white" && playerColor !== "black") {
    throw new Error("The player color must be white or black.");
  }

  const cached = await chrome.storage.local.get(cacheKey(chesscomGameId));
  if (cached[cacheKey(chesscomGameId)]) {
    return { status: "COMPLETE", report: cached[cacheKey(chesscomGameId)] };
  }

  const existingLink = await chrome.storage.session.get(linkKey(chesscomGameId));
  if (existingLink[linkKey(chesscomGameId)]) {
    const link = existingLink[linkKey(chesscomGameId)];
    const context = { ...link, chesscomGameId, chesscomTabId: sender.tab.id };
    await chrome.storage.session.set({ [contextKey(link.lichessGameId)]: context });
    startPolling(context);
    return { status: "PENDING", lichessUrl: link.lichessUrl };
  }

  if (inFlightImports.has(chesscomGameId)) {
    return inFlightImports.get(chesscomGameId);
  }

  const operation = importChesscomGame({ chesscomGameId, pgn, playerColor }, sender);
  inFlightImports.set(chesscomGameId, operation);
  try {
    return await operation;
  } finally {
    inFlightImports.delete(chesscomGameId);
  }
}

function importFailureMessage(status) {
  const hints = {
    400: "Lichess rejected the game. Check the recorded moves and result.",
    401: "Reconnect your Lichess account in the extension popup.",
    403: "Lichess denied the import. Check your account permissions.",
    429: "Lichess is limiting requests. Wait before trying again."
  };
  return `Lichess import failed (HTTP ${status}). ${hints[status] || "Try again later."}`;
}

async function importChesscomGame({ chesscomGameId, pgn, playerColor }, sender) {
  const account = await getAccount();
  if (!account) return { status: "NOT_CONNECTED" };
  if (typeof sender.tab?.id !== "number") {
    throw new Error("The Chess.com source tab is unavailable.");
  }

  const response = await fetch("https://lichess.org/api/import", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(30000),
    body: new URLSearchParams({ pgn })
  });
  if (!response.ok) {
    if (response.status === 400) {
      const body = await response.json().catch(() => null);
      if (body?.error?.pgn) return { status: "INVALID_PGN" };
    }
    throw new Error(importFailureMessage(response.status));
  }

  const imported = await response.json();
  if (!isValidLichessGameId(imported.id) || typeof imported.url !== "string") {
    throw new Error("Lichess returned an invalid game import response.");
  }
  const importedUrl = new URL(imported.url);
  if (importedUrl.origin !== "https://lichess.org") {
    throw new Error("Lichess returned an unexpected game URL.");
  }

  const lichessUrl = `https://lichess.org/${imported.id}/${playerColor}`;
  const context = {
    lichessGameId: imported.id,
    chesscomGameId,
    chesscomTabId: sender.tab.id,
    lichessUrl,
    lichessTabId: null
  };
  await chrome.storage.session.set({
    [contextKey(imported.id)]: context,
    [linkKey(chesscomGameId)]: {
      lichessGameId: imported.id,
      lichessUrl,
      lichessTabId: null
    }
  });

  const tab = await chrome.tabs.create({
    url: `${lichessUrl}#ext-auto-analyze`,
    active: false
  });
  if (typeof tab.id !== "number") {
    throw new Error("The Lichess analysis tab could not be opened.");
  }

  context.lichessTabId = tab.id;
  await chrome.storage.session.set({
    [contextKey(imported.id)]: context,
    [linkKey(chesscomGameId)]: {
      lichessGameId: imported.id,
      lichessUrl,
      lichessTabId: tab.id
    }
  });

  // A completed game may have no request button or content-script notification.
  startPolling(context);
  return { status: "PENDING", lichessGameId: imported.id, lichessUrl };
}

async function startPolling(context) {
  const id = context.lichessGameId;
  if (activePolls.has(id)) return;
  activePolls.add(id);
  try {
    await chrome.alarms.create(alarmName(id), { delayInMinutes: 1 });
    await pollLichessAnalysis(context);
  } catch (error) {
    await notifyChesscom(context, {
      type: "CHESSCOM_ANALYSIS_ERROR",
      chesscomGameId: context.chesscomGameId,
      lichessUrl: context.lichessUrl,
      error: error.message
    });
  } finally {
    activePolls.delete(id);
  }
}

function fetchExport(context, account) {
  const exportUrl = new URL(
    `https://lichess.org/game/export/${encodeURIComponent(context.lichessGameId)}`
  );
  exportUrl.search = new URLSearchParams({
    moves: "true",
    evals: "true",
    accuracy: "true",
    opening: "true",
    division: "true"
  }).toString();

  return fetch(exportUrl, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
      Accept: "application/json"
    }
  });
}

async function pollLichessAnalysis(context, { singleAttempt = false } = {}) {
  const attempts = singleAttempt ? 1 : MAX_ANALYSIS_POLLS;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (!singleAttempt) {
      await new Promise((resolve) => setTimeout(resolve, ANALYSIS_DELAY_MS));
    }
    const account = await getAccount();
    if (!account) throw new Error("The Lichess account was disconnected during analysis.");

    const response = await fetchExport(context, account);

    if (response.status === 429) {
      if (singleAttempt && context.rateLimitRetry) {
        await chrome.alarms.clear(alarmName(context.lichessGameId));
        await notifyChesscom(context, {
          type: "CHESSCOM_ANALYSIS_ERROR",
          chesscomGameId: context.chesscomGameId,
          lichessUrl: context.lichessUrl,
          error: "Lichess is still rate-limiting analysis. Open the game on Lichess to continue."
        });
        return;
      }
      context.rateLimitRetry = true;
      await chrome.storage.session.set({ [contextKey(context.lichessGameId)]: context });
      await chrome.alarms.create(alarmName(context.lichessGameId), { delayInMinutes: 1 });
      await notifyChesscom(context, {
        type: "CHESSCOM_RATE_LIMITED",
        chesscomGameId: context.chesscomGameId,
        lichessUrl: context.lichessUrl
      });
      return;
    }
    if (response.status === 404 || response.status === 202) continue;
    if (!response.ok) {
      throw new Error(`Lichess analysis export failed (${response.status}).`);
    }

    const data = await response.json();
    // Imported games may omit one or both player summaries.
    if (!Array.isArray(data.analysis) ||
        !data.analysis.some(item => Number.isFinite(item?.eval) || Number.isFinite(item?.mate))) continue;

    const report = normalizeLichessReport(data, context);
    await chrome.alarms.clear(alarmName(context.lichessGameId));
    await chrome.storage.local.set({ [cacheKey(context.chesscomGameId)]: report });
    await chrome.storage.session.set({
      [linkKey(context.chesscomGameId)]: {
        lichessGameId: context.lichessGameId,
        lichessUrl: context.lichessUrl,
        lichessTabId: context.lichessTabId
      }
    });
    await notifyChesscom(context, {
      type: "CHESSCOM_REPORT_READY",
      chesscomGameId: context.chesscomGameId,
      report
    });
    return;
  }

  await chrome.alarms.clear(alarmName(context.lichessGameId));
  await notifyChesscom(context, {
    type: "CHESSCOM_REPORT_TIMEOUT",
    chesscomGameId: context.chesscomGameId,
    lichessUrl: context.lichessUrl
  });
}

function normalizeLichessReport(data, context) {
  const analysis = Array.isArray(data.analysis) ? data.analysis : [];
  const keyMistakes = [];

  analysis.forEach((plyData, index) => {
    if (!plyData?.judgment) return;
    keyMistakes.push({
      ply: index + 1,
      moveNumber: Math.floor(index / 2) + 1,
      side: index % 2 === 0 ? "white" : "black",
      severity: plyData.judgment.name || "Mistake",
      comment: plyData.judgment.comment || "",
      best: /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(plyData.best) ? plyData.best : null,
      eval: plyData.eval ?? null,
      mate: plyData.mate ?? null
    });
  });

  return {
    lichessGameId: context.lichessGameId,
    lichessUrl: context.lichessUrl,
    moves: typeof data.moves === "string" ? data.moves.trim().split(/\s+/) : [],
    opening: data.opening || null,
    division: data.division || null,
    white: data.players?.white?.analysis ?? null,
    black: data.players?.black?.analysis ?? null,
    evals: analysis.map((item) => ({ eval: item?.eval ?? null, mate: item?.mate ?? null })),
    keyMistakes
  };
}

async function notifyChesscom(context, message) {
  try {
    await chrome.tabs.sendMessage(context.chesscomTabId, message);
  } catch (error) {
    console.warn("Could not deliver the analysis update to the Chess.com tab:", error);
  }
}

async function focusLichessTab(message, sender) {
  assertChesscomSender(sender);
  if (!isValidChesscomGameId(message.chesscomGameId)) {
    throw new Error("The Chess.com game ID is invalid.");
  }

  const cached = await chrome.storage.local.get(cacheKey(message.chesscomGameId));
  const storedLink = await chrome.storage.session.get(linkKey(message.chesscomGameId));
  const report = cached[cacheKey(message.chesscomGameId)];
  const link = storedLink[linkKey(message.chesscomGameId)];
  const lichessUrl = report?.lichessUrl || link?.lichessUrl;
  if (!lichessUrl) throw new Error("No Lichess game is associated with this Chess.com game.");

  const target = new URL(lichessUrl);
  if (target.origin !== "https://lichess.org") {
    throw new Error("The saved Lichess game URL is invalid.");
  }
  const ply = Number.isInteger(message.ply) && message.ply > 0 ? message.ply : 0;
  target.hash = ply ? String(ply) : "";

  const tabId = report?.lichessTabId ?? link?.lichessTabId;
  if (typeof tabId === "number") {
    let tabExists = true;
    try {
      await chrome.tabs.get(tabId);
    } catch (error) {
      console.warn("The previous Lichess tab is unavailable; opening a new tab:", error);
      tabExists = false;
    }
    if (tabExists) {
      await chrome.tabs.update(tabId, { active: true, url: target.toString() });
      return { opened: true };
    }
  }

  await chrome.tabs.create({ url: target.toString(), active: true });
  return { opened: true };
}

async function getCachedReport(message, sender) {
  assertChesscomSender(sender);
  if (!isValidChesscomGameId(message.chesscomGameId)) {
    throw new Error("The Chess.com game ID is invalid.");
  }
  const stored = await chrome.storage.local.get(cacheKey(message.chesscomGameId));
  const report = stored[cacheKey(message.chesscomGameId)] || null;
  // Older reports discarded the engine recommendation. Refresh the existing
  // export without reimporting the game or requesting new computer analysis.
  if (report?.keyMistakes?.some(move => !("best" in move)) && isValidLichessGameId(report.lichessGameId)) {
    try {
      const account = await getAccount();
      if (!account) return { report };
      const response = await fetchExport(report, account);
      if (response.status === 200) {
        const data = await response.json();
        if (data.analysis?.length === report.evals.length) {
          const refreshed = normalizeLichessReport(data, report);
          const bestByPly = new Map(refreshed.keyMistakes.map(move => [move.ply, move.best]));
          for (const move of report.keyMistakes) move.best = bestByPly.get(move.ply) ?? null;
          await chrome.storage.local.set({ [cacheKey(message.chesscomGameId)]: report });
        }
      }
    } catch (error) {
      console.warn("Could not refresh best moves:", error.message);
    }
  }
  return { report };
}

async function handleMessage(message, sender) {
  switch (message?.type) {
    case "GET_AUTH_STATUS":
      return LichessOAuth.getStatus();
    case "WAIT_FOR_LICHESS":
      return LichessOAuth.waitForConnection();
    case "CONNECT_LICHESS":
      return LichessOAuth.connect();
    case "DISCONNECT_LICHESS":
      await LichessOAuth.disconnect();
      return {};
    case "CLEAR_ANALYSIS_CACHE":
      return clearAnalysisCache();
    case "FETCH_CHESSCOM_AVATAR":
      assertChesscomSender(sender);
      return fetchAvatar(message.username);
    case "FETCH_CHESSCOM_PGN":
      assertChesscomSender(sender);
      return fetchChesscomPgn(message.username, message.gameId);
    case "ANALYZE_CHESSCOM_GAME":
      return analyzeChesscomGame(message, sender);
    case "FOCUS_LICHESS_TAB":
      return focusLichessTab(message, sender);
    case "GET_CACHED_REPORT":
      return getCachedReport(message, sender);
    default:
      throw new Error("Unsupported extension message.");
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;

  handleMessage(message, sender)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "The extension request failed."
      });
    });
  return true;
});

chrome.alarms.onAlarm.addListener((alarm) => {
  const prefix = "c2l-analysis-retry-";
  if (!alarm.name.startsWith(prefix)) return;
  const gameId = alarm.name.slice(prefix.length);
  if (!isValidLichessGameId(gameId) || activePolls.has(gameId)) return;

  chrome.storage.session.get(contextKey(gameId)).then((stored) => {
    const context = stored[contextKey(gameId)];
    if (!context) return;
    activePolls.add(gameId);
    pollLichessAnalysis(context, { singleAttempt: true })
      .catch(async (error) => {
        console.error("Lichess analysis retry failed:", error);
        await notifyChesscom(context, {
          type: "CHESSCOM_ANALYSIS_ERROR",
          chesscomGameId: context.chesscomGameId,
          lichessUrl: context.lichessUrl,
          error: error.message
        });
      })
      .finally(() => activePolls.delete(gameId));
  }).catch((error) => {
    console.error("Could not resume scheduled Lichess analysis:", error);
  });
});
