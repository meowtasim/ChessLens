# Chess.com to Lichess Analyzer

Review a finished Chess.com game with Lichess computer analysis while keeping the Chess.com board in view.

Select a blunder to jump to the played position. A **??** badge marks the destination square. When Lichess recommends an alternative, a translucent green arrow traces it from the position before the move. The board stays on the move you played.

**Development preview · Manifest V3 · Chrome and Brave**

## Try it locally

1. Download or clone this repository. Extract the ZIP if needed.
2. Open `chrome://extensions` or `brave://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`. No build step or package installation is required.
4. Open the extension popup and select **Connect to Lichess**. Complete the authorization flow.
5. Open a finished Chess.com game, preferably its analysis page. Select **Analyze with Lichess**. Keep the Lichess tab open while the analysis runs.

To explore the interface without an account, open [the offline demo](tests/review.html) in your browser from the downloaded folder. It uses sample moves and illustrative scores.

## Read the review

- Compare both players’ accuracy and counts of inaccuracies, mistakes, blunders and missed mates.
- Check estimated opening, middlegame and endgame accuracy. A dash means the necessary data was unavailable.
- Click the evaluation graph or use the arrow buttons. Left and right arrow keys work while the panel has focus.
- Click a count to see that player’s moves in the selected category. Filter key moves by player or choose **All**. The list starts with the player at the bottom of the board.
- Select a key move to see its classification, evaluation and available recommendation. Positive evaluations favor White.
- Choose **Open on Lichess** to explore the selected position.

## Game data and privacy

Use this extension for **finished games only**. Opening a supported game page can trigger a Chess.com public archive lookup. Player photos may be retrieved from public Chess.com profiles. Analyzing a game sends its PGN, which can include player names and game metadata, to Lichess. Treat imported games as potentially public.

The extension stores a Lichess token, account details and analysis reports locally. The popup provides separate controls to disconnect and clear cached reports. Neither control deletes games imported into Lichess.

## Development

See the [project guide](docs/PROJECT.md) for architecture, permissions, scoring, tests and known limitations. After editing, reload the unpacked extension and refresh both game tabs.

This is an independent project, unaffiliated with Chess.com or Lichess. Analysis availability depends on Lichess. Site layout changes may affect move detection and board navigation.
