-----------------------------------------------------------------------
--  TCM.MarketPeek: Refresh prices. Written new; PZ2QoL's market peek
--  (pz2qol.marketpeek.lua, d9e56bf) is the reference for the game facts
--  only.
--
--  Reads one species' market listings without leaving Animal Storage.
--  The game's Market data (api.planetHub.MarketUI*) fills
--  hubAnimalsData/animalMarketData for whatever display type is set, and
--  Animal Storage leaves it at None. A refresh:
--    1. keeps the Market's sort and filter settings;
--    2. sets the display to Market, filtered to the species and to CC
--       listings (the Market's own Credits filter: currency 0), to a
--       Fertility range when the page names one (Deep Market Refresh:
--       the game's own Fertility filter, 0 to 100 as its slider sends), sorted
--       by the column the page names (Time Remaining, most left first:
--       the order a fresh visit shows), and asks for the data (MarketUIRequestData), as the
--       Market tab does. The Market holds at most 120 listings a species,
--       which ones following its sort (the cap measured in the game), and the game keeps the
--       player's last Trading-tab sort, so a refresh sets its own; step 5
--       puts the player's back with the filters;
--    3. once the request is answered (no request pending for 10 frames;
--       when the game can't say, 3 s), tells the page "ready": the page
--       reads the rows;
--    4. turns to a page the page asks for, 1 to 9 (the Market's data
--       holds at most 10 pages, as measured; its paginator's 20 is a display
--       limit), the same way;
--    5. at the end (the page's Release, or 8 s without a word from it):
--       page 0 again if it paged; once that request is answered (at
--       most 5 s), the settings back and the display None. Paging asks
--       the server itself, and the display None with that request
--       pending left Animal Storage's list "Loading…" for good in the
--       game. Animal Storage closing ends it at once, without page 0,
--       as the game's own Market tab leaves.
--  One at a time and 3 s apart; never during an engine run, and no
--  engine run starts while one goes: one server request at a time. The
--  one exception is Buy: the page finds the listing on a page
--  shown and starts the engine's buy there (Shown); while it runs the
--  page stays, and the refresh waits for its end. Only
--  started by the page; Animal Storage closing ends it first. Each answer
--  carries the page's request id, so a late answer from one refresh can't
--  be taken for the next one's.
--
--  The rows are read by the page, never by Lua (the market list, not
--  Animal Storage's). State lives in the global TCMState.
-----------------------------------------------------------------------
local global       = _G
local api          = global.api
local pcall        = global.pcall
local type         = global.type
local tostring     = global.tostring
local tonumber     = global.tonumber
local ipairs       = global.ipairs
local setmetatable = global.setmetatable
local math         = global.math
local string       = global.string

local Peek = module(...)

-- the reference's timings (pz2qol.marketpeek.lua:30-34; seconds)
local T = {
	REQUEST_TIMEOUT = 20, -- for the server to answer
	RELEASE_TIMEOUT = 8,  -- for the page to read a page and say
	SETTLE_FRAMES = 10,   -- frames with nothing pending before "ready"
	UNKNOWN_WAIT = 3,     -- when the game can't say whether a request is pending
	COOLDOWN = 3,         -- between two refreshes
	MAX_PAGES = 10,       -- the Market's data holds at most 10 pages (0-based; measured in the game)
	CLOSE_TIMEOUT = 5,    -- for page 0's request at the end
}
Peek.T = T
-- The sort, as measured in game (build 1.0.14.1067620): the Market shows isUp true for highest
-- first. MarketUISetSortCategory(id, b) on the column already sorted shows isUp `not b`, as the game's
-- header passes it (startscreen.globe.animalmarkethubmode.lua:314-319); on a column newly sorted it
-- ignores b and sorts lowest first. So a sort is set with two calls of `not isUp`: the first selects the
-- column, the second sets the direction (sortBy). The page keeps a capped species only when the Market
-- shows this isUp (market.js SORT_IS_UP). On the time column isUp true is most time left first, the order a
-- fresh visit shows (measured in the game: the Trading tab after a refresh read timeCategory isUp true, rows 11:59:51 down)
Peek.SORT_IS_UP = true

-- sort the Market by column sId with the header showing bIsUp: two calls (see SORT_IS_UP)
local function sortBy(h, sId, bIsUp)
	h.MarketUISetSortCategory(sId, not bIsUp)
	h.MarketUISetSortCategory(sId, not bIsUp)
end

-- the calls a refresh needs (the others are used when the game has them)
local REQUIRED = { "MarketUISetDisplayType", "MarketUIResetFiltersToDefault", "MarketUISetSpeciesFilter",
	"MarketUIApplyFilters", "MarketUIRequestData", "MarketUISetPage" }

local S = global.TCMState
if type(S) ~= "table" then
	S = {}
	global.TCMState = S
end
if type(S.tPeek) ~= "table" then
	S.tPeek = { tAttached = setmetatable({}, { __mode = "k" }), oView = nil, oStorage = nil, tRun = nil, nLastStart = nil }
end
local P = S.tPeek

local function now()
	local bOk, n = pcall(function()
		return api.time.PerformanceTimeToMilliseconds(api.time.GetPerformanceTimer()) / 1000
	end)
	return (bOk and type(n) == "number") and n or 0
end

local Log = nil
local function log(sLevel, sText)
	if Log == nil then
		local bOk, t = pcall(global.require, "BEAST.Log")
		Log = (bOk and type(t) == "table") and t or false
	end
	if Log then
		pcall(Log.Append, sLevel, "TradeCenterMaster", "prices: " .. sText)
	end
end

local function hub()
	local bOk, t = pcall(function() return api.planetHub end)
	return (bOk and type(t) == "table") and t or nil
end

-- the first call this game lacks, or nil
local function missing()
	local h = hub()
	if h == nil then
		return "api.planetHub"
	end
	for _, s in ipairs(REQUIRED) do
		if type(h[s]) ~= "function" then
			return "api.planetHub." .. s
		end
	end
	if h.AnimalMarketDisplay_Market == nil or h.AnimalMarketDisplay_None == nil then
		return "api.planetHub.AnimalMarketDisplay_Market"
	end
	return nil
end

local function send(sReq, sState, sDetail)
	local oView = P.oView
	if oView ~= nil then
		pcall(oView.TriggerEventAtNextAdvance, oView, "TCM_PeekState", sReq or "", sState, sDetail or "")
	end
end

-- the engine's run, through its module (loaded beside this one)
local function engineRunning()
	-- through require, as the registration reaches it: the game keeps a module in package.loaded under its name
	-- lower-cased (BEAST's lab), so the engine's look-up of this module as written found nothing in the game. This look-up of the engine is untried there (Lilith on #29)
	local bReq, Engine = pcall(global.require, "TCM.Engine")
	if not bReq then
		return false
	end
	if type(Engine) ~= "table" or type(Engine.State) ~= "function" then
		return false
	end
	local bOk, E = pcall(Engine.State)
	return bOk and type(E) == "table" and E.tRun ~= nil
end

-- a refresh is going: the engine starts no run (one server request at a time)
Peek.Busy = function()
	return P.tRun ~= nil
end

-- the Market shows a page and its request is answered: the engine's buy runs then, and only then.
-- While it runs the page waits: no other page, and no end for want of a word from the page
Peek.Shown = function()
	return P.tRun ~= nil and P.tRun.sState == "ready"
end

-- a note added to the end's detail
local function addDetail(tRun, sNote)
	tRun.sEndDetail = (tRun.sEndDetail ~= nil and tRun.sEndDetail ~= "") and (tRun.sEndDetail .. "; " .. sNote) or sNote
end

-- the run's end: the settings back, the display None, the page told how it ended
local function settle(tRun)
	P.tRun = nil
	local h = hub()
	if h ~= nil then
		-- a Fertility range this refresh set goes first, so the Market never opens filtered to it even
		-- if the settings below don't hold the gene filters (Deep Market Refresh)
		if tRun.tFertility ~= nil and type(h.MarketUISetFilterValue) == "function" then
			pcall(h.MarketUISetFilterValue, h.MarketFilterType_FertilityMin, 0)
			pcall(h.MarketUISetFilterValue, h.MarketFilterType_FertilityMax, 100)
		end
		-- the settings back; if that fails, the filters reset, so the Market never opens filtered to one
		-- species (the game reloads its own settings only once its tab has saved some; Old Man on #14)
		local bRestored = false
		if tRun.tSaved ~= nil and type(h.MarketUISetSortFilterSettings) == "function" then
			bRestored = pcall(h.MarketUISetSortFilterSettings, tRun.tSaved)
		end
		if not bRestored then
			pcall(h.MarketUIResetFiltersToDefault)
		end
		-- the player's sort back: the settings above don't hold it (inferred, never measured). None sorted before: the game
		-- has no call to clear a sort, so the refresh's stays
		if tRun.sPrevSort ~= nil and type(h.MarketUISetSortCategory) == "function" then
			pcall(sortBy, h, tRun.sPrevSort, tRun.bPrevUp)
		end
		pcall(function() h.MarketUISetDisplayType(h.AnimalMarketDisplay_None) end)
	end
	local sState, sDetail = tRun.sEnd, tRun.sEndDetail
	log(sState == "done" and "info" or "warn", tostring(tRun.sReq) .. " " .. sState .. (sDetail ~= nil and sDetail ~= "" and (": " .. sDetail) or ""))
	send(tRun.sReq, sState, sDetail)
end

-- put the Market back as it was, and tell the page how it ended. A refresh that paged turns to page 0
-- first and ends once that request is answered (Tick): MarketUISetPage asks the server itself (the
-- Market tab's own paging calls only it), and the display None with the request pending left Animal
-- Storage's list "Loading…" in the game. bNow: Animal Storage is closing, and its Advance (Tick) stops,
-- so the run ends now, without page 0, as the game's own Market tab leaves (its TransitionOut). An end
-- asked for while closing changes nothing, except bNow, which says page 0 was cut short (Kitten on #15)
local function finish(sState, sDetail, bNow)
	local tRun = P.tRun
	if tRun == nil then
		return
	end
	if tRun.sState == "closing" then
		if bNow then
			addDetail(tRun, "Animal Storage closed before page 0 loaded")
			settle(tRun)
		end
		return
	end
	tRun.sEnd, tRun.sEndDetail = sState, sDetail
	local h = hub()
	if not bNow and tRun.nPage > 0 and h ~= nil then
		-- the Market tab opens on its first page again
		tRun.sState, tRun.nAsked, tRun.nFrames, tRun.nQuiet = "closing", now(), 0, 0
		if pcall(h.MarketUISetPage, 0) then
			return
		end
	end
	settle(tRun)
end
Peek.Finish = finish

-- the page's Start: species uid (the game's species list's speciesUID); the id of the column to sort by,
-- highest first (the Market's categories context names it; none: the Market's sort is left as it is); and
-- the player's sort before, its column id and isUp, put back at the end
-- a Fertility range from the page, whole numbers 0 <= min <= max <= 100, else nil (none asked)
local function fertilityRange(vMin, vMax)
	local nMin, nMax = tonumber(vMin), tonumber(vMax)
	if nMin == nil or nMax == nil or nMin ~= math.floor(nMin) or nMax ~= math.floor(nMax) then
		return nil
	end
	if nMin < 0 or nMax > 100 or nMin > nMax then
		return nil
	end
	-- whole numbers as integers: a number from the page can come as a float (56.0), which would print "56.0"
	return { math.floor(nMin), math.floor(nMax) }
end

-- Deep Market Refresh: the page names a read's Fertility range in its own event just before the read's Start (in the game,
-- a Start event of 7 arguments never reached Lua, so every refresh went unanswered; the game's own events take at
-- most 5). Kept for that request's Start only
Peek.Range = function(sReq, vMin, vMax)
	P.tRange = { sReq = tostring(sReq or ""), vMin = vMin, vMax = vMax }
end

Peek.Start = function(sReq, vUid, vSort, vPrevSort, vPrevUp)
	sReq = tostring(sReq or "")
	local sSort = type(vSort) == "string" and string.match(vSort, "^[%w_]+$") or nil
	local sPrevSort = type(vPrevSort) == "string" and string.match(vPrevSort, "^[%w_]+$") or nil
	-- this request's Fertility range, if the page named one (Peek.Range); another request's is dropped
	local tAsked = P.tRange
	P.tRange = nil
	local tFertility = nil
	if tAsked ~= nil and tAsked.sReq == sReq then
		tFertility = fertilityRange(tAsked.vMin, tAsked.vMax)
		if tFertility == nil then
			return send(sReq, "failed", "a Fertility range that isn't 0 to 100")
		end
	end
	if P.tRun ~= nil then
		return send(sReq, "busy", "a refresh is going")
	end
	if P.oStorage == nil then
		return send(sReq, "failed", "Animal Storage isn't open")
	end
	if engineRunning() then
		return send(sReq, "busy", "a run is going")
	end
	if vUid == nil or vUid == "" then
		return send(sReq, "failed", "no species id")
	end
	local nNow = now()
	if P.nLastStart ~= nil and nNow - P.nLastStart < T.COOLDOWN then
		return send(sReq, "busy", "too soon after the last refresh")
	end
	local sMissing = missing()
	if sMissing ~= nil then
		return send(sReq, "failed", "the game lacks " .. sMissing)
	end
	local h = hub()
	if tFertility ~= nil and (type(h.MarketUISetFilterValue) ~= "function" or h.MarketFilterType_FertilityMin == nil
		or h.MarketFilterType_FertilityMax == nil) then
		return send(sReq, "failed", "the game lacks the Market's Fertility filter")
	end
	P.nLastStart = nNow
	local tRun = { sReq = sReq, nPage = 0, sState = "requested", nAsked = nNow, nFrames = 0, nQuiet = 0 }
	pcall(function() tRun.tSaved = h.MarketUIGetSortFilterSettings() end)
	P.tRun = tRun
	local bOk, sErr = pcall(function()
		h.MarketUISetDisplayType(h.AnimalMarketDisplay_Market)
		h.MarketUIResetFiltersToDefault()
		if type(h.MarketUIClearFilterText) == "function" then
			h.MarketUIClearFilterText()
		end
		if type(h.MarketUIClearSourceFilter) == "function" then
			h.MarketUIClearSourceFilter()
		end
		h.MarketUISetSpeciesFilter({ vUid })
		-- CC listings only: the Market's own Credits filter sends currency 0
		if type(h.MarketUISetFilterValue) == "function" and h.MarketFilterType_Currency ~= nil then
			h.MarketUISetFilterValue(h.MarketFilterType_Currency, 0)
		end
		-- Deep Market Refresh: one Fertility range, as the game's Fertility slider sends it
		if tFertility ~= nil then
			tRun.tFertility = tFertility
			h.MarketUISetFilterValue(h.MarketFilterType_FertilityMin, tFertility[1])
			h.MarketUISetFilterValue(h.MarketFilterType_FertilityMax, tFertility[2])
		end
		if sSort ~= nil and type(h.MarketUISetSortCategory) == "function" then
			tRun.sPrevSort, tRun.bPrevUp = sPrevSort, vPrevUp == true
			sortBy(h, sSort, Peek.SORT_IS_UP)
			tRun.sSort = sSort
		end
		h.MarketUIApplyFilters()
		h.MarketUIRequestData()
	end)
	if not bOk then
		finish("failed", "the game refused the request: " .. tostring(sErr))
		return
	end
	log("info", sReq .. " asked for species " .. tostring(vUid)
		.. (tFertility ~= nil and (", Fertility " .. tFertility[1] .. "-" .. tFertility[2]) or "") .. (tRun.sSort and (", sorted by " .. tRun.sSort .. ", highest first") or ", the Market's sort as it is"))
	-- the page keeps a capped species only when the sort was made (its detail "sorted"): the header can't say,
	-- since the game leaves the column marked sorted from an earlier refresh (Old Man on #16). A Fertility range
	-- set is said after it (";F56-75"), so the page knows the read is the range it asked for
	send(sReq, "loading", (tRun.sSort and "sorted" or "0")
		.. (tFertility ~= nil and (";F" .. tFertility[1] .. "-" .. tFertility[2]) or ""))
end

-- the page has read the page on show and wants page n (0-based, 1 to 9)
Peek.Page = function(sReq, vPage)
	local tRun = P.tRun
	if tRun == nil or tRun.sReq ~= tostring(sReq or "") then
		return send(sReq, "failed", "no such refresh")
	end
	if tRun.sState ~= "ready" then
		return send(sReq, "busy", "the last page is still loading")
	end
	if engineRunning() then
		return send(sReq, "busy", "a run is going")
	end
	local n = tonumber(vPage)
	if n == nil or n ~= math.floor(n) or n < 1 or n >= T.MAX_PAGES then
		return send(sReq, "failed", "no such page: " .. tostring(vPage))
	end
	local h = hub()
	tRun.sState, tRun.nAsked, tRun.nFrames, tRun.nQuiet, tRun.nPage = "requested", now(), 0, 0, n
	local bOk, sErr = pcall(h.MarketUISetPage, n)
	if not bOk then
		finish("failed", "the game refused page " .. n .. ": " .. tostring(sErr))
		return
	end
	send(sReq, "loading", tostring(n))
end

-- the page is done (or gave up): the Market back as it was. A buy still running keeps the page it acts on:
-- the end waits for the engine's (Tick; Old Man on #29)
Peek.Release = function(sReq)
	local tRun = P.tRun
	if tRun ~= nil and tRun.sReq == tostring(sReq or "") then
		if tRun.sState == "ready" and engineRunning() then
			tRun.bReleased = true
			return
		end
		finish("done", "")
	end
end

-- one frame of waiting for the request asked at tRun.nAsked: true once nothing has been pending for
-- SETTLE_FRAMES frames
local function answered(tRun, nAge)
	local h = hub()
	local bPending = nil
	if h ~= nil and type(h.MarketUIHasPendingDataRequests) == "function" then
		local bOk, b = pcall(h.MarketUIHasPendingDataRequests)
		if bOk and type(b) == "boolean" then
			bPending = b
		end
	end
	if bPending == nil then
		-- the game can't say: a fixed few seconds (reference :193-196)
		bPending = nAge < T.UNKNOWN_WAIT
	end
	if bPending or tRun.nFrames < 3 then
		tRun.nQuiet = 0
	else
		tRun.nQuiet = tRun.nQuiet + 1
	end
	return tRun.nQuiet >= T.SETTLE_FRAMES
end

-- one frame (the storage mode's Advance)
Peek.Tick = function()
	local tRun = P.tRun
	if tRun == nil then
		return
	end
	tRun.nFrames = tRun.nFrames + 1
	local nAge = now() - tRun.nAsked
	if tRun.sState == "requested" then
		if answered(tRun, nAge) then
			tRun.sState = "ready"
			tRun.nReady = now()
			send(tRun.sReq, "ready", tostring(tRun.nPage))
		elseif nAge > T.REQUEST_TIMEOUT then
			finish("failed", "the market didn't answer in " .. T.REQUEST_TIMEOUT .. " s")
		end
	elseif tRun.sState == "closing" then
		-- page 0's request (finish): the end once it's answered, or after CLOSE_TIMEOUT all the same
		if answered(tRun, nAge) then
			settle(tRun)
		elseif nAge > T.CLOSE_TIMEOUT then
			addDetail(tRun, "page 0 didn't load in " .. T.CLOSE_TIMEOUT .. " s")
			settle(tRun)
		end
	elseif tRun.sState == "ready" then
		-- a buy on the page shown: the page's 8 s count from its end, and a Release made meanwhile takes effect then
		if engineRunning() then
			tRun.nReady = now()
		elseif tRun.bReleased then
			finish("done", "")
		elseif now() - tRun.nReady > T.RELEASE_TIMEOUT then
			finish("done", "the page didn't say it was done")
		end
	end
end

-- the hub view (BEAST onPage): its listeners, once per view. Callbacks get (callback argument,
-- event arguments...): the view goes in as the callback argument (pz2qol.marketpeek.lua:289-305)
Peek.Attach = function(oView)
	P.oView = oView
	if P.tAttached[oView] then
		return
	end
	P.tAttached[oView] = true
	local function on(sEvent, nArgs, fn)
		pcall(oView.AddEventListener, oView, sEvent, nArgs, function(_, ...)
			P.oView = oView
			local bOk, sErr = pcall(fn, ...)
			if not bOk then
				log("error", sEvent .. " failed: " .. tostring(sErr))
				if P.tRun ~= nil then
					finish("failed", tostring(sErr))
				end
			end
		end, oView)
	end
	on("TCM_PeekRange", 3, function(sReq, vMin, vMax) Peek.Range(sReq, vMin, vMax) end)
	on("TCM_PeekStart", 5, function(sReq, vUid, vSort, vPrevSort, vPrevUp) Peek.Start(sReq, vUid, vSort, vPrevSort, vPrevUp) end)
	on("TCM_PeekPage", 2, function(sReq, vPage) Peek.Page(sReq, vPage) end)
	on("TCM_PeekRelease", 1, function(sReq) Peek.Release(sReq) end)
end

-- Animal Storage opening and closing (BEAST hooks): closing puts the Market back first
Peek.OnStorageIn = function(oMode)
	P.oStorage = oMode
end

Peek.OnStorageOut = function(oMode)
	if P.tRun ~= nil then
		finish("failed", "Animal Storage closed", true)
	end
	if oMode == nil or P.oStorage == oMode then
		P.oStorage = nil
	end
end

-- for tests and BEAST Debug
Peek.State = function()
	return P
end
