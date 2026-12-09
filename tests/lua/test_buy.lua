-----------------------------------------------------------------------
--  The engine's buy job (release 1 plan T12; spec 6.5) on a fake game's
--  Market: a buy end to end; each of the game's gates (adopted,
--  unresearched, expired, adoptAllowed false, can't afford); the 10 s
--  wait for the game's market actions, nothing sent; no second buy (a
--  second Start, two listings in a job, no answer, a Stop after the
--  Adopt); the Market not shown; a listing that changed; the server's
--  errors; the pause before; reports from another page.
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_buy.lua
--  Grade: offline. The fake follows the game's own Market code (build
--  27123509: AnimalMarketInfoPanel.js, MarketAnimalListItem.js,
--  startscreen.globe.animalmarkethubmode.lua); the game itself is S28's.
-----------------------------------------------------------------------
local nFailed, nPassed = 0, 0
local function check(bOk, sWhat)
	if bOk then
		nPassed = nPassed + 1
		print("ok   " .. sWhat)
	else
		nFailed = nFailed + 1
		print("FAIL " .. sWhat)
	end
end

-- The game's module(...) and require, as BEAST's lab measured them (BEAST S6 logged "ui.controllers.frontendui";
-- BEAST tests/standins.lua, beast.core.lua): a module's table is kept in package.loaded under its name lower-cased,
-- and require finds it so. A look-up of the name as written, package.loaded["TCM.MarketPeek"], misses, as it did in
-- the game (BEAST S28; Lilith, Kitten, Old Man on #29)
function module(sName)
	local sKey = string.lower(sName)
	local t = package.loaded[sKey] or {}
	package.loaded[sKey] = t
	return t
end
local fnRequire = require
function require(sName)
	local t = package.loaded[string.lower(sName)]
	if t ~= nil then
		return t
	end
	return fnRequire(sName)
end

local G = {}
local LIST = "hubAnimalsData/animalMarketData/list/"
local GENES = { "size", "longevity", "fertility", "immunity" }

local function reset()
	G.nMs = 0
	G.DS = {}             -- path -> { field = value }
	G.tCalls = {}         -- the Market calls, as text
	G.tCallAt = {}
	G.tSent = {}
	G.tLater = {}
	G.sSelected = nil     -- the game's selectedAnimalID
	G.tActions = {}       -- the market actions context: { adoptAllowed }
	G.bAdoptAllowed = true
	G.nAnswerMs = 300     -- the actions fill this long after a select; nil: never
	G.nCredits = 100000
	G.fnOnBuy = nil       -- function(sId): what the server does with an Adopt (default: adopted in 500 ms)
	G.bShown = true       -- TCM.MarketPeek: the Market shows a page, answered
	G.bPeekBusy = true
	G.sHubType = "online"
	G.bDb = false
	G.nPause = 1.5
	G.sPageId = nil
	G.fnErr = nil
	package.loaded["tcm.engine"] = nil
	package.loaded["BEAST.Log"] = { Append = function() end }
	package.loaded["tcm.marketpeek"] = { Shown = function() return G.bShown end, Busy = function() return G.bPeekBusy end }
	TCMState = nil
end

local function call(s)
	G.tCalls[#G.tCalls + 1] = s
	G.tCallAt[#G.tCalls] = G.nMs
end

local function path(...)
	return table.concat({ ... }, "/")
end

api = {
	time = {
		GetPerformanceTimer = function() return G.nMs end,
		PerformanceTimeToMilliseconds = function(n) return n end,
	},
	ui2 = {
		GetNoCreateDataStoreContext = function(...)
			local p = path(...)
			return G.DS[p] ~= nil and p or nil
		end,
		GetDataStoreElement = function(c, sField)
			return G.DS[c] and G.DS[c][sField]
		end,
		GetDataStoreContextAsTable = function() return nil end,
	},
	planetHub = {
		StorageUISelectItem = function() call("storage select") end,
		StorageUIClearSelectedItems = function() call("storage clear") end,
		StorageUIStartAnimalAuction = function() call("storage list") end,
		MarketUISelectItem = function(sId)
			call("select " .. tostring(sId))
			G.tActions = {}
			for k, t in pairs(G.DS) do
				local sKey = string.match(k, "^" .. LIST .. "([%w_]+)$")
				if sKey and t.id == sId then
					G.sSelected = sKey
				end
			end
			if G.nAnswerMs then
				G.tLater[#G.tLater + 1] = { at = G.nMs + G.nAnswerMs, fn = function() G.tActions = { adoptAllowed = G.bAdoptAllowed } end }
			end
		end,
		MarketUIBuyAnimal = function(sId)
			call("buy " .. tostring(sId))
			if G.fnOnBuy then
				G.fnOnBuy(sId)
			else
				G.tLater[#G.tLater + 1] = { at = G.nMs + 500, fn = function() G.DS[LIST .. sId].isAdopted = true end }
			end
		end,
	},
}

local FRANCHISE = {
	PlanetHubType_FranchiseOnline = "online",
	GetPlanetHubType = function() return G.sHubType end,
	IsDatabaseOperationInProgress = function() return G.bDb end,
	RequestsInProgress = function() return 0 end,
}
local oMode = { tWorldAPIs = { franchise = FRANCHISE } }

-- a listing on the Market page shown, at its row key; its id is its place on the page (plan deviation 25)
local function listing(sKey, tOver)
	local t = { id = string.match(sKey, "%d+"), species = "GreyWolf", name = "[STRING_LITERAL:Value=|Ash|]", gender = 0, maturity = 2,
		ratings = "gold", colormorphLabel = "", auctionPrice = 1200, auctionTimerSeconds = 20000, auctionIsConservationCredits = true,
		isAdopted = false, isResearched = true, accreditationRankRequired = 0 }
	for k, v in pairs(tOver or {}) do
		t[k] = v
	end
	G.DS[LIST .. sKey] = t
	for i, g in ipairs(GENES) do
		G.DS[LIST .. sKey .. "/genetics/" .. g] = { value = 0.1 * (i + 4) }
	end
	return t
end

-- the print the page sends for a market row (engine.js marketPrint)
local function print_(sKey)
	local t = G.DS[LIST .. sKey]
	local tParts = { t.species, t.name, tostring(t.gender), tostring(t.maturity), t.ratings, t.colormorphLabel }
	for _, g in ipairs(GENES) do
		tParts[#tParts + 1] = string.format("%d", math.floor(G.DS[LIST .. sKey .. "/genetics/" .. g].value * 10000 + 0.5))
	end
	return table.concat(tParts, "\31")
end

local function enc(s)
	return (string.gsub(s, "[^%w%-_%.~]", function(c) return string.format("%%%02X", string.byte(c)) end))
end

-- the report the page would send now on a market row (engine.js marketReportText)
local function report(sKey)
	local t = G.DS[LIST .. sKey] or {}
	local function f(v) return v == true and "1" or v == false and "0" or "-" end
	local function n(v) return v == nil and "-" or tostring(v) end
	local nPrice = t.auctionPrice or 0
	local bAfford = t.auctionIsConservationCredits and G.nCredits >= nPrice
	return table.concat({ "tcm1m", sKey, enc(G.sSelected or ""), f(G.tActions.adoptAllowed), f(t.isResearched), f(t.isAdopted),
		n(t.auctionTimerSeconds), n(t.auctionPrice), f(t.auctionIsConservationCredits), f(bAfford), n(t.accreditationRankRequired),
		"0,0", G.sPageId or "abcde" }, "|")
end

local oView = {
	tListeners = {},
	AddEventListener = function(self, sName, nArgs, fn, arg)
		self.tListeners[sName] = function(...) fn(arg, ...) end
	end,
	TriggerEventAtNextAdvance = function(self, sName, a, b)
		G.tSent[#G.tSent + 1] = { sName, a, b }
	end,
}

local function lastSent(sName)
	for i = #G.tSent, 1, -1 do
		if G.tSent[i][1] == sName then
			return G.tSent[i]
		end
	end
	return nil
end

local Engine
local function boot()
	reset()
	oView.tListeners = {}
	assert(loadfile("pack/TradeCenterMaster/Main/tcm.engine.lua"))("TCM.Engine")
	Engine = package.loaded["tcm.engine"]
	Engine.Setup({
		beastSettings = { Get = function(k) return k == "actionPause" and G.nPause or nil end },
		AddServerErrorListener = function(self, fn) G.fnErr = fn; return function() end end,
	})
	Engine.Attach(oView)
	Engine.OnStorageIn(oMode)
end

-- frames: the game's later work, the engine's tick, then the page's report on the watched market row
local function run(nSeconds, nStepMs)
	nStepMs = nStepMs or 50
	for _ = 1, math.floor(nSeconds * 1000 / nStepMs) do
		G.nMs = G.nMs + nStepMs
		for i = #G.tLater, 1, -1 do
			if G.tLater[i].at <= G.nMs then
				table.remove(G.tLater, i).fn()
			end
		end
		Engine.Tick(oMode)
		local w = lastSent("TCM_EngineWatch")
		local sKey = w and string.match(w[3] or "", "^market:([%w_]+)$")
		if sKey then
			oView.tListeners.TCM_EngineSeen(w[2], report(sKey))
		end
	end
end

local function state()
	local s = lastSent("TCM_EngineState")
	return s and s[2] or ""
end

local function has(s, sPlain)
	return string.find(s, sPlain, 1, true) ~= nil
end

local function count(sPrefix)
	local n = 0
	for _, s in ipairs(G.tCalls) do
		if string.sub(s, 1, #sPrefix) == sPrefix then
			n = n + 1
		end
	end
	return n
end

local function buyJob(sKey, nPrice)
	return "tcm1 buy\n" .. sKey .. " " .. enc(print_(sKey)) .. " " .. tostring(nPrice or G.DS[LIST .. sKey].auctionPrice) .. " max"
end

local function start(sJob, sReq)
	oView.tListeners.TCM_EngineStart(sReq or "Rabcde_1", sJob)
end

local function running()
	return has(state(), '"phase":"running"')
end

-----------------------------------------------------------------------
-- 1. A buy, end to end
-----------------------------------------------------------------------
boot()
listing("animal_3")
start(buyJob("animal_3"))
check(running() and has(state(), '"mode":"buy"'), "the buy starts")
run(5)
check(G.tCalls[1] == "select 3", "it selects the row by its id, as the game's list item sends it")
check(count("buy ") == 1 and G.tCalls[2] == "buy animal_3", "then adopts the game's selected id, as the game's Adopt sends it")
check(G.tCallAt[2] - G.tCallAt[1] >= 300 + 600, "the Adopt only after the game's actions filled, and 0.6 s more")
check(has(state(), '"status":"bought"') and has(state(), '"phase":"done"'), "bought once the row shows adopted; the run is done")
check(has(state(), '"price":1200'), "the result carries the live price")
check(count("storage ") == 0, "no storage call")
check(lastSent("TCM_EngineWatch")[2] == "", "the watch stops at the end")
local tCaps
oView.tListeners.TCM_EngineHello("L1")
tCaps = lastSent("TCM_EngineCaps")
check(tCaps and has(tCaps[3], '"buy":true'), "the hello says the game can buy")

-----------------------------------------------------------------------
-- 2. The game's gates: skipped with the game's reason, nothing sent
-----------------------------------------------------------------------
local function gate(fnSet, sKind, sDetail, sWhat)
	boot()
	listing("animal_5")
	fnSet()
	start(buyJob("animal_5"))
	run(5)
	check(count("buy ") == 0 and has(state(), '"status":"skipped"') and has(state(), '"kind":"' .. sKind .. '"')
		and (sDetail == nil or has(state(), sDetail)), sWhat)
end
gate(function() G.DS[LIST .. "animal_5"].isAdopted = true end, "adopted", nil, "adopted already: not selected, nothing sent")
check(count("select ") == 0, "an adopted listing isn't even selected")
gate(function() G.DS[LIST .. "animal_5"].isResearched = false; G.DS[LIST .. "animal_5"].accreditationRankRequired = 4 end,
	"unresearched", "Research_RequiresAccreditation:Rank={4}", "not researched: the game's reason with its rank")
gate(function() G.DS[LIST .. "animal_5"].auctionTimerSeconds = 0 end, "expired", "AnimalExchange_ExpiredListing", "no time left: expired")
gate(function() G.bAdoptAllowed = false end, "notallowed", nil, "adoptAllowed false: not allowed")
gate(function() G.nCredits = 1199 end, "cannotafford", "AnimalExchange_CannotAfford", "one CC short of the live price: can't afford")
boot()
listing("animal_5", { auctionTimerSeconds = false })
G.DS[LIST .. "animal_5"].auctionTimerSeconds = nil
start(buyJob("animal_5"))
run(5)
check(count("buy ") == 1, "no time told: the game's button doesn't call it expired, nor does the gate")

boot()
listing("animal_5")
G.tLater[1] = { at = 400, fn = function() G.DS[LIST .. "animal_5"].isAdopted = true end }
start(buyJob("animal_5"))
run(5)
check(count("select ") == 1 and count("buy ") == 0 and has(state(), '"kind":"adopted"'), "adopted by another just after the select: nothing sent")
boot()
listing("animal_5")
listing("animal_6")
local fnSelect = api.planetHub.MarketUISelectItem
api.planetHub.MarketUISelectItem = function(sId)
	fnSelect(sId)
	G.sSelected = "animal_6"
end
start(buyJob("animal_5"))
run(12)
check(count("buy ") == 0 and has(state(), '"kind":"noanswer"'), "the game shows another row selected: never taken, nothing sent")
api.planetHub.MarketUISelectItem = fnSelect
boot()
listing("animal_5")
G.tLater[1] = { at = 800, fn = function() G.bDb = true end }
G.tLater[2] = { at = 1100, fn = function() G.tActions = { adoptAllowed = false } end }
G.tLater[3] = { at = 1400, fn = function() G.bDb = false end }
start(buyJob("animal_5"))
run(5)
check(count("buy ") == 0 and has(state(), '"kind":"notallowed"'), "the game's answer moves while the Adopt waits for the server: through the gate again")

-----------------------------------------------------------------------
-- 3. The 10 s wait for the game's answer
-----------------------------------------------------------------------
boot()
listing("animal_2")
G.nAnswerMs = nil
start(buyJob("animal_2"))
run(9.5)
check(running() and count("buy ") == 0, "no answer for 9.5 s: still waiting, nothing sent")
run(1.5)
check(not running() and has(state(), '"kind":"noanswer"') and count("buy ") == 0, "no answer in 10 s: noanswer, nothing sent")
boot()
listing("animal_2")
G.nAnswerMs = 6000
start(buyJob("animal_2"))
run(10)
check(count("buy ") == 1 and has(state(), '"status":"bought"'), "an answer after 6 s is taken")
boot()
listing("animal_2")
G.sPageId = "other"
start(buyJob("animal_2"))
run(11)
check(count("buy ") == 0 and has(state(), '"kind":"noanswer"'), "reports from another page never count")

-----------------------------------------------------------------------
-- 4. No second buy
-----------------------------------------------------------------------
boot()
listing("animal_1")
listing("animal_4")
start(buyJob("animal_1"))
run(0.2)
start(buyJob("animal_4"), "Rabcde_2")
check(has(state(), '"refused":true') and has(state(), "a run is going"), "a second Start during a buy is refused")
run(5)
check(count("buy ") == 1 and count("select ") == 1, "only the first listing is selected and bought")
boot()
listing("animal_1")
listing("animal_4")
start("tcm1 buy\n" .. "animal_1 " .. enc(print_("animal_1")) .. " 1200 max\nanimal_4 " .. enc(print_("animal_4")) .. " 1200 max")
check(has(state(), '"refused":true') and has(state(), "one listing"), "a job with two listings is refused")
start("tcm1 buy\n" .. "animal_1 " .. enc(print_("animal_1")) .. " - max")
check(has(state(), '"refused":true') and has(state(), "one listing and its price"), "a job without a price is refused")
run(2)
check(#G.tCalls == 0, "nothing selected or sent")
boot()
listing("animal_1")
G.fnOnBuy = function() end
start(buyJob("animal_1"))
run(29)
check(running() and count("buy ") == 1, "no answer to the Adopt: still waiting, sent once")
run(4)
check(not running() and has(state(), '"status":"timeout"') and count("buy ") == 1, "30 s: timeout, and never sent again")
boot()
listing("animal_1")
G.fnOnBuy = function() end
start(buyJob("animal_1"))
run(2)
oView.tListeners.TCM_EngineStop()
check(has(state(), '"status":"unconfirmed"') and has(state(), "check the trade centre"), "a Stop after the Adopt: unconfirmed")
run(5)
check(count("buy ") == 1, "and nothing more sent")

-----------------------------------------------------------------------
-- 5. The rules: the Market shown, online, the listing the page found
-----------------------------------------------------------------------
boot()
listing("animal_1")
G.bShown = false
start(buyJob("animal_1"))
check(has(state(), '"refused":true') and has(state(), "the Market isn't shown"), "the Market not shown: refused")
boot()
listing("animal_1")
G.bPeekBusy = true
start(buyJob("animal_1"))
check(running(), "a refresh holding a page shown doesn't refuse a buy")
boot()
listing("animal_1")
G.sHubType = "offline"
start(buyJob("animal_1"))
check(has(state(), '"refused":true') and has(state(), "not in an online Franchise"), "offline: refused")
boot()
listing("animal_1")
start(buyJob("animal_1", 1100))
run(3)
check(count("select ") == 0 and has(state(), '"kind":"changed"'), "the row's asking price isn't the listing's: changed, not selected")
boot()
listing("animal_1")
local sJob = buyJob("animal_1")
G.DS[LIST .. "animal_1"].name = "[STRING_LITERAL:Value=|Bo|]"
start(sJob)
run(3)
check(count("select ") == 0 and has(state(), '"kind":"changed"'), "another animal at the row: changed, not selected")
boot()
listing("animal_1")
start((buyJob("animal_1"):gsub("\nanimal_1 ", "\nanimal_9 ")))
run(3)
check(count("select ") == 0 and has(state(), '"kind":"gone"'), "no row at the key: gone")
boot()
listing("animal_1")
G.tLater[1] = { at = 700, fn = function() G.DS[LIST .. "animal_1"].auctionPrice = 1300 end }
start(buyJob("animal_1"))
run(4)
check(count("select ") == 1 and count("buy ") == 0 and has(state(), '"kind":"changed"'), "the row changes after the select: nothing sent")

-----------------------------------------------------------------------
-- 6. The server's answer
-----------------------------------------------------------------------
boot()
listing("animal_1")
G.fnOnBuy = function() G.tLater[#G.tLater + 1] = { at = G.nMs + 200, fn = function() G.fnErr(14, "Insufficient", 99) end } end
start(buyJob("animal_1"))
run(5)
check(running(), "an error: 5 s more for the row")
run(2)
check(has(state(), '"status":"refused"') and has(state(), "Insufficient"), "then refused, with the server's name")
boot()
listing("animal_1")
G.fnOnBuy = function(sId)
	G.tLater[#G.tLater + 1] = { at = G.nMs + 200, fn = function() G.fnErr(3, nil, 99) end }
	G.tLater[#G.tLater + 1] = { at = G.nMs + 2000, fn = function() G.DS[LIST .. sId].isAdopted = true end }
end
start(buyJob("animal_1"))
run(5)
check(has(state(), '"status":"bought"'), "an error, then the row adopted within 5 s: bought")
boot()
listing("animal_1")
G.fnOnBuy = function(sId)
	G.fnErr(0, "Ok", 99)
	G.tLater[#G.tLater + 1] = { at = G.nMs + 9000, fn = function() G.DS[LIST .. sId].isAdopted = true end }
end
start(buyJob("animal_1"))
run(12)
check(has(state(), '"status":"bought"'), "an Ok isn't an error")

-----------------------------------------------------------------------
-- 7. BEAST's action pause before a buy
-----------------------------------------------------------------------
boot()
listing("animal_1")
listing("animal_2")
start(buyJob("animal_1"))
run(3)
local nDone = G.nMs
start(buyJob("animal_2"), "Rabcde_2")
run(3)
local nSelect
for i, s in ipairs(G.tCalls) do
	if s == "select 2" then
		nSelect = G.tCallAt[i]
	end
end
check(nSelect ~= nil and nSelect - G.tCallAt[2] >= 1500, "the next buy waits BEAST's pause after the last Adopt")
check(nSelect ~= nil and nSelect > nDone, "and is selected after it")

print(nFailed == 0 and ("all passed (" .. nPassed .. ")") or (nFailed .. " failed, " .. nPassed .. " passed"))
os.exit(nFailed == 0 and 0 or 1)
