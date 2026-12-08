// Refresh prices, the page side (spec 6.8; release 1 plan T6): node --test tests/market.test.mjs
// A fake Lua (tcm.marketpeek.lua's answers) and a fake DataStore with the Market's pages. Time runs a thousand
// times faster: the waits are the real constants, in microseconds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarket, EVENTS, MARKET_LIST, MARKET_DATA, SPECIES_LIST, MAX_PAGES } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/market.js';
import { createPriceBook } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';

const SPECIES = 'Warthog_Common';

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

// the Market's pages: pages[n] is the rows shown on page n; opts: how the fake Lua and Market behave
function world(pages, opts = {}) {
    const sent = [];
    const handlers = new Map();
    let shown = -1;                 // the page on show (-1: the Market's data not shown)
    let partialCalls = 0;           // the list's reads while opts.partial's page shows part of its rows
    const values = {
        'hubAnimalsData/species/s1/speciesName': '[Animal_Warthog_Common]', 'hubAnimalsData/species/s1/speciesUID': 77,
        'players/p1/isOwnProfile': false, 'players/me/isOwnProfile': true,
    };
    const read = (path, field) => {
        const p = path.join('/');
        if (p === MARKET_DATA.join('/')) {
            if (field === 'pageIndex') return shown;
            if (field === 'pages') return opts.pagesUnknown ? undefined : pages.length;
        }
        const m = p.match(/^hubAnimalsData\/animalMarketData\/list\/slot_(\d+)(\/.*)?$/);
        if (m) {
            const row = (shown === 'other' ? OTHER : pages[shown] || [])[Number(m[1])];
            return row ? row[`${(m[2] || '').slice(1)}${m[2] ? '/' : ''}${field}`] : undefined;
        }
        return values[`${p}/${field}`];
    };
    const children = path => {
        const p = path.join('/');
        if (p === MARKET_LIST.join('/')) {
            let list = shown === 'other' ? OTHER : pages[shown] || [];
            // a page caught half-drawn: its first reads list only some of its rows
            if (opts.partial && shown === opts.partial.page && partialCalls++ < opts.partial.calls) list = list.slice(0, opts.partial.count);
            // rows still coming in: a different count on every read
            if (opts.flicker && shown === 0) list = list.slice(0, 3 + (partialCalls++ % 5));
            return list.map((_, i) => [...MARKET_LIST, `slot_${i}`]);
        }
        if (p === SPECIES_LIST.join('/')) return [[...SPECIES_LIST, 's1']];
        return [];
    };
    const lua = (req, state, detail = '') => setTimeout(() => handlers.get(EVENTS.state)(req, state, detail), 0);
    const engine = {
        on: (name, fn) => handlers.set(name, fn),
        trigger: (name, ...args) => {
            sent.push({ name, args });
            const [req, arg] = args;
            if (opts.silent) return;
            if (name === EVENTS.start) {
                // a late answer of an earlier refresh, arriving first
                if (opts.stray) lua(opts.stray, 'failed', 'late');
                lua(req, 'loading', '0');
                // the rows can reach the page after Lua's ready (real ms), or another filter's still show
                setTimeout(() => {
                    if (opts.otherFirst) shown = 'other';
                    else if (!opts.rowsLateMs) shown = 0;
                    lua(req, 'ready', '0');
                    if (opts.rowsLateMs) setTimeout(() => { shown = 0; }, opts.rowsLateMs);
                }, 1);
            } else if (name === EVENTS.page) {
                if (opts.failPage === arg) return lua(req, 'failed', `page ${arg} refused`);
                if (opts.silentPage === arg) return undefined;
                lua(req, 'loading', String(arg));
                // past the end, or a page that never comes, the Market keeps the last page on show
                setTimeout(() => { if (opts.stalePage !== arg && arg < pages.length) shown = arg; lua(req, 'ready', String(arg)); }, 1);
            } else if (name === EVENTS.release) {
                shown = -1;
                lua(req, 'done', '');
            }
        },
    };
    const book = createPriceBook();
    const market = createMarket({
        engine, read, children, book, now: () => Date.now(), pageId: 'pg',
        setTimeout: (fn, ms) => setTimeout(fn, ms / 1000), clearTimeout: id => clearTimeout(id),
    });
    market.start();
    return { market, book, sent, count: name => sent.filter(s => s.name === name).length };
}

