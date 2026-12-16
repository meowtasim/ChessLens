(() => {
  if (!window.location.hash.includes("ext-auto-analyze")) return;

  const gameId = window.location.pathname.split("/").filter(Boolean)[0];
  if (!gameId) return;

  history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);

  const lockKey = `c2l_triggered_${gameId}`;
  if (sessionStorage.getItem(lockKey)) return;

  const findAnalyzeButton = () => {
    const button = document.querySelector(
      'form[action$="/request-analysis"] button, .future-game-analysis button.button'
    );
    if (!button || button.disabled || button.getAttribute("aria-disabled") === "true") return null;
    return button;
  };

  const trigger = (button) => {
    sessionStorage.setItem(lockKey, "1");
    button.click();
  };

  const existingButton = findAnalyzeButton();
  if (existingButton) {
    trigger(existingButton);
    return;
  }

  const observer = new MutationObserver(() => {
    const button = findAnalyzeButton();
    if (!button) return;

    observer.disconnect();
    clearTimeout(timeout);
    trigger(button);
  });

  observer.observe(document.documentElement, { childList: true, subtree: true });

  const timeout = setTimeout(() => observer.disconnect(), 6000);
})();
