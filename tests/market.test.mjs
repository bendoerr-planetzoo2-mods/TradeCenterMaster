// Refresh prices, the page side (spec 6.8; release 1 plan T6): node --test tests/market.test.mjs
// A fake Lua (tcm.marketpeek.lua's answers) and a fake DataStore with the Market's pages, on a fake clock: the
// waits are the real constants in virtual ms, the timers fire in order and every promise settles between two, so a
// run is the same every time (Kitten on #14: real timers made it race).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createMarket, EVENTS, FERTILITY_RANGES, fertilityRangeOf, MARKET_LIST, MARKET_DATA, SPECIES_LIST, MAX_PAGES, PAGE_ROWS, REFRESH_GAP_MS,
    SORT_CATEGORY,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/market.js';
import { createPriceBook } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';

const SPECIES = 'Warthog_Common';

// virtual time: run(promise) fires the timers in order until the promise settles, draining every promise chain
// (setImmediate runs after the microtask queue is empty) before each timer
function clock() {
    let t = 0;
    let seq = 0;
    const timers = new Map();
    const drain = () => new Promise(resolve => setImmediate(resolve));
    return {
        now: () => t,
        setTimeout: (fn, ms) => {
            seq += 1;
            timers.set(seq, { at: t + Math.max(0, Number(ms) || 0), fn, seq });
            return seq;
        },
        clearTimeout: id => { timers.delete(id); },
        async run(promise) {
            let done = false;
            promise.then(() => { done = true; }, () => { done = true; });
            for (;;) {
                await drain();
                if (done) return promise;
                let next = null;
                for (const x of timers.values()) {
                    if (!next || x.at < next.at || (x.at === next.at && x.seq < next.seq)) next = x;
                }
                if (!next) throw new Error('stuck: nothing pending and the promise unsettled');
                timers.delete(next.seq);
                t = next.at;
                next.fn();
            }
        },
    };
}

// a market row: a player's CC listing by default
function listing(i, over = {}) {
    return {
        id: `slot_${i}`, name: `Hog ${i}`, species: SPECIES, gender: i % 2, maturity: 2, ratings: 'silver',
        colormorphLabel: 'Normal', auctionPrice: 1000 + i, auctionIsConservationCredits: true,
        auctionSource: 'Halcyon', auctionSourcePlayerContext: ['players', 'p1'],
        'genetics/size/value': 0.5, 'genetics/longevity/value': (i % 50) / 100, 'genetics/fertility/value': 0.6, 'genetics/immunity/value': 0.7,
        ...over,
    };
}

// the last filter's rows: another species
const OTHER = [listing(90, { species: 'Okapi' }), listing(91, { species: 'Okapi' })];

