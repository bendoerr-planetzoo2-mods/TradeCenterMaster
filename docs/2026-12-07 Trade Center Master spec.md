# Trade Center Master: spec (2026-12-07)

Status: draft 0. Collects the owner's requirements: his markup of the Storage tab and the Sales Desk (2026-12-07, section 9). The Trades Desk, the Market Lister and Market Insights wait for his next markup and ideas (section 8). BEAST plan: `bendoerr/BEAST` `docs/2026-12-05 Phase 4 plan.md`, step A2.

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

2.3. **Not TCM's:** the row badges are Gene Lens Master's. The game's right panel stays as the game draws it; Find a habitat's place is open (8.1 c).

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
| Price | The Trades Desk's options: Suggested, Fair, Match cheapest, Undercut by %. Fixed stays (8.1 a) |
| Duration (Longest, Game default) | Kept |
| If refused (Leave it, Quick trade, Release) | Kept |
| Price vs recommended (±%) | Dropped: Undercut by % takes its place (8.1 b) |
| Pause between listings | Moves out of the desk to BEAST's global action pause (5.2) |
| "Tick animals, then check their market prices" | Dropped |
| List N animals | Kept |
| Check storage, Read storage again | Icon buttons at the bottom (3.2) |

3.7. **Dropped:** every explanation line, including the Quick trade note above the table and the footer text.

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
| E9 park moves | Only if TCM keeps Find a habitat (8.1 c) |
| Phase 2's hooks and hub tick | The lister engine |

5.2. **A global action pause in BEAST** (owner): one setting for the pause between actions that reach the game's servers, used by every mod. Default **1.5 s** (PZ2QoL's was 3 s; the owner finds 1–2 s works). The pause also follows a refusal. No explanation text. This changes phase 4 plan 3.10 ("pauses are each mod's call"); it goes in that plan's section 9.

## 6. Sessions

6.1. Testing in Franchise is fine, any action, no runbook OK (phase 4 plan D5). The lister's actions work only in an online Franchise.

## 7. Grades

Facts here are **offline** (read from PZ2QoL's code at the fork's `main`, `d9e56bf`) unless marked.

## 8. Open

8.1. **For the owner:**
- a. Sales Desk price: keep Fixed beside the Trades Desk's four options? Proposed: yes.
- b. Price vs recommended (±%): dropped, as Undercut by % does its job? Proposed: yes.
- c. **Find a habitat** (the storage panel's button): TCM, with BEAST's park moves (E9) in part B, or Zoo Breeding Master? Proposed: Zoo Breeding Master. It moves animals into the park, and the park engine and Auto mode's gate both live there.
- d. Gene names and Rename (in the removed bar): dropped, or a home elsewhere?

8.2. **Waiting for the owner's markup and ideas:**
- the Trades Desk (PZ2QoL's My listings);
- the Market Lister (what it shows, and where);
- Market Insights (what it expands on).

## 9. Sources

| Date | Source |
|---|---|
| 2026-12-07 | Owner's markup of the Storage tab: the toolbar's four controls, the filter bar removed |
| 2026-12-07 | Owner's markup of the Market desk (as "Trade Center Master - Sales Desk"): header, columns, price options, pause, check buttons, narration removed |
