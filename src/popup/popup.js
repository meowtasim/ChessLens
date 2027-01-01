const statusElement = document.querySelector("#status");
const errorElement = document.querySelector("#error");
const connectButton = document.querySelector("#connect");
const disconnectButton = document.querySelector("#disconnect");
const clearCacheButton = document.querySelector("#clear-cache");
const cacheStatusElement = document.querySelector("#cache-status");

function showError(message) {
  errorElement.textContent = message;
  errorElement.hidden = false;
}

function clearError() {
  errorElement.textContent = "";
  errorElement.hidden = true;
}

async function sendMessage(type) {
  const response = await chrome.runtime.sendMessage({ type });
  if (!response?.ok) throw new Error(response?.error || "The extension request failed.");
  return response;
}

function showAccount(result) {
  statusElement.textContent = result.connected ? `Connected as @${result.username}` : "Not connected";
  connectButton.hidden = Boolean(result.connected);
  connectButton.disabled = false;
  disconnectButton.hidden = !result.connected;
}

async function refreshStatus() {
  const result = await sendMessage("GET_AUTH_STATUS");
  if (result.connecting) return followSignIn("WAIT_FOR_LICHESS");
  showAccount(result);
}

async function followSignIn(type) {
  clearError();
  connectButton.hidden = false;
  connectButton.disabled = true;
  statusElement.textContent = "Finish signing in to Lichess in the other window.";
  try {
    const result = await sendMessage(type);
    showAccount(result);
  } catch (error) {
    showAccount({ connected: false });
    showError(error.message);
  }
}

connectButton.addEventListener("click", () => followSignIn("CONNECT_LICHESS"));

disconnectButton.addEventListener("click", async () => {
  clearError();
  disconnectButton.disabled = true;
  try {
    await sendMessage("DISCONNECT_LICHESS");
    await refreshStatus();
  } catch (error) {
    showError(error.message);
  } finally {
    disconnectButton.disabled = false;
  }
});

clearCacheButton.addEventListener("click", async () => {
  clearError();
  cacheStatusElement.textContent = "";
  try {
    const result = await sendMessage("CLEAR_ANALYSIS_CACHE");
    cacheStatusElement.textContent = `Cleared ${result.cleared} cached game${result.cleared === 1 ? "" : "s"}.`;
  } catch (error) {
    showError(error.message);
  }
});

refreshStatus().catch((error) => {
  statusElement.textContent = "Could not read connection status";
  showError(error.message);
});

const reviewButton = document.querySelector("#show-review");
reviewButton.addEventListener("click", async () => {
  clearError();
  reviewButton.disabled = true;
  reviewButton.textContent = "Checking game…";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url?.startsWith("https://www.chess.com/")) {
      return showError("Open a finished game on www.chess.com first.");
    }
    const result = await chrome.tabs.sendMessage(tab.id, { type: "SHOW_REVIEW" });
    if (result?.ok) window.close();
    else showError(result?.error || "Could not find a finished game.");
  } catch {
    showError("Reload the Chess.com tab, then try again.");
  } finally {
    reviewButton.disabled = false;
    reviewButton.textContent = "Show game review";
  }
});
