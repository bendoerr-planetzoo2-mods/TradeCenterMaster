// Trade Center Master: Refresh prices, the page side (spec 6.8; release 1 plan T6). Written new; PZ2QoL's
// checkMarketFor (lister.js, d9e56bf) is the reference for the game facts only (plan 3.9, 5.2).
//
// One species at a time: Lua (tcm.marketpeek.lua) shows the Market's data filtered to the species and to CC
// listings, and says "ready" once the server has answered; this page reads the rows on show, asks for the next
// page, and so on, then lets Lua put the Market back. Only a refresh that read every page the Market shows
// replaces the species in the price book; one that stopped early changes nothing (spec 6.8). Each listing's
// seller profile says whether it's the player's own (isOwn). Animal Storage stays on screen throughout. With Deep
// Market Refresh on (a global setting), a species is read four times, each filtered to a Fertility range.
// No game imports at the top: the game's DataStore is loaded only in the game, so Node tests this.
import { createPriceBook, readListing } from './pricebook.js';
import { speciesId } from './species.js';
import { zoopediaIcons } from './specieslist.js';

// range: a read's Fertility range, sent just before its Start (Deep Market Refresh). Not in the Start: a Start of 7
// arguments never reached Lua and every refresh went unanswered (S34); the game's own events take at most 5
export const EVENTS = Object.freeze({
    start: 'TCM_PeekStart', page: 'TCM_PeekPage', release: 'TCM_PeekRelease', state: 'TCM_PeekState', range: 'TCM_PeekRange',
});
// Lua's loading detail: "sorted" when it made the sort calls, then ";F<min>-<max>" for a Fertility range it set
const madeSort = detail => String(detail || '').split(';')[0] === 'sorted';
const setRange = (detail, range) => String(detail || '').split(';').includes(`F${range[0]}-${range[1]}`);
export const MARKET_DATA = Object.freeze(['hubAnimalsData', 'animalMarketData']);
export const MARKET_LIST = Object.freeze(['hubAnimalsData', 'animalMarketData', 'list']);
export const SPECIES_LIST = Object.freeze(['hubAnimalsData', 'species']);
// the reference's timings (lister.js:267-271)
// The Market's data holds at most 10 pages of 12 rows: 120 listings, which ones depending on its sort (S26b 4.1;
// owner). The paginator's 20 is a display limit, not the data's (AnimalMarketMarket.js:279)
export const MAX_PAGES = 10;
export const PAGE_ROWS = 12;
// The sort a refresh asks for: Time Remaining, most time left first, the order the Market shows on a fresh visit
// (UI list item 1; spec 11.1 cc). The game has no call that clears a sort: its Reset filters leaves the sort, and only
// a restart shows the Market unsorted, newest listing first, which is Time Remaining's order (S30). So a capped species
// keeps its newest 120 listings, a spread of genetics, where Genetic Ratings gave only its top. The columns, each with
// its id, isSelected and isUp (AnimalMarketAndStorageSchema.js:496-560; ContextUtil.js:153-164)
export const CATEGORIES = Object.freeze(['hubAnimalsData', 'animalMarketData', 'categories']);
export const SORT_CATEGORY = 'timeCategory';
export const CATEGORY_NAMES = Object.freeze(['speciesCategory', 'genderCategory', 'maturityCategory', 'ratingsCategory',
    'appealCategory', 'sizeCategory', 'longevityCategory', 'fertilityCategory', 'immunityCategory', 'timeCategory', 'priceCategory']);
export const PAGE_GAP_MS = 400;     // between two pages, as a player pages
export const REFRESH_GAP_MS = 3500; // between two species' refreshes on a desk: Lua refuses one within 3 s of the last
export const ANSWER_MS = 3000;      // for Lua's first answer
export const LOAD_MS = 30000;       // for a page to load
export const RELEASE_MS = 8000;     // for Lua to put the Market back: after paging, page 0's request first (at most 5 s, S26a 4.4)
export const READ_TRIES = 10;       // a page's rows reach this page a frame or two after Lua's "ready"
export const READ_GAP_MS = 150;
export const UID_TRIES = 10;        // the species list fills a moment after it's first bound
// Deep Market Refresh's reads (owner): Fertility takes 7 values, 0, 17, 33, 50, 67, 83 and 100%, and these four
// ranges hold about 20%, 34%, 26% and 20% of listings (the medal survey's unfiltered reads, 128 listings), so each
// fills its 120 at about 350 listings a species; no edge sits on a value, so how the game counts an edge can't drop
// one. As the game's Fertility slider sends them, 0 to 100
export const FERTILITY_RANGES = Object.freeze([[0, 55], [56, 75], [76, 90], [91, 100]].map(r => Object.freeze(r)));
// the range a listing's Fertility (genes.fertility, 0 to 1) is in, or null without one (a shoal)
export function fertilityRangeOf(genes) {
    const f = genes ? genes.fertility : undefined;
    if (typeof f !== 'number' || !Number.isFinite(f)) return null;
    const pct = f * 100;
    return FERTILITY_RANGES.find(([, hi]) => pct <= hi + 0.5) || FERTILITY_RANGES[FERTILITY_RANGES.length - 1];
}
export const UID_GAP_MS = 100;

