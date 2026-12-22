# Trade Center Master: spec (2026-12-07)

Status: draft 10. Collects the owner's requirements (2026-12-07 and 2026-12-08, sections 11 and 13): his markup of the Storage tab, the Sales Desk and the Market Lister; his notes on the Trades Desk and Market Insights; his answers to the earlier questions. All four pieces are specified. Draft 4 took the reviews of draft 3 (section 14); draft 5 the owner's answers to its three proposals (11.1 u–w); draft 6 his decisions on the price book and thin markets (11.1 x, y); draft 7 his decision that TCM stands alone (11.1 z); draft 8 that TCM's code is written, not ported (11.1 aa); draft 9 that prices come only from explicit refreshes (11.1 bb); draft 10 his facts on the Market's 10 pages and the player's own listings, and refreshes under several sorts as a later option (11.1 cc). BEAST plan: `bendoerr/BEAST` `docs/2026-12-05 Phase 4 plan.md`, step A2.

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

2.1. **Toolbar:** three buttons, in this order, at the right of the header on both the Storage and the Trading tabs, so every page opens from either:

| Button | Does |
|---|---|
| Sales Desk | Opens the Sales Desk |
| Trades Desk | Opens the Trades Desk |
| Market Insights | Opens Market Insights |

- **Storage:** first in the header's right side, before the game's location toggle. **Trading:** that header has no right side; the buttons sit at its right end.
- Each is the game's own white round header button (a copy of its Reset filters button: its colours, size, hover look and tooltip), with its own game icon.
- The pages read the Storage list, which the game fills only on its Storage tab. So a button on the Trading tab selects the Storage tab first and opens its page once the list shows; when that page closes, the Trading tab is selected again. TCM puts the player back where they were, as Refresh prices does.

The Market Lister toggle of the first markup is gone: the Market Lister becomes Quick List (5).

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
- Title "TCM Sales Desk", with the Sales Desk's toolbar icon before it (UI list item 25). No line of counts under it.
- An **X** button closes the desk. Esc closes the desk only, not the whole trade centre (today Esc leaves Animal Trading & Storage, and the desk has no way out).
- No "Sell from storage | My listings" tabs: My listings becomes the Trades Desk.

3.2. **Check storage and Read storage again** become icon buttons with tooltips at the bottom of the right panel. What they do today:

| Button | Does |
|---|---|
| Check storage | Selects each animal of the shown species in Animal Storage, one at a time, and records what the game allows for it: market, Quick trade, Quick release or Rehome. Sends nothing. About 2 min for 43 animals |
| Read storage again | Reads the storage list afresh and forgets what Check storage and earlier runs recorded, so those are checked again |

3.3. **Left column:** Market Insights' species list (6.1, UI list item 101), 15rem: All species on top (the game's animals icon in the circle), then the species in storage, most sellable first, each with its sellable and quick-trade counts ("6 · 2", told in the count's tooltip); under the name, slanted, the size of its market: the listings its last Refresh prices read ("38 listings", counted as Market Insights' list counts them), their median and how long ago in its tooltip; "Not refreshed" faint before that; no search. The table gave its 3rem: Species 5.5rem. Name and Species cut their text to the column with "…" (Gameface draws none), the whole name in the cell's tooltip.

