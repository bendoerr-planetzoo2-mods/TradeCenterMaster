-----------------------------------------------------------------------
--  Refresh prices, Lua's side (release 1 plan T6; spec 6.8) on a fake
--  game: the Market's calls and their order; ready once nothing is
--  pending for 10 frames (3 s when the game can't say); the request's
--  20 s; paging, 1 to 9, only when ready; the Market put back (page 0,
--  the settings, display None) at the end, at 8 s without the page, on
--  a failure and when Animal Storage closes; 3 s between refreshes; one
--  server request at a time with the engine, both ways; the replies'
--  request ids; listeners once per view.
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_marketpeek.lua
--  Grade: offline. The game facts are PZ2QoL's market peek
--  (d9e56bf) and the game's own Market mode (build 27123509).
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
local function call(s)
	G.tCalls[#G.tCalls + 1] = s
end

api = {
	time = {
		GetPerformanceTimer = function() return G.nMs end,
		PerformanceTimeToMilliseconds = function(n) return n end,
	},
	planetHub = {},
}

local function reset()
	G.nMs = 0
	G.tCalls = {}
	G.tSent = {}
	G.bPending = false
	G.bCanSay = true
	G.tSaved = { sort = "price" }
	G.bEngineRun = false
	local h = {
		AnimalMarketDisplay_Market = 1, AnimalMarketDisplay_None = 0, MarketFilterType_Currency = 7,
		MarketFilterType_FertilityMin = 11, MarketFilterType_FertilityMax = 12,
		MarketUIGetSortFilterSettings = function() call("get settings"); return G.tSaved end,
		MarketUISetSortFilterSettings = function(t) call("set settings " .. tostring(t and t.sort)) end,
		MarketUISetDisplayType = function(n) call("display " .. n) end,
		MarketUIResetFiltersToDefault = function() call("reset filters") end,
		MarketUIClearFilterText = function() call("clear text") end,
		MarketUIClearSourceFilter = function() call("clear source") end,
		MarketUISetSpeciesFilter = function(t) call("species " .. tostring(t[1])) end,
		MarketUISetFilterValue = function(n, v) call("filter " .. n .. "=" .. v) end,
		MarketUIApplyFilters = function() call("apply") end,
		MarketUIRequestData = function() call("request"); G.bPending = true end,
		MarketUISetPage = function(n) call("page " .. n); G.bPending = true end,
		MarketUISetSortCategory = function(s, b) call("sort " .. tostring(s) .. " " .. tostring(b)) end,
	}
	h.MarketUIHasPendingDataRequests = function() return G.bPending end
	api.planetHub = h
	package.loaded["BEAST.Log"] = { Append = function() end }
	package.loaded["tcm.engine"] = { State = function() return { tRun = G.bEngineRun and {} or nil } end }
	package.loaded["tcm.marketpeek"] = nil
	TCMState = nil
end

local oView = {
	tListeners = {},
	tArgs = {},
	AddEventListener = function(self, sName, nArgs, fn, arg)
		self.tArgs[sName] = nArgs
		self.tListeners[sName] = function(...) fn(arg, ...) end
	end,
	TriggerEventAtNextAdvance = function(self, sName, a, b, c)
		G.tSent[#G.tSent + 1] = { sName, a, b, c }
	end,
}

local Peek
local function boot()
	reset()
	oView.tListeners = {}
	assert(loadfile("pack/TradeCenterMaster/Main/tcm.marketpeek.lua"))("TCM.MarketPeek")
	Peek = package.loaded["tcm.marketpeek"]
	Peek.Attach(oView)
	Peek.OnStorageIn({})
end

local function run(nSeconds, nStepMs)
	nStepMs = nStepMs or 20
	for _ = 1, math.floor(nSeconds * 1000 / nStepMs) do
		G.nMs = G.nMs + nStepMs
		Peek.Tick()
	end
end

-- the last state sent: req, state, detail
local function last()
	local t = G.tSent[#G.tSent]
	return t and t[2], t and t[3], t and t[4]
end

local function has(sCall)
	for _, s in ipairs(G.tCalls) do
		if s == sCall then
			return true
		end
	end
	return false
end

local function lastCalls(n)
	local t = {}
	for i = math.max(1, #G.tCalls - n + 1), #G.tCalls do
		t[#t + 1] = G.tCalls[i]
	end
	return table.concat(t, "; ")
end

-----------------------------------------------------------------------
-- 1. A refresh: the Market tab's own calls, in its order
-----------------------------------------------------------------------
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
check(table.concat(G.tCalls, "; ") == "get settings; display 1; reset filters; clear text; clear source; species 77; filter 7=0; apply; request",
	"Start: the settings kept, the Market shown, filtered to the species and CC (currency 0), the data asked for")
local sReq, sState = last()
check(sReq == "P1" and sState == "loading", "the page told loading, with its request id")
run(0.5)
check(select(2, last()) == "loading", "nothing ready while the request is pending")
G.bPending = false
run(0.18)
check(select(2, last()) == "loading", "not ready before 10 quiet frames")
run(0.04)
sReq, sState = last()
check(sReq == "P1" and sState == "ready", "ready after 10 frames with nothing pending")

-- 1b. The sort (Time Remaining, most left first: the order a fresh visit shows): the column the page names, set after the filters and
-- before the request with two calls of `not isUp`, as the game's header passes it: on a column newly sorted the
-- game ignores the direction and sorts lowest first, the second call sets it (S26c). The player's sort back at
-- the end the same way; none before: nothing to put back
boot()
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID")
check(table.concat(G.tCalls, "; ") == "get settings; display 1; reset filters; clear text; clear source; species 77; filter 7=0; sort TimeSortID false; sort TimeSortID false; apply; request",
	"Start with a column: sorted by it with two calls, highest first, before the filters are applied and the data asked for")
check(Peek.SORT_IS_UP == true, "highest first is isUp true, as measured in game (S26c)")
check(select(2, last()) == "loading" and select(3, last()) == "sorted", "loading says the sort was made (Old Man on #16)")
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
check(lastCalls(2) == "set settings price; display 0", "the end, no sort before: the settings back, no sort call")
for _, t in ipairs({ { true, "false" }, { false, "true" } }) do
	boot()
	oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "PriceSortID", t[1])
	G.bPending = false
	run(0.3)
	oView.tListeners.TCM_PeekRelease("P1")
	check(lastCalls(4) == "set settings price; sort PriceSortID " .. t[2] .. "; sort PriceSortID " .. t[2] .. "; display 0",
		"the end: the player's sort back (price, isUp " .. tostring(t[1]) .. "), two calls before the display None")
end
boot()
oView.tListeners.TCM_PeekStart("P1", 77, "", "PriceSortID", true)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
check(not string.find(table.concat(G.tCalls, ";"), "sort ", 1, true), "no sort set: the player's left alone, nothing put back")
boot()
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "x y", true)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
check(lastCalls(2) == "set settings price; display 0", "a previous column id that isn't one: nothing put back")
for _, v in ipairs({ "a b", "x;y", "", 5 }) do
	boot()
	oView.tListeners.TCM_PeekStart("P1", 77, v)
	check(not string.find(table.concat(G.tCalls, ";"), "sort ", 1, true) and select(2, last()) == "loading" and select(3, last()) == "0",
		"a column id that isn't one (" .. tostring(v) .. "): no sort set, the refresh goes on")
end
boot()
api.planetHub.MarketUISetSortCategory = nil
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID")
check(not string.find(table.concat(G.tCalls, ";"), "sort ", 1, true) and select(2, last()) == "loading" and select(3, last()) == "0",
	"a game without the sort call: the Market's sort as it is, the refresh goes on")
-- back to section 1's state for section 2: P1 ready
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
G.bPending = false
run(0.3)
check(select(2, last()) == "ready", "(a refresh ready again, for section 2)")

-- 2. Paging: only when ready, 1 to 9
oView.tListeners.TCM_PeekPage("P1", 0)
check(select(2, last()) == "failed" and Peek.Busy(), "page 0 isn't one to ask for (the refresh goes on)")
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
oView.tListeners.TCM_PeekPage("P1", 1)
check(select(2, last()) == "busy" and not has("page 1"), "a page asked for before ready: busy, not turned")
G.bPending = false
run(0.3)
for _, v in ipairs({ 10, 20, 1.5, "x", -1 }) do
	oView.tListeners.TCM_PeekPage("P1", v)
	check(select(2, last()) == "failed" and not has("page " .. tostring(v)), "no such page: " .. tostring(v))
end
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekPage("P1", 9)
check(has("page 9") and select(2, last()) == "loading", "page 9, the last of the Market's 10: turned")
G.bPending = false
run(0.3)
check(select(2, last()) == "ready", "and ready once it has loaded")
oView.tListeners.TCM_PeekPage("P9", 3)
check(select(2, last()) == "failed" and not has("page 3"), "another refresh's request id: ignored")
oView.tListeners.TCM_PeekRelease("P9")
check(Peek.Busy() and not has("display 0"), "a Release with another refresh's id: this one goes on")

-- 3. The end: page 0 again; once its request is answered, the settings back, display None (S26a 4.4:
-- the display None with page 0's request pending left Animal Storage's list "Loading…")
oView.tListeners.TCM_PeekRelease("P1")
check(lastCalls(1) == "page 0" and Peek.Busy() and select(2, last()) ~= "done", "Release after paging: page 0 asked for, the run not over yet")
local nSentBefore = #G.tSent
oView.tListeners.TCM_PeekRelease("P1")
oView.tListeners.TCM_PeekStart("P2", 77)
check(lastCalls(1) == "page 0" and select(1, last()) == "P2" and select(2, last()) == "busy" and Peek.Busy(),
	"while page 0 loads: a second Release changes nothing, a new refresh is busy")
check(#G.tSent == nSentBefore + 1, "nothing told to P1 meanwhile")
run(1)
check(not has("display 0") and Peek.Busy(), "page 0's request pending: no display None")
G.bPending = false
run(0.3)
sReq, sState = last()
check(sReq == "P1" and sState == "done" and lastCalls(3) == "page 0; set settings price; display 0" and not Peek.Busy(),
	"page 0 answered: the settings back, the display None; done")

-- page 0 never answered: the end after 5 s all the same, said
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekPage("P1", 1)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
run(4.9)
check(Peek.Busy() and not has("display 0"), "page 0 pending for 4.9 s: still waiting")
run(0.2)
local sDetail
sReq, sState, sDetail = last()
check(sState == "done" and sDetail == "page 0 didn't load in 5 s" and has("display 0") and not Peek.Busy(),
	"page 0 pending for 5 s: done, said, the Market put back")

-- Animal Storage closing while page 0 loads: the end at once
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekPage("P1", 1)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
Peek.OnStorageOut()
check(select(2, last()) == "done" and select(3, last()) == "Animal Storage closed before page 0 loaded"
	and lastCalls(2) == "set settings price; display 0" and not Peek.Busy(),
	"Animal Storage closing while page 0 loads: the end at once, said (Kitten on #15)")

-- Animal Storage closing after paging: no page 0 (its Advance stops), as the game's own Market tab leaves
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekPage("P1", 1)
G.bPending = false
run(0.3)
Peek.OnStorageOut()
check(select(2, last()) == "failed" and not has("page 0") and lastCalls(2) == "set settings price; display 0" and not Peek.Busy(),
	"Animal Storage closing after paging: failed, no page 0, the Market put back")

-- a refresh that stayed on page 0: no page 0 asked for, the end at once
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
check(select(2, last()) == "done" and not has("page 0") and lastCalls(2) == "set settings price; display 0" and not Peek.Busy(),
	"one page: the end at once, no page 0")

-- 4. The waits
-- answered at once (nothing ever pending): still 3 frames, then 10 quiet ones, before ready
boot()
api.planetHub.MarketUIRequestData = function() call("request") end
oView.tListeners.TCM_PeekStart("P1", 77)
run(0.22)
check(select(2, last()) == "loading", "answered at once: not ready in 11 frames")
run(0.02)
check(select(2, last()) == "ready", "ready at the 12th")

boot()
G.bCanSay = false
api.planetHub.MarketUIHasPendingDataRequests = nil
oView.tListeners.TCM_PeekStart("P1", 77)
run(2.9)
check(select(2, last()) == "loading", "when the game can't say: not ready before 3 s")
run(0.4)
check(select(2, last()) == "ready", "ready after 3 s")
run(7.6)
check(Peek.Busy(), "ready: waits for the page")
run(0.6)
check(select(2, last()) == "done" and not Peek.Busy() and has("display 0"), "8 s without a word from the page: done, the Market put back")

boot()
oView.tListeners.TCM_PeekStart("P1", 77)
run(19.9)
check(select(2, last()) == "loading", "a request unanswered for 19.9 s: still waiting")
run(0.2)
check(select(2, last()) == "failed" and has("display 0") and has("set settings price"), "20 s: failed, the Market put back")

-- 5. One at a time, 3 s apart
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
oView.tListeners.TCM_PeekStart("P2", 77)
check(select(1, last()) == "P2" and select(2, last()) == "busy", "a second refresh while one goes: busy")
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
run(2)
oView.tListeners.TCM_PeekStart("P3", 77)
check(select(2, last()) == "busy" and select(3, last()) == "too soon after the last refresh", "under 3 s after the last: busy")
run(1.1)
oView.tListeners.TCM_PeekStart("P4", 77)
check(select(2, last()) == "loading", "3 s after: on")

-- 6. One server request at a time, with the engine
boot()
G.bEngineRun = true
oView.tListeners.TCM_PeekStart("P1", 77)
check(select(2, last()) == "busy" and #G.tCalls == 0, "an engine run going: busy, nothing asked")

-- 7. Animal Storage
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
Peek.OnStorageOut()
check(select(2, last()) == "failed" and has("display 0") and not Peek.Busy(), "Animal Storage closing: failed, the Market put back first")
oView.tListeners.TCM_PeekStart("P2", 77)
check(select(2, last()) == "failed" and select(3, last()) == "Animal Storage isn't open", "Animal Storage closed: no refresh")

-- the settings can't be put back: the filters reset, so the Market never opens on one species (Old Man on #14)
boot()
oView.tListeners.TCM_PeekStart("P1", 77)
api.planetHub.MarketUISetSortFilterSettings = function() call("set settings fails"); error("no") end
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
check(lastCalls(3) == "set settings fails; reset filters; display 0", "the settings refused at the end: the filters reset, then the display None")

-- 8. The game's calls
boot()
api.planetHub.MarketUISetPage = nil
oView.tListeners.TCM_PeekStart("P1", 77)
check(select(2, last()) == "failed" and string.find(select(3, last()), "MarketUISetPage", 1, true) and #G.tCalls == 0, "a call the game lacks: failed, naming it, nothing asked")
boot()
api.planetHub.MarketUIRequestData = function() error("refused") end
oView.tListeners.TCM_PeekStart("P1", 77)
check(select(2, last()) == "failed" and has("display 0") and not Peek.Busy(), "the game refusing the request: failed, the Market put back")
boot()
oView.tListeners.TCM_PeekStart("P1", nil)
check(select(2, last()) == "failed" and #G.tCalls == 0, "no species id: failed, nothing asked")

-- 9. Listeners once per view
boot()
local n = 0
for _ in pairs(oView.tListeners) do
	n = n + 1
end
Peek.Attach(oView)
local n2 = 0
for _ in pairs(oView.tListeners) do
	n2 = n2 + 1
end
check(n == 4 and n2 == 4, "four listeners (Range added for Deep Market Refresh), attached once per view")

-----------------------------------------------------------------------
-- 10. The engine waits while a refresh goes (one server request at a time)
-----------------------------------------------------------------------
boot()
package.loaded["tcm.engine"] = nil
local tSelects = 0
api.ui2 = {
	GetNoCreateDataStoreContext = function(...) return table.concat({ ... }, "/") end,
	GetDataStoreElement = function(c, f)
		if f == "species" then return "S" elseif f == "name" then return "N" elseif f == "id" then return "id1" end
		if string.find(c, "genetics") and f == "value" then return 0.5 end
		return nil
	end,
}
api.planetHub.StorageUISelectItem = function() tSelects = tSelects + 1 end
api.planetHub.StorageUIClearSelectedItems = function() end
api.planetHub.StorageUIStartAnimalAuction = function() end
assert(loadfile("pack/TradeCenterMaster/Main/tcm.engine.lua"))("TCM.Engine")
local Engine = package.loaded["tcm.engine"]
local oMode = { tWorldAPIs = { franchise = { PlanetHubType_FranchiseOnline = 1, GetPlanetHubType = function() return 1 end,
	IsDatabaseOperationInProgress = function() return false end, RequestsInProgress = function() return 0 end } } }
Engine.Attach(oView)
Engine.OnStorageIn(oMode)
oView.tListeners.TCM_PeekStart("P1", 77)
oView.tListeners.TCM_EngineStart("R1", "tcm1 check\nanimal_1 S%1FN%1F%1F%1F%1F%1F5000%1F5000%1F5000%1F5000 - max")
for _ = 1, 100 do
	G.nMs = G.nMs + 50
	Engine.Tick(oMode)
	Peek.Tick()
end
local sRefusal = ""
for _, t in ipairs(G.tSent) do
	if t[1] == "TCM_EngineState" then
		sRefusal = t[2]
	end
end
check(tSelects == 0 and Peek.Busy() and string.find(sRefusal, '"refused":true', 1, true) ~= nil and string.find(sRefusal, "Refresh prices is going", 1, true) ~= nil,
	"a refresh going: the engine's Start refused, nothing selected")
oView.tListeners.TCM_PeekRelease("P1")
oView.tListeners.TCM_EngineStart("R2", "tcm1 check\nanimal_1 S%1FN%1F%1F%1F%1F%1F5000%1F5000%1F5000%1F5000 - max")
for _ = 1, 40 do
	G.nMs = G.nMs + 50
	Engine.Tick(oMode)
end
check(tSelects > 0, "the refresh done: a run starts and goes on")

-----------------------------------------------------------------------
-- 11. Buy (T12; spec 6.5): the engine's buy runs on a page shown; while it runs the page waits
-----------------------------------------------------------------------
boot()
check(Peek.Shown() == false, "no refresh: the Market isn't shown")
oView.tListeners.TCM_PeekStart("P1", 77)
check(Peek.Shown() == false, "the request pending: not shown")
G.bPending = false
run(0.5)
check(select(2, last()) == "ready" and Peek.Shown() == true, "ready: shown")
G.bEngineRun = true
oView.tListeners.TCM_PeekPage("P1", 1)
local _, sPageState, sPageWhy = last()
check(sPageState == "busy" and sPageWhy == "a run is going" and not has("page 1"), "a buy going: no other page")
run(20)
check(select(2, last()) == "busy" and Peek.Shown() == true and not has("display 0"), "a buy going: the page stays shown past the 8 s")
G.bEngineRun = false
run(7.5)
check(Peek.Shown() == true, "the 8 s count from the buy's end")
run(1)
check(select(2, last()) == "done" and has("display 0"), "then the end, as before")
G.nMs = G.nMs + 3000
oView.tListeners.TCM_PeekStart("P3", 77)
G.bPending = false
run(0.5)
G.bEngineRun = true
oView.tListeners.TCM_PeekRelease("P3")
run(1)
check(Peek.Shown() == true and select(2, last()) == "ready", "a Release while the buy runs: the page stays (Old Man on #29)")
G.bEngineRun = false
run(0.1)
check(select(2, last()) == "done" and not Peek.Shown(), "the Release takes effect once the buy has ended")
G.nMs = G.nMs + 3000
oView.tListeners.TCM_PeekStart("P2", 77)
G.bPending = false
run(0.5)
oView.tListeners.TCM_PeekPage("P2", 1)
check(Peek.Shown() == false and has("page 1"), "paging: not shown until the page is answered")

-----------------------------------------------------------------------
-- Deep Market Refresh: a Fertility range, as the game's Fertility slider sends it, named in its own event just
-- before the read's Start (S34: a Start of 7 arguments never reached Lua; the game's own events take at most 5)
-----------------------------------------------------------------------
boot()
for sName, n in pairs(oView.tArgs) do
	check(n <= 5, sName .. " takes " .. tostring(n) .. " arguments: at most 5, as the game's own events")
end
check(oView.tArgs.TCM_PeekRange == 3 and oView.tArgs.TCM_PeekStart == 5, "Range takes 3 (request, min, max); Start keeps its 5")
oView.tListeners.TCM_PeekRange("P1", 56, 75)
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "", false)
check(table.concat(G.tCalls, "; ") == "get settings; display 1; reset filters; clear text; clear source; species 77; filter 7=0; filter 11=56; filter 12=75; sort TimeSortID false; sort TimeSortID false; apply; request",
	"a range named, then Start: the game's Fertility min and max after the currency, before the sort and the request")
check(select(3, last()) == "sorted;F56-75", "loading says the sort and the range set")
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
check(lastCalls(4) == "filter 11=0; filter 12=100; set settings price; display 0",
	"the end: the Fertility range cleared before the player's settings come back, so the Market never opens filtered to it")
boot()
oView.tListeners.TCM_PeekRange("P1", 56.0, 75.0)
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "", false)
check(has("filter 11=56") and select(3, last()) == "sorted;F56-75", "a range sent as floats: whole numbers to the game and in the answer")
boot()
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "", false)
check(not has("filter 11=0") and has("filter 7=0") and select(3, last()) == "sorted", "no range named: none set, as before")
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
check(not has("filter 11=0") and not has("filter 12=100"), "no range set: none cleared at the end")
boot()
oView.tListeners.TCM_PeekRange("P0", 0, 55)
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "", false)
check(not has("filter 11=0") and select(3, last()) == "sorted", "a range named for another request: not this one's")
G.nMs = G.nMs + 3000
G.bPending = false
run(0.3)
oView.tListeners.TCM_PeekRelease("P1")
run(0.1)
G.nMs = G.nMs + 3000
oView.tListeners.TCM_PeekStart("P2", 77, "TimeSortID", "", false)
check(select(3, last()) == "sorted", "and a range is used once: the next Start has none")
for _, t in ipairs({ { 80, 20 }, { -1, 50 }, { 0, 101 }, { 1.5, 50 }, { "x", 50 }, { 56, "" } }) do
	boot()
	oView.tListeners.TCM_PeekRange("P1", t[1], t[2])
	oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "", false)
	local _, sSt, sWhy = last()
	check(sSt == "failed" and sWhy == "a Fertility range that isn't 0 to 100" and #G.tCalls == 0,
		"a range " .. tostring(t[1]) .. "-" .. tostring(t[2]) .. ": refused, the Market untouched")
end
boot()
api.planetHub.MarketFilterType_FertilityMax = nil
oView.tListeners.TCM_PeekRange("P1", 0, 55)
oView.tListeners.TCM_PeekStart("P1", 77, "TimeSortID", "", false)
check(select(2, last()) == "failed" and select(3, last()) == "the game lacks the Market's Fertility filter" and #G.tCalls == 0,
	"a game without the Fertility filter: refused, the Market untouched")

print(nFailed == 0 and ("all passed (" .. nPassed .. ")") or (nFailed .. " failed, " .. nPassed .. " passed"))
os.exit(nFailed == 0 and 0 or 1)
