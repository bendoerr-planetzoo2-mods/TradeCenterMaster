-----------------------------------------------------------------------
--  The listing engine's core (release 1 plan T4; spec 7) on a fake game:
--  a list run end to end; prices held to the game's limits and never a
--  price the job didn't give; untradeable, unselectable, the pre-skips,
--  gone and changed rows; refusals by name, unnamed, DidNotGetResponse,
--  another request's error, no answer; check runs (offline too); the
--  rules (one run, Franchise only, storage open, closed by storage,
--  Stop); the guards (busy, requests after 2 s, loading, the game's own
--  quick trade); the pause between animals; the page's events.
--  The reference's guards Lilith probed on #12 are each tested (section
--  10).
--  Run from the repo root with Lua 5.3: lua5.3 tests/lua/test_engine.lua
--  With BEAST set to a BEAST checkout, the registration's needsBEAST is
--  checked by BEAST's own VersionProblem; without it, a counted skip.
--  Grade: offline. The fake game follows the reference's facts
--  (PZ2QoL's lister at d9e56bf); the game itself is S26's.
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

function module(sName)
	local t = package.loaded[sName] or {}
	package.loaded[sName] = t
	return t
end

-----------------------------------------------------------------------
-- The fake game
-----------------------------------------------------------------------
local G = {}

local function reset()
	G.nMs = 0
	G.DS = {}            -- path -> { field = value }
	G.tCalls = {}        -- the storage calls, as text
	G.tSent = {}         -- events to the page: { name, a, b }
	G.tSelected = {}     -- the game's selection (row keys)
	G.tAllowed = {}      -- key -> { trade, why, limits... }
	G.bDb, G.vRequests = false, 0
	G.sHubType = "online"
	G.bLoading = false
	G.tLog = {}
	G.fnErr = nil
	G.nPause = 1.5
	G.bPageAnswers = true
	G.fnOnList = nil     -- what the server does with a listing: function(key, price, hours)
	G.fnRaise = nil      -- function(key): true when the listing call raises (after it went out)
	G.tCallAt = {}       -- the time of each storage call (ms)
	G.tLater = {}        -- { at, fn }: the game doing something later
	G.nLagMs = 0         -- > 0: the game's action data follows a new selection this late, and outlives a clear
	G.tShown = nil       -- the action data the game shows (lag mode)
	G.bRequestsOnSelect = false -- a background poll lights RequestsInProgress at the select
	package.loaded["TCM.Engine"] = nil
	package.loaded["BEAST.Log"] = { Append = function(sLevel, sSource, sText) G.tLog[#G.tLog + 1] = sLevel .. " " .. sText end }
	TCMState = nil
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
	},
	planetHub = {
		StorageUIClearSelectedItems = function()
			G.tCalls[#G.tCalls + 1] = "clear"
			G.tCallAt[#G.tCalls] = G.nMs
			G.tSelected = {}
		end,
		StorageUISelectItem = function(sId)
			G.tCalls[#G.tCalls + 1] = "select " .. tostring(sId)
			G.tCallAt[#G.tCalls] = G.nMs
			for k, t in pairs(G.DS) do
				if t.id == sId and string.find(k, "^hubAnimalsData/animalStorageData/list/[%w_]+$") then
					G.tSelected = { string.match(k, "([%w_]+)$") }
				end
			end
			if G.bRequestsOnSelect then
				G.vRequests = 3
			end
			local sKey = G.tSelected[1]
			if G.nLagMs > 0 then
				G.tLater[#G.tLater + 1] = { at = G.nMs + G.nLagMs, fn = function() G.tShown = G.tAllowed[sKey] end }
			end
		end,
		StorageUIStartAnimalAuction = function(sKey, nPrice, nHours)
			G.tCalls[#G.tCalls + 1] = "list " .. sKey .. " " .. tostring(nPrice) .. " " .. tostring(nHours)
			G.tCallAt[#G.tCalls] = G.nMs
			if G.fnOnList then
				G.fnOnList(sKey, nPrice, nHours)
			end
			if G.fnRaise and G.fnRaise(sKey) then
				error("the native failed")
			end
		end,
	},
}

local FRANCHISE = {
	PlanetHubType_FranchiseOnline = "online",
	GetPlanetHubType = function() return G.sHubType end,
	IsDatabaseOperationInProgress = function() return G.bDb end,
	RequestsInProgress = function() return G.vRequests end,
}
local oMode = { tWorldAPIs = { franchise = FRANCHISE } }

-- an animal in storage: its row, its genes, what the game allows when it's selected
local function animal(sKey, tOver)
	local t = { id = "id_" .. sKey, species = "Warthog_Common", name = "W " .. sKey, gender = 1, maturity = 2, ratings = "silver",
		colormorphLabel = "Normal", auctionTimerSeconds = 0, isMoving = false, isPregnant = false }
	for k, v in pairs(tOver or {}) do
		t[k] = v
	end
	local r = "hubAnimalsData/animalStorageData/list/" .. sKey
	G.DS[r] = t
	for i, g in ipairs({ "size", "longevity", "fertility", "immunity" }) do
		G.DS[r .. "/genetics/" .. g] = { value = 0.1 * (i + 4) }
	end
	G.tAllowed[sKey] = { trade = true, why = "", pmin = 100, pmax = 5000, pdef = 900, hmin = 1, hmax = 12, hdef = 6 }
	return t
end

-- the fingerprint the page sends for a row (engine.js fingerprint)
local function print_(sKey)
	local t = G.DS["hubAnimalsData/animalStorageData/list/" .. sKey]
	local tParts = { t.species, t.name, tostring(t.gender), tostring(t.maturity), t.ratings, t.colormorphLabel }
	for _, g in ipairs({ "size", "longevity", "fertility", "immunity" }) do
		local v = G.DS["hubAnimalsData/animalStorageData/list/" .. sKey .. "/genetics/" .. g].value
		tParts[#tParts + 1] = string.format("%d", math.floor(v * 10000 + 0.5))
	end
	return table.concat(tParts, "|")
end

local function enc(s)
	return (string.gsub(s, "[^%w%-_%.~]", function(c) return string.format("%%%02X", string.byte(c)) end))
end

-- the report the page would send now for key (engine.js reportText)
local function report(sKey)
	local a
	if G.nLagMs > 0 then
		a = G.tShown or {}
	else
		a = #G.tSelected == 1 and G.tAllowed[G.tSelected[1]] or { trade = nil }
	end
	local function f(v) return v == true and "1" or v == false and "0" or "-" end
	local function n(v) return v == nil and "-" or tostring(v) end
	return table.concat({ "tcm1", sKey, table.concat(G.tSelected, ","), f(a.trade),
		table.concat({ n(a.pmin), n(a.pmax), n(a.pdef), n(a.hmin), n(a.hmax), n(a.hdef) }, ","), enc(a.why or ""),
		"0", "", "", "1", "", enc("10 CC"), "0", "250,10", "0," .. (G.bLoading and "1" or "0"), "abcde", "-" }, "|")
end

-- the hub page's view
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
	Engine = package.loaded["TCM.Engine"]
	Engine.Setup({
		beastSettings = { Get = function(k) return k == "actionPause" and G.nPause or nil end },
		AddServerErrorListener = function(self, fn) G.fnErr = fn; return function() end end,
	})
	Engine.Attach(oView)
	Engine.OnStorageIn(oMode)
end

-- frames of nMs each: the engine's tick, then the page's report on the watched row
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
		if G.bPageAnswers and w and w[2] ~= "" then
			oView.tListeners.TCM_EngineSeen(w[2], report(w[3]))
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

local function job(sMode, tLines)
	return "tcm1 " .. sMode .. "\n" .. table.concat(tLines, "\n")
end

local function line(sKey, vPrice, sHours)
	return sKey .. " " .. enc(print_(sKey)) .. " " .. tostring(vPrice or "-") .. " " .. (sHours or "max")
end

-- the time (ms) of the nth storage call starting with sPrefix, or nil
local function callAt(sPrefix, nNth)
	local n = 0
	for i, s in ipairs(G.tCalls) do
		if string.sub(s, 1, #sPrefix) == sPrefix then
			n = n + 1
			if n == (nNth or 1) then
				return G.tCallAt[i]
			end
		end
	end
	return nil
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

-----------------------------------------------------------------------
-- 1. A list run, end to end
-----------------------------------------------------------------------
boot()
animal("animal_1")
G.fnOnList = function(sKey)
	G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 43200
end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 1234, "max") }))
check(has(state(), '"phase":"running"') and has(state(), '"mode":"list"'), "the run starts")
run(5)
check(G.tCalls[1] == "clear" and G.tCalls[2] == "select id_animal_1", "it clears, then selects by the row's id")
check(count("list animal_1 1234 12") == 1, "it lists by the row key, at the job's price, for the longest hours")
check(has(state(), '"status":"listed"') and has(state(), '"phase":"done"'), "listed when the row shows a timer; the run is done")
check(lastSent("TCM_EngineWatch")[2] == "", "the watch stops at the end")

-----------------------------------------------------------------------
-- 2. Prices: held to the limits; never one the job didn't give
-----------------------------------------------------------------------
boot()
animal("animal_1")
animal("animal_2")
animal("animal_3")
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 100 end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 99999), line("animal_2", "-"), line("animal_3", 0, "default") }))
run(15)
check(count("list animal_1 5000 12") == 1 and has(state(), '"capped":"max"'), "a price over the game's max is held to it")
check(count("list animal_2") == 0 and count("list animal_3") == 0, "no price, or 0: nothing listed (no fall-back to the game's default)")
local s = state()
check(select(2, string.gsub(s, '"kind":"noprice"', "")) == 2, "both skipped as noprice")

-----------------------------------------------------------------------
-- 3. Untradeable; unselectable; the pre-skips; gone and changed
-----------------------------------------------------------------------
boot()
animal("animal_1")
G.tAllowed.animal_1 = { trade = false, why = "[AnimalList_Problem_NoBirthZoo]" }
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(5)
check(has(state(), '"kind":"untradeable"') and has(state(), "NoBirthZoo") and count("list") == 0, "not allowed: untradeable, with the game's reason")

boot()
animal("animal_1")
G.bPageAnswers = false
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(8)
check(has(state(), '"kind":"unselectable"'), "no page report of the selection in 5 s: unselectable")

boot()
for i, tOver in ipairs({ { auctionTimerSeconds = 50 }, { isMoving = true }, { isPregnant = true }, { maturity = 6 }, { maturity = 0 } }) do
	animal("animal_" .. i, tOver)
end
animal("animal_6")
animal("animal_7")
local sLine6 = line("animal_6", 500)
local sLine7 = line("animal_7", 500)
G.DS["hubAnimalsData/animalStorageData/list/animal_6"] = nil
G.DS["hubAnimalsData/animalStorageData/list/animal_7"].name = "Someone else"
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500), line("animal_2", 500), line("animal_3", 500),
	line("animal_4", 500), line("animal_5", 500), sLine6, sLine7 }))