// the Market's pages: pages[n] is the rows shown on page n; opts: how the fake Lua and Market behave
function world(allPages, opts = {}) {
    const c = clock();
    // the pages the Market holds for the filter set: opts.byRange['min-max'] under a Fertility range (Deep Market
    // Refresh), else the species' pages
    let pages = allPages;
    const sent = [];
    const handlers = new Map();
    let shown = -1;                 // the page on show (-1: the Market's data not shown)
    let partialCalls = 0;           // the list's reads while opts.partial's page shows part of its rows
    // the species list names a species as the game does, with text after its brackets (S26a 4.1); seller profiles
    // as in game: isOwnProfile null, a name (S26a 4.3)
    const values = {
        'hubAnimalsData/species/s1/speciesName': opts.speciesName ?? '[Animal_Warthog_Common]n', 'hubAnimalsData/species/s1/speciesUID': 77,
        'players/p1/isOwnProfile': false, 'players/me/isOwnProfile': true,
        'player/name': 'Glyph#36311', 'players/p2/name': 'Mira#20417', 'players/me2/name': 'Glyph#36311',
        // the Market's columns: their ids are the game's (runtime data), and the player left Trading sorted by price
        'hubAnimalsData/animalMarketData/categories/timeCategory/id': 'sortId' in opts ? opts.sortId : 'TimeSortID',
        'hubAnimalsData/animalMarketData/categories/priceCategory/id': 'PriceSortID',
        'hubAnimalsData/animalMarketData/categories/priceCategory/isSelected': !opts.noPlayerSort,
        'hubAnimalsData/animalMarketData/categories/priceCategory/isUp': opts.playerIsUp ?? true,
        // an earlier refresh's sort left marked selected on its column (S26c 1.4)
        'hubAnimalsData/animalMarketData/categories/timeCategory/isUp': opts.staleSort ? true : undefined,
        'hubAnimalsData/animalMarketData/categories/timeCategory/isSelected': opts.staleSort ? true : undefined,
    };
    const CAT = 'hubAnimalsData/animalMarketData/categories';
    const shownRows = () => (shown === 'other' ? OTHER : pages[shown] || []);
    const read = (path, field) => {
        const p = path.join('/');
        if (p === MARKET_DATA.join('/')) {
            if (field === 'pageIndex') return shown;
            if (field === 'pages') return opts.pagesUnknown ? undefined : (pages.length === 0 && opts.emptyCountsOne ? 1 : pages.length);
        }
        const m = p.match(/^hubAnimalsData\/animalMarketData\/list\/slot_(\d+)(\/.*)?$/);
        if (m) {
            const row = shownRows()[Number(m[1])];
            return row ? row[`${(m[2] || '').slice(1)}${m[2] ? '/' : ''}${field}`] : undefined;
        }
        return values[`${p}/${field}`];
    };
    const children = path => {
        const p = path.join('/');
        if (p === MARKET_LIST.join('/')) {
            let list = shownRows();
            // a page caught half-drawn: its first reads list only some of its rows
            if (opts.partial && shown === opts.partial.page && partialCalls++ < opts.partial.calls) list = list.slice(0, opts.partial.count);
            // rows still coming in: a different count on every read
            if (opts.flicker && shown === 0) list = list.slice(0, 3 + (partialCalls++ % 5));
            return list.map((_, i) => [...MARKET_LIST, `slot_${i}`]);
        }
        if (p === SPECIES_LIST.join('/')) return [[...SPECIES_LIST, 's1']];
        return [];
    };
    const lua = (req, state, detail = '') => c.setTimeout(() => handlers.get(EVENTS.state)(req, state, detail), 0);
    let pendingRange = null;        // the Fertility range named for the next Start (EVENTS.range)
    const engine = {
        on: (name, fn) => handlers.set(name, fn),
        trigger: (name, ...args) => {
            sent.push({ name, args, at: c.now() });
            const [req, arg] = args;
            if (opts.silent) return;
            if (name === EVENTS.range) {
                pendingRange = { req, range: [args[1], args[2]] };
                return undefined;
            }
            if (name === EVENTS.start) {
                // Lua takes the range named for this request just before it (opts.ignoreRange: a Lua that doesn't)
                const rg = pendingRange && pendingRange.req === req && !opts.ignoreRange ? pendingRange.range : null;
                pendingRange = null;
                pages = rg ? ((opts.byRange || {})[`${rg[0]}-${rg[1]}`] || []) : allPages;
                // Lua sorts by the column named; the Market's header then shows it, with the isUp the game gives
                // (opts.shownIsUp: what the game made of Lua's direction), unless the game ignores the sort
                // (opts.sortIgnored)
                if (args[2] && args[2] === values[`${CAT}/timeCategory/id`] && !opts.sortIgnored) {
                    values[`${CAT}/timeCategory/isSelected`] = true;
                    values[`${CAT}/timeCategory/isUp`] = opts.shownIsUp ?? true;
                }
                // a late answer of an earlier refresh, arriving first
                if (opts.stray) lua(opts.stray, 'failed', 'late');
                lua(req, 'loading', (args[2] && !opts.noSortCall ? 'sorted' : '0') + (rg ? `;F${rg[0]}-${rg[1]}` : ''));
                // the rows can reach the page after Lua's ready, or another filter's still show
                c.setTimeout(() => {
                    if (opts.otherFirst) shown = 'other';
                    else if (!opts.rowsLateMs) shown = 0;
                    lua(req, 'ready', '0');
                    if (opts.rowsLateMs) c.setTimeout(() => { shown = 0; }, opts.rowsLateMs);
                }, 1);
            } else if (name === EVENTS.page) {
                if (opts.failPage === arg) return lua(req, 'failed', `page ${arg} refused`);
                if (opts.silentPage === arg) return undefined;
                lua(req, 'loading', String(arg));
                // past the end, or a page that never comes, the Market keeps the last page on show
                c.setTimeout(() => { if (opts.stalePage !== arg && arg < pages.length) shown = arg; lua(req, 'ready', String(arg)); }, 1);
            } else if (name === EVENTS.release) {
                // after paging, Lua waits for page 0's request before it's done (tcm.marketpeek.lua, S26a 4.4)
                c.setTimeout(() => { shown = -1; lua(req, 'done', ''); }, opts.releaseMs || 0);
            }
            return undefined;
        },
    };
    const book = createPriceBook();
    const market = createMarket({
        engine, read, children, book, now: c.now, pageId: 'pg', setTimeout: c.setTimeout, clearTimeout: c.clearTimeout,
        deep: () => opts.deep === true,
    });
    market.start();
    return {
        market, book, sent, now: c.now,
        count: name => sent.filter(s => s.name === name).length,
        refresh: (species, onProgress) => c.run(market.refresh(species, onProgress)),
        run: p => c.run(p),
    };
}

