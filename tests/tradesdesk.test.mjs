// The Trades Desk page (tradesdesk.js; spec 4; release 1 plan T10) on a small fake DOM: only the player's listings,
// the columns, Reprice in two phases (off, a wait, on again at the new price, found by row key), a 0 never taken off,
// Stop lists nothing again, Unlist, Refresh prices species by species, the button after the Sales Desk's.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTradesDesk, COLUMNS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/tradesdesk.js';
import { SEARCH_MS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js';
import { printOfRow } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/salesdesk.js';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { genesOf } from './rows.mjs';
import { node } from './dom.mjs';

let n = 0;
// a BEAST storage row; on the market when auctionTimerSeconds is over 0
function data(over = {}) {
    n += 1;
    return {
        key: `r${n}`, context: ['hubAnimalsData', 'animalStorageData', 'list', `animal_${n}`],
        values: {
            name: `A${n}`, species: 'Warthog_Common', gender: Sex.female, maturity: Maturity.adult, ratings: 'Silver',
            colormorphLabel: '', isShoal: false, isExhibit: false, isPregnant: false, age: 5, isMoving: false, storageTag: 0,
            auctionTimerSeconds: 6 * 3600, auctionPrice: 1500, auctionIsConservationCredits: true, ...genesOf(0.6, 0.6, 0.6, 0.6),
            ...over,
        },
    };
}
let m = 0;
const BOOK = [1000, 1100, 1200, 1300, 1400, 1500].map((price, i) => {
    m += 1;
    return { species: 'Warthog_Common', name: `W${m}`, sex: Sex.female, maturity: Maturity.adult, isShoal: false,
        isExhibit: false, medal: 'silver', score: 58 + i, price, key: `k${m}` };
});

function setup(list, settings = {}, over = {}) {
    const body = node();
    const page = { body, shown: true, isShown() { return this.shown; } };
    const runs = [];
    const stops = [];
    const refreshed = [];
    const desk = createTradesDesk({
        document: { createElement: t => node(t), body: node() },
        page,
        data: () => list,
        book: () => ({ forSpecies: sp => (sp === 'Warthog_Common' ? BOOK : []), refreshedAt: () => undefined }),
        names: { animal: s => `n:${s}`, species: s => (s === 'Warthog_Common' ? 'Warthog' : 'Cheetah'), morph: s => s },
        engine: { run: (mode, items) => { runs.push({ mode, items }); return { req: `R${runs.length}`, items }; }, stop: () => stops.push(1), listedHours: over.listedHours, forgetListed: over.forgetListed },
        market: over.market || { refresh: async sp => { refreshed.push(sp); return { complete: true }; }, busy: () => false },
        printOf: printOfRow,
        setting: key => settings[key],
        report: () => {},
        addTip: over.tips ? (e, text) => over.tips.set(e, text) : () => {},
        typing: () => false,
        setTimeout: over.setTimeout || (fn => fn()),
        clearTimeout: () => {},
        now: over.now || (() => 0),
    });
    desk.show();
    const q = sel => body.all(sel);
    const rows = () => q('.TradeCenterMaster_content')[0].children;
    const chips = label => q('.TradeCenterMaster_pick').filter(c => c.textContent === label);
    const go = () => q('.TradeCenterMaster_go')[0];
    const cell = (row, k) => row.all(`.TradeCenterMaster_c_${k}`)[0].textContent;
    return { desk, body, runs, stops, refreshed, q, rows, chips, go, cell };
}

test('only the listings; the columns; the species counts', () => {
    const tips = new Map();
    const s = setup([data(), data({ auctionTimerSeconds: -1 }), data({ species: 'Cheetah', auctionPrice: 900 })], {}, { tips });
    assert.equal(s.rows().length, 2, 'the storage animal is left out');
    const w = s.rows().find(r => s.cell(r, 'species') === 'Warthog');
    assert.equal(s.cell(w, 'asking'), '1,500');
    assert.match(s.cell(w, 'vs'), /^[+−±]\d+%$/);
    assert.equal(s.cell(w, 'line'), '6 of 7');
    assert.equal(s.cell(w, 'market'), '6h · 6h');
    assert.match(s.cell(w, 'stale'), /^\d+ (Stale|Watch|Healthy)$/);
    const c = s.rows().find(r => s.cell(r, 'species') === 'Cheetah');
    assert.equal(s.cell(c, 'vs'), '–', 'no Recommended');
    assert.equal(s.cell(c, 'stale'), 'No data');
    assert.deepEqual(s.q('.TradeCenterMaster_speciesCount').map(x => x.textContent), ['2', '1', '1'],
        'one count a species, its listings, as the Sales Desk\'s (UI list item 57)');
    assert.match(tips.get(s.q('.TradeCenterMaster_speciesCount')[1]), /^1 listed, \d+ stale, \d+ watch, \d+ expiring$/, 'the rest in the tooltip');
});

test('Reprice: off, a wait, then on again at the new price, found by its row key at its new slot', () => {
    const a = data({ auctionPrice: 1500 });
    const b = data({ auctionPrice: 2000 });
    const list = [a, b];
    const s = setup(list, { priceRule: 'fixed', fixedPrice: 2000 });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.equal(s.go().textContent, 'Reprice 1', 'the one at 2,000 already is left out');
    assert.ok(s.q('.TradeCenterMaster_sideTotal').some(t => t.textContent === '1 unchanged'));
    s.go().fire('click');
    assert.equal(s.runs[0].mode, 'unlist');
    assert.deepEqual(s.runs[0].items, [{ key: a.context.at(-1), print: printOfRow(a), rowKey: a.key }]);
    // back in storage at another slot
    const slot = a.context.at(-1);
    a.context = ['hubAnimalsData', 'animalStorageData', 'list', 'animal_500'];
    a.values = { ...a.values, auctionTimerSeconds: -1 };
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: slot, status: 'unlisted' }] });
    assert.equal(s.runs[1].mode, 'list');
    assert.deepEqual(s.runs[1].items, [{ key: 'animal_500', print: printOfRow(a), price: 2000, hours: 'max', rowKey: a.key }]);
    a.values = { ...a.values, auctionTimerSeconds: 43200, auctionPrice: 2000 };
    s.desk.onState({ req: 'R2', phase: 'done', results: [{ key: 'animal_500', status: 'listed' }] });
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, '1 listed');
    assert.deepEqual(s.desk.state().ticked, [b.key], 'the repriced one unticked');
});

