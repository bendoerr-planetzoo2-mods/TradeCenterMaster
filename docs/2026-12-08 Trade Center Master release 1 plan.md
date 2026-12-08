# Trade Center Master: release 1 plan (2026-12-08)

Status: draft 1. Builds release 1 of the [spec](2026-12-07%20Trade%20Center%20Master%20spec.md) (draft 7, `23a0d0b`) and the BEAST parts it needs, in one plan (owner, 2026-12-08). It replaces the part B steps drafted in `bendoerr/BEAST#57`.

## 1. Bottom line

1.1. Release 1 (spec 6.7): the Storage tab's buttons, Quick List, the Sales Desk, the Trades Desk, and Market Insights with Bargains and Buy. Not Trends or Sold.

1.2. TCM needs four BEAST parts (spec 8.1, 8.2): E4 settings with the global pause, E7 server errors, E8 component hooks, E1 mod pages. Each is built in BEAST just before the first TCM step that uses it.

1.3. Three stages, each ending in a Franchise session:

| Stage | Builds | Session |
|---|---|---|
| 1 | Engine, prices, Quick List | S26: the first listings |
| 2 | Pages, settings page, both desks | S27: every desk action |
| 3 | Market Insights, Bargains, Buy | S28: release 1 whole; review point B |

1.4. **Deviation clause:** if the codebase or the game contradicts a step, stop, record the deviation and its reason in section 9, then continue.

## 2. Approach

Port first, then change. Game-touching code is copied from PZ2QoL at `d9e56bf` with only names changed, in its own commit; the spec's changes follow as separate commits, so each diff shows one change against proven code (spec 1.1, 7). The engine and prices need no page, so they come first. Quick List then proves real listings, refusals and the pause with one row in the game's own panel. Mod pages, the riskiest BEAST part, come once the actions are proven. Buy, the one new game action besides Rehome, comes last.

## 3. Decisions

| # | Decision | Reason |
|---|---|---|
| 3.1 | Each BEAST part in its own BEAST PR, with a test mod in `lab/p4/`, just before its first use | Owner, 2026-12-08. A part built ahead may go unused, as E11 did |
| 3.2 | **E1 pages are panels in the hub page,** not separate views. E1's API stays: `pages` in the registration; `Show`, `Hide`, `Send` | PZ2QoL's desk is such a panel ("own DOM under `<body>`", `marketdesk.js:20`) and works daily. Separate views crashed at quit in the lab (BEAST spec 2.62–2.63). Every TCM page is in the trade centre |
| 3.3 | E1 builds `where = "hub"` only | Park pages wait for Zoo Breeding Master |
| 3.4 | BEAST's settings page opens from a gear in each TCM page header (`beast.settings.open(mod)`): the global pause, then the mod's settings. No main-menu entry yet | TCM is its only user. Settles #57's 3.14 for this release |
| 3.5 | CI as BEAST's: Lua 5.3 compile and tests, Node 22 and 24 | The engine is Lua; Lua isn't installed locally |
| 3.6 | Layout as Gene Lens Master's: `pack/TradeCenterMaster/`, Lua `Main/tcm.*`, page code `js/mods/tcm/` | One pattern across the owner's mods |

## 4. Traceability

| Spec | Requirement | Steps |
|---|---|---|
| 7 | Engine: five kept jobs, `rehome`, `buy`; rules; crash guards | T1, T2, T11 |
| 8.3, 6.8, 3.8–3.10 | Copies; price book; price rules, 0 rule, confidence | T3, T4, T5 |
| 8.2, 8.1 E7 | Global pause; refusals | B1, B2, T6, S26 |
| 2.1, 5, 8.1 E8 | Toolbar buttons; Quick List | B3, T6, T7, T9, T10 |
| 8.1 E1, E4; 5.2 | Pages, X and Esc; settings and defaults | B4, B5, S27 |
| 3, 4 | Sales Desk; Trades Desk | T7, T8, T9, S27 |
| 6.1–6.6 | Market Insights, Bargains, Buy | T10, T11, S28 |
| 11.4 | First-session checks | S26, S27, S28 |
| BEAST plan P7, P9 | A failing part switches off alone; clean quits | B1–B4; every session |

