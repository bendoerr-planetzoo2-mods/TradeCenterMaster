-----------------------------------------------------------------------
--  Database.TradeCenterMasterLuaDatabase: Trade Center Master 0.1.0.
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
			version = "0.1.0",
			needsBEAST = "0.1",
			overlay = "TradeCenterMaster/UI/TradeCenterMasterUI",
			hub = { scripts = { "js/mods/tcm/engine.js", "js/mods/tcm/market.js" } },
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