test('a new price of 0 never takes a listing off; Tick all shown leaves it', () => {
    const c = data({ species: 'Cheetah' });
    const s = setup([c], { priceRule: 'recommended', recommendedPct: 0 });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, []);
    s.rows()[0].fire('click');
    assert.equal(s.go().textContent, 'Reprice 0');
    assert.ok(s.q('.TradeCenterMaster_sideTotal').some(t => t.textContent === '1 with no price'));
    s.desk.go();
    assert.equal(s.runs.length, 0, 'nothing sent');
});

test('a Stop while taking off lists nothing again', () => {
    const a = data({ auctionPrice: 1500 });
    const s = setup([a], { priceRule: 'fixed', fixedPrice: 2000 });
    s.rows()[0].fire('click');
    s.go().fire('click');
    s.q('.TradeCenterMaster_pick').find(x => x.textContent === 'Stop').fire('click');
    assert.equal(s.stops.length, 1);
    s.desk.onState({ req: 'R1', phase: 'stopped', results: [{ key: a.context.at(-1), status: 'unlisted' }] });
    assert.equal(s.runs.length, 1, 'no list job');
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, '1 off the market');
});

test('Unlist: the ticked listings, whatever their price', () => {
    const c = data({ species: 'Cheetah' });
    const s = setup([c]);
    s.desk.setTab('unlist');
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.equal(s.go().textContent, 'Unlist 1');
    s.go().fire('click');
    assert.deepEqual(s.runs[0], { mode: 'unlist', items: [{ key: c.context.at(-1), print: printOfRow(c), rowKey: c.key }] });
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: c.context.at(-1), status: 'unlisted' }] });
    assert.equal(s.runs.length, 1, 'nothing listed again');
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, '1 unlisted');
});