const pageOf = (n, from = 0) => Array.from({ length: n }, (_, i) => listing(from + i));
// the last filter's rows: another species
const OTHER = [listing(90, { species: 'Okapi' }), listing(91, { species: 'Okapi' })];

test('a complete refresh: every page read, the species replaced, the Market put back', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(3, 24)]);
    const r = await w.market.refresh(SPECIES);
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
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.deepEqual(w.book.forSpecies(SPECIES).map(e => e.name), ['Hog 0']);
});

test('the seller\'s own-profile flag is recorded with each listing', async () => {
    const w = world([[listing(0), listing(1, { auctionSourcePlayerContext: ['players', 'me'] })]]);
    await w.market.refresh(SPECIES);
    const byName = Object.fromEntries(w.book.forSpecies(SPECIES).map(e => [e.name, e.isOwn]));
    assert.deepEqual(byName, { 'Hog 0': false, 'Hog 1': true });
});

test('a refresh stopped after page 1 leaves the species as it was (spec 6.8)', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(5, 24)]);
    await w.market.refresh(SPECIES);
    const before = w.book.forSpecies(SPECIES);
    const at = w.book.refreshedAt(SPECIES);
    const w2 = world([pageOf(12, 100), pageOf(12, 112)], { failPage: 1 });
    w2.book.replace(SPECIES, before);
    const at2 = w2.book.refreshedAt(SPECIES);
    const r = await w2.market.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'failed');
    assert.equal(r.pages, 1);
    assert.deepEqual(w2.book.forSpecies(SPECIES), before, 'nothing of page 1 kept');
    assert.equal(w2.book.refreshedAt(SPECIES), at2);
    assert.equal(w2.count(EVENTS.release), 0, 'Lua put the Market back itself after its failure');
    assert.ok(at > 0);
});

test('a page that never shows: incomplete, nothing changed, the Market put back', async () => {
    const w = world([pageOf(12), pageOf(12, 12), pageOf(2, 24)], { stalePage: 1 });
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'pagestale');
    assert.equal(w.book.forSpecies(SPECIES).length, 0);
    assert.equal(w.count(EVENTS.release), 1);
});

test('without the game\'s page count the end can\'t be told from a slow page: never complete (Old Man on #14)', async () => {
    const w = world([pageOf(12), pageOf(4, 12)], { pagesUnknown: true });
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'nocount');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
    assert.equal(w.count(EVENTS.release), 1);
});

test('at most 20 pages: what the Market\'s paginator shows (the game\'s fact, not the constant); marked truncated', async () => {
    const pages = Array.from({ length: 25 }, (_, n) => pageOf(12, n * 12));
    const w = world(pages);
    const r = await w.market.refresh(SPECIES);
    assert.equal(MAX_PAGES, 20);
    assert.equal(r.pages, 20);
    assert.equal(r.complete, true);
    assert.equal(r.truncated, true);
    assert.equal(w.count(EVENTS.page), 19);
    const w2 = world([pageOf(12), pageOf(2, 12)]);
    assert.equal((await w2.market.refresh(SPECIES)).truncated, false);
});

test('a seller profile that can\'t be read: counted as another player\'s, and counted (Old Man on #14)', async () => {
    const w = world([[listing(0), listing(1, { auctionSourcePlayerContext: ['players', 'unread'] })]]);
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.ownUnknown, 1);
    assert.deepEqual(w.book.forSpecies(SPECIES).map(e => e.isOwn), [false, undefined]);
});

test('no answer from Lua: noanswer, the Market released, the book unchanged; one refresh at a time', async () => {
    const w = world([pageOf(3)], { silent: true });
    const p = w.market.refresh(SPECIES);
    assert.equal(w.market.busy(), true);
    assert.deepEqual(await w.market.refresh(SPECIES), { complete: false, reason: 'busy', pages: 0 });
    const r = await p;
    assert.equal(r.reason, 'noanswer');
    assert.equal(w.count(EVENTS.release), 1);
    assert.equal(w.market.busy(), false);
});

test('a species the game\'s list doesn\'t name: nothing asked', async () => {
    const w = world([pageOf(3)]);
    const r = await w.market.refresh('Okapi');
    assert.equal(r.reason, 'nouid');
    assert.equal(w.sent.length, 0);
});

