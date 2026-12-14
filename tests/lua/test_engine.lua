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
--  10). T5 (section 11): quick trade, release, rehome and unlist; the
--  quick calls' crash guard (no read of the list from the call until the
--  page shows its rebuild over); If refused; a key that moved.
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

-- The game's module(...) and require, as BEAST's lab measured them (as in test_buy.lua): a module's table is kept in
-- package.loaded under its name lower-cased, and require finds it so (Lilith on #29)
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
	G.tReads = {}        -- times (ms) of every Lua read of the storage list or its rows
	G.fnOnQuick = nil    -- function(mode, keys): what the game does with a quick call (default: rows leave in 330 ms)
	G.fnOnCancel = nil   -- function(key): what the game does with a Cancel (default: the timer goes to 0 in 400 ms)
	G.nPageRows = nil    -- the page's row count, when it isn't the list's
	G.sPageId = nil      -- the reporting page's id, when it isn't the one that started the run
	G.fnOnClear = nil    -- function(): what the game does when the selection is cleared
	G.bSyncData = false  -- the game writes the selection's data during the select and clear calls (S37 test 4)
	G.bIdsUnreadable = false -- with bSyncData: Lua can't read the list of selected ids
	G.bSelectIgnored = false -- the select call changes nothing
	package.loaded["tcm.engine"] = nil
	package.loaded["BEAST.Log"] = { Append = function(sLevel, sSource, sText) G.tLog[#G.tLog + 1] = sLevel .. " " .. sText end }
	TCMState = nil
end

local function path(...)
	return table.concat({ ... }, "/")
end

-- the storage list's keys, in position order
function listKeys()
	local t = {}
	for k in pairs(G.DS) do
		local sKey = string.match(k, "^hubAnimalsData/animalStorageData/list/([%w_]+)$")
		if sKey then
			t[#t + 1] = sKey
		end
	end
	table.sort(t, function(a, b) return tonumber(string.match(a, "%d+")) < tonumber(string.match(b, "%d+")) end)
	return t
end

-- rows leave the list, and the game gives the rest new keys: animal_1.. in order (keys are positions)
function removeRows(tKeys)
	local tGone = {}
	for _, k in ipairs(tKeys) do
		tGone[k] = true
	end
	local tKeep = {}
	for _, k in ipairs(listKeys()) do
		local r = "hubAnimalsData/animalStorageData/list/" .. k
		local d = { row = G.DS[r], genes = {}, allowed = G.tAllowed[k] }
		for _, g in ipairs({ "size", "longevity", "fertility", "immunity" }) do
			d.genes[g] = G.DS[r .. "/genetics/" .. g]
			G.DS[r .. "/genetics/" .. g] = nil
		end
		G.DS[r] = nil
		G.tAllowed[k] = nil
		if not tGone[k] then
			tKeep[#tKeep + 1] = d
		end
	end
	for i, d in ipairs(tKeep) do
		local k = "animal_" .. i
		local r = "hubAnimalsData/animalStorageData/list/" .. k
		G.DS[r] = d.row
		for g, v in pairs(d.genes) do
			G.DS[r .. "/genetics/" .. g] = v
		end
		G.tAllowed[k] = d.allowed
	end
	G.tSelected = {}
end

function quickCall(sMode, tKeys)
	G.tCalls[#G.tCalls + 1] = sMode .. " " .. table.concat(tKeys, ",")
	G.tCallAt[#G.tCalls] = G.nMs
	local tCopy = {}
	for i, k in ipairs(tKeys) do
		tCopy[i] = k
	end
	if G.fnOnQuick then
		G.fnOnQuick(sMode, tCopy)
	else
		G.tLater[#G.tLater + 1] = { at = G.nMs + 330, fn = function() removeRows(tCopy) end }
	end
end

-- the selection's data in the DataStore, as the game writes it during a select or a clear (bSyncData): the actions and
-- listing limits of the animal selected alone, else the empty state S37 read after a clear
function syncData()
	if not G.bSyncData then
		return
	end
	local a = #G.tSelected == 1 and G.tAllowed[G.tSelected[1]] or nil
	if a then
		G.DS["hubAnimalsData/animalStorageData/actions"] = { tradeAllowed = a.trade, tradeDisallowedReason = a.why,
			quickTradeAllowed = a.qt, quickTradeDisallowedReason = a.qtWhy, quickTradeValue = a.qtValue,
			quickReleaseAllowed = a.qr, quickReleaseDisallowedReason = a.qrWhy, quickReleaseValue = a.qrValue, rehomeAllowed = a.rehome }
		G.DS["animalTradeListingData"] = { tradePriceMin = a.pmin, tradePriceMax = a.pmax, tradePriceDefault = a.pdef,
			tradeDurationMin = a.hmin, tradeDurationMax = a.hmax, tradeDurationDefault = a.hdef, quickTradePrice = a.qtp, quickReleasePrice = a.qrp }
	else
		G.DS["hubAnimalsData/animalStorageData/actions"] = { quickTradeAllowed = true, quickTradeValue = "{0}",
			quickReleaseAllowed = true, quickReleaseValue = "{0}", rehomeAllowed = true }
		G.DS["animalTradeListingData"] = { tradePriceMin = 1, tradePriceMax = 0, quickTradePrice = 0, quickReleasePrice = 0 }
	end
	local tIds = {}
	for i, k in ipairs(G.tSelected) do
		tIds[i] = k
	end
	G.DS["hubAnimalsData/animalStorageData"] = G.bIdsUnreadable and {} or { selectedAnimalIDs = tIds }
end

api = {
	time = {
		GetPerformanceTimer = function() return G.nMs end,
		PerformanceTimeToMilliseconds = function(n) return n end,
	},
	ui2 = {
		GetNoCreateDataStoreContext = function(...)
			local p = path(...)
			if string.find(p, "^hubAnimalsData/animalStorageData/list") then
				G.tReads[#G.tReads + 1] = G.nMs
			end
			if p == "hubAnimalsData/animalStorageData/list" then
				return p
			end
			return G.DS[p] ~= nil and p or nil
		end,
		GetDataStoreElement = function(c, sField)
			if string.find(c, "^hubAnimalsData/animalStorageData/list") then
				G.tReads[#G.tReads + 1] = G.nMs
			end
			return G.DS[c] and G.DS[c][sField]
		end,
		GetDataStoreContextAsTable = function(c)
			G.tReads[#G.tReads + 1] = G.nMs
			if c ~= "hubAnimalsData/animalStorageData/list" then
				return nil
			end
			local t = {}
			for _, k in ipairs(listKeys()) do
				local r = "hubAnimalsData/animalStorageData/list/" .. k
				local tRow = {}
				for f, v in pairs(G.DS[r]) do
					tRow[f] = v
				end
				tRow.genetics = {}
				for _, g in ipairs({ "size", "longevity", "fertility", "immunity" }) do
					local tG = G.DS[r .. "/genetics/" .. g]
					tRow.genetics[g] = tG and { value = tG.value } or nil
				end
				t[k] = tRow
			end
			return t
		end,
	},
	planetHub = {
		StorageUIClearSelectedItems = function()
			G.tCalls[#G.tCalls + 1] = "clear"
			G.tCallAt[#G.tCalls] = G.nMs
			G.tSelected = {}
			if G.fnOnClear then
				G.fnOnClear()
			end
			syncData()
		end,
		StorageUISelectItem = function(sId)
			G.tCalls[#G.tCalls + 1] = "select " .. tostring(sId)
			G.tCallAt[#G.tCalls] = G.nMs
			if G.bSelectIgnored then
				return
			end
			for k, t in pairs(G.DS) do
				if t.id == sId and string.find(k, "^hubAnimalsData/animalStorageData/list/[%w_]+$") then
					G.tSelected = { string.match(k, "([%w_]+)$") }
				end
			end
			if G.bRequestsOnSelect then
				G.vRequests = 3
			end
			syncData()
			local sKey = G.tSelected[1]
			if G.nLagMs > 0 then
				G.tLater[#G.tLater + 1] = { at = G.nMs + G.nLagMs, fn = function() G.tShown = G.tAllowed[sKey] end }
			end
		end,
		StorageUIQuickTradeAnimals = function(tKeys) quickCall("quicktrade", tKeys) end,
		StorageUIReleaseAnimalsToWild = function(tKeys) quickCall("release", tKeys) end,
		StorageUIRehomeAnimals = function(tKeys) quickCall("rehome", tKeys) end,
		StorageUICancelAnimalAuction = function()
			G.tCalls[#G.tCalls + 1] = "cancel " .. tostring(G.tSelected[1])
			G.tCallAt[#G.tCalls] = G.nMs
			local sKey = G.tSelected[1]
			if G.fnOnCancel then
				G.fnOnCancel(sKey)
			elseif sKey then
				local sId = G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].id
				G.tLater[#G.tLater + 1] = { at = G.nMs + 400, fn = function()
					for _, k in ipairs(listKeys()) do
						local tRow = G.DS["hubAnimalsData/animalStorageData/list/" .. k]
						if tRow.id == sId then
							tRow.auctionTimerSeconds = 0
						end
					end
				end }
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
	G.tAllowed[sKey] = { trade = true, why = "", pmin = 100, pmax = 5000, pdef = 900, hmin = 1, hmax = 12, hdef = 6,
		qt = true, qtWhy = "", qtValue = "1200 $", qr = true, qrWhy = "", qrValue = "10 CC", rehome = false, qtp = 1200, qrp = 10 }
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
	return table.concat(tParts, "\31")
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
		f(a.qt), enc(a.qtWhy or ""), enc(a.qtValue or ""), f(a.qr), enc(a.qrWhy or ""), enc(a.qrValue or ""), f(a.rehome),
		n(a.qtp) .. "," .. n(a.qrp), "0," .. (G.bLoading and "1" or "0"), G.sPageId or "abcde", tostring(G.nPageRows or #listKeys()) }, "|")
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
	Engine = package.loaded["tcm.engine"]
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

-- a check asks the game about a pregnant, infertile elderly or juvenile animal too: the desk's quick actions read its verdict
-- (S32: skipped, 20 stayed "not checked" and greyed Quick trade for the whole selection)
boot()
for i, tOver in ipairs({ { isPregnant = true }, { maturity = 6 }, { maturity = 0 } }) do
	animal("animal_" .. i, tOver)
end
G.tAllowed.animal_1.qt, G.tAllowed.animal_1.qr = true, false
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1"), line("animal_2"), line("animal_3") }))
for _ = 1, 100 do
	if has(state(), '"phase":"done"') then
		break
	end
	run(0.05)
end
s = state()
check(select(2, string.gsub(s, '"status":"checked"', "")) == 3 and count("select") == 3, "a check selects and records all three")
check(has(s, '"quickRelease":false'), "with the game's own answer")

-- the game writes a selected animal's values during the select itself (S37 test 4): a check reads them in that same
-- call, without the page's report, an animal a frame
local function syncCheck(tOver, nSeconds)
	boot()
	for i = 1, 3 do
		animal("animal_" .. i)
		G.tAllowed["animal_" .. i].qtValue = (i * 100) .. " $"
	end
	G.tAllowed.animal_2.qr = false
	for k, v in pairs(tOver or {}) do
		G[k] = v
	end
	G.bSyncData = true
	syncData()
	G.bPageAnswers = false
	oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1"), line("animal_2"), line("animal_3") }))
	run(nSeconds or 0.3)
	return state()
end
s = syncCheck()
check(select(2, string.gsub(s, '"status":"checked"', "")) == 3 and has(s, '"phase":"done"'), "read at the select: three checked in 0.3 s, no page report")
check(has(s, '"quickTradeValue":"100 $"') and has(s, '"quickTradeValue":"200 $"') and has(s, '"quickTradeValue":"300 $"')
	and has(s, '"quickRelease":false') and has(s, '"priceMax":5000'), "each with its own values, flags and limits")
check(count("select") == 3, "one select an animal")
local function logged(sPlain)
	for _, l in ipairs(G.tLog) do
		if string.find(l, sPlain, 1, true) then
			return true
		end
	end
	return false
end
check(logged("checks: 3 read at the select (ids), 0 from the page"), "the run's line says how they were read")
s = syncCheck({ bIdsUnreadable = true })
check(select(2, string.gsub(s, '"status":"checked"', "")) == 3 and logged("3 read at the select (limits)"),
	"the list of ids unreadable: the clear's empty limits, then the select's, tell the selection")
-- a select that doesn't take: the last animal's data is never taken for this one; the page's path decides
s = syncCheck({ bSelectIgnored = true }, 30)
check(not has(s, '"status":"checked"') and has(s, '"kind":"unselectable"') and logged("0 read at the select, 3 from the page"),
	"a select that changes nothing: nothing read at the select; the page's path ends it, as before")
boot()
animal("animal_1")
animal("animal_2")
G.bSyncData = true
G.tSelected = { "animal_1" }
syncData()
G.fnOnClear = function() G.tSelected = { "animal_1" } end -- the clear doesn't take either
G.bSelectIgnored = true
G.bPageAnswers = false
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_2") }))
run(0.3)
check(not has(state(), '"status":"checked"'), "another animal's data still shown: not taken for this one")

-- a fingerprint written with | for reading; the engine's separator is byte 31 (S26a 4.2)
local function P(s)
	return (string.gsub(s, "|", "\31"))
end
-- a gene one step apart (32-bit floats in Lua, doubles on the page): the same animal; two apart: changed
check(Engine.SamePrint(P("W|N|1|2|s|Normal|5000|6000|7000|8000"), P("W|N|1|2|s|Normal|5001|5999|7000|8000")), "genes one step apart: the same animal")
check(not Engine.SamePrint(P("W|N|1|2|s|Normal|5000|6000|7000|8000"), P("W|N|1|2|s|Normal|5002|6000|7000|8000")), "a gene two steps apart: changed")
check(not Engine.SamePrint(P("W|N|1|2|s|Normal|5000|6000|7000|8000"), P("W|M|1|2|s|Normal|5000|6000|7000|8000")), "another name: changed")
check(Engine.SamePrint(P("W|N|1|2|s|Normal||6000|7000|8000"), P("W|N|1|2|s|Normal||6000|7000|8000"))
	and not Engine.SamePrint(P("W|N|1|2|s|Normal||6000|7000|8000"), P("W|N|1|2|s|Normal|1|6000|7000|8000")), "a missing gene matches only a missing gene")
boot()
animal("animal_1")
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
local sOff = string.gsub(line("animal_1", 500), "%%1F5000%%1F", "%%1F5001%%1F")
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
-- the game always sends the quick flags, false for a refused animal (S31, BEAST#91 2.12)
G.tAllowed.animal_2 = { trade = false, why = "[AnimalList_Problem_X]", qt = false, qr = false }
G.sHubType = "offline"
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1"), line("animal_2") }))
run(5)
s = state()
check(has(s, '"phase":"done"') and select(2, string.gsub(s, '"status":"checked"', "")) == 2, "a check runs offline and records both")
check(has(s, '"trade":true') and has(s, '"trade":false') and has(s, '"quickReleaseValue":"10 CC"'), "with what the game allows and pays")
check(has(s, '"priceMax":5000') and has(s, '"priceMin":100'), "with the game's listing price limits (UI list item 51)")
check(count("list") == 0, "a check never lists")
check(G.tCalls[#G.tCalls] == "clear", "the selection is cleared at the end")

-- a check takes the game's data at the first report showing the animal selected alone: no settle, no wait
-- for data like the last animal's (the game changes selection and values in one frame, S31, BEAST#91 3.1)
boot()
animal("animal_1")
animal("animal_2")
G.tAllowed.animal_2 = G.tAllowed.animal_1
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1"), line("animal_2") }))
local nCheckStart = G.nMs
for _ = 1, 100 do
	if has(state(), '"phase":"done"') then
		break
	end
	run(0.05)
end
s = state()
check(select(2, string.gsub(s, '"status":"checked"', "")) == 2 and G.nMs - nCheckStart <= 1000,
	"two animals with the same values checked within 1 s (took " .. (G.nMs - nCheckStart) .. " ms)")

-- a check waits for the quick flags too: a report with the trade data but not them yet is no verdict (Lilith,
-- Kitten on #42: a missing flag would read as the game's no)
boot()
animal("animal_1")
G.tAllowed.animal_1.qt, G.tAllowed.animal_1.qr = nil, nil
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1") }))
run(1)
check(not has(state(), '"status":"checked"'), "the quick flags not in yet: no verdict")
G.tAllowed.animal_1.qt, G.tAllowed.animal_1.qr = true, false
run(0.5)
s = state()
check(has(s, '"status":"checked"') and has(s, '"quickTrade":true') and has(s, '"quickRelease":false'), "in: checked, with both flags")

-- a clear that never shows empty (the old values outlive it) and a next animal that reads the same: the
-- same-as-before wait holds, as the list's does (Kitten on #42)
boot()
G.nLagMs = 1
animal("animal_1")
animal("animal_2")
G.tAllowed.animal_2 = G.tAllowed.animal_1
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1"), line("animal_2") }))
local nLagStart = G.nMs
for _ = 1, 100 do
	if has(state(), '"phase":"done"') then
		break
	end
	run(0.05)
end
check(has(state(), '"phase":"done"') and G.nMs - nLagStart >= 1500,
	"the clear not seen empty, the same values: the second waits 1.5 s (took " .. (G.nMs - nLagStart) .. " ms)")
G.nLagMs = 0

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
-- the game's data for animal_2 not in yet: its selection stays, as a check takes data at once
G.tAllowed.animal_2 = { trade = nil }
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
-- 11. T5: quick trade, release, rehome, unlist; If refused; a moved key
-----------------------------------------------------------------------
local QREQ = "Rabcde_1"  -- a request naming the page that sends it (engine.js nextReq)

local function statusOf(sKey)
	return string.match(state(), '"key":"' .. sKey .. '"[^}]-"status":"(%a+)"')
end

local function runUntil(fnDone, nSeconds)
	for _ = 1, math.floor(nSeconds * 20) do
		if fnDone() then
			return true
		end
		run(0.05)
	end
	return fnDone()
end

-- reads of the storage list (as a table or any row) between two times, exclusive
local function readsBetween(nFrom, nTo)
	local n = 0
	for _, t in ipairs(G.tReads) do
		if t > nFrom and t < nTo then
			n = n + 1
		end
	end
	return n
end

-- quick trade of two animals: each checked, one call with both keys, no read until the page settles
boot()
animal("animal_1")
animal("animal_2")
animal("animal_3")
local nRowsLeftAt
G.fnOnQuick = function(sMode, tKeys)
	G.tLater[#G.tLater + 1] = { at = G.nMs + 330, fn = function() removeRows(tKeys); nRowsLeftAt = G.nMs end }
end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
local nCall = callAt("quicktrade") or -1
check(count("quicktrade") == 1 and count("quicktrade animal_1,animal_2") == 1, "quick trade: one call with both keys, as the game's own handlers pass them")
check(G.tCalls[#G.tCalls - 1] == "clear" or count("clear") >= 3, "the selection cleared before the call")
check(statusOf("animal_1") == "traded" and statusOf("animal_2") == "traded" and has(state(), '"phase":"done"'), "both traded once the list shows them gone")
local nFirstRead = math.huge
for _, t in ipairs(G.tReads) do
	if t > nCall and t < nFirstRead then
		nFirstRead = t
	end
end
check(nRowsLeftAt ~= nil and nFirstRead - nCall >= 1000 and nFirstRead - nRowsLeftAt >= 1500,
	"no read of the list from the call until 1 s after it and 1.5 s after the rows stopped changing (" .. (nFirstRead - nCall) .. " ms after the call)")
check(has(state(), '"quickPrice":1200'), "the quick price the game pays is recorded")

-- while the page shows the list loading, no read at all
boot()
animal("animal_1")
animal("animal_2")
G.fnOnQuick = function(sMode, tKeys)
	G.bLoading = true
	G.tLater[#G.tLater + 1] = { at = G.nMs + 330, fn = function() removeRows(tKeys) end }
	G.tLater[#G.tLater + 1] = { at = G.nMs + 4000, fn = function() G.bLoading = false end }
end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1") }))
runUntil(function() return count("quicktrade") > 0 end, 10)
nCall = callAt("quicktrade")
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(readsBetween(nCall, nCall + 4000 + 1500) == 0 and statusOf("animal_1") == "traded", "loading: no read until the list has stopped loading and held 1.5 s")

-- the list never settles in 30 s: nothing read, unconfirmed, the run stops
boot()
animal("animal_1")
animal("animal_2")
G.fnOnQuick = function() G.bLoading = true end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 60)
nCall = callAt("quicktrade") or 0
check(statusOf("animal_1") == "unconfirmed" and has(state(), '"phase":"stopped"') and readsBetween(nCall, math.huge) == 0,
	"no settle in 30 s: unconfirmed, nothing read after the call")

-- an animal still there after the call: unconfirmed, and the run stops
boot()
animal("animal_1")
animal("animal_2")
G.fnOnQuick = function(sMode, tKeys) G.tLater[#G.tLater + 1] = { at = G.nMs + 330, fn = function() removeRows({ tKeys[1] }) end } end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(statusOf("animal_1") == "traded" and statusOf("animal_2") == "unconfirmed" and has(state(), '"phase":"stopped"'),
	"one still in storage after the call: unconfirmed, the run stops")

-- some rows still shown after the call: no read until the count has held 5 s
boot()
animal("animal_1")
animal("animal_2")
local nOneLeftAt
G.fnOnQuick = function(sMode, tKeys)
	G.tLater[#G.tLater + 1] = { at = G.nMs + 330, fn = function() removeRows({ tKeys[1] }); nOneLeftAt = G.nMs end }
end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
nCall = callAt("quicktrade") or 0
check(nOneLeftAt ~= nil and readsBetween(nCall, nOneLeftAt + 5000) == 0, "one row of two left: no read until the count has held 5 s")

-- another row left at the same time: the list isn't exactly one shorter, so nothing counts as gone
boot()
animal("animal_1")
animal("animal_2")
animal("animal_3")
G.fnOnQuick = function(sMode, tKeys)
	G.tLater[#G.tLater + 1] = { at = G.nMs + 330, fn = function() removeRows({ tKeys[1], "animal_3" }) end }
end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(statusOf("animal_1") == "unconfirmed" and has(state(), '"kind":"ambiguous"') and has(state(), '"phase":"stopped"'),
	"another row left with it: not confirmed, the run stops")

-- unlisted only on two reads in a row: a timer that shows 0 once and comes back isn't off the market
boot()
animal("animal_1", { auctionTimerSeconds = 3600 })
animal("animal_2")
G.fnOnCancel = function(sKey)
	local tRow = G.DS["hubAnimalsData/animalStorageData/list/" .. sKey]
	G.tLater[#G.tLater + 1] = { at = G.nMs + 1000, fn = function() tRow.auctionTimerSeconds = 0 end }
	G.tLater[#G.tLater + 1] = { at = G.nMs + 1200, fn = function() tRow.auctionTimerSeconds = 3600 end }
	G.tLater[#G.tLater + 1] = { at = G.nMs + 3000, fn = function() tRow.auctionTimerSeconds = 0 end }
end
oView.tListeners.TCM_EngineStart(QREQ, job("unlist", { line("animal_1") }))
runUntil(function() return count("cancel") > 0 end, 10)
nCall = callAt("cancel")
runUntil(function() return statusOf("animal_1") == "unlisted" end, 20)
check(G.nMs - nCall >= 3000, "a timer at 0 on one read only: not unlisted until two reads in a row (" .. (G.nMs - nCall) .. " ms)")

-- If refused, when the game keeps showing the refused animal's own data: taken for its quick action
boot()
G.nLagMs = 1
G.nPause = 1
animal("animal_1")
animal("animal_2")
G.fnOnList = function() G.fnErr(6, "NotAllowed", 42) end
oView.tListeners.TCM_EngineStart(QREQ, "tcm1 list onrefused=quicktrade\n" .. line("animal_1", 500))
runUntil(function() return not has(state(), '"phase":"running"') end, 30)
check(count("quicktrade animal_1") == 1 and statusOf("animal_1") == "traded", "If refused: the refused animal's own data, still shown, is taken for its quick action")

-- release: never an animal bought for cash; the action not allowed: skipped, and the run goes on
boot()
animal("animal_1")
animal("animal_2")
animal("animal_3")
G.tAllowed.animal_1.qrWhy = "[AnimalList_Problem_CashSeeded]"
G.tAllowed.animal_2.qr = false
G.tAllowed.animal_2.qrWhy = "[AnimalList_Problem_Other]"
oView.tListeners.TCM_EngineStart(QREQ, job("release", { line("animal_1"), line("animal_2"), line("animal_3") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 25)
check(statusOf("animal_1") == "skipped" and has(state(), "CashSeeded") and statusOf("animal_2") == "skipped" and has(state(), "Problem_Other"),
	"release: cash-bought and not-allowed animals skipped")
check(count("release animal_3") == 1 and statusOf("animal_3") == "released" and has(state(), '"phase":"done"'), "and the run goes on: the third released")

-- Rehome: a quick trade skips an animal the game offers only Rehome for; a rehome run takes only those
boot()
animal("animal_1")
animal("animal_2")
G.tAllowed.animal_1.rehome = true
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(statusOf("animal_1") == "skipped" and has(state(), '"kind":"rehome"') and count("quicktrade animal_2") == 1, "quick trade: Rehome offered, skipped as rehome")
boot()
animal("animal_1")
animal("animal_2")
animal("animal_3")
G.tAllowed.animal_1.rehome = true
oView.tListeners.TCM_EngineStart(QREQ, job("rehome", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(count("rehome animal_1") == 1 and statusOf("animal_1") == "rehomed" and statusOf("animal_2") == "skipped" and has(state(), '"kind":"notallowed"'),
	"rehome: only when offered")

-- a quick run stops on anything unexpected, before anything is sent
boot()
animal("animal_1")
animal("animal_2")
local sLine2 = line("animal_2")
G.DS["hubAnimalsData/animalStorageData/list/animal_2"].name = "Someone else"
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), sLine2 }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(count("quicktrade") == 0 and has(state(), '"phase":"stopped"') and statusOf("animal_2") == "skipped" and statusOf("animal_1") == "pending",
	"a changed animal stops a quick run: nothing sent, the checked one stays pending")

-- data equal to the animal before's, after a clear that showed data: never taken for a quick action
boot()
G.nLagMs = 1
animal("animal_1")
animal("animal_2")
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 30)
check(count("quicktrade") == 0 and statusOf("animal_2") == "skipped" and has(state(), "didn't change"),
	"the game's data unchanged from the animal before: not taken, the run stops")

-- more than 40: one call per 40, the pause between
boot()
G.nPause = 2
for i = 1, 45 do
	animal("animal_" .. i)
end
local tLines = {}
for i = 1, 45 do
	tLines[i] = line("animal_" .. i)
end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", tLines))
runUntil(function() return not has(state(), '"phase":"running"') end, 200)
local nCalls, nKeys1 = 0, 0
for _, sCall in ipairs(G.tCalls) do
	if string.sub(sCall, 1, 11) == "quicktrade " then
		nCalls = nCalls + 1
		if nCalls == 1 then
			nKeys1 = select(2, string.gsub(sCall, ",", "")) + 1
		end
	end
end
check(nCalls == 2 and nKeys1 == 40 and has(state(), '"phase":"done"'), "45 animals: two calls, the first of 40")
check((callAt("quicktrade", 2) or 0) - (callAt("quicktrade", 1) or 0) >= 2000 + 1500, "the second call waits for the first's settle, then the pause")

-- Stop during a call: after its result
boot()
animal("animal_1")
animal("animal_2")
animal("animal_3")
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return count("quicktrade") > 0 end, 20)
oView.tListeners.TCM_EngineStop()
check(has(state(), '"phase":"running"'), "Stop after a quick call: the run waits for its result")
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(statusOf("animal_1") == "traded" and has(state(), '"phase":"stopped"'), "then stops, the call's animals confirmed")

-- tied to the page that started it
boot()
animal("animal_1")
oView.tListeners.TCM_EngineStart("R1", job("quicktrade", { line("animal_1") }))
check(has(state(), '"refused":true') and has(state(), "which page"), "a quick run needs the request to name its page")
boot()
animal("animal_1")
animal("animal_2")
G.sPageId = "other"
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 30)
check(count("quicktrade") == 0 and has(state(), '"kind":"nopage"') and has(state(), '"phase":"stopped"'),
	"another page's reports never count: no report twice in a row stops the run")

-- the game's own quick trade: 10 s with no read, for a quick run too
boot()
animal("animal_1")
Engine.OnGameRemoves()
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1") }))
run(9.5)
check(readsBetween(0, G.nMs + 1) == 0, "within 10 s of the game's own quick trade: no read")

-- unlist: the selection, the game's Cancel, then no timer on two reads in a row
boot()
G.nPause = 1
animal("animal_1", { auctionTimerSeconds = 3600, auctionPrice = 900 })
animal("animal_2")
oView.tListeners.TCM_EngineStart(QREQ, job("unlist", { line("animal_1"), line("animal_2") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
nCall = callAt("cancel") or 0
check(count("cancel animal_1") == 1 and statusOf("animal_1") == "unlisted" and has(state(), '"price":900'), "unlist: Cancel on the selected animal; unlisted")
check(statusOf("animal_2") == "skipped" and has(state(), '"kind":"notlisted"'), "one not on the market: notlisted")
check(readsBetween(nCall, nCall + 1000) == 0, "no read in the first second after the Cancel")

-- unlist: still listed, a server error shortens the wait to 5 s
boot()
animal("animal_1", { auctionTimerSeconds = 3600 })
G.fnOnCancel = function() G.fnErr(9, "Unknown", 77) end
oView.tListeners.TCM_EngineStart(QREQ, job("unlist", { line("animal_1") }))
runUntil(function() return count("cancel") > 0 end, 10)
nCall = callAt("cancel")
runUntil(function() return statusOf("animal_1") == "timeout" end, 40)
local nDone = G.nMs
check(has(state(), "Unknown") and nDone - nCall >= 5000 and nDone - nCall < 5500, "a server error during the wait: timeout 5 s after it (" .. (nDone - nCall) .. " ms)")

-- unlist: the animal left storage (sold): gone after two reads
boot()
animal("animal_1", { auctionTimerSeconds = 3600 })
animal("animal_2")
G.fnOnCancel = function(sKey) G.tLater[#G.tLater + 1] = { at = G.nMs + 200, fn = function() removeRows({ sKey }) end } end
oView.tListeners.TCM_EngineStart(QREQ, job("unlist", { line("animal_1") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(statusOf("animal_1") == "skipped" and has(state(), '"kind":"gone"'), "left storage after the Cancel: gone")

-- If refused, quick trade: the refused listing's animal checked again and quick-traded at the end
boot()
G.nPause = 1
animal("animal_1")
animal("animal_2")
animal("animal_3")
G.fnOnList = function(sKey)
	if sKey == "animal_1" then
		G.fnErr(6, "NotAllowed", 42)
	else
		G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5
	end
end
oView.tListeners.TCM_EngineStart(QREQ, "tcm1 list onrefused=quicktrade\n" .. line("animal_1", 500) .. "\n" .. line("animal_2", 600))
runUntil(function() return not has(state(), '"phase":"running"') end, 40)
check(statusOf("animal_1") == "traded" and has(state(), '"listRefused":"NotAllowed"') and count("quicktrade") == 1 and statusOf("animal_2") == "listed",
	"If refused: the refused animal quick-traded at the end, the other listed")
check((callAt("select id_animal_1", 2) or 0) - (callAt("list animal_1") or 0) >= 1000, "the pause before the refused animal is checked again")

-- If refused, release: an animal the game won't list (NoBirthZoo) released, nothing listed for it
boot()
animal("animal_1")
animal("animal_2")
G.tAllowed.animal_1.trade = false
G.tAllowed.animal_1.why = "[AnimalList_Problem_NoBirthZoo]"
oView.tListeners.TCM_EngineStart(QREQ, "tcm1 list onrefused=release\n" .. line("animal_1", 500))
runUntil(function() return not has(state(), '"phase":"running"') end, 30)
check(count("list") == 0 and count("release animal_1") == 1 and statusOf("animal_1") == "released", "If refused: untradeable but releasable: released, never listed")

-- If refused: the quick check meets the unexpected: the listing stays refused, the run stops
boot()
animal("animal_1")
animal("animal_2")
G.fnOnList = function(sKey)
	G.fnErr(6, "NotAllowed", 42)
	G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].name = "Renamed meanwhile"
end
oView.tListeners.TCM_EngineStart(QREQ, "tcm1 list onrefused=quicktrade\n" .. line("animal_1", 500) .. "\n" .. line("animal_2", 600))
runUntil(function() return not has(state(), '"phase":"running"') end, 30)
check(statusOf("animal_1") == "refused" and has(state(), '"phase":"stopped"') and count("quicktrade") == 0 and count("list animal_2") == 0,
	"If refused: the animal changed before its quick action: still refused, the run stops")
for _, sBad in ipairs({ "tcm1 check onrefused=quicktrade", "tcm1 list onrefused=rehome", "tcm1 list onrefused=quicktrade onrefused=release" }) do
	boot()
	animal("animal_1")
	oView.tListeners.TCM_EngineStart(QREQ, sBad .. "\n" .. line("animal_1", 500))
	check(has(state(), '"refused":true'), "an option that isn't one is refused: " .. sBad)
end

-- a listing's row whose key moved (the game rebuilt the list): found again; another animal's timer never counts
boot()
animal("animal_1")
animal("animal_2", { auctionTimerSeconds = 999, name = "Listed already" })
G.fnOnList = function()
	-- the rebuild: the listed animal now sits at animal_1, the one listed now at animal_2
	G.tLater[#G.tLater + 1] = { at = G.nMs + 100, fn = function()
		local a = G.DS["hubAnimalsData/animalStorageData/list/animal_1"]
		local b = G.DS["hubAnimalsData/animalStorageData/list/animal_2"]
		G.DS["hubAnimalsData/animalStorageData/list/animal_1"], G.DS["hubAnimalsData/animalStorageData/list/animal_2"] = b, a
		a.auctionTimerSeconds = 0
	end }
	G.tLater[#G.tLater + 1] = { at = G.nMs + 2000, fn = function() G.DS["hubAnimalsData/animalStorageData/list/animal_2"].auctionTimerSeconds = 50 end }
end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(1.5)
check(not has(state(), '"status":"listed"'), "the key now holds a listed animal: not taken as this one listed")
run(3)
check(has(state(), '"status":"listed"') and has(state(), '"key":"animal_2"'), "found again at its new key once its own timer shows")

-- what the engine can do
boot()
oView.tListeners.TCM_EngineHello("L1")
check(has(lastSent("TCM_EngineCaps")[3], '"can":{') and has(lastSent("TCM_EngineCaps")[3], '"unlist":true') and has(lastSent("TCM_EngineCaps")[3], '"rehome":true'),
	"Hello names the jobs this game can run")

-- a run right after another's server action waits the pause first
boot()
G.nPause = 2
animal("animal_1")
animal("animal_2")
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
runUntil(function() return statusOf("animal_1") == "listed" end, 10)
oView.tListeners.TCM_EngineStop()
local nFirst = callAt("list animal_1")
oView.tListeners.TCM_EngineStart("R2", job("list", { line("animal_2", 500) }))
runUntil(function() return count("list animal_2") > 0 end, 10)
check((callAt("select id_animal_2") or 0) - nFirst >= 2000, "stopped in the pause, a new run still waits it out after the last listing")

-- the list changed between the checks and the call: nothing sent
boot()
animal("animal_1")
animal("animal_2")
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
-- every animal starts "pending": wait for the call's own step, both checked and queued
runUntil(function() return Engine.State().tRun ~= nil and Engine.State().tRun.sStep == "batchsend" end, 20)
G.DS["hubAnimalsData/animalStorageData/list/animal_2"].name = "Renamed meanwhile"
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(count("select id_animal_2") == 1 and count("quicktrade") == 0 and has(state(), '"phase":"stopped"')
	and has(state(), "the storage list changed before the call"), "an animal changed after its check, before the call: nothing sent, the run stops")

-- its key moved before the call (the list rebuilt): found by its look, the call takes its new key
boot()
animal("animal_1")
animal("animal_2")
animal("animal_3")
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_2"), line("animal_3") }))
runUntil(function() return Engine.State().tRun ~= nil and Engine.State().tRun.sStep == "batchsend" end, 20)
removeRows({ "animal_1" })
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(count("quicktrade animal_1,animal_2") == 1 and statusOf("animal_2") == "traded" and statusOf("animal_3") == "traded",
	"keys moved before the call: the animals found again, their new keys sent")

-- the list loading while a listing is confirmed: no read until it has loaded
boot()
animal("animal_1")
G.fnOnList = function(sKey)
	G.bLoading = true
	G.tLater[#G.tLater + 1] = { at = G.nMs + 2000, fn = function()
		G.bLoading = false
		G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5
	end }
end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
runUntil(function() return count("list") > 0 end, 10)
nCall = callAt("list animal_1")
runUntil(function() return statusOf("animal_1") == "listed" end, 10)
check(readsBetween(nCall, nCall + 2000) == 0, "confirm: no read while the list loads")

-- the list starts loading as the selection is cleared: the row's id isn't read until it has loaded
boot()
animal("animal_1")
local nLoadEnds
G.fnOnClear = function()
	if nLoadEnds == nil then
		G.bLoading = true
		nLoadEnds = G.nMs + 1500
		G.tLater[#G.tLater + 1] = { at = nLoadEnds, fn = function() G.bLoading = false end }
	end
end
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1") }))
runUntil(function() return count("select") > 0 end, 10)
nCall = callAt("clear")
check(readsBetween(nCall, nLoadEnds) == 0 and (callAt("select") or 0) >= nLoadEnds, "loading after the clear: no read, no select, until it has loaded")

-----------------------------------------------------------------------
-- 12. Kitten on #13, Old Man on #12: every row read behind the guards
-----------------------------------------------------------------------
-- find can start a frame of its own: the guards are checked again there
boot()
for i = 1, 6 do
	animal("animal_" .. i, { auctionTimerSeconds = 100 })
end
animal("animal_7")
animal("animal_8")
local tFindLines = {}
for i = 1, 8 do
	tFindLines[i] = line("animal_" .. i, 500)
end
oView.tListeners.TCM_EngineStart("R1", job("list", tFindLines))
local nFiredAt
for _ = 1, 200 do
	run(0.05)
	local tRun = Engine.State().tRun
	if tRun ~= nil and tRun.sStep == "find" then
		Engine.OnGameRemoves()
		nFiredAt = G.nMs
		break
	end
end
run(9.5)
check(nFiredAt ~= nil and readsBetween(nFiredAt, nFiredAt + 9900) == 0, "a frame that ends on find, then the game's own quick trade: no row read in its 10 s")

-- finish: no read while the list loads, none when Animal Storage closes; the action can't be told
boot()
animal("animal_1")
G.fnOnList = function() G.bLoading = true end
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
runUntil(function() return count("list") > 0 end, 10)
run(0.3)
local nReads = #G.tReads
oView.tListeners.TCM_EngineStop()
check(#G.tReads == nReads and statusOf("animal_1") == "unconfirmed", "Stop in confirm while the list loads: no read; unconfirmed")
boot()
animal("animal_1")
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
runUntil(function() return count("list") > 0 end, 10)
run(0.3)
nReads = #G.tReads
Engine.OnStorageOut(oMode)
check(#G.tReads == nReads and statusOf("animal_1") == "unconfirmed" and has(state(), '"phase":"closed"'), "Animal Storage closing in confirm: no read; unconfirmed")

-- Stop in confirm, not loading: one read tells it; and the next action waits for 3 s of idle (late errors)
boot()
G.nPause = 1
animal("animal_1")
animal("animal_2")
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
runUntil(function() return count("list") > 0 end, 10)
run(0.3)
oView.tListeners.TCM_EngineStop()
local nStopAt = G.nMs
check(statusOf("animal_1") == "stopped" and count("list") == 1, "Stop after the send: one listing call, the animal stopped")
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
oView.tListeners.TCM_EngineStart("R2", job("list", { line("animal_2", 500) }))
run(1.5)
G.fnErr(6, "NotAllowed", 42) -- the stopped listing's late answer
runUntil(function() return not has(state(), '"phase":"running"') end, 15)
check((callAt("select id_animal_2") or 0) - nStopAt >= 3000 and statusOf("animal_2") == "listed",
	"after a Stop in confirm, the next run waits 3 s of idle; a late answer doesn't land on it")

-- the game's own quick trades keep the quiet going past 10 s: the animal is skipped as busy, nothing read
boot()
animal("animal_1")
Engine.OnGameRemoves()
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
run(8)
Engine.OnGameRemoves()
run(3)
check(has(state(), '"kind":"busy"') and #G.tReads == 0 and count("select") == 0, "a quiet window over 10 s: skipped as busy, no read")

-- the 30 s without an answer: not a moment sooner
boot()
animal("animal_1")
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
runUntil(function() return count("list") > 0 end, 10)
nCall = callAt("list animal_1")
runUntil(function() return G.nMs - nCall >= 29800 end, 40)
check(not has(state(), '"status":"timeout"'), "no answer: no timeout at 29.8 s")
run(0.5)
check(has(state(), '"status":"timeout"'), "and a timeout at 30 s")

-- the row changed between the select and the listing: nothing listed
boot()
animal("animal_1")
oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
runUntil(function() return count("select") > 0 end, 10)
G.DS["hubAnimalsData/animalStorageData/list/animal_1"].name = "Someone else now"
run(3)
check(count("list") == 0 and statusOf("animal_1") == "skipped" and has(state(), '"kind":"changed"'), "the row changed after the select: changed, nothing listed")

-- a Stop or a close with a listing in flight: the next run's listing still waits the whole pause (Lilith, Old Man on #13)
for _, sHow in ipairs({ "stop", "close" }) do
	boot()
	G.nPause = 5
	animal("animal_1")
	animal("animal_2")
	oView.tListeners.TCM_EngineStart("R1", job("list", { line("animal_1", 500) }))
	runUntil(function() return count("list") > 0 end, 10)
	run(0.2)
	if sHow == "stop" then
		oView.tListeners.TCM_EngineStop()
	else
		Engine.OnStorageOut(oMode)
		Engine.OnStorageIn(oMode)
	end
	G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
	oView.tListeners.TCM_EngineStart("R2", job("list", { line("animal_2", 500) }))
	runUntil(function() return count("list animal_2") > 0 end, 20)
	local nGap = (callAt("list animal_2") or 0) - (callAt("list animal_1") or 0)
	check(nGap >= 5000, "a " .. sHow .. " in confirm, then a new run: the listings " .. nGap .. " ms apart, the whole pause")
end

-- If refused: a listing refused as Unknown that went through after all is never quick-traded (Old Man on #13)
boot()
G.nPause = 1
animal("animal_1")
animal("animal_2")
animal("animal_3")
G.fnOnList = function(sKey)
	local tRow = G.DS["hubAnimalsData/animalStorageData/list/" .. sKey]
	if sKey == "animal_1" then
		G.fnErr(1, "Unknown", 42)
		-- it lands after the animal is checked again and queued (about 5 s), before the call at the run's end (about 9 s)
		G.tLater[#G.tLater + 1] = { at = G.nMs + 6000, fn = function() tRow.auctionTimerSeconds = 43000 end }
	else
		tRow.auctionTimerSeconds = 5
	end
end
oView.tListeners.TCM_EngineStart(QREQ, "tcm1 list onrefused=quicktrade\n" .. line("animal_1", 500) .. "\n" .. line("animal_2", 600) .. "\n" .. line("animal_3", 700))
runUntil(function() return not has(state(), '"phase":"running"') end, 60)
check(count("select id_animal_1") == 2 and (callAt("select id_animal_1", 2) or 1e9) < (callAt("list animal_1") or 0) + 6000
	and count("quicktrade") == 0 and statusOf("animal_1") == "refused" and has(state(), "on the market or moving now"),
	"a refused (Unknown) listing that lands before the call: no quick trade, still refused")

-- a quick action never sent for an animal moving now
boot()
animal("animal_1")
animal("animal_2")
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1"), line("animal_2") }))
runUntil(function() return Engine.State().tRun ~= nil and Engine.State().tRun.sStep == "batchsend" end, 20)
G.DS["hubAnimalsData/animalStorageData/list/animal_1"].isMoving = true
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(count("quicktrade") == 0 and has(state(), '"phase":"stopped"'), "an animal moving at the call: nothing sent")

-- twins at the call: which row is ours can't be told, nothing goes
boot()
animal("animal_1")
animal("animal_2", { name = "W animal_1" })
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { line("animal_1") }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(count("quicktrade") == 0 and has(state(), '"kind":"ambiguous"'), "two rows alike at the call: ambiguous, nothing sent")

-- the game's own quick trade while the run sits in clear: no row read, no select (Old Man on #13)
boot()
animal("animal_1")
oView.tListeners.TCM_EngineStart("R1", job("check", { line("animal_1") }))
G.bPageAnswers = false
runUntil(function() return Engine.State().tRun ~= nil and Engine.State().tRun.sStep == "clear" end, 10)
Engine.OnGameRemoves()
local nAt = G.nMs
G.bPageAnswers = true
run(9.5)
check(readsBetween(nAt, nAt + 9500) == 0 and count("select") == 0, "the game's own quick trade during clear: no row read, no select")

-----------------------------------------------------------------------
-- 12b. S26a 4.2: a player's name holds "|" ("[STRING_LITERAL:Value=|Zeinab|]");
-- the fingerprint's separator is byte 31, on both sides
-----------------------------------------------------------------------
local US = "\31"
local ZEINAB = "[STRING_LITERAL:Value=|Zeinab|]"
local tZeinabGenes = { size = 0.33, longevity = 0.5, fertility = 1, immunity = 0.12345 }
local function zeinab(sKey)
	animal(sKey, { name = ZEINAB, ratings = "Silver" })
	for g, v in pairs(tZeinabGenes) do
		G.DS["hubAnimalsData/animalStorageData/list/" .. sKey .. "/genetics/" .. g] = { value = v }
	end
end
-- the same literal tests/engine.test.mjs pins engine.js's fingerprint to
local sZeinab = table.concat({ "Warthog_Common", ZEINAB, "1", "2", "Silver", "Normal", "3300", "5000", "10000", "1235" }, US)
local sZeinabOff = (string.gsub(sZeinab, US .. "5000" .. US, US .. "5001" .. US))
check(Engine.PRINT_SEP == US, "the separator is byte 31")
boot()
zeinab("animal_1")
check(Engine.RowPrint("animal_1") == sZeinab, "a row read by key: the name's | stays in its field, as engine.js prints it")
local tZeinabRow = { species = "Warthog_Common", name = ZEINAB, gender = 1, maturity = 2, ratings = "Silver", colormorphLabel = "Normal",
	genetics = { size = { value = 0.33 }, longevity = { value = 0.5 }, fertility = { value = 1 }, immunity = { value = 0.12345 } } }
check(Engine.PrintOf(tZeinabRow) == sZeinab, "a row of the list table: the same print")
check(Engine.SamePrint(sZeinab, sZeinabOff) and not Engine.SamePrint(sZeinab, (string.gsub(sZeinab, US .. "5000" .. US, US .. "5002" .. US))),
	"a gene one step apart: the same animal; two apart: changed, with | in the name")
local tZeinabList = { animal_1 = tZeinabRow, animal_2 = { species = "Warthog_Common", name = "W animal_2", gender = 1, maturity = 2,
	ratings = "Silver", colormorphLabel = "Normal", genetics = tZeinabRow.genetics } }
local sMatch, nMatch = Engine.Matches(tZeinabList, sZeinabOff)
check(sMatch == "animal_1" and nMatch == 1, "the batch's match finds the animal from a print a gene step off")
local tOdd = { species = "Warthog_Common", name = "a" .. US .. "b", genetics = {} }
check(select(2, string.gsub(Engine.PrintOf(tOdd), US, "")) == 9 and string.find(Engine.PrintOf(tOdd), "a b", 1, true) ~= nil,
	"a byte 31 in a field becomes a space: always ten fields")

-- a list job for the player-named animal, its print a gene step off: listed
boot()
zeinab("animal_1")
local sZeinabLine = string.gsub(line("animal_1", 500), "%%1F5000%%1F", "%%1F5001%%1F")
check(sZeinabLine ~= line("animal_1", 500), "the job's print is a gene step off")
G.fnOnList = function(sKey) G.DS["hubAnimalsData/animalStorageData/list/" .. sKey].auctionTimerSeconds = 5 end
oView.tListeners.TCM_EngineStart("R1", job("list", { sZeinabLine }))
run(5)
check(has(state(), '"status":"listed"'), "a player-named animal a gene step off still lists")

-- a quick trade of it, a gene step off: found again at the call, sent
boot()
zeinab("animal_1")
animal("animal_2")
G.fnOnQuick = function(sMode, tKeys)
	G.tLater[#G.tLater + 1] = { at = G.nMs + 330, fn = function() removeRows(tKeys) end }
end
oView.tListeners.TCM_EngineStart(QREQ, job("quicktrade", { sZeinabLine }))
runUntil(function() return not has(state(), '"phase":"running"') end, 20)
check(count("quicktrade animal_1") == 1 and statusOf("animal_1") == "traded", "a player-named animal a gene step off is quick-traded")

-----------------------------------------------------------------------
-- 13. needsBEAST, by BEAST's own VersionProblem
-----------------------------------------------------------------------
local sBeast = os.getenv("BEAST")
if sBeast == nil then
	print("skip parity: SKIPPED (BEAST not set), 0 of 1 compared")
else
	local fn = loadfile(sBeast .. "/packs/BEAST/Main/beast.core.lua")
	check(fn ~= nil, "BEAST=" .. sBeast .. " is a BEAST checkout")
	if fn then
		package.loaded["beast.core"] = nil
		BEASTState = nil
		fn("BEAST.Core")
		local Core = package.loaded["beast.core"]
		local tEntries = {}
		package.loaded["database.tradecentermasterluadatabase"] = nil
		loadfile("pack/TradeCenterMaster/Main/database.tradecentermasterluadatabase.lua")("Database.TradeCenterMasterLuaDatabase")
		package.loaded["database.tradecentermasterluadatabase"].AddContentToCall(tEntries)
		local tMod
		tEntries[1].AddBEASTMod(function(t) tMod = t end)
		check(Core.VersionProblem(tMod.needsBEAST) == nil, "parity: BEAST's VersionProblem accepts needsBEAST " .. tMod.needsBEAST)
	end
end

print(nFailed == 0 and ("all passed (" .. nPassed .. ")") or (nFailed .. " failed, " .. nPassed .. " passed"))
os.exit(nFailed == 0 and 0 or 1)
