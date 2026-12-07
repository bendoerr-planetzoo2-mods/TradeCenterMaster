# Trade Center Master: spec (2026-12-07)

Status: draft 3. Collects the owner's requirements (2026-12-07, sections 11 and 13): his markup of the Storage tab, the Sales Desk and the Market Lister; his notes on the Trades Desk and Market Insights; his answers to the earlier questions. All four pieces are specified; no questions are open. BEAST plan: `bendoerr/BEAST` `docs/2026-12-05 Phase 4 plan.md`, step A2.

## 1. Bottom line

1.1. Trade Center Master (TCM) is the Market mod. It reworks PZ2QoL's Market desk and Market lister for BEAST (phase 4 plan D1, D3, D4). It is not a port: it keeps PZ2QoL's proven game calls, timings and crash guards (phase 4 plan 6.2, 6.3), and changes what the owner asks.

1.2. **Four pieces,** opened from the game's Animal Trading & Storage toolbar:

| Piece | What it does | Where | From PZ2QoL |
|---|---|---|---|
| Sales Desk | Lists, quick-trades, quick-releases and quick-rehomes storage animals in bulk | Mod page | Market desk, "Sell from storage" |
| Trades Desk | The player's own live listings: how stale each one is; Reprice and Unlist | Mod page | Market desk, "My listings" |
| Quick List | The fast way to list: the selected animal at the default price | Native storage panel, one button | Market lister |
| Market Insights | A species' market and one animal's price in detail; bargains | Mod page | Market lister, price book |

1.3. **Style rules** (owner):
- The game's own screens keep looking native: the game's components and styles, no custom styles.
- Mod pages may use custom or minimal styles.
- **No explanations or narration anywhere:** labels, numbers and tooltips only.

## 2. Storage tab (native)

2.1. **Toolbar:** three buttons at the right of the game's Storage toolbar, before the game's location toggle:

| Button | Does |
|---|---|
| Market Insights | Opens Market Insights |
| Sales Desk | Opens the Sales Desk |
| Trades Desk | Opens the Trades Desk |

The Market Lister toggle of the first markup is gone: the Market Lister becomes Quick List (5).

Each button gets its own game icon (the markup shows one icon three times).

2.2. **Removed:** PZ2QoL's whole filter bar under the toolbar:
- the filters (Pregnant, Alpha, Adults, Has pair, Not listed, Kin, Sellable, Surplus, Gene, Sort, Clear);
- the summary line (counts, pairs, average gene);
- Gene names, and the Market lister and Market desk entries;
- the Market Lister's toggle and its whole panel above the table: Quick List (5) and Market Insights (6) take it over.

