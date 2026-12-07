# Trade Center Master: spec (2026-12-07)

Status: draft 1. Collects the owner's requirements: his markup of the Storage tab and the Sales Desk, and his answers to draft 0's questions (2026-12-07, sections 8 and 10). The Trades Desk, the Market Lister and Market Insights wait for his next markup and ideas (8.2). BEAST plan: `bendoerr/BEAST` `docs/2026-12-05 Phase 4 plan.md`, step A2.

## 1. Bottom line

1.1. Trade Center Master (TCM) is the Market mod. It reworks PZ2QoL's Market desk and Market lister for BEAST (phase 4 plan D1, D3, D4). It is not a port: it keeps PZ2QoL's proven game calls, timings and crash guards (phase 4 plan 6.2, 6.3), and changes what the owner asks.

1.2. **Four pieces,** opened from the game's Animal Trading & Storage toolbar:

| Piece | What it does | Where | From PZ2QoL |
|---|---|---|---|
| Sales Desk | Lists, quick-trades and quick-releases storage animals in bulk | Mod page | Market desk, "Sell from storage" |
| Trades Desk | The player's own live listings: how stale each one is, and repricing | Mod page | Market desk, "My listings" |
| Market Lister | Live prices, a recommended price and "Sell at recommended price" for animals in storage | Native screen, a toggle | Market lister |
| Market Insights | New: what the Market Lister shows, much expanded | Mod page | Market lister, price book |

1.3. **Style rules** (owner):
- The game's own screens keep looking native: the game's components and styles, no custom styles.
- Mod pages may use custom or minimal styles.
- **No explanations or narration anywhere:** labels, numbers and tooltips only.

## 2. Storage tab (native)

2.1. **Toolbar:** four controls at the right of the game's Storage toolbar, before the game's location toggle:

| Control | Kind | Does |
|---|---|---|
| Market Insights | Button | Opens Market Insights |
| Sales Desk | Button | Opens the Sales Desk |
| Trades Desk | Button | Opens the Trades Desk |
| Market Lister | Toggle | Turns the Market Lister on and off. The game's own toggle style, as the location toggle beside it: on turns its background the game's pink |

Each button gets its own game icon (the markup shows one icon three times).

2.2. **Removed:** PZ2QoL's whole filter bar under the toolbar:
- the filters (Pregnant, Alpha, Adults, Has pair, Not listed, Kin, Sellable, Surplus, Gene, Sort, Clear);
- the summary line (counts, pairs, average gene);
- Gene names, and the Market lister and Market desk entries.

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
| Price (CC) | Kept |
| State | Kept |

3.6. **Right panel:**

| Part | Change |
|---|---|
| List on market, Quick trade, Quick release | Kept |
| Ticked count | Kept, without the "Tick animals in the list" hint |
| Price | The price rules both desks share (3.8) |
| Duration (Longest, Game default) | Kept |
| If refused (Leave it, Quick trade, Release) | Kept |
| Price vs recommended (±%) | Kept, as the Recommended rule's % (3.8). It is not Undercut by %: it moves the recommended price, where Undercut moves the cheapest comparable listing's |
| Pause between listings | Moves out of the desk to BEAST's global action pause (5.2) |
| "Tick animals, then check their market prices" | Dropped |
| List N animals | Kept |
| Check storage, Read storage again | Icon buttons at the bottom (3.2) |

3.7. **Dropped:** every explanation line, including the Quick trade note above the table and the footer text.

3.8. **Price rules, the same on both desks** (owner: "the exact same options"; Fixed on both, for consistency):

| Rule | Price | Today in PZ2QoL |
|---|---|---|
| Recommended ±% | Each animal's recommended price, moved by a % (default ±0%). **One Recommended price on both desks:** the player's own live listings are left out of the comparables, and his past sales stay in (8.1 e) | Sales Desk: Recommended, with Price vs recommended (`lister.js:246`). The Trades Desk's Fair is the same price at ±0%, with the player's own listings left out of the comparables (`repricecore.js:146`; 3.9) |
| Suggested | 2% under the cheapest comparable listing now on the market, to be first in line; never above the recommended price, never under 85% of it. On the Trades Desk it also keeps a listing that is in line with the market, and raises an underpriced one to the recommended price | Trades Desk (`repricecore.js:108-127`) |
| Match cheapest | The cheapest comparable listing | Trades Desk |
| Undercut by % | The cheapest comparable listing, less X% | Trades Desk |
| Fixed | One typed price for every ticked animal; the game's price limits still apply | Sales Desk (`d9e56bf`); new on the Trades Desk |
| Cut mine by % | The listing's own price, less X%. Trades Desk only: a new listing has no price yet | Trades Desk |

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