run(3)
s = state()
for _, k in ipairs({ "listed", "moving", "pregnant", "elderly", "juvenile", "gone", "changed" }) do
	check(has(s, '"kind":"' .. k .. '"'), "skipped: " .. k)
end
check(count("select") == 0 and count("list") == 0, "none of them selected or listed")

-- a gene one step apart (32-bit floats in Lua, doubles on the page): the same animal; two apart: changed
check(Engine.SamePrint("W|N|1|2|s|Normal|5000|6000|7000|8000", "W|N|1|2|s|Normal|5001|5999|7000|8000"), "genes one step apart: the same animal")
check(not Engine.SamePrint("W|N|1|2|s|Normal|5000|6000|7000|8000", "W|N|1|2|s|Normal|5002|6000|7000|8000"), "a gene two steps apart: changed")
check(not Engine.SamePrint("W|N|1|2|s|Normal|5000|6000|7000|8000", "W|M|1|2|s|Normal|5000|6000|7000|8000"), "another name: changed")
check(Engine.SamePrint("W|N|1|2|s|Normal||6000|7000|8000", "W|N|1|2|s|Normal||6000|7000|8000")
	and not Engine.SamePrint("W|N|1|2|s|Normal||6000|7000|8000", "W|N|1|2|s|Normal|1|6000|7000|8000"), "a missing gene matches only a missing gene")
