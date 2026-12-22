<img src="docs/assets/knight-lens.png" width="72" alt="">

# Chess Game Review Free

Review a finished Chess.com game on the same board with Lichess analysis. Find the move that changed the game and see what the engine would have played.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/chess-game-review-free/lmnjghpmnffklccjgjpcdiciaodgmpgf)**

![Game review showing the board, evaluation graph, player accuracy and mistake counts](./ingame-screenshot.png)

## Review a game

1. Open the extension popup and connect your Lichess account.
2. After the game ends, click **Analyze with Lichess** on the Chess.com game page.
3. Click a player’s mistake count to jump to the first matching move. Use **←** and **→** to step through the game and follow the evaluation graph.

The colored badge marks the move played. The green arrow shows the suggested alternative when available. Select either username to focus on one player, or **All** to review both.

Move labels come from the game page and Lichess. A tilde (`~`) marks estimates. [How move classifications work](docs/PROJECT.md#classifications-and-overlays)

**Privacy:** Analysis sends the game record to Lichess, where it may become public. The extension may also retrieve public Chess.com profiles and game archives. [Read the privacy policy](docs/PRIVACY.md)

## Run locally

Download and unzip this repository. Open `chrome://extensions` or `brave://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`.

For an offline preview, open [tests/review.html](tests/review.html) from the downloaded folder. See the [project guide](docs/PROJECT.md) for tests and troubleshooting.

Independent project, unaffiliated with Chess.com or Lichess.
