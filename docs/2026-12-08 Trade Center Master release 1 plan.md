# Trade Center Master: release 1 plan (2026-12-08)

Status: draft 5. Draft 3 was approved (2026-12-08); drafts 4 and 5 take the owner's decision that TCM's code is written, not ported (3.9), and its review. The reviews are in section 11. Builds release 1 of the [spec](2026-12-07%20Trade%20Center%20Master%20spec.md) (draft 9) and the BEAST parts it needs, in one plan (owner, 2026-12-08). It replaces the part B steps drafted in `bendoerr/BEAST#57`.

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

Write, not port. TCM's code is written new, to the spec, in its own structure. PZ2QoL at `d9e56bf` is the reference for what the game allows: its game calls and their order, event names, data paths, timings, limits, crash guards and the price formula's steps (spec 1.1, 3.9, 7). Those facts are kept; its code, comments and tests are not copied (3.9). Each step names its reference files and the facts it keeps (5.2). Where the spec asks for PZ2QoL's behaviour, a local test compares TCM with a PZ2QoL clone, as Gene Lens Master's tests do. The engine and prices need no page, so they come first. Quick List then proves real listings, refusals and the pause with one row in the game's own panel. Mod pages, the riskiest BEAST part, come once the actions are proven. Buy, the one new game action besides Rehome, comes last.

## 3. Decisions

| # | Decision | Reason |
|---|---|---|
| 3.1 | Each BEAST part in its own BEAST PR, with a test mod in `lab/p4/`, just before its first use | Owner, 2026-12-08. A part built ahead may go unused, as E11 was |
| 3.2 | **E1 pages are panels in the hub page,** not separate views. E1's API stays: `pages` in the registration; `Show`, `Hide`, `Send` | PZ2QoL's desk is such a panel ("own DOM under `<body>`", `marketdesk.js:20`) and works daily. Separate views crashed at quit in the lab (BEAST spec 2.62–2.63). Every TCM page is in the trade centre |
| 3.3 | E1 builds `where = "hub"` only | Park pages wait for Zoo Breeding Master |
| 3.4 | BEAST's settings page opens from a gear in each TCM page header (`beast.settings.open(mod)`): the global pause, then the mod's settings. No main-menu entry yet | TCM is its only user. Settles #57's 3.14 for this release |
| 3.5 | CI as BEAST's: Lua 5.3 compile and tests, Node 22 and 24 | Every PR runs both suites |
| 3.6 | Layout as Gene Lens Master's: `pack/TradeCenterMaster/`, Lua `Main/tcm.*`, page code `js/mods/tcm/` | One pattern across the owner's mods |
| 3.7 | The engine is written against BEAST from the start: `hooks` for its storage-mode patches, `onPage` for the hub view, E7 for refusals | BEAST already offers `hooks` (phase 2) and `onPage(oView, sWhere)`, once per view. A new engine needs no adapter |
| 3.8 | Settings come from E4, the pace from the global pause | One reader per setting (spec 5.2, 8.2) |
| 3.9 | **Write, not port** (owner, 2026-12-08; spec 11.1 aa). No PZ2QoL code, comments or tests are copied, in T steps or B steps: BEAST's new parts are written new too, with PZ2QoL as the reference. T1 first deletes the code ported in `0ae5ff4`; git history keeps it, as the repo is private | PZ2QoL has no licence, so its code isn't the owner's to license. The phase 4 decision was "reworks, not ports" (D1) |
| 3.10 | **Parity** with PZ2QoL (or Gene Lens Master) is tested against a local clone named by `PZ2QOL` (or `GENELENS`). Without one the test is skipped with a counted line ("0 of N compared"); with one not at the pinned commit (`d9e56bf`, `e81445e`) it fails. Each T PR says whether parity ran, against which commit, and how many cases | CI has no clone, so a silent skip would look like a pass (Kitten, Lilith on draft 4) |

## 4. Traceability

| Spec | Requirement | Steps |
|---|---|---|
| 8.3 | Gene score, gene read, species names, matching Gene Lens Master | T1 |
| 6.8; 3.8–3.10 | Price book; price rules, the 0 rule, confidence | T2, T3 |
| 7 | Engine: list, check, quick trade, release, unlist, `rehome`, `buy`; rules; crash guards | T4, T5, T12 |
| 8.2, 8.1 E7 | Global pause; refusals | B1, B2, T4, T7 |
| 2.1, 5, 8.1 E8 | Toolbar buttons; Quick List | B3, T7, T8, T10, T11 |
| 8.1 E1, E4; 5.2 | Pages, X and Esc; settings and defaults | B2, B4, B5 |
| 3, 4 | Sales Desk; Trades Desk | T8, T9, T10 |
| 6.1–6.6 | Market Insights, Bargains, Buy | T11, T12 |
| 11.4 | First-session checks | S26, S27, S28 |
| BEAST plan P7, P9 | A failing part switches off alone; clean quits | B1–B4; every session |

## 5. Steps