const pageOf = (n, from = 0) => Array.from({ length: n }, (_, i) => listing(from + i));
// each Start's Fertility range, from the range event just before it, or null; and every Start of 5 arguments (S34: one
// of 7 never reached Lua)
function startRanges(w) {
    const out = [];
    let pending = null;
    for (const x of w.sent) {
        if (x.name === EVENTS.range) pending = [x.args[1], x.args[2]];
        if (x.name === EVENTS.start) {
            assert.equal(x.args.length, 5, 'a Start of 5 arguments: the game\'s events take no more');
            out.push(pending && x.args[0] === w.sent[w.sent.indexOf(x) - 1].args[0] ? pending : null);
            pending = null;
        }
    }
    return out;
}

test('a complete refresh: every page read, the species replaced, the Market put back', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(3, 24)]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.equal(r.pages, 3);
    assert.equal(w.book.forSpecies(SPECIES).length, 27);
    assert.deepEqual(w.sent.filter(s => s.name === EVENTS.page).map(s => s.args[1]), [1, 2]);
    assert.equal(w.count(EVENTS.release), 1);
    assert.equal(w.sent[0].args[1], 77, 'the species filter takes the species list\'s uid');
});

test('CC listings from players only: cash and Frontier Zoo\'s own left out (spec 6.2)', async () => {
    const w = world([[
        listing(0), listing(1, { auctionIsConservationCredits: false }),
        listing(2, { auctionSource: '[AnimalExchange_Source_Description:Value=|Frontier Zoo|]', auctionSourcePlayerContext: [] }),
    ]]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.deepEqual(w.book.forSpecies(SPECIES).map(e => e.name), ['Hog 0']);
});

test('the seller\'s own-profile flag is recorded with each listing', async () => {
    const w = world([[listing(0), listing(1, { auctionSourcePlayerContext: ['players', 'me'] })]]);
    await w.refresh(SPECIES);
    const byName = Object.fromEntries(w.book.forSpecies(SPECIES).map(e => [e.name, e.isOwn]));
    assert.deepEqual(byName, { 'Hog 0': false, 'Hog 1': true });
});

test('a refresh stopped after page 1 leaves the species as it was (spec 6.8)', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(5, 24)]);
    await w.refresh(SPECIES);
    const before = w.book.forSpecies(SPECIES);
    const w2 = world([pageOf(12, 100), pageOf(12, 112)], { failPage: 1 });
    w2.book.replace(SPECIES, before);
    const at2 = w2.book.refreshedAt(SPECIES);
    const r = await w2.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'failed');
    assert.equal(r.pages, 1);
    assert.deepEqual(w2.book.forSpecies(SPECIES), before, 'nothing of page 1 kept');
    assert.equal(w2.book.refreshedAt(SPECIES), at2);
    assert.equal(w2.count(EVENTS.release), 0, 'Lua put the Market back itself after its failure');
});

test('a page that never shows: incomplete, nothing changed, the Market put back', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(2, 24)], { stalePage: 1 });
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'pagestale');
    assert.equal(w.book.forSpecies(SPECIES).length, 0);
    assert.equal(w.count(EVENTS.release), 1);
});

test('without the game\'s page count the end can\'t be told from a slow page: never complete (Old Man on #14)', async () => {
    const w = world([pageOf(12), pageOf(4, 12)], { pagesUnknown: true });
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'nocount');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
    assert.equal(w.count(EVENTS.release), 1);
});

test('at most 10 pages, the Market\'s data (S26b 4.1); truncated only at 10 full pages or a count over 10', async () => {
    assert.equal(MAX_PAGES, 10);
    assert.equal(PAGE_ROWS, 12);
    const full = n => Array.from({ length: n }, (_, p) => pageOf(12, p * 12));
    // as in game: a species with more than 120 listings shows 10 full pages
    const w = world(full(10));
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.equal(r.pages, 10);
    assert.equal(r.listings, 120);
    assert.equal(r.truncated, true, '10 full pages: there may be more');
    assert.equal(w.count(EVENTS.page), 9, 'pages 1 to 9 asked for, never a 10th');
    // a page count over 10, should the game ever give one: 10 read, truncated by the count alone (its 10th page part full)
    const w2 = world([...full(9), pageOf(5, 108), ...full(15)]);
    const r2 = await w2.refresh(SPECIES);
    assert.equal(r2.pages, 10);
    assert.equal(r2.truncated, true);
    assert.equal(w2.count(EVENTS.page), 9);
    // 10 pages, the last part full (Thomson's Gazelle, 111 listings): the whole Market (Old Man on BEAST#69)
    const w3 = world([...full(9), pageOf(3, 108)]);
    const r3 = await w3.refresh(SPECIES);
    assert.equal(r3.pages, 10);
    assert.equal(r3.listings, 111);
    assert.equal(r3.truncated, false);
    // 10 full pages where some rows aren't kept (cash): still 120 rows read, so truncated
    const cash = full(10);
    cash[3] = cash[3].map(l => ({ ...l, auctionIsConservationCredits: false }));
    const r4 = await world(cash).refresh(SPECIES);
    assert.equal(r4.listings, 108);
    assert.equal(r4.truncated, true, 'rows read count, not listings kept');
    const w5 = world([pageOf(12), pageOf(2, 12)]);
    const r5 = await w5.refresh(SPECIES);
    assert.equal(r5.truncated, false);
    assert.equal(r.oddPages, 0);
    assert.equal(r3.oddPages, 0, 'a short last page is no sign');
    assert.equal(r5.oddPages, 0);
});

