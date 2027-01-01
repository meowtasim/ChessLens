# Chess Game Review Free project guide

Extension version 0.3.1

Use this file as the current feature and implementation reference. Update the relevant sections with changes to the interface, providers, permissions, storage or tests. Keep [README](../README.md) and the [store draft](CHROME_WEB_STORE.md) aligned with user-visible changes.

## What the extension does

The extension connects a completed Chess.com game to Lichess computer analysis. It displays the report over the analysis sidebar when space permits, with a floating layout on smaller screens. It runs as plain JavaScript in a Manifest V3 extension. There is no separate application server or bundled engine.

### Using the panel

1. Connect a Lichess account in the toolbar popup. Open a completed game and choose **Analyze with Lichess**. Cached reports can display automatically.
2. Compare White on the left and Black on the right. Player cards use PGN names or page labels and reuse available Chess.com avatar images. Missing or failed photos can trigger a public profile lookup by username. Images from images.chesscomfiles.com are supported. Initials and side names are fallbacks.
3. Select a nonzero count to jump to the first matching position and filter Key moves by player and category. Select a player name or All to clear the category. Each row shows White’s count, the classification and Black’s count. The color columns stay fixed even on a flipped board. A zero is a count. A dash represents unavailable data.
4. Select **Key moves** or click the graph. The up and down buttons jump between moves in the filtered list. The left and right buttons step one half-move. Keyboard arrows work inside the panel. A vertical cursor identifies the current half-move. The graph shows a larger white area when White leads and a larger dark area when Black leads.
5. The key-move filter starts with the player at the bottom of the board when the game was detected. Board orientation may differ from the signed-in account. Choose a username or **All** to see both players with names on each row. The filter only changes the list. Select a key-move row to jump to the move. Each row shows the classification symbol, notation, judgment and evaluation. The selected row is highlighted. The panel shows the engine comment and best move when supplied.
6. Use **Open on Lichess** for the selected position. Collapse the panel to see more of the page or close it for this visit. Choose **Show game review** in the toolbar popup to restore a closed panel. **Download PGN** saves the game without importing it.

### Classifications and overlays