boot()
animal("animal_1")
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
local sOff = string.gsub(line("animal_1", 500), "%%7C5000%%7C", "%%7C5001%%7C")
oView.tListeners.TCM_EngineStart("R1", job("list", { sOff }))
run(5)
check(sOff ~= line("animal_1", 500) and has(state(), '"status":"listed"'), "a job whose print is a gene step off still lists")

-----------------------------------------------------------------------
-- 4. Refusals and timeouts
-----------------------------------------------------------------------
local function oneListing(fnServer, nSeconds)
	boot()
	animal("animal_1")
	G.fnOnList = fnServer
	oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
	run(nSeconds)
	return state()
end
s = oneListing(function() G.fnErr(6, "NotAllowed", 42) end, 4)
check(has(s, '"status":"refused"') and has(s, '"detail":"NotAllowed"'), "a named error on the listing's request: refused at once")
-- runs until the listing call, then nAfter seconds more
local function afterListing(fnServer, nAfter)
	local nListedAt
	oneListing(function(...) nListedAt = G.nMs; fnServer(...) end, 0)
	for _ = 1, 200 do
		if nListedAt then
			break
		end
		run(0.05)
	end
	run(nAfter)
	return state()
end
s = afterListing(function() G.fnErr(1, nil, 42) end, 2.8)
check(has(s, '"status":"working"') and not has(s, '"status":"refused"'), "an unnamed error: not refused within 3 s")
run(0.4)
check(has(state(), '"status":"refused"') and has(state(), "code 1"), "an unnamed error: refused after 3 s")
s = afterListing(function() G.fnErr(2, "DidNotGetResponse", 42) end, 7.8)
check(not has(s, '"status":"timeout"'), "DidNotGetResponse: no timeout within 8 s")
run(0.4)
check(has(state(), '"status":"timeout"') and has(state(), "DidNotGetResponse"), "DidNotGetResponse: a timeout 8 s after it")
s = oneListing(function() G.fnErr(8, "NotEnoughCC", 7) end, 20)
check(not has(s, '"status":"refused"') and has(s, '"phase":"running"'), "another request's error doesn't count")
run(15)
check(has(state(), '"status":"timeout"'), "no answer in 30 s: a timeout")
s = oneListing(function(sKey)
	G.fnErr(6, "Ok", 42)
	G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 9
end, 4)
check(has(s, '"status":"listed"'), "an Ok answer is no error")

