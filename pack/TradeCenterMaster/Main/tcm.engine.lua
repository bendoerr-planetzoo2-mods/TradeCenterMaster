-----------------------------------------------------------------------
--  TCM.Engine: Trade Center Master's listing engine (spec 7; release 1
--  plan T4: the core, jobs list and check). Written new; PZ2QoL's lister
--  (d9e56bf) is the reference for the game facts only (plan 3.9, 5.2).
--
--  One run at a time, one animal at a time, inside Animal Storage. It
--  runs from the storage mode's Advance (a BEAST hook), talks to the hub
--  page (onPage), hears server refusals through BEAST (E7) and waits
--  BEAST's global action pause between actions that reach the server.
--
--  The page has to help: in game, Lua never sees the storage selection
--  (2026-10-17), so the page reports the selection, what the game allows
--  for it and the price limits, every 100 ms while the engine watches a
--  row (TCM_EngineWatch -> TCM_EngineSeen; js/mods/tcm/engine.js).
--
--  Per animal (list and check):
--    wait     the server idle (no database operation, no request after
--             2 s, not connecting, not loading) and no quiet window; busy
--             for 10 s: skipped "busy"
--    find     the row at its key still shows the animal the page saw (its
--             fingerprint); listed, moving, pregnant, elderly past
--             breeding, juvenile: skipped
--    clear    clear the selection; wait until the page shows none, 1 s at most
--    select   select the row by its id; wait for a fresh page report of it
--             (0.6 s at most old): selected, tradeAllowed known, limits
--             when allowed; 5 s: skipped "unselectable"
--    settle   0.6 s, then the report again; one equal to what the game
--             showed before the select is taken only 1.5 s after it
--    check:   the verdict recorded, "checked"
--    list:    not allowed: skipped "untradeable"; the job's price held to
--             the game's limits; no price (0, under 1): skipped "noprice"
--    send     busy (requests in progress ignored after 2 s, as in wait),
--             the row, the selection and the data again (a change:
--             settle again, at most 3 times), then the game's own
--             StorageUIStartAnimalAuction(key, price, hours)
--    confirm  every 0.25 s: the row shows a timer: "listed". A refusal is
--             a server error for request type 42 (the listing's): a named
--             one refuses at once, an unnamed or Unknown one after 3 s,
--             DidNotGetResponse times out 8 s after it; no answer in 30 s:
--             "timeout", and the next animal waits until the server has
--             been idle 3 s in a row (late errors land then)
--    pause    BEAST's action pause after an animal that reached the
--             server, a listing call that raised included; 0.15 s after
--             a check. A check run's end clears the selection, and again
--             0.5 s later (a select just made may still land)
--  Never a price the job didn't give: no fall-back to the game's default
--  (spec 3.8). Started only by the page's Start; ended by Stop, by Animal
--  Storage opening or closing ("closed": row keys mean nothing outside
--  it), or when every animal is done. Franchise only, but for check.
--
--  Crash guards (spec 7.3, plan deviation 9): the engine never reads the
--  storage list as a table, only single rows by key; it reads no row
--  while the game reports the list loading, within 1 s of a call of its
--  own that removes rows (T5's jobs arm it: a listing keeps its row), or
--  within 10 s of the game's own quick trade, release or rehome.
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

-- PZ2QoL's timings, the reference's facts (pz2qol.lister.lua:61-85 at d9e56bf; seconds)
local T = {
	BUSY_LIMIT = 10, REQUESTS_GRACE = 2, QUIET_AFTER_TIMEOUT = 3,
	CLEAR_WAIT = 1, SELECT_LIMIT = 5, SETTLE = 0.6, ACCEPT_SAME = 1.5, REPORT_FRESH = 0.6, RESETTLES = 3,
	CONFIRM_POLL = 0.25, CONFIRM_TIMEOUT = 30, LATE_CONFIRM = 8, REFUSE_GRACE = 3,
	CHECK_PACE = 0.15, CHECK_CLEAR_AGAIN = 0.5, WATCH_RESEND = 1, STATE_EVERY = 1,
	REMOVE_QUIET = 1,        -- after the engine's own row-removing calls: T5's jobs arm it (a listing keeps its row)
	GAME_REMOVE_QUIET = 10,  -- after the game's own quick trade, release and Rehome
}
Engine.T = T
Engine.LISTING_REQUEST = 42
Engine.STORAGE_MODE = "StartScreen.Globe.AnimalStorageHubMode"

local MODES = { list = true, check = true }
local GENES = { "size", "longevity", "fertility", "immunity" }

local S = global.TCMState
if type(S) ~= "table" then
	S = {}
	global.TCMState = S
end
if type(S.tEngine) ~= "table" then
	S.tEngine = { oStorage = nil, oView = nil, tAttached = setmetatable({}, { __mode = "k" }), tRun = nil, nRuns = 0,
		nWatches = 0, nQuietUntil = 0, bNeedQuiet = false, nCheckClearAt = nil, handle = nil }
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
-- The game: its DataStore (single values, never a list as a table), its
-- storage calls and the franchise API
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

-- the row's fingerprint, as the page builds it (engine.js fingerprint): species, name, sex,
-- maturity, medal, colour morph, the four genes x 10,000; nil when the row isn't there
local function rowPrint(sKey)
	if context(rowPath(sKey)) == nil then
		return nil
	end
	local function field(s)
		local v = value(rowPath(sKey), s)
		if type(v) == "number" then
			return numText(v)
		end
		return v == nil and "" or tostring(v)
	end
	local tParts = { field("species"), field("name"), field("gender"), field("maturity"), field("ratings"), field("colormorphLabel") }
	for _, g in ipairs(GENES) do
		local v = value(rowPath(sKey, "genetics", g), "value")
		tParts[#tParts + 1] = type(v) == "number" and numText(math.floor(v * 10000 + 0.5)) or ""
	end
	return table.concat(tParts, "|")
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
	local tA, tB = split(sA, "|"), split(sB, "|")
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

local function missing()
	local t = array()
	for _, s in ipairs(REQUIRED) do
		if planetHub(s) == nil then
			t[#t + 1] = "api.planetHub." .. s
		end
	end
	for _, s in ipairs({ "GetNoCreateDataStoreContext", "GetDataStoreElement" }) do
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
-- The job (engine.js encodeJob)
-----------------------------------------------------------------------
--   tcm1 <mode>
--   <key> <fingerprint%> <price|-> <hours: max|default|number>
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
	local sMode = tLines[1] and string.match(tLines[1], "^tcm1%s+(%a+)$")
	if sMode == nil then
		return nil, "not a TCM job"
	end
	if not MODES[sMode] then
		return nil, "a mode this engine doesn't run: " .. sMode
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
	return { sMode = sMode, tItems = tItems }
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
	}
end

local function stateJson(tRun, bRefused)
	local tResults = array()
	for i, r in ipairs(tRun.tResults) do
		tResults[i] = { key = r.sKey, status = r.sStatus, kind = r.sKind, price = r.nPrice, hours = r.nHours,
			capped = r.sCapped, detail = r.sDetail, verdict = verdictJson(r.tVerdict) }
	end
	return json({
		run = tRun.nId, req = tRun.sReq, phase = tRun.sPhase, mode = tRun.sMode, refused = bRefused == true,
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

local function finish(tRun, sPhase, sMessage)
	tRun.sPhase = sPhase
	tRun.sMessage = sMessage or tRun.sMessage
	local tItem = tRun.tItems[tRun.nIndex]
	if tItem ~= nil and tItem.sStatus == "working" then
		if tItem.bSent then
			tItem.sStatus = (not quiet() and Engine.IsListed(tItem)) and "listed" or "stopped"
		else
			tItem.sStatus, tItem.sKind = "pending", nil
		end
	end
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

-- the animal is done: a result, then the next (after the pause when it reached the server)
local function result(tRun, sStatus, sKind, sDetail)
	local tItem = tRun.tItems[tRun.nIndex]
	tItem.sStatus, tItem.sKind, tItem.sDetail = sStatus, sKind, sDetail
	tRun.bDirty = true
	if tItem.bSent or tRun.sMode == "check" and tItem.bSelected then
		tRun.nPauseFrom = now()
		step(tRun, "pause")
	else
		tRun.nPauseFrom = nil
		step(tRun, "next")
	end
end

local function skip(tRun, sKind, sDetail)
	result(tRun, "skipped", sKind, sDetail)
end

Engine.IsListed = function(tItem)
	local nTimer = value(rowPath(tItem.sKey), "auctionTimerSeconds")
	return type(nTimer) == "number" and nTimer > 0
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

-- the page's report on the watched row: selection exactly this key, tradeAllowed known, limits when allowed
local function selectionData(tRun, tItem)
	local tSeen = tRun.tSeen
	if not fresh(tSeen, tRun.nSelectAt) or tSeen.sKey ~= tItem.sKey or tRun.sSeenWatch ~= tRun.sWatch then
		return nil
	end
	if tSeen.tSel == nil or #tSeen.tSel ~= 1 or tSeen.tSel[1] ~= tItem.sKey then
		return nil
	end
	if tSeen.bTrade == nil then
		return nil
	end
	local l = tSeen.tLimits
	if tSeen.bTrade and (l.nPriceMin == nil or l.nPriceMax == nil or (l.nHoursMax == nil and l.nHoursDefault == nil)) then
		return nil
	end
	return tSeen
end

local tSteps = {}

tSteps.next = function(tRun)
	tRun.nIndex = tRun.nIndex + 1
	local tItem = tRun.tItems[tRun.nIndex]
	if tItem == nil then
		finish(tRun, "done")
		return
	end
	tItem.sStatus = "working"
	tItem.nResettles = 0
	tRun.bIgnoreRequests = false
	tRun.nWaitFrom = now()
	tRun.nIdleSince = nil
	step(tRun, "wait")
	return true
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
	step(tRun, "find")
	return true
end

tSteps.find = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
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
	if type(nTimer) == "number" and nTimer > 0 then
		skip(tRun, "listed")
		return
	elseif value(r, "isMoving") == true then
		skip(tRun, "moving")
		return
	elseif value(r, "isPregnant") == true then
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
	local fnClear = planetHub("StorageUIClearSelectedItems")
	pcall(fnClear)
	watch(tItem.sKey)
	tRun.nClearAt = now()
	step(tRun, "clear")
end

tSteps.clear = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	local tSeen = tRun.tSeen
	local bEmpty = fresh(tSeen, tRun.nClearAt) and tRun.sSeenWatch == tRun.sWatch and tSeen.tSel ~= nil and #tSeen.tSel == 0
	if not bEmpty and now() - tRun.nClearAt < T.CLEAR_WAIT then
		return
	end
	-- what the game showed before the select, to tell the new selection's data from it
	tRun.sBeforePrint = (tSeen ~= nil and tRun.sSeenWatch == tRun.sWatch) and tSeen.sPrint or nil
	local sId = value(rowPath(tItem.sKey), "id")
	if sId == nil or sId == "" then
		sId = tItem.sKey
	end
	local fnSelect = planetHub("StorageUISelectItem")
	local bOk, sErr = pcall(fnSelect, sId)
	if not bOk then
		skip(tRun, "unselectable", "select failed: " .. tostring(sErr))
		return
	end
	tItem.bSelected = true
	watch(tItem.sKey)
	tRun.nSelectAt = now()
	step(tRun, "select")
end

tSteps.select = function(tRun)
	local tItem = tRun.tItems[tRun.nIndex]
	if selectionData(tRun, tItem) ~= nil then
		tRun.nSettleAt = now()
		step(tRun, "settle")
		return
	end
	if now() - tRun.nSelectAt > T.SELECT_LIMIT then
		skip(tRun, "unselectable")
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
	if tRun.sBeforePrint ~= nil and tData.sPrint == tRun.sBeforePrint and now() - tRun.nSelectAt < T.ACCEPT_SAME then
		return
	end
	tItem.tVerdict = tData
	tItem.sDataPrint = tData.sPrint
	if tRun.sMode == "check" then
		result(tRun, "checked")
		return
	end
	if not tData.bTrade then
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
	local tData = selectionData(tRun, tItem)
	if tData == nil or tData.sPrint ~= tItem.sDataPrint then
		tItem.nResettles = tItem.nResettles + 1
		if tItem.nResettles > T.RESETTLES then
			skip(tRun, "unselectable", "its data kept changing")
			return
		end
		tRun.nSettleAt = now()
		step(tRun, "settle")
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
	if nNow - tRun.nPolled >= T.CONFIRM_POLL and not quiet() then
		tRun.nPolled = nNow
		if Engine.IsListed(tItem) then
			result(tRun, "listed", nil, tItem.sCapped and ("held to the game's " .. tItem.sCapped) or nil)
			return
		end
	end
	local tErr = tItem.tError
	if tErr ~= nil then
		if tErr.sName == "DidNotGetResponse" then
			if nNow - tErr.nAt >= T.LATE_CONFIRM then
				E.bNeedQuiet = true
				result(tRun, "timeout", "timeout", "DidNotGetResponse")
			end
		elseif tErr.sName == nil or tErr.sName == "Unknown" then
			if nNow - tErr.nAt >= T.REFUSE_GRACE then
				result(tRun, "refused", "refused", tErr.sName or ("code " .. tostring(tErr.nError)))
			end
		else
			result(tRun, "refused", "refused", tErr.sName)
		end
		return
	end
	if nNow - tRun.nSentAt >= T.CONFIRM_TIMEOUT then
		E.bNeedQuiet = true
		result(tRun, "timeout", "timeout")
	end
end

tSteps.pause = function(tRun)
	if now() - (tRun.nPauseFrom or 0) >= Engine.PaceSeconds(tRun) then
		step(tRun, "next")
		return true
	end
end

-- one frame of the run (the storage mode's Advance); a step that throws skips the animal
Engine.Tick = function(oMode)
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
	-- a step may hand on to the next in the same frame (wait -> find, settle -> send, pause -> next)
	for _ = 1, 4 do
		local fn = tSteps[tRun.sStep]
		if fn == nil or E.tRun ~= tRun then
			break
		end
		local bOk, vMore = pcall(fn, tRun)
		if not bOk then
			log("error", "run " .. tRun.nId .. ": step " .. tostring(tRun.sStep) .. " failed: " .. tostring(vMore))
			if tRun.tItems[tRun.nIndex] ~= nil and tRun.sStep ~= "next" then
				skip(tRun, "error", tostring(vMore))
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
	return send("TCM_EngineCaps", sReq, json({
		ok = #tMissing == 0, missing = tMissing, storage = E.oStorage ~= nil, online = bOnline,
		running = E.tRun ~= nil, version = 1,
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
	local tMissing = missing()
	if #tMissing > 0 then
		return refuseStart(sReq, "the game lacks " .. table.concat(tMissing, ", "))
	end
	if E.oStorage == nil then
		return refuseStart(sReq, "Animal Storage isn't open")
	end
	if tJob.sMode ~= "check" and online() == false then
		return refuseStart(sReq, "not in an online Franchise")
	end
	E.nRuns = E.nRuns + 1
	for _, t in ipairs(tJob.tItems) do
		t.sStatus = "pending"
	end
	local tRun = { nId = E.nRuns, sReq = sReq, sMode = tJob.sMode, tItems = tJob.tItems, tResults = tJob.tItems,
		nIndex = 0, sPhase = "running", sWatch = "", sWatchKey = "", nWatchSent = 0, nEmitted = 0 }
	E.tRun = tRun
	step(tRun, "next")
	log("info", "run " .. tRun.nId .. " started: " .. tRun.sMode .. ", " .. #tRun.tItems .. " animals")
	emit()
	return true
end

Engine.Stop = function()
	if E.tRun ~= nil then
		finish(E.tRun, "stopped", "stopped")
	end
end

Engine.OnSeen = function(sWatch, sText)
	local tRun = E.tRun
	if tRun == nil or sWatch ~= tRun.sWatch then
		return
	end
	local t = parseSeen(sText)
	if t ~= nil then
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

-- a server error (BEAST.Errors): counts only for the animal sent, the listing's request type, its first
Engine.OnServerError = function(nError, sName, nRequestType)
	local tRun = E.tRun
	local tItem = tRun and tRun.tItems[tRun.nIndex]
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
