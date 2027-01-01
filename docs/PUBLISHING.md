# Publishing checklist

Use [Overview](../ingame-screenshot.png), [Key moves](assets/key-moves.png) and [Black’s view](assets/black-review.png) for the store listing. These 1280 × 800 images show the actual extension panel with a sample board and illustrative analysis. Keep them outside the extension ZIP.

Run `bash tests/screenshots.sh` to check the panel and regenerate all three images in `dist/screenshots`. Set `CHROME_BIN` to the Chrome or Brave executable if your browser command differs from `google-chrome`.

## 1. Verify the candidate

- Open the [sample review](../tests/review.html). Run the [project checks](PROJECT.md). Load a fresh unpacked copy in Chrome and Brave. Use a completed game with two distinct usernames, profile pictures and mistakes from both sides. Confirm both player filters, All, badges, arrows and flipped-board placement.
- Finish a live game and stay on the original board. Check the prompt after resignation and timeout, dismiss it, restore it from the toolbar, download the PGN and play a rematch. Check the panel disappears and the previous result is ignored.
- Test connecting, disconnecting, archive fallback, clearing reports and reviewing an already analyzed game. Verify unfinished live and daily games cannot trigger a review. Confirm the extension has no unexpected access on unrelated pages.
- Review the need for the Lichess preference scope. Test any permission changes with a fresh install. Review naming, icon ownership, third-party terms and the intended license before release.
- Confirm that the developer contact on the listing is monitored. Review [the privacy policy](PRIVACY.md) and publish it at a stable public URL. Confirm the policy and dashboard declarations match the shipped behavior, including profile and archive lookups. See [Chrome user data guidance](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq).

## 2. GitHub

For updates to the existing repository, review the changes before pushing.

```sh
git add README.md ingame-screenshot.png manifest.json icons src tests docs
git diff --cached --stat
git diff --cached
git commit -m "Update Chess Game Review Free"
git push origin main
```

Check the staged diff for personal data, private game identifiers and credentials before committing. The commands intentionally omit local planning notes. Add a license file separately once you choose one. If you use GitHub to host the privacy policy, verify its URL opens while signed out. See [GitHub's local-code guide](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github).

## 3. Chrome Web Store

1. [Register a developer account](https://developer.chrome.com/docs/webstore/register) with a monitored email and pay the one-time registration fee.
2. Prepare a 128 × 128 icon, at least one 1280 × 800 or 640 × 400 screenshot and a 440 × 280 promotional tile. Use real extension screens and game data you have permission to share. Check [listing specifications](https://developer.chrome.com/docs/webstore/cws-dashboard-listing).
3. Rebuild the ZIP after any code or manifest change. On macOS, run these commands from the project root. Use a new version for each store update.

```sh
mkdir -p dist
COPYFILE_DISABLE=1 zip -X -r dist/chess-game-review-free-0.3.1.zip manifest.json icons src -x '*/.DS_Store' '*/._*'
unzip -l dist/chess-game-review-free-0.3.1.zip
```

Start with a fresh ZIP to avoid stale files. The manifest must be at the archive root. Keep tests, drafts and repository metadata out of the upload.

4. Open the [developer dashboard](https://chrome.google.com/webstore/devconsole), select the existing item and use **Package → Upload new package**. Complete Store listing, Privacy and Distribution. Copy the public sections of the [listing draft](CHROME_WEB_STORE.md). Use the [privacy form answers](privacy-practices.txt) to explain the single purpose, permissions and site access. Include the public privacy URL, support details and reviewer instructions for a finished game and Lichess authorization.
5. Verify the store-assigned extension ID and OAuth redirect flow. Test with a limited audience before public release. Submit for review and choose deferred publication if you want a final check. See [Chrome's publishing instructions](https://developer.chrome.com/docs/webstore/publish).