-----------------------------------------------------------------------
-- 5. Check runs
-----------------------------------------------------------------------
boot()
animal("animal_1")
animal("animal_2")
G.tAllowed.animal_2 = { trade = false, why = "[AnimalList_Problem_X]" }
G.sHubType = "offline"
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1"), line("animal_2") }))
run(5)
s = state()
check(has(s, '"phase":"done"') and select(2, string.gsub(s, '"status":"checked"', "")) == 2, "a check runs offline and records both")
check(has(s, '"trade":true') and has(s, '"trade":false') and has(s, '"quickReleaseValue":"10 CC"'), "with what the game allows and pays")
check(count("list") == 0, "a check never lists")
check(G.tCalls[#G.tCalls] == "clear", "the selection is cleared at the end")

-----------------------------------------------------------------------
-- 6. The rules
-----------------------------------------------------------------------
boot()
animal("animal_1")
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
oView.tListeners.TCM_EngineStart("R2", job("list", { line("animal_1", 500) }))
check(has(state(), '"refused":true') and has(state(), "a run is going"), "one run at a time")
Engine.OnStorageOut(oMode)
check(has(state(), '"phase":"closed"'), "Animal Storage closing ends the run")
oView.tListeners.TCM_EngineStart("R3", job("list", { line("animal_1", 500) }))
check(has(state(), "Animal Storage isn't open"), "no run outside Animal Storage")
Engine.OnStorageIn(oMode)
G.sHubType = "offline"
oView.tListeners.TCM_EngineStart("R4", job("list", { line("animal_1", 500) }))
check(has(state(), "not in an online Franchise"), "listing needs an online Franchise")
G.sHubType = nil
oView.tListeners.TCM_EngineStart("R5", job("list", { line("animal_1", 500) }))
check(has(state(), '"phase":"running"'), "a hub type the game doesn't give: not refused (only a definite offline is)")
oView.tListeners.TCM_EngineStop()
check(has(state(), '"phase":"stopped"'), "Stop ends the run")
for _, sBad in ipairs({ "nope", "tcm1 rename\nanimal_1 x - max", "tcm1 list", "tcm1 list\nanimal_1 x abc max", "tcm1 list\nanimal_1 x 5 forever" }) do
	oView.tListeners.TCM_EngineStart("R6", sBad)
	check(has(state(), '"refused":true'), "a job that isn't one is refused: " .. string.gsub(sBad, "\n", " / "))
end

-----------------------------------------------------------------------
-- 7. The guards
-----------------------------------------------------------------------
boot()
animal("animal_1")
G.bDb = true
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(9)
check(count("select") == 0, "a database operation going: it waits")
run(2)
check(has(state(), '"kind":"busy"'), "busy for 10 s: skipped as busy")

boot()
animal("animal_1")
G.vRequests = 3
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(1.5)
check(count("select") == 0, "requests in progress: it waits at first")
run(4)
check(has(state(), '"status":"listed"'), "past 2 s the request count is ignored, as the reference does")

boot()
animal("animal_1")
G.bLoading = true
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
G.DS["hubAnimalsData/network"] = { loadingItems = true }
run(3)
check(count("select") == 0, "the list loading: no select")
G.bLoading = false
G.DS["hubAnimalsData/network"] = { loadingItems = false }
run(4)
check(count("select") == 1, "loaded: it goes on")

boot()
animal("animal_1")
Engine.OnGameRemoves()
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1") }))
run(9)
check(count("select") == 0, "within 10 s of the game's own quick trade: no row read")
run(3)
check(count("select") == 1, "after it: on")

-----------------------------------------------------------------------
-- 8. The pause between animals that reached the server
-----------------------------------------------------------------------
boot()
G.nPause = 3
animal("animal_1")
animal("animal_2")
local tListedAt = {}
G.fnOnList = function(sKey)
	tListedAt[#tListedAt + 1] = G.nMs
	G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5
end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500), line("animal_2", 600) }))
run(15)
check(#tListedAt == 2 and tListedAt[2] - tListedAt[1] >= 3000, "BEAST's action pause between two listings (" .. tostring(tListedAt[2] and (tListedAt[2] - tListedAt[1]) or "?") .. " ms)")
check(has(state(), '"paceMs":3000'), "the state carries the pause")

-----------------------------------------------------------------------
-- 9. The page's events
-----------------------------------------------------------------------
boot()
local nBefore = 0
for _ in pairs(oView.tListeners) do
	nBefore = nBefore + 1
end
Engine.Attach(oView)
local nAfter = 0
for _ in pairs(oView.tListeners) do
	nAfter = nAfter + 1
end
check(nBefore == 4 and nAfter == 4, "four listeners, attached once per view")
oView.tListeners.TCM_EngineHello("L1")
local tCaps = lastSent("TCM_EngineCaps")
check(tCaps[2] == "L1" and has(tCaps[3], '"ok":true') and has(tCaps[3], '"storage":true') and has(tCaps[3], '"online":true'), "Hello: what the engine can do")
check(Engine.ParseSeen("not a report") == nil and Engine.ParseSeen("tcm1|a|b") == nil, "a report that isn't one is ignored")
check(Engine.Json({ a = Engine.NULL, b = "q\"\n" }) == '{"a":null,"b":"q\\"\\n"}', "JSON escapes and nulls")

-----------------------------------------------------------------------
-- 10. Lilith on #12: the reference's guards, each seen failing without its code
-----------------------------------------------------------------------
-- a listing call that raises still counts as sent: the pause follows (reference :2609-2610)
boot()
G.nPause = 3
animal("animal_1")
animal("animal_2")
G.fnOnList = function(sKey) if sKey == "animal_2" then G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end end
G.fnRaise = function(sKey) return sKey == "animal_1" end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500), line("animal_2", 600) }))
run(15)
local nGap = (callAt("list animal_2") or 0) - (callAt("list animal_1") or 0)
check(has(state(), '"kind":"error"') and has(state(), '"status":"listed"') and nGap >= 3000,
	"a listing call that raised: skipped as error, and the pause still follows (" .. nGap .. " ms)")

