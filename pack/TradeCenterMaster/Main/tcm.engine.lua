-----------------------------------------------------------------------
--  TCM.Engine: Trade Center Master's listing engine (spec 7; release 1
--  plan T4, T5). Written new; PZ2QoL's lister (d9e56bf) is the reference
--  for the game facts only (plan 3.9, 5.2).
--
--  One run at a time, one animal at a time, inside Animal Storage. It
--  runs from the storage mode's Advance (a BEAST hook), talks to the hub
--  page (onPage), hears server refusals through BEAST (E7) and waits
--  BEAST's global action pause between actions that reach the server.
--
--  The page has to help: in game, Lua never sees the storage selection
--  (2026-10-17), so the page reports the selection, what the game allows
--  for it, the price limits and the storage row count, every 100 ms while
--  the engine watches a row (TCM_EngineWatch -> TCM_EngineSeen;
--  js/mods/tcm/engine.js).
--
--  Jobs: list, check (T4); quicktrade, release, rehome, unlist (T5); buy
--  (T12, below). A list job may carry "onrefused=quicktrade|release" (If
--  refused, spec 5.2). Per animal:
--    wait     the server idle (no database operation, no request after
--             2 s, not connecting, not loading) and no quiet window; after
--             a timeout, idle 3 s in a row; busy for 10 s: "busy"
--    find     the row at its key still shows the animal the page saw (its
--             fingerprint); listed (unlist: not listed), moving; list and
--             a list also skips pregnant, elderly past breeding (infertile),
--             juvenile; a check asks the game about them (S32)
--    clear    clear the selection; wait until the page shows none, 1 s at most
--    select   select the row by its id; wait for a fresh page report of it
--             (0.6 s at most old): selected, and what the job needs known
--             (list, check: tradeAllowed, the limits when allowed; a quick
--             action: its own flag; unlist: the selection only); 5 s:
--             "unselectable"
--    settle   0.6 s, then the report again; one equal to what the game
--             showed before the select is taken only 1.5 s after it, and a
--             quick action never takes it (unless the clear showed none)
--    check:   the verdict recorded, "checked"
--    list:    not allowed: "untradeable"; the job's price held to the
--             game's limits; no price (0, under 1): "noprice"
--    quick:   Rehome offered (quick trade, release): "rehome"; release of
--             an animal bought for cash, or the action not allowed now:
--             "notallowed"; else queued (step queue, the same checks as
--             send) and "pending": nothing is sent per animal
--    send     busy (requests ignored after 2 s), the row, the selection
--             and the data again (a change: settle again, at most 3 times),
--             then StorageUIStartAnimalAuction(key, price, hours)
--    confirm  every 0.25 s: the row (found again if its key moved) shows a
--             timer: "listed". A refusal is a server error for request
--             type 42: a named one refuses at once, an unnamed or Unknown
--             one after 3 s, DidNotGetResponse times out 8 s after it; no
--             answer in 30 s: "timeout". With If refused, a refusal (or
--             "untradeable" with the quick action allowed) sends the same
--             animal again, after the pause, as that quick action
--    unlist   the row still listed, then the game's Cancel,
--             StorageUICancelAnimalAuction() (it acts on the selection);
--             off the market when its row shows no timer on two reads in a
--             row, 0.25 s apart, the first 1 s after the call; gone twice:
--             "gone"; 30 s, or 5 s after a server error: "timeout"
--    pause    BEAST's action pause after an animal that reached the
--             server, a call that raised included; 0.15 s after a check. A
--             check run's end clears the selection, and again 0.5 s later
--  The quick calls (spec 3.11, 3.12): once every animal is checked, up to
--  40 keys a call, the selection cleared first; then no read until the
--  page shows the list not loading and its row count unchanged for 1.5 s
--  once every row has left, or 5 s while some remain, 1 s after the call
--  at the soonest; then one read of the list decides each: gone (rows
--  showing it one fewer, the list exactly that many shorter), or still
--  there: "unconfirmed" and the run stops. Not settled in 30 s: nothing
--  read, "unconfirmed". A quick run stops on anything unexpected: these
--  actions can't be undone; only "notallowed", "rehome" and "nopage" (not
--  twice in a row) skip and go on.
--  Buy (spec 6.5; plan deviation 30): one market listing, while Refresh
--  prices' Market session (TCM.MarketPeek) shows the page the page found
--  it on: the job's key is the listing's row there, its print and price
--  the listing's. wait, then
--    bfind    the row still shows the listing (print and asking price) and
--             isn't adopted; select it as the game's Market does,
--             MarketUISelectItem(the row's id)
--    bselect  a fresh page report since the select (TCM_EngineWatch on
--             "market:<key>") of it selected, with the game's market
--             actions filled (adoptAllowed told), then 0.6 s and a report
--             again. None in 10 s: "noanswer", nothing sent. Then the
--             game's own gate (AnimalMarketInfoPanel.js): adopted,
--             unresearched, expired, adoptAllowed false, can't afford the
--             live price: skipped, with the game's reason
--    bbuy     idle, the row and the report again, then MarketUIBuyAnimal
--             with the game's selected id, as its Adopt sends it; sent once
--    bconfirm every 0.25 s: the row shows adopted: "bought". A server
--             error shortens the wait to 5 s: "refused"; 30 s: "timeout"
--  Never a price the job didn't give: no fall-back to the game's default
--  (spec 3.8). Started only by the page's Start; ended by Stop (after a
--  quick call already made), by Animal Storage opening or closing
--  ("closed": row keys mean nothing outside it), or when every animal is
--  done. Franchise only, but for check. Quick, unlist and If refused runs
--  take only the reports of the page that started them.
--
--  Crash guards (spec 7.3, plan deviation 9): row keys are positions the
--  game reassigns when it rebuilds the list (pz2qol.lister.lua:8-12). The
--  engine reads single rows by key; it reads the list as a table only
--  just before a quick call, once after the page shows its rebuild over,
--  and to find an animal whose key moved. No read while the game reports
--  the list loading, within 1 s of the engine's own quick call or Cancel,
--  or within 10 s of the game's own quick trade, release or rehome.
--
--  State lives in the global TCMState (BEAST spec 2.46).
-----------------------------------------------------------------------
local global       = _G
local api          = global.api
local pcall        = global.pcall
local type         = global.type
local tostring     = global.tostring
local tonumber     = global.tonumber
local ipairs       = global.ipairs
local pairs        = global.pairs
local next         = global.next
local setmetatable = global.setmetatable
local getmetatable = global.getmetatable
local string       = global.string
local table        = global.table
local math         = global.math

local Engine = module(...)

-- PZ2QoL's timings, the reference's facts (pz2qol.lister.lua:61-85 at d9e56bf; seconds). SETTLE holds a list and the
-- quick actions only: a check takes the data at once, with ACCEPT_SAME only after a clear that never showed empty
-- (tSteps.select; S31, BEAST#91 3.1)
local T = {
	BUSY_LIMIT = 10, REQUESTS_GRACE = 2, QUIET_AFTER_TIMEOUT = 3,
	CLEAR_WAIT = 1, SELECT_LIMIT = 5, SETTLE = 0.6, ACCEPT_SAME = 1.5, REPORT_FRESH = 0.6, RESETTLES = 3,
	CONFIRM_POLL = 0.25, CONFIRM_TIMEOUT = 30, LATE_CONFIRM = 8, REFUSE_GRACE = 3,
	CHECK_PACE = 0.15, CHECK_CLEAR_AGAIN = 0.5, WATCH_RESEND = 1, STATE_EVERY = 1,
	REMOVE_QUIET = 1,        -- after the engine's own quick call or Cancel: no read (the first look, :98-102, :131)
	GAME_REMOVE_QUIET = 10,  -- after the game's own quick trade, release and Rehome
	BATCH_MAX = 40, BATCH_SETTLE = 1.5, BATCH_QUIET = 5, BATCH_TIMEOUT = 30, -- the quick calls (:104-115)
	UNLIST_TIMEOUT = 30, UNLIST_ERR_WAIT = 5, -- Cancel (:130-132)
	QUICK_MISS_STOP = 2,     -- animals in a row without a fresh page report that stop a quick run (:103)
	BUY_ANSWER = 10,         -- for the game's market actions to fill after a select (spec 6.5 step 2)
}
Engine.T = T
Engine.LISTING_REQUEST = 42
Engine.STORAGE_MODE = "StartScreen.Globe.AnimalStorageHubMode"

local MODES = { list = true, check = true, quicktrade = true, release = true, rehome = true, unlist = true, buy = true }
-- the quick actions: the game's call (as its own handlers pass it a key list), the report's flag,
-- reason and price, the status when it's done (pz2qol.lister.lua:94-97; the game's OnRehomeAnimals)
local QUICK = {
	quicktrade = { sNative = "StorageUIQuickTradeAnimals", sFlag = "bQuickTrade", sWhy = "sQuickTradeWhy", sPrice = "nQuickTradePrice", sDone = "traded" },
	release = { sNative = "StorageUIReleaseAnimalsToWild", sFlag = "bQuickRelease", sWhy = "sQuickReleaseWhy", sPrice = "nQuickReleasePrice", sDone = "released" },
	rehome = { sNative = "StorageUIRehomeAnimals", sFlag = "bRehome", sDone = "rehomed" },
}
Engine.QUICK = QUICK
local CANCEL = "StorageUICancelAnimalAuction"
-- the game's Market calls (startscreen.globe.animalmarkethubmode.lua:274-281): select a row, adopt the selected one
local BUY = { "MarketUISelectItem", "MarketUIBuyAnimal" }
local LIST = { "hubAnimalsData", "animalStorageData", "list" }
local GENES = { "size", "longevity", "fertility", "immunity" }
-- the fingerprint's separator: byte 31, the unit separator. Player names carry "|"
-- ("[STRING_LITERAL:Value=|Zeinab|]", S26a 4.2), which split such a name into more fields. A
-- byte 31 in a field becomes a space, as on the page (engine.js PRINT_SEP)
local PRINT_SEP = "\31"
Engine.PRINT_SEP = PRINT_SEP
local function printField(s)
	return (string.gsub(s, PRINT_SEP, " "))
end

local S = global.TCMState
if type(S) ~= "table" then
	S = {}
	global.TCMState = S
end
if type(S.tEngine) ~= "table" then
	S.tEngine = { oStorage = nil, oView = nil, tAttached = setmetatable({}, { __mode = "k" }), tRun = nil, nRuns = 0,
		nWatches = 0, nQuietUntil = 0, bNeedQuiet = false, nCheckClearAt = nil, nLastServer = nil, handle = nil }
end
local E = S.tEngine

-----------------------------------------------------------------------
-- Small helpers
-----------------------------------------------------------------------
local function now()
	local bOk, n = pcall(function()
		return api.time.PerformanceTimeToMilliseconds(api.time.GetPerformanceTimer()) / 1000
	end)
	return (bOk and type(n) == "number") and n or 0
end

-- no row read now: within 1 s of the engine's own row-removing call (T5), or 10 s of the game's (plan deviation 9)
local function quiet()
	return now() < E.nQuietUntil
end

local Log = nil
local function log(sLevel, sText)
	if Log == nil then
		local bOk, t = pcall(global.require, "BEAST.Log")
		Log = (bOk and type(t) == "table") and t or false
	end
	if Log then
		pcall(Log.Append, sLevel, "TradeCenterMaster", sText)
	end
end

