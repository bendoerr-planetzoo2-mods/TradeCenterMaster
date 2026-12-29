<p align="center">
  <img src="docs/brand/tcm-wordmark.svg" width="500" alt="Trade Center Master: animal market toolkit, a Planet Zoo 2 BEAST mod">
</p>

<h3 align="center">Master the market.</h3>

<p align="center">
  <a href="docs/player-guide.md">Player guide</a> ·
  <a href="#install">Install</a> ·
  <a href="#if-something-looks-wrong">Something wrong?</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#for-developers">For developers</a> ·
  <a href="#ai-disclosure">AI disclosure</a>
</p>

A Planet Zoo 2 mod for the animal Market: list, trade, release and reprice your animals in bulk, and see what a species is listed for.

<p align="center">
  <a href="docs/player-guide.md#market-insights"><img src="docs/images/market-insights.png" width="860" alt="Market Insights: a species' listings on a chart, what lists for more, and one animal's prices"></a>
</p>

<p align="center">
  <a href="docs/player-guide.md#sales-desk"><img src="docs/images/sales-desk.png" width="60%" alt="The Sales Desk with four animals selected and the total for each action"></a>
  <a href="docs/player-guide.md#sales-desk"><img src="docs/images/filters.png" width="37%" alt="The Sales Desk's filters"></a>
</p>

It adds four tools to Animal Trading & Storage:

- **Market Insights:** a species' market and one animal's price in detail, with Bargains and Buy.
- **Sales Desk:** list, quick trade, quick release or rehome animals from storage, many at a time.
- **Trades Desk:** your animals on the Market and how stale each listing is, with Reprice and Unlist.
- **Quick List:** a button in the storage panel that lists the selected animal at your default price.

The three pages open from buttons at the right of the Storage and Trading tabs' headers.

## BEAST Ecosystem