On a matching main-line row the extension can reuse an explicit visible label, including Brilliant, Great, Tricky, Book, Best, Excellent, Good or Miss. These depend on the page exposing recognisable metadata. The extension does not request a separate Chess.com review. Otherwise the [Lichess export](https://raw.githubusercontent.com/lichess-org/api/master/doc/specs/schemas/GameMoveAnalysis.yaml) provides three judgments.

For unclassified moves, the opening identification boundary supplies a Book estimate. For later moves with two numeric evaluations, the change in centipawns from the mover’s perspective supplies an Excellent estimate for losses up to 10 and Good for losses above 10 through 35. These are local heuristics. No tactical award or engine-best claim is inferred. Larger losses without an explicit judgment stay unclassified. The tilde marks categories containing estimates. The player tabs show mistakes by default. Clicking a positive count opens that category too.

The review tracks the selected main-line move and uses left/right keyboard steps as a fallback. A tinted outline marks the played square. A lighter tint marks the source when the board exposes two matching last-move highlights.

| Label | Symbol | Meaning |
| --- | --- | --- |
| Inaccuracy | Yellow ?! | Lichess inaccuracy |
| Mistake | Orange ? | Lichess mistake |
| Blunder | Red ?? | Lichess blunder |
| Missed mate | Coral × | A forced mate for the mover disappears from the next evaluation |

Missed mate is a local estimate. It can overlap a Lichess judgment, so do not sum overlapping counts to infer the number of unique moves. The default key-move list focuses on errors. A missed mate without a judgment gets a separate row. A move with both labels appears once in the full list.

The selected move remains on the board. A badge sits at the top right of the played destination square. An optional pale green arrow shows the alternative the engine preferred **before** that move. Its starting square can now be empty. The extension never plays the alternative. The badge needs recognizable move notation and the arrow needs a valid engine move. Either can appear independently.

The SVG is a non-interactive overlay. Board coordinates account for orientation and clamp badges near the edges. Resizing, scrolling or flipping the board updates the drawing. Selecting a different move clears the previous drawing. Clicking outside the panel, collapsing or closing it dismisses the marks.

### Scores

- Overall accuracy comes from Lichess player summaries. Counts fall back to per-move judgments if summaries are missing.
- Evaluation is from White’s perspective. An exported score of 35 centipawns appears as +0.35 pawns. Mate scores use M notation. The graph compresses large values so smaller swings remain visible.
- Phase accuracy averages individual move accuracies separately by player, using the [Lichess move-accuracy formula](https://lichess.org/page/accuracy) and the exported middlegame and endgame boundaries. Moves without a preceding or following evaluation are skipped. Mate scores are approximated by large signed values. These estimates can differ from the weighted overall score.
- The first half-move is White’s. Games starting from custom positions, variants and complex side variations need additional verification.

## Components and data flow

| File | Responsibility |
| --- | --- |
| [manifest.json](../manifest.json) | Browser permissions, worker, popup and ordered classic content scripts |
| [oauth.js](../src/background/oauth.js) | Lichess OAuth with PKCE, account lookup and token revocation |
| [service-worker.js](../src/background/service-worker.js) | Message routing, archive lookup, import, tab management, export polling, report normalization and cache |
| [pgn-extractor.js](../src/content/chesscom/pgn-extractor.js) | Supported game routes, completion checks, move notation, PGN construction and archive fallback |
| [observer.js](../src/content/chesscom/observer.js) | Game and route changes, panel lifecycle, requests and missed notification recovery |
| [review.js](../src/content/chesscom/review.js) | Player lookup, scores, phase estimates, move selection and board coordinates |
| [panel.js](../src/content/chesscom/panel.js) | Closed Shadow DOM, responsive placement, comparison, chart, controls and overlay lifecycle |
| [auto-analyze.js](../src/content/lichess/auto-analyze.js) | Looks for the native computer-analysis request button in an extension-marked tab |
| [Popup](../src/popup/) | Connection status, connect, disconnect and cache clearing |

### Request lifecycle

1. The observer checks supported live and daily game URLs. Ordinary game pages including `/game/<id>` require a visible game-over marker, final result or a visible review link for that game in the board sidebar or dialog. **Show game review** can also verify a final PGN from the public archives when no clock is running. An analysis route is accepted as a review context. The PGN result marker `*` alone does not establish completion.
2. The extractor reads consecutive moves and normalizes piece symbols, castling and annotations. When extraction fails it can search the latest two public monthly archives for each detected player. This runs on request for analysis, download or toolbar recovery.
3. The worker checks for a cached report or existing session link before importing. It deduplicates concurrent imports by game ID. If Lichess rejects page-generated PGN, the observer retries once with a different archived PGN for the same game.
4. A background Lichess tab opens with a marker. Its content script removes the marker and looks for the analysis button for up to six seconds. A session flag prevents repeated clicks. The worker checks the game export independently.
5. Normal polling allows 16 attempts with 2.5 seconds between attempts. Network latency adds time. A browser alarm provides a follow-up check and handles rate limiting. Reports with evaluations but missing player summaries can still render.
6. The worker caches the normalized report and sends a tab message. While waiting, the panel checks local storage every five seconds for up to 18 checks. Older cached judgments missing the best-move field can be upgraded from the existing Lichess export.
7. Selecting a key move attempts a direct move-list click. If needed, the extension advances or rewinds through native controls. A newer selection cancels an older jump. The panel may still work when board navigation is unavailable.

## Permissions and data

| Access | Purpose |
| --- | --- |
| identity | Browser-managed Lichess authorization redirect |
| storage | Account, report cache and session state |
| alarms | Resume analysis checks and retry after rate limiting |
| www.chess.com | Read supported game pages, display the panel and navigate replay controls |
| api.chess.com | Look up public player profiles for avatars and public archives for PGN |
| lichess.org | Authorize, import PGN, request analysis in the game tab and retrieve reports |

The worker opens and focuses the analysis tab by ID without the broad tabs permission. The review panel discloses the Lichess game transfer before the Analyze button.

The OAuth request currently includes `preference:read`. Review its necessity before release. Local storage contains the access token, username, connection time and reports keyed by Chess.com game ID. Reports can include move notation, evaluations, comments, best moves, opening, game link and summary statistics. Extension session storage associates game IDs and browser tabs. The Lichess tab uses session storage to record an analysis request.

Disconnect attempts token revocation before removing account data. Clearing analysis cache removes local report entries independently. It does not delete remote games or session links. Do not publish access tokens, personal game records or browser profile files.

## Verification and maintenance

Open [tests/panel.html](../tests/panel.html) locally to run Shadow DOM checks. Open [tests/review.html](../tests/review.html) for the sample board. From the repository root, run these scripts with a JavaScriptCore shell that supports `load`.

```sh
jsc tests/finished-game.js
jsc tests/players.js
jsc tests/replay.js
jsc tests/oauth.js
jsc tests/import.js
jsc tests/sync.js
jsc tests/navigation.js
jsc tests/overlay.js
```

These checks simulate page and browser APIs. Before publishing, test a fresh unpacked install in Chrome and Brave with a real finished game. Confirm consent and disconnect, archive fallback, completed and pending imports, cache clearing, navigation across both colors, edge-square badges, flipped boards, narrow screens and transitions between games. Confirm an unfinished ordinary game does not offer analysis. Check that a failed export or unavailable button leaves a recovery path.

### Troubleshooting

- **Board out of sync** — close any dialog, expand the move list and select the move again. The extension checks the selected row and available piece locations before drawing. Layout changes or an unrecognized variation can prevent synchronization.
- **No arrow** — check whether the selected judgment includes a recommendation. A cached report may need a connected account to refresh. The browser must expose a visible board.
- **No report** — inspect the Lichess tab for computer analysis availability. Retry from the panel after analysis completes. A rate limit may delay the result.
- **Changes missing** — reload the unpacked extension and refresh the game tabs. Inspect the extension worker for request errors and the game tab for panel errors.

See the [publishing checklist](PUBLISHING.md) and [privacy policy](PRIVACY.md) before distribution.