3.4. **Filters** (UI pass, items 17, 18, 20, 21, 23, 26-28): one band above the table holds, left to right: **Refresh prices** (the game's Refresh List button, its icon and words), which refreshes every species shown, one after another, its tooltip how old each one's prices are; the **search field**, the game's (a magnifier, "Search...", its hover and focus looks, pink while it holds text, an X to clear), which filters the table 250 ms after the last key, as the game's; **Filters** and **Reset filters** as the game's round buttons with tooltips, each pink while a filter is set and Reset faded when none; then the shown count. Ticking is the table's: each row's tick box sits outside its pill, as on the game's Storage list, and the heading's box ticks every shown animal that can be ticked, or unticks the shown ones when they all are (item 24). **Filters** opens the game's filter pop-up frame: its green header with the filter icon, "Filters" and an X; the filters in a well; a footer with Reset Filters (the pop-up's filters, the name kept) and Apply. Inside, one filter a row, each as the game's toggle (pink when on): Sex, Age, Fertility, Genetic rating, Show (All, Sellable, Quick trade, Rehome, On the market, Blocked; Blocked is every other block, being moved, pregnant, juvenile, elderly and infertile, or refused everything by the game, as its tooltip says), Pregnant and Colormorph on one row (each Any, Hide, Only; Colormorph is the game's filter's name, its colour morphs as the Colour morph column tells them), Storage tag, Exclude storage tag (the tags left out; Storage tag keeps only the ones picked); Genes, Vitality, Longevity, Fertility and Immunity as min-max sliders under their full names, with And and Or beside them: an animal in all the ranges set, or in any one (a range at 0 to 100 isn't set); Past the best and Price. A pick changes the table at once and Apply only closes the pop-up: the owner's choice (UI list item 28: "Change as I pick but the apply button is a placebo. Fixes my biggest gripe with the game's filter dialog"), a departure from the game, whose Confirm applies the filters on the Storage screen (`OnFilterMenuConfirm`). The gene presets are gone. While it runs, the right panel shows its progress instead of the actions (UI list item 33): the species now with its pages and a bar, the species count with a bar, each species done with its listings ("not refreshed", why in a tooltip), the one now with its listings so far, the ones still to come; Stop ends it after the species now. At the band's right, "N shown" and under it "N selected" (UI list item 43).

3.5. **Table columns**, in this order (item 22): Species, Name, Sex, Maturity (the dial at the column's left so the dials line up), a small gap, the medal, Genes, V, L, F, I, Colour morph, a small gap, Price, Confidence, State. The Trades Desk and Market Insights keep the same order for the animal's columns. **State** names why the market won't take a row: its own blocks (on the market, being moved, pregnant, juvenile, elderly and infertile), then a check's verdict (Quick trade only, Rehome only). An animal the game refuses everything shows the game's own words for why, from its refusal ("Animal is injured", "Animal is infected"; UI list item 29; S31, BEAST#91 2.12). The game refuses a sale to an injured or infected animal, and a release also to one with a condition (`g_tSellPreventers`, `g_tReleasePreventers`, `editors.animal.relocateanimalspopup.lua:32-34`, the park's animal list). S31 saw Storage's refusal name the injury; an infected animal in storage is not seen yet. The Storage row carries none of them, so this shows only once it is checked. A selected row stays pink with cream text when it is blocked too; on it the gene values and the confidence bars are cream, the age dial has the sex badge's cream ring, and the sorted column's pink is the game's darker pink at 20%, the row's full height (items 35-37). **Headings** (item 42) sit on the page's cream, the rows below in the paper-shade well, as the game's list; each heading is underlined in brown at 20% (`ManagementListHeadingTab.css`), its words at the rows' size. **Widths** (items 34, 38): the page is at most 98rem wide, its width on any 16:9 screen (BEAST page width), so a wider screen shows the same layout; Species and Name keep their widths and State takes the rest, its words also in a tooltip. **Wording** (item 43): the player selects animals; TCM says "selected" and "select", never "ticked". **Price** is what the animal would list for at the panel's Market Pricing, so it follows the rule chosen (UI list item 53). Once a check knows the game's cap on the animal's listing price, a price over it shows the cap with the game's lock before it (`IconLock.svg`), the price set in a tooltip; a card's listing value shows the same lock and tooltip (items 51, 54). The table, the cards and the totals show a price held to the game's limits as the engine holds it (rounded, raised to the least, lowered to the cap); List on market sends the rule's own price and the engine holds it to the limits it reads at the run (#17). The Filters pop-up's price filter reads the Recommended price and says so. A capped price shows red, on the card's value and the row's confidence, and the row's confidence as one bar whatever the confidence; its tooltip says it is held to the cap (items 55, 60). The headings have a little room under them, and the sex badge a gap after Name (items 47, 50).

| Column | Change |
|---|---|
| Animal | The name only, bold |
| Species | New column (today it trails the name), in the quieter ink |
| Sex | New: the game's sex badge (UI pass, item 15) |
| Maturity | The game's age dial and the years, bold (item 8) |
| Rating | The game's medal icon (item 9) |
| Genes | Kept: the overall gene score (8.3), bold; the desk's sort column, tinted pink as the game's |
| V, L, F, I | Vitality, Longevity, Fertility, Immunity, headed by the game's gene icons; each bold in the game's traffic light: under 0.33 red, from 0.66 teal, orange between (item 13) |
| Colour morph | The game's colour morph icon (`Icon_ColourVariant.svg`), the morph's name in its tooltip; faint for a species' usual coat. The label says which: a morph is `<species>_variation_colourmorphN`, maybe with a shade or a sex after it; the usual coat is `_variation_default`, its shades `_default_value000`, `333`, `666`, or `_male` and `_female` (animals.fdb `Visual_ColourVariationData` gives a habitat species' morphs their type; it has no fish or exhibit species). Not settled: the Bactrian camel's `colourmorph1` and the sable antelope's `colourmorph5` have a morph's label but no morph in that table, and text like the usual coat's; if an animal carries one, TCM shows it as a morph (items 16, 22) |
| Price | Kept: the Recommended price on List on market, bold. In the quick tabs, what the game pays (3.11) |
| Confidence | New: the Recommended price's confidence (3.10), its bars in the traffic light's colours (item 10) |
| State | Kept, in the quieter ink |

The table and the rest of the page follow BEAST's `DESIGN.md` through `look.js` and the field kit's Ledger classes (UI pass, items 6 to 14).

3.6. **Bulk Actions** (UI list items 30, 39-41, 44-46; the owner approved both mock-ups), the right panel laid out as the game's right panel for a selected storage animal (`AnimalStorageInfoPanel.js`):

- **Cards:** under the title "Bulk Actions", one card for each selected animal: its name, its species at the right; under them what it lists for at the price set, what Quick trade pays and what Quick release pays ("checking…" while its check runs, "not checked" without a verdict, "–" for none). The cards scroll with the wheel; a click on one deselects that animal.
- **Market Pricing:** the game's drop-down (`DropDown.js`), the $ icon, the rule chosen at its right: Recommended, Suggested, Cheapest, Fixed, Place in line, Quick release ×. Under it a pill with the checkmark icon that follows the rule: a % between − and + (the game's `NumericStepper`, the % typed too; Recommended −75 to 75, Cheapest −50 to 100, Place in line 0 to 100, as their settings), Quick release ×'s multiple (1 to 100), Fixed's price typed, "N/A" for Suggested. Both open on the settings' defaults and change for this desk only; each change redraws the cards and List on market's total. They sit at the top of the actions' strip; the title "Bulk Actions" sits on the same darker strip across the panel's top (items 48, 49). A card's listing price is in its confidence's colour, as the table's bars (item 52).
- **Actions:** at the foot, in a strip of brown at 10%, stacked full-width buttons with their icons and no counts: List on market (the total CC at the price set), Quick trade (its total $), Quick release (its total CC), Rehome (no value). Each value chip sits at the button's right edge, the words cut short before it. A quick action is greyed with its reason (a tooltip) while any of its animals is unchecked or being checked; one click runs it. **List on market lists at once** at the price set; Duration and If refused are the settings' defaults; animals with no price are left out, said in its tooltip. Under Rehome, Check storage (a labelled button) and Read storage again (a round one with its own icon).
- **Ticking checks an animal at once** (owner): a check job for the selected animals with no verdict, pregnant, juvenile and infertile elderly ones too (the quick actions read the game's answer; S32), queued behind a run going, about a frame an animal: the game writes a selected animal's values, flags and listing limits during its own select call (S37 test 4), so a check selects each animal and reads the game's data in that same call, taking it when the game shows that animal selected alone; when it doesn't, the check waits for the page's report, as before (about half a second an animal; S31, BEAST#91 3.1). The engine runs one job at a time, across pages, so List N waits for these checks, or for Stop, and a run started on the Trades Desk meanwhile is refused. A ticked animal whose check ended without a verdict (stopped, refused, not found) is "not checked": its quick actions stay greyed with that reason until Check storage or a fresh tick checks it. The well scrolls with the wheel, as the table does. The value on a button is the game's ButtonWithValue chip: cream, the currency's icon, the value bold.

3.7. **Dropped:** every explanation line, including the Quick trade note above the table and the footer text.

3.8. **Price rules, the same on both desks** (owner: "the exact same options"; Fixed on both, for consistency):

| Rule | Price | Today in PZ2QoL |
|---|---|---|
| Recommended ±% | Each animal's recommended price, moved by a % (default ±0%), then rounded and clamped to the game's limits again. **One Recommended price on both desks:** the player's own live listings are left out of the comparables (11.1 e). The comparables are the species' last refresh only (6.8, 11.1 bb) | Sales Desk: Recommended, with Price vs recommended (`lister.js:246`). The Trades Desk's Fair is the same price at ±0%, with the player's own listings left out of the comparables (`repricecore.js:146`; 3.9) |
| Suggested | 2% under the cheapest comparable listing now on the market, to be first in line; never above the recommended price, never under 85% of it. On the Trades Desk it also keeps a listing that is in line with the market, and raises an underpriced one to the recommended price | Trades Desk (`repricecore.js:108-127`) |
| Cheapest ±% | The cheapest comparable listing, moved by a %: −5% is 5% under it, +20% 20% over it, ±0% matches it. One rule for Match cheapest and Undercut by % (owner) | Trades Desk: Match cheapest, Undercut by % |
| Fixed | One typed price for every ticked animal; the game's price limits still apply | Sales Desk (`d9e56bf`); new on the Trades Desk |
| Cut mine by % | The listing's own price, less X%. Trades Desk only: a new listing has no price yet | Trades Desk |
| Place in line % | That far up the comparables' prices: 0% the cheapest, 50% their median, 100% the dearest, between the two nearest prices. Supply sets the price; the player sets how far up the line to stand for the demand they see (owner) | New |
| Quick release × | So many times what Quick release pays for the animal: a price with no market. Known only for an animal a check has selected (3.11): on the Trades Desk, one the Sales Desk has checked since storage was last read. Without it, no price (owner) | New |

Both desks open on the global defaults: the price rule, Duration and If refused (5.2).

**A price of 0 is no price** (11.1 y): the animal is not listed. Recommended ±% and Suggested are 0 when Recommended is. The engine's fall-back to the game's default price for a job line without a price (`priceFor`, `pz2qol.lister.lua:1288`) is not used. List N leaves the animal out. On the Trades Desk a listing whose new price is 0 is left as it is: it is not ticked for Reprice and never taken off, as PZ2QoL's `planReprice` splits `ready` from `noPrice` before the unlist (`repricecore.js:285-290`); its verdict is No data (4.3).

3.9. **How PZ2QoL prices today** (offline, `d9e56bf`). Both desks use one formula, `recommendPrice` (`pricing.js:443`):
1. comparable listings from the price book, CC listings only (`pricing.js:124`); TCM also leaves out Frontier Zoo's own listings (6.2); scaled to this animal's medal and colour morph when needed;
2. their median, fitted to this animal's gene score;
3. kept within 0.75 × the cheapest and 1.25 × the dearest comparable (`pricing.js:470`);
4. **3% off** (`PRICING_DEFAULTS.undercut`, `:420`, applied at `:471`);
5. with fewer than 6 comparables, blended toward the game's own price for the animal (`pricing.js:473-481`), but only where it knows that price: the game gives it for the selected animal only. The desks pass none (`marketdesk.js:341`, `repricecore.js:146`), so they never blend; the Market Lister's panel does;
6. the player's offset, rounded, then clamped to the game's limits when it knows them.

So PZ2QoL's "Recommended ±0%" is already 3% under the fitted market price.

**TCM: Recommended is the fitted price, without the hidden 3% and without the blend** (steps 1–3, 6). **It needs 6 comparable listings** (owner, 11.1 y): each group in step 1 must hold 6, not PZ2QoL's 3 (`MIN_COMPS`, `pricing.js:90`), so a narrow group widens to the next, as far as the whole species, before it is used; the scaling from other medals fills to 6 too (`scaledComparables`, `:342`). Recommended is 0 when step 1's final list, the one the median is taken from, holds fewer than 6 (3.8). Widening never crosses step 1's filters: the animal's colour-morph class (a morph is the game's `<species>_variation_colourmorphN` label; any other `_variation_` label is the usual coat, its shades and, where the sexes differ, its male and female coats; other text as PZ2QoL decides it, the species' usual label and words like Normal being normal), shoal or not, CC listings from players, not the animal itself nor the player's own live listings (`pricing.js:269-331`). The default price starts at Recommended −3%, which keeps about today's prices (5.2; 11.1 u). Suggested's cap and floor then sit on the fitted price. The curve (6.3), vs Recommended (4.4), the premiums (6.2) and Bargains (6.5) all use it.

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
| Medium | 6 or more, from the whole species: any sex or age |
| Low | 6 or more, but a medal or colour-morph step was a default guess (`DEFAULT_MEDAL_VALUE`, `pricing.js:96`; `confidenceOf`, `:524-533`) |
| None | Fewer than 6 in step 1's final list: Recommended is 0 (3.9) |

With the medals unknown (a shoal, or rows without a rating), the groups are the same sex and age group, then the same sex, then the species, and High covers the first two, as in PZ2QoL (`pricing.js:326-331`, `:526`). A price scaled from other medals or colour morphs is at most Medium, and at most Low when the scaling step was a default guess. With 6 the minimum, the scaling reaches two medals away more often, where a missing ratio falls back to the guess, so more prices are Low than in PZ2QoL. That is expected.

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
| The engine | A job, `rehome`, built as `quicktrade` and `release`: the game's own `StorageUIRehomeAnimals` with the vanilla Confirm's key list, and the same rules and crash guards (7.2, 7.3) |
| The game's own Rehome | Rebuilds the same storage list, so it gets the 10 s quiet too (7.3). PZ2QoL arms it by wrapping only `OnQuickTradeAnimals` and `OnReleaseAnimalsToWild` (`pz2qol.lister.lua:3890`); TCM also wraps `AnimalStorageHubMode.OnRehomeAnimals` (`startscreen.globe.animalstoragehubmode.lua:235-238`). Test: a vanilla Rehome, then a page question inside 10 s, with no list read |
| Price | The game has no rehome value field (offline). What Rehome pays is checked in the first session; the right panel shows it as 3.11 does, if there is one |

## 4. Trades Desk (mod page)

4.1. **Consistent with the Sales Desk, for its own job** (owner): the player's live listings, Reprice and Unlist. Header as 3.1: title "TCM Trades Desk" with its toolbar icon, the X, Esc closes the desk only.

4.2. **Left column:** the species list with each species' listing count, as the Sales Desk's (Market Insights' list, UI list item 101); its stale, watch and expiring counts in the count's tooltip (item 57). The table's columns have fixed widths that hold their longest text (In line "480/480", Remaining up to 12 h, the headings); Species (5rem) and Name (8.13rem) cut long names with "…", the whole name in the tooltip.

4.3. **Filters** (UI list item 59): one band above the table, the Sales Desk's parts (3.4), left to right: **Refresh prices**, which refreshes every species shown, one after another, its tooltip how old each one's prices are; the **search field**, which filters the table by the animal's name 250 ms after the last key, as the Sales Desk's; Show (All, Stale, Watch, Underpriced, Healthy, No data) and Expiring < 1h; at the right "N shown" with "N selected" under it (as item 43), then Select stale. The search field is narrower than the Sales Desk's, so the band fits on one line beside the panel. While Refresh prices runs, the right panel shows its progress with Stop, as the Sales Desk's (3.4; item 33). The heading's tick box selects all shown, as the Sales Desk's. Select stale and the heading's box take only listings with a new price under the rule (3.8); a row click selects any listing. The staleness legend line is dropped: its formula goes in the Staleness column's tooltip.

4.4. **Table columns:**

| Column | Change |
|---|---|
| Species, Animal, Sex, Age, Rating, Genes, Colour morph | As the Sales Desk (3.5), in its order, without V, L, F, I (item 56); Name and Species take the room those left |
| Asking | Kept: the listing's price now |
| vs Recommended | Was "vs fair": the asking price against the Recommended price (3.8), in %; "–" when Recommended is 0 |
| Confidence | New, as the Sales Desk (3.10) |
| In line | Its place among comparable listings as "X/N" ("20/37"), 1 = cheapest |
| Remaining | The time left. Its tooltip adds the time up and the listing's length only where TCM made the listing and knows its length; the game gives neither for a listing made in its own dialog, so then the tooltip has the time left alone (never a guessed length) |
| Staleness | A dot in the game's traffic-light colours: Stale red (negative), Watch and Underpriced amber (warning), Healthy green (positive); No data the dash. The verdict and score in its tooltip ("Watch: staleness 27"), with "time up not known" where the listing's length isn't known: the score then counts its time up as none |
| New price | Kept: the price Reprice lists it at |

4.5. **Bulk Actions** (UI list item 58): the right panel as the Sales Desk's (3.6), drawn from the same parts, at the same width; the species list too. Each action is one click, no confirm. Quick trade and Quick release are not here: they are the Sales Desk's, after an Unlist.

| Part | What |
|---|---|
| Title | "Bulk Actions" on the darker strip across the panel's top (3.6) |
| Cards | One for each selected listing: its name, its species at the right; under them, with Reprice's icon, its asking price, an arrow and the price Reprice lists it at ("1,500 → 1,420 CC"), the new price in the listing's confidence's colour (item 52). The cards scroll with the wheel; a click on one deselects that listing |
| Market Pricing | The Sales Desk's drop-down and the pill under it, with the rules of 3.8: Recommended (−75 to 75%), Suggested, Cheapest (−50 to 100%), Place in line (0 to 100%), Quick release × (1 to 100), Fixed (the price typed), Cut mine by (0 to 50%, opening at 0%: no setting holds it). The others open on the settings' defaults (5.2). Each change redraws the cards, the New price column and Reprice's value. At the top of the actions' strip |
| Duration | None on the panel: Reprice lists again for the settings' default (5.2), as List on market does on the Sales Desk |
| Reprice | A stacked action button with the game's trade icon: takes each listing off, waits for it to settle, lists it again at the new price. Its value chip is the asking total and the total after ("4,500 → 4,200" with the CC icon, as the game's ButtonWithValue); its tooltip gives both in CC and the listings left out (unchanged, or with no price). Greyed with its reason when nothing selected has a new price |
| Unlist | A stacked action button with the game's Cancel icon (`Icon_Close.svg`, its own on a listed storage animal): takes each listing off the market, back to storage. The engine's `unlist` job, Reprice's first phase. Its value chip is how many listings |
| Run | Its progress ("Taking off 2 of 4", "Unlisting 1 of 3") with Stop above the strip, or the last result, as the Sales Desk's (7.2) |
| Selected count | On the band, under the shown count (4.3) |
| Refresh prices | On the band (4.3); its progress takes the panel while it runs |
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
| Default price | A price rule (3.8), any but Cut mine by %, which needs a listing. BEAST's settings page shows each choice by its key: Quick release ×'s is `releaseTimes`, apart from If refused's `release` | Recommended −3% (3.9; 11.1 u) |
| Duration | Longest, Game default | Longest |
| If refused | Leave it, Quick trade, Release | Leave it |

5.3. Quick List is Franchise only, and disabled while a desk run is going or while its price is 0 (3.8). The button shows its own run: working, then listed or refused. No status panel.

5.4. Everything else the Market Lister's panel showed moves to Market Insights (6).

## 6. Market Insights (mod page)

6.1. **Layout, as the desks:** title "TCM Market Insights" with its toolbar icon, the X, Esc closes the page only.

| Area | Holds |
|---|---|
| Left | The species list, every species the game lists, as the game's Zoopedia lists them (UI list item 99): 15rem (names cut with "…" to their width in the game's bold font, room left for a three-figure count: 52 of 136 cut, the whole name in a tooltip), the game's search field "Species Search" on top (any part of a name; it redraws only the list, so the box keeps its caret), then a scrolling well: "In storage" first (the species with animals in Animal Storage), then "All species", each A to Z; no filter button. A row is the Zoopedia's: the species' small portrait (the game's sticker, its picture the Zoopedia's, the adult in the usual coat, never a storage animal's or a listing's (UI list item 100): the one the game fills in (`Zoopedia/Animals`, id `Animal_<species>`, `smallIcon`; filled only once the Zoopedia has been opened), else by the game's naming, `thumbnail_<species>_m_normal` (the Zoopedia shows the male: Lion's mane, Red Deer's antlers, Asian Elephant's tusks), the 46 exhibit animals `thumbnail_<species>_u_normal` (the game's database); placed as the game places it: the circle at the lower right of the portrait's box, the picture filling the box, the box standing over the pill's top left), the name bold, "3 in storage" slanted under it, and at the right the listings known, one count; its median price and how long ago it was checked in the count's tooltip; "–" for a species not refreshed (UI list item 62). Picking a species never refreshed shows "Not refreshed" with Refresh prices, which asks for it by its name in the game's species list |
| Top left | The Market pane: the species (6.2, 6.3) |
| Top right | The Animal pane: one animal (6.4) |
| Bottom | The animal list (6.6): a fixed height, about 8 rows (its tabs, its headings and 5 rows), its own scroll for more. The panes take the rest of the height and scroll what still doesn't fit (item 63). Each of the three scrolling boxes shows the game's scrollbar (a slim track and thumb at its right edge, the thumb's size and place following the scroll) while its content is taller than it; the wheel scrolls (item 75) |

Everything the Market Lister's panel showed is in it (5.4): the live market by sex, medal and colour morph; the price strip, now the chart (6.3); the closest listings; the Recommended price, its confidence and its inputs; Refresh prices.

6.2. **Market pane** (owner: all of it):

| Part | Shows |
|---|---|
| Listings | **CC listings from players only** (owner, 11.1 v). Left out everywhere, from the price book on: cash listings, and Frontier Zoo's own listings, CC ones included (its starter animals). So the stats, the chart, Bargains, the Market tab and the Recommended price never see them |
| Chart | 6.3 |
| Prices by group | Under the chart, one row that opens (UI list item 92), as the game's Market filter's Genetics row: the caret, the CC icon, "Prices by group", and at the right "Median" and the median of the listings shown. Closed at first. Open, in its tan panel: the headings Count, Min, P25, Median, Average, P75, Max and the game's Genetics icon for the median gene score, each with its words in a tooltip; then the rows on cream in groups, each group's heading over it: All and Yours (your live listings of the species, faint while you list none); Sex and age (the sex badge); Medal (the medal coin in its colours, No medal the game's dash); Colour morph (the morph's icon; its short name, the part of the game's name before the colon, "King cheetah", its whole name in a tooltip; then Normal coat, the species' usual coat, with the game's dash: What lists for more's base for the morphs). Only Median is bold; the names are in full ink, All's bold. Every value column is 4.4rem wide and right-aligned, the name takes the rest and is cut with "…" past 40 characters, so each column's values stand in one straight line (item 71). It follows the chart's group, as the dots do (item 90) |
| What lists for more | A tan panel under it (UI list item 93), named for what the Market shows: listings and their asking prices; TCM sees no sales, so no wording claims any ("sells", "sold", "buyers"). each group against one base row, the base last with a fainter bar. Medal: Gold, Silver, Bronze against No medal; Colour morph: each morph, dearest first, against Normal coat (the species' usual coat); Sex: Female against Male; Age: Juvenile against Adult, only when juveniles are listed. Each row: its icon, its name (10.67rem; past 27 characters cut at a word with "…", its whole name in a tooltip: the game draws no "…" for a cut text, so names stopped mid-letter), "100 listed" in full ink, a bar for its median (every bar on one scale, the dearest median the whole bar), the median after the CC leaf in bold, and the multiple of the base's median, "4.7× No medal" (one decimal under 10, whole from 10). No multiple when either side has fewer than 2 listings: "–", its tooltip says too few. A group shows when two of its rows have listings. From all the species' listings, not the chart's group. Replaces the premiums' line (each medal against the one below gave Gold at 0.33 times Silver from 4 Silver listings) and the price histogram (the chart puts every listing at its price already) |
| Freshness | The pane's head: the species' name, its listings known, your live listings of it ("3 yours", "none yours") and how long ago they were checked, then at the right the desks' **Refresh prices** (3.4: the game's Refresh List button, its icon and words), which refreshes the species shown; its tooltip how old its prices are; faded while a refresh pages the Market (UI list items 61, 68, 93). Your past sales of the species wait for a check of the game's trade history (plan deviation 29) |

6.3. **Chart** (owner), drawn as the game's Management graphs draw theirs (`LineChartGraph.js`), in a tan panel headed "Market prices" as the Animal pane's panels (UI list item 81):
- the panel's heading row: "Market prices", then at its right the axis choice (**Gene score, Vitality or Longevity**, the game's segmented toggle) and Bargains (6.5) as the game's on/off toggle (`ToggleButton.css`);
- under it, the groups as the game's toggle chips: **All, Female adult, Male adult, Elderly** (by sex and age, as Prices by group's rows; All at first). The group chosen filters the dots, the typical price and Prices by group together (UI list item 90);
- every listing is a dot in its medal's colour with the cream rim of the game's medal coins, 10px across at 1080p, in rem so it follows the player's UI scale (item 84); price up the side. On Gene score a dot stands at its medal score, so it sits in its own medal's band (UI list item 86);
- the medal rule is the game's, the same for every species: the band survey (389 Market listings, 57 species, none breaking it) and the game's files (`online.animalgeneticssettings`). The medal score is the four genes, each rounded to a whole percent, averaged: Gold from 73.0, Silver from 70.9, Bronze from 66.6, else None. An exhibit animal's is its Longevity and Fertility averaged, not rounded, against the same edges (the game's code; the survey had no exhibit animal). A listing without all four genes stands at its gene score; a shoal has none and is not drawn;
- the whole market's **typical price** (UI list item 90): a soft ribbon, brown at 15%, over the middle half of the prices (P25 to P75), and a line through their median, 2px in the panel's brown, both under the dots. On Gene score in each medal's band, the line breaking at the band's edges so a medal's jump shows; on Vitality and Longevity one band across. A band's listings, in order across, are cut by count into steps of at least 16 listings, at most 3 to a band, so a band of 4 to 31 listings is one step; listings at one value are never split (the cut moves past them, and a step left under 16 joins its nearer neighbour). Each step keeps its own ribbon. A band with fewer than 4 in all is one faint flat mark at its median across its listings, no ribbon. Steps about 5 points wide with 4 or more listings zigzagged: the median of 10 to 20 asks wanders more than the market rises (S33h's Grey Wolf Gold read 900 → 1,450 → 700 → 1,950 across 75-95; by count it reads 890 → 955 → 1,860) (UI list item 96). A point at each step's median; a point's, a ribbon's and a faint mark's tooltip is the step's: "Typical 1,300 CC (half between 900 and 2,400) · Average genetics 85–90 · 14 listings". Listings pinned over the top (item 85) are left out of it, as they are out of the axis. No per-medal lines;
- the Animal pane's animal's **own price line** (UI list item 90): the fit Recommended uses (the Theil-Sen median line, 3.9) on its comparables, on the axis shown, from the least of their values and the animal's own to the greatest, 2px in the ring's pink, over the typical price; the comparables keep their brown rims. Its tooltip: "Xiaofan's price line from its 32 comparables: +0 CC per point". No line without a fit (fewer than 4 comparables with a value on the axis, or fewer than 3 pairs 3 points apart);
- on Gene score, the medal bands shaded and touching, from the chart's top to zero, at the rule's fixed edges, whether a medal has listings or not: None from the plot's left edge to 66.6, Bronze to 70.9, Silver to 73.0, Gold to 100. A band left of the plot is not drawn (item 86);
- no medal names and no key: a dot's and a band's colour say the medal (item 82). The bands have no tooltip;
- a dot's tooltip is its price and its place across: "2,450 CC · Average genetics 85" on Gene score, "2,450 CC · Vitality 83", "2,450 CC · Longevity 67" (item 83);
- the Animal pane's animal ringed, placed across as the dots are, so a listing's ring is on its own dot; the ring's tooltip its name before the same; its comparables rimmed in brown;
- a click on a dot puts that listing in the Animal pane;
- the axes (UI list items 64, 70, 74, 81): an L of axis lines on the left and along zero, and a line at each price step, the game's black at 20%, 2px. No axis names: the axis choice names the axis across, the CC leaf marks the prices. Across, from the whole ten at or under the least value to 100, always, a value every 10 under the chart; up, from 0 to the dearest listing (or the ringed animal) rounded up to a round step, 4 or 5 steps, a value at each step in a column left of the chart, each after the game's CC leaf. The values bold and full brown, at the rows' text size. No listing is cut off;
- a few far-out asks don't squash the rest (UI list item 85): when the dearest listing is over 1.25 times the round top over 95% of the listings and the ringed animal, the top is that round value. Each listing over it is pinned in a strip above the top line, its dot's centre 12px over the line, so a listing at the top price, on the line, is never on the same spot (a 4,000 dot hid a pinned 4,500 one); the game's up caret (`shapes_caretfillUp.svg`) stands above its dot in the arrows' brown, 16px wide at 1080p, 2px clear of the dot, in the chart's top margin: inside the dot the caret was too small to see, and 12px above it was still hard to see (UI list item 95). The dot's and the caret's tooltip is its own price and "above the chart": "10,000 CC · Average genetics 100 · above the chart". The ringed animal is always in view; the lines are cut at the edge. Under 20 listings, 95% of them is all of them, so nothing is pinned;
- the chart is 16rem high; the panel is its heading, the groups' row and the chart. A margin inside it as wide as the ring's radius keeps a dot or the ring at any edge whole; at the top the margin is 0.8889rem (16px at 1080p), or 1.6667rem (30px) when a listing is pinned, room for the lifted dot and its caret;
- a line is a strip turned to its slope, and the angle needs the plot's shape: the page measures the plot once the game has laid it out, as its scrolling boxes measure their bars, and turns the lines to it. Until then, the shape last measured, else the plot's on the 98rem page.

Vitality and Longevity need each listing's own genes. PZ2QoL's price book keeps only the gene score (`pricebook.js` `toListing`), though the market rows carry V, L, F and I. TCM's keeps all four (6.8).

**Which genes pay** (owner: Vitality and Longevity should pay most): in release 1, from asking prices: the typical price along each axis, and the Animal pane's animal's own price line's slope on each (its tooltip). From sales later (6.7).

6.4. **Animal pane** (owner: all of it), laid out as the game's animal panel (UI list items 78, 79):

| Part | Shows |
|---|---|
| Header band | The animal's name, its species in the game's italics and its sex badge, on the game's land-green band. No portrait: the list's row names the animal |
| Timeline | The game's life-stage row ("Elderly, 7.4 years old": the stage in the game's words, a young adult reading Adult; the years rounded down to a tenth) and its bar, without children: the four stages in the game's colours, a mark at each stage's start lit once reached and one at the end, the fill and an arrow at the animal's age (item 79). The stage ages are the game's (`animals.fdb`, `Lifecycle_LongevityData`, build 27123509: young adult, adult and elderly ages, shortest and longest life; `species.js`). The bar ends at the species' longest life: the game ends its own at the animal's own life, which TCM can't read, so the arrow is never further on than the game's. The tooltip gives the stage ages and the lifespan. A species the table lacks shows the four stages in equal parts, filled to the animal's stage, with no arrow. A listing's age is the one its refresh read; a shoal has no bar, as in the game |
| Genetics | One row that opens (UI list item 91), as the game's Market filter's Genetics row (`ListItem` with `expanded`): a cream pill with the list item's outline, Rose Pink at its edge on hover; the caret before the icon (the game's `shapes_caretfill.svg`, down while closed, `shapes_caretfillUp.svg` while open), the game's Genetics icon, "Average genetics", and at the right the medal in its own colours (no medal the game's dash in ink; "Genetic Rating: Gold" in its tooltip) and the gene score in %, bold (item 77). Closed at first. Open, indented under it: each gene the game shows for the animal (Longevity and Fertility for an exhibit animal) as the game's Compare Mates shows it: its icon and name, a pill in the traffic light's colour (teal from 66, orange 33 to 65, red under 33) with a white bar and the value in %; then the colour morph's row. The Genetic Rating and Average genetics cards are gone: the row shows both |
| Price steps | Why this price, as numbers, no sentence, in 3.9's order: comparables (how many, which group; medal and colour morph scaling) → median → gene fit → the Allowed range, 0.75 × the cheapest to 1.25 × the dearest → the game's limits. Recommended and the default are in Prices |
| Comparables | The listings the price stands on, highlighted on the chart |
| Prices | Recommended, Suggested, Cheapest ±%, Place in line %, Quick release ×, the default (its rule in its label), each with the place in line it takes, under the heading In line. The game's price, which the game gives only for the animal selected in its own list, so the row shows only then (item 69). In line's heading says in a tooltip where each price would sit among the listings it is priced from, cheapest first; each place says how many are cheaper ("3 of the 6 listings are cheaper." for 4 of 7) (item 87). Then **× Release**: each price as a multiple of what Quick release pays for the animal (the check's verdict, else the game's own for the selected animal, as Quick actions shows it), one decimal under 10 ("4.5×"), whole from 10 ("48×"); "–" until that is known, or when it pays nothing. Its heading's tooltip names the Quick release CC; each value's says "2,300 CC is 48 times what Quick release pays (48 CC)." (item 88) |
| Quick actions | What Quick trade (cash) and Quick release (CC) pay, with the game's icons. A storage animal chosen (in the list, or the selected one the page opens on) is checked, as a tick on the Sales Desk checks it (3.6): the engine's check job, queued behind a run or a refresh going, only while the page shows; "checking…" in both rows and the list's Quick trade until its verdict fills them. Not checked: an animal on the market or moving, one the Sales Desk or this page already checked, and the game's selected animal while the game gives its quick prices (item 76) |
| Confidence | The tables' three-bar meter and the level; whether the price was scaled; whether a step was guessed (3.10). The comparables' count and group are in Price steps |