test('Refresh prices: each listed species in turn, or the one picked', async () => {
    const s = setup([data(), data({ species: 'Cheetah' })]);
    await s.desk.refreshPrices();
    assert.deepEqual(s.refreshed.sort(), ['Cheetah', 'Warthog_Common']);
    s.desk.setFilters({ species: 'Cheetah' });
    await s.desk.refreshPrices();
    assert.deepEqual(s.refreshed.slice(2), ['Cheetah']);
});

test('Reprice: a listing the engine found at another slot comes back under that slot, and is still listed again (Old Man on #26)', () => {
    const a = data({ auctionPrice: 1500 });
    const s = setup([a], { priceRule: 'fixed', fixedPrice: 2000 });
    s.rows()[0].fire('click');
    s.go().fire('click');
    a.context = ['hubAnimalsData', 'animalStorageData', 'list', 'animal_777'];
    a.values = { ...a.values, auctionTimerSeconds: -1 };
    // the result names the slot it was found at, not the one sent
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: 'animal_777', status: 'unlisted' }] });
    assert.equal(s.runs.length, 2, 'listed again');
    assert.deepEqual(s.runs[1].items.map(i => [i.key, i.price]), [['animal_777', 2000]]);
});

test('Reprice waits for each listing to read back in storage, 30 s at most; progress counts only what is done (Old Man on #26)', () => {
    const a = data({ auctionPrice: 1500 });
    const b = data({ auctionPrice: 1500 });
    const timers = [];
    const clock = { t: 0 };
    const s = setup([a, b], { priceRule: 'fixed', fixedPrice: 2000 }, { setTimeout: (fn, ms) => { timers.push({ fn, ms }); }, now: () => clock.t });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    s.go().fire('click');
    s.desk.onState({ req: 'R1', phase: 'running', results: [{ key: a.context.at(-1), status: 'unlisted' }, { key: b.context.at(-1), status: 'pending' }] });
    assert.equal(s.desk.state().run.done, 1, 'one done, one pending');
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: a.context.at(-1), status: 'unlisted' }, { key: b.context.at(-1), status: 'unlisted' }] });
    const next = () => { const t = timers.filter(x => x.ms >= 500).shift(); timers.splice(timers.indexOf(t), 1); return t; };
    // the data layer hasn't read the list again: both still read as listed
    clock.t = 5000;
    next().fn();
    assert.equal(s.runs.length, 1, 'nothing listed yet');
    a.values = { ...a.values, auctionTimerSeconds: -1 };
    clock.t = 5500;
    next().fn();
    assert.equal(s.runs.length, 1, 'still waiting for the second');
    clock.t = 31000;
    next().fn();
    assert.equal(s.runs.length, 2, 'the cap: the one back is listed again');
    assert.deepEqual(s.runs[1].items.map(i => i.rowKey), [a.key]);
    s.desk.onState({ req: 'R2', phase: 'done', results: [{ key: a.context.at(-1), status: 'listed' }] });
    assert.equal(s.desk.state().lastResult, '1 listed, 1 off the market');
});

test('On market uses the length a listing was made for when this page made it (BEAST S27 a)', () => {
    const a = data({ auctionTimerSeconds: 6 * 3600 });
    const b = data({ auctionTimerSeconds: 6 * 3600 });
    const s = setup([a, b], {}, { listedHours: print => (print === printOfRow(a) ? 6 : undefined) });
    const row = name => s.rows().find(r => s.cell(r, 'animal') === `n:${name}`);
    assert.equal(s.cell(row(a.values.name), 'market'), '0m · 6h', 'made for 6 h: just up');
    assert.equal(s.cell(row(b.values.name), 'market'), '6h · 6h', 'unknown: taken as 12 h');
});

