# Pocket Arcade

## Two-Player Grid Games

Run `npm run build` followed by `npm start` to serve both the arcade and its room API. The server listens on port 4173, or the port supplied in `PORT`. For play over the internet, use a single Node server behind a public HTTPS address and open the arcade at that address before creating an invite. On the same Wi-Fi, players can use the host computer’s LAN address instead.

### Hosting the web app on Vercel

Vercel's static build cannot host the in-memory room API. Deploy the app as a static Vercel site and run the Node server from this repository on a separate persistent Node host (not as a serverless function). Keep the room server to one instance because room state is stored in memory.

Set these environment variables:

- In Vercel, set `VITE_ROOM_API_URL` to the room server's HTTPS origin, for example `https://pocket-arcade-api.example.com`, then redeploy the site.
- On the room server, set `ROOM_ALLOWED_ORIGIN` to the exact Vercel site origin, for example `https://pocket-arcade.vercel.app`.

Build the room server with `npm ci && npm run build` and start it with `npm start`. The API allows requests from the configured site origin; invite links continue to use the Vercel site URL.

Choose **Local play** for two players sharing one device, or **Play online** to create and share a room invite for Tic Tac Toe, Connect Four, Gomoku, Chess, or Rek. Local grid rounds start with X and alternate turns; Chess starts with White. Use **New round/game** to reset. Online grid players choose X or O after joining, while Chess and Rek players choose White or Black; the same side cannot be chosen twice. Chess validates legal moves and supports castling, en passant, pawn promotion, checkmate, and draw conditions. Rek is played on the pictured 8×8 starting formation; its star pieces and king slide orthogonally. Capture by sandwiching an opposing line between your pieces, by moving into the gap between two opposing pieces, or by surrounding a connected group with no empty neighboring squares; taking the king wins. Optional Min Rek Chanh rules require a capture whenever one is available. Connect Four uses a seven-column, six-row board with gravity. Gomoku has no edge: its 15×15 visible window can be panned by dragging or with the arrow keys, and players can continue placing stones in any direction. Five in a row wins. Restarting an online round clears both sides so players can choose again. If the invited player leaves, the current round ends and the host can share the invite again. If the host leaves, the invited player is returned to the arcade with an alert. Deliberately returning to the arcade ends the seat immediately; when the browser delivers a page-exit event, closing or refreshing gives the player four seconds to reconnect before departure takes effect. Page-specific session IDs prevent a delayed exit from an older page from disconnecting a refreshed player. Polling heartbeats remain as a fallback and release inactive seats after five minutes. Rooms are kept in server memory and expire after two hours without requests or when the server stops. Existing Tic Tac Toe invite links without a game parameter remain valid.

## Sudoku

Sudoku counts each changed number entered in an editable square as an attempt; notes, erases, unchanged entries, and undo are not counted. The timer runs continuously while a puzzle is open and stops when it is solved. The fastest completion time and the attempt count for that record are saved locally, separately for Easy, Medium, and Hard.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Run Tests

```sh
npm test
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```