For a market listing (a dot, or the Market tab): the same header, Timeline and genetics; then a Listing panel (its asking price, its price against the curve in %, its Recommended, the default, the margin, whether a bargain; a good reading in the game's positive colour) and Buy (6.5) as the game's Adopt: rust, its trade icon, the live price at its right once the game has told it.

Each part is the game's inner panel (paper shade 20, its heading bold), its rows the game's information rows: cream, rounded, no outline. The label is at the left, the value bold at the right, a CC amount after the game's CC leaf, cash with its "$"; the In line and × Release columns have fixed widths at the far right, each heading over its column, so a panel's values stand in one line (as Prices by group, item 71).

**Rows that open** (UI list items 91, 92): the Animal pane's genetics and the Market pane's Prices by group keep their state, open or closed, while the page is open, through other animals and species; the page opened again starts with both closed, as the game's filter pop-up. Nothing is saved.

**Tooltips** (UI list item 89): each row's label has a tooltip, one short sentence about this animal with its own numbers, filled in from what priced it; no method explanations. On the value too where the value is a word (Scaled, Level, Guessed step). For example: Comparables "6 Grey Wolf listings were used to price Xiaofan."; Group "6 Gold female adult listings were enough.", or "Fewer than 6 Gold adult listings, so all Gold Grey Wolf listings were used." (the groups as `pricing.js` `comparables` builds them: the animal's medal in the same sex and age, the same age, the species; else other medals scaled in); Median "Half of the 6 are listed below 2,131 CC."; Fitted to genes "A Grey Wolf with 96% genetics is listed for about 2,298 CC.", or why the median stands in; Allowed range "Recommended stays between 381 CC and 4,375 CC: 75% of the cheapest listing and 125% of the dearest."; Game's limits "The game won't let you list Xiaofan below 100 CC or above 10,000 CC."; each price rule what it is ("5% under the cheapest listing."); the quick actions what the game pays at once; Level what it means for this price; Scaled and Guessed step what was adjusted or guessed, or "Nothing was guessed.". Prices by group's headings say their column in words: Listings, Cheapest, A quarter are cheaper, Half are cheaper, Average price, Three quarters are cheaper, Dearest, Average genetics. A tooltip shown goes when its pane or list scrolls, and when a redraw takes its element away: neither sends the element its mouse-leave, so the colour morph's tooltip stayed on screen while the Animal pane scrolled to Prices (UI list item 94). The desks' tables and card lists do the same. The pane is 26.5rem wide, the game's info panel's width, which leaves Prices by group whole beside it on the 98rem page; its body scrolls with the game's scrollbar (item 75).