5.1. One PR per step, squash-merged: B in `bendoerr/BEAST`, T here. Every pack builds and every test passes after each. Tests are TCM's own, written from the spec. PZ2QoL references are at `d9e56bf`: page code in `mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol/`, Lua in `mods/PZ2QoL/Main/`. Steps run in order, by one agent with this whole plan. Sessions follow BEAST phase 4 plan 2.3, and each writes a report in BEAST's `docs/experiments/`.

5.2. **Reference map:** what each step reads in PZ2QoL, and the facts it keeps.

| Step | Reference | Facts kept |
|---|---|---|
| T1 | `game.js` (`readAnimal`); Gene Lens Master `badge.js:29-44`, `scores.js` at `e81445e`; `speciesnamecore.js` | Row paths, gene names, the 0-to-1 rule, the gene score's numbers, the species-name lookup |
| T2 | `pricebook.js`; `pricing.js` `listingKey` (`:79-87`) | The key's fields |
| T3 | `pricing.js` `recommendPrice` (`:443`), `confidenceOf` (`:524`), `nicePrice`; `repricecore.js` (`:108-127`) | 3.9's steps, groups and ratios; rounding; the game's limits; Suggested's cap and floor |
| T4, T5 | `pz2qol.lister.lua`, `listerlua.js`, `listercore.js` | Game calls, event names, the job and report formats' content, confirmations, the guards' timings (spec 7.3), the quick wraps (`:3888-3892`) |
| T6 | `pz2qol.marketpeek.lua`, `lister.js` `checkMarketFor` | Paging: 12 rows, at most 20 pages, the wait between species |
| T7 | `lister.js` | Listing the selected animal |
| T8, T9 | `marketdesk.js`, `listercore.js`, `listfilter.js` | Check storage's verdicts; the quick values; the filters |
| T10 | `marketreprice.js`, `repricecore.js`, `repricerun.js` | Staleness, `ready` and `noPrice`, unlist then relist |
| T11, T12 | `pricing.js` `ratioGroups`; the game's `AnimalMarketInfoPanel.js` | The premiums; Buy's calls and gate (spec 6.5) |

5.3. **Stage 1**