// env: { engine: { on, trigger }, read(path, field), children(path) -> child contexts (paths), book (a price
//        book), now(), setTimeout, clearTimeout, pageId, deep() -> Deep Market Refresh is on (optional) }
export function createMarket(env) {
    const book = env.book;
    let nReq = 0;
    let going = null;                        // the refresh or find going: { species }
    const waiters = new Set();               // { req, accept, resolve, timer }
    const sleep = ms => new Promise(resolve => env.setTimeout(resolve, ms));

    function onState(req, state, detail) {
        for (const w of [...waiters]) {
            if (w.req === req && w.accept.includes(state)) {
                waiters.delete(w);
                env.clearTimeout(w.timer);
                w.resolve({ state, detail });
            }
        }
    }

    // Lua's next answer to this refresh among accept, or { state: 'timeout' }
    function answer(req, accept, ms) {
        return new Promise(resolve => {
            const w = { req, accept, resolve };
            w.timer = env.setTimeout(() => {
                waiters.delete(w);
                resolve({ state: 'timeout' });
            }, ms);
            waiters.add(w);
        });
    }

    // the species' id in the game's species list (what the Market's species filter takes)
    async function uidOf(species) {
        const id = speciesId(species);
        for (let i = 0; i < UID_TRIES; i++) {
            for (const ctx of env.children(SPECIES_LIST)) {
                if (speciesId(env.read(ctx, 'speciesName')) === id) {
                    const uid = env.read(ctx, 'speciesUID');
                    if (uid !== undefined && uid !== null && uid !== '') return uid;
                }
            }
            await sleep(UID_GAP_MS);
        }
        return undefined;
    }

    // a market row as BEAST's row helper gives one (get, getAt), for readAnimal and readListing
    const rowOf = ctx => ({
        get: field => env.read(ctx, field),
        getAt: (path, field) => env.read(ctx.concat(path), field),
    });

    const rowsOf = species => env.children(MARKET_LIST).filter(ctx => speciesId(env.read(ctx, 'species')) === speciesId(species));

    // what the Market shows now: row ids are screen slots, reused on every page, so a new page is told by content
    const signature = () => env.children(MARKET_LIST).map(ctx => [
        env.read(ctx, 'name'), env.read(ctx, 'auctionPrice'), env.read(ctx.concat(['genetics', 'size']), 'value'),
        env.read(ctx.concat(['genetics', 'longevity']), 'value'),
    ].join(',')).join('|');

    // a column's state in the Market's header
    const column = name => {
        const at = CATEGORIES.concat([name]);
        return { column: name, id: env.read(at, 'id'), isSelected: env.read(at, 'isSelected') === true, isUp: env.read(at, 'isUp') };
    };

    // the player's sort before a refresh, or null when no column is selected. The game leaves the refresh's column
    // marked selected after a refresh puts the player's sort back (S26c: two columns read selected, the rows in the player's
    // order), so another selected column is taken first
    function playerSort() {
        const selected = CATEGORY_NAMES.map(column).filter(c => c.isSelected);
        const c = selected.find(s => s.column !== SORT_CATEGORY) || selected[0];
        return c ? { column: c.column, id: c.id, isUp: c.isUp } : null;
    }

    // the page on show once its rows have reached this page and settled: rows of the species, fresh, and the same
    // rows and content on two reads in a row, READ_GAP_MS apart (Gameface may fill a list part-way: a page caught
    // half-drawn would replace the species with part of it; Old Man and Kitten on #14). settled false if it never did
    async function readShown(species, isFresh) {
        let rows = [];
        let lastSig = null;
        let lastCount = -1;
        for (let i = 0; i < READ_TRIES; i++) {
            rows = rowsOf(species);
            const sig = signature();
            if (rows.length && isFresh() && sig === lastSig && rows.length === lastCount) return { rows, settled: true };
            lastSig = sig;
            lastCount = rows.length;
            await sleep(READ_GAP_MS);
        }
        return { rows, settled: false };
    }

    // One read of the Market for a species: Lua shows it (filtered to range, a Fertility [min, max], when given),
    // the page reads every page it shows, then Lua puts the Market back. The book isn't touched here. { complete,
    // entries, pages, truncated, sorted, sortInfo, oddPages, reason, detail }. onPage({ page, pages, listings }) after
    // each page read. complete: every page the Market showed was read. With a range, a Market that stays empty through
    // the reads and counts 0 pages is a range with no listings, read whole (Deep Market Refresh); without one, an empty
    // Market changes nothing, as before (Lilith on #14)
    async function readOnce(species, uid, range, onPage) {
        nReq += 1;
        const req = `P${env.pageId}_${nReq}`;
        let luaDone = false;
        let started = false;
        try {
            // the column to sort by, as the game's own header sends it: its id is the game's, read, not written here
            const sortId = env.read(CATEGORIES.concat([SORT_CATEGORY]), 'id');
            const sort = typeof sortId === 'string' && /^\w+$/.test(sortId) ? sortId : '';
            // the player's sort now, for Lua to put back at the end (the Market's saved settings don't hold it, S26c)
            const before = playerSort();
            const beforeId = before && typeof before.id === 'string' && /^\w+$/.test(before.id) ? before.id : '';
            let reply = answer(req, ['loading', 'ready', 'busy', 'failed'], ANSWER_MS);
            if (range) env.engine.trigger(EVENTS.range, req, range[0], range[1]);
            env.engine.trigger(EVENTS.start, req, uid, sort, beforeId, !!(before && before.isUp === true));
            started = true;
            let r = await reply;
            // Lua says whether it made the sort calls (tcm.marketpeek.lua: loading "sorted"), and the range it set
            const sorted = r.state === 'loading' && madeSort(r.detail);
            // a range asked for and not set: the read would be the whole Market, not the range (never kept)
            if (range && r.state === 'loading' && !setRange(r.detail, range)) return { complete: false, reason: 'norange', detail: r.detail, pages: 0 };
            if (r.state === 'loading') r = await answer(req, ['ready', 'failed', 'busy'], LOAD_MS);
            if (r.state !== 'ready') {
                luaDone = r.state !== 'timeout';
                return { complete: false, reason: r.state === 'timeout' ? 'noanswer' : r.state, detail: r.detail, pages: 0 };
            }
            const entries = [];
            let pagesRead = 0;
            let rowsRead = 0;
            const pageRows = [];                 // each page's row count
            let shown = null;                    // the sort's column on page 0: selected, and its isUp
            let lastSig = null;
            let known;
            for (let page = 0; ; page++) {
                const prev = lastSig;
                const { rows, settled } = await readShown(species, () => {
                    // page 0: the Market is filtered to the species, so a row of another means the filter hasn't
                    // taken yet (Kitten on #14)
                    if (page === 0) return env.children(MARKET_LIST).every(ctx => speciesId(env.read(ctx, 'species')) === speciesId(species));
                    const index = env.read(MARKET_DATA, 'pageIndex');
                    return (typeof index !== 'number' || index === page) && signature() !== prev;
                });
                known = env.read(MARKET_DATA, 'pages');
                // a Fertility range with no listings: nothing on show through every read, and the game counts 0 pages
                if (range && page === 0 && !settled && rows.length === 0 && env.children(MARKET_LIST).length === 0 && known === 0) {
                    return { complete: true, entries: [], pages: 0, truncated: false, sorted, oddPages: 0, sortInfo: { asked: sort || null, sorted, shown: null, before } };
                }
                // without the game's page count, the end can't be told from a slow page: never complete (the
                // schema declares it, AnimalMarketAndStorageSchema.js:491; Old Man on #14)
                if (!(typeof known === 'number' && known > 0)) return { complete: false, reason: 'nocount', detail: String(known), pages: pagesRead };
                // a page that never settled changes nothing (spec 6.8). Nothing of the species on page 0: the rows may
                // not have come yet, or the Market may still show another filter's; taken as a page with none, a
                // complete refresh would empty the species, so a species with none listed keeps its last prices
                // (Lilith on #14)
                if (!settled) {
                    const empty = page === 0 && env.children(MARKET_LIST).length === 0;
                    return { complete: false, reason: empty ? 'empty' : 'pagestale', pages: pagesRead };
                }
                lastSig = signature();
                if (page === 0) shown = column(SORT_CATEGORY);
                pagesRead += 1;
                rowsRead += rows.length;
                pageRows.push(rows.length);
                for (const ctx of rows) {
                    const e = readListing(rowOf(ctx), { read: env.read });
                    if (e) entries.push(e);
                }
                // the caller's progress: a throw there is the caller's, and never stops the read
                if (typeof onPage === 'function') {
                    try {
                        onPage({ page: pagesRead, pages: Math.min(MAX_PAGES, known), listings: entries.length });
                    } catch (e) { /* the caller's */ }
                }
                if (page + 1 >= Math.min(MAX_PAGES, known)) break;
                await sleep(PAGE_GAP_MS);
                reply = answer(req, ['loading', 'ready', 'failed', 'busy'], ANSWER_MS);
                env.engine.trigger(EVENTS.page, req, page + 1);
                r = await reply;
                if (r.state === 'loading') r = await answer(req, ['ready', 'failed', 'busy'], LOAD_MS);
                if (r.state !== 'ready') {
                    luaDone = r.state === 'failed';
                    return { complete: false, reason: r.state === 'timeout' ? 'noanswer' : r.state, detail: r.detail, pages: pagesRead };
                }
            }
            // truncated: the Market may hold more than it showed: 10 full pages (120 rows), or a page count over 10
            // (deviation 16). 10 pages with fewer rows are the whole Market (Old Man on BEAST#69). oddPages: pages
            // before the last whose row count isn't PAGE_ROWS, a sign the Market's page size changed and the 120-row
            // test with it (Old Man on #16). sortInfo: the column asked for (its id, or null when the game named none)
            // and the sort the Market showed, so a truncated result says which 120 it is (Kitten on #16)
            return {
                complete: true, entries, pages: pagesRead, sorted,
                truncated: known > MAX_PAGES || (pagesRead >= MAX_PAGES && rowsRead >= MAX_PAGES * PAGE_ROWS),
                oddPages: pageRows.slice(0, -1).filter(n => n !== PAGE_ROWS).length,
                sortInfo: { asked: sort || null, sorted, shown, before },
            };
        }
        finally {
            if (started && !luaDone) {
                const done = answer(req, ['done', 'failed'], RELEASE_MS);
                env.engine.trigger(EVENTS.release, req);
                await done;
            }
        }
    }

    // Refresh prices for one species: { complete, kept, dropped, pages, listings, truncated, deep, parts, reason }.
    // onProgress({ page, pages, listings, part, parts, range }), if given, after each page read: the pages read and to
    // read of the read going, the listings so far; with Deep Market Refresh also the read's place (part of parts) and
    // its Fertility range (UI list item 33). complete: every read was whole and the book now holds them; else the book
    // is as it was (spec 6.8).
    // Deep Market Refresh (a global setting, off at first; owner): the Market holds at most 120 listings a species, so
    // the refresh reads it four times, each filtered to a Fertility range (FERTILITY_RANGES), and keeps them all, up
    // to 480. A shoal has no genes to filter on: a species the book knows as shoals is read once, unfiltered, and so is
    // one whose four reads all came back empty (shoals the book hasn't seen yet, or a species with none listed)
    async function refresh(species, onProgress) {
        if (going) return { complete: false, reason: 'busy', pages: 0 };
        going = { species };
        try {
            const uid = await uidOf(species);
            if (uid === undefined) return { complete: false, reason: 'nouid', pages: 0 };
            const shoals = book.forSpecies(species).some(e => e.isShoal);
            const deep = typeof env.deep === 'function' && env.deep() === true && !shoals;
            const reads = deep ? FERTILITY_RANGES : [null];
            const parts = [];
            let merged = 0;
            let lastStart = null;
            // Lua refuses a start within 3 s of the last (tcm.marketpeek.lua COOLDOWN): each read waits for it
            const read = async (range, i, n) => {
                if (lastStart !== null) await sleep(Math.max(0, REFRESH_GAP_MS - (env.now() - lastStart)));
                lastStart = env.now();
                return readOnce(species, uid, range, p => {
                    if (typeof onProgress !== 'function') return;
                    onProgress({ ...p, listings: merged + p.listings, ...(n > 1 ? { part: i + 1, parts: n, range } : {}) });
                });
            };
            for (let i = 0; i < reads.length; i++) {
                const part = await read(reads[i], i, reads.length);
                if (!part.complete) return { ...part, complete: false, pages: parts.reduce((a, p) => a + p.pages, 0) + (part.pages || 0), ...(deep ? { part: i + 1, range: reads[i] } : {}) };
                parts.push({ ...part, range: reads[i] });
                merged += part.entries.length;
            }
            // all four Fertility reads empty: shoals or none listed; once more unfiltered decides
            if (deep && parts.every(p => p.entries.length === 0)) {
                const part = await read(null, 0, 1);
                if (!part.complete) return { ...part, complete: false };
                return keep(species, [{ ...part, range: null }], false);
            }
            return keep(species, parts, deep);
        }
        finally {
            going = null;
        }
    }

    // the reads of one refresh into the book: each listing once (a listing is in one Fertility range, its key once
    // across them); a read cut at 120 is kept only from a known sort (below). { complete, ... } as refresh says
    function keep(species, parts, deep) {
        // a capped read is kept only from a known 120, the newest listings: only when Lua made the sort calls, which
        // S26c measured to sort as asked (two calls). No id to ask with, or a game without the call, and the book
        // stays as it was (Old Man on #16). The header (shown) is a record only: the game leaves the column marked
        // sorted from an earlier refresh, so it can't confirm this one. So the gate trusts the game to sort as
        // measured on build 1.0.14.1067620; a first-row check would catch a later build that doesn't, and is left as
        // an option (Lilith on #16). A read of 120 or fewer is whole, whatever the order
        const cut = parts.find(p => p.truncated && !p.sorted);
        if (cut) return { complete: false, reason: 'sortmismatch', pages: parts.reduce((a, p) => a + p.pages, 0), sort: cut.sortInfo };
        const seen = new Set();
        const entries = [];
        for (const p of parts) {
            for (const e of p.entries) {
                if (seen.has(e.key)) continue;
                seen.add(e.key);
                entries.push(e);
            }
        }
        const { kept, dropped } = book.replace(species, entries);
        // own: the player's own listings found; ownUnknown: listings whose seller couldn't be told, counted as other
        // players' (Old Man on #14). parts: each read's Fertility range, listings and whether it was cut at 120
        return {
            complete: true, kept, dropped, listings: entries.length, deep,
            pages: parts.reduce((a, p) => a + p.pages, 0),
            truncated: parts.some(p => p.truncated),
            oddPages: parts.reduce((a, p) => a + p.oddPages, 0),
            sort: parts[0].sortInfo,
            parts: parts.map(p => ({ range: p.range, listings: p.entries.length, truncated: p.truncated })),
            own: entries.filter(e => e.isOwn === true).length,
            ownUnknown: entries.filter(e => e.isOwn === undefined).length,
        };
    }

    // Buy (spec 6.5; plan deviation 30): the Market shown as a refresh shows it (the species, CC listings, the
    // refresh's sort, so the pages hold what the book read), paged until a row reads as the listing (its book
    // key), then act(ctx) with that row on show; Lua holds the page while the engine's buy runs (tcm.marketpeek.lua
    // Shown). The book isn't touched: only Refresh prices fills it (6.8). With Deep Market Refresh on, the Market is
    // filtered to the listing's Fertility range, as the read that found it: a listing past the plain Market's 120 is
    // there. { found, page, result, reason }
    async function find(species, key, act) {
        if (going) return { found: false, reason: 'busy' };
        nReq += 1;
        const req = `P${env.pageId}_${nReq}`;
        going = { species };
        const entry = typeof env.deep === 'function' && env.deep() === true
            ? book.forSpecies(species).find(e => e.key === key) : undefined;
        const range = entry ? fertilityRangeOf(entry.genes) : null;
        let luaDone = false;
        let started = false;
        try {
            const uid = await uidOf(species);
            if (uid === undefined) return { found: false, reason: 'nouid' };
            const sortId = env.read(CATEGORIES.concat([SORT_CATEGORY]), 'id');
            const sort = typeof sortId === 'string' && /^\w+$/.test(sortId) ? sortId : '';
            const before = playerSort();
            const beforeId = before && typeof before.id === 'string' && /^\w+$/.test(before.id) ? before.id : '';
            let reply = answer(req, ['loading', 'ready', 'busy', 'failed'], ANSWER_MS);
            if (range) env.engine.trigger(EVENTS.range, req, range[0], range[1]);
            env.engine.trigger(EVENTS.start, req, uid, sort, beforeId, !!(before && before.isUp === true));
            started = true;
            let r = await reply;
            if (range && r.state === 'loading' && !setRange(r.detail, range)) return { found: false, reason: 'norange' };
            if (r.state === 'loading') r = await answer(req, ['ready', 'failed', 'busy'], LOAD_MS);
            if (r.state !== 'ready') {
                luaDone = r.state !== 'timeout';
                return { found: false, reason: r.state === 'timeout' ? 'noanswer' : r.state };
            }
            let lastSig = null;
            for (let page = 0; ; page++) {
                const prev = lastSig;
                const { rows, settled } = await readShown(species, () => {
                    if (page === 0) return env.children(MARKET_LIST).every(ctx => speciesId(env.read(ctx, 'species')) === speciesId(species));
                    const index = env.read(MARKET_DATA, 'pageIndex');
                    return (typeof index !== 'number' || index === page) && signature() !== prev;
                });
                if (!settled) return { found: false, reason: 'pagestale', page };
                lastSig = signature();
                const at = rows.find(ctx => {
                    const e = readListing(rowOf(ctx), { read: env.read });
                    return e && e.key === key;
                });
                if (at) return { found: true, page, result: await act(at) };
                const known = env.read(MARKET_DATA, 'pages');
                if (!(typeof known === 'number' && page + 1 < Math.min(MAX_PAGES, known))) return { found: false, reason: 'gone', page };
                await sleep(PAGE_GAP_MS);
                reply = answer(req, ['loading', 'ready', 'failed', 'busy'], ANSWER_MS);
                env.engine.trigger(EVENTS.page, req, page + 1);
                r = await reply;
                if (r.state === 'loading') r = await answer(req, ['ready', 'failed', 'busy'], LOAD_MS);
                if (r.state !== 'ready') {
                    luaDone = r.state === 'failed';
                    return { found: false, reason: r.state === 'timeout' ? 'noanswer' : r.state, page };
                }
            }
        }
        finally {
            if (started && !luaDone) {
                const done = answer(req, ['done', 'failed'], RELEASE_MS);
                env.engine.trigger(EVENTS.release, req);
                await done;
            }
            going = null;
        }
    }

    return {
        start() {
            env.engine.on(EVENTS.state, onState);
        },
        refresh,
        find,
        // a refresh or a find going: the Market is TCM's
        busy: () => going !== null,
        // every species the game lists (its Market's species list, the one the species filter takes): [{ id, raw }],
        // once each (Market Insights' species list, UI list item 99)
        speciesAll() {
            const seen = new Set();
            const out = [];
            for (const ctx of env.children(SPECIES_LIST)) {
                const raw = env.read(ctx, 'speciesName');
                const id = speciesId(raw);
                if (typeof raw !== 'string' || !id || seen.has(id)) continue;
                seen.add(id);
                out.push({ id, raw });
            }
            return out;
        },
        // the Zoopedia's pictures, species id in lower case -> file name (specieslist.js): the adult in the usual coat
        zoopediaIcons: () => zoopediaIcons(env.children, env.read),
        book: () => book,
    };
}

