# Privacy policy for Chess Game Review Free

Last edited 29 December 2026

## Purpose

The extension helps you review completed Chess.com games using your Lichess account. It runs in your browser and communicates with Chess.com and Lichess. This build has no developer-operated backend, advertising or analytics.

## What the extension reads and sends

- On supported Chess.com game pages, it reads the game page URL and game ID, result, player names, board orientation, visible moves, move labels and available player images. It uses these details to prepare the game record and display a review.
- If the page lacks usable moves, the extension can request public game archives from Chess.com using the displayed player names. This lookup can run when you choose Analyze with Lichess, Download PGN or Show game review. Download PGN saves a local file without submitting the game to Lichess. It searches the latest two available monthly archives for the relevant game.
- When displaying a review, the extension tries to reuse profile pictures on the page. If needed, it sends player names to the Chess.com public profile API to retrieve avatar URLs. Images may load from Chess.com or images.chesscomfiles.com.
- Connecting to Lichess uses its authorization flow. The extension obtains an access token and account username. It does not request your password.
- Selecting Analyze can send a PGN game record to Lichess. This can include names, moves, results and other game metadata. Imported games may be publicly accessible. Only submit games you are comfortable sharing. The extension opens the game on Lichess, attempts to request computer analysis and retrieves analysis data. Existing reports may be refreshed from Lichess to recover suggested moves.

## Storage and control

The extension stores your Lichess username, token, connection timestamp and cached reports in local extension storage. Reports include game identifiers, links, moves, evaluations and other analysis details. Browser session storage tracks related tabs, imports and retries. A session flag on the Lichess page helps prevent duplicate requests.

Select **Clear analysis cache** to remove local reports. Select **Disconnect** to revoke the Lichess token and remove saved account details after successful revocation. These are separate controls. Removing the extension clears its local extension storage. Neither clearing reports nor disconnecting removes games already imported to Lichess.

The extension uses game URLs and identifiers to match a report to the selected game and reopen the corresponding Lichess position. It does not build a general browsing history or log clicks, keystrokes or scrolling for analytics.

The extension follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use), including its Limited Use restrictions. It uses and transfers data only to provide or improve the game review features described here. It does not use that data to determine creditworthiness or for lending.

The extension does not sell user data or use it for advertising. It uses the data described here to provide game reviews. Chess.com and Lichess operate their respective services independently.

## Contact

For privacy questions, contact the publisher using the developer contact information on the [Chrome Web Store listing](https://chromewebstore.google.com/detail/lmnjghpmnffklccjgjpcdiciaodgmpgf). Please do not send passwords, access tokens or private games.