6.5. **Bargains** (owner; buying):
- **A Bargains filter** on the chart and in the Market tab (owner, 11.1 w): outliers priced well under what the market expects for them, where buying to resell may pay, or a cheap animal with high genes. A listing is a bargain when its price is at least **30%** under its own Recommended price, a TCM setting (E4), and that price's confidence is Medium or High, so a thin market makes no false bargains. Its own Recommended price is 3.9's formula applied to the listing's animal, with the listing itself not among its comparables, as PZ2QoL's `comparablesIn` already does (`pricing.js:304-306`).
- **Never the player's own:** his live listings are never bargains, and the Market tab leaves them out (My listings has them). The game's Market never shows them (owner, 11.1 cc; S26b), so they never reach the price book; the seller's own-profile flag (`AnimalMarketInfoPanel.js:156-163`, `:315-316`), and the name check TCM adds when the flag is missing, stay as a guard in 3.8.
- **Its margin:** what it would list at under the default price (5.2), less its asking price, in CC and %. The Market tab sorts by it. A cheap animal with high genes shows as a large margin, since the curve rises with genes. The margin assumes a bought animal can be listed again at once, with no fee on the sale; the first session checks both (11.4).
- No zoo comes into it, so TCM needs no park data (E5, E6).
- **Buy** (owner: from the pane, in release 1): one click for the player. A lister engine job, `buy`, for one listing:
  1. select it with the game's own `api.planetHub.MarketUISelectItem` (`startscreen.globe.animalmarkethubmode.lua:274-277`);
  2. wait for the game's market actions context (`HUB_ANIMALS_MARKET_ACTIONS_CONTEXT`) to fill for it, at most 10 s, as the quick jobs wait for the server. If it hasn't, the buy fails, sends nothing, and the button says so (7.2);
  3. go on only if the game's own button would: `adoptAllowed`, researched, not adopted, time left, and the player can afford the **live** `auctionPrice` in its own currency (`AnimalMarketInfoPanel.js:197-202`, `:256`). Otherwise the button shows the game's reason;
  4. buy with the game's own `api.planetHub.MarketUIBuyAnimal` (`startscreen.globe.animalmarkethubmode.lua:279-281`), confirmed when the listing shows adopted.
