# Trade Center Master: player guide

Trade Center Master lists, trades, releases and reprices animals in bulk, and shows what a species is listed for. It needs an online Franchise. To install it, see the [README](../README.md#install).

[Prices](#prices) · [Market Insights](#market-insights) · [Sales Desk](#sales-desk) · [Trades Desk](#trades-desk) · [Quick List](#quick-list) · [Settings](#settings)

These buttons, at the right of the Trading and Storage headers, open the Sales Desk, the Trades Desk and Market Insights.

<img src="images/buttons.png" width="300" alt="Three round buttons: a gavel, a clock and a paw with a magnifier">

## Prices

**Refresh prices** reads other players' conservation credit listings of the species shown. Until then, and after every restart, animals have no market price. These are asking prices. The game doesn't show sales.

An animal is priced from its comparables: listings of its species, with the same medal, sex, age and color morph if there are at least 6.

<img src="images/market-pricing.png" width="340" alt="The Market Pricing menu">

| Rule | Price | Range | Default |
|---|---|---|---|
| Recommended | The comparables' price at the animal's gene score, plus or minus a percentage | −75 to 75 | −3 |
| Suggested | 2% under the cheapest comparable, within 85% to 100% of Recommended | | |
| Cheapest | The cheapest comparable, plus or minus a percentage | −50 to 100 | 0 |
| Fixed | Your price. 0 lists nothing | 0 to 1,000,000 | 0 |
| Place in line | A point in the comparables' prices: 0% cheapest, 50% median, 100% dearest | 0 to 100 | 25 |
| Quick release × | A multiple of what Quick release pays | 1 to 100 | 10 |
| Cut mine by % | Trades Desk only. Your asking price, less a percentage | 0 to 50 | 0 |

Recommended and Suggested need 6 comparables. A dash means no price. Prices are held to the game's limits for the animal.

| Confidence | Comparables |
|---|---|
| High | 6 or more close to the animal |
| Medium | The whole species, or prices scaled from other medals or morphs |
| Low | Scaled partly by a guess |
| None | Fewer than 6 |

## Market Insights

<img src="images/market-insights.png" width="860" alt="Market Insights for the gemsbok">

Pick a species and press **Refresh prices**.

<img src="images/chart.png" width="620" alt="The gemsbok price chart, with the selected animal ringed in pink">

| On the chart | Meaning |
|---|---|
| Dot | A listing, in its medal's color. Click it for details |
| Dark line and band | The median price, and the middle half of the prices |
| Shaded columns | The gene scores of Bronze, Silver and Gold |
| Pink ring and line | The selected stored animal, and its comparables' price by gene score |
| Dots with a dark rim | Its comparables |

**Prices by group** gives the prices of all listings, yours, and each sex and age, medal and color morph. **What lists for more** compares median prices by medal, morph, sex and age. Gold gemsbok above list at 2.5 times those without a medal.

Select a stored animal to see each rule's price, its place in line among the comparables, and its multiple of what Quick release pays.

**Bargains** shows listings at least 30% under their own Recommended price, at Medium or High confidence. The 30% is a setting.

<img src="images/listing.png" width="360" alt="A bargain: asking 900, Recommended 2,500, margin 1,530, and the Buy button">

| Figure | Meaning |
|---|---|
| vs curve | The asking price against Recommended |
| Margin | Your default price, at most 10,000, less the asking price |

**Buy** spends the credits at once, without confirmation. It buys only if the animal and price haven't changed. After **Check the trade centre**, the purchase may have gone through.

## Sales Desk

<img src="images/sales-desk.png" width="860" alt="The Sales Desk with four gemsbok selected">

Select animals and press an action.

| Action | Result |
|---|---|
| List on market | Lists them at the Market Pricing price |
| Quick trade | Trades them away for cash |
| Quick release | Releases them for conservation credits |
| Rehome | The game's Rehome |

There is no confirmation. Only listings can be undone, with **Unlist** on the Trades Desk. **Stop** ends a run without undoing it.

Animals hidden by a filter stay selected, and actions include them.

| State | Meaning |
|---|---|
| On the market, Being moved | Can't be selected |
| Pregnant, Juvenile, or Elderly, infertile | Can't be listed |
| Quick trade only | Can't be listed. Quick trade, Quick release or both are allowed |
| Rehome only | Can only be rehomed |
| The game won't trade it, or a reason such as an injury | No action is allowed |

The last three need a check. Selecting an animal checks it. **Check storage** checks the species shown.

Select all skips animals tagged Keep. Shoals are left out.

<img src="images/filters.png" width="480" alt="The Sales Desk's filters">

| Filter | Keeps |
|---|---|
| Show: Blocked | Animals that are being moved, pregnant, juvenile, elderly and infertile, or allowed no action |
| Ranges | And: animals in every gene range you set. Or: in any of them |
| Past the best | Sellable animals beyond the best N of each species and sex |
| Recommended price | A price range, whatever Market Pricing is set to |

## Trades Desk

Your listings, most urgent first.

| Column | Meaning |
|---|---|
| vs Rec. | Your asking price against Recommended |
| In line | Your place among the comparables. 1 is the cheapest |
| Staleness | Red: Stale. Amber: Watch or Underpriced. Green: Healthy |
| New price | What **Reprice** lists it at |

Staleness is a score from 0 to 100: price against Recommended, place in line and time listed. Stale starts at 50, Watch at 25. Underpriced is at least 15% under Recommended and below every comparable. Time listed counts only for listings made with Trade Center Master since the game started.

**Reprice** takes listings off the market and lists them again at the new price. Those without a new price, or with the same one, stay up. If you stop it, animals already taken off stay in storage. **Unlist** only takes them off.

## Quick List

<img src="images/quick-list.png" width="360" alt="The storage panel, with Quick List at the bottom">

**Quick List** lists the selected animal at your default price, shown on the button. The dot is the confidence: green High, yellow Medium, orange Low, gray None. The round buttons refresh the species' prices and open Market Insights.

It's off without a price, with more than one animal selected, offline, or if the game doesn't allow the animal on the market.

## Settings

The gear on each page opens them. They include each rule's default figure.

| Setting | Effect | Options | Default |
|---|---|---|---|
| Default price | The rule for Quick List, and the one the desks open with | Any rule but Cut mine by % | recommended |
| Duration | How long listings run | longest (12 hours), default (6 hours) | longest |
| If refused | What happens to an animal the game refuses to list | leave, quicktrade, release | leave |
| Bargain: % under Recommended | What counts as a bargain | 1 to 90 | 30 |
| Deep Market Refresh | Reads up to 480 listings a species instead of the newest 120. Slower | On, Off | Off |
| Seconds between actions | The wait after each listing, unlisting or purchase, and between groups of up to 40 quick trades, quick releases or rehomes. Shared by all BEAST mods | 1 to 10 | 1.5 |
