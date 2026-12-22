<img src="docs/assets/knight-lens.png" width="72" alt="">

# Chess Game Review Free

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/chess-game-review-free/lmnjghpmnffklccjgjpcdiciaodgmpgf)**

Review a finished Chess.com game with Lichess analysis on the same board. Compare accuracy, click a mistake count to find the moves, and follow the green arrow to see what the engine preferred.

![Chess Game Review Free showing a finished game, evaluation graph, player accuracy and move classifications](./ingame-screenshot.png)

## Review a game

Connect Lichess from the toolbar popup. When a game ends, choose **Analyze with Lichess** on the game page. Use the arrow keys to follow the evaluation, or select a player’s count to jump to the first matching move.

The panel uses visible move labels and Lichess judgments. A **~** marks local estimates. [How the ratings work](docs/PROJECT.md#classifications-and-overlays).

## Try it locally

1. Download and unzip the repository.
2. Open `chrome://extensions` or `brave://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`.
3. Connect your Lichess account in the Chess Game Review Free popup.
4. Open a finished game on Chess.com and click **Analyze with Lichess**.

**For finished games only.** Analysis sends the game record to Lichess, where it may be public. The extension may also retrieve public Chess.com profiles and game archives.

[Offline demo](tests/review.html) · [Project guide](docs/PROJECT.md) · [Privacy](docs/PRIVACY.md)

Independent project, unaffiliated with Chess.com or Lichess.