test('sorted by Time Remaining, most left first, the order a fresh visit shows (UI list item 1): the column\'s id, read from the game, sent with the start; the result names the sort shown', async () => {
    assert.equal(SORT_CATEGORY, 'timeCategory');
    const w = world([pageOf(12), pageOf(3, 12)]);
    const r = await w.refresh(SPECIES);
    assert.equal(w.sent[0].args[2], 'TimeSortID', 'the game\'s own id, not one written in TCM');
    assert.deepEqual(w.sent[0].args.slice(3), ['PriceSortID', true], 'the player\'s sort, for Lua to put back');
    assert.deepEqual(startRanges(w), [null], 'no Fertility range');
    assert.equal(r.complete, true);
    const before = { column: 'priceCategory', id: 'PriceSortID', isUp: true };
    assert.deepEqual(r.sort, { asked: 'TimeSortID', sorted: true, shown: { column: 'timeCategory', id: 'TimeSortID', isSelected: true, isUp: true }, before });
    // the game leaves the refresh's column marked selected beside the player's (S26c): a second refresh still finds price
    const r1 = await w.refresh(SPECIES);
    assert.deepEqual(w.sent.filter(x => x.name === EVENTS.start)[1].args.slice(3, 5), ['PriceSortID', true], 'the player\'s column, not the refresh\'s left selected');
    assert.deepEqual(r1.sort.before, before);
    // the game ignores the sort: the time column isn't selected, and the result says so
    const r2 = await world([pageOf(12)], { sortIgnored: true }).refresh(SPECIES);
    assert.equal(r2.sort.shown.isSelected, false);
    assert.deepEqual(r2.sort.before, before);
    // the player's price sort lowest first: sent as it is
    const w3 = world([pageOf(12)], { playerIsUp: false });
    await w3.refresh(SPECIES);
    assert.deepEqual(w3.sent[0].args.slice(3, 5), ['PriceSortID', false]);
});

test('no sort before the refresh: none sent to put back', async () => {
    const w = world([pageOf(12)], { noPlayerSort: true });
    const r = await w.refresh(SPECIES);
    assert.deepEqual(w.sent[0].args.slice(3, 5), ['', false]);
    assert.equal(r.sort.before, null);
});

test('a capped species is kept only when Lua made the sort calls; else sortmismatch, the book as it was (Old Man on #16)', async () => {
    const full = Array.from({ length: 10 }, (_, p) => pageOf(12, p * 12));
    const before = [{ key: 'k', species: SPECIES, price: 5 }];
    // the sort as asked: kept
    const w = world(full);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.equal(r.truncated, true);
    assert.equal(w.book.forSpecies(SPECIES).length, 120);
    // no sort made: no id to ask with, or a game without the call; also with the header left showing the time column
    // sorted from an earlier refresh, which can't confirm this one (Old Man on #16)
    for (const opts of [{ sortId: '' }, { noSortCall: true }, { noSortCall: true, staleSort: true }]) {
        const wx = world(full, opts);
        wx.book.replace(SPECIES, before);
        const rx = await wx.refresh(SPECIES);
        assert.equal(rx.complete, false, JSON.stringify(opts));
        assert.equal(rx.reason, 'sortmismatch', JSON.stringify(opts));
        assert.equal(rx.pages, 10, JSON.stringify(opts));
        assert.equal(rx.sort.sorted, false, JSON.stringify(opts));
        assert.equal(wx.book.forSpecies(SPECIES).length, 1, 'the book as it was');
        assert.equal(wx.count(EVENTS.release), 1, 'the Market put back');
    }
    // a species of 120 or fewer is read whole, whatever the order: kept
    for (const opts of [{ sortId: '' }, { noSortCall: true }, { sortIgnored: true }]) {
        const wy = world([...full.slice(0, 9), pageOf(3, 108)], opts);
        const ry = await wy.refresh(SPECIES);
        assert.equal(ry.complete, true, JSON.stringify(opts));
        assert.equal(ry.truncated, false, JSON.stringify(opts));
        assert.equal(wy.book.forSpecies(SPECIES).length, 111, JSON.stringify(opts));
    }
});

test('no usable id for the time column: no sort asked, the Market\'s as it is, and said', async () => {
    for (const sortId of [undefined, '', 'a b', 5]) {
        const w = world([pageOf(12)], { sortId });
        const r = await w.refresh(SPECIES);
        assert.equal(w.sent[0].args[2], '', String(sortId));
        assert.equal(r.complete, true, String(sortId));
        assert.equal(r.sort.asked, null, String(sortId));
        assert.equal(r.sort.shown.isSelected, false, String(sortId));
        assert.equal(r.sort.before.column, 'priceCategory', String(sortId));
    }
});