## 5. Steps

5.1. One PR per step, squash-merged: B in `bendoerr/BEAST`, T here. Every pack builds and every test passes after each. PZ2QoL files are at `d9e56bf`, `mods/PZ2QoL/`. Sessions follow BEAST phase 4 plan 2.3, and each writes a report in BEAST's `docs/experiments/`.

5.2. **Stage 1**

| # | Step | Files | Verify |
|---|---|---|---|
| T0 | Scaffold: registration (`AddBEASTMod`, `TradeCenterMaster`), CI | `Manifest.xml`, `Main/database.tradecentermasterluadatabase.lua`, `.github/workflows/ci.yml`, `AGENTS.md` | CI green; the pack builds (BEAST `tools/build_pack.py`) |
| T1 | Port the engine and Refresh prices, names changed only | `tcm.lister.lua` ← `pz2qol.lister.lua`; `tcm.marketpeek.lua` ← `pz2qol.marketpeek.lua`; `enginelua.js` ← `listerlua.js` | The diff against the source is names only |
| T2 | Engine changes: drop `rename`; no fall-back price, so a 0 lists nothing (`priceFor`, `:1288`); add `rehome`, with the 10 s quiet after the game's own Rehome (3.12) | `tcm.lister.lua` | Lua tests on a fake game: each job; a 0 skipped; Rehome only when offered; the 1 s, 40-row and 10 s guards; Franchise only, but `check` |
| T3 | The copies (8.3) | `scores.js`, `species.js`, `scroll.js` | The pinned raw rows give Gene Lens Master's numbers at `e81445e` |
| T4 | Price book (6.8): CC listings from players only; V, L, F, I and listing ID as fields; 12 h; at most 3,000; in memory | `pricebook.js` ← `pricebook.js` | Node tests: Frontier Zoo and cash out; ageing; the cap |
| T5 | Prices (3.8–3.10): 6 comparables after widening; no 3%, no blend; 0 is no price; six rules; confidence | `pricing.js` ← `pricing.js`; `reprice.js` ← `repricecore.js` | Fixed books: with 6 or more per group, the default within one rounding step of PZ2QoL's desk price; 0 under 6; each rule and level |
| B1 | E4's fields and read path; the global pause, 1.5 s, never under 1 s. No page | `beast.settings.lua`, `js/beast/settings.js`; `lab/p4/SettingsTest` | Defaults; the floor; a change heard by Lua and page |
| B2 | E7: one server-error receiver, as PZ2QoL's proven one; errors to mods as events; a banner | `beast.errors.lua` ← `pz2qol.errors.lua`; `lab/p4/ErrorTest` | A captured error replayed |
| B3 | E8: `addComponentHook({ mod, component, after })` on the preact hook `rows.js` uses; each mod's code in its own try/catch, off after repeated errors | `js/beast/hooks.js`, `rows.js`; `lab/p4/PanelHookTest` | Two hooks on one panel; a failing hook off, the other kept |
| T6 | Quick List (5): its row; badge, dot, Refresh prices; disabled at 0, in a run, outside Franchise; the defaults (5.2); the pause; refusals through E7 | `quicklist.js` | The disabled rules; the job line |
| S26 | Quick List lists animals and meets a refusal; the pause; the guards' waits; quits on every path; A-B timing on Storage and Trading, with S25's open item (6.4). 11.4: the Vitality label; Frontier Zoo's source value; a listing ID across sightings; the book across a zoo load | | The report |

5.3. **Stage 2**

