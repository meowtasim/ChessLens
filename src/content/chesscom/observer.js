(() => {
  const c2l = window.__C2L;
  if (!c2l?.extractFinishedGame || !c2l?.panel) return;

  let processedGameId = null;
  let lastPath = window.location.pathname;
  let requestId = 0;
  let reportTimer;

  // Recover a missed tab message from local storage, even after a worker restart.
  function watchReport(gameId, checks = 18) {
    clearTimeout(reportTimer);
    const request = requestId;
    const current = () => request === requestId && lastPath === window.location.pathname;
    reportTimer = setTimeout(async () => {
      if (!current()) return;
      try {
        const { report } = await sendMessage({ type: "GET_CACHED_REPORT", chesscomGameId: gameId });
        if (!current()) return;
        if (report) {
          requestId++;
          c2l.panel.showReport(report);
        } else if (checks > 1) {
          watchReport(gameId, checks - 1);
        } else {
          c2l.panel.showMessage("No report received. Select Analyze to check again.", { error: true });
        }
      } catch (error) {
        if (current()) showAnalyzeError(error);
      }
    }, 5000);
  }

  function sendMessage(message) {
    return chrome.runtime.sendMessage(message).then((response) => {
      if (!response?.ok) {
        throw new Error(response?.error || "The extension request failed.");
      }
      return response;
    });
  }

  function showAnalyzeError(error) {
    c2l.panel.showMessage(error.message || "Could not prepare this game for analysis.", {
      error: true
    });
  }

  async function analyzeCurrentGame(gameId, playerColor) {
    const request = ++requestId;
    let stage = "Reading Chess.com moves";
    try {
      c2l.panel.showMessage(stage + "…", { pending: true });
      const game = await c2l.extractFinishedGame();
      if (request !== requestId) return;
      if (!game || game.status !== "READY" || !game.pgn) {
        throw new Error(
          game?.status === "IN_PROGRESS"
            ? "Analysis is available only after the game has finished."
            : "Could not extract a PGN for this game."
        );
      }
      if (game.gameId !== gameId) {
        throw new Error("The Chess.com game changed before analysis could start.");
      }

      c2l.panel.setGamePgn?.(game.pgn);
      stage = "Starting Lichess analysis";
      c2l.panel.showMessage(stage + "…", { pending: true });
      const submit = (record) => sendMessage({
        type: "ANALYZE_CHESSCOM_GAME",
        chesscomGameId: record.gameId,
        pgn: record.pgn,
        playerColor: record.playerColor || playerColor
      });
      const isCurrent = () => request === requestId && lastPath === window.location.pathname;
      if (!isCurrent()) return;
      let result = await submit(game);
      if (!isCurrent()) return;

      if (result.status === "INVALID_PGN" && game.source === "dom") {
        stage = "Reading the Chess.com archive";
        c2l.panel.showMessage("Lichess rejected the page moves. Checking the Chess.com archive…", { pending: true });
        const archived = await c2l.extractFinishedGame({ archiveOnly: true });
        if (!isCurrent()) return;
        if (archived?.gameId !== gameId || archived.status !== "READY" ||
            archived.source !== "pubapi" || !archived.pgn || archived.pgn === game.pgn) {
          throw new Error("No alternative PGN found in recent games. Try again later or export the game manually.");
        }
        c2l.panel.setGamePgn?.(archived.pgn);
        stage = "Importing the archived game";
        c2l.panel.showMessage(stage + "…", { pending: true });
        result = await submit(archived);
        if (!isCurrent()) return;
      }

      if (result.status === "INVALID_PGN") {
        throw new Error("Lichess rejected the archived PGN. Check the exported game in Lichess’s import form.");
      } else if (result.status === "NOT_CONNECTED") {
        stage = "Connecting to Lichess";
        c2l.panel.showMessage("Finish signing in to Lichess, then choose Analyze again.", { pending: true });
        await sendMessage({ type: "CONNECT_LICHESS" });
        if (isCurrent()) c2l.panel.showMessage("Connected. Choose Analyze to submit this game.");
      } else if (result.status === "COMPLETE") {
        c2l.panel.showReport(result.report);
      } else if (result.status === "PENDING") {
        watchReport(gameId);
        c2l.panel.setLichessUrl(result.lichessUrl);
        c2l.panel.showMessage(
          "Checking Lichess for the analysis report…",
          { pending: true }
        );
      } else {
        throw new Error("The extension returned an unsupported analysis status.");
      }
    } catch (error) {
      if (request === requestId && lastPath === window.location.pathname) {
        c2l.panel.showMessage(`${stage} failed. ${error.message || "Please try again."}`, { error: true });
      }
    }
  }

  async function downloadPgn(gameId, button) {
    const request = requestId;
    button.disabled = true;
    button.textContent = "Preparing PGN…";
    try {
      const game = await c2l.extractFinishedGame();
      if (request !== requestId || lastPath !== window.location.pathname) {
        button.textContent = "Download PGN";
        return;
      }
      if (game?.gameId !== gameId || !game.pgn) throw new Error("Expand the move list or retry after Chess.com archives the game.");
      const link = document.createElement("a");
      link.download = "chess-" + gameId + ".pgn";
      link.href = URL.createObjectURL(new Blob([game.pgn], { type: "application/x-chess-pgn" }));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      button.textContent = "Download PGN";
    } catch (error) {
      button.textContent = "Download failed · Retry";
      button.title = error.message;
    } finally {
      button.disabled = false;
    }
  }

  async function mountGame(game) {
    const request = ++requestId;
    c2l.panel.mount(
      { chesscomGameId: game.gameId, playerColor: game.playerColor, pgn: game.pgn },
      {
        onExport: button => downloadPgn(game.gameId, button),
        onAnalyze: () => analyzeCurrentGame(game.gameId, game.playerColor),
        onOpen: (ply) => {
          sendMessage({
            type: "FOCUS_LICHESS_TAB",
            chesscomGameId: game.gameId,
            ply
          }).catch(showAnalyzeError);
        }
      }
    );

    processedGameId = game.gameId;

    const stillCurrent = () => request === requestId && lastPath === window.location.pathname;
    try {
      const result = await sendMessage({
        type: "GET_CACHED_REPORT",
        chesscomGameId: game.gameId
      });
      if (stillCurrent() && result.report) c2l.panel.showReport(result.report);
    } catch (error) {
      if (stillCurrent()) showAnalyzeError(error);
    }
  }

  let scanTimer;
  function scheduleScan() {
    if (window.location.pathname !== lastPath) {
      requestId++;
      clearTimeout(reportTimer);
      processedGameId = null;
      c2l.panel.remove();
      lastPath = window.location.pathname;
    }
    if (scanTimer) return;
    // Throttle instead of resetting on every clock tick or animation.
    scanTimer = setTimeout(() => {
      scanTimer = null;
      if (window.location.pathname !== lastPath) return scheduleScan();
      if (processedGameId && !document.querySelector(".clock-running, [data-running='true']")) return;
      const game = c2l.reviewContext();
      if (processedGameId && game?.running) {
        requestId++;
        clearTimeout(reportTimer);
        processedGameId = null;
        c2l.panel.remove();
      }
      if (game?.status !== "READY" || processedGameId) return;
      return mountGame(game).catch(error => console.error("Could not mount game review", error));
    }, 150);
  }

  const pageObserver = new MutationObserver(scheduleScan);
  if (document.body) pageObserver.observe(document.body, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ["hidden", "aria-hidden", "class", "data-running", "open", "href", "data-cy"]
  });
  window.addEventListener("popstate", scheduleScan);
  window.addEventListener("hashchange", scheduleScan);
  window.setInterval(() => {
    // Catch a dialog that became visible after a CSS transition without further mutations.
    if (window.location.pathname !== lastPath || (!processedGameId && !document.hidden &&
        /^\/game\//.test(lastPath))) scheduleScan();
  }, 1000);

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type === "SHOW_REVIEW") {
      const path = window.location.pathname;
      c2l.checkArchive().then(game => {
        if (path !== window.location.pathname) return respond({ error: "Game changed. Try again." });
        if (!game) return respond({ error: "Open a finished Chess.com game first." });
        if (game.status !== "READY") return respond({ error: game.running
          ? "Wait for the game to finish."
          : "No final result yet. Try again after Chess.com updates its archive." });
        if (lastPath !== path) scheduleScan();
        if (!c2l.panel.reveal()) mountGame(game).catch(showAnalyzeError);
        respond({ ok: true });
      }).catch(error => respond({ error: error.message }));
      return true;
    }
    if (!processedGameId || message?.chesscomGameId !== processedGameId || lastPath !== window.location.pathname) return;
    if (!["CHESSCOM_REPORT_READY", "CHESSCOM_REPORT_TIMEOUT", "CHESSCOM_RATE_LIMITED",
          "CHESSCOM_ANALYSIS_ERROR"].includes(message.type)) return;
    requestId++;
    clearTimeout(reportTimer);

    switch (message.type) {
      case "CHESSCOM_REPORT_READY":
        c2l.panel.showReport(message.report);
        break;
      case "CHESSCOM_REPORT_TIMEOUT":
        c2l.panel.setLichessUrl(message.lichessUrl);
        c2l.panel.showMessage("No report yet. Check that computer analysis has started on Lichess, then select Analyze to retry.", {
          error: true
        });
        break;
      case "CHESSCOM_RATE_LIMITED":
        watchReport(processedGameId);
        c2l.panel.setLichessUrl(message.lichessUrl);
        c2l.panel.showMessage(
          "Lichess is rate-limiting analysis. The extension will retry in about a minute.",
          { error: true, pending: true }
        );
        break;
      case "CHESSCOM_ANALYSIS_ERROR":
        c2l.panel.setLichessUrl(message.lichessUrl);
        c2l.panel.showMessage(message.error || "Lichess analysis could not be retrieved.", {
          error: true
        });
        break;
    }
  });

  scheduleScan();
})();