test('a page before the last with a row count other than 12 is counted: the page size changed (Old Man on #16)', async () => {
    const r = await world([pageOf(12), pageOf(11, 12), pageOf(13, 23), pageOf(4, 36)]).refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.equal(r.oddPages, 2);
});

test('a seller profile that can\'t be read: counted as another player\'s, and counted (Old Man on #14)', async () => {
    const w = world([[listing(0), listing(1, { auctionSourcePlayerContext: ['players', 'unread'] })]]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.ownUnknown, 1);
    assert.equal(r.own, 0);
    assert.deepEqual(w.book.forSpecies(SPECIES).map(e => e.isOwn), [false, undefined]);
});

test('the refresh ends once Lua has put the Market back, page 0\'s request and all (at most 5 s; S26a 4.4)', async () => {
    const w = world([pageOf(12), pageOf(3, 12)], { releaseMs: 5500 });
    const r = await w.refresh(SPECIES);
    const release = w.sent.find(s => s.name === EVENTS.release);
    assert.equal(r.complete, true);
    assert.ok(w.now() >= release.at + 5500, `ended ${w.now() - release.at} ms after the release, before Lua was done`);
    assert.equal(w.market.busy(), false);
});

test('a seller profile without the flag, as in game: told by its name against the player\'s own (S26a 4.3)', async () => {
    const w = world([[
        listing(0, { auctionSourcePlayerContext: ['players', 'p2'] }), listing(1, { auctionSourcePlayerContext: ['players', 'me2'] }),
    ]]);
    const r = await w.refresh(SPECIES);
    assert.deepEqual(w.book.forSpecies(SPECIES).map(e => e.isOwn), [false, true]);
    assert.equal(r.own, 1);
    assert.equal(r.ownUnknown, 0);
});

test('the species list\'s name: the key in its brackets, whatever follows (S26a 4.1)', async () => {
    for (const speciesName of ['[Animal_Warthog_Common]n', '[Animal_Warthog_Common]', '[Animal_Warthog_Common] x2', 'Animal_Warthog_Common']) {
        const w = world([pageOf(3)], { speciesName });
        const r = await w.refresh(SPECIES);
        assert.equal(r.complete, true, speciesName);
        assert.equal(w.sent[0].args[1], 77, speciesName);
    }
    const w = world([pageOf(3)], { speciesName: '[Animal_Warthog_Commonn]' });
    assert.equal((await w.refresh(SPECIES)).reason, 'nouid', 'a different key inside the brackets is another species');
});

test('no answer from Lua: noanswer, the Market released, the book unchanged; one refresh at a time', async () => {
    const w = world([pageOf(3)], { silent: true });
    const p = w.market.refresh(SPECIES);
    assert.equal(w.market.busy(), true);
    assert.deepEqual(await w.refresh(SPECIES), { complete: false, reason: 'busy', pages: 0 });
    const r = await w.run(p);
    assert.equal(r.reason, 'noanswer');
    assert.equal(w.count(EVENTS.release), 1);
    assert.equal(w.market.busy(), false);
});

test('a species the game\'s list doesn\'t name: nothing asked', async () => {
    const w = world([pageOf(3)]);
    const r = await w.refresh('Okapi');
    assert.equal(r.reason, 'nouid');
    assert.equal(w.sent.length, 0);
});

test('Lua says busy: nothing read, nothing to release', async () => {
    const c = clock();
    const sent = [];
    let onState = null;
    const m = createMarket({
        engine: {
            on: (n, fn) => { onState = fn; },
            trigger: (name, req) => {
                sent.push(name);
                if (name === EVENTS.start) c.setTimeout(() => onState(req, 'busy', 'a run is going'), 0);
            },
        },
        read: (p, f) => (f === 'speciesName' ? 'Warthog_Common' : f === 'speciesUID' ? 1 : undefined),
        children: p => (p.join('/') === SPECIES_LIST.join('/') ? [['s']] : []), book: createPriceBook(), now: c.now, pageId: 'x',
        setTimeout: c.setTimeout, clearTimeout: c.clearTimeout,
    });
    m.start();
    const r = await c.run(m.refresh(SPECIES));
    assert.equal(r.reason, 'busy');
    assert.equal(sent.filter(s => s === EVENTS.release).length, 0);
});

test('answers for another refresh are never taken for this one\'s', async () => {
    const w = world([pageOf(2)], { stray: 'Ppg_0' });
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true, 'a late "failed" of another refresh, ahead of this one\'s answer, is ignored');
    assert.equal(w.book.forSpecies(SPECIES).length, 2);
    const r2 = await w.refresh(SPECIES);
    const reqs = w.sent.filter(s => s.name === EVENTS.start).map(s => s.args[0]);
    assert.notEqual(reqs[0], reqs[1]);
    assert.equal(r2.complete, true);
});

