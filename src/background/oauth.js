(() => {
  // This must match the OAuth client registered with Lichess.
  const CLIENT_ID = "chesscom-lichess-bridge";
  const AUTH_URL = "https://lichess.org/oauth";
  const TOKEN_URL = "https://lichess.org/api/token";
  const ACCOUNT_URL = "https://lichess.org/api/account";
  const ACCOUNT_STORAGE_KEY = "lichessAccount";

  function toBase64Url(bytes) {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function randomBase64Url(byteLength) {
    const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
    return toBase64Url(bytes);
  }

  async function createPkceChallenge(verifier) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(verifier)
    );
    return toBase64Url(new Uint8Array(digest));
  }

  async function parseJsonResponse(response, operation) {
    const text = await response.text();
    let body;

    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`${operation} returned an invalid response.`);
    }

    if (!response.ok) {
      const detail = body.error_description || body.error || response.statusText;
      throw new Error(`${operation} failed (${response.status}): ${detail}`);
    }

    return body;
  }

  // The toolbar popup can close and reopen while the browser owns the sign-in window.
  let pendingConnection = null;

  function connect() {
    if (!pendingConnection) {
      pendingConnection = authorize().finally(() => {
        pendingConnection = null;
      });
    }
    return pendingConnection;
  }

  async function authorize() {
    const redirectUri = chrome.identity.getRedirectURL();
    const verifier = randomBase64Url(64);
    const state = randomBase64Url(32);
    const challenge = await createPkceChallenge(verifier);

    const authorizationUrl = new URL(AUTH_URL);
    authorizationUrl.search = new URLSearchParams({
      response_type: "code",
      client_id: CLIENT_ID,
      redirect_uri: redirectUri,
      code_challenge_method: "S256",
      code_challenge: challenge,
      scope: "preference:read",
      state
    }).toString();

    let callbackUrl;
    try {
      callbackUrl = await chrome.identity.launchWebAuthFlow({
        url: authorizationUrl.toString(),
        interactive: true
      });
    } catch (error) {
      if (/only one web auth flow/i.test(error.message)) {
        throw new Error("Another sign-in window is open. Finish or close it, then try again. If you can't find it, restart your browser.");
      }
      if (/user (did not approve|cancel|closed)|window (was )?closed/i.test(error.message)) {
        throw new Error("Sign-in was canceled. Click Connect to Lichess to try again.");
      }
      throw error;
    }

    if (!callbackUrl) throw new Error("Lichess did not return an authorization response.");

    const callback = new URL(callbackUrl);
    if (callback.searchParams.get("state") !== state) {
      throw new Error("The Lichess authorization state did not match.");
    }

    const authorizationError = callback.searchParams.get("error");
    if (authorizationError) {
      throw new Error(`Lichess authorization failed: ${authorizationError}`);
    }

    const code = callback.searchParams.get("code");
    if (!code) throw new Error("Lichess did not return an authorization code.");

    const tokenBody = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      client_id: CLIENT_ID
    });

    const tokenResponse = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: tokenBody
    });
    const token = await parseJsonResponse(tokenResponse, "Lichess token exchange");
    if (typeof token.access_token !== "string" || !token.access_token) {
      throw new Error("Lichess returned a token response without an access token.");
    }

    const accountResponse = await fetch(ACCOUNT_URL, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token.access_token}`
      }
    });
    const account = await parseJsonResponse(accountResponse, "Lichess account lookup");
    if (typeof account.username !== "string" || !account.username) {
      throw new Error("Lichess returned an account response without a username.");
    }

    await chrome.storage.local.set({
      [ACCOUNT_STORAGE_KEY]: {
        accessToken: token.access_token,
        username: account.username,
        connectedAt: new Date().toISOString()
      }
    });

    return { connected: true, username: account.username };
  }

  async function disconnect() {
    const stored = await chrome.storage.local.get(ACCOUNT_STORAGE_KEY);
    const account = stored[ACCOUNT_STORAGE_KEY];

    if (account?.accessToken) {
      const response = await fetch(TOKEN_URL, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${account.accessToken}`
        }
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(
          `Lichess token revocation failed (${response.status}): ${detail || response.statusText}`
        );
      }
    }

    await chrome.storage.local.remove(ACCOUNT_STORAGE_KEY);
  }

  async function getStatus() {
    if (pendingConnection) return { connecting: true };
    const stored = await chrome.storage.local.get(ACCOUNT_STORAGE_KEY);
    const account = stored[ACCOUNT_STORAGE_KEY];
    return {
      connected: Boolean(account?.accessToken),
      username: account?.username || null
    };
  }

  // Observing an existing request must never open a new window.
  async function waitForConnection() {
    await pendingConnection;
    return getStatus();
  }

  globalThis.LichessOAuth = { connect, disconnect, getStatus, waitForConnection };
})();
