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

async function refreshStatus() {
  const result = await sendMessage("GET_AUTH_STATUS");
  if (result.connected) {
    statusElement.textContent = `Connected as @${result.username}`;
    connectButton.hidden = true;
    disconnectButton.hidden = false;
  } else {
    statusElement.textContent = "Not connected";
    connectButton.hidden = false;
    disconnectButton.hidden = true;
  }
}

connectButton.addEventListener("click", async () => {
  clearError();
  connectButton.disabled = true;
  statusElement.textContent = "Connecting to Lichess…";
  try {
    await sendMessage("CONNECT_LICHESS");
    await refreshStatus();
  } catch (error) {
    statusElement.textContent = "Not connected";
    showError(error.message);
  } finally {
    connectButton.disabled = false;
  }
});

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
