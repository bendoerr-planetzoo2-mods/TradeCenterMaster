-----------------------------------------------------------------------
--  Database.TradeCenterMasterLuaDatabase: Trade Center Master 0.2.0.
--  The Market mod: Quick List, the Sales Desk, the Trades Desk and
--  Market Insights (docs/2026-12-07 Trade Center Master spec.md).
--  Needs BEAST 0.1 and no other mod (spec 8.3).
--
--  Release 1 plan T4, T5: the listing engine (TCM.Engine, tcm.engine.lua);
--  T6: Refresh prices (TCM.MarketPeek, tcm.marketpeek.lua). Both reached
--  only through BEAST: hooks on the storage mode, onPage for the hub page,
--  the handle for server errors and the action pause. The page side
--  (js/mods/tcm/engine.js, market.js) answers them.
--
--  The game runs this file without catching errors (BEAST spec 2.55):
--  every global is a local taken before module(...) (2.56), and the
--  top level only builds tables.
--  Writes nothing to saves.
--  Uninstall: delete Win64\ovldata\TradeCenterMaster while the game is
--  closed.
-----------------------------------------------------------------------
local global = _G
local pcall  = global.pcall
local table  = global.table
local type   = global.type

local Database = module(...)

local STORAGE = "StartScreen.Globe.AnimalStorageHubMode"

-- TCM's modules, loaded on first use (never at this file's top level)
local function need(sModule)
	local bOk, t = pcall(global.require, sModule)
	return (bOk and type(t) == "table") and t or nil
end

-- the engine's function sName (TCM.Engine)
local function call(sName, ...)
	local Engine = need("TCM.Engine")
	if Engine ~= nil then
		return Engine[sName](...)
	end
end

-- Refresh prices' function sName (TCM.MarketPeek)
local function peek(sName, ...)
	local Peek = need("TCM.MarketPeek")
	if Peek ~= nil then
		return Peek[sName](...)
	end
end

-- only BEAST's names (BEAST spec 4.1): the game calls every hook it finds here
local BEASTEntry = {
	AddBEASTMod = function(fnAdd)
		local handle = fnAdd({
			name = "TradeCenterMaster",
			version = "0.2.0",
			needsBEAST = "0.1",
			overlay = "TradeCenterMaster/UI/TradeCenterMasterUI",
			hub = { css = { "css/mods/tcm.css" }, scripts = { "js/mods/tcm/engine.js", "js/mods/tcm/market.js", "js/mods/tcm/quicklist.js",
				"js/mods/tcm/salesdesk.js", "js/mods/tcm/tradesdesk.js", "js/mods/tcm/insights.js" } },
			-- the desks (release 1 plan T8-T10): BEAST pages (E1, BEAST plan section 9 row 8)
			-- each page at most 98rem wide, its width on any 16:9 screen: wider screens keep the same layout
			-- (BEAST#93; UI list item 34)
			pages = {
				{ name = "SalesDesk", title = "TCM Sales Desk", icon = "img/icons/IconTrade.svg", width = 98 },
				{ name = "TradesDesk", title = "TCM Trades Desk", icon = "img/icons/TimeRemaining.svg", width = 98 },
				{ name = "MarketInsights", title = "TCM Market Insights", icon = "img/icons/Icon_AnimalMarket.svg", width = 98 },
			},
			-- the global defaults every screen lists with (spec 5.2): the default price's rule and its value, Duration
			-- and If refused; and Bargains' threshold (spec 6.5, 8.1). BEAST's settings page (release 1 plan B5) changes them.
			-- It shows a choice as it is: Quick release ×'s is releaseTimes, apart from If refused's release
			settings = {
				{ key = "priceRule", type = "choice", options = { "recommended", "suggested", "cheapest", "fixed", "place", "releaseTimes" },
					default = "recommended", help = "Default price" },
				{ key = "recommendedPct", type = "number", default = -3, min = -75, max = 75, help = "Recommended ±%" },
				-- the cheapest comparable listing, moved: -5 is 5% under it, 100 twice it
				{ key = "cheapestPct", type = "number", default = 0, min = -50, max = 100, help = "Cheapest ±%" },
				{ key = "fixedPrice", type = "number", default = 0, min = 0, max = 1000000, help = "Fixed price" },
				-- how far up the comparables' prices (0 the cheapest, 50 their median), and how many times what Quick release pays
				{ key = "placePct", type = "number", default = 25, min = 0, max = 100, help = "Place in line %" },
				{ key = "releaseTimes", type = "number", default = 10, min = 1, max = 100, help = "Quick release ×" },
				{ key = "duration", type = "choice", options = { "longest", "default" }, default = "longest", help = "Duration" },
				{ key = "ifRefused", type = "choice", options = { "leave", "quicktrade", "release" }, default = "leave", help = "If refused" },
				-- Bargains (spec 6.5): at least this many percent under the listing's own Recommended
				{ key = "bargainPct", type = "number", default = 30, min = 1, max = 90, help = "Bargain: % under Recommended" },
				-- Deep Market Refresh (owner): Refresh prices reads a species four times, each filtered to a Fertility
				-- range, so past the Market's 120 listings; off at first (market.js FERTILITY_RANGES)
				{ key = "deepRefresh", type = "boolean", default = false, help = "Deep Market Refresh" },
			},
			onPage = function(oView, sWhere)
				if sWhere == "hub" then
					call("Attach", oView)
					peek("Attach", oView)
				end
			end,
		})
		if type(handle) == "table" then
			call("Setup", handle)
		end
	end,
	-- the storage mode: the engine's and Refresh prices' frame, their opening and closing (the Market put
	-- back before Animal Storage closes), and the game's own row-removing calls
	AddBEASTHooks = function(fnAdd)
		fnAdd({ module = STORAGE, func = "TransitionIn", before = function(oMode) call("OnStorageIn", oMode); peek("OnStorageIn", oMode) end })
		fnAdd({ module = STORAGE, func = "TransitionOut", before = function(oMode) peek("OnStorageOut", oMode); call("OnStorageOut", oMode) end })
		fnAdd({ module = STORAGE, func = "Advance", before = function(oMode) call("Tick", oMode); peek("Tick") end })
		for _, sFunc in global.ipairs({ "OnQuickTradeAnimals", "OnReleaseAnimalsToWild", "OnRehomeAnimals" }) do
			fnAdd({ module = STORAGE, func = sFunc, before = function() call("OnGameRemoves") end })
		end
	end,
}

Database.AddContentToCall = function(tContentToCall)
	pcall(table.insert, tContentToCall, BEASTEntry)
end