-- after a timeout the server must be idle 3 s in a row; time spent busy doesn't count (reference :2244-2256)
boot()
G.nPause = 1
animal("animal_1")
animal("animal_2")
G.fnOnList = function(sKey) if sKey == "animal_2" then G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500), line("animal_2", 600) }))
for _ = 1, 800 do
	if has(state(), '"status":"timeout"') then
		break
	end
	run(0.05)
end
G.bDb = true
run(2.9)
G.bDb = false
local nIdleAt = G.nMs
run(8)
local nSelect2 = callAt("select id_animal_2") or 0
check(has(state(), '"status":"timeout"') and nSelect2 - nIdleAt >= 3000,
	"after a timeout and a busy server: the next select waits 3 s of idle (" .. (nSelect2 - nIdleAt) .. " ms after idle)")

-- a busy frame inside the quiet starts the 3 s again: 3 s in a row, not in total (Lilith on #12)
boot()
G.nPause = 1
animal("animal_1")
animal("animal_2")
G.fnOnList = function(sKey) if sKey == "animal_2" then G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500), line("animal_2", 600) }))
for _ = 1, 800 do
	if has(state(), '"status":"timeout"') then
		break
	end
	run(0.05)
end
G.bDb = true
run(1.2)
G.bDb = false
run(2)
G.bDb = true
run(0.5)
G.bDb = false
local nIdleAgain = G.nMs
run(8)
nSelect2 = callAt("select id_animal_2") or 0
check(nSelect2 - nIdleAgain >= 3000, "a busy frame inside the quiet starts the 3 s again (" .. (nSelect2 - nIdleAgain) .. " ms)")