2.3. **Not TCM's** (owner):
- the row badges: Gene Lens Master's;
- **Find a habitat** (the storage panel's button): Zoo Breeding Master's;
- **Gene names and Rename** (in the removed bar): Gene Lens Master's, added later.

The game's right panel otherwise stays as the game draws it.

## 3. Sales Desk (mod page)

3.1. **Header:**
- Title "Trade Center Master - Sales Desk". No line of counts under it.
- An **X** button closes the desk. Esc closes the desk only, not the whole trade centre (today Esc leaves Animal Trading & Storage, and the desk has no way out).
- No "Sell from storage | My listings" tabs: My listings becomes the Trades Desk.

3.2. **Check storage and Read storage again** become icon buttons with tooltips at the bottom of the right panel. What they do today:

| Button | Does |
|---|---|
| Check storage | Selects each animal of the shown species in Animal Storage, one at a time, and records what the game allows for it: market, Quick trade, Quick release or Rehome. Sends nothing. About 2 min for 43 animals |
| Read storage again | Reads the storage list afresh and forgets what Check storage and earlier runs recorded, so those are checked again |

3.3. **Left column:** the species list with each species' sellable and quick-trade counts. Kept.

3.4. **Filters:** Sex, Age, Fertility, Rating, Genes (slider and presets), Show; Tick all shown, Untick shown, Reset, More filters, and the shown count. Kept.

3.5. **Table columns:**

| Column | Change |
|---|---|
| Animal | The name only |
| Species | New column (today it trails the name) |
| Age | Kept |
| Rating | Kept |
| Genes | Kept: the overall gene score |
| V, L, F, I | New, if possible: Vitality, Longevity, Fertility, Immunity |
| Colour morph | New |
| Price | Kept: the Recommended price on List on market. In the quick tabs, what the game pays (3.11) |
| Confidence | New: the Recommended price's confidence (3.10) |
| State | Kept |

3.6. **Right panel:**

| Part | Change |
|---|---|
| List on market, Quick trade, Quick release | Kept, and **Quick rehome** added (3.12) |
| Ticked count | Kept, without the "Tick animals in the list" hint |
| Price | The price rules both desks share (3.8) |
| Duration (Longest, Game default) | Kept. Opens on the global default (5.2) |
| If refused (Leave it, Quick trade, Release) | Kept. Opens on the global default (5.2) |
| Price vs recommended (±%) | Kept, as the Recommended rule's % (3.8). It is not Undercut by %: it moves the recommended price, where Undercut moves the cheapest comparable listing's |
| Pause between listings | Moves out of the desk to BEAST's global action pause (8.2) |
| "Tick animals, then check their market prices" | Dropped |
| List N animals | Kept |
| Check storage, Read storage again | Icon buttons at the bottom (3.2) |

3.7. **Dropped:** every explanation line, including the Quick trade note above the table and the footer text.

3.8. **Price rules, the same on both desks** (owner: "the exact same options"; Fixed on both, for consistency):

| Rule | Price | Today in PZ2QoL |
|---|---|---|
| Recommended ±% | Each animal's recommended price, moved by a % (default ±0%). **One Recommended price on both desks:** the player's own live listings are left out of the comparables, and his past sales stay in (11.1 e) | Sales Desk: Recommended, with Price vs recommended (`lister.js:246`). The Trades Desk's Fair is the same price at ±0%, with the player's own listings left out of the comparables (`repricecore.js:146`; 3.9) |
| Suggested | 2% under the cheapest comparable listing now on the market, to be first in line; never above the recommended price, never under 85% of it. On the Trades Desk it also keeps a listing that is in line with the market, and raises an underpriced one to the recommended price | Trades Desk (`repricecore.js:108-127`) |
| Match cheapest | The cheapest comparable listing | Trades Desk |
| Undercut by % | The cheapest comparable listing, less X% | Trades Desk |
| Fixed | One typed price for every ticked animal; the game's price limits still apply | Sales Desk (`d9e56bf`); new on the Trades Desk |
| Cut mine by % | The listing's own price, less X%. Trades Desk only: a new listing has no price yet | Trades Desk |

Both desks open on the global defaults: the price rule, Duration and If refused (5.2).

3.9. **How PZ2QoL prices today** (offline, `d9e56bf`). Both desks use one formula, `recommendPrice` (`pricing.js:443`):
- comparable listings from the price book, scaled to this animal's gene score, medal and colour morph;
- with few comparables, blended toward the game's own price for the species;
- rounded, then clamped to the game's limits when it knows them.

The two desks feed it differently:

| | Sales Desk "Recommended" | Trades Desk "Fair" |
|---|---|---|
| Comparables | The whole price book | The price book less the player's own listings (`marketPools`, `repricecore.js:67-71`) |
| Offset | The player's ±% | None |

So the two differ only when the player has comparable animals listed. Then the Sales Desk's price is pulled toward the player's own asking prices.

**Suggested is a different price.** It starts from Fair and the cheapest live comparable, so it is at or under Fair. The only exception is an underpriced listing, which it raises to Fair.

3.10. **Confidence** (owner: show it on the Sales Desk). How many comparable listings stand behind the Recommended price (`pricing.js:518-536`):

| Level | When |
|---|---|
| High | 6 or more comparables of the animal's own medal and close to it: same sex and age group, or same age group |
| Medium | 3 or more |
| Low | 1 or 2 |
| None | No comparables: the game's own price |

A price scaled from other medals or colour morphs is at most Medium, and at most Low when the scaling step was a default guess.

Today the Sales Desk shows it only as a coloured dot after the price, named in its tooltip (`marketdesk.js:1394-1396`). TCM:
- a Confidence column with the Market Lister's three-bar meter; its tooltip gives the level and the number of comparables;
- the same column on the Trades Desk (4.4), and a dot on Quick List's badge (5).

3.11. **Quick prices before the run** (owner: as My listings shows them). In the Quick trade and Quick release tabs:
- the Price column shows what the game pays for each animal: cash for Quick trade, CC for Quick release; "–" until the animal is checked;
- the right panel shows the total and one line per ticked animal with its price, as My listings does (`marketreprice.js:815-846`).

Today the Sales Desk shows only a total, and "priced when checked" for unchecked animals (`marketdesk.js:1419`, `listercore.js:363-389`).

The game gives the quick prices only for the selected animal (`quickTradeValue`, `quickReleaseValue`). So a price comes from Check storage or an earlier run that selected the animal. My listings has its prices because the listing run selected each animal before listing it.

3.12. **Quick rehome** (owner), a fourth tab:

| Item | Rule |
|---|---|
| For | Animals the game offers only Rehome for. The game then shows neither Trade nor the quick buttons (`AnimalStorageInfoPanel.js:321`); Check storage records it today (`verdict.rehome`) |
| Unchecked animals | Can be ticked, as in the quick tabs; the run selects each one and sends it only if the game offers Rehome |
| The engine | A seventh job, `rehome`, built as `quicktrade` and `release`: the game's own `StorageUIRehomeAnimals` with the vanilla Confirm's key list, and the same rules and crash guards (7.2, 7.3) |
| Price | The game has no rehome value field (offline). What Rehome pays is checked in the first session; the right panel shows it as 3.11 does, if there is one |

## 4. Trades Desk (mod page)

4.1. **Consistent with the Sales Desk, for its own job** (owner): the player's live listings, Reprice and Unlist. Header as 3.1: title "Trade Center Master - Trades Desk", the X, Esc closes the desk only.

4.2. **Left column:** the species list with each species' listed, stale, watch and expiring counts. Kept.

4.3. **Filters:** Show (All, Stale, Watch, Underpriced, Healthy, No data), Expiring < 1h; Tick stale, Tick all shown, Untick shown, and the shown count. Kept. The staleness legend line is dropped: its formula goes in the Staleness column's tooltip.

4.4. **Table columns:**

| Column | Change |
|---|---|
| Animal, Species, Age, Rating, Genes, V, L, F, I, Colour morph | As the Sales Desk (3.5) |
| Asking | Kept: the listing's price now |
| vs Recommended | Was "vs fair": the asking price against the Recommended price (3.8), in % |
| Confidence | New, as the Sales Desk (3.10) |
| In line | Kept: its place among comparable listings, 1 = cheapest |
| On market | Kept: time up and left |
| Staleness | Kept: the score and verdict |
| New price | Kept: the price Reprice lists it at |

4.5. **Right panel:**

| Part | Change |
|---|---|
| Reprice, Unlist | The tabs. Quick trade and Quick release are removed: they are the Sales Desk's, after an Unlist |
| Ticked count | As the Sales Desk |
| Price | Reprice only: the price rules (3.8), all six |
| Duration | Reprice only: as the Sales Desk, opening on the global default (5.2) |
| Preview | Reprice: asking now and after, in totals |
| Reprice N listings | Kept: takes each off, waits for it to settle, lists it again at the new price |
| Unlist N listings | New: takes each off the market, back to storage. The engine's `unlist` job, Reprice's first phase |
| Refresh prices | An icon button with a tooltip at the bottom, as the Sales Desk's (3.2); the tooltip gives how long ago each species' prices were refreshed |
| Pause | BEAST's global action pause (8.2) |
| Explanation lines | Dropped, with the quick-action notes |

## 5. Quick List (native; was the Market Lister)

5.1. **One row in the game's storage panel,** after Send to Trading, in the game's button style (owner's markup):

| Part | Does |
|---|---|
| Quick List | The fast way to list something on the market: lists the selected animal at the default price (5.2) |
| Badge | The price, with the CC icon (the markup reuses Quick Release's leaf), and the confidence as a dot (3.10) |
| Refresh icon | Refresh prices: reads the species' market listings again. Tooltip: how long ago the prices were refreshed |
| Magnifier icon | Opens Market Insights for the animal |

5.2. **Global defaults** (owner), so every screen agrees. Quick List lists with them, and both desks open on them:

| Setting | Values | To start |
|---|---|---|
| Default price | A price rule (3.8), any but Cut mine by %, which needs a listing | Recommended ±0% |
| Duration | Longest, Game default | Longest |
| If refused | Leave it, Quick trade, Release | Leave it |

5.3. Quick List is Franchise only, and disabled while a desk run is going. The button shows its own run: working, then listed or refused. No status panel.

5.4. Everything else the Market Lister's panel showed moves to Market Insights (6).

## 6. Market Insights (mod page)

6.1. **Layout, as the desks:** title "Trade Center Master - Market Insights", the X, Esc closes the page only.

| Area | Holds |
|---|---|
| Left | The species list: listings known, median price, how long ago checked |
| Top left | The Market pane: the species (6.2, 6.3) |
| Top right | The Animal pane: one animal (6.4) |
| Bottom | The animal list (6.6) |

Everything the Market Lister's panel showed is in it (5.4): the live market by sex, medal and colour morph; the price strip, now the chart (6.3); the closest listings; the Recommended price, its confidence and its inputs; Refresh prices.

6.2. **Market pane** (owner: all of it):

| Part | Shows |
|---|---|
| Stats table | One row per segment: all, each sex and age group, each medal, each colour morph. Columns: count, min, P25, median, average, P75, max, median gene score |
| Chart | 6.3 |
| Premiums | Multipliers: each medal against the one below, each colour morph against normal, female against male, juvenile against adult. PZ2QoL already works out the medal steps (`ratioGroups`, `pricing.js`) and never shows them |
| Price ladder | A histogram of asking prices with a running count: the place in line at any price |
| Your footprint | Your live listings and their share of the market; your past sales of the species (count, average, last price) against the market median |
| Freshness | Listings known, how long ago checked, Refresh prices |

6.3. **Chart** (owner):
- every listing is a dot, coloured by medal; price up the side;
- across: **Gene score, Vitality or Longevity**, a selector;
- a median line per band, and its slope as CC per point;
- on Gene score, the medal bands shaded;
- the Animal pane's animal ringed; its comparables highlighted;
- a click on a dot puts that listing in the Animal pane.

Vitality and Longevity need each listing's own genes. PZ2QoL's price book keeps only the gene score (`pricebook.js` `toListing`), though the market rows carry V, L, F and I. TCM's keeps all four (6.8).

**Which genes pay** (owner: Vitality and Longevity should pay most): in release 1, from asking prices, as the slopes on the Vitality and Longevity axes against the gene score's. From sales later (6.7).

6.4. **Animal pane** (owner: all of it):

| Part | Shows |
|---|---|
| Card | Sex, age, medal, gene score, V, L, F, I, colour morph, the game's price |
| Price steps | Why this price, as numbers, no sentence: comparables median (how many, which group) → gene fit → medal scaling → colour morph factor → the game's price blend (its weight) → limits → Recommended |
| Comparables | The listings the price stands on, highlighted on the chart |
| Every price | Recommended, Suggested, Match cheapest, Undercut by %, the default, what Quick trade and Quick release pay; each with the place in line it takes |
| Confidence | Its level and drivers: comparables, how close a match, a scaled price, a guessed step (3.10) |

For a market listing (a dot, or the Market tab): the card, its price against the curve (in %), and Buy (6.5).

6.5. **Bargains** (owner; buying):
- A Bargains filter on the chart and in the Market tab: listings priced under the curve for their axis value, and listings better than the zoo's best of the species. The zoo's best needs its park animals (E5) and storage.
- **Buy** (owner: from the pane, in release 1): one click buys the listing, as the game's own Adopt does; its price tag buys with no confirmation. TCM sends the game's own `AnimalMarket_Adopt` event with the listing's ID, which the game hands to `api.planetHub.MarketUIBuyAnimal` (`AnimalMarketInfoPanel.js:272-273`, `MarketAnimalListItem.js:464`, `startscreen.globe.animalmarkethubmode.lua:279-281`, build 27037565). The button shows the price, and the game's can't-afford state (`canAffordCash`, `canAffordConservationCredits`). The animal then waits in the trade centre, as one bought from the game's Market does.
- **Not the jump:** the game's Market shows 12 listings a page, so opening it at one listing means paging to it. The buy is one call. PZ2QoL never bought (`marketpicks.js:6-7`).
- **Offline facts the first session checks:** that the buy works for a listing not on the game's current Market page, and that a listing keeps its ID between sightings. If the game refuses a listing that is off its page, Buy opens the game's Market on the species instead (as `tradejump.js`).

6.6. **Animal list:** three tabs, each row opening in the Animal pane:

| Tab | Rows | Columns |
|---|---|---|
| Storage | Your storage animals of the species | The Sales Desk's (3.5), with what Quick trade pays |
| My listings | Your live listings of it | The Sales Desk's, with Asking and vs Recommended |
| Market | Every listing known | As My listings; the Bargains filter |

6.7. **Releases** (owner):

| Release | Adds |
|---|---|
| 1 | 6.1 to 6.6 |
| 2 | **Trends:** a daily summary per species (count; median, P25 and P75 per medal), kept past the price book's 12 h; a 30-day median line in the Market pane |
| Later | **Sold, not just asked:** each listing's first sighting and time left. One gone with time left counts as likely sold, or withdrawn. Then time to sell, how often a price sells against Recommended, and which genes pay, from sales |

6.8. **TCM's price book**, against PZ2QoL's (which keeps species, sex, age group, gene score, medal, colour morph, price and last seen, for 12 h, at most 3,000):

| Adds | For | Release |
|---|---|---|
| V, L, F, I per listing | The chart's axes, which genes pay (6.3) | 1 |
| One book for the franchise, not per zoo | The market is the same from every zoo | 1 |
| The game's own listing ID | Buy (6.5). PZ2QoL keys a listing by its species, name, sex, age, genes and price (`listingKey`, `pricing.js:79-87`) | 1 |
| Daily summaries per species | Trends | 2 |
| First sighting and time left per listing | Sold | Later |

## 7. Kept from PZ2QoL

7.1. **The lister engine** (`pz2qol.lister.lua`): one Lua state machine with six jobs: list, check, quick trade, release, unlist, rename (phase 4 plan 6.2). TCM adds a seventh, rehome (3.12).

7.2. **Its rules:**
- Franchise only. Every job except `check` needs an online Franchise hub (`lister.lua:3450-3453`).
- Only started by a click.
- One action at a time, each confirmed by the game before the next.
- A failed animal is skipped; only Stop ends a run.

7.3. **Its crash guards** (phase 4 plan 6.3):
- no Animal Storage read within 1 s of a change, or while the list loads;
- reads of at most 40 animals, then a wait for the row count to settle;
- 10 s without reads after the game's own quick-trade and release.

## 8. What TCM needs from BEAST

8.1. From the phase 4 catalogue (plan 5d):

| Part | For |
|---|---|
| E1 mod pages | The Sales Desk, the Trades Desk and Market Insights. The page takes Esc and closes itself without leaving the trade centre (3.1) |
| E2, E3 manifest and APIs | Gene Lens Master's maths: gene scores, V, L, F, I (3.5) |
| E4 settings | TCM's settings, global across its screens: the default price, Duration and If refused (5.2) |
| E5 park fetch | Bargains: the zoo's best of a species (6.5) |
| E7 server errors | Listing and buy refusals |
| E8 component hooks | Quick List's row in the game's storage panel (5) |
| A store for the whole franchise | The price book (6.8). E6 is per zoo; part B settles where it lives |
| Phase 2's hooks and hub tick | The lister engine |

8.2. **A global action pause in BEAST** (owner): one setting for the pause between actions that reach the game's servers, used by every mod. Default **1.5 s** (PZ2QoL's was 3 s; the owner finds 1–2 s works). The pause also follows a refusal. No explanation text. This changes phase 4 plan 3.10 ("pauses are each mod's call"); it goes in that plan's section 9.

## 9. Sessions

9.1. Testing in Franchise is fine, any action, no runbook OK (phase 4 plan D5). The lister's actions work only in an online Franchise.

## 10. Grades

Facts here are **offline** (read from PZ2QoL's code at the fork's `main`, `d9e56bf`, and from the game's UI and Lua of build 27037565) unless marked.

## 11. Open

11.1. **Decided** (owner, 2026-12-07):

| # | Question | Answer |
|---|---|---|
| a | Keep Fixed on the Sales Desk? | Yes, and add it to the Trades Desk too, for consistency (3.8) |
| b | Drop Price vs recommended (±%)? | No: it moves the recommended price, where Undercut by % moves the cheapest listing's (3.8) |
| c | Find a habitat: TCM or Zoo Breeding Master? | Zoo Breeding Master (2.3). TCM needs no park moves (E9) |
| d | Gene names and Rename? | Gene Lens Master, added later (2.3) |
| e | Recommended and Fair: one price? With the player's own listings in or out? | One Recommended on both desks; the player's own live listings left out, his past sales kept. His asking prices would otherwise feed back into his next price (3.9) |
| f | The Trades Desk's actions? | Reprice and Unlist. Quick trade and Quick release leave it (4.5) |
| g | Quick prices before the run? | On the Sales Desk too, as My listings shows them (3.11) |
| h | Rehome? | Quick rehome on the Sales Desk (3.12) |
| i | The Market Lister toggle? | Removed: one Quick List button in the game's storage panel; the rest goes to Market Insights (5, 6) |
| j | The confidence? | Shown on the Sales Desk (3.10) |
| k | Quick List? | The fast way to list, at the default price: one global setting, the same on every screen. The dot is the confidence; the refresh icon is Refresh prices, its tooltip how long ago; the magnifier opens Market Insights for the animal (5) |
| l | Duration and If refused? | Global defaults too, beside the default price (5.2) |
| m | The Confidence column on the Trades Desk? | Yes, for consistency (4.4) |
| n | Market Insights' Market and Animal panes? | All of the proposed parts (6.2, 6.4) |
| o | Sold, not just asked? | Wanted, but not in release 1: fiddly (6.7) |
| p | Which genes pay? | Vitality and Longevity should pay most. From asking prices in release 1, from sales later (6.3) |
| q | Trends? | Release 2, the next after release 1 (6.7) |
| r | Bargains? | In release 1: a dot on the chart opens the listing in the Animal pane, with Buy there (6.5) |
| s | The chart's axis? | Selectable: Gene score, Vitality, Longevity (6.3) |
| t | Buy from Market Insights? | Yes, from the pane, in release 1, unless the jump is easier. It isn't: the buy is one call, the jump means paging (6.5) |

11.2. **Open:** none. The first session checks Buy's two offline facts (6.5).

## 12. Changes for BEAST's docs

Made in BEAST when this spec merges:

| Doc | Change |
|---|---|
| Phase 4 plan, section 9 | 3.10's "pauses are each mod's call" becomes BEAST's global action pause, default 1.5 s (8.2) |
| Phase 4 plan, A2 | Its two questions answered: park moves and Find a habitat go to Zoo Breeding Master; Auto mode's UI mode is Zoo Breeding Master's (its own hook or E10), never TCM's |
| Spec, section 8 | Find a habitat: Zoo Breeding Master. The storage bar's Gene names and Rename: Gene Lens Master, later |

## 13. Sources

| Date | Source |
|---|---|
| 2026-12-07 | Owner's markup of the Storage tab: the toolbar's four controls, the filter bar removed |
| 2026-12-07 | Owner's markup of the Market desk (as "Trade Center Master - Sales Desk"): header, columns, price options, pause, check buttons, narration removed |
| 2026-12-07 | Owner's answers to draft 0's questions a–d, and to the Recommended price (11.1 e) |
| 2026-12-07 | Owner's notes: the Trades Desk (Reprice and Unlist), quick prices before the run, Quick rehome |
| 2026-12-07 | Owner's markup of the Market Lister: its panel to Market Insights, one Quick List button, the confidence on the Sales Desk |
| 2026-12-07 | Owner's note on Quick List: the default price as one global setting; the dot, the refresh icon and the magnifier |
| 2026-12-07 | Owner: Duration and If refused global too; Confidence on the Trades Desk (11.1 l, m) |
| 2026-12-07 | Owner's notes on Market Insights: the layout, the panes, the releases, bargains, the chart's axis (11.1 n–s) |
| 2026-12-07 | Owner: Buy from the pane in release 1 (11.1 t) |
