# Trade Center Master: release 1 plan (2026-12-08)

Status: approved (2026-12-08), draft 3 with its nit fixed. The reviews are in section 11. Builds release 1 of the [spec](2026-12-07%20Trade%20Center%20Master%20spec.md) (draft 7, `23a0d0b`) and the BEAST parts it needs, in one plan (owner, 2026-12-08). It replaces the part B steps drafted in `bendoerr/BEAST#57`.

## 1. Bottom line

1.1. Release 1 (spec 6.7): the Storage tab's buttons, Quick List, the Sales Desk, the Trades Desk, and Market Insights with Bargains and Buy. Not Trends or Sold.

1.2. TCM needs four BEAST parts (spec 8.1, 8.2): E7 server errors, E4 settings with the global pause, E8 component hooks, E1 mod pages. Each is built in BEAST just before the first TCM step that uses it.

1.3. Three stages, each ending in a Franchise session:

| Stage | Builds | Session |
|---|---|---|
| 1 | Engine, prices, Quick List | S26: the first listings |
| 2 | Pages, settings page, both desks | S27: every desk action |
| 3 | Market Insights, Bargains, Buy | S28: release 1 whole; review point B |

1.4. **Deviation clause:** if the codebase or the game contradicts a step, stop, record the deviation and its reason in section 9, then continue.

## 2. Approach

Port first, then change. Game-touching code is copied from PZ2QoL at `d9e56bf` with only its names and the imports the map (5.2) replaces changed, in its own commit, with its PZ2QoL tests; the spec's changes follow as separate commits, so each diff shows one change against proven code (spec 1.1, 7). Every module a ported file imports has a fate and a step in the map, so no step needs one a later step brings. The engine and prices need no page, so they come first. Quick List then proves real listings, refusals and the pause with one row in the game's own panel. Mod pages, the riskiest BEAST part, come once the actions are proven. Buy, the one new game action besides Rehome, comes last.

## 3. Decisions

| # | Decision | Reason |
|---|---|---|
| 3.1 | Each BEAST part in its own BEAST PR, with a test mod in `lab/p4/`, just before its first use | Owner, 2026-12-08. A part built ahead may go unused, as E11 was |
| 3.2 | **E1 pages are panels in the hub page,** not separate views. E1's API stays: `pages` in the registration; `Show`, `Hide`, `Send` | PZ2QoL's desk is such a panel ("own DOM under `<body>`", `marketdesk.js:20`) and works daily. Separate views crashed at quit in the lab (BEAST spec 2.62–2.63). Every TCM page is in the trade centre |
| 3.3 | E1 builds `where = "hub"` only | Park pages wait for Zoo Breeding Master |
| 3.4 | BEAST's settings page opens from a gear in each TCM page header (`beast.settings.open(mod)`): the global pause, then the mod's settings. No main-menu entry yet | TCM is its only user. Settles #57's 3.14 for this release |
| 3.5 | CI as BEAST's: Lua 5.3 compile and tests, Node 22 and 24 | The engine is Lua; Lua isn't installed locally |
| 3.6 | Layout as Gene Lens Master's: `pack/TradeCenterMaster/`, Lua `Main/tcm.*`, page code `js/mods/tcm/` | One pattern across the owner's mods |
| 3.7 | The engine reaches BEAST through the registration: `hooks` for its storage-mode patches, `onPage` for the hub view, E7 for refusals | BEAST already offers `hooks` (phase 2) and `onPage(oView, sWhere)`, once per view (BEAST Debug uses it) |
| 3.8 | PZ2QoL's settings (`prefs.js`) and pace (`pace.js`) are not ported: settings come from E4, the pace from the global pause | One reader per setting (spec 5.2, 8.2) |

## 4. Traceability