## 4. Kept from PZ2QoL

4.1. **The lister engine** (`pz2qol.lister.lua`): one Lua state machine with six jobs: list, check, quick trade, release, unlist, rename (phase 4 plan 6.2).

4.2. **Its rules:**
- Franchise only. Every job except `check` needs an online Franchise hub (`lister.lua:3450-3453`).
- Only started by a click.
- One action at a time, each confirmed by the game before the next.
- A failed animal is skipped; only Stop ends a run.

4.3. **Its crash guards** (phase 4 plan 6.3):
- no Animal Storage read within 1 s of a change, or while the list loads;
- reads of at most 40 animals, then a wait for the row count to settle;
- 10 s without reads after the game's own quick-trade and release.

## 5. What TCM needs from BEAST

5.1. From the phase 4 catalogue (plan 5d):

| Part | For |
|---|---|
| E1 mod pages | The Sales Desk, the Trades Desk and Market Insights. The page takes Esc and closes itself without leaving the trade centre (3.1) |
| E2, E3 manifest and APIs | Gene Lens Master's maths: gene scores, V, L, F, I (3.5) |
| E4 settings | TCM's settings |
| E7 server errors | Listing refusals |
| Phase 2's hooks and hub tick | The lister engine |

5.2. **A global action pause in BEAST** (owner): one setting for the pause between actions that reach the game's servers, used by every mod. Default **1.5 s** (PZ2QoL's was 3 s; the owner finds 1–2 s works). The pause also follows a refusal. No explanation text. This changes phase 4 plan 3.10 ("pauses are each mod's call"); it goes in that plan's section 9.

## 6. Sessions

6.1. Testing in Franchise is fine, any action, no runbook OK (phase 4 plan D5). The lister's actions work only in an online Franchise.

## 7. Grades

Facts here are **offline** (read from PZ2QoL's code at the fork's `main`, `d9e56bf`) unless marked.

## 8. Open

8.1. **Decided** (owner, 2026-12-07):

| # | Question | Answer |
|---|---|---|
| a | Keep Fixed on the Sales Desk? | Yes, and add it to the Trades Desk too, for consistency (3.8) |
| b | Drop Price vs recommended (±%)? | No: it moves the recommended price, where Undercut by % moves the cheapest listing's (3.8) |
| c | Find a habitat: TCM or Zoo Breeding Master? | Zoo Breeding Master (2.3). TCM needs no park moves (E9) |
| d | Gene names and Rename? | Gene Lens Master, added later (2.3) |
| e | Recommended and Fair: one price? With the player's own listings in or out? | One Recommended on both desks; the player's own live listings left out, his past sales kept. His asking prices would otherwise feed back into his next price (3.9) |

8.2. **Waiting for the owner's markup and ideas:**
- the Trades Desk (PZ2QoL's My listings);
- the Market Lister (what it shows, and where);
- Market Insights (what it expands on).

## 9. Changes for BEAST's docs

Made in BEAST when this spec merges:

| Doc | Change |
|---|---|
| Phase 4 plan, section 9 | 3.10's "pauses are each mod's call" becomes BEAST's global action pause, default 1.5 s (5.2) |
| Phase 4 plan, A2 | Its two questions answered: park moves and Find a habitat go to Zoo Breeding Master; Auto mode's UI mode is Zoo Breeding Master's (its own hook or E10), never TCM's |
| Spec, section 8 | Find a habitat: Zoo Breeding Master. The storage bar's Gene names and Rename: Gene Lens Master, later |

## 10. Sources

| Date | Source |
|---|---|
| 2026-12-07 | Owner's markup of the Storage tab: the toolbar's four controls, the filter bar removed |
| 2026-12-07 | Owner's markup of the Market desk (as "Trade Center Master - Sales Desk"): header, columns, price options, pause, check buttons, narration removed |
| 2026-12-07 | Owner's answers to draft 0's 8.1 a–d, and to the Recommended price (8.1 e) |