-- RequestsInProgress lit after wait: send ignores it after 2 s too (reference :2562-2572)
boot()
animal("animal_1")
G.bRequestsOnSelect = true
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(8)
check(count("list animal_1") == 1 and has(state(), '"status":"listed"') and not has(state(), '"kind":"busy"'),
	"requests lit at the select: listed after the 2 s grace, not skipped busy")

-- the pause is never under 1 s (spec 8.2)
boot()
G.nPause = 0.5
animal("animal_1")
animal("animal_2")
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500), line("animal_2", 600) }))
run(10)
-- the pause alone: from the first listing to the next animal's first clear (the find after the pause)
nGap = (callAt("clear", 2) or 0) - (callAt("list animal_1") or 0)
check(count("list") == 2 and nGap >= 1000 and has(state(), '"paceMs":1000'), "a pause set under 1 s is held to 1 s (" .. nGap .. " ms)")

-- an Ok answer is no error, with the row not yet listed
boot()
animal("animal_1")
G.fnOnList = function() G.fnErr(0, "Ok", 42) end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(6)
check(has(state(), '"status":"working"') and not has(state(), '"status":"refused"'), "an Ok answer on an unlisted row: still waiting, not refused")

-- an allowed trade without the game's limits is never sent
boot()
animal("animal_1")
G.tAllowed.animal_1.pmin = nil
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(8)
check(count("list") == 0 and has(state(), '"kind":"unselectable"'), "allowed but no price limits: unselectable, nothing sent")

