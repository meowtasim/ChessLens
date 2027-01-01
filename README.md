<img src="docs/assets/knight-lens.png" width="72" alt="">

# Chess Game Review Free

Review a finished Chess.com game on the same board with Lichess analysis. Find the move that changed the game and see what the engine would have played.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/chess-game-review-free/lmnjghpmnffklccjgjpcdiciaodgmpgf)**

![Game review showing the board, evaluation graph, player accuracy and mistake counts](./ingame-screenshot.png)

## Review a game

1. Finish a game on Chess.com and stay on the board. The review panel appears when it detects the result, including on `/game/<id>`.
2. Choose **Analyze with Lichess**. If prompted, sign in and select Analyze again. Keep the Lichess tab open while the report loads.
3. In **Overview**, White is always on the left and Black on the right. Select a count under either name to open **Key moves** at the first matching move.
4. Use **↑** and **↓** in Key moves to skip between the filtered moves. Use **←** and **→** to step through every move. Close any dialog covering the board before replaying.

[See both players’ key moves](docs/assets/key-moves.png) · [See the board from Black’s side](docs/assets/black-review.png)

Screenshots show the extension with an illustrative sample game.

**Missing or closed panel?** Click the extension icon and choose **Show game review**. If the page has no visible result, this checks the recent public Chess.com archives. New games can take time to appear there. Reload existing Chess.com tabs after installing an update.

**Save a game** with **Download PGN** without signing in to Lichess. The file uses the displayed moves when possible. If only the game-over dialog was available, its result may be marked `*` (unknown).

The colored badge marks the move played. The green arrow shows the suggested alternative when available. Select either username to focus on one player, or **All** to review both.

Move labels come from the game page and Lichess. A tilde (`~`) marks estimates. [How move classifications work](docs/PROJECT.md#classifications-and-overlays)

**Privacy:** Analysis sends the game record to Lichess, where it may become public. The extension may also retrieve public Chess.com profiles and game archives. [Read the privacy policy](docs/PRIVACY.md)

## Run locally

Download and unzip this repository. Open `chrome://extensions` or `brave://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`.

For an offline preview, open [tests/review.html](tests/review.html) from the downloaded folder. See the [project guide](docs/PROJECT.md) for tests and troubleshooting.

Independent project, unaffiliated with Chess.com or Lichess.