test("a length on record goes once the desk sees the animal back in storage, so a later listing doesn't inherit it (Lilith on #27)", () => {
    const a = data({ auctionTimerSeconds: -1 });
    const forgotten = [];
    setup([a], {}, { listedHours: () => 6, forgetListed: print => forgotten.push(print) });
    assert.deepEqual(forgotten, [printOfRow(a)]);
});

test('the Trades Desk\'s animal columns in the Sales Desk\'s order without V, L, F, I, the listing\'s own after (UI list items 22, 56)', () => {
    assert.deepEqual(COLUMNS.slice(0, 7).map(([k]) => k), ['species', 'animal', 'sex', 'age', 'rating', 'genes', 'morph']);
    assert.deepEqual(COLUMNS.filter(([k]) => ['v', 'l', 'f', 'i'].includes(k)), [], 'no gene columns');
});

// ----- UI list item 59: the band as the Sales Desk's -----

test('the band: Refresh prices first, then the search field, Show, Expiring, the counts with "N selected" under "N shown", Select stale (UI list items 43, 59)', () => {
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi' })]);
    const band = s.q('.TradeCenterMaster_filters')[0];
    const kinds = band.children.map(c => (c.classList.contains('TradeCenterMaster_refreshPrices') ? 'refresh'
        : c.classList.contains('TradeCenterMaster_searchField') ? 'search'
            : c.classList.contains('TradeCenterMaster_group') ? c.all('.TradeCenterMaster_groupLabel')[0].textContent
                : c.classList.contains('TradeCenterMaster_grow') ? 'grow'
                    : c.classList.contains('TradeCenterMaster_counts') ? 'counts' : c.textContent));
    assert.deepEqual(kinds, ['refresh', 'search', 'Show', 'Expiring', 'grow', 'counts', 'Select stale']);
    assert.equal(band.children[0].all('.TradeCenterMaster_buttonLabel')[0].textContent, 'Refresh prices');
    assert.equal(s.q('.TradeCenterMaster_searchPrompt')[0].textContent, 'Search...');
    const counts = s.q('.TradeCenterMaster_counts')[0].children.map(c => c.textContent);
    assert.deepEqual(counts, ['2 shown', '0 selected']);
    s.rows()[0].fire('click');
    assert.deepEqual(s.q('.TradeCenterMaster_counts')[0].children.map(c => c.textContent), ['2 shown', '1 selected'], 'the selected count under the shown');
    assert.equal(s.q('.TradeCenterMaster_side')[0].all('.TradeCenterMaster_icon').length, 0, 'no round refresh button at the panel\'s foot');
});

test('the search: the table follows the name SEARCH_MS after the last key; only the table redraws, the band kept; its X clears; Select stale takes the rows shown (UI list item 59)', () => {
    const timers = [];
    // all three stale: far over Recommended
    const list = [data({ name: 'Ayo', auctionPrice: 5000 }), data({ name: 'Bisi', auctionPrice: 5000 }), data({ name: 'Bola', auctionPrice: 5000 })];
    const s = setup(list, { priceRule: 'fixed', fixedPrice: 900 }, { setTimeout: (fn, ms) => timers.push({ fn, ms }) });
    const input = s.q('.TradeCenterMaster_search')[0];
    const band = s.q('.TradeCenterMaster_filters')[0];
    input.value = 'b';
    input.fire('input');
    input.value = 'bi';
    input.fire('input');
    assert.equal(s.rows().length, 3, 'not yet');
    const due = timers.filter(t => t.ms === SEARCH_MS);
    assert.equal(due.length, 2);
    due[0].fn();
    assert.equal(s.rows().length, 3, 'a key came after it: the earlier one does nothing');
    due[1].fn();
    assert.deepEqual(s.rows().map(r => s.cell(r, 'animal')), ['n:Bisi'], 'the name holds the text, any case');
    assert.equal(s.q('.TradeCenterMaster_shown')[0].textContent, '1 shown');
    assert.equal(s.q('.TradeCenterMaster_filters')[0], band, 'the band kept');
    assert.equal(s.q('.TradeCenterMaster_search')[0], input, 'the box kept, with its caret');
    assert.equal(s.desk.state().filters.text, 'bi');
    s.chips('Select stale')[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, [list[1].key], 'Select stale takes the rows shown now, not those the band was drawn with');
    s.q('.TradeCenterMaster_searchClear')[0].fire('click');
    assert.equal(s.rows().length, 3, 'the X clears at once');
    input.value = 'bo';
    input.fire('keydown', { key: 'Enter' });
    assert.deepEqual(s.rows().map(r => s.cell(r, 'animal')), ['n:Bola'], 'Enter takes it at once');
});