| &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | GitHub | Nexus | What it does |
|:---:|---|---|---|
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/BEAST/main/docs/brand/beast-paw.svg" width="40" height="40" alt=""> | [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/105) | **Unleash the ecosystem.** UI/UX Modding Framework and Loader. Lets mods share the game's screens. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/TradeCenterMaster/main/docs/brand/tcm-icon.svg" width="40" height="40" alt=""> | [Trade Center Master](https://github.com/bendoerr-planetzoo2-mods/TradeCenterMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/106) | **Master the market.** Discover market insights, list, trade, release and reprice your animals in bulk. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/ZooBreedingMaster/main/docs/brand/zbm-icon.svg" width="40" height="40" alt=""> | [Zoo Breeding Master](https://github.com/bendoerr-planetzoo2-mods/ZooBreedingMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/107) | **Master the family tree.** Plans each species' breeding and makes the moves, when you say so or by itself. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster/main/docs/brand/rgm-icon.svg" width="40" height="40" alt=""> | [Release Group Master](https://github.com/bendoerr-planetzoo2-mods/ReleaseGroupMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/108) | **Master the return to the wild.** Optimize, pack and automate release groups. |
| <img src="https://raw.githubusercontent.com/bendoerr-planetzoo2-mods/GeneLensMaster/main/docs/brand/glm-icon.svg" width="40" height="40" alt=""> | [Gene Lens Master](https://github.com/bendoerr-planetzoo2-mods/GeneLensMaster) | [Nexus](https://www.nexusmods.com/planetzoo2/mods/109) | **Master the gene pool.** Discover the game's hidden genetics. |

## Install

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

> [!CAUTION]
> **Compatibility:** Don't use it with other mods that change the game's interface, unless they're BEAST mods too. Those mods take over a whole game screen, and Trade Center Master won't show up on a screen another mod has taken.

1. Install [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) first: 1.0 or a newer 1.x.
2. Download the `TradeCenterMaster` zip from [Nexus](https://www.nexusmods.com/planetzoo2/mods/106) or the [latest release](https://github.com/bendoerr-planetzoo2-mods/TradeCenterMaster/releases/latest) and unzip it.
3. Close the game.
4. Open the game's folder. In Steam, right-click Planet Zoo 2, then **Manage** > **Browse local files**.
5. Put the `TradeCenterMaster` folder in `Win64\ovldata`, beside the `BEAST` folder.
6. Start the game. The line at the bottom left of the main menu names the mods that loaded.

The Market actions work only in an online Franchise.

**Updating?** Replace the old `TradeCenterMaster` folder with the new one. Don't keep both.

**Removing it?** Close the game and delete the `TradeCenterMaster` folder. Settings you changed stay in your player profile, unused.

## If something looks wrong

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

- **The buttons don't show.** The line at the bottom left of the main menu also names mods that were skipped or failed, and why. Another mod may have replaced the Storage or Trading screen.
- **A row says "The game won't trade it".** The game refuses it on the Market, and for Quick trade, Quick release and Rehome.
- **Found a bug?** You can also [open an issue](https://github.com/bendoerr-planetzoo2-mods/TradeCenterMaster/issues) or talk to me on [Discord](https://discord.gg/xZvnJqwAX9).

## Maintenance Commitment

I am committing to maintain BEAST and its four mods for a minimum of 12 months (all of 2027), even if I stop playing. That means I'll make sure they continue to work with each game release, and I'll address issues and help troubleshoot.

## FAQ

**Will it sell my animals on its own?**<br>
No. Nothing happens until you click a button.

**Can I stop it halfway?**<br>
Yes. Press Stop or close Animal Storage. Quick trades, releases and rehomes go out in groups of up to 40, and you can't get back a group that's already gone. If you stop a Reprice, animals already off the Market stay in storage, unlisted.

**Does it change my save?**<br>
It doesn't edit the file. It uses the game's own Market, so the trades are real and the game saves them like any other.

**Why does it wait between animals?**<br>
So it doesn't hammer the game's servers. The wait is 1.5 seconds. You can change it on BEAST's settings page, down to 1 second.

That's all you need to play. Everything below is for developers.

---

# For developers

## What's where

| Path | What |
|---|---|
| `pack/TradeCenterMaster/Main/` | The Lua that runs in the game: registration with BEAST, the listing engine, the Market reads |
| `pack/TradeCenterMaster/UI/` | The pages, the storage panel's button and their styles |
| `tests/lua/` | Offline tests for the Lua |
| `tests/*.test.mjs` | Offline tests for the page code |
| `tools/check_globals.py` | Finds Lua names that would be nil in the game |
| `docs/` | The spec and the release 1 plan |

## Build

On Windows, from a [BEAST](https://github.com/bendoerr-planetzoo2-mods/BEAST) checkout, with Python 3.11 or newer and [cobra-tools](https://github.com/OpenNaja/cobra-tools). cobra-tools' Python packages must be installed in that Python, or pass a Python that has them with `--python FILE`.

```
python tools/build_pack.py --cobra-tools DIR --src <this repo>/pack/TradeCenterMaster --out DIR
```

## Test

CI runs these steps. It needs Lua 5.3, the game's version, and Node 22 or newer.

```
git ls-files -z '*.lua' | xargs -0 -n1 luac5.3 -p
python3 tests/test_check_globals.py luac5.3
python3 tools/check_globals.py --luac luac5.3 $(git ls-files 'pack/*/Main/*.lua')
failed=0; for f in tests/lua/test_*.lua; do lua5.3 "$f" || { echo "FAILED $f"; failed=1; }; done; test $failed -eq 0
node --test "tests/**/*.test.mjs"
```

## Read more

- [`AGENTS.md`](AGENTS.md): the rules for working in this repo.
- [`docs/`](docs): what Trade Center Master does, and how release 1 is built.
- [`docs/brand/`](docs/brand): the logo, colours and typefaces.
- [`ACKNOWLEDGMENTS.md`](ACKNOWLEDGMENTS.md): the work it builds on.

---

## AI Disclosure

### What AI costs the planet

Planet Zoo 2 is a game that encourages conservation, and I use AI to make mods for it. AI runs in data centers that use a lot of electricity and water. Much of that electricity still comes from [burning fossil fuels](https://www.iea.org/reports/energy-and-ai/energy-supply-for-ai). That's bad for the climate and it's bad for animals. If that's why you don't like seeing AI in a Planet Zoo mod, I get it, and I think it's a fair reason to skip this one.

I still use AI, and I don't know what my share of the damage is. In December 2026 I started donating $100 a month to the [Renewable Energy Wildlife Institute](https://rewi.org). They fund and do research on building wind and solar without hurting wildlife, like stopping turbines when eagles or bats are near. I don't think a donation cancels anything out. It just seemed like the right place to start.

If you want to help too:

- **Go to a local hearing.** It's free. Clean energy projects often need local approval, and the folks who support them often don't show up.
- **Support a group that gets folks there.** [Greenlight America](https://www.greenlightamerica.org) does this across the US. A local group is great too.
- **Help protect wildlife near wind and solar.** [Donate to REWI](https://rewi.org/get-involved/donate/).

### How AI is used here

**AI wrote most of the code and documentation in Trade Center Master. I directed all of it.**

I've been a software engineer for 20 years, and software craftsmanship is what I've built my name on. I won't put that name on anything that doesn't meet the standards I've held my whole career. That includes Trade Center Master.

So no, it isn't vibe coded. Vibe coding tends to chase one thing, "it works", at the cost of everything else. I hold Trade Center Master to four: it has to work, perform well, be good to use and be maintainable.

I work with AI the way a principal engineer works with junior engineers. I'm involved in every part of the project: I set the direction, make the calls and decide when something is good enough. I leave the typing to the AI, and it's very fast at it.

If the past year of AI has taught me anything, it's that the value of my work is in the outcome, and for me the outcome is more than "it works".

## License

[MIT license](LICENSE) · [Acknowledgments](ACKNOWLEDGMENTS.md)

Trade Center Master is unofficial and isn't affiliated with Frontier Developments.
