# Acknowledgments

| Who | What | How Trade Center Master uses it |
|---|---|---|
| Mike's Studios | Mike's QoL Toolbox for Planet Zoo 2 (PZ2QoL) | Trade Center Master reworks PZ2QoL's Market desk and Market lister. Its code starts as PZ2QoL's, ported with names changed only, then changed step by step (`docs/2026-12-08 Trade Center Master release 1 plan.md`): from T1, `scores.js`, `pricing.js`, `repricecore.js` (as `reprice.js`), `listercore.js` (as `deskcore.js`), `ui.js` and their tests; fork `bendoerr/planet-zoo-2-mods` commit d9e56bf. Each ported file names its source. |
| Ben Doerr | [Gene Lens Master](https://github.com/bendoerr/GeneLensMaster) | The gene score and the gene read Trade Center Master copies (spec 8.3), so its scores match Gene Lens Master's badges. |
| Ben Doerr | [BEAST](https://github.com/bendoerr/BEAST) | Loads Trade Center Master onto the game's pages; builds its pack (`tools/build_pack.py`). |
| OpenNaja and contributors | cobra-tools | Reading and building the game's archives (OVL files). |

Planet Zoo 2 is a game by Frontier Developments. Trade Center Master is unofficial and not affiliated with Frontier.