- **The button** shows the live price once the listing is selected, never the price book's. It is disabled while a run is going, as Quick List is (5.3), and from the click until the game answers, so a double click is not two buys. Buy is paced by BEAST's global pause (8.2), and a refusal goes through E7. The animal then waits in the trade centre, as one bought from the game's Market does.
- **Lua calls, not the Market tab's UI events:** the tab registers its listeners only while it is open (`TransitionIn`, `:41-52`; removed in `TransitionOut`, `:213`), and Market Insights opens from the Storage tab.
- **Not the jump:** the game's Market shows 12 listings a page, so opening it at one listing means paging to it. PZ2QoL never bought (`marketpicks.js:6-7`).
- **Offline facts the first session checks:**
  - select and buy work with the Storage tab open, and for a listing not on the game's current Market page. If not, Buy opens the game's Market on the species instead (as `tradejump.js`);
  - what the server does with an Adopt the game would not send (an expired listing): a second guard, behind step 3;
  - a listing keeps its ID between sightings (6.8).

6.6. **Animal list:** three tabs, each row opening in the Animal pane:

| Tab | Rows | Columns |
|---|---|---|
| Storage | Your storage animals of the species | The Sales Desk's (3.5), with what Quick trade pays |
| My listings | Your live listings of it | The Sales Desk's, with Asking and vs Recommended |
| Market | Every listing known (CC, players' only, 6.2), less your own (in My listings) | As My listings, with the margin; the Bargains filter |

**Widths** (UI list item 65), as the Sales Desk's (3.5): Name at the Sales Desk's width, not growing; the animal's columns at the desks' widths; the tab's own columns share the width left, each from a width that holds its heading whole. The headings sit in a line over the rows' well, as the desks'.

6.7. **Releases** (owner):

| Release | Adds |
|---|---|
| 1 | 6.1 to 6.6 |
| 2 | **Trends:** a daily summary per species (count; median, P25 and P75 per medal), kept across refreshes; a 30-day median line in the Market pane |
| Later | **Sold, not just asked:** each listing's first sighting and time left. One gone with time left counts as likely sold, or withdrawn. Then time to sell, how often a price sells against Recommended, and which genes pay, from sales |
| Later, an option | **Wider refreshes** (owner, 11.1 cc): a species with more than the Market's 120 listings refreshed under several sorts, price highest and lowest, genetics highest and lowest, and the reads merged into one, for more than one sort's 120. Slower: one refresh per sort |

6.8. **TCM's price book**, against PZ2QoL's (which keeps species, sex, age group, gene score, medal, colour morph, price, currency (`isCC`, `pricebook.js:58`) and last seen, for 12 h, at most 3,000, cash and Frontier Zoo listings included). Its key stays PZ2QoL's `listingKey` (`pricing.js:79-87`):

| Adds | For | Release |
|---|---|---|
| Records CC listings from players only | 6.2. A listing is Frontier Zoo's when the row's source (`auctionSource`) names Frontier Zoo and no seller player is attached (`auctionSourcePlayerContext`; `AnimalMarketAndStorageSchema.js:932-933`, `AnimalMarketInfoPanel.js:95-120`). The first session checks the exact value | 1 |
| V, L, F, I per listing, as fields | The chart's axes, which genes pay (6.3). PZ2QoL's book holds them only inside each key (`pricing.js:85`, × 10,000), so an import of it (BEAST plan section 12, T1) recovers them. PZ2QoL's `size` is the game's own name for the gene shown as Vitality (`GenealogySchema.js`, label `InfoPanel_Animal_Stat_Size`); the first session confirms the label | 1 |
| The listing's age in years, as the refresh read it (the row's `age`), as a field | The Animal pane's Timeline for a listing (6.4). Not in the key | 1 |
| The game's own listing ID, as a field | Buy (6.5). Not the key: a listing seen twice in one refresh (the list shifting while it pages) is one entry by its key. The key also merges two listings equal in every field it holds, which is rare; if the first session finds the ID stable (11.4), the book keys on it instead | 1 |
| **Filled only by Refresh prices** (owner, 11.1 bb) | Each refresh replaces its species' listings with what it read; a refresh that stopped early changes nothing. Nothing is recorded from browsing the Market or from the trade history. No age limit and no cap: a species' prices are as old as its last refresh, which the refresh icon's tooltip shows (4.5, 5.1, 6.2), and the player decides. A species not refreshed since the game started has no prices: Recommended is 0 (3.8, 11.1 y). A refresh reads what the Market shows: at most 10 pages of 12, 120 listings, which ones depending on the Market's sort (owner, 11.1 cc). A refresh reads the Market in the game's default order, the order a fresh visit shows: it sorts by Time Remaining, most time left first, since the game has no call that clears a sort (11.1 cc; UI list item 1). It puts the player's sort back after when one was set (S26c), and marks a species that may hold more `truncated` (release 1 plan deviation 16). Such a species is kept only when Lua made the sort calls, and its book holds its 120 newest listings, a spread of medals | 1 |
| **Deep Market Refresh** (owner; a global setting, off at first) | The Market holds at most 120 listings a species (S26b). With the setting on, Refresh prices reads each species four times, each filtered with the game's own Fertility filter, 0 to 100 as its slider sends: 0-55, 56-75, 76-90 and 91-100. Fertility takes seven values (0, 17, 33, 50, 67, 83, 100%); the medal survey's unfiltered reads (128 listings) put about 20%, 34%, 26% and 20% of listings in those ranges, so each fills its 120 at about 350 listings a species, and no edge sits on a value. Every listing is kept once: up to 480. The species is replaced only when all four reads were whole; an empty range counts as read when the Market shows no rows and the game counts 0 pages. A shoal has no genes: a species the book knows as shoals, or whose four reads all come back empty, is read once unfiltered. Each read starts at least 3.5 s after the last (Lua's 3 s cooldown). The Fertility range is cleared before the player's Market settings come back, so the Market never opens filtered to it. Buy searches the listing's own Fertility range, where the read that found it was. The refresh's panel names the read going ("Fertility 56–75", "read 2 of 4"), and a read not whole is named in the species' tooltip | 1 |
| Daily summaries per species | Trends | 2 |
| First sighting and time left per listing | Sold | Later |

**Kept in memory only** (owner, 11.1 x): empty after a restart. PZ2QoL recorded every listing on screen and kept each 12 h; TCM keeps only each species' last refresh (11.1 bb). Prices are refreshed before a sale anyway (PZ2QoL's Sales Desk asks for a refresh within 30 min, `marketdesk.js:732`), so a saved book would add nothing. The time each species was last refreshed is kept the same way. PZ2QoL's book is empty after a restart too, though it writes to `localStorage` (`pricebook.js:33-39`): Gameface keeps `localStorage` in memory only (`storecore.js:10`, `userstore.js:2`), so writing there saves nothing. Whether the book lasts across a zoo load and the return to the hub is a first-session check (11.4).

