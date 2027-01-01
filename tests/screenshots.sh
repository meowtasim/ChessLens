#!/usr/bin/env bash
# Run from the project root with Chrome or Brave installed.
set -eu
browser="${CHROME_BIN:-google-chrome}"
dest="${1:-dist/screenshots}"
mkdir -p "$dest"
profile=$(mktemp -d)
trap 'rm -rf "$profile"' EXIT
render() {
  "$browser" --headless --disable-gpu --disable-background-networking --hide-scrollbars \
    --user-data-dir="$profile" --window-size=1280,800 --force-device-scale-factor=1 \
    --virtual-time-budget=1500 "$@"
}
render --dump-dom "file://$PWD/tests/panel.html" > "$profile/checks.html"
grep 'id="result"' "$profile/checks.html"
grep -q 'checks passed' "$profile/checks.html"
render --dump-dom "file://$PWD/tests/review.html?view=test" > "$profile/replay.html"
grep '<title>' "$profile/replay.html"
grep -q '<title>Replay checks passed</title>' "$profile/replay.html"
render --window-size=560,860 --dump-dom "file://$PWD/tests/review.html?view=narrow" > "$profile/narrow.html"
grep '<title>' "$profile/narrow.html"
grep -q '<title>Narrow layout passed</title>' "$profile/narrow.html"
for view in overview moves black; do
  render --screenshot="$dest/$view.png" "file://$PWD/tests/review.html?view=$view"
done