// the page's refresh and price book, once BEAST has started the mod
let current = null;
const sharedBook = createPriceBook();
export function tcmMarket() {
    return current;
}
export function priceBook() {
    return sharedBook;
}

// BEAST calls it once the script has imported (beast.js): a rejection fails the mod, reported
export async function start(mod) {
    const DS = await import('/js/common/core/DataStore.js');
    const { DataStoreCollection } = await import('/js/common/data/DataStoreCollection.js');
    // one collection per list, kept for the page's life (as the reference's childrenOf)
    const collections = new Map();
    const children = path => {
        const key = path.join('/');
        let col = collections.get(key);
        if (!col) {
            col = new DataStoreCollection(path);
            collections.set(key, col);
        }
        return col.source.slice();
    };
    const read = (path, field) => {
        try {
            return DS.getValue(path, field);
        } catch (e) {
            return undefined;
        }
    };
    current = createMarket({
        engine: globalThis.engine, read, children, book: sharedBook, now: () => Date.now(),
        setTimeout: (fn, n) => globalThis.setTimeout(fn, n), clearTimeout: id => globalThis.clearTimeout(id),
        pageId: Math.random().toString(36).slice(2, 7),
        // Deep Market Refresh, TCM's global setting (off at first)
        deep: () => !!(mod && mod.settings && mod.settings.get('deepRefresh') === true),
    });
    current.start();
    return current;
}