## 7. Kept from PZ2QoL

7.1. **The lister engine** (`pz2qol.lister.lua`): one Lua state machine with six jobs: list, check, quick trade, release, unlist, rename (phase 4 plan 6.2). TCM keeps five and drops `rename`: Rename is Gene Lens Master's (2.3), and how it gets one is that mod's spec's call. TCM adds `rehome` (3.12) and `buy` (6.5).

7.2. **Its rules:**
- Franchise only. Every job except `check` needs an online Franchise hub (`lister.lua:3450-3453`).
- Only started by a click.
- One action at a time, each confirmed by the game before the next. Quick List and Buy go through the engine too (5.3, 6.5).
- A failed animal is skipped; only Stop ends a run.

7.3. **Its crash guards** (phase 4 plan 6.3):
- no Animal Storage read within 1 s of a change, or while the list loads;
- reads of at most 40 animals, then a wait for the row count to settle;
- 10 s without reads after the game's own quick-trade, release and, new in TCM, rehome (3.12).

## 8. What TCM needs from BEAST

8.1. From the phase 4 catalogue (plan 5d):

| Part | For |
|---|---|
| E1 mod pages | The Sales Desk, the Trades Desk and Market Insights. The page takes Esc and closes itself without leaving the trade centre (3.1) |
| E4 settings | TCM's settings, global across its screens: the default price, Duration and If refused (5.2); Bargains' threshold (6.5) |
| E7 server errors | Listing and buy refusals |
| E8 component hooks | Quick List's row in the game's storage panel (5) |
| Phase 2's hooks and hub tick | The lister engine |

