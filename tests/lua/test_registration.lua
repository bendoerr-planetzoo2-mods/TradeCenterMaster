-----------------------------------------------------------------------
--  The registration (release 1 plan, T0): the database file adds one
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
check(type(tMod.hub) == "table" and tMod.hub.scripts[1] == "js/mods/tcm/engine.js" and tMod.hub.scripts[2] == "js/mods/tcm/market.js",
	"the engine's and Refresh prices' page scripts on the hub page")
check(type(tMod.onPage) == "function", "onPage is a function")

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

print(nFailed == 0 and "all passed" or (nFailed .. " failed"))
os.exit(nFailed == 0 and 0 or 1)