// Lilith on #14: a first page with no listing of the species read is no reading at all
test('rows that reach the page late: nothing changed, not an empty species', async () => {
    const w = world([pageOf(4)]);
    assert.equal((await w.refresh(SPECIES)).complete, true);
    const before = w.book.forSpecies(SPECIES);
    const w2 = world([pageOf(4, 50)], { rowsLateMs: 5000 }); // past the read window (10 reads, 150 ms apart)
    w2.book.replace(SPECIES, before);
    const r = await w2.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'empty');
    assert.deepEqual(w2.book.forSpecies(SPECIES), before);
    assert.equal(w2.count(EVENTS.release), 1);
});

test('the Market still showing another filter\'s rows: nothing changed', async () => {
    const w = world([pageOf(4)], { otherFirst: true });
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.reason, 'pagestale', 'rows of another species: the filter not yet taken');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
});

test('page 0 mixing other species (the filter not yet taken): nothing changed (Kitten on #14)', async () => {
    const mixed = [listing(0), listing(1, { species: 'Okapi' }), listing(2)];
    const w = world([mixed]);
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'pagestale');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
});

test('a page Lua never answers: incomplete, the Market released, nothing changed', async () => {
    const w = world([pageOf(12), pageOf(12, 12)], { silentPage: 1 });
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'noanswer');
    assert.equal(w.count(EVENTS.release), 1);
    assert.equal(w.book.forSpecies(SPECIES).length, 0);
});

// Old Man and Kitten on #14: a page counts once its rows and content hold across two reads in a row
test('a page caught half-drawn is never taken: page 0, and a later page', async () => {
    const w = world([pageOf(10)], { partial: { page: 0, count: 3, calls: 3 } });
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.equal(w.book.forSpecies(SPECIES).length, 10, 'all ten, never the three first drawn');
    const w2 = world([pageOf(12), pageOf(10, 12)], { partial: { page: 1, count: 3, calls: 3 } });
    const r2 = await w2.refresh(SPECIES);
    assert.equal(r2.complete, true);
    assert.equal(w2.book.forSpecies(SPECIES).length, 22);
});

test('a page whose rows change on every read never settles: nothing changed', async () => {
    const w = world([pageOf(10)], { flicker: true });
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'pagestale');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
});

test('a page is taken only after two reads, 150 ms apart: the settle\'s time', async () => {
    const w = world([pageOf(3)]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.ok(w.now() >= 150, `a page settles no sooner than one read gap after its first read (${w.now()} ms)`);
});

// Buy (T12; plan deviation 30): the Market shown as a refresh shows it, paged until a row reads as the listing
test('Buy finds a listing by its book key on a later page, acts with its row on show, then puts the Market back; the book untouched', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(4, 24)]);
    await w.refresh(SPECIES);
    const at = w.book.refreshedAt(SPECIES);
    const target = w.book.forSpecies(SPECIES).find(e => e.name === 'Hog 15');
    const sentBefore = w.sent.length;
    let seen = null;
    let releasesAtAct = null;
    const r = await w.run(w.market.find(SPECIES, target.key, async ctx => {
        seen = ctx;
        releasesAtAct = w.count(EVENTS.release);
        return 'acted';
    }));
    assert.deepEqual(r, { found: true, page: 1, result: 'acted' });
    assert.deepEqual(seen, [...MARKET_LIST, 'slot_3'], 'the row on show');
    assert.equal(releasesAtAct, 1, 'the act runs before the Market is put back');
    assert.equal(w.count(EVENTS.release), 2, 'then put back');
    const mine = w.sent.slice(sentBefore);
    assert.equal(mine[0].name, EVENTS.start);
    assert.equal(mine[0].args[2], 'TimeSortID', 'sorted as a refresh sorts, so the pages hold what the book read');
    assert.deepEqual(mine.filter(s => s.name === EVENTS.page).map(s => s.args[1]), [1], 'no page past the one it is on');
    assert.equal(w.book.refreshedAt(SPECIES), at, 'the book untouched (spec 6.8)');
    assert.equal(w.market.busy(), false);
});

test('Buy: a listing no page shows is gone, nothing acted on; busy while a refresh goes', async () => {
    const w = world([pageOf(12), pageOf(3, 12)]);
    await w.refresh(SPECIES);
    const target = w.book.forSpecies(SPECIES)[0];
    const w2 = world([pageOf(12, 200), pageOf(3, 212)]);
    let acted = false;
    const r = await w2.run(w2.market.find(SPECIES, target.key, async () => { acted = true; }));
    assert.equal(r.found, false);
    assert.equal(r.reason, 'gone');
    assert.equal(acted, false);
    assert.equal(w2.count(EVENTS.release), 1, 'the Market put back');
    const p = w2.market.refresh(SPECIES);
    assert.deepEqual(await w2.market.find(SPECIES, target.key, async () => {}), { found: false, reason: 'busy' });
    await w2.run(p);
});

