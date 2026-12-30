# Naučeni vozniki za Cliff Bumpers

Vozniki stopenj 8, 9 in 10 so se naučili voziti v igrah drug proti drugemu (PPO). Vse nastavitve učenja so v `config.json`.

| Datoteka | Kaj dela |
|---|---|
| `sim.py` | pravila igre (`rules.js`) v Numbi, tisoče iger hkrati, naključna fizika, število avtov in obrisi aren |
| `shapes.mjs` | zapiše obrise aren v `shapes.json` |
| `verify.mjs`, `verify.py` | primerjata `sim.py` s pravo igro (gibanje in to, kar voznik vidi) |
| `brain.py`, `train.py` | mreža in učenje; vsak zagon piše v `OUTPUT/<ime>_<čas>` |
| `export.py`, `check.mjs` | zapišeta mrežo v `renderer/games/cliff-bumpers/minds.js` in preverita, da v igri odgovarja enako |
| `match.mjs` | tekme med vrstami voznikov po pravih pravilih v vseh arenah |
| `ladder.mjs` | izmeri, koliko so stopnje igre močne na skupni lestvici; po njej so nastavljene v `driver.js` (`CRAFT`, `master`) |
| `tournament.py` | shranjene voznike pomeri med sabo in nariše, kako je njihova moč med učenjem rasla |

Po vsaki spremembi pravil v `rules.js` je treba enako spremeniti `sim.py`, pognati primerjavo in voznike naučiti znova.

```powershell
cd "C:\Users\galza\Igre\pc\Moje Igrce\WW Mini Games\tools\cliff-drivers"; node verify.mjs OUTPUT\verify.json; python verify.py OUTPUT\verify.json
```