-- a number as text, whole numbers without ".0" (the game's numbers may be floats)
local function numText(v)
	if type(v) ~= "number" or v ~= v then
		return ""
	end
	if v == math.floor(v) and math.abs(v) < 2 ^ 53 then
		return string.format("%d", v)
	end
	return tostring(v)
end

local function decode(s)
	return (string.gsub(s, "%%(%x%x)", function(h) return string.char(tonumber(h, 16)) end))
end

local function split(s, sSep)
	local t = {}
	local nStart = 1
	while true do
		local i = string.find(s, sSep, nStart, true)
		if i == nil then
			t[#t + 1] = string.sub(s, nStart)
			return t
		end
		t[#t + 1] = string.sub(s, nStart, i - 1)
		nStart = i + #sSep
	end
end

-- JSON for the page (Lua has no decoder; the page sends plain text)
local ARRAY = {}
local NULL = {}
local function array(t)
	return setmetatable(t or {}, ARRAY)
end
Engine.NULL = NULL

local function json(v)
	local sType = type(v)
	if v == nil or v == NULL then
		return "null"
	elseif sType == "boolean" then
		return v and "true" or "false"
	elseif sType == "number" then
		if v ~= v or v == math.huge or v == -math.huge then
			return "null"
		end
		return numText(v)
	elseif sType == "string" then
		return '"' .. string.gsub(v, '[%c"\\]', function(c)
			local tMap = { ['"'] = '\\"', ['\\'] = '\\\\', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
			return tMap[c] or string.format("\\u%04x", string.byte(c))
		end) .. '"'
	elseif sType == "table" then
		local tParts = {}
		if getmetatable(v) == ARRAY then
			for i = 1, #v do
				tParts[i] = json(v[i])
			end
			return "[" .. table.concat(tParts, ",") .. "]"
		end
		local tKeys = {}
		for k in pairs(v) do
			tKeys[#tKeys + 1] = tostring(k)
		end
		table.sort(tKeys)
		for _, k in ipairs(tKeys) do
			tParts[#tParts + 1] = json(k) .. ":" .. json(v[k])
		end
		return "{" .. table.concat(tParts, ",") .. "}"
	end
	return "null"
end
Engine.Json = json

-----------------------------------------------------------------------
-- The game: its DataStore (single values; the list as a table only as the
-- crash guards allow), its storage calls and the franchise API
-----------------------------------------------------------------------
local function context(tPath)
	local bOk, c = pcall(api.ui2.GetNoCreateDataStoreContext, table.unpack(tPath))
	if bOk and c ~= nil then
		return c
	end
	local bRoot, cRoot = pcall(api.ui2.GetNoCreateDataStoreContext, tPath[1])
	if not bRoot or cRoot == nil then
		return nil
	end
	c = cRoot
	for i = 2, #tPath do
		local bStep, cNext = pcall(api.ui2.GetNoCreateDataStoreContext, c, tPath[i])
		if not bStep or cNext == nil then
			return nil
		end
		c = cNext
	end
	return c
end

local function value(tPath, sField)
	local c = context(tPath)
	if c == nil then
		return nil
	end
	local bOk, v = pcall(api.ui2.GetDataStoreElement, c, sField)
	return bOk and v or nil
end

local function rowPath(sKey, ...)
	local t = { "hubAnimalsData", "animalStorageData", "list", sKey }
	for _, s in ipairs({ ... }) do
		t[#t + 1] = s
	end
	return t
end

-- a row of the Market's list on show (Buy)
local function marketPath(sKey, ...)
	local t = { "hubAnimalsData", "animalMarketData", "list", sKey }
	for _, s in ipairs({ ... }) do
		t[#t + 1] = s
	end
	return t
end

-- the row's fingerprint, as the page builds it (engine.js fingerprint): species, name, sex,
-- maturity, medal, colour morph, the four genes x 10,000; nil when the row isn't there. fnPath:
-- the list's row path, storage's when left out
local function rowPrint(sKey, fnPath)
	fnPath = fnPath or rowPath
	if context(fnPath(sKey)) == nil then
		return nil
	end
	local function field(s)
		local v = value(fnPath(sKey), s)
		if type(v) == "number" then
			return numText(v)
		end
		return v == nil and "" or printField(tostring(v))
	end
	local tParts = { field("species"), field("name"), field("gender"), field("maturity"), field("ratings"), field("colormorphLabel") }
	for _, g in ipairs(GENES) do
		local v = value(fnPath(sKey, "genetics", g), "value")
		tParts[#tParts + 1] = type(v) == "number" and numText(math.floor(v * 10000 + 0.5)) or ""
	end
	return table.concat(tParts, PRINT_SEP)
end
Engine.RowPrint = rowPrint

-- the same animal: the six text fields equal, each gene within one step. The game's Lua numbers are
-- 32-bit floats (BEAST spec 2.73), the page's doubles, so x 10,000 can round one apart at an edge
local function samePrint(sA, sB)
	if sA == sB then
		return true
	end
	if type(sA) ~= "string" or type(sB) ~= "string" then
		return false
	end
	local tA, tB = split(sA, PRINT_SEP), split(sB, PRINT_SEP)
	if #tA ~= 10 or #tB ~= 10 then
		return false
	end
	for i = 1, 6 do
		if tA[i] ~= tB[i] then
			return false
		end
	end
	for i = 7, 10 do
		local nA, nB = tonumber(tA[i]), tonumber(tB[i])
		if tA[i] ~= tB[i] and (nA == nil or nB == nil or math.abs(nA - nB) > 1) then
			return false
		end
	end
	return true
end
Engine.SamePrint = samePrint

local function franchise()
	local oMode = E.oStorage
	local bOk, t = pcall(function() return oMode.tWorldAPIs.franchise end)
	if bOk and type(t) == "table" then
		return t
	end
	return nil
end

-- true / false, or nil when the game doesn't say
local function online()
	local f = franchise()
	if f == nil then
		return nil
	end
	local bOk, sType = pcall(f.GetPlanetHubType, f)
	if not bOk or sType == nil or f.PlanetHubType_FranchiseOnline == nil then
		return nil
	end
	return sType == f.PlanetHubType_FranchiseOnline
end

local function planetHub(sName)
	local bOk, fn = pcall(function() return api.planetHub[sName] end)
	return (bOk and type(fn) == "function") and fn or nil
end

local REQUIRED = { "StorageUISelectItem", "StorageUIClearSelectedItems", "StorageUIStartAnimalAuction" }

-- the game calls a job needs that this game lacks (without a job: what every run needs)
local function missing(tJob)
	local t = array()
	local tNeed, tUi = {}, { "GetNoCreateDataStoreContext", "GetDataStoreElement" }
	for _, s in ipairs(REQUIRED) do
		tNeed[#tNeed + 1] = s
	end
	local sQuick = tJob and (QUICK[tJob.sMode] and tJob.sMode or tJob.sOnRefused)
	if sQuick ~= nil then
		tNeed[#tNeed + 1] = QUICK[sQuick].sNative
		tUi[#tUi + 1] = "GetDataStoreContextAsTable"
	end
	if tJob and tJob.sMode == "unlist" then
		tNeed[#tNeed + 1] = CANCEL
	end
	if tJob and tJob.sMode == "buy" then
		for _, s in ipairs(BUY) do
			tNeed[#tNeed + 1] = s
		end
	end
	for _, s in ipairs(tNeed) do
		if planetHub(s) == nil then
			t[#t + 1] = "api.planetHub." .. s
		end
	end
	for _, s in ipairs(tUi) do
		local bOk, fn = pcall(function() return api.ui2[s] end)
		if not bOk or type(fn) ~= "function" then
			t[#t + 1] = "api.ui2." .. s
		end
	end
	return t
end

-----------------------------------------------------------------------
-- The page: the hub view, its events, its reports
-----------------------------------------------------------------------
local function send(sEvent, ...)
	local oView = E.oView
	if oView == nil then
		return false
	end
	local bOk = pcall(oView.TriggerEventAtNextAdvance, oView, sEvent, ...)
	return bOk
end

local function fresh(tSeen, nSince)
	return tSeen ~= nil and tSeen.nAt >= (nSince or 0) and now() - tSeen.nAt <= T.REPORT_FRESH
end

local function flag(s)
	if s == "1" then
		return true
	elseif s == "0" then
		return false
	end
	return nil
end

local function numberOr(s)
	if s == nil or s == "" or s == "-" then
		return nil
	end
	return tonumber(s)
end

-- a page report (engine.js reportText), nil when it isn't one. Fields, split on |, text ones
-- percent-encoded: 1 tcm1, 2 key, 3 selection (keys by commas, ? unreadable), 4 trade allowed,
-- 5 limits (price min,max,default,hours min,max,default), 6 trade reason, 7-9 quick trade (flag,
-- reason, value), 10-12 quick release (flag, reason, value), 13 rehome, 14 quick prices (trade,
-- release), 15 network (connecting,loading), 16 page id, 17 storage rows. Flags 1, 0 or -.
local function parseSeen(sText)
	if type(sText) ~= "string" then
		return nil
	end
	local t = split(sText, "|")
	if t[1] ~= "tcm1" or #t < 16 then
		return nil
	end
	local tSel = nil
	if t[3] ~= "?" then
		tSel = {}
		for _, s in ipairs(t[3] == "" and {} or split(t[3], ",")) do
			tSel[#tSel + 1] = s
		end
	end
	local tLim = split(t[5], ",")
	local tPrices = split(t[14], ",")
	local tNet = split(t[15], ",")
	return {
		sKey = t[2], tSel = tSel, bTrade = flag(t[4]),
		tLimits = { nPriceMin = numberOr(tLim[1]), nPriceMax = numberOr(tLim[2]), nPriceDefault = numberOr(tLim[3]),
			nHoursMin = numberOr(tLim[4]), nHoursMax = numberOr(tLim[5]), nHoursDefault = numberOr(tLim[6]) },
		sTradeWhy = decode(t[6]),
		bQuickTrade = flag(t[7]), sQuickTradeWhy = decode(t[8]), sQuickTradeValue = decode(t[9]),
		bQuickRelease = flag(t[10]), sQuickReleaseWhy = decode(t[11]), sQuickReleaseValue = decode(t[12]),
		bRehome = flag(t[13]), nQuickTradePrice = numberOr(tPrices[1]), nQuickReleasePrice = numberOr(tPrices[2]),
		bConnecting = flag(tNet[1]), bLoading = flag(tNet[2]), sPage = t[16], nRows = numberOr(t[17]),
		-- what the game showed, for telling a new selection's data from the last one's
		sPrint = table.concat({ t[4], t[5], t[6], t[7], t[9], t[10], t[12], t[13], t[14] }, "|"),
	}
end
Engine.ParseSeen = parseSeen

-- a page report on a watched Market row (engine.js marketReportText), nil when it isn't one. Fields,
-- split on |: 1 tcm1m, 2 key, 3 the game's selected id (percent-encoded), 4 adoptAllowed, 5 researched,
-- 6 adopted, 7 time left (s), 8 asking price, 9 a CC listing, 10 affordable at that price, 11 the
-- accreditation rank it needs, 12 network (connecting,loading), 13 page id. Flags 1, 0 or -.
local function parseMarketSeen(sText)
	if type(sText) ~= "string" then
		return nil
	end
	local t = split(sText, "|")
	if t[1] ~= "tcm1m" or #t < 13 then
		return nil
	end
	local tNet = split(t[12], ",")
	return {
		bMarket = true, sKey = t[2], sSelected = decode(t[3]), bAdoptAllowed = flag(t[4]), bResearched = flag(t[5]),
		bAdopted = flag(t[6]), nTimer = numberOr(t[7]), nPrice = numberOr(t[8]), bCC = flag(t[9]), bAfford = flag(t[10]),
		nRank = numberOr(t[11]), bConnecting = flag(tNet[1]), bLoading = flag(tNet[2]), sPage = t[13],
		-- what the gate decided on, the countdown left out: a change before the buy means the game's answer moved
		sGate = table.concat({ t[3], t[4], t[5], t[6], t[8], t[9], t[10] }, "|"),
	}
end
Engine.ParseMarketSeen = parseMarketSeen

local function watch(sKey)
	local tRun = E.tRun
	if tRun == nil then
		return
	end
	E.nWatches = E.nWatches + 1
	tRun.sWatch = "w" .. tRun.nId .. "_" .. E.nWatches
	tRun.sWatchKey = sKey or ""
	tRun.nWatchSent = now()
	send("TCM_EngineWatch", sKey and tRun.sWatch or "", sKey or "")
end

-----------------------------------------------------------------------
-- The storage list as a table: keys are positions the game reassigns on
-- a rebuild (pz2qol.lister.lua:8-12); read only as the guards allow
-----------------------------------------------------------------------
-- a row of the list table's fingerprint, as rowPrint reads it
local function printOf(tRow)
	if type(tRow) ~= "table" then
		return nil
	end
	local function field(v)
		if type(v) == "number" then
			return numText(v)
		end
		return v == nil and "" or printField(tostring(v))
	end
	local tParts = { field(tRow.species), field(tRow.name), field(tRow.gender), field(tRow.maturity), field(tRow.ratings), field(tRow.colormorphLabel) }
	local tG = tRow.genetics
	for _, g in ipairs(GENES) do
		local v = type(tG) == "table" and tG[g] or nil
		if type(v) == "table" then
			v = v.value
		end
		tParts[#tParts + 1] = type(v) == "number" and numText(math.floor(v * 10000 + 0.5)) or ""
	end
	return table.concat(tParts, PRINT_SEP)
end
Engine.PrintOf = printOf

local function rowCount(tList)
	local n = 0
	for k, tRow in pairs(tList) do
		if type(k) == "string" and type(tRow) == "table" then
			n = n + 1
		end
	end
	return n
end

-- a fingerprint's six text fields: rows are grouped by them, so finding an animal compares only its group
local HEAD = "^([^\31]*\31[^\31]*\31[^\31]*\31[^\31]*\31[^\31]*\31[^\31]*)"
local function headOf(sPrint)
	return string.match(sPrint or "", HEAD)
end

-- the list's rows grouped by their text fields, built once per list read (weak: dropped with the list)
local tIndexes = setmetatable({}, { __mode = "k" })
local function indexOf(tList)
	local tIndex = tIndexes[tList]
	if tIndex == nil then
		tIndex = {}
		for k, tRow in pairs(tList) do
			if type(k) == "string" and type(tRow) == "table" then
				local sPrint = printOf(tRow)
				local sHead = headOf(sPrint)
				if sHead ~= nil then
					local tGroup = tIndex[sHead] or {}
					tGroup[#tGroup + 1] = { sKey = k, sPrint = sPrint }
					tIndex[sHead] = tGroup
				end
			end
		end
		tIndexes[tList] = tIndex
	end
	return tIndex
end

-- the one key whose row shows this animal (else nil), and how many rows show it
local function matches(tList, sPrint)
	local n, sOnly = 0, nil
	for _, t in ipairs(indexOf(tList)[headOf(sPrint) or ""] or {}) do
		if samePrint(t.sPrint, sPrint) then
			n = n + 1
			sOnly = t.sKey
		end
	end
	return n == 1 and sOnly or nil, n
end
Engine.Matches = matches

-- the game says the list is loading: the page's fresh report first, else Lua's read
local function listLoading()
	local tRun = E.tRun
	local tSeen = tRun and tRun.tSeen
	if fresh(tSeen) then
		return tSeen.bLoading == true
	end
	return value({ "hubAnimalsData", "network" }, "loadingItems") == true
end

-- the list, key -> row; nil and "wait" while loading or in a quiet window, "unreadable" else
local function readList()
	if quiet() or listLoading() then
		return nil, "wait"
	end
	local c = context(LIST)
	if c == nil then
		return nil, "unreadable"
	end
	local bOk, t = pcall(api.ui2.GetDataStoreContextAsTable, c)
	if not bOk or type(t) ~= "table" then
		return nil, "unreadable"
	end
	return t
end

-- the animal's key now: its key while that row still shows it; else, with bList, the one row of a
-- list read now that shows it (its key updated). nil and why: "moved", "wait", "unreadable",
-- "gone" (no row shows it) or "ambiguous"
local function locate(tItem, bList)
	if samePrint(rowPrint(tItem.sKey), tItem.sPrint) then
		return tItem.sKey
	end
	if not bList then
		return nil, "moved"
	end
	local tList, sWhy = readList()
	if tList == nil then
		return nil, sWhy
	end
	local sKey, n = matches(tList, tItem.sPrint)
	if sKey ~= nil then
		tItem.sKey = sKey
		return sKey
	end
	return nil, n == 0 and "gone" or "ambiguous"
end

-----------------------------------------------------------------------
-- The job (engine.js encodeJob)
-----------------------------------------------------------------------
--   tcm1 <mode>[ onrefused=quicktrade|release]   (the option for list only)
--   <key> <fingerprint%> <price|-> <hours: max|default|number>   (quick and unlist: "- max"; buy: one
--   line, the Market row's key, the listing's print and asking price, "max")
local function parseJob(sJob)
	if type(sJob) ~= "string" then
		return nil, "no job"
	end
	local tLines = {}
	for sLine in string.gmatch(sJob, "[^\n]+") do
		sLine = string.match(sLine, "^%s*(.-)%s*$")
		if sLine ~= "" then
			tLines[#tLines + 1] = sLine
		end
	end
	local sMode, sOpts = nil, nil
	if tLines[1] ~= nil then
		sMode, sOpts = string.match(tLines[1], "^tcm1%s+(%a+)(.*)$")
	end
	if sMode == nil then
		return nil, "not a TCM job"
	end
	if not MODES[sMode] then
		return nil, "a mode this engine doesn't run: " .. sMode
	end
	local sOnRefused = nil
	for sOpt in string.gmatch(sOpts, "%S+") do
		local sValue = string.match(sOpt, "^onrefused=(%a+)$")
		if sMode == "list" and (sValue == "quicktrade" or sValue == "release") and sOnRefused == nil then
			sOnRefused = sValue
		else
			return nil, "an option this engine doesn't take: " .. sOpt
		end
	end
	local tItems, tSeen = {}, {}
	for i = 2, #tLines do
		local sKey, sPrint, sPrice, sHours = string.match(tLines[i], "^([%w_]+)%s+(%S+)%s+(%S+)%s+(%S+)$")
		if sKey == nil then
			return nil, "line " .. i .. " isn't <key> <fingerprint> <price> <hours>"
		end
		local nPrice = nil
		if sPrice ~= "-" then
			nPrice = tonumber(sPrice)
			if nPrice == nil then
				return nil, "line " .. i .. ": the price isn't a number"
			end
		end
		if sHours ~= "max" and sHours ~= "default" and tonumber(sHours) == nil then
			return nil, "line " .. i .. ": hours must be max, default or a number"
		end
		if not tSeen[sKey] then
			tSeen[sKey] = true
			tItems[#tItems + 1] = { sKey = sKey, sPrint = decode(sPrint), nPrice = nPrice, sHours = sHours }
		end
	end
	if #tItems == 0 then
		return nil, "no animals"
	end
	-- a buy is one listing at its asking price: never two in one run
	if sMode == "buy" then
		if #tLines ~= 2 or tItems[1].nPrice == nil or tItems[1].nPrice <= 0 then
			return nil, "a buy takes one listing and its price"
		end
		-- the asking price the row must show; the result's price is the live one, told once the game selected it
		tItems[1].nAsk = math.floor(tItems[1].nPrice + 0.5)
		tItems[1].nPrice = nil
	end
	return { sMode = sMode, tItems = tItems, sOnRefused = sOnRefused }
end
Engine.ParseJob = parseJob

-----------------------------------------------------------------------
-- The run's state, for the page
-----------------------------------------------------------------------
local function verdictJson(v)
	if v == nil then
		return NULL
	end
	return {
		trade = v.bTrade, quickTrade = v.bQuickTrade, quickRelease = v.bQuickRelease, rehome = v.bRehome,
		tradeWhy = v.sTradeWhy, quickTradeWhy = v.sQuickTradeWhy, quickReleaseWhy = v.sQuickReleaseWhy,
		quickTradeValue = v.sQuickTradeValue, quickReleaseValue = v.sQuickReleaseValue,
		quickTradePrice = v.nQuickTradePrice, quickReleasePrice = v.nQuickReleasePrice,
		-- the game's listing price limits for the animal: the desk marks a price over the cap (UI list item 51)
		priceMin = v.tLimits and v.tLimits.nPriceMin or nil, priceMax = v.tLimits and v.tLimits.nPriceMax or nil,
	}
end

local function stateJson(tRun, bRefused)
	local tResults = array()
	for i, r in ipairs(tRun.tResults) do
		tResults[i] = { key = r.sKey, status = r.sStatus, kind = r.sKind, price = r.nPrice, hours = r.nHours,
			capped = r.sCapped, detail = r.sDetail, quick = r.sQuick, quickPrice = r.nQuickPrice,
			listRefused = r.sListRefused, verdict = verdictJson(r.tVerdict) }
	end
	return json({
		run = tRun.nId, req = tRun.sReq, phase = tRun.sPhase, mode = tRun.sMode, onRefused = tRun.sOnRefused, refused = bRefused == true,
		total = #tRun.tItems, index = tRun.nIndex, step = tRun.sPhase == "running" and tRun.sStep or "",
		waited = math.floor(now() - (tRun.nStepAt or now())), paceMs = math.floor(Engine.PaceSeconds(tRun) * 1000),
		message = tRun.sMessage or "", results = tResults,
	})
end

local function emit()
	local tRun = E.tRun
	if tRun ~= nil then
		tRun.bDirty = false
		tRun.nEmitted = now()
		send("TCM_EngineState", stateJson(tRun))
	end
end

-----------------------------------------------------------------------
-- Runs
-----------------------------------------------------------------------
-- seconds between animals: BEAST's action pause (never under 1), 0.15 for a check
Engine.PaceSeconds = function(tRun)
	if tRun ~= nil and tRun.sMode == "check" then
		return T.CHECK_PACE
	end
	local n = nil
	if E.handle ~= nil and E.handle.beastSettings ~= nil then
		local bOk, v = pcall(E.handle.beastSettings.Get, "actionPause")
		n = bOk and tonumber(v) or nil
	end
	return math.max(1, n or 1.5)
end

local function step(tRun, sStep)
	if tRun.sStep ~= sStep then
		tRun.sStep = sStep
		tRun.nStepAt = now()
		tRun.bDirty = true
	end
end

-- the quick action this animal takes: the run's, or If refused's after its listing was refused; else nil
local function quickOf(tRun, tItem)
	if tItem ~= nil and tItem.sQuick ~= nil then
		return tItem.sQuick
	end
	return QUICK[tRun.sMode] ~= nil and tRun.sMode or nil
end

-- the row shows a timer; with bList the animal is found again if its key moved
Engine.IsListed = function(tItem, bList)
	local sKey = locate(tItem, bList)
	if sKey == nil then
		return false
	end
	local nTimer = value(rowPath(sKey), "auctionTimerSeconds")
	return type(nTimer) == "number" and nTimer > 0
end

local function finish(tRun, sPhase, sMessage)
	tRun.sPhase = sPhase
	tRun.sMessage = sMessage or tRun.sMessage
	local tItem = tRun.tItems[tRun.nIndex]
	-- something sent and cut off here (a listing in confirm, a Cancel, a quick call): the pause across runs
	-- counts from now, as the reference's end does (:1744, :1763, :1781; Lilith and Old Man on #13)
	if (tItem ~= nil and tItem.sStatus == "working" and tItem.bSent) or (tRun.tCall ~= nil and tRun.tCall.bSent) then
		E.nLastServer = now()
	end
	if tItem ~= nil and tItem.sStatus == "working" then
		if tItem.bSent then
			-- an answer may still come (late errors): the next action waits for a quiet server (Old Man on #12)
			E.bNeedQuiet = true
		end
		if tItem.bSent and tRun.sMode == "list" then
			-- one row read, never while the list loads or in a quiet window, and none when Animal Storage
			-- is closing or opening again: then it can't be told (Kitten on #13, Old Man on #12)
			if sPhase == "closed" or quiet() or listLoading() then
				tItem.sStatus, tItem.sKind, tItem.sDetail = "unconfirmed", "unconfirmed", "check storage"
			else
				tItem.sStatus = Engine.IsListed(tItem, false) and "listed" or "stopped"
			end
		elseif tItem.bSent and tRun.sMode == "buy" then
			-- an Adopt sent may still go through: the trade centre says
			tItem.sStatus, tItem.sKind, tItem.sDetail = "unconfirmed", "unconfirmed", "check the trade centre"
		elseif tItem.bSent then
			tItem.sStatus = "stopped"
		elseif tItem.bAfterRefusal then
			tItem.sStatus, tItem.sKind = "refused", "refused"
		else
			tItem.sStatus, tItem.sKind = "pending", nil
		end
	end
	-- a quick call made isn't read again (the game may still be rebuilding the list); one not made sent nothing
	local tCall = tRun.tCall
	for _, b in ipairs(tCall and tCall.tItems or {}) do
		local t = tRun.tItems[b.nIndex]
		if not b.bDone then
			if tCall.bSent then
				t.sStatus, t.sKind, t.sDetail = "unconfirmed", "unconfirmed", "check storage"
			elseif t.bAfterRefusal then
				t.sStatus, t.sKind = "refused", "refused"
			else
				t.sStatus, t.sKind = "pending", nil
			end
			b.bDone = true
		end
	end
	tRun.tCall = nil
	if tRun.sMode == "check" then
		pcall(planetHub("StorageUIClearSelectedItems") or function() end)
		-- once more a moment later: a select just made may still land after a Stop (reference :1801-1802)
		E.nCheckClearAt = now() + T.CHECK_CLEAR_AGAIN
	end
	watch(nil)
	emit()
	E.tRun = nil
	log("info", "run " .. tRun.nId .. " " .. sPhase .. (sMessage and (": " .. sMessage) or ""))
end

-- TEST ONLY (probe/value-calls) test 4: when does the engine write a selected storage animal's values? Lua reads the
-- game's own data (the Storage screen's actions, animalTradeListingData) right after StorageUISelectItem returns, in
-- the same call, and on each frame after, beside what the page reported
local function probeRead()
	local a = { "hubAnimalsData", "animalStorageData", "actions" }
	local l = { "animalTradeListingData" }
	local function v(t, s)
		local x = value(t, s)
		return type(x) == "number" and numText(x) or tostring(x)
	end
	return string.format("qt %s %s | qr %s %s | rehome %s | trade %s | min %s max %s | qtp %s qrp %s",
		v(a, "quickTradeAllowed"), v(a, "quickTradeValue"), v(a, "quickReleaseAllowed"), v(a, "quickReleaseValue"),
		v(a, "rehomeAllowed"), v(a, "tradeAllowed"), v(l, "tradePriceMin"), v(l, "tradePriceMax"),
		v(l, "quickTradePrice"), v(l, "quickReleasePrice"))
end
Engine.ProbeRead = probeRead

local function probeValues(tItem, tData)
	log("info", string.format("probe4 %s before select: %s", tItem.sKey, tostring(tItem.sProbePre)))
	log("info", string.format("probe4 %s same call: %s", tItem.sKey, tostring(tItem.sProbeSync)))
	for _, s in ipairs(tItem.tProbeTicks or {}) do
		log("info", string.format("probe4 %s frame +%s", tItem.sKey, s))
	end
	log("info", string.format("probe4 %s page: qt %s %s | qr %s %s | rehome %s | trade %s | min %s max %s | qtp %s qrp %s",
		tItem.sKey, tostring(tData.bQuickTrade), tostring(tData.sQuickTradeValue), tostring(tData.bQuickRelease),
		tostring(tData.sQuickReleaseValue), tostring(tData.bRehome), tostring(tData.bTrade),
		tostring(tData.tLimits.nPriceMin), tostring(tData.tLimits.nPriceMax),
		tostring(tData.nQuickTradePrice), tostring(tData.nQuickReleasePrice)))
	if true then
		return
	end
	local function show(v)
		if type(v) == "number" then
			return numText(v)
		end
		return type(v) .. ":" .. tostring(v)
	end
	local function try(o, sFn, ...)
		if o == nil or type(o[sFn]) ~= "function" then
			return "nofn"
		end
		local tR = { pcall(o[sFn], o, ...) }
		if not tR[1] then
			return "err:" .. tostring(tR[2])
		end
		local t = {}
		for i = 2, #tR do
			t[#t + 1] = show(tR[i])
		end
		return #t == 0 and "none" or table.concat(t, ",")
	end
	-- test 3 (test 2: the row's id field, "46", gave nil): the list key first, as the game's own Compare button sends
	-- it (AnimalStorageInfoPanel.js onSelectCompare: selectedAnimalIDs[0]), then the id field
	local fnIds = planetHub("StorageGetIDAndAIDType") or function() return nil end
	local sId, bIds, nID, nType = tItem.sKey, nil, nil, nil
	for _, v in ipairs({ tItem.sKey, tItem.sGameId }) do
		bIds, nID, nType = pcall(fnIds, v)
		log("info", string.format("probe %s StorageGetIDAndAIDType(%s %s) -> %s %s %s", tItem.sKey, type(v), tostring(v),
			tostring(bIds), show(nID), show(nType)))
		if bIds and nID ~= nil then
			sId = v
			break
		end
	end
	if not bIds or nID == nil then
		return
	end
	local bApis, tApis = pcall(function() return api.world.GetWorldAPIs() end)
	local oAnimals = bApis and type(tApis) == "table" and tApis.animals or nil
	local oPark = bApis and type(tApis) == "table" and tApis.park or nil
	-- test 2 (S37's crash: a listing id passed as an entity id): the id's kind as Compare Mates reads it
	-- (helpers.comparematesuiutils.lua:21-28: 0 entity, 1 listing, 2 GUID, ...), turned into a park entity only by
	-- the game's own lookups; the value calls run only on an entity a lookup gave back
	local nEntity, sHow = nil, "kind " .. show(nType) .. " not looked up"
	local function entityFrom(o, sFn)
		if o == nil or type(o[sFn]) ~= "function" then
			return nil, sFn .. " nofn"
		end
		local bOk, e = pcall(o[sFn], o, nID)
		if not bOk then
			return nil, sFn .. " err:" .. tostring(e)
		end
		return (type(e) == "number" and e ~= 0) and e or nil, sFn .. "=" .. show(e)
	end
	if nType == 0 then
		nEntity, sHow = nID, "kind 0 = entity"
	elseif nType == 2 then
		nEntity, sHow = entityFrom(oAnimals, "AnimalGUIDToEntityID")
	elseif nType == 1 then
		nEntity, sHow = entityFrom(oPark, "GetAnimalEntityFromListingID")
	end
	log("info", string.format("probe %s id %s -> %s kind %s: %s", tItem.sKey, tostring(sId), show(nID), show(nType), sHow))
	if nEntity == nil then
		return
	end
	local nStart = global.os and global.os.clock and global.os.clock() or 0
	local tOut = {}
	for _, sFn in ipairs({ "GetAnimalSellValue", "GetAnimalReleaseValue", "GetAnimalRehomeCost", "CanSellAnimal", "CanReleaseAnimal", "CanRehomeAnimal" }) do
		tOut[#tOut + 1] = sFn .. "=" .. try(oAnimals, sFn, nEntity)
	end
	local nMs = ((global.os and global.os.clock and global.os.clock() or 0) - nStart) * 1000
	log("info", string.format("probe %s entity %s: %s; check read: quick trade %s %s (%s), release %s %s (%s), rehome %s; %.3f ms",
		tItem.sKey, show(nEntity), table.concat(tOut, "; "),
		tostring(tData.bQuickTrade), tostring(tData.sQuickTradeValue), show(tData.nQuickTradePrice),
		tostring(tData.bQuickRelease), tostring(tData.sQuickReleaseValue), show(tData.nQuickReleasePrice),
		tostring(tData.bRehome), nMs))
end

-- the animal is done: a result, then the next (after the pause when it reached the server)
local function result(tRun, sStatus, sKind, sDetail)
	local tItem = tRun.tItems[tRun.nIndex]
	tItem.sStatus, tItem.sKind, tItem.sDetail = sStatus, sKind, sDetail
	tRun.bDirty = true
	-- an action that timed out may still be answered (late errors): the next waits for a quiet server
	if tItem.bSent and sStatus == "timeout" then
		E.bNeedQuiet = true
	end
	if tItem.bSent or tRun.sMode == "check" and tItem.bSelected then
		tRun.nPauseFrom = now()
		if tItem.bSent then
			E.nLastServer = tRun.nPauseFrom
		end
		step(tRun, "pause")
	else
		tRun.nPauseFrom = nil
		step(tRun, "next")
	end
end

-- what a quick action skips and goes on after (reference :1563-1567); anything else stops the run
local QUICK_SKIPS = { notallowed = true, rehome = true, nopage = true }

local function skip(tRun, sKind, sDetail)
	local tItem = tRun.tItems[tRun.nIndex]
	local sQuick = quickOf(tRun, tItem)
	if sQuick ~= nil then
		if sKind == "nopage" then
			tRun.nMiss = (tRun.nMiss or 0) + 1
		end
		local bStop = not QUICK_SKIPS[sKind] or (tRun.nMiss or 0) >= T.QUICK_MISS_STOP
		local sWhy = sDetail or sKind
		if tItem.bAfterRefusal then
			-- the listing stays refused, and nothing more is sent for it
			tItem.sStatus, tItem.sKind = "refused", "refused"
			tItem.sDetail = (tItem.sListRefused or "refused") .. "; not " .. QUICK[sQuick].sDone .. ": " .. sWhy
		else
			tItem.sStatus, tItem.sKind, tItem.sDetail = "skipped", sKind, sDetail
		end
		if bStop then
			-- these actions can't be undone: never go on after the unexpected
			finish(tRun, "stopped", "stopped: " .. sWhy .. "; nothing more sent")
			return
		end
		tRun.bDirty = true
		step(tRun, "next")
		return
	end
	result(tRun, "skipped", sKind, sDetail)
end

-- If refused (spec 5.2; reference :1588-1611): the listing's refusal is kept, and the same animal goes
-- again as the run's quick action after the pause, with every quick guard, then with the others at the end
local function refusedThenQuick(tRun, sDetail)
	local tItem = tRun.tItems[tRun.nIndex]
	if tRun.sOnRefused == nil or tItem.bAfterRefusal then
		result(tRun, "refused", "refused", sDetail)
		return
	end
	tItem.sListRefused = sDetail
	tItem.sQuick = tRun.sOnRefused
	tItem.bAfterRefusal = true
	tItem.bRequeue = true
	tItem.sStatus, tItem.sKind, tItem.sDetail = "working", nil, sDetail
	tItem.bSent, tItem.tError = false, nil
	tRun.nPauseFrom = now()
	E.nLastServer = tRun.nPauseFrom
	tRun.bDirty = true
	step(tRun, "pause")
end

-- why the server isn't idle now, or nil
local function busy(tRun)
	local f = franchise()
	if f ~= nil then
		local bOk, bDb = pcall(f.IsDatabaseOperationInProgress, f)
		if bOk and bDb == true then
			return "db"
		end
		if not tRun.bIgnoreRequests then
			local bReq, v = pcall(f.RequestsInProgress, f)
			if bReq and (v == true or (type(v) == "number" and v > 0) or (type(v) == "table" and next(v) ~= nil)) then
				return "requests"
			end
		end
	end
	local tSeen = tRun.tSeen
	if fresh(tSeen) then
		if tSeen.bConnecting then
			return "connecting"
		end
		if tSeen.bLoading then
			return "loading"
		end
	else
		if value({ "hubAnimalsData", "network" }, "connectingAction") == true then
			return "connecting"
		end
		if value({ "hubAnimalsData", "network" }, "loadingItems") == true then
			return "loading"
		end
	end
	return nil
end

-- why the server isn't idle for this step, with RequestsInProgress ignored once it has lasted 2 s
-- (it may stay on for background polls, reference :2563-2564)
local function busyFor(tRun, nSince)
	local sBusy = busy(tRun)
	if sBusy == "requests" and now() - nSince >= T.REQUESTS_GRACE then
		tRun.bIgnoreRequests = true
		sBusy = busy(tRun)
	end
	return sBusy
end

-- the job's price held to the game's limits: price, capped; nil when there is none (spec 3.8)
local function priceFor(nPrice, tLimits)
	if nPrice == nil or nPrice <= 0 then
		return nil
	end
	local n = math.floor(nPrice + 0.5)
	local sCapped = nil
	if tLimits.nPriceMin ~= nil and n < math.ceil(tLimits.nPriceMin) then
		n, sCapped = math.ceil(tLimits.nPriceMin), "min"
	end
	if tLimits.nPriceMax ~= nil and n > math.floor(tLimits.nPriceMax) then
		n, sCapped = math.floor(tLimits.nPriceMax), "max"
	end
	if n < 1 then
		return nil
	end
	return n, sCapped
end
Engine.PriceFor = priceFor

local function hoursFor(sHours, tLimits)
	local nMin, nMax, nDefault = tLimits.nHoursMin, tLimits.nHoursMax, tLimits.nHoursDefault
	local n
	if sHours == "max" then
		n = nMax or nDefault or nMin or 1
	elseif sHours == "default" then
		n = nDefault or nMax or nMin or 1
	else
		n = tonumber(sHours) or 1
		if nMin ~= nil then
			n = math.max(nMin, n)
		end
		if nMax ~= nil then
			n = math.min(nMax, n)
		end
	end
	return math.max(1, math.floor(n))
end
Engine.HoursFor = hoursFor

-- the page's report on the watched row: selection exactly this key, and what the job needs known
-- (list, check: tradeAllowed, the limits when allowed; a quick action: its own flag; unlist: nothing more)
local function selectionData(tRun, tItem)
	local tSeen = tRun.tSeen
	if not fresh(tSeen, tRun.nSelectAt) or tSeen.sKey ~= tItem.sKey or tRun.sSeenWatch ~= tRun.sWatch then
		return nil
	end
	if tSeen.tSel == nil or #tSeen.tSel ~= 1 or tSeen.tSel[1] ~= tItem.sKey then
		return nil
	end
	if tRun.sMode == "unlist" then
		return tSeen
	end
	local sQuick = quickOf(tRun, tItem)
	if sQuick ~= nil then
		return type(tSeen[QUICK[sQuick].sFlag]) == "boolean" and tSeen or nil
	end
	if tSeen.bTrade == nil then
		return nil
	end
	-- a check takes the data at once (tSteps.select), so it waits for every flag its verdict carries: PZ2QoL settled
	-- because "the native may write it in parts" (pz2qol.lister.lua nSettle), and a missing quick flag would read as
	-- the game's no (Lilith, Kitten on #42)
	if tRun.sMode == "check" and (type(tSeen.bQuickTrade) ~= "boolean" or type(tSeen.bQuickRelease) ~= "boolean") then
		return nil
	end
	local l = tSeen.tLimits
	if tSeen.bTrade and (l.nPriceMin == nil or l.nPriceMax == nil or (l.nHoursMax == nil and l.nHoursDefault == nil)) then
		return nil
	end
	return tSeen
end

-- a fresh report that came after this step began, of the watched row selected alone; nil and why
local function reportSince(tRun, tItem)
	local tSeen = tRun.tSeen
	if tSeen == nil or tRun.sSeenWatch ~= tRun.sWatch or not fresh(tSeen) or tSeen.nAt <= tRun.nStepAt then
		return nil, "nopage"
	end
	if tSeen.tSel == nil or #tSeen.tSel ~= 1 or tSeen.tSel[1] ~= tItem.sKey then
		return nil, "changed"
	end
	return tSeen
end

-- a quick call that won't be read: every animal of it gets this result, and the run stops
local function batchStop(tRun, bSent, sKind, sDetail)
	local tCall = tRun.tCall
	for _, b in ipairs(tCall and tCall.tItems or {}) do
		local t = tRun.tItems[b.nIndex]
		if bSent then
			t.sStatus, t.sKind, t.sDetail = "unconfirmed", sKind, sDetail
		elseif t.bAfterRefusal then
			t.sStatus, t.sKind = "refused", "refused"
			t.sDetail = (t.sListRefused or "refused") .. "; the quick action wasn't sent: " .. sDetail
		else
			t.sStatus, t.sKind, t.sDetail = "skipped", sKind, sDetail
		end
		b.bDone = true
	end
	if bSent then
		E.nLastServer = now()
	end
	finish(tRun, "stopped", "stopped: " .. sDetail)
end

local tSteps = {}

tSteps.next = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	-- an animal whose listing was refused goes again, as the If refused quick action
	if tItem == nil or not tItem.bRequeue then
		if tRun.nIndex <= #tRun.tItems then
			tRun.nIndex = tRun.nIndex + 1
		end
		tItem = tRun.tItems[tRun.nIndex]
	end
	if tItem == nil then
		if tRun.nBatchNext <= #tRun.tBatch then
			step(tRun, "batch")
			return true
		end
		finish(tRun, "done")
		return
	end
	tItem.bRequeue = nil
	tItem.sStatus = "working"
	tItem.nResettles = 0
	tRun.bIgnoreRequests = false
	tRun.nWaitFrom = now()
	tRun.nIdleSince = nil
	step(tRun, "wait")
	return true
end

tSteps.wait = function(tRun)
	local nNow = now()
	local sBusy = busyFor(tRun, tRun.nWaitFrom)
	if sBusy == nil and quiet() then
		sBusy = "quiet"
	end
	if sBusy ~= nil then
		tRun.nIdleSince = nil
		if nNow - tRun.nWaitFrom > T.BUSY_LIMIT then
			skip(tRun, "busy", sBusy)
		end
		return
	end
	-- after a timeout the server must stay idle 3 s in a row: a busy frame starts it again (reference :2244-2256)
	if E.bNeedQuiet then
		tRun.nIdleSince = tRun.nIdleSince or nNow
		if nNow - tRun.nIdleSince < T.QUIET_AFTER_TIMEOUT then
			return
		end
		E.bNeedQuiet = false
	end
	step(tRun, tRun.sMode == "buy" and "bfind" or "find")
	return true
end

tSteps.find = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	-- the guards again: find can start a frame of its own (at most 4 steps a frame), so wait's check
	-- may be a frame old; back to wait, which owns the 10 s limit (Kitten on #13)
	if quiet() or listLoading() then
		step(tRun, "wait")
		return
	end
	local sNow = rowPrint(tItem.sKey)
	if sNow == nil then
		skip(tRun, "gone")
		return
	end
	if not samePrint(sNow, tItem.sPrint) then
		skip(tRun, "changed")
		return
	end
	local r = rowPath(tItem.sKey)
	local nTimer = value(r, "auctionTimerSeconds")
	local bListed = type(nTimer) == "number" and nTimer > 0
	if tRun.sMode == "unlist" then
		if not bListed then
			skip(tRun, "notlisted")
			return
		end
	elseif bListed then
		skip(tRun, "listed")
		return
	end
	if value(r, "isMoving") == true then
		skip(tRun, "moving")
		return
	end
	-- a list only: the market takes none of these. A check asks the game about them too, as the desk's quick actions
	-- read its verdict, which take these (reference :2315-2317); skipped, they stayed "not checked" (S32)
	if tRun.sMode == "list" then
		if value(r, "isPregnant") == true then
			skip(tRun, "pregnant")
			return
		end
		local nMaturity = value(r, "maturity")
		if nMaturity == 6 then
			skip(tRun, "elderly")
			return
		elseif nMaturity == 0 then
			skip(tRun, "juvenile")
			return
		end
	end
	local fnClear = planetHub("StorageUIClearSelectedItems")
	pcall(fnClear)
	watch(tItem.sKey)
	tRun.nClearAt = now()
	step(tRun, "clear")
end

tSteps.clear = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	local tSeen = tRun.tSeen
	local bMine = fresh(tSeen, tRun.nClearAt) and tRun.sSeenWatch == tRun.sWatch
	local bEmpty = bMine and tSeen.tSel ~= nil and #tSeen.tSel == 0
	if not bEmpty and now() - tRun.nClearAt < T.CLEAR_WAIT then
		return
	end
	-- the row's id is a read: not while the list loads or in a quiet window
	if quiet() or listLoading() then
		if now() - tRun.nClearAt > T.BUSY_LIMIT then
			skip(tRun, "busy", "the list kept loading")
		end
		return
	end
	-- what the game showed before the select, to tell the new selection's data from it
	tRun.sBeforePrint = (tSeen ~= nil and tRun.sSeenWatch == tRun.sWatch) and tSeen.sPrint or nil
	tRun.bClearedEmpty = bMine and tSeen.bTrade == nil and tSeen.bQuickTrade == nil and tSeen.bQuickRelease == nil and tSeen.bRehome == nil
	local sId = value(rowPath(tItem.sKey), "id")
	if sId == nil or sId == "" then
		sId = tItem.sKey
	end
	local fnSelect = planetHub("StorageUISelectItem")
	tItem.sProbePre = probeRead()
	local bOk, sErr = pcall(fnSelect, sId)
	tItem.sProbeSync = probeRead()
	tItem.nProbeSelFrame = E.nProbeFrame or 0
	tItem.tProbeTicks = {}
	if not bOk then
		skip(tRun, "unselectable", "select failed: " .. tostring(sErr))
		return
	end
	tItem.bSelected = true
	tItem.sGameId = sId
	watch(tItem.sKey)
	tRun.nSelectAt = now()
	step(tRun, "select")
end

tSteps.select = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	if tItem.tProbeTicks ~= nil and #tItem.tProbeTicks < 8 then
		tItem.tProbeTicks[#tItem.tProbeTicks + 1] = tostring((E.nProbeFrame or 0) - (tItem.nProbeSelFrame or 0)) .. ": " .. probeRead()
	end
	local tData = selectionData(tRun, tItem)
	if tData ~= nil then
		-- a check takes the data at once: the game changes the selection, its values and its limits in one frame,
		-- by click and by this select (S31, BEAST#91 3.1), so the animal selected alone is the data's identity
		if tRun.sMode == "check" then
			-- unless the clear never showed empty and the data reads as the animal's before: then the old values may
			-- still be on show, so the same-as-before wait holds (Kitten on #42; it costs nothing when the clear shows
			-- empty, as each did in S31)
			if tRun.sBeforePrint ~= nil and tData.sPrint == tRun.sBeforePrint and not tRun.bClearedEmpty
				and now() - tRun.nSelectAt < T.ACCEPT_SAME then
				return
			end
			tItem.tVerdict = tData
			tItem.sDataPrint = tData.sPrint
			tRun.nMiss = 0
			probeValues(tItem, tData)
			result(tRun, "checked")
			return
		end
		tRun.nSettleAt = now()
		step(tRun, "settle")
		return
	end
	if now() - tRun.nSelectAt > T.SELECT_LIMIT then
		-- a quick action counts a missing page report (two in a row stop the run); list and check say unselectable
		local bNoPage = quickOf(tRun, tItem) ~= nil and not fresh(tRun.tSeen)
		skip(tRun, bNoPage and "nopage" or "unselectable")
	end
end

tSteps.settle = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	if now() - tRun.nSettleAt < T.SETTLE then
		return
	end
	local tData = selectionData(tRun, tItem)
	if tData == nil then
		step(tRun, "select")
		return
	end
	local sQuick = quickOf(tRun, tItem)
	local bSame = tRun.sBeforePrint ~= nil and tData.sPrint == tRun.sBeforePrint
	-- a quick action never takes data equal to what showed before the select: the clear must have
	-- shown none, or the data differ; unless it is this animal's own, its listing just refused (:2440-2455)
	if sQuick ~= nil and bSame and not tRun.bClearedEmpty and not tItem.bAfterRefusal then
		if now() - tRun.nSelectAt > T.SELECT_LIMIT then
			skip(tRun, "unselectable", "the game's data didn't change from the animal before")
		end
		return
	end
	if bSame and now() - tRun.nSelectAt < T.ACCEPT_SAME then
		return
	end
	tItem.tVerdict = tData
	tItem.sDataPrint = tData.sPrint
	tRun.nMiss = 0
	if tRun.sMode == "check" then
		result(tRun, "checked")
		return
	end
	if tRun.sMode == "unlist" then
		step(tRun, "unlist")
		return true
	end
	if sQuick ~= nil then
		local q = QUICK[sQuick]
		if sQuick ~= "rehome" and tData.bRehome == true then
			-- the game offers only Rehome for it (spec 3.12)
			skip(tRun, "rehome")
			return
		end
		-- a release never takes an animal bought for cash (the game's own rule, :2490-2494)
		if sQuick == "release" and type(tData.sQuickReleaseWhy) == "string" and string.find(tData.sQuickReleaseWhy, "CashSeeded", 1, true) then
			skip(tRun, "notallowed", "[AnimalList_Problem_CashSeeded]")
			return
		end
		if tData[q.sFlag] ~= true then
			local sWhy = q.sWhy and tData[q.sWhy] or nil
			skip(tRun, "notallowed", (sWhy ~= nil and sWhy ~= "") and sWhy or nil)
			return
		end
		tItem.nQuickPrice = q.sPrice and tData[q.sPrice] or nil
		step(tRun, "queue")
		return true
	end
	if not tData.bTrade then
		-- If refused: the game won't list it but allows the run's quick action now (:2518-2526)
		local q = tRun.sOnRefused and QUICK[tRun.sOnRefused] or nil
		if q ~= nil and tData[q.sFlag] == true then
			refusedThenQuick(tRun, "not listed: " .. ((tData.sTradeWhy ~= nil and tData.sTradeWhy ~= "") and tData.sTradeWhy or "the game doesn't allow it"))
			return
		end
		skip(tRun, "untradeable", tData.sTradeWhy)
		return
	end
	local nPrice, sCapped = priceFor(tItem.nPrice, tData.tLimits)
	if nPrice == nil then
		skip(tRun, "noprice")
		return
	end
	tItem.nSendPrice, tItem.sCapped = nPrice, sCapped
	tItem.nSendHours = hoursFor(tItem.sHours, tData.tLimits)
	step(tRun, "send")
	return true
end

-- the data again before acting on it: settled again on a change, at most 3 times; true when unchanged
local function dataHolds(tRun, tItem)
	local tData = selectionData(tRun, tItem)
	if tData ~= nil and tData.sPrint == tItem.sDataPrint then
		return true
	end
	tItem.nResettles = tItem.nResettles + 1
	if tItem.nResettles > T.RESETTLES then
		skip(tRun, "unselectable", "its data kept changing")
		return false
	end
	tRun.nSettleAt = now()
	step(tRun, "settle")
	return false
end

tSteps.send = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	if busyFor(tRun, tRun.nStepAt) ~= nil or quiet() then
		if now() - tRun.nStepAt > T.BUSY_LIMIT then
			skip(tRun, "busy")
		end
		return
	end
	if not samePrint(rowPrint(tItem.sKey), tItem.sPrint) then
		skip(tRun, "changed")
		return
	end
	if not dataHolds(tRun, tItem) then
		return
	end
	tItem.bSent = true
	tItem.nPrice, tItem.nHours = tItem.nSendPrice, tItem.nSendHours
	tItem.tError = nil
	-- in confirm before the call, so an error the call raises at once still counts
	tRun.nSentAt = now()
	tRun.nPolled = 0
	step(tRun, "confirm")
	local fnList = planetHub("StorageUIStartAnimalAuction")
	local bOk, sErr = pcall(fnList, tItem.sKey, tItem.nSendPrice, tItem.nSendHours)
	if not bOk then
		-- still sent: a call that raises may have reached the server, so the pause follows (reference :2609)
		skip(tRun, "error", "the listing call failed: " .. tostring(sErr))
	end
end

tSteps.confirm = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	local nNow = now()
	if nNow - tRun.nPolled >= T.CONFIRM_POLL and not quiet() and not listLoading() then
		tRun.nPolled = nNow
		if Engine.IsListed(tItem, true) then
			result(tRun, "listed", nil, tItem.sCapped and ("held to the game's " .. tItem.sCapped) or nil)
			return
		end
	end
	local tErr = tItem.tError
	if tErr ~= nil then
		if tErr.sName == "DidNotGetResponse" then
			if nNow - tErr.nAt >= T.LATE_CONFIRM then
				result(tRun, "timeout", "timeout", "DidNotGetResponse")
			end
		elseif tErr.sName == nil or tErr.sName == "Unknown" then
			if nNow - tErr.nAt >= T.REFUSE_GRACE then
				refusedThenQuick(tRun, tErr.sName or ("code " .. tostring(tErr.nError)))
			end
		else
			refusedThenQuick(tRun, tErr.sName)
		end
		return
	end
	if nNow - tRun.nSentAt >= T.CONFIRM_TIMEOUT then
		result(tRun, "timeout", "timeout")
	end
end

-- a quick action, checked as for a call of its own, then queued for the run's quick calls (:2655-2724)
tSteps.queue = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	if busyFor(tRun, tRun.nStepAt) ~= nil or quiet() then
		if now() - tRun.nStepAt > T.BUSY_LIMIT then
			skip(tRun, "busy")
		end
		return
	end
	local tSeen, sWhy = reportSince(tRun, tItem)
	if tSeen == nil then
		if sWhy == "changed" then
			skip(tRun, "changed", "the selection changed")
		elseif now() - tRun.nStepAt > T.SELECT_LIMIT then
			skip(tRun, "nopage")
		end
		return
	end
	if not samePrint(rowPrint(tItem.sKey), tItem.sPrint) then
		skip(tRun, "changed")
		return
	end
	if not dataHolds(tRun, tItem) then
		return
	end
	local sQuick = quickOf(tRun, tItem)
	tRun.tBatch[#tRun.tBatch + 1] = { nIndex = tRun.nIndex, sKey = tItem.sKey, sPrint = tItem.sPrint, sQuick = sQuick }
	if tItem.bAfterRefusal then
		result(tRun, "refused", "refused", tItem.sListRefused .. "; " .. QUICK[sQuick].sDone .. " with the others at the end")
	else
		result(tRun, "pending", nil, "with the others at the end")
	end
end

-- the next quick call: up to 40 animals, in the order checked (:2726-2745)
tSteps.batch = function(tRun)
	local tItems = {}
	local i = tRun.nBatchNext
	while i <= #tRun.tBatch and #tItems < T.BATCH_MAX do
		tItems[#tItems + 1] = tRun.tBatch[i]
		i = i + 1
	end
	tRun.nBatchNext = i
	tRun.tCall = { tItems = tItems, sQuick = tItems[1].sQuick }
	for _, b in ipairs(tItems) do
		tRun.tItems[b.nIndex].sStatus = "working"
	end
	tRun.bIgnoreRequests = false
	watch(tItems[1].sKey)
	step(tRun, "batchsend")
	return true
end

-- the call, in one frame: idle; a page report since this step began, of the list not loading; every
-- key read again in the list and still its animal's; the selection cleared; then the game's call
-- with the keys, as its own handlers pass them (:2786-2872)
tSteps.batchsend = function(tRun)
	local tCall = tRun.tCall
	local sBusy = busyFor(tRun, tRun.nStepAt)
	if sBusy == nil and quiet() then
		sBusy = "quiet"
	end
	if sBusy ~= nil then
		if now() - tRun.nStepAt > T.BUSY_LIMIT then
			batchStop(tRun, false, "busy", "the game stayed busy; nothing sent")
		end
		return
	end
	local tSeen = tRun.tSeen
	if tSeen == nil or tRun.sSeenWatch ~= tRun.sWatch or not fresh(tSeen) or tSeen.nAt <= tRun.nStepAt
		or tSeen.nRows == nil or tSeen.bLoading == true then
		if now() - tRun.nStepAt > T.SELECT_LIMIT then
			batchStop(tRun, false, "nopage", "no fresh report from the page; nothing sent")
		end
		return
	end
	local q = QUICK[tCall.sQuick]
	local fn = planetHub(q.sNative)
	if fn == nil then
		batchStop(tRun, false, "error", "the game has no api.planetHub." .. q.sNative)
		return
	end
	local tList = readList()
	if tList == nil then
		batchStop(tRun, false, "changed", "the storage list couldn't be read; nothing sent")
		return
	end
	local tKeys, tUsed = {}, {}
	for _, b in ipairs(tCall.tItems) do
		local sOnly, n = matches(tList, b.sPrint)
		local sKey = samePrint(printOf(tList[b.sKey]), b.sPrint) and b.sKey or sOnly
		-- two rows alike: which one is ours can't be told, so nothing goes (Old Man on #13)
		if sKey == nil or tUsed[sKey] or n > 1 then
			batchStop(tRun, false, n > 1 and "ambiguous" or "changed", "the storage list changed before the call; nothing sent")
			return
		end
		-- on the market or moving now (a listing that went through after all, the player's own move):
		-- never quick-traded, released or rehomed (Old Man on #13)
		local tRow = tList[sKey]
		if (type(tRow.auctionTimerSeconds) == "number" and tRow.auctionTimerSeconds > 0) or tRow.isMoving == true then
			batchStop(tRun, false, "changed", "an animal is on the market or moving now; nothing sent")
			return
		end
		tUsed[sKey] = true
		b.sKey, b.nAtSend = sKey, n
		tKeys[#tKeys + 1] = sKey
	end
	tCall.nRowsAtSend = rowCount(tList)
	pcall(planetHub("StorageUIClearSelectedItems") or function() end)
	-- sent even if the call raises: the page and one read decide (:2859-2871)
	tCall.bSent = true
	tCall.nSentAt = now()
	tCall.nDeadline = tCall.nSentAt + T.BATCH_TIMEOUT
	E.nQuietUntil = math.max(E.nQuietUntil, tCall.nSentAt + T.REMOVE_QUIET)
	step(tRun, "batchgone")
	-- a new watch: only what the page sees after the call counts
	watch(tKeys[1])
	local bOk, sErr = pcall(fn, tKeys)
	if not bOk then
		log("warn", "run " .. tRun.nId .. ": the quick call raised: " .. tostring(sErr))
	end
end

-- no read until the page shows the rebuild over: its list not loading and its row count unchanged for
-- 1.5 s once every row has left, or 5 s while some remain, 1 s after the call at the soonest; then one
-- read decides each animal. None in 30 s: nothing read, the run stops (:2874-2948)
tSteps.batchgone = function(tRun)
	local tCall = tRun.tCall
	local tSeen = tRun.tSeen
	local nNow = now()
	local bMine = tSeen ~= nil and tRun.sSeenWatch == tRun.sWatch and tSeen.nAt > tCall.nSentAt
	if bMine and tSeen.nAt ~= tCall.nSeenAt then
		tCall.nSeenAt = tSeen.nAt
		if tSeen.nRows == nil or tSeen.bLoading == true then
			tCall.nStableSince = nil
		elseif tSeen.nRows ~= tCall.nPageRows or tCall.nStableSince == nil then
			tCall.nPageRows = tSeen.nRows
			tCall.nStableSince = tSeen.nAt
		end
	end
	local bAllOut = tCall.nPageRows ~= nil and tCall.nPageRows <= tCall.nRowsAtSend - #tCall.tItems
	-- the settle (1.5 s from a report made after the call) is what keeps the first read late: the 1 s first
	-- look and the quiet the call arms are second lines under it. Never shorten BATCH_SETTLE under 1 s on
	-- their account: the reference's crash came at a 250 ms look (:98-102; Lilith on #13)
	local bSettled = bMine and fresh(tSeen) and tCall.nStableSince ~= nil and nNow - tCall.nSentAt >= T.REMOVE_QUIET
		and nNow - tCall.nStableSince >= (bAllOut and T.BATCH_SETTLE or T.BATCH_QUIET)
	local tList = nil
	if bSettled then
		tList = readList()
	end
	if tList == nil then
		if nNow >= tCall.nDeadline then
			batchStop(tRun, true, "unconfirmed", "the storage list didn't settle; check storage")
		end
		return
	end
	-- gone: one row fewer shows it than at the call, and the list is exactly that many rows shorter;
	-- there: as many; else unclear (:1646-1702)
	local tState, nGone = {}, 0
	for _, b in ipairs(tCall.tItems) do
		local _, n = matches(tList, b.sPrint)
		if n < b.nAtSend then
			tState[b] = "gone"
			nGone = nGone + 1
		elseif n == b.nAtSend then
			tState[b] = "there"
		else
			tState[b] = "unclear"
		end
	end
	if rowCount(tList) ~= tCall.nRowsAtSend - nGone then
		for b, s in pairs(tState) do
			if s == "gone" then
				tState[b] = "unclear"
			end
		end
	end
	local nLeft = 0
	for _, b in ipairs(tCall.tItems) do
		local t = tRun.tItems[b.nIndex]
		if tState[b] == "gone" then
			t.sStatus, t.sKind, t.sDetail = QUICK[b.sQuick].sDone, nil, t.sListRefused
		else
			nLeft = nLeft + 1
			t.sStatus = "unconfirmed"
			t.sKind = tState[b] == "there" and "unconfirmed" or "ambiguous"
			t.sDetail = tState[b] == "there" and "still in storage after the call; check storage" or "not confirmed; check storage"
		end
		b.bDone = true
	end
	tRun.bDirty = true
	E.nLastServer = nNow
	if nLeft > 0 then
		finish(tRun, "stopped", nLeft .. " of " .. #tCall.tItems .. " not confirmed after the call; check storage")
		return
	end
	if tRun.bStopAfter then
		finish(tRun, "stopped", "stopped")
		return
	end
	tRun.tCall = nil
	if tRun.nBatchNext <= #tRun.tBatch then
		tRun.nPauseFrom = nNow
		tRun.sAfterPause = "batch"
		step(tRun, "pause")
		return
	end
	finish(tRun, "done")
end

-- taking it off the market, in one frame: idle; a page report since this step began of it selected
-- alone; the row still its and listed; then the game's Cancel, which acts on the selection (:2950-3006)
tSteps.unlist = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	if busyFor(tRun, tRun.nStepAt) ~= nil or quiet() then
		if now() - tRun.nStepAt > T.BUSY_LIMIT then
			skip(tRun, "busy")
		end
		return
	end
	local tSeen, sWhy = reportSince(tRun, tItem)
	if tSeen == nil then
		if sWhy == "changed" then
			skip(tRun, "changed", "the selection changed")
		elseif now() - tRun.nStepAt > T.SELECT_LIMIT then
			skip(tRun, "nopage")
		end
		return
	end
	if not samePrint(rowPrint(tItem.sKey), tItem.sPrint) then
		skip(tRun, "changed")
		return
	end
	local nTimer = value(rowPath(tItem.sKey), "auctionTimerSeconds")
	if not (type(nTimer) == "number" and nTimer > 0) then
		skip(tRun, "notlisted")
		return
	end
	local fn = planetHub(CANCEL)
	if fn == nil then
		skip(tRun, "error", "the game has no api.planetHub." .. CANCEL)
		return
	end
	tItem.nPrice = value(rowPath(tItem.sKey), "auctionPrice")
	-- sent even if the call raises: the row decides
	tItem.bSent = true
	tItem.tError = nil
	tItem.nOff, tItem.nGone = 0, 0
	tRun.nSentAt = now()
	tRun.nPolled = tRun.nSentAt
	tRun.nDeadline = tRun.nSentAt + T.UNLIST_TIMEOUT
	E.nQuietUntil = math.max(E.nQuietUntil, tRun.nSentAt + T.REMOVE_QUIET)
	step(tRun, "unconfirm")
	local bOk, sErr = pcall(fn)
	if not bOk then
		log("warn", "run " .. tRun.nId .. ": Cancel raised: " .. tostring(sErr))
	end
end

-- off the market when its row (found again if its key moved) shows no timer on two reads in a row;
-- gone from storage twice: it sold meanwhile; still listed at the deadline: a timeout (:3008-3053)
tSteps.unconfirm = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	local nNow = now()
	if nNow < tRun.nDeadline and (quiet() or nNow - tRun.nPolled < T.CONFIRM_POLL) then
		return
	end
	tRun.nPolled = nNow
	if not quiet() and not listLoading() then
		local sKey, sWhy = locate(tItem, true)
		if sKey ~= nil then
			tItem.nGone = 0
			local nTimer = value(rowPath(sKey), "auctionTimerSeconds")
			if not (type(nTimer) == "number" and nTimer > 0) then
				tItem.nOff = tItem.nOff + 1
				if tItem.nOff >= 2 then
					result(tRun, "unlisted")
				end
				return
			end
		elseif sWhy == "gone" then
			tItem.nOff = 0
			tItem.nGone = tItem.nGone + 1
			if tItem.nGone >= 2 then
				result(tRun, "skipped", "gone", "it left storage just then (sold?)")
			end
			return
		end
	end
	tItem.nOff = 0
	if nNow >= tRun.nDeadline then
		local tErr = tItem.tError
		result(tRun, "timeout", "timeout", tErr and ("the server answered " .. (tErr.sName or ("code " .. tostring(tErr.nError)))) or nil)
	end
end

tSteps.pause = function(tRun)
	if now() - (tRun.nPauseFrom or 0) >= Engine.PaceSeconds(tRun) then
		local sNext = tRun.sAfterPause or "next"
		tRun.sAfterPause = nil
		step(tRun, sNext)
		return true
	end
end

-- Buy: the Market row at the job's key still shows the listing, its print and its asking price; else why
local function listingHere(tItem)
	if context(marketPath(tItem.sKey)) == nil then
		return false, "gone"
	end
	local nPrice = value(marketPath(tItem.sKey), "auctionPrice")
	if not samePrint(rowPrint(tItem.sKey, marketPath), tItem.sPrint) or type(nPrice) ~= "number"
		or math.floor(nPrice + 0.5) ~= tItem.nAsk then
		return false, "changed"
	end
	return true
end

-- a fresh page report since the select, of this listing selected, the game's market actions filled; else nil
local function buyReport(tRun, tItem)
	local tSeen = tRun.tSeen
	if not fresh(tSeen, tRun.nSelectAt) or tRun.sSeenWatch ~= tRun.sWatch or not tSeen.bMarket then
		return nil
	end
	if tSeen.sKey ~= tItem.sKey or tSeen.sSelected ~= tItem.sKey or type(tSeen.bAdoptAllowed) ~= "boolean" then
		return nil
	end
	return tSeen
end

tSteps.bfind = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	local bHere, sWhy = listingHere(tItem)
	if not bHere then
		skip(tRun, sWhy)
		return
	end
	if value(marketPath(tItem.sKey), "isAdopted") == true then
		skip(tRun, "adopted")
		return
	end
	-- the row's id, as the game's list item sends it (MarketAnimalListItem.js:572)
	local sId = value(marketPath(tItem.sKey), "id")
	if sId == nil or sId == "" then
		sId = tItem.sKey
	end
	local bOk, sErr = pcall(planetHub("MarketUISelectItem"), sId)
	if not bOk then
		skip(tRun, "unselectable", "select failed: " .. tostring(sErr))
		return
	end
	tItem.bSelected = true
	watch("market:" .. tItem.sKey)
	tRun.nSelectAt = now()
	tRun.nGateAt = nil
	step(tRun, "bselect")
end

-- the game's answer to the select, settled 0.6 s, then its own gate (AnimalMarketInfoPanel.js:197-202, :256):
-- the Adopt button shows only for a researched listing not adopted, and is disabled when the listing has expired,
-- adoptAllowed is false or the player can't afford it. Nothing in 10 s: nothing sent (spec 6.5 step 2)
tSteps.bselect = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	local tSeen = buyReport(tRun, tItem)
	if tSeen == nil then
		tRun.nGateAt = nil
		if now() - tRun.nSelectAt > T.BUY_ANSWER then
			skip(tRun, "noanswer", "the game didn't answer in " .. T.BUY_ANSWER .. " s; nothing sent")
		end
		return
	end
	tRun.nGateAt = tRun.nGateAt or now()
	if now() - tRun.nGateAt < T.SETTLE then
		return
	end
	-- the live price, for the button (spec 6.5)
	tItem.nPrice = tSeen.nPrice or tItem.nPrice
	tRun.bDirty = true
	if tSeen.bAdopted == true then
		skip(tRun, "adopted")
	elseif tSeen.bResearched ~= true then
		skip(tRun, "unresearched", "[Research_RequiresAccreditation:Rank={" .. numText(tSeen.nRank or 0) .. "}]")
	elseif tSeen.nTimer ~= nil and tSeen.nTimer <= 0 then
		skip(tRun, "expired", "[AnimalExchange_ExpiredListing]")
	elseif tSeen.bAdoptAllowed == false then
		skip(tRun, "notallowed")
	elseif tSeen.bAfford ~= true then
		skip(tRun, "cannotafford", "[AnimalExchange_CannotAfford]")
	else
		tItem.sGate = tSeen.sGate
		step(tRun, "bbuy")
		return true
	end
end

-- the buy, in one frame: idle; the row still the listing; the game's answer as the gate took it; then the game's
-- Adopt with the id the game holds selected, as its own button sends it (AnimalMarketInfoPanel.js:273). Sent once:
-- nothing after this sends it again
tSteps.bbuy = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	if busyFor(tRun, tRun.nStepAt) ~= nil then
		if now() - tRun.nStepAt > T.BUSY_LIMIT then
			skip(tRun, "busy")
		end
		return
	end
	local bHere, sWhy = listingHere(tItem)
	if not bHere then
		skip(tRun, sWhy)
		return
	end
	local tSeen = buyReport(tRun, tItem)
	if tSeen == nil or tSeen.sGate ~= tItem.sGate then
		-- the game's answer moved: through the gate again, at most 3 times
		tItem.nResettles = tItem.nResettles + 1
		if tItem.nResettles > T.RESETTLES then
			skip(tRun, "unselectable", "its data kept changing")
			return
		end
		tRun.nSelectAt, tRun.nGateAt = now(), nil
		step(tRun, "bselect")
		return
	end
	tItem.bSent = true
	tItem.tError = nil
	tRun.nSentAt = now()
	tRun.nPolled = tRun.nSentAt
	tRun.nDeadline = tRun.nSentAt + T.CONFIRM_TIMEOUT
	step(tRun, "bconfirm")
	local bOk, sErr = pcall(planetHub("MarketUIBuyAnimal"), tSeen.sSelected)
	if not bOk then
		-- sent all the same: the row decides
		log("warn", "run " .. tRun.nId .. ": the buy call raised: " .. tostring(sErr))
	end
end

-- bought when the row (still the listing) shows adopted; a server error gives it 5 s more, then "refused"
tSteps.bconfirm = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	local nNow = now()
	if nNow - tRun.nPolled >= T.CONFIRM_POLL then
		tRun.nPolled = nNow
		if value(marketPath(tItem.sKey), "isAdopted") == true and samePrint(rowPrint(tItem.sKey, marketPath), tItem.sPrint) then
			result(tRun, "bought")
			return
		end
	end
	if nNow >= tRun.nDeadline then
		local tErr = tItem.tError
		if tErr ~= nil then
			result(tRun, "refused", "refused", tErr.sName or ("code " .. tostring(tErr.nError)))
		else
			result(tRun, "timeout", "timeout")
		end
	end
end

-- one frame of the run (the storage mode's Advance); a step that throws skips the animal, or stops a
-- quick run (these actions never go on after the unexpected)
Engine.Tick = function(oMode)
	E.nProbeFrame = (E.nProbeFrame or 0) + 1
	E.oStorage = oMode or E.oStorage
	if E.nCheckClearAt ~= nil and now() >= E.nCheckClearAt then
		E.nCheckClearAt = nil
		-- a check run's second clear, unless a new run has started
		if E.tRun == nil then
			pcall(planetHub("StorageUIClearSelectedItems") or function() end)
		end
	end
	local tRun = E.tRun
	if tRun == nil or tRun.sPhase ~= "running" then
		return
	end
	-- a step may hand on to the next in the same frame (wait -> find, settle -> send, pause -> next), at most
	-- 4 a frame: so a step can start a frame, and each step that reads rows checks the guards itself
	for _ = 1, 4 do
		local fn = tSteps[tRun.sStep]
		if fn == nil or E.tRun ~= tRun then
			break
		end
		local bOk, vMore = pcall(fn, tRun)
		if not bOk then
			log("error", "run " .. tRun.nId .. ": step " .. tostring(tRun.sStep) .. " failed: " .. tostring(vMore))
			if E.tRun == tRun then
				if tRun.tCall ~= nil then
					batchStop(tRun, tRun.tCall.bSent == true, "error", "a mod error: " .. tostring(vMore))
				elseif tRun.tItems[tRun.nIndex] ~= nil and tRun.sStep ~= "next" then
					skip(tRun, "error", tostring(vMore))
				end
			end
			break
		end
		-- on to the next step this frame only when the step says so, or to take the next animal
		if vMore ~= true and tRun.sStep ~= "next" then
			break
		end
	end
	if E.tRun ~= tRun then
		return
	end
	if tRun.sWatchKey ~= "" and now() - (tRun.nSeenAt or tRun.nWatchSent or 0) > T.WATCH_RESEND and now() - tRun.nWatchSent > T.WATCH_RESEND then
		tRun.nWatchSent = now()
		send("TCM_EngineWatch", tRun.sWatch, tRun.sWatchKey)
	end
	if tRun.bDirty or now() - (tRun.nEmitted or 0) >= T.STATE_EVERY then
		emit()
	end
end

-----------------------------------------------------------------------
-- From the page
-----------------------------------------------------------------------
Engine.Hello = function(sReq)
	local tMissing = missing()
	local bOnline = online()
	if bOnline == nil then
		bOnline = NULL
	end
	-- the jobs beyond list and check this game can run
	local tCan = {}
	for sQuick, q in pairs(QUICK) do
		tCan[sQuick] = planetHub(q.sNative) ~= nil
	end
	tCan.unlist = planetHub(CANCEL) ~= nil
	tCan.buy = planetHub(BUY[1]) ~= nil and planetHub(BUY[2]) ~= nil
	return send("TCM_EngineCaps", sReq, json({
		ok = #tMissing == 0, missing = tMissing, storage = E.oStorage ~= nil, online = bOnline,
		running = E.tRun ~= nil, version = 1, can = tCan,
	}))
end

local function refuseStart(sReq, sWhy)
	send("TCM_EngineState", json({ run = 0, req = sReq, phase = "done", refused = true, total = 0, index = 0, step = "",
		waited = 0, paceMs = 0, mode = NULL, message = sWhy, results = array() }))
	log("warn", "start refused: " .. sWhy)
	return false
end

Engine.Start = function(sReq, sJob)
	if E.tRun ~= nil then
		send("TCM_EngineState", stateJson(E.tRun))
		return refuseStart(sReq, "a run is going")
	end
	local tJob, sWhy = parseJob(sJob)
	if tJob == nil then
		return refuseStart(sReq, sWhy)
	end
	-- one server request at a time: no run while Refresh prices goes, as it starts none during a run
	-- (TCM.MarketPeek; reference :1142-1147). A refresh can outlast the 10 s busy limit (Kitten on #14).
	-- A buy is the exception: it runs inside the Market session, once its page is shown and answered
	-- through require, as the registration reaches it: the game keeps a module in package.loaded under its name
	-- lower-cased (BEAST's lab, S6), so a look-up of the name as written found nothing in the game, and these checks
	-- never ran (BEAST S28; Lilith on #29)
	local bPeek, Peek = pcall(global.require, "TCM.MarketPeek")
	if not bPeek then
		Peek = nil
	end
	local function peek(sFn)
		if type(Peek) ~= "table" or type(Peek[sFn]) ~= "function" then
			return nil
		end
		local bOk, b = pcall(Peek[sFn])
		return bOk and b == true
	end
	if tJob.sMode == "buy" then
		if not peek("Shown") then
			return refuseStart(sReq, "the Market isn't shown")
		end
	elseif peek("Busy") then
		return refuseStart(sReq, "Refresh prices is going")
	end
	local tMissing = missing(tJob)
	if #tMissing > 0 then
		return refuseStart(sReq, "the game lacks " .. table.concat(tMissing, ", "))
	end
	if E.oStorage == nil then
		return refuseStart(sReq, "Animal Storage isn't open")
	end
	if tJob.sMode ~= "check" and online() == false then
		return refuseStart(sReq, "not in an online Franchise")
	end
	-- a run that acts on the page's reports alone is tied to the page that sent it: another page's
	-- reports never count, so a reload stops it (reference :3465-3473)
	local sPage = string.match(tostring(sReq or ""), "^R(%w+)_%d+$")
	local bTied = QUICK[tJob.sMode] ~= nil or tJob.sMode == "unlist" or tJob.sMode == "buy" or tJob.sOnRefused ~= nil
	if bTied and sPage == nil then
		return refuseStart(sReq, "the request doesn't say which page sent it")
	end
	E.nRuns = E.nRuns + 1
	for _, t in ipairs(tJob.tItems) do
		t.sStatus = "pending"
	end
	local tRun = { nId = E.nRuns, sReq = sReq, sMode = tJob.sMode, sOnRefused = tJob.sOnRefused, tItems = tJob.tItems,
		tResults = tJob.tItems, nIndex = 0, sPhase = "running", sWatch = "", sWatchKey = "", nWatchSent = 0, nEmitted = 0,
		sPage = bTied and sPage or nil, tBatch = {}, nBatchNext = 1 }
	E.tRun = tRun
	if tRun.sMode ~= "check" and E.nLastServer ~= nil and now() - E.nLastServer < Engine.PaceSeconds(tRun) then
		-- the last run's server action was moments ago: its pause first
		tRun.nPauseFrom = E.nLastServer
		step(tRun, "pause")
	else
		step(tRun, "next")
	end
	log("info", "run " .. tRun.nId .. " started: " .. tRun.sMode .. ", " .. #tRun.tItems .. " animals")
	emit()
	return true
end

-- Stop: at once, but after a quick call already made (its animals are read once the list settles)
Engine.Stop = function()
	local tRun = E.tRun
	if tRun == nil then
		return
	end
	if tRun.sStep == "batchgone" then
		tRun.bStopAfter = true
		tRun.sMessage = "stopping after this call"
		tRun.bDirty = true
		return
	end
	finish(tRun, "stopped", "stopped")
end

Engine.OnSeen = function(sWatch, sText)
	local tRun = E.tRun
	if tRun == nil or sWatch ~= tRun.sWatch then
		return
	end
	local t = parseSeen(sText) or parseMarketSeen(sText)
	if t ~= nil and (tRun.sPage == nil or t.sPage == tRun.sPage) then
		t.nAt = now()
		tRun.tSeen = t
		tRun.sSeenWatch = sWatch
		tRun.nSeenAt = t.nAt
	end
end

-- the hub view (BEAST onPage): its listeners, once per view; the latest view is the one the engine talks to
Engine.Attach = function(oView)
	E.oView = oView
	if E.tAttached[oView] then
		return
	end
	E.tAttached[oView] = true
	-- the callback gets (callback argument, event arguments...), as the reference registers
	-- them (pz2qol.lister.lua:3686-3707) and BEAST does: the view goes in as the callback argument
	local function on(sEvent, nArgs, fn)
		pcall(oView.AddEventListener, oView, sEvent, nArgs, function(_, ...)
			E.oView = oView
			local bOk, sErr = pcall(fn, ...)
			if not bOk then
				log("error", sEvent .. " failed: " .. tostring(sErr))
			end
		end, oView)
	end
	on("TCM_EngineHello", 1, function(sReq) Engine.Hello(sReq) end)
	on("TCM_EngineStart", 2, function(sReq, sJob)
		local bOk, sErr = pcall(Engine.Start, sReq, sJob)
		if not bOk and E.tRun == nil then
			refuseStart(sReq, "the engine failed: " .. tostring(sErr))
		end
	end)
	on("TCM_EngineStop", 0, function() Engine.Stop() end)
	on("TCM_EngineSeen", 2, function(sWatch, sText) Engine.OnSeen(sWatch, sText) end)
end

-----------------------------------------------------------------------
-- From the game (BEAST hooks) and BEAST (the handle, E7)
-----------------------------------------------------------------------
Engine.OnStorageIn = function(oMode)
	if E.tRun ~= nil then
		finish(E.tRun, "closed", "Animal Storage opened again")
	end
	E.oStorage = oMode
end

Engine.OnStorageOut = function(oMode)
	if E.tRun ~= nil then
		finish(E.tRun, "closed", "Animal Storage closed")
	end
	if oMode == nil or E.oStorage == oMode then
		E.oStorage = nil
	end
end

-- the game's own quick trade, release or rehome: it removes rows; no row read for 10 s
Engine.OnGameRemoves = function()
	E.nQuietUntil = math.max(E.nQuietUntil, now() + T.GAME_REMOVE_QUIET)
end

-- a server error (BEAST.Errors): for a listing, only the animal sent, request type 42, its first error;
-- for a Cancel, whose request type is unknown, any error, and it only shortens the wait (reference :3190-3199)
Engine.OnServerError = function(nError, sName, nRequestType)
	local tRun = E.tRun
	local tItem = tRun and tRun.tItems[tRun.nIndex]
	-- a buy's Adopt, whose request type is unknown: its first error, which only shortens the wait
	if tItem ~= nil and tItem.bSent and tRun.sStep == "bconfirm" then
		if tItem.tError == nil and sName ~= "Ok" then
			tItem.tError = { nError = nError, sName = sName, nAt = now() }
			tRun.nDeadline = math.min(tRun.nDeadline, now() + T.UNLIST_ERR_WAIT)
			tRun.sMessage = "the server answered " .. (sName or ("code " .. tostring(nError)))
			tRun.bDirty = true
		end
		return
	end
	if tItem ~= nil and tItem.bSent and tRun.sStep == "unconfirm" then
		tItem.tError = tItem.tError or { nError = nError, sName = sName, nAt = now() }
		tRun.nDeadline = math.min(tRun.nDeadline, now() + T.UNLIST_ERR_WAIT)
		tRun.bDirty = true
		return
	end
	if tItem == nil or not tItem.bSent or tRun.sStep ~= "confirm" or tItem.tError ~= nil then
		return
	end
	if nRequestType ~= Engine.LISTING_REQUEST or sName == "Ok" then
		return
	end
	tItem.tError = { nError = nError, sName = sName, nAt = now() }
	tRun.sMessage = "the server answered " .. (sName or ("code " .. tostring(nError)))
	tRun.bDirty = true
end

-- the mod's handle (AddBEASTMod): the pause and the server's errors
Engine.Setup = function(handle)
	E.handle = handle
	if type(handle) == "table" and type(handle.AddServerErrorListener) == "function" and not E.bListening then
		local fnStop = handle:AddServerErrorListener(function(nError, sName, nRequestType)
			Engine.OnServerError(nError, sName, nRequestType)
		end)
		E.bListening = fnStop ~= false
	end
end

-- for tests and BEAST Debug
Engine.State = function()
	return E
end
