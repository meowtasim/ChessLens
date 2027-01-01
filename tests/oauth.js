// Run with jsc tests/oauth.js from the repository root. No real sign-in or network.
var crypto = { getRandomValues: bytes => bytes, subtle: { digest: async () => new ArrayBuffer(32) } };
var TextEncoder = class { encode(value) { return value; } };
var btoa = () => "test-state";
var URLSearchParams = class {};
var URL = class {
  constructor(value) {
    this.value = value;
    this.searchParams = { get: key => value[key] };
  }
};
var fetch = async url => ({
  ok: true,
  text: async () => JSON.stringify(url.endsWith("/token") ? { access_token: "fake" } : { username: "tester" })
});
let launches = 0, finish, cancel;
const stored = {};
var chrome = {
  storage: { local: {
    get: async () => stored,
    set: async data => Object.assign(stored, data)
  } },
  identity: {
    getRedirectURL: () => "https://example.invalid/",
    launchWebAuthFlow() {
      launches++;
      return new Promise((resolve, reject) => { finish = resolve; cancel = reject; });
    }
  }
};
load("src/background/oauth.js");

function check(condition, label) {
  if (!condition) throw new Error(label);
  print("PASS", label);
}

(async () => {
  const auth = LichessOAuth;
  const first = auth.connect();
  const second = auth.connect();
  check((await auth.getStatus()).connecting, "reopened popup sees pending sign-in");
  const observer = auth.waitForConnection();
  await Promise.resolve();
  check(launches === 1, "concurrent requests open one window");
  cancel(new Error("The user did not approve access."));
  const results = await Promise.allSettled([first, second, observer]);
  check(results.every(r => r.status === "rejected" && /canceled/.test(r.reason.message)), "all callers see cancellation");
  check(!(await auth.getStatus()).connecting, "cancellation releases sign-in");
  const retry = auth.connect();
  await Promise.resolve();
  await Promise.resolve();
  cancel(new Error("Only one web auth flow is allowed at a time."));
  const [failure] = await Promise.allSettled([retry]);
  check(/Finish or close/.test(failure.reason.message), "busy browser gives recovery instructions");
  const success = auth.connect();
  const reopened = auth.waitForConnection();
  await Promise.resolve();
  await Promise.resolve();
  finish({ state: "test-state", code: "test-code" });
  for (const result of await Promise.all([success, reopened, auth.waitForConnection()])) {
    check(result.connected && result.username === "tester" && !result.accessToken, "connected without exposing token");
  }
  check((await auth.waitForConnection()).connected && launches === 3, "late observer does not restart sign-in");
  print("OAuth tests complete");
})().catch(error => { print(error, error.stack); quit(1); });