8.2. **A global action pause in BEAST** (owner): one setting for the pause between actions that reach the game's servers, used by every mod. Default **1.5 s** (PZ2QoL's was 3 s; the owner finds 1–2 s works), and never under **1 s**, the lister engine's floor (`Lister.nPaceMin = 1000` ms, `pz2qol.lister.lua:80`). It shows on BEAST's own settings page (E4), not on a mod's. The pause also follows a refusal. No explanation text. This changes phase 4 plan 3.10 ("pauses are each mod's call"); it goes in that plan's section 9.

8.3. **No other mod** (owner, 11.1 z): TCM needs no other mod installed, Gene Lens Master included, so it uses neither E2's dependencies nor E3's APIs between mods. It writes its own versions of what it would otherwise take from other mods' code (11.1 aa), matching them where it says:

| TCM's own | Matching | Why |
|---|---|---|
| **The gene score:** the mean of the genes that count, × 100, rounded; V, L, F and I; L and F only for exhibit animals; none for shoals, which have no score | Gene Lens Master's numbers at `738ad2a` (`scores.js:9-33`). **Not** PZ2QoL's other `geneScore` (`kincull.js:174`): 0 to 1, with no exhibit or shoal rule | 3.5, 3.9, 6.3, 6.8 |
| **The gene read:** each gene is the row's `genetics.<id>.value`; a value outside 0 to 1 is unknown and left out of the mean | Gene Lens Master's `readAnimal` (`badge.js:29-44`; GeneLens#1) | With the formula, it gives an animal the same score as Gene Lens Master's badge |
| The sex and age groups, and an elderly animal's fertility | PZ2QoL's `scores.js` | The desks' sex, age and fertility |
| The tables' scrolling | PZ2QoL's `kinpanel.js` | The desks' tables |
| **Species names:** the game's own, in the player's language; the internal name if the lookup fails. No setting: PZ2QoL's default (Kin's `gameSpeciesNames`, `kin.js:42`) | PZ2QoL's `speciesnamecore.js` lookup | The Species column (3.5) |

TCM's tests pin the gene score on fixed raw rows, read through TCM's own read (most animals, an exhibit animal, a shoal, a gene missing, a gene outside 0 to 1), to the numbers Gene Lens Master gives the same rows at `738ad2a`, so a change to either side, read or formula, shows.

## 9. Sessions

9.1. Testing in Franchise is fine, any action, no runbook OK (phase 4 plan D5). The lister's actions work only in an online Franchise.

## 10. Grades

