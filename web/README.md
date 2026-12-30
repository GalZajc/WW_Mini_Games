# WW Mini Games on Cloudflare

The Electron app and the site load the same game modules, models, controls and styles from the main repository. Edit games under `renderer/games/<id>`. The web build discovers each config.json, preserves the hidden flag in the gallery and provides direct links by directory name. For example, use `/cliff-bumpers`, `/tabletop/chess` or `/reromo-tetris/survival/mobius`. The current browser address can be shared.

The web folder supplies the browser storage and networking adapters, the Worker and the web-specific Cliff Bumpers menus and multiplayer layer. The separate ChatGPT Sites checkouts are not build inputs. Never edit generated files under dist. Browser settings and records belong to the origin and device. Desktop data is not deployed.

## Cloudflare Workers Builds

Connect the GitHub repository GalZajc/WW_Mini_Games, production branch main, Worker name ww-mini-games, root directory web, Node.js 22.16 or later. Use the build command `npm run build` and deploy command `npm run deploy`. The build reads the repository root lockfile for Three.js and skips Electron installation. The deployment creates the SQLite-backed Room binding. There are no API tokens in source. Cloudflare's GitHub integration triggers builds on push. Check the deployed revision at `/_ww-build.txt` against the commit on main.

## Local verification

From Windows PowerShell, start the local Worker with

```powershell
Set-Location -LiteralPath 'C:\Users\galza\Igre\pc\Moje Igrce\WW Mini Games\web'
npm ci
npm run build
npx wrangler dev --local --ip 127.0.0.1 --port 8895
```

Open http://127.0.0.1:8895 or run the network and routing checks in another PowerShell window.

```powershell
Set-Location -LiteralPath 'C:\Users\galza\Igre\pc\Moje Igrce\WW Mini Games\web'
node test.mjs
```

WebSocket rooms end when the host disconnects. The two-player adapters use WebRTC when available and relay through the Worker otherwise. Browser phone controllers use the secure controller link supplied in the game. A direct connection can disclose network addresses to the other player. Share invitations only with intended players.