| # | Step | Files | Verify |
|---|---|---|---|
| B4 | E1 as hub panels (3.2, 3.3): `pages`; `Show`, `Hide`, `Send`; X and Esc close the page only; pages removed at world end | `beast.modpages.lua`, `js/beast/pages.js`; `lab/p4/PageTest` | Tests. PageTest in game: Esc, X, a quit with it open |
| B5 | E4's settings page (3.4); Copy, Paste, Forget | `js/beast/settingspage.js` | Node tests |
| T7 | Sales Desk page (3.1–3.7) and its button; Check storage, Read storage again | `salesdesk.js` ← `marketdesk.js`; `deskrows.js` ← `listercore.js` | Rows, filters, counts |
| T8 | Sales Desk actions (3.8, 3.11, 3.12): List N, 0s left out; Quick trade, Quick release with prices; Quick rehome | `salesdesk.js` | The job lines |
| T9 | Trades Desk (4) and its button: Reprice in two phases, a 0 never taken off; Unlist | `tradesdesk.js` ← `marketreprice.js`, `repricerun.js` | A 0 stays listed; the unlist job |
| S27 | Every desk action; X and Esc; a quit with each desk open; a setting across a restart; A-B timing. 11.4: what Rehome pays | | The report |

5.4. **Stage 3**

| # | Step | Files | Verify |
|---|---|---|---|
| T10 | Market Insights (6.1–6.4, 6.6) and its button; Quick List's magnifier | `insights.js`, `chart.js` | On a fixed book: stats, premiums, ladder, price steps |
| T11 | Bargains (30%, a setting; Medium or High only; own listings out; margin). Buy (6.5): select, wait at most 10 s, the game's gate, buy | `insights.js`, `tcm.lister.lua` | Lua: each gate; the 10 s failure; no second buy. Node: Bargains |
| S28 | Buy one listing; every job from every screen; quits on every path with each page open; A-B timing. 11.4: a sale fee; listing again at once | | The report. Review point B follows |

## 6. Findings

6.1. This repo holds the spec only. Locally Node runs; Lua doesn't.

6.2. BEAST has the data layer, store, row helper (whose preact hook E8 reuses), ticks, world and fail-safe. None of E1, E4, E7, E8 exists. `lab/p4/` holds ParkTick only.

6.3. The port is large: `pz2qol.lister.lua` 159 KB; the desks' page code about 7,900 lines. Porting unchanged first keeps each review small.

6.4. S25 left one item open: f, the Market next page, closes after an A-B with three A starts (`bendoerr/BEAST#60`, row f). S26 runs it.

6.5. Esc leaves Animal Trading & Storage today; PZ2QoL's desk never catches it (spec 3.1).

## 7. Do not touch

- The PZ2QoL fork and Gene Lens Master: TCM copies, never imports (spec 8.3).
- Game files and saves.
- BEAST's phase 2 APIs, except additions; `lab/` except `lab/p4/`.
- Not TCM's: Bring to the trade centre (`storagefetch.js`), Find a habitat (`storagesend.js`), Market picks, Kin, Rename.
- Dropped by the spec: a saved price book (E11), E2, E3, E5, E6, E9.

## 8. Risks and rollback

8.1. **Real sales.** A wrong price can sell, and nothing undoes it. A 0 is never listed (spec 3.8), and S26 lists a few animals before any bulk run. The owner accepts test losses (BEAST D5).

8.2. **Esc** may not be catchable from a hub panel (6.5). Then X alone closes the page, recorded as a deviation.

8.3. **E8 runs in the game's busiest panels,** where S12's Market lag came from. S26 measures it.

8.4. **Rollback:** delete `Win64\ovldata\TradeCenterMaster` with the game closed and put the PZ2QoL set back (BEAST D2). BEAST's new parts do nothing without TCM.

## 9. Deviations

| # | Step | Deviation | Reason |
|---|---|---|---|

## 10. Changes for BEAST's docs

When this plan merges: BEAST phase 4 plan 1.3 and 5b point here, and #57 closes. When B4 lands: 3.2's change to E1 goes in that plan's section 9.
