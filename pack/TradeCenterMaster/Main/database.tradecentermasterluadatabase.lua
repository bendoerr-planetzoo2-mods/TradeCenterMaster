-----------------------------------------------------------------------
--  Database.TradeCenterMasterLuaDatabase: Trade Center Master 0.1.0.
--  The Market mod: Quick List, the Sales Desk, the Trades Desk and
--  Market Insights (docs/2026-12-07 Trade Center Master spec.md).
--  Needs BEAST 0.1 and no other mod (spec 8.3).
--
--  Release 1 plan step T0: the registration only. The engine, the pages
--  and the settings arrive in later steps
--  (docs/2026-12-08 Trade Center Master release 1 plan.md).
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

local Database = module(...)

-- only BEAST's names (BEAST spec 4.1): the game calls every hook it finds here
local BEASTEntry = {
	AddBEASTMod = function(fnAdd)
		fnAdd({
			name = "TradeCenterMaster",
			version = "0.1.0",
			needsBEAST = "0.1",
		})
	end,
}

Database.AddContentToCall = function(tContentToCall)
	pcall(table.insert, tContentToCall, BEASTEntry)
end