test('a refresh tells its progress after each page: the pages read, the pages to read, the listings so far (UI list item 33)', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(3, 24)]);
    const seen = [];
    const r = await w.refresh(SPECIES, p => seen.push(p));
    assert.equal(r.complete, true);
    assert.deepEqual(seen, [{ page: 1, pages: 3, listings: 12 }, { page: 2, pages: 3, listings: 24 }, { page: 3, pages: 3, listings: 27 }]);
    const w2 = world([pageOf(12), pageOf(3, 12)]);
    const r2 = await w2.refresh(SPECIES, () => { throw new Error('the caller\'s'); });
    assert.equal(r2.complete, true, 'a throw in the callback never stops the read');
});

// Deep Market Refresh (owner): with the global setting on, four reads a species, each filtered to a Fertility range,
// every listing kept once; any read not whole and the book stays as it was
const ranged = (lo, hi) => FERTILITY_RANGES.find(r => r[0] === lo && r[1] === hi);
test('Deep Market Refresh: four reads a species, one per Fertility range, 3.5 s apart; all their listings kept, an empty range read whole', async () => {
    assert.deepEqual(FERTILITY_RANGES.map(r => [...r]), [[0, 55], [56, 75], [76, 90], [91, 100]]);
    const full = Array.from({ length: 10 }, (_, p) => pageOf(12, p * 12));
    const w = world([pageOf(12)], { deep: true, byRange: { '0-55': [pageOf(5, 500)], '56-75': full, '91-100': [pageOf(12, 600), pageOf(2, 612)] } });
    const seen = [];
    const r = await w.refresh(SPECIES, p => seen.push(p));
    const starts = w.sent.filter(x => x.name === EVENTS.start);
    assert.deepEqual(startRanges(w), [[0, 55], [56, 75], [76, 90], [91, 100]], 'each range as the game\'s slider sends it, named just before its Start');
    for (let i = 1; i < starts.length; i++) assert.ok(starts[i].at - starts[i - 1].at >= REFRESH_GAP_MS, `read ${i + 1} at least 3.5 s after the last start (Lua's cooldown)`);
    assert.equal(w.count(EVENTS.release), 4, 'each read puts the Market back');
    assert.equal(r.complete, true);
    assert.equal(r.deep, true);
    assert.equal(r.listings, 5 + 120 + 0 + 14);
    assert.equal(w.book.forSpecies(SPECIES).length, 139, 'past the plain Market\'s 120');
    assert.equal(r.truncated, true, 'the 56-75 read was cut at 120');
    assert.deepEqual(r.parts.map(p => [p.range && [...p.range], p.listings, p.truncated]), [[[0, 55], 5, false], [[56, 75], 120, true], [[76, 90], 0, false], [[91, 100], 14, false]]);
    // the progress: the read's place and range, the listings so far across the reads
    const last = seen[seen.length - 1];
    assert.deepEqual([last.part, last.parts, [...last.range], last.listings], [4, 4, [91, 100], 139]);
    assert.ok(seen.some(p => p.part === 2 && p.page === 10 && p.pages === 10 && p.listings === 125));
});

test('Deep Market Refresh: a listing in two reads kept once; one read not whole and the book stays as it was, naming the read', async () => {
    const w = world([pageOf(12)], { deep: true, byRange: { '0-55': [pageOf(3)], '56-75': [pageOf(4)] } });
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.equal(w.book.forSpecies(SPECIES).length, 4, 'listings 0-2 in both reads: once each');
    assert.equal(r.listings, 4, 'and counted once');
    const before = w.book.forSpecies(SPECIES).length;
    const w2 = world([pageOf(12)], { deep: true, failPage: 1, byRange: { '0-55': [pageOf(3)], '56-75': [pageOf(12), pageOf(2, 12)] } });
    w2.book.replace(SPECIES, [{ key: 'old', species: SPECIES, price: 7 }]);
    const r2 = await w2.refresh(SPECIES);
    assert.equal(r2.complete, false);
    assert.equal(r2.part, 2);
    assert.deepEqual([...r2.range], [56, 75]);
    assert.deepEqual(w2.book.forSpecies(SPECIES).map(e => e.key), ['old'], 'the book as it was');
    assert.equal(w2.count(EVENTS.start), 2, 'no read after the one that failed');
    assert.ok(before === 4);
});