test('after a search, Refresh prices refreshes only the species shown, one after another (UI list item 59)', async () => {
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi', species: 'Cheetah' }), data({ name: 'Chidi', species: 'Cheetah' })]);
    const input = s.q('.TradeCenterMaster_search')[0];
    input.value = 'i';
    input.fire('keydown', { key: 'Enter' });
    s.q('.TradeCenterMaster_refreshPrices')[0].fire('click');
    for (let i = 0; i < 10; i += 1) await new Promise(res => setImmediate(res));
    assert.deepEqual(s.refreshed, ['Cheetah'], 'Bisi and Chidi: one species, once');
});

test('while Refresh prices runs the panel shows its progress; Stop ends it after the species now; the actions come back (UI list items 33, 59)', async () => {
    const asked = [];
    let progress = null;
    let release = null;
    const s = setup([data(), data({ species: 'Cheetah' })], { priceRule: 'fixed', fixedPrice: 2000 }, {
        market: {
            refresh: (sp, onProgress) => {
                asked.push(sp);
                progress = onProgress;
                return new Promise(res => { release = res; });
            },
            busy: () => false,
        },
    });
    s.q('.TradeCenterMaster_refreshPrices')[0].fire('click');
    const side = () => s.q('.TradeCenterMaster_side')[0];
    const heading = () => side().all('.TradeCenterMaster_paneHeading')[0].textContent;
    const lines = () => s.q('.TradeCenterMaster_refreshLine').map(l => [l.all('.TradeCenterMaster_refreshName')[0].textContent, l.all('.TradeCenterMaster_refreshValue')[0].textContent]);
    assert.equal(heading(), 'Refreshing prices');
    assert.equal(s.q('.TradeCenterMaster_refreshPrices')[0].all('.TradeCenterMaster_buttonLabel')[0].textContent, 'Refreshing 1 of 2', 'the button counts the species');
    progress({ page: 2, pages: 4, listings: 30 });
    assert.deepEqual(lines()[0], ['Warthog', 'page 2 of 4']);
    assert.deepEqual(lines()[1], ['Species', '1 of 2']);
    assert.deepEqual(lines().at(-1), ['Cheetah', 'waiting']);
    assert.equal(s.q('.TradeCenterMaster_refreshFill')[0].style.width, '50%');
    s.rows()[0].fire('click');
    s.desk.go();
    assert.equal(s.runs.length, 0, 'no run while the refresh pages the Market');
    s.q('.TradeCenterMaster_refreshStop')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_refreshStop')[0].textContent, 'Stopping after this species');
    release({ complete: true, listings: 30 });
    for (let i = 0; i < 10; i += 1) await new Promise(res => setImmediate(res));
    assert.deepEqual(asked, ['Warthog_Common'], 'the next species never starts');
    assert.equal(s.q('.TradeCenterMaster_refreshLine').length, 0, 'the actions come back');
    assert.equal(s.desk.state().lastResult, 'Refresh stopped after 1 of 2 species');
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, 'Refresh stopped after 1 of 2 species', 'as the last result');
});