-- data equal to what the game showed before the select is taken only 1.5 s after it (reference nSameSettle)
boot()
G.nLagMs = 1000
animal("animal_1")
animal("animal_2")
G.tAllowed.animal_2.pmax = 3000
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 99999), line("animal_2", 99999) }))
run(20)
check(count("list animal_1 5000") == 1 and count("list animal_2 3000") == 1 and count("list animal_2 5000") == 0,
	"the game's data late after a select: the last animal's limits are never used")

-- a check run's end clears the selection, and again 0.5 s later (reference :1801-1802, :3972-3977)
boot()
animal("animal_1")
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1") }))
for _ = 1, 100 do
	if count("select") > 0 then
		break
	end
	run(0.05)
end
local nClears = count("clear")
oView.tListeners.TCM_EngineStop()
check(count("clear") == nClears + 1, "Stop on a check: the selection cleared at once")
run(0.3)
local nAt03 = count("clear")
run(0.3)
check(nAt03 == nClears + 1 and count("clear") == nClears + 2, "and once more 0.5 s later")

-- unless a new run has started: its first selection is never cleared under it (reference :3974-3976; Lilith on #12)
boot()
animal("animal_1")
animal("animal_2")
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1") }))
for _ = 1, 100 do
	if count("select") > 0 then
		break
	end
	run(0.05)
end
oView.tListeners.TCM_EngineStop()
oView.tListeners.TCM_EngineStart("R2", job("check", { line("animal_2") }))
run(1)
local nNewSelect = callAt("select id_animal_2") or 0
local nStale = 0
for i, sCall in ipairs(G.tCalls) do
	if sCall == "clear" and G.tCallAt[i] > nNewSelect and G.tCallAt[i] <= nNewSelect + 550 then
		nStale = nStale + 1
	end
end
check(nNewSelect > 0 and nStale == 0, "a check started at once after a Stop: no clear under its first selection")

-----------------------------------------------------------------------
-- 11. needsBEAST, by BEAST's own VersionProblem
-----------------------------------------------------------------------
local sBeast = os.getenv("BEAST")
if sBeast == nil then
	print("skip parity: SKIPPED (BEAST not set), 0 of 1 compared")
else
	local fn = loadfile(sBeast .. "/packs/BEAST/Main/beast.core.lua")
	check(fn ~= nil, "BEAST=" .. sBeast .. " is a BEAST checkout")
	if fn then
		package.loaded["BEAST.Core"] = nil
		BEASTState = nil
		fn("BEAST.Core")
		local Core = package.loaded["BEAST.Core"]
		local tEntries = {}
		package.loaded["Database.TradeCenterMasterLuaDatabase"] = nil
		loadfile("pack/TradeCenterMaster/Main/database.tradecentermasterluadatabase.lua")("Database.TradeCenterMasterLuaDatabase")
		package.loaded["Database.TradeCenterMasterLuaDatabase"].AddContentToCall(tEntries)
		local tMod
		tEntries[1].AddBEASTMod(function(t) tMod = t end)
		check(Core.VersionProblem(tMod.needsBEAST) == nil, "parity: BEAST's VersionProblem accepts needsBEAST " .. tMod.needsBEAST)
	end
end

print(nFailed == 0 and ("all passed (" .. nPassed .. ")") or (nFailed .. " failed, " .. nPassed .. " passed"))
os.exit(nFailed == 0 and 0 or 1)