| # | Step | Files | Verify |
|---|---|---|---|
| T0 | Scaffold: registration (`AddBEASTMod`, `TradeCenterMaster`), CI. Done (`696529d`) | `Manifest.xml`, `Main/database.tradecentermasterluadatabase.lua`, `.github/workflows/ci.yml`, `AGENTS.md` | CI green; the pack builds (BEAST `tools/build_pack.py`) |
| T1 | First, delete the code ported in `0ae5ff4`: `scores.js`, `pricing.js`, `reprice.js`, `deskcore.js`, `ui.js` and the tests `pricing`, `reprice`, `deskcore`; rewrite `ACKNOWLEDGMENTS.md` (PZ2QoL a reference, nothing ported). Then TCM's own: the animal from a row, the gene read and score, sex and age groups, species names (spec 8.3) | `animal.js`, `genes.js`, `species.js`; tests; `ACKNOWLEDGMENTS.md` | Pinned raw rows give Gene Lens Master's scores, an out-of-range gene included; parity with Gene Lens Master's `geneScore(readAnimal(row))` when `GENELENS` is set |
| T2 | The price book (6.8): filled only by Refresh prices, each refresh replacing its species; CC listings from players only; V, L, F, I and the listing ID as fields; in memory | `pricebook.js` | Frontier Zoo and cash out; a refresh replaces its species and no other; a listing seen twice is one; the key. Parity: the key matches PZ2QoL's `listingKey` |
| T3 | Prices (3.8–3.10): 6 comparables after widening; medal and colour-morph scaling; median; gene fit; 0.75× and 1.25×; rounding and limits; 0 is no price; six rules; confidence; the player's own live listings left out (3.8), by the seller's own-profile flag T6 records with each listing (`isOwnProfile` on `auctionSourcePlayerContext`, the game's `AnimalMarketInfoPanel.js:162`) | `pricing.js`, a new file (3.9) | Fixed books: 0 for 4 normal and 3 colour-morph listings priced for a normal animal; each rule and level; own listings out. Parity: with 6 or more per group, the default within one rounding step of PZ2QoL's desk price |
| B1 | E7: one server-error receiver, written new; PZ2QoL's proven receiver (`pz2qol.errors.lua`) is the reference for which game message to hear (3.9). A mod listens with `handle:AddServerErrorListener(fn(nError, sName, nRequestType))`; a banner | `beast.errors.lua`; `lab/p4/ErrorTest` | Lua tests: a captured error replayed to two listeners |
| B2 | E4's fields and read path; the global pause, 1.5 s, never under 1 s. No page | `beast.settings.lua`, `js/beast/settings.js`; `lab/p4/SettingsTest` | Defaults; the floor; a change heard by Lua and page |
| T4 | The engine core (spec 7): a state machine in `AnimalStorageHubMode`'s `Advance` through BEAST `hooks`; attached by `onPage`; jobs `list` and `check`; the rules (7.2) and guards (7.3); paced by the pause; refusals through E7. CI first gains the bare-global check (BEAST spec 2.56), shown red on a planted bare global | `tcm.engine.lua`, `engine.js`, `tools/`; `tests/lua/test_engine.lua` | Lua tests on a fake game: each rule and guard; a 0 lists nothing; attached on each view; a refusal reaches the engine; `needsBEAST` accepted by BEAST's `VersionProblem` |
| T5 | The engine's other jobs: quick trade, release, `rehome`, unlist; the 10 s quiet after the game's own quick trade, release and Rehome (3.12) | `tcm.engine.lua`, `test_engine.lua` | Each job; Rehome only when offered; the 10 s quiet |
| T6 | Refresh prices: the species' listings read page by page; a complete refresh replaces the species in the book (`replace`); each listing's own-profile flag recorded | `tcm.marketpeek.lua`, `market.js` | Lua tests: paging, the page limit, the wait. Node: a refresh stopped after page 1 leaves the species as it was; the own-profile flag read |
| B3 | E8: `addComponentHook({ mod, component, after })` on the preact hook `rows.js` uses; each mod's code in its own try/catch, off after repeated errors | `js/beast/hooks.js`, `rows.js`; `lab/p4/PanelHookTest` | Two hooks on one panel; a failing hook off, the other kept |
| T7 | Quick List (5): its row on E8; badge, dot, Refresh prices; disabled at 0, in a run, outside Franchise; lists the selected animal with the defaults (5.2) | `quicklist.js`, its CSS | The disabled rules; the job |
| S26 | Quick List lists animals and meets a refusal; the pause; the guards' waits; the engine's hello after each world change; quits on every path; A-B timing on Storage and Trading. 11.4: the Vitality label; Frontier Zoo's source value and its seller context's shape (`isFrontierZoo`); a listing ID across sightings; the book across a zoo load. S25's open item (6.4), tracked apart: its result doesn't hold stage 2 | | The report |

5.4. **Stage 2**

| # | Step | Files | Verify |
|---|---|---|---|
| B4 | E1 as hub panels (3.2, 3.3): `pages`; `Show`, `Hide`, `Send`; X and Esc close the page only; pages removed at world end | `beast.modpages.lua`, `js/beast/pages.js`; `lab/p4/PageTest` | Tests. PageTest in game: Esc, X, a quit with it open |
| B5 | E4's settings page (3.4); Copy, Paste, Forget | `js/beast/settingspage.js` | Node tests |
| T8 | The Sales Desk page (3.1–3.7) and its button: header, X, Esc, gear; species list; filters; columns; Check storage, Read storage again | `salesdesk.js`, `deskrows.js`, its CSS | Rows, filters, counts |
| T9 | Sales Desk actions (3.8, 3.11, 3.12): List N, 0s left out; Quick trade and Quick release with prices; Quick rehome | `salesdesk.js` | The jobs sent |
| T10 | The Trades Desk (4) and its button: columns; staleness; Reprice in two phases, a 0 never taken off; Unlist | `tradesdesk.js`, `reprice.js`, a new file (3.9) | A 0 stays listed; staleness; the unlist job |
| S27 | Every desk action; X and Esc; a quit with each desk open; a setting across a restart; A-B timing. 11.4: what Rehome pays | | The report |

5.5. **Stage 3**

| # | Step | Files | Verify |
|---|---|---|---|
| T11 | Market Insights (6.1–6.4, 6.6) and its button; Quick List's magnifier | `insights.js`, `chart.js`, its CSS | On a fixed book: stats, premiums, ladder, price steps |
| T12 | Bargains (30%, a setting; Medium or High only; own listings out; margin). Buy (6.5): select, wait at most 10 s, the game's gate, buy | `insights.js`, `tcm.engine.lua` | Lua: each gate; the 10 s failure; no second buy. Node: Bargains |
| S28 | Buy one listing; every job from every screen; quits on every path with each page open; A-B timing. 11.4: a sale fee; listing again at once | | The report. Review point B follows |

## 6. Findings

6.1. Locally Node runs, and Lua 5.3.6 through cobra-tools (deviation 1).

6.2. BEAST has the data layer, store, row helper (whose preact hook E8 reuses), `hooks`, `onPage`, ticks, world and fail-safe. None of E1, E4, E7, E8 exists. `lab/p4/` holds ParkTick only.

6.3. The reference is large: `pz2qol.lister.lua` is 159 KB; the desks' page code about 7,900 lines. TCM writes only what the spec asks for.

6.4. S25 left one item open: f, the Market next page, closes after an A-B with three A starts (`bendoerr/BEAST#60`, row f).

6.5. Esc leaves Animal Trading & Storage today; PZ2QoL's desk never catches it (spec 3.1).

6.6. The game may replace a module's table after an early load, so a patch set once may never run (BEAST spec 2.57). BEAST's `hooks` re-check every hooked module after each manager load and around `SetModes`, and put their dispatcher back where it is missing (`beast.dispatcher.lua:33`, `:555-567`). `onPage` runs once per view. S26 checks the engine's hello after each world change.

6.7. PZ2QoL's upstream (`Mikes-Studios/planet-zoo-2-mods`) has no licence (Kitten on TCM#7).

6.8. **Prices the game keeps in hundredths** (S26e, build 1.0.14.1067620): `quickTradePrice` (356305 shows as +3,563.05 on Quick trade, cash) and a cash listing's `auctionPrice` (16800 shows as 168.00). `quickReleasePrice` is whole CC (185 shows as +185). T9's quick prices and any cash price are shown as the game shows them. Frontier Zoo's own listings: `auctionSource` `[AnimalExchange_Source_Description:Value=|Frontier Zoo|]`, `auctionSourcePlayerContext` null, CC false; players' CC listings name Frontier Zoo as their source too, with a seller attached (`["playerProfiles", "<id>"]`), as `isFrontierZoo` reads them. The `size` gene is the one shown as Vitality (first gene icon; 0.9167 shows as 91%).

6.9. **With TCM installed, the Market's next page was about 10% slower** (S26e: median of the longest frame per next page 339 and 340 ms, against 306 and 317 without; two starts a side, BEAST, BEAST Debug and BEAST Console in all). TCM has no code on the Market. The likely cause, not shown, is BEAST's preact wrapper for component hooks, which it installs only once a mod adds one and which runs on every component update of the page (BEAST `hookcore.js`). BEAST's S26 report, section 7, tracks it.

## 7. Do not touch

- PZ2QoL's code, comments and tests: read, never copied (3.9). Gene Lens Master: TCM matches its numbers, never imports it (spec 8.3).
- Game files and saves.
- BEAST's phase 2 APIs, except additions; `lab/` except `lab/p4/`.
- Not TCM's: Bring to the trade centre, Find a habitat, Market picks, Kin, Rename.
- Dropped by the spec: a saved price book (E11), E2, E3, E5, E6, E9.

## 8. Risks and rollback

8.1. **Real sales.** A wrong price can sell, and nothing undoes it. A 0 is never listed (spec 3.8), and S26 lists a few animals before any bulk run. The owner accepts test losses (BEAST D5).

8.2. **A new engine is unproven** where PZ2QoL's was proven in play. T4 and T5 keep every game call, confirmation and guard their reference names, and test each on a fake game; S26 lists a few animals first.

8.3. **Esc** may not be catchable from a hub panel (6.5). Then X alone closes the page, recorded as a deviation.

8.4. **E8 runs in the game's busiest panels,** where S12's Market lag came from. S26 measures it.

8.5. **Rollback:** delete `Win64\ovldata\TradeCenterMaster` with the game closed and put the PZ2QoL set back (BEAST D2). BEAST's new parts do nothing without TCM.

## 9. Deviations

| # | Step | Deviation | Reason |
|---|---|---|---|
| 1 | T0, 3.5 | Lua 5.3.6 runs locally: cobra-tools bundles it (`modules/formats/utils/luadec/lua.exe`), as BEAST's tests already note. CI stays, so every PR runs the Lua tests | 3.5 said Lua isn't installed locally. Found when T0's test ran |
| 2 | T0 | `CLAUDE.md` (`@AGENTS.md`) added beside `AGENTS.md` | Gene Lens Master's pattern (3.6): it loads the guide for agents |
| 3 | T0 | The Node job passes with no page code and no page tests; once page code exists, an empty test set fails | T0 has no page code yet. BEAST's job refuses an empty set, which would fail here until T1 |
| 4 | T0 | `.github/dependabot.yml` added, a copy of BEAST's, so the action pins stay current | Old Man on TCM#6 |
| 5 | T1 | `LICENSE` (MIT) and `ACKNOWLEDGMENTS.md` added | The first code. After the rewrite (3.9), MIT covers all of it |
| 6 | T1 (`0ae5ff4`) | Ported PZ2QoL files with a source header; replaced by T1 in draft 4 | Draft 3's port; superseded by 3.9 |
| 7 | T3 | Parity's "one rounding step" is the step at Recommended's size: TCM rounds Recommended, then the default's −3% (spec 3.8); PZ2QoL rounds its fitted price × 0.97 once. Seen: 5,000 against 4,980 at a Recommended of 5,150; the other three animals equal | The step at the smaller default price (10) is tighter than the double rounding allows (up to about 30 at steps of 50) |
| 8 | T4 | **Identity:** a job names each animal by its storage row key and the page's fingerprint of the row (species, name, sex, maturity, medal, colour morph, the four genes × 10,000). The engine checks the row against it before it selects and again before it lists: gone, or `changed`. Genes match within one step. No `StorageGetIDAndAIDType` tokens and no `Resolve` job. Selection uses the row's `id` field, listing its key | In game PZ2QoL's identity call gave a plain id for 4 of 63 rows (`pz2qol.lister.lua:476-483`). The game's Lua numbers are 32-bit floats, the page's doubles (BEAST spec 2.73), so × 10,000 can round one apart |
| 9 | T4, T5, spec 7.3 | **Reads:** row keys are positions the game reassigns when it rebuilds the list (`pz2qol.lister.lua:8-12`). The engine reads single rows by key, and checks each row is still its animal; it reads the list as a table only just before a quick call, once after the page shows the call's rebuild over, and to find an animal whose key moved (a listing or Cancel being confirmed). 7.3's "at most 40 animals, then the row count settles" is the quick calls: up to 40 keys a call, then no read until the page's list is not loading and its row count has held 1.5 s (5 s while rows remain), 1 s after the call at the soonest. Every row read, confirmations included, waits while the list loads, for 1 s after the engine's own quick call or Cancel, and for 10 s after the game's own quick trade, release or Rehome. The selection and what the game allows come only from the page's reports, every 100 ms while a row is watched. T5 added the loading guard to the listing's confirm and the clear step, which T4 lacked | In PZ2QoL, 40 is the keys per quick call and the settle is the page's row count; its 10 s and 1 s guards skip the list job (`pz2qol.lister.lua:112`, `:2874-2899`, `:3263-3269`). In game Lua's `selectedAnimalIDs` stayed empty while an animal was selected (`pz2qol.lister.lua:25-28`, `:816-821`). A listing's row may move under its key, so its timer is read only where its animal is (`:1929-1940`) |
| 10 | T4, spec 7.2 | A run also ends, as `closed`, when Animal Storage opens or closes; Stop is the only other way a run ends early | Row keys mean nothing outside Animal Storage; the reference does the same (`pz2qol.lister.lua:3943-3956`) |
| 11 | T4 | `needsBEAST` is checked by BEAST's own `VersionProblem` only with a BEAST checkout named by `BEAST`; without one the check is skipped and counted, as 3.10's parity. No commit is pinned | CI has no BEAST checkout. The version rule (BEAST spec 4.6) is BEAST's, so the test calls it rather than copying it |
| 12 | T5, spec 7.2 | **A quick run stops on anything unexpected.** Quick trade, release and rehome skip and go on only for "not allowed now", "Rehome offered" and one missing page report; anything else (a changed animal, a busy game, a mod error, two missing reports in a row, an animal still in storage after its call) stops the run, and nothing more is sent | These actions can't be undone; PZ2QoL's safety review of 2026-10-18 (`pz2qol.lister.lua:1563-1567`, `:86-93`) |
| 13 | T5, spec 3.11, 3.12 | **Quick actions go in calls at the end of the run**, not one by one: each animal is selected and checked (its flag allowed, the selection, its row, its data unchanged), recorded `pending` with what the game pays, then sent with the others, up to 40 keys a call, the action's pause between calls. At the call every animal is found again in the list; one on the market or moving now, or two rows alike, and nothing goes. A Stop or close with an action in flight counts as a server action for the pause across runs and arms the 3 s idle. Quick, unlist and If refused runs take only the reports of the page that started them (its id is in the request) | Quick release crashed the game twice with Lua reading the list after one-by-one calls (`pz2qol.lister.lua:104-115`). The page id stops a reloaded page's run, as PZ2QoL's (`:3465-3473`) |
| 14 | T5, spec 5.2 | **If refused** is the list job's option, `onrefused=quicktrade` or `onrefused=release`: a server refusal, or "untradeable" with the quick action allowed now, sends the same animal again after the pause as that quick action, with every quick guard; it keeps the listing's refusal (`listRefused`). Never after a timeout. No per-run cap | PZ2QoL's `_Refused` (`pz2qol.lister.lua:1588-1611`, `:2518-2526`); its `refusedmax` cap is not in the spec |
| 15 | T5 | A run that starts within the action pause of the last server action waits the rest of it first; Hello names the jobs the game can run (`can`) | The pause is between server actions, not runs (`pz2qol.lister.lua:3535-3541`). The desks grey out what the game lacks |
| 16 | T6, spec 6.8 | **A complete refresh** is one that read every page the Market shows: at most 10, and never without the game's page count. The Market's data holds at most 10 pages of 12 rows, 120 listings, which ones depending on its sort (S26b 4.1; owner, 2026-12-08); its paginator's 20 is a display limit, not the data's (`AnimalMarketMarket.js:279`, build 27123509). **A refresh sorts the Market by Genetic Ratings, highest first** (the medal column; owner, 2026-12-08, spec 11.1 cc). Without its own sort, a refresh would read under the player's last Trading-tab sort, which the game keeps with its filters (`_LoadSortFilterSettings`; S26b 5); `MarketUIResetFiltersToDefault` is native and may not clear it. Then a truncated species' 120 would follow that sort, with the dearest first reading Recommended high (Lilith, Kitten on #16). So the page reads the column's id from the Market's categories (runtime data, `ContextUtil.js:157`), and Lua sets it after the filters with `MarketUISetSortCategory`, the game's only sort call (`startscreen.globe.animalmarkethubmode.lua:314-319`). **Measured in S26c** (build 1.0.14.1067620, Cheetah, the rows' medals read on every page): the Market shows `isUp` true for highest first (all 120 gold) and `isUp` false for lowest first (no medal on page 0, gold on page 9). On the column already sorted, `MarketUISetSortCategory(id, b)` shows `isUp` `not b`, as the game's header passes it; on a column newly sorted the game ignores `b` and sorts lowest first. So a sort is two calls of `not isUp`: the first selects the column, the second sets the direction. The Market's saved settings (`MarketUISetSortFilterSettings`) don't hold the sort, so the page sends the player's column and `isUp`, and Lua puts them back the same way at the end; with none sorted before, the game has no call to clear a sort and the refresh's stays (a restart clears it). The game leaves the medal column marked selected beside the player's sort put back, the rows in the player's order, so the page takes another selected column first as the player's. Without the call or the id, the Market's sort stays as it is. Each result names the sort asked for, the medal column's state and the player's sort before (Kitten on #16). A capped species is kept only when Lua made the sort calls (its `loading` says `sorted`); no id to ask with, or a game without the call, ends the refresh `sortmismatch` with the book as it was. The header can't confirm a refresh, since the game leaves the medal column marked sorted from an earlier one; the result keeps it as a record (Old Man on #16). So the gate trusts the game to sort as S26c measured on build 1.0.14.1067620 (BEAST `docs/experiments/2026-12-08 S26c TCM Market sort.md`); a first-row check (page 0's first row holds the highest medal read) would catch a later build that sorts otherwise, and is left as an option (Lilith on #16). After a game update, S26c's medal check is run again, beside BEAST's game-update check (Old Man on #16). For a truncated species the book holds its 120 best-rated listings, so lower medals may fall short of 6 comparables and widen (spec 3.9); species of 120 or fewer are read whole whatever the order. A species with more listings counts as complete with those 120, the result marked `truncated`: 10 full pages (120 rows read) or a page count over 10. 10 pages with fewer rows are the whole Market (Old Man on BEAST#69). The 12 rows a page are observed, not given: pages before the last with another row count are counted (`oddPages`), so a page-size change shows before the 120-row test miscounts (Old Man on #16). A first page with no listing of the species read changes nothing: the rows may not have come yet, so a species truly sold out keeps its last prices. A page counts only once it holds still: rows of the species, all of them on page 0, the same on two reads in a row | Spec 6.8 lets only a complete refresh replace a species; the Market shows no page past 10 (S26b: five species stopped at exactly 10 pages and 120 listings; the reference's 20, `pz2qol.marketpeek.lua:34`, `lister.js:269-270`, was the paginator's), so such a species could otherwise never be refreshed |
| 17 | T6 | Refresh prices keeps the reference's spacing: 3 s between two refreshes, 0.4 s between two pages, not BEAST's action pause. No run starts while one goes, and none starts during a run (a refresh can outlast the engine's 10 s busy limit). Each answer carries its refresh's request id | Reading the market changes nothing; the pause is for actions (spec 8.2). One server request at a time, as the reference (`pz2qol.lister.lua:1142-1147`). The reference matched answers by state alone and noted a late "done" could reach the next check (`lister.js:324-326`) |
| 18 | T6 | `MarketUIHasPendingDataRequests`, which the reference asks to tell when a page has loaded, is called by no game Lua in build 27123509; without it a page counts as loaded 3 s after the request, as the reference falls back. S26 checks which way the game goes. S26a (build 1.0.14.1067620): a page settled in 1.3–1.4 s, under the fallback's 3 s, so the call seems to answer; a direct reading is S26's | The reference's fallback (`pz2qol.marketpeek.lua:193-196`) |
| 19 | T4, T5 (S26a) | **The fingerprint's separator is byte 31**, not `\|`, on both sides (`engine.js` `PRINT_SEP`; Lua `rowPrint`, `printOf`, `samePrint`, `headOf`); a byte 31 inside a field becomes a space | Player names carry `\|` (`[STRING_LITERAL:Value=\|Zeinab\|]`), which split such a name into more fields: only exact prints matched, so a gene one step off skipped as `changed` (S26a 4.2) |
| 20 | T6 (S26a) | **A species' key is what the first brackets hold**, whatever follows. S26 records the suffix's character codes, and checks that no suffix marks a distinct species or variant (`[Animal_Cheetah]_King` would share Cheetah's key; Old Man on #15) | The species list names a species `[Animal_Cheetah]n`, so no species matched and every refresh ended `nouid` (S26a 4.1). The key, not one suffix (Lilith, Kitten on BEAST#68) |
| 21 | T3, T6 (S26a) | **The player's own listing:** the seller profile's `isOwnProfile` when it is true or false; else the seller's `name` against the player's own (`['player']` `name`, the game's `PLAYER_CONTEXT`), trimmed and without the game's `[STRING_LITERAL:Value=\|…\|]` wrapper, case and discriminator kept: the same name is the player's, another name another player's; with either name missing, unknown, as before. A refresh counts both (`own`, `ownUnknown`). The game's Market never shows the player's own listings (S26b 3.3; owner, 2026-12-08), so the rule only guards and its `true` case doesn't arise there; S26b's follow-up b is answered | `isOwnProfile` read `null` on all 120 sellers' profiles (S26a 4.3). Null is not counted as another player's on its own (Old Man on BEAST#68). The name rule can only drop a comparable, never add one (Old Man on #15) |
| 22 | T6 (S26a) | **The end of a refresh that paged:** page 0, then the settings back and the display None once page 0's request is answered (at most 5 s); the page waits up to 8 s for it. Animal Storage closing ends it at once, without page 0. If S26 still sees the storage list stuck, the fallback is to leave page 0 out, as the game's own Market tab does (`TransitionOut`) | After a refresh of several pages Animal Storage's list stayed "Loading…" (S26a 4.4). `MarketUISetPage` asks the server itself (the Market tab's paging calls only it), and the display None came with that request pending. The game's Market tab never turns to page 0 when it leaves (Kitten on BEAST#68); the reference did (Lilith on BEAST#68), so the build may have changed |
| 23 | T7 | **Quick List's row** goes in through E8 (`addComponentHook`, root `AnimalStorageInfoPanel_root`), last in the panel's actions container. It is built from copies of the panel's own buttons: its first button with a value (Quick trade) for Quick List and its badge, a round one for Refresh prices (built again after the panel closes, 24). The copies lose the game's transient classes; `disabled` goes on the button and its parts, as the game marks it. The row shows only beside the game's own trade actions: not in the rehome-only view, nor while the panel shows its trade options. **The settings (E4):** `priceRule` (Recommended, Suggested, Cheapest, Undercut, Fixed: spec 3.8 less Cut mine by %), `recommendedPct` −3, `undercutPct` 0, `fixedPrice` 0, `duration` Longest, `ifRefused` Leave it. A Fixed price of 0 is no price, so Quick List stays greyed out until one is set. **Tooltips:** the result's detail on Quick List, how long ago on Refresh prices; Gameface draws no `title`, so the row draws them (24). S26 checked that the game's price limits (`animalTradeListingData`) are there with an animal selected and no trade dialog open (Old Man on #17). A click lists only the animal the row shows: a selection not yet redrawn is shown first (Old Man on #17). The badge is worked out again when the selection or the game's price limits change, as the game fills the limits a moment after a selection; the engine holds the listed price to them in any case (Lilith on #17). **The job carries the rule's price unheld:** the engine holds it, both ways, to the limits it reads for the row it selected, and reports `capped`. A price held on the page to limits still the last animal's, a lower maximum, would list too cheap, and the engine can't raise it (Kitten on #17). The badge is that price held the same way to the limits as read, so it is what the engine lists unless the limits are stale (Old Man on #17); a result the engine held to a limit says so in its title (Kitten on #17). The copies aren't `Focusable`, so a gamepad can't reach them: S26 notes it for the owner (Lilith on #17). **Offline:** the engine's hello says `online` false; it is asked at most once a minute, and no answer is not offline. The magnifier comes with Market Insights (T11). Without E8 (an older BEAST) Quick List warns in BEAST's log and stays out | Spec 1.3's native look: the game's components are anonymous (`Focusable.decorate`), so the row copies their output. Spec 5.2 names the settings, not their keys. Lua refuses a list outside an online Franchise (`tcm.engine.lua` `online`), so the button greys out first; the hello waits up to 2.5 s, too slow for each render |
| 24 | T7 (S26) | **Quick List in the game** (BEAST `docs/experiments/2026-12-08 S26 Quick List in the game.md`). The row is **built again whenever the panel opens**: the game's preact, unmounting the panel, removes an element without its mark from its parent and takes its children apart too (`preact.js:436-457`, build 27123509), so a row kept and re-appended came back empty. It copies Quick trade **only once that button holds its value**, which the game fills a moment after the panel opens. Beside the round button the copy is the game's `flex` button, as Send to Zoo's row, not Quick trade's `stretch`. **The dot sits left of the value:** inside the value it didn't show, and at its right the button's round end cut it. **Tooltips are drawn as the game's** (`Tooltip.js` classes), above the hovered button with their right edge on its edge, hidden after 3 s as the game's (`TooltipAutoHide`); the copies take the game's `hover` look. **Greyed out while the game greys out its own Send to Trading** (an infant: the engine would skip it as `juvenile`). The page finds Send to Trading by `IconTrade.svg` in its icon's `style` attribute, the first game button with it: measured on build 1.0.14.1067620 (Lilith on #18). The result's detail is the engine's own ("held to the game's max"); the page's text for `capped` is dropped. **"Listed" is dropped when the storage view comes back** after the game's listed view (Cancel Trade): the run was bound to the key, so the button kept "Listed" (S26 follow-up b, BEAST#72). A refusal never leaves the storage view, so "Refused" stays. A view change stands in for the listed state: the row out of view (the listed view, or taken apart by an unmount) and the storage view back. Entering the listed view is a panel update (`AnimalStorageInfoPanel.js:252`, `:291-294`, read in source; Kitten on #19); S26d saw it work: after Cancel Trade the button read Quick List (BEAST `docs/experiments/2026-12-08 S26 Quick List in the game.md` 6). If the hook were silent there, the fallback is the listed state the panel binds, `auctionTimerSeconds` (Old Man on #19). **Each click writes one line to BEAST's log** (BEAST Debug shows and copies it, as `TradeCenterMaster: hub page: info: Quick List …`; corrected in 25): `Quick List <key> (<req>): badge <price>, sent <price>, limits <min> to <max>`, the limits being the reading the badge was worked out from. A badge under the price sent, below the selected animal's own maximum, shows a click made while the page still held the last animal's limits: the A → B → A check S26d couldn't read (BEAST#73, Old Man, Lilith, Kitten). A click that came while the row still showed another animal only redraws it, and logs `Quick List <key>: the click redrew first (the row showed <key>)` (Old Man, Kitten on #21). Measured: the row shows within 1 s of a selection; the price limits are there on a plain selection; a listing at the maximum lists and the game's Cancel Trade takes it down | S26 found the row empty after a panel reopened, content-wide, without its value or dot, and its tooltips undrawn. Spec 5.3's disabled rules gain the game's own; the button keeps 5.3's look |
| 25 | T2, T3, T7 (S26e) | **No listing ID** (BEAST `docs/experiments/2026-12-08 S26 Quick List in the game.md` 7). A Market row's `id` is its place on its page, `"0"` to `"11"`, the same on every page: of 120 Grey Wolf listings, 119 were read again 13 minutes later, 80 of them at the same place. The game's Adopt sends the selected row (`AnimalMarketInfoPanel.js:273`), so no listing ID reaches the page. The book keeps none, and comparables no longer leave out a listing whose place equals the animal's `id` (T3's filter), which for an animal whose storage `id` is 0 to 11 would drop one listing a page (the storage `id` wasn't read). The animal itself is still left out by its key. Buy (T12) finds a listing again by its key on the page shown and selects its row. **Quick List looks at the panel's actions again every 250 ms while its row is in the panel**, the same few DOM reads as the hook's: the hook didn't run when the game drew its rename's "Connecting" or the Quick trade confirm (`AnimalMarketTradeOptions`) in place of the buttons, nor when the buttons came back (`onGetActionsContent`, `AnimalStorageInfoPanel.js:281-289`), so the row stayed hidden after a rename until another selection, and stayed shown, and enabled, under the confirm. The looks stop when the panel goes. **The click lines** show in BEAST Debug as `TradeCenterMaster: hub page: info: Quick List …` (24 said `storage page`) | Spec 6.8 asked for the game's listing ID as a field and 11.4 whether it is stable: there is none. S26e saw both panel states and read the log lines |

## 10. Changes for BEAST's docs

Done: BEAST phase 4 plan 1.3 and 5b point here (`bendoerr/BEAST#65`), and #57 is closed. When B4 lands: 3.2's change to E1 goes in that plan's section 9.

## 11. Reviews

11.1. **On draft 1 (`a3116f7`):** changes requested by Old Man and Lilith; Kitten commented. Draft 2 added a dependency map for the port, the seams step and the `lister.js` cut. Draft 4 drops the port, so the map becomes the reference map (5.2) and the seams are the engine's from the start (3.7).

11.2. **On draft 2 (`a3904f0`):** approved by Old Man; changes requested by Lilith (an import order in the port); Kitten commented. Moot in draft 4.

11.3. **On `3394a37`:** approved by all three.

11.4. **Draft 4:** the owner's decision of 2026-12-08: write, not port (3.9; spec 11.1 aa). Sections 2, 3.7–3.9, 4, 5, 6, 7, 8.2, 9.

11.5. **On draft 4 (`d44c047`):** changes requested by Old Man and Lilith; Kitten commented.

| Reviewer | Note | Draft 5 |
|---|---|---|
| Old Man, Lilith, Kitten | Nothing deletes the ported code on `main`; T3 and T10 would write over PZ2QoL's files; `deskcore.js` and `ui.js` have no step | T1 deletes all eight first and rewrites `ACKNOWLEDGMENTS.md`; T3 and T10 write new files; 3.9 |
| Old Man | Git history keeps `0ae5ff4` | 3.9: kept, the repo being private |
| Kitten inline, Lilith 2 | A skipped parity test looks like a pass | 3.10: a counted skip; a clone at the wrong commit fails; each PR says what ran |
| Lilith 3 | B1 reads as a port | B1: written new, PZ2QoL the reference; 3.9 covers B steps |
| Lilith 1, Old Man | BEAST (`rowcore.js`, its acknowledgments) and Gene Lens Master (`scores.js`) carry PZ2QoL-derived code too | Outside this plan: raised with the owner |