| Spec | Requirement | Steps |
|---|---|---|
| 7 | Engine: five kept jobs, `rehome`, `buy`; rules; crash guards | T3, T4, T5, T15 |
| 8.3 | The copies | T1, T6 |
| 6.8; 3.8–3.10 | Price book; price rules, the 0 rule, confidence | T7, T8 |
| 8.2, 8.1 E7 | Global pause; refusals | B1, B2, T4, T9 |
| 2.1, 5, 8.1 E8 | Toolbar buttons; Quick List | B3, T10, T11, T13, T14 |
| 8.1 E1, E4; 5.2 | Pages, X and Esc; settings and defaults | B2, B4, B5 |
| 3, 4 | Sales Desk; Trades Desk | T11, T12, T13 |
| 6.1–6.6 | Market Insights, Bargains, Buy | T14, T15 |
| 11.4 | First-session checks | S26, S27, S28 |
| BEAST plan P7, P9 | A failing part switches off alone; clean quits | B1–B4; every session |

## 5. Steps

5.1. One PR per step, squash-merged: B in `bendoerr/BEAST`, T here. Every pack builds and every test passes after each. PZ2QoL files are at `d9e56bf`: page code in `mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/`, Lua in `mods/PZ2QoL/Main/`, tests in `tests/`. Steps run in order, by one agent with this whole plan. Sessions follow BEAST phase 4 plan 2.3, and each writes a report in BEAST's `docs/experiments/`.

5.2. **Dependency map:** every module the ported files import, and its fate.

