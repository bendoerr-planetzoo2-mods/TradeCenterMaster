<p align="center">
  <img src="docs/brand/tcm-wordmark.svg" width="500" alt="Trade Center Master: animal market toolkit, a Planet Zoo 2 BEAST mod">
</p>

<h3 align="center">Master the market.</h3>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#if-something-looks-wrong">Something wrong?</a> ·
  <a href="#how-ai-is-used-here">AI use</a> ·
  <a href="#for-developers">For developers</a>
</p>

A Planet Zoo 2 mod for the animal Market: list, trade, release and reprice your animals in bulk, and see what a species is listed for.

It adds four tools to Animal Trading & Storage:

- **Sales Desk:** list, quick trade, quick release or rehome animals from storage, many at a time.
- **Trades Desk:** your animals on the Market and how stale each listing is, with Reprice and Unlist.
- **Quick List:** a button in the storage panel that lists the selected animal at your default price.
- **Market Insights:** a species' market and one animal's price in detail, with Bargains and Buy.

The three pages open from buttons at the right of the Storage and Trading tabs' headers.

## Is it safe to install?

- **It acts only when you click.** Stop ends a run before its next step, and so does opening or closing Animal Storage. Stop can't recall animals already sent: a quick trade, release or rehome sends up to 40 at once.
- **It never writes your save file.** It changes your zoo only through the game's own Market actions, the ones you would click by hand. Those changes are real, and the game saves them as usual.
- **It is gentle with the game's servers.** Between the actions it sends for you, it waits 1.5 seconds by default, never less than 1; change it on BEAST's settings page. Refreshing prices turns Market pages 0.4 seconds apart, and refreshes at least 3 seconds apart.
- **It opens no connections of its own.**
- **It is easy to remove.** It is one folder. Its settings are kept in your player profile, not your save.

## How AI is used here

**AI wrote most of the code and documentation in Trade Center Master. I directed all of it.**

I've been a software engineer for 20 years, and software craftsmanship is what I've built my name on. I won't put that name on anything that doesn't meet the standards I've held my whole career. That includes Trade Center Master.

So no, it isn't vibe coded. Vibe coding tends to chase one thing, "it works", at the cost of everything else. I hold Trade Center Master to four: it has to work, perform well, be good to use and be maintainable.

I work with AI the way a principal engineer works with junior engineers. I'm involved in every part of the project: I set the direction, make the calls and decide when something is good enough. I leave the typing to the AI, and it's very fast at it.

If the past year of AI has taught me anything, it's that the value of my work is in the outcome, and for me the outcome is more than "it works".

## Install

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

> [!NOTE]
> There is no download yet. Trade Center Master 0.2.0 is not released.

> [!CAUTION]
> **Compatibility:** don't install it with Mike's QoL Toolbox (PZ2QoL), or another mod that replaces the Storage or Trading screens. Trade Center Master doesn't work on a screen another mod has replaced.

1. Install the newest [BEAST](https://github.com/bendoerr/BEAST). Trade Center Master needs it, and early test builds of BEAST 0.1 lack the settings and buttons it uses.
2. Close the game.
3. Open the game's folder. In Steam, right-click Planet Zoo 2, then **Manage** > **Browse local files**.
4. Put the `TradeCenterMaster` folder in `Win64\ovldata`, beside the `BEAST` folder.
5. Start the game. The line at the bottom left of the main menu names the mods that loaded.

The Market actions work only in an online Franchise.

> [!CAUTION]
> Every action runs on one click, with no confirmation. A quick trade, release or rehome can't be undone.

> [!CAUTION]
> The **If refused** setting can quick trade or release an animal the Market refuses. Its default, **leave**, does neither.

**Updating?** Replace the old `TradeCenterMaster` folder with the new one. Don't keep both.

**Removing it?** Close the game and delete the `TradeCenterMaster` folder. Settings you changed stay in your player profile, unused.

## If something looks wrong

> [!NOTE]
> **Questions or trouble?** Come and ask on [Discord](https://discord.gg/xZvnJqwAX9).

- **The buttons don't show.** The line at the bottom left of the main menu also names mods that were skipped or failed, and why. Another mod may have replaced the Storage or Trading screen.
- **A row says "The game won't trade it".** The game doesn't allow that animal on the Market.
- **A run won't stop.** Press Stop, or close Animal Storage.
- **Found a bug?** You can also [open an issue](https://github.com/bendoerr/TradeCenterMaster/issues) or talk to me on [Discord](https://discord.gg/xZvnJqwAX9).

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

On Windows, from a [BEAST](https://github.com/bendoerr/BEAST) checkout, with Python 3.11 or newer and [cobra-tools](https://github.com/OpenNaja/cobra-tools). cobra-tools' Python packages must be installed in that Python, or pass a Python that has them with `--python FILE`.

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

## Licence

[MIT](LICENSE). Planet Zoo 2 is a game by Frontier Developments. Trade Center Master is unofficial and not affiliated with Frontier.