test('Lua says busy: nothing read, nothing to release', async () => {
    const w = world([pageOf(3)]);
    const real = w.sent;
    // the fake Lua answers busy instead
    const m = createMarket({
        engine: { on: (n, fn) => { m._on = fn; }, trigger: (name, req) => { real.push({ name }); if (name === EVENTS.start) setTimeout(() => m._on(req, 'busy', 'a run is going'), 0); } },
        read: (p, f) => (f === 'speciesName' ? 'Warthog_Common' : f === 'speciesUID' ? 1 : undefined),
        children: p => (p.join('/') === SPECIES_LIST.join('/') ? [['s']] : []), book: createPriceBook(), now: () => 0, pageId: 'x',
        setTimeout: (fn, ms) => setTimeout(fn, ms / 1000), clearTimeout: id => clearTimeout(id),
    });
    m.start();
    const r = await m.refresh(SPECIES);
    assert.equal(r.reason, 'busy');
    assert.equal(real.filter(s => s.name === EVENTS.release).length, 0);
});

test('answers for another refresh are never taken for this one\'s', async () => {
    const w = world([pageOf(2)], { stray: 'Ppg_0' });
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, true, 'a late "failed" of another refresh, ahead of this one\'s answer, is ignored');
    assert.equal(w.book.forSpecies(SPECIES).length, 2);
    const r2 = await w.market.refresh(SPECIES);
    const reqs = w.sent.filter(s => s.name === EVENTS.start).map(s => s.args[0]);
    assert.notEqual(reqs[0], reqs[1]);
    assert.equal(r2.complete, true);
});

// Lilith on #14: a first page with no listing of the species read is no reading at all
test('rows that reach the page late: nothing changed, not an empty species', async () => {
    const w = world([pageOf(4)]);
    assert.equal((await w.market.refresh(SPECIES)).complete, true);
    const before = w.book.forSpecies(SPECIES);
    const w2 = world([pageOf(4, 50)], { rowsLateMs: 400 }); // real ms: past the read window, even at Windows timer steps
    w2.book.replace(SPECIES, before);
    const r = await w2.market.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'empty');
    assert.deepEqual(w2.book.forSpecies(SPECIES), before);
    assert.equal(w2.count(EVENTS.release), 1);
});

test('the Market still showing another filter\'s rows: nothing changed', async () => {
    const w = world([pageOf(4)], { otherFirst: true });
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.reason, 'pagestale', 'rows of another species: the filter not yet taken');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
});

test('page 0 mixing other species (the filter not yet taken): nothing changed (Kitten on #14)', async () => {
    const mixed = [listing(0), listing(1, { species: 'Okapi' }), listing(2)];
    const w = world([mixed]);
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'pagestale');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
});

test('a page Lua never answers: incomplete, the Market released, nothing changed', async () => {
    const w = world([pageOf(12), pageOf(12, 12)], { silentPage: 1 });
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'noanswer');
    assert.equal(w.count(EVENTS.release), 1);
    assert.equal(w.book.forSpecies(SPECIES).length, 0);
});

// Old Man and Kitten on #14: a page counts once its rows and content hold across two reads in a row
test('a page caught half-drawn is never taken: page 0, and a later page', async () => {
    const w = world([pageOf(10)], { partial: { page: 0, count: 3, calls: 3 } });
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, true);
    assert.equal(w.book.forSpecies(SPECIES).length, 10, 'all ten, never the three first drawn');
    const w2 = world([pageOf(12), pageOf(10, 12)], { partial: { page: 1, count: 3, calls: 3 } });
    const r2 = await w2.market.refresh(SPECIES);
    assert.equal(r2.complete, true);
    assert.equal(w2.book.forSpecies(SPECIES).length, 22);
});

test('a page whose rows change on every read never settles: nothing changed', async () => {
    const w = world([pageOf(10)], { flicker: true });
    w.book.replace(SPECIES, [{ key: 'k', species: SPECIES, price: 5 }]);
    const r = await w.market.refresh(SPECIES);
    assert.equal(r.complete, false);
    assert.equal(r.reason, 'pagestale');
    assert.equal(w.book.forSpecies(SPECIES).length, 1);
});