| PZ2QoL module | Fate | Step |
|---|---|---|
| `scores.js`, `pricing.js`, `repricecore.js`, `listercore.js`, `ui.js`; tests `pricing`, `reprice`, `listercore` | Port | T1 |
| `pricebook.js`, `game.js` | Port. `game.js`'s `readAnimal` takes spec 8.3's gene read in T6 | T2 |
| `debuglog.js` | Replace: `log.js`, its two names (`dlog`, `logPriceDecision`) as no-ops. PZ2QoL logs only in debug builds | T2 |
| `errors.js` | Replace: `report.js`, its three names (`breadcrumb`, `reportError`, `onErrorReported`); `reportError` shows BEAST's banner | T2 |
| `pz2qol.lister.lua`, `pz2qol.marketpeek.lua`, `listerlua.js`; `tests/lua/test_lister.lua` | Port | T3 |
| `pz2qol.core`: `AddModulePatch`; `Mark`, `Log` | Replace: BEAST `hooks`; no-ops | T4 |
| `pz2qol.hub`: `oFrontEndUI`; its calls to `Lister.Attach`, `MarketPeek.Attach` (`pz2qol.hub.lua:411-416`) | Replace: TCM's `onPage` keeps the view and attaches both | T4 |
| `pz2qol.errors`: `AddServerErrorListener` | Replace: E7 | T4 |
| `kinpanel.js`, `speciesnames.js`, `speciesnamecore.js` | Copy, as spec 8.3. From `kinpanel.js` only the scroll code; its `kincore.js` and `kinplannercore.js` imports serve its count badge (`:116-122`) and stay behind | T6 |
| `kin.js` | Cut (spec 8.3) | T6 |
| `lister.js` | Cut: the market check and listing exports to `market.js`; the Market Lister's panel stays behind (spec 5.4) | T9 |
| `prefs.js`, `storecore.js`, `pace.js` | Replace: E4 and the global pause (3.8) | T9, T11 |
| `listfilter.js`, `rangeslider.js`, `marketdesk.js`, and `marketreprice.js`, `repricerun.js`, which `marketdesk.js` imports (`:50-51`) | Port | T11 |
| `cover.js` | Cut with the panel | T9 |
| `pz2qol.css` | Port the rules for the classes a step first renders, prefix `PZ2QoL_` → `TradeCenterMaster_` (`ui.js`'s since T1) | T10, T11, T14 |

5.3. **Stage 1**

| # | Step | Files | Verify |
|---|---|---|---|
| T0 | Scaffold: registration (`AddBEASTMod`, `TradeCenterMaster`), CI | `Manifest.xml`, `Main/database.tradecentermasterluadatabase.lua`, `.github/workflows/ci.yml`, `AGENTS.md` | CI green; the pack builds (BEAST `tools/build_pack.py`) |
| T1 | Port the pure page code (5.2) | `scores.js`, `pricing.js`, `reprice.js` ← `repricecore.js`, `deskcore.js` ← `listercore.js`, `ui.js`; their tests | The ported tests pass; the diff is names only |
| T2 | Port the book and the game reads; the two shims (5.2). `reportError` calls BEAST's banner, which exists today (`js/beast/banner.js`, `showBanner`) | `pricebook.js`, `game.js`, `log.js`, `report.js` | New Node tests (PZ2QoL has none for these): the book's merge, ageing and cap; one `readAnimal` row. The diff is names and mapped imports only |
| T3 | Port the engine and Refresh prices. Nothing loads it until T4 | `tcm.lister.lua`, `tcm.marketpeek.lua`, `enginelua.js` ← `listerlua.js`; `tests/lua/test_engine.lua` ← `test_lister.lua` | The ported Lua tests pass; the diff is names only. CI first gains the bare-global check (BEAST spec 2.56), a copy of BEAST `build_pack.py`'s `unsafe_globals` in `tools/`, shown red on a planted bare global (TCM#6 review) |
| B1 | E7: one server-error receiver, as PZ2QoL's proven one (`pz2qol.errors.lua`). A mod listens with `handle:AddServerErrorListener(fn(nError, sName, nRequestType))`, PZ2QoL's shape; a banner | `beast.errors.lua`; `lab/p4/ErrorTest` | Lua tests: a captured error replayed to two listeners |
| B2 | E4's fields and read path; the global pause, 1.5 s, never under 1 s. No page | `beast.settings.lua`, `js/beast/settings.js`; `lab/p4/SettingsTest` | Defaults; the floor; a change heard by Lua and page |
| T4 | The seams (5.2, 3.7): `hooks` around `StartScreen.Globe.AnimalStorageHubMode`'s `TransitionIn`, `TransitionOut`, `Advance`, and the quick-trade and release wraps (`tcm.lister.lua:3890`); `onPage` for `hub` keeps the view and calls both `Attach`; refusals through B1. With no `Core`, `Mark` and `Log` do nothing and `Core.bTrace` reads false (`:188`, `:196`) | `database.tradecentermasterluadatabase.lua`, `tcm.lister.lua`, `tcm.marketpeek.lua`, `test_engine.lua` | Lua tests, faking these BEAST seams: attached on each view; a page question answered; a refusal reaches the engine; the registration's `needsBEAST` accepted by BEAST's `VersionProblem` (TCM#6 review) |
| T5 | Engine changes (spec 7): drop `rename`; no fall-back price, so a 0 lists nothing (`priceFor`, `:1288`); `rehome`, with a hook on `OnRehomeAnimals` for the 10 s quiet (3.12) | `tcm.lister.lua`, `test_engine.lua` | Each job; a 0 skipped; Rehome only when offered; the 1 s, 40-row and 10 s guards; Franchise only, except `check` |
| T6 | The copies (spec 8.3): the gene read in `game.js`'s `readAnimal` (Gene Lens Master `badge.js:29-44` at `e81445e`); `makeScroll`, `restoreScroll`, `trunc` from `kinpanel.js`, with their helpers (`maxScroll`, `scrollBoxTo`, `updateBars`, `wheelScroll`, `dragThumb`); species names from `speciesnames.js` and `speciesnamecore.js` | `game.js`, `scroll.js`, `species.js` | The pinned raw rows, through `readAnimal`, give Gene Lens Master's numbers |
| T7 | Book changes (6.8): CC listings from players only; V, L, F, I and the listing ID as fields; in memory | `pricebook.js` | Frontier Zoo and cash out; 12 h; 3,000; an out-of-range gene scores as Gene Lens Master's badge |
| T8 | Price changes (3.8–3.10): 6 comparables after widening; no 3%, no blend; 0 is no price; six rules; confidence | `pricing.js`, `reprice.js` | Fixed books: with 6 or more per group, the default within one rounding step of PZ2QoL's desk price; 0 for 4 normal and 3 colour-morph listings priced for a normal animal; each rule and level |
| B3 | E8: `addComponentHook({ mod, component, after })` on the preact hook `rows.js` uses; each mod's code in its own try/catch, off after repeated errors | `js/beast/hooks.js`, `rows.js`; `lab/p4/PanelHookTest` | Two hooks on one panel; a failing hook off, the other kept |
| T9 | Cut `lister.js` (5.2): `checkMarketFor`, `checkMarketForAll`, `getMarketCheck`, `getMultiMarketCheck`, `isMultiCheckBusy`, `stopMultiCheck`, `priceCheckOf`, `isPriceCheckFresh`, `PRICE_CHECK_FRESH_MS`, `isFranchise`, `isListingBusy`, `identityOf`, `storageRows`, `listAnimals`, `stopListing`, with their helpers. Settings from E4, the pace from the pause | `market.js` ← `lister.js` | The kept functions' diff is names and mapped imports only |
| T10 | Quick List (5), new UI: its row on E8; badge, dot, Refresh prices; disabled at 0, in a run, outside Franchise; lists through `listAnimals` with the defaults (5.2) | `quicklist.js` | The disabled rules; the job line |
| S26 | Quick List lists animals and meets a refusal; the pause; the guards' waits; the engine's hello after each world change; quits on every path; A-B timing on Storage and Trading. 11.4: the Vitality label; Frontier Zoo's source value; a listing ID across sightings; the book across a zoo load. S25's open item (6.4), tracked apart: its result doesn't hold stage 2 | | The report |

5.4. **Stage 2**

| # | Step | Files | Verify |
|---|---|---|---|
| B4 | E1 as hub panels (3.2, 3.3): `pages`; `Show`, `Hide`, `Send`; X and Esc close the page only; pages removed at world end | `beast.modpages.lua`, `js/beast/pages.js`; `lab/p4/PageTest` | Tests. PageTest in game: Esc, X, a quit with it open |
| B5 | E4's settings page (3.4); Copy, Paste, Forget | `js/beast/settingspage.js` | Node tests |
| T11 | Port the Sales Desk with the Trades Desk's two files it imports (5.2), then the Sales Desk's spec changes (3.1–3.7): header, X, Esc, gear; columns; its button; Check storage, Read storage again | `salesdesk.js` ← `marketdesk.js`; `tradesdesk.js` ← `marketreprice.js`; `repricerun.js`, `listfilter.js`, `rangeslider.js` | Rows, filters, counts |
| T12 | Sales Desk actions (3.8, 3.11, 3.12): List N, 0s left out; Quick trade and Quick release with prices; Quick rehome | `salesdesk.js` | The job lines |
| T13 | The Trades Desk's spec changes (4): its button; Reprice in two phases, a 0 never taken off; Unlist | `tradesdesk.js`, `repricerun.js` | A 0 stays listed; the unlist job |
| S27 | Every desk action; X and Esc; a quit with each desk open; a setting across a restart; A-B timing. 11.4: what Rehome pays | | The report |

5.5. **Stage 3**

| # | Step | Files | Verify |
|---|---|---|---|
| T14 | Market Insights (6.1–6.4, 6.6), new UI, and its button; Quick List's magnifier | `insights.js`, `chart.js` | On a fixed book: stats, premiums, ladder, price steps |
| T15 | Bargains (30%, a setting; Medium or High only; own listings out; margin). Buy (6.5): select, wait at most 10 s, the game's gate, buy | `insights.js`, `tcm.lister.lua` | Lua: each gate; the 10 s failure; no second buy. Node: Bargains |
| S28 | Buy one listing; every job from every screen; quits on every path with each page open; A-B timing. 11.4: a sale fee; listing again at once | | The report. Review point B follows |

## 6. Findings

6.1. This repo holds the spec only. Locally Node runs; Lua doesn't.

6.2. BEAST has the data layer, store, row helper (whose preact hook E8 reuses), `hooks`, `onPage`, ticks, world and fail-safe. None of E1, E4, E7, E8 exists. `lab/p4/` holds ParkTick only.

6.3. The port is large: `pz2qol.lister.lua` is 159 KB and its tests 169 KB; the desks' page code about 7,900 lines.

6.4. S25 left one item open: f, the Market next page, closes after an A-B with three A starts (`bendoerr/BEAST#60`, row f).

6.5. Esc leaves Animal Trading & Storage today; PZ2QoL's desk never catches it (spec 3.1).

6.6. The game may replace a module's table after an early load, so a patch set once may never run (BEAST spec 2.57). BEAST's `hooks` re-check every hooked module after each manager load and around `SetModes`, and put their dispatcher back where it is missing (`beast.dispatcher.lua:33`, `:555-567`). `onPage` runs once per view. S26 checks the engine's hello after each world change.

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
| 1 | T0, 3.5 | Lua 5.3.6 runs locally: cobra-tools bundles it (`modules/formats/utils/luadec/lua.exe`), as BEAST's tests already note. CI stays, so every PR runs the Lua tests | 3.5 said Lua isn't installed locally. Found when T0's test ran |
| 2 | T0 | `CLAUDE.md` (`@AGENTS.md`) added beside `AGENTS.md` | Gene Lens Master's pattern (3.6): it loads the guide for agents |
| 3 | T0 | The Node job passes with no page code and no page tests; once page code exists, an empty test set fails | T0 has no page code yet. BEAST's job refuses an empty set, which would fail here until T1 |
| 4 | T0 | `.github/dependabot.yml` added, a copy of BEAST's, so the action pins stay current | Old Man on TCM#6 |
| 5 | T1 | `LICENSE` (MIT) and `ACKNOWLEDGMENTS.md` added | The first ported code: it credits PZ2QoL, which has no licence file, as Gene Lens Master does |
| 6 | T1 | Each ported file gets a header naming its source, with links to that repo's docs and engine; `ui.js`'s class prefix `PZ2QoL_` becomes `TradeCenterMaster_` | The header keeps the source checkable; the prefix is the mod's name |
| 7 | T1 | 5.2 gains `pz2qol.css`: the classes `ui.js` emits need its rules, renamed, where they first render | Old Man on TCM#7: the map listed JS imports only |

## 10. Changes for BEAST's docs

When this plan merges: BEAST phase 4 plan 1.3 and 5b point here, and #57 closes. When B4 lands: 3.2's change to E1 goes in that plan's section 9.

## 11. Reviews

11.1. **On draft 1 (`a3116f7`):** changes requested by Old Man and Lilith; Kitten commented.

| Reviewer | Note | Draft 2 |
|---|---|---|
| Old Man, Lilith 2 | Ported files import modules no step brings | 5.2, the map; T1, T2 |
| Lilith 1, Kitten inline | The engine's seams to `pz2qol.core`, `.hub`, `.errors`, and the hub module's `Attach` calls | 3.7, T4; 6.6 |
| Lilith 2 | `listerlua.js` needs `listercore.js` before T7 | T1 ports it first |
| Lilith 3 | `lister.js` is the dropped panel | T9 cuts it to the named exports |
| Lilith 4 | Two places for settings | 3.8 |
| Lilith 5 | The trap case for the 0 rule | T8 |
| Lilith 6 | T1 builds the engine but nothing loads it | T3 says so |
| Lilith 7 | E7's shape | B1: PZ2QoL's listener shape |
| Lilith 8 | S25's item shouldn't hold stage 2 | S26 |
| Lilith, question | Who runs the steps? | 5.1: one agent, in order |
| Kitten inline | `game.js`'s reader is the raw one | 5.2, T6, T7 |
| Kitten, Old Man | Port `test_lister.lua`; T3's sources; Quick List's source | T3; T6; T10: new UI on `listAnimals` |

11.2. **On draft 2 (`a3904f0`):** approved by Old Man; changes requested by Lilith; Kitten commented.

| Reviewer | Note | Fix |
|---|---|---|
| Lilith, Kitten, Old Man | `marketdesk.js` (T11) imports `marketreprice.js` and `repricerun.js` (`:50-51`), ported at T13. Kitten and Old Man ordered all 68 import edges by step: these two are the only late ones | 5.2, T11 port both unchanged; T13 keeps the Trades Desk's spec changes |
| Old Man | `kinpanel.js`'s `kincore` and `kinplannercore` imports | 5.2: they serve its count badge and stay behind |
| Old Man | `Core.bTrace` | T4: reads false with no `Core` |
| Old Man | T2's banner before B1 | T2: BEAST's banner exists today (`banner.js`); E7 adds only the receiver |
| Kitten, inline | The scroll copy needs four helpers | T6 names them |
| Kitten, inline | T2's tests are new | T2 names what they pin |

11.3. **On `3394a37`:** approved by all three. Lilith's nit: T6's helpers include `maxScroll` (`kinpanel.js:129`); added.