test('Deep Market Refresh: shoals: a species the book knows as shoals, or four empty reads, read once unfiltered', async () => {
    // four empty reads (shoals the book hasn't seen, or none listed): one more, unfiltered, decides
    const w = world([pageOf(6)], { deep: true, byRange: {} });
    const r = await w.refresh(SPECIES);
    assert.equal(w.count(EVENTS.start), 5);
    assert.equal(startRanges(w)[4], null);
    assert.equal(r.complete, true);
    assert.equal(r.deep, false);
    assert.equal(w.book.forSpecies(SPECIES).length, 6);
    // the book knows them as shoals: one unfiltered read, no Fertility reads
    const w2 = world([pageOf(6)], { deep: true });
    w2.book.replace(SPECIES, [{ key: 'fish', species: SPECIES, price: 7, isShoal: true }]);
    const r2 = await w2.refresh(SPECIES);
    assert.equal(w2.count(EVENTS.start), 1);
    assert.deepEqual(startRanges(w2), [null]);
    assert.equal(r2.complete, true);
});

test('Deep Market Refresh off (the default): one read, no Fertility range', async () => {
    const w = world([pageOf(12), pageOf(3, 12)]);
    const r = await w.refresh(SPECIES);
    assert.equal(w.count(EVENTS.start), 1);
    assert.deepEqual(startRanges(w), [null]);
    assert.equal(r.deep, false);
    assert.equal(r.listings, 15);
});

test('Deep Market Refresh: an empty range is read whole only when the game counts 0 pages; else not whole, the book as it was', async () => {
    const w = world([pageOf(12)], { deep: true, emptyCountsOne: true, byRange: { '0-55': [pageOf(3)] } });
    w.book.replace(SPECIES, [{ key: 'old', species: SPECIES, price: 7 }]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'empty');
    assert.equal(r.part, 2);
    assert.deepEqual(w.book.forSpecies(SPECIES).map(e => e.key), ['old']);
});

test('Deep Market Refresh: Buy finds a listing in its own Fertility range, where the read that found it was', async () => {
    assert.deepEqual([0, 1 / 6, 2 / 6, 0.5, 4 / 6, 5 / 6, 1].map(f => [...fertilityRangeOf({ fertility: f })]),
        [[0, 55], [0, 55], [0, 55], [0, 55], [56, 75], [76, 90], [91, 100]], 'each of the 7 values in its range');
    assert.equal(fertilityRangeOf({}), null, 'none: a shoal');
    const w = world([pageOf(12)], { deep: true, byRange: { '56-75': [pageOf(12, 0), pageOf(12, 12)] } });
    await w.refresh(SPECIES);
    const target = w.book.forSpecies(SPECIES).find(e => e.name === 'Hog 15');
    const r = await w.run(w.market.find(SPECIES, target.key, async () => 'bought'));
    assert.equal(r.found, true);
    assert.deepEqual(startRanges(w).at(-1), [56, 75], 'Fertility 0.6: 56-75');
    // the setting off: the plain Market, as before
    const w2 = world([pageOf(12), pageOf(12, 12)]);
    await w2.refresh(SPECIES);
    const t2 = w2.book.forSpecies(SPECIES).find(e => e.name === 'Hog 15');
    await w2.run(w2.market.find(SPECIES, t2.key, async () => 'bought'));
    assert.equal(startRanges(w2).at(-1), null);
});

// S34: a range Lua didn't set (its loading detail without ";F<min>-<max>") would read the whole Market as one range
test('Deep Market Refresh: a read whose range Lua didn\'t confirm is not whole; the book as it was', async () => {
    const w = world([pageOf(12)], { deep: true, ignoreRange: true, byRange: { '0-55': [pageOf(3)] } });
    w.book.replace(SPECIES, [{ key: 'old', species: SPECIES, price: 7 }]);
    const r = await w.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'norange');
    assert.equal(r.part, 1);
    assert.deepEqual(w.book.forSpecies(SPECIES).map(e => e.key), ['old']);
    assert.equal(w.count(EVENTS.release), 1, 'the Market put back');
});

// UI list item 99: every species the game lists, for Market Insights' species list
test('speciesAll: the game\'s species list, each species once by its id, with its name as the game gives it (UI list item 99)', async () => {
    const w = world([pageOf(3)]);
    assert.deepEqual(w.market.speciesAll(), [{ id: 'Warthog_Common', raw: '[Animal_Warthog_Common]n' }]);
});

// UI list item 100: the species list's pictures from the game's Zoopedia, the adult in the usual coat
test('zoopediaIcons: the Zoopedia\'s pictures by species id, read through the page\'s data (UI list item 100)', () => {
    const m = createMarket({
        engine: { on: () => {}, trigger: () => {} },
        read: (p, f) => ({ id: 'Animal_Warthog_Common', smallIcon: 'img/AnimalThumbnails/Textures/thumbnail_Warthog_Common_f_normal.png' })[f],
        children: p => (p.join('/') === 'Zoopedia/Animals' ? [['Zoopedia', 'Animals', 'a']] : []),
        book: createPriceBook(), now: () => 0, pageId: 'x', setTimeout: () => 0, clearTimeout: () => {},
    });
    assert.deepEqual([...m.zoopediaIcons()], [['warthog_common', 'thumbnail_Warthog_Common_f_normal']]);
});
