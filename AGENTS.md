# Agent guide: Trade Center Master

Read this first. Updated: 2026-12-15.

## 1. Bottom line

1.1. Trade Center Master (TCM) is a Planet Zoo 2 mod: the Market mod, loaded through BEAST. Spec: `docs/2026-12-07 Trade Center Master spec.md`. Build plan: `docs/2026-12-08 Trade Center Master release 1 plan.md`. Work the plan's steps in order; each step is one PR.

1.2. Sister repos: `bendoerr-planetzoo2-mods/BEAST` (the loader; its phase 4 plan points to this plan for part B), `bendoerr/planet-zoo-2-mods` (PZ2QoL at `d9e56bf`: the reference for what the game allows; read, never copied, plan 3.9), `bendoerr-planetzoo2-mods/GeneLensMaster` (TCM matches its gene score and read, never imports them; spec 8.3).

1.3. If the codebase or the game contradicts a step, stop, record the deviation and its reason in the plan's section 9, then continue.

## 2. Rules

2.1. Never write to the game install or the Saves folder, except installing a mod into `<install>\Win64\ovldata\<Mod>`, only while the game is closed, after backing up the mods already there. PZ2QoL and BEAST's set are never installed together.

2.2. Do not commit game files or text extracted from the game (unpacked UI, Lua, localisation). They are Frontier's.

2.3. Branches and PRs; squash merges; never push to `main` or tags. Commit with the global git identity; commits are GPG-signed. Never override the identity or skip signing.

2.4. Line endings: LF (`.gitattributes`).

2.5. Docs: NATO style. Bottom line first, numbered paragraphs, tables. Grade facts **proven** (seen in game), **offline** (read from game files or tested outside the game) or **guess**.

2.6. Do not change Windows security settings; the owner sets them.

2.7. Never copy PZ2QoL's code, comments or tests: it has no licence. Read it for facts (game calls, event names, data paths, timings, guards) and write TCM's own (plan 3.9).

2.8. **Every action is one click.** Buy, List, Quick trade, Quick release, Rehome, Reprice and Unlist run on their button's click, as the spec says (3.6, 6.5). No second-click confirm, no armed state, no confirm dialog. This is the owner's rule: second-click confirms were added on review (TradeCenterMaster#25, #29) and taken out again in the UI pass (UI list item 19). A reviewer who thinks an action needs a confirm raises it as a question to the owner, not a change.

2.9. **The look follows the game.** TCM's pages follow BEAST's `DESIGN.md`: the game's own colours, sizes, icons, words and controls, with BEAST's shared classes (`fieldkit.css`). A departure from the game needs the owner's explicit approval; review advice is not approval.

2.10. Commit subjects and PR titles are for readers who have never seen the plans. GitHub makes the PR title the commit subject on `main`, so write both the same way:

| Rule | Detail |
|---|---|
| Say what it does | The subject completes "If applied, this commit will …": imperative, capitalised, no full stop, no scope or prefix |
| Start with a gitmoji | The emoji itself, not its shortcode. Read the [whole list](https://raw.githubusercontent.com/carloscuesta/gitmoji/refs/heads/master/packages/gitmojis/src/gitmojis.json) and choose by intention |
| Plain words | No plan, spec, session or step codes (`T7`, `S26`, `UI list item 30`). Mods by their full names |
| Short | At most 72 characters, not counting the gitmoji but counting the PR number GitHub adds, such as ` (#102)` |
| Body | Usually none: the PR has the detail. If there is one, it says what and why, with no manual line wrapping |
| Attribution | No "Co-Authored-By: Claude" or "Generated with" lines, in commits or PRs |

2.10.1. Example: `✨ Add a one-click Quick List button to the storage panel (#17)`, not `T7: Quick List in the game's storage panel (spec 5)`.

## 3. Environment

| Item | Path |
|---|---|
| Game install | `D:\SteamLibrary\steamapps\common\Planet Zoo 2` |
| Mods folder | `<install>\Win64\ovldata` |
| cobra-tools and its Python | `C:\Users\Rowl\Projects\Helix\cache\tools` (`cobra-tools`, `venv`) |
| Lua 5.3.6 | cobra-tools' `modules\formats\utils\luadec\lua.exe`; CI runs the same tests on every PR |
| PZ2QoL reference checkout (parity, `PZ2QOL`) | `C:\Users\Rowl\Projects\Helix\cache\pz2qol-ref` (sparse: `mods/PZ2QoL/UI`, `mods/PZ2QoL/Main`; at `d9e56bf`) |
| Gene Lens Master checkout (parity, `GENELENS`) | `C:\Users\Rowl\Projects\GeneLens` (at `738ad2a`) |

## 4. Commands

| Task | Command (from this repo's root unless said) |
|---|---|
| Build the pack | from a BEAST checkout: `C:\Users\Rowl\Projects\Helix\cache\tools\venv\Scripts\python.exe tools\build_pack.py --cobra-tools C:\Users\Rowl\Projects\Helix\cache\tools\cobra-tools --python <same python> --src <TradeCenterMaster>\pack\TradeCenterMaster --out <scratch>` |
| Page tests (Node 22+) | `node --test "tests/**/*.test.mjs"` |
| Parity (plan 3.10) | `GENELENS=<Gene Lens Master checkout at 738ad2a> node --test tests/genes.test.mjs`; `PZ2QOL=<PZ2QoL fork checkout at d9e56bf>` for the price book and prices. A missing checkout is a counted skip; one at another commit fails. `BEAST=<BEAST checkout>` for `tests/lua/test_engine.lua` (`needsBEAST`, by BEAST's own `VersionProblem`; plan deviation 11) and `tests/lua/test_registration.lua` (the settings, by BEAST's own `Settings.Check`). Without `BEAST` they skip, unless `CI` is set or `BEAST_REQUIRED=1`: then they fail. CI checks out BEAST's `main` and sets it |
| Lua tests (Lua 5.3) | `<cobra-tools>\modules\formats\utils\luadec\lua.exe tests/lua/test_<name>.lua`; in CI, `lua5.3` |
| Test builds | Every push to `main` whose tests pass publishes the pack as a pre-release, `v<version>.<yymmddhhmmss>` (the commit's time, UTC). The version in the game does not change (`.github/workflows/ci.yml`, job `pack`, which runs BEAST's `pack.yml`) |
| Cut a release | 1. Bump `version` in `pack/TradeCenterMaster/Main/database.tradecentermasterluadatabase.lua` in a pull request and merge it. The notes list the commits since the last release; to write them by hand, add `docs/release-notes/vX.Y.Z.md`. 2. Preview: `gh workflow run release.yml -f tag=vX.Y.Z`, then read the run summary. 3. The owner pushes the tag on `main`: `git fetch origin && git tag vX.Y.Z origin/main && git push origin vX.Y.Z`. The release publishes only once CI on that commit has passed, and waits up to 20 minutes for a run still going |

## 5. Layout

| Path | What |
|---|---|
| `pack/TradeCenterMaster/Main/database.tradecentermasterluadatabase.lua` | Registers with BEAST (`AddBEASTMod`) |
| `pack/TradeCenterMaster/Main/tcm.*.lua` | The engine (from T3) |
| `pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/` | Page code (from T1) |
| `tests/lua/` | Lua tests |
| `tests/` | Node tests (`*.test.mjs`) |
