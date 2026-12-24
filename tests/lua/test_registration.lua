-----------------------------------------------------------------------
--  The registration: the database file adds one
--  BEAST entry, and its AddBEASTMod gives TCM's name, version and the
--  BEAST it needs.
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_registration.lua
--  Grade: offline. module() below stands in for the game's.
-----------------------------------------------------------------------
local nFailed = 0
local function check(bOk, sWhat)
	if bOk then
		print("ok   " .. sWhat)
	else
		nFailed = nFailed + 1
		print("FAIL " .. sWhat)
	end
end

-- the game's module(...): a table kept in package.loaded under the name
function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

local NAME = "Database.TradeCenterMasterLuaDatabase"
local fnFile = assert(loadfile("pack/TradeCenterMaster/Main/database.tradecentermasterluadatabase.lua"))
fnFile(NAME)
local Database = package.loaded[NAME]
check(type(Database) == "table" and type(Database.AddContentToCall) == "function", "AddContentToCall is defined")

local tContent = {}
Database.AddContentToCall(tContent)
check(#tContent == 1, "one entry added")

local tEntry = tContent[1] or {}
local nKeys = 0
for _ in pairs(tEntry) do
	nKeys = nKeys + 1
end
check(nKeys == 2 and type(tEntry.AddBEASTMod) == "function" and type(tEntry.AddBEASTHooks) == "function", "the entry holds AddBEASTMod and AddBEASTHooks")

local tHooks = {}
tEntry.AddBEASTHooks(function(t) tHooks[#tHooks + 1] = t end)
local tFuncs = {}
for _, h in ipairs(tHooks) do
	if h.module == "StartScreen.Globe.AnimalStorageHubMode" and type(h.before) == "function" then
		tFuncs[#tFuncs + 1] = h.func
	end
end
table.sort(tFuncs)
check(table.concat(tFuncs, ",") == "Advance,OnQuickTradeAnimals,OnRehomeAnimals,OnReleaseAnimalsToWild,TransitionIn,TransitionOut",
	"six before-hooks on the storage mode")

local tMods = {}
tEntry.AddBEASTMod(function(t) tMods[#tMods + 1] = t end)
check(#tMods == 1, "AddBEASTMod adds one mod")

local tMod = tMods[1] or {}
check(tMod.name == "TradeCenterMaster", "name is TradeCenterMaster")
check(type(tMod.version) == "string" and string.find(tMod.version, "^%d+%.%d+%.%d+$") ~= nil, "version is x.y.z")
check(tMod.needsBEAST == "0.1", "needs BEAST 0.1")
check(tMod.overlay == "TradeCenterMaster/UI/TradeCenterMasterUI", "its overlay")
check(type(tMod.hub) == "table" and tMod.hub.scripts[1] == "js/mods/tcm/engine.js" and tMod.hub.scripts[2] == "js/mods/tcm/market.js"
	and tMod.hub.scripts[3] == "js/mods/tcm/quicklist.js" and tMod.hub.scripts[4] == "js/mods/tcm/salesdesk.js"
	and tMod.hub.scripts[5] == "js/mods/tcm/tradesdesk.js" and tMod.hub.scripts[6] == "js/mods/tcm/insights.js" and #tMod.hub.scripts == 6,
	"the engine's, Refresh prices', Quick List's, the two desks' and Market Insights' page scripts on the hub page, in that order")
check(type(tMod.pages) == "table" and #tMod.pages == 3 and tMod.pages[1].name == "SalesDesk"
	and tMod.pages[1].title == "TCM Sales Desk" and tMod.pages[2].name == "TradesDesk"
	and tMod.pages[2].title == "TCM Trades Desk" and tMod.pages[3].name == "MarketInsights"
	and tMod.pages[3].title == "TCM Market Insights", "the two desks' and Market Insights' pages, short titles")
check(tMod.pages[1].icon == "img/icons/IconTrade.svg" and tMod.pages[2].icon == "img/icons/TimeRemaining.svg"
	and tMod.pages[3].icon == "img/icons/Icon_AnimalMarket.svg", "each page's icon is its toolbar button's (toolbar.js KINDS)")
check(tMod.pages[1].width == 98 and tMod.pages[2].width == 98 and tMod.pages[3].width == 98, "each page at most 98rem wide, its 16:9 width")
check(tMod.hub.css ~= nil and tMod.hub.css[1] == "css/mods/tcm.css", "its stylesheet")
check(type(tMod.onPage) == "function", "onPage is a function")

-- the global defaults: the keys, their starting values and choices
local tSet = {}
for _, f in ipairs(tMod.settings or {}) do
	tSet[f.key] = f
end
check(tSet.priceRule and tSet.priceRule.default == "recommended" and table.concat(tSet.priceRule.options, ",") == "recommended,suggested,cheapest,fixed,place,releaseTimes",
	"default price: a rule, Recommended to start; Cut mine by % isn't one (it needs a listing)")
check(tSet.recommendedPct and tSet.recommendedPct.default == -3, "Recommended -3% to start")
check(tSet.recommendedPct.min == -75 and tSet.recommendedPct.max == 75 and tSet.cheapestPct.min == -50 and tSet.cheapestPct.max == 100,
	"Recommended -75% to 75%; Cheapest -50% to 100% (twice it) (owner)")
check(tSet.placePct and tSet.placePct.default == 25 and tSet.placePct.min == 0 and tSet.placePct.max == 100
	and tSet.releaseTimes and tSet.releaseTimes.default == 10 and tSet.releaseTimes.min == 1 and tSet.releaseTimes.max == 100,
	"Place in line 25% and Quick release x10 to start (owner)")
check(tSet.cheapestPct and tSet.cheapestPct.default == 0 and tSet.fixedPrice and tSet.fixedPrice.default == 0, "Cheapest at +-0% and Fixed at 0 until set")
check(tSet.duration and tSet.duration.default == "longest" and table.concat(tSet.duration.options, ",") == "longest,default", "Duration: Longest to start")
check(tSet.ifRefused and tSet.ifRefused.default == "leave" and table.concat(tSet.ifRefused.options, ",") == "leave,quicktrade,release",
	"If refused: Leave it to start")
check(tSet.bargainPct and tSet.bargainPct.default == 30 and tSet.bargainPct.type == "number", "Bargains: 30% under Recommended to start")
check(tSet.deepRefresh and tSet.deepRefresh.type == "boolean" and tSet.deepRefresh.default == false, "Deep Market Refresh: an on/off setting, off to start (owner)")
-- what the hooks and onPage reach: the engine and Refresh prices, in that order, Refresh prices first at closing
local tSeen = {}
local function stub(sName)
	return setmetatable({}, { __index = function(_, sFn) return function() tSeen[#tSeen + 1] = sName .. "." .. sFn end end })
end
package.loaded["TCM.Engine"] = stub("Engine")
package.loaded["TCM.MarketPeek"] = stub("Peek")
tMod.onPage({}, "hub")
check(table.concat(tSeen, ",") == "Engine.Attach,Peek.Attach", "onPage on the hub attaches both")
tSeen = {}
tMod.onPage({}, "park")
check(#tSeen == 0, "onPage on a park attaches nothing")
local tByFunc = {}
for _, h in ipairs(tHooks) do
	tByFunc[h.func] = h.before
end
for sFunc, sWant in pairs({ TransitionIn = "Engine.OnStorageIn,Peek.OnStorageIn", TransitionOut = "Peek.OnStorageOut,Engine.OnStorageOut",
	Advance = "Engine.Tick,Peek.Tick", OnQuickTradeAnimals = "Engine.OnGameRemoves" }) do
	tSeen = {}
	tByFunc[sFunc]({})
	check(table.concat(tSeen, ",") == sWant, sFunc .. " reaches " .. sWant)
end

-- BEAST's own Settings.Check, loaded the way the game loads it (tests/lua/beast.lua says when this runs). Last: standins.lua
-- replaces require, module and api, so every check above runs the same with or without BEAST
local sBeast = dofile("tests/lua/beast.lua")("skip parity: SKIPPED (BEAST not set), 0 of 1 compared")
if sBeast then
	local S = dofile(sBeast .. "/tests/standins.lua")
	S.DIRS[1] = sBeast .. "/packs/BEAST/Main/"
	BEASTState = nil
	package.loaded["BEAST.Settings"] = nil
	local tChecked, sWhy = require("BEAST.Settings").Check(tMod.settings)
	check(tChecked ~= nil, "parity: BEAST's Settings.Check accepts them" .. (sWhy and (": " .. sWhy) or ""))
end

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)