Facts here are **offline** (read from PZ2QoL's code at the fork's `main`, `d9e56bf`, and from the game's UI and Lua of build 27037565) unless marked.

## 11. Open

11.1. **Decided** (owner, 2026-12-07; x to bb 2026-12-08):

| # | Question | Answer |
|---|---|---|
| a | Keep Fixed on the Sales Desk? | Yes, and add it to the Trades Desk too, for consistency (3.8) |
| b | Drop Price vs recommended (±%)? | No: it moves the recommended price, where Cheapest ±% moves the cheapest listing's (3.8) |
| c | Find a habitat: TCM or Zoo Breeding Master? | Zoo Breeding Master (2.3). TCM needs no park moves (E9) |
| d | Gene names and Rename? | Gene Lens Master, added later (2.3) |
| e | Recommended and Fair: one price? With the player's own listings in or out? | One Recommended on both desks; the player's own live listings left out (past sales left out too since 11.1 bb). His asking prices would otherwise feed back into his next price (3.9) |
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
| u | Recommended without the hidden 3%? | Yes: Recommended is the fitted market price; the default price starts at Recommended −3% (3.9, 5.2) |
| v | A CC / Cash switch? | No. Cash listings are only Frontier Zoo's starter animals. CC listings from players only, everywhere; Frontier Zoo's CC listings left out too (6.2, 6.8) |
| w | Bargains against a zoo's best? | No. Bargains are outliers well under what the market expects: buying to resell, or a cheap animal with high genes. No zoo, no park data (6.5) |
| x | Save the price book? | No: memory only, as PZ2QoL's. Prices are refreshed before a sale (6.8) |
| y | Recommended on a thin market? | Fewer than 6 comparable listings, once step 1 has widened as far as the whole species: Recommended is 0, and nothing is listed at it. No blend toward the game's price (3.8, 3.9). Shown quietly: 0 CC, Quick List greyed out, Refresh prices beside it; no text saying why, to keep the UX clean. More Low confidence is fine (3.10) |
| z | Gene Lens Master's maths through BEAST? | No: TCM stands alone and needs no other mod. It has its own gene score, matching Gene Lens Master's (8.3) |
| aa | Port PZ2QoL's code? | No: TCM's code is written new. PZ2QoL is the reference for what the game allows (1.1, 7), never copied: it has no licence. "That was the intent at the beginning" (8.3; release 1 plan 3.9) |
| bb | The price book's 12 h? | No ageing at all: prices come only from explicit Refresh prices, each refresh replacing its species. Nothing kept from browsing or the trade history, no cap, no age rule: the tooltip shows how old a species' prices are and the player decides. "Only collect prices from explicit refreshes. That way there isn't a keep what we saw this session" (3.8, 6.8) |
| cc | The Market's page limit, and the player's own listings? | "Yes only 10 pages, but it seems to also be different if you sort": the Market shows at most 10 pages, 120 listings, and which ones depends on its sort. "Self listings never show." Refreshing under several sorts, price and genetics top and bottom, for better data, slower: a future option. Until then a refresh reads the Market in the game's default order, the order a fresh visit shows: Time Remaining, most time left first. Its first sort, Genetic Ratings highest first, gave a flooded species only its top medals (115 gold Cheetahs; UI list item 1) (6.5, 6.7, 6.8) |

11.2. **Proposed:** none.

11.3. **Waits on BEAST:** nothing beyond 8.1. The price book is kept in memory (6.8).

11.4. **The first session checks:** Buy's offline facts (6.5); what Rehome pays (3.12); that `size` is the gene shown as Vitality (6.8); how a row names Frontier Zoo as its source, and what its seller context holds then (6.8); whether a market sale costs a fee or cut, and whether a bought animal can be listed again at once (6.5); whether the in-memory price book lasts across a zoo load and the return to the hub (6.8).

## 12. Changes for BEAST's docs

Made in BEAST when this spec merges:

| Doc | Change |
|---|---|
| Phase 4 plan, section 9 | 3.10's "pauses are each mod's call" becomes BEAST's global action pause, default 1.5 s (8.2) |
| Phase 4 plan, A2 | Its two questions answered: park moves and Find a habitat go to Zoo Breeding Master; Auto mode's UI mode is Zoo Breeding Master's (its own hook or E10), never TCM's |
| Spec, section 8 | Find a habitat: Zoo Breeding Master. The storage bar's Gene names and Rename: Gene Lens Master, later |
| Phase 4 plan, 5b | Draft 5: E5 and E6 leave the spec's list; Bargains needs no zoo (11.1 w) |
| Phase 4 plan, 5b and E11 | Draft 6: E11, the store for the whole franchise, leaves the spec's list; the price book is kept in memory (11.1 x) |
| Phase 4 plan, 3.6, 5b and E3; spec, 8.1 | Draft 7: E2 and E3 leave the spec's list; Gene Lens Master provides no maths to TCM, which copies the gene score (11.1 z) |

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
| 2026-12-07 | Owner's answers to draft 4's proposals: the 3%, no cash or Frontier Zoo listings, Bargains as outliers (11.1 u–w) |
| 2026-12-08 | Owner: the price book in memory only; Recommended 0 under 6 comparables, no blend (11.1 x, y) |
| 2026-12-08 | Owner: the 6 counted after widening as far as the whole species; the 0 shown quietly, with no text saying why; more Low confidence is fine (11.1 y) |
| 2026-12-08 | Owner: TCM stands alone, no dependency on Gene Lens Master; copying the maths is fine (11.1 z) |
| 2026-12-08 | Owner: rewrite TCM so it isn't PZ2QoL ported verbatim; that was the intent from the start (11.1 aa) |
| 2026-12-08 | Owner: prices only from explicit refreshes, each replacing its species; no ageing, no age rule (11.1 bb) |
| 2026-12-08 | Owner, after S26b: the Market's 10 pages differ by sort; his own listings never show; sorted refreshes a future option; a refresh's sort, Genetic Ratings ("the column with the medal"), highest first (11.1 cc) |

## 14. Reviews

14.1. **On draft 3 (`9c8732e`):**

| Reviewer | Note | Draft 4 |
|---|---|---|
| Kitten 1, blocker | Buy skips the game's own gate | 6.5: select first; buy only if the game's button would; the live price |
| Kitten, inline | A third first-session check | 6.5, 11.4: an Adopt the game would not send |
| Lilith 1 | E5 can't run in the trade centre; which zoo? | 6.5: each zoo's last fetch, kept per zoo (E6); a zoo selector (11.2 c); the under-the-curve filter alone with none |
| Lilith 2 | Rehome lacks the 10 s quiet | 3.12, 7.3: TCM wraps `OnRehomeAnimals`; a test |
| Lilith 3 | Buy during a run | 6.5, 7.2: a `buy` engine job, disabled during a run and until the game answers; the global pause; E7 |
| Kitten 2 | Which currency? | 6.2, 6.6: a CC / Cash switch, never mixed (11.2 b); 6.8 keeps `isCC` |
| Old Man 1 | Two steps missing from the price | 3.9, 6.4: the 0.75× to 1.25× span and the 3%; TCM moves the 3% into the default (11.2 a) |
| Old Man 2 | V, L, F, I are in PZ2QoL's keys; is `size` Vitality? | 6.8 |
| Lilith 4 | The key on an unchecked ID | 6.8: the key stays `listingKey`; the ID is a field |
| Lilith 5, Kitten 4, Old Man | The franchise-wide store is open | 8.1, 11.3 |
| Lilith 6 | `rename` | 7.1: dropped |
| Lilith 7 | Where the global pause shows | 8.2: BEAST's settings page |
| Kitten 3, Old Man 3 | The pause's floor | 8.2: never under 1 s |

14.2. **On draft 4 (`8400ff5`):** approved by all three, with these notes:

| Reviewer | Note | Fix |
|---|---|---|
| Kitten, inline | The default's −3% can land under the game's lower limit | 3.8, 6.4: rounded and clamped again after the % |
| Lilith 2, Kitten +1 | Buy's wait for the actions context needs a limit | 6.5 step 2: at most 10 s, then the buy fails and sends nothing |
| Lilith 1 | A repriced listing counts twice | 6.8: as in PZ2QoL; dedupe on the ID if the first session finds it stable |

14.3. **Draft 5:** the owner answered draft 4's proposals, 11.2 a–c in 14.1, as 11.1 u–w. Bargains no longer uses a zoo, so E5 and E6 left 8.1.

14.4. **On draft 5 (`30c28e8`):** approved by all three, with these notes:

| Reviewer | Note | Fix |
|---|---|---|
| Old Man, Lilith 1, Kitten | A listing's own Recommended: say it's 3.9 applied to its animal, itself left out | 6.5, with PZ2QoL's `comparablesIn` kept |
| Old Man, Lilith 2, Kitten | The margin assumes a free, immediate resale | 6.5; 11.4 checks a sale fee and relisting at once |
| Kitten, inline | The player's own listings as bargains | 6.5, 6.6: left out, by the seller's own-profile flag |
| Lilith 3 | Game refs drift per file between builds | The spec's 27037565 refs were read from that build's export (2026-12-07), not offset |

14.5. **Draft 6:** the owner's decisions of 2026-12-08, 11.1 x and y. The book in memory: 6.8, 8.1, 11.3, 12. Recommended 0 under 6 comparables, no blend: 3.8, 3.9, 3.10, 5.3, 6.4.

14.6. **On draft 6 (`d1b743a`):** changes requested by Old Man and Lilith; Kitten commented.

| Reviewer | Note | Fix |
|---|---|---|
| Lilith 1 | Count the 6 on step 1's final list, not on the whole species: widening never crosses the colour-morph, shoal and own-listing filters | 3.9, 3.10, 11.1 y: 0 when the final list holds fewer than 6, after widening as far as the whole species (the owner's "whole species") |
| Old Man, Lilith 2 | 3.10 lost its Low row, which the meter and Bargains use | 3.10: Low row |
| Lilith 3 | A minimum of 6 brings in more guessed medal steps | 3.10: expected, more prices Low |
| Lilith 4 | "vs Recommended" divides by 0 | 4.4: "–" when Recommended is 0 |
| Lilith 5 | Quick List disabled after a restart should say why | Not taken: the owner's 0 is quiet (11.1 y); the badge shows 0 CC and Refresh prices sits beside it (5.1) |
| Kitten, inline | A 0 on the Trades Desk must never take a listing off | 3.8: left as it is, PZ2QoL's `ready` / `noPrice` split |
| Old Man 1 | PZ2QoL's book is written to `localStorage`, which Gameface keeps in memory | 6.8 says so |
| Old Man 2 | Does the book last across a zoo load? | 6.8, 11.4: a first-session check |

14.7. **On `a72e56e`:** approved by all three, with two nits: the owner's quiet 0 belongs with the decisions (Lilith: 11.1 y, 13); the count of the 6 was Lilith's finding alone (Kitten: 14.6).

14.8. **Draft 7:** the owner's decision of 2026-12-08, 11.1 z: TCM stands alone. 3.5, 8.1, 8.3, 12, 13.

14.9. **On draft 7 (`37f1e51`):** approved by Lilith and Old Man; Kitten commented.

| Reviewer | Note | Fix |
|---|---|---|
| Kitten, inline | The score matches the badge only if the gene read is copied too | 8.3: `readAnimal`'s rule, a value outside 0 to 1 left out |
| Lilith 1 | Cite `relevantGenes` and `isNum` too; name `kincull.js:174` as the one not to copy | 8.3: `scores.js:9-33`; `kincull.js:174` named |
| Lilith 2, Kitten | Two copies drift silently | 8.3: TCM's tests pin fixed animals to Gene Lens Master's numbers. Gene Lens Master's own tests already pin `readAnimal` (`tests/badge.test.mjs`); it isn't changed for TCM |
| Old Man | Name the commit the copy comes from | 8.3: `738ad2a` |
| Lilith, follow-up | The desks import Kin's page code too | 8.3: the `scores.js`, `kinpanel.js` and species-name helpers copied; species names are the game's, with no setting; `panelApi` not ported |

14.10. **On `e33d4a9`:** approved by all three, with two notes:

| Reviewer | Note | Fix |
|---|---|---|
| Kitten, inline | `speciesnames.js` imports Kin's settings and `errors.js` | 8.3: the check fixed at true, errors sent to TCM's own |
| Lilith, correcting her approval | The pinned tests must feed raw rows, so they cover the read too | 8.3: raw rows through TCM's read |

14.11. **Draft 8:** the owner's decision of 2026-12-08, 11.1 aa: TCM's code is written, not ported. 8.3, 11.1, 13.

14.12. **Draft 9:** the owner's decision of 2026-12-08, 11.1 bb: prices come only from explicit refreshes. 3.8, 6.2, 6.7, 6.8, 11.1, 13.

14.13. **On T3 (TCM#11):** 3.10 says how High reads when the medals are unknown (Lilith, Kitten: PZ2QoL's own tiering).

14.14. **Draft 10:** the owner's facts of 2026-12-08 after S26b, 11.1 cc: the Market's 10 pages and their sort (6.8), his own listings never in the Market (6.5), and wider refreshes as a later option (6.7). On TCM#16 Lilith and Kitten found a refresh set no sort, so the player's last Trading-tab sort could pick a capped species' 120; the owner chose Genetic Ratings, highest first (6.8).
