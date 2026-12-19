// The Trades Desk page (tradesdesk.js; spec 4; release 1 plan T10) on a small fake DOM: only the player's listings,
// the columns, Reprice in two phases (off, a wait, on again at the new price, found by row key), a 0 never taken off,
// Stop lists nothing again, Unlist, Refresh prices species by species; the band and the Bulk Actions panel as the
// Sales Desk's (UI list items 58, 59).
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTradesDesk, COLUMNS, ACTION_ICONS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/tradesdesk.js';
import { NO_ENGINE, SEARCH_MS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js';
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
        engine: 'engine' in over ? over.engine
            : { run: (mode, items) => { runs.push({ mode, items }); return { req: `R${runs.length}`, items }; }, stop: () => stops.push(1), listedHours: over.listedHours, forgetListed: over.forgetListed },
        market: over.market || { refresh: async sp => { refreshed.push(sp); return { complete: true }; }, busy: () => false },
        printOf: printOfRow,
        setting: key => settings[key],
        report: () => {},
        addTip: over.tips ? (e, text) => over.tips.set(e, text) : () => {},
        hideTip: over.hideTip,
        typing: () => false,
        // the species list's layout rechecks (look.js scrollWell) left out: the desk's own timers are what these count
        setTimeout: (fn, ms) => (fn.layoutRecheck ? undefined : (over.setTimeout || (f => f()))(fn, ms)),
        clearTimeout: () => {},
        now: over.now || (() => 0),
        verdictOf: over.verdictOf,
    });
    desk.show();
    const q = sel => body.all(sel);
    // the table's rows: the middle's first scrolling box (the species list has its own, on the left)
    const rows = () => q('.TradeCenterMaster_middle')[0].all('.TradeCenterMaster_content')[0].children;
    const chips = label => q('.TradeCenterMaster_pick').filter(c => c.textContent === label);
    // the panel's action buttons: Reprice, Unlist
    const go = (mode = 'reprice') => q(`.TradeCenterMaster_go_${mode}`)[0];
    const cell = (row, k) => row.all(`.TradeCenterMaster_c_${k}`)[0].textContent;
    return { desk, body, runs, stops, refreshed, q, rows, chips, go, cell };
}
// a stacked action button's words, its value chip's text, and whether it is greyed
const label = b => b.all('.TradeCenterMaster_buttonLabel')[0].textContent;
const valueOf = b => (b.all('.TradeCenterMaster_valueText')[0] || { textContent: '' }).textContent;
const off = b => b.classList.contains('TradeCenterMaster_disabled');

test('only the listings; the columns; the species counts', () => {
    const tips = new Map();
    const s = setup([data(), data({ auctionTimerSeconds: -1 }), data({ species: 'Cheetah', auctionPrice: 900 })], {}, { tips });
    assert.equal(s.rows().length, 2, 'the storage animal is left out');
    const w = s.rows().find(r => s.cell(r, 'species') === 'Warthog');
    assert.equal(s.cell(w, 'asking'), '1,500');
    assert.match(s.cell(w, 'vs'), /^[+−±]\d+%$/);
    // S36f (the owner): In line "X/N", Remaining the time left, Staleness a dot in its verdict's colour
    assert.equal(s.cell(w, 'line'), '6/7');
    assert.equal(s.cell(w, 'market'), '6h');
    const dot = w.all('.TradeCenterMaster_staleDot')[0];
    assert.ok(dot && ['good', 'warn', 'bad'].some(l => dot.classList.contains(`TradeCenterMaster_stale_${l}`)), 'a dot in a traffic-light colour');
    assert.match(tips.get(w.all('.TradeCenterMaster_c_stale')[0]), /^(Stale|Watch|Healthy|Underpriced): staleness \d+, time up not known$/,
        'the verdict and the score in its tooltip; a listing made in the game\'s dialog: its time up not known');
    const c = s.rows().find(r => s.cell(r, 'species') === 'Cheetah');
    assert.equal(s.cell(c, 'vs'), '–', 'no Recommended');
    assert.equal(s.cell(c, 'stale'), '–', 'No data: the dash, no dot');
    assert.equal(c.all('.TradeCenterMaster_staleDot').length, 0);
    assert.deepEqual(s.q('.TradeCenterMaster_speciesCount').map(x => x.textContent), ['2', '1', '1'],
        'one count a species, its listings, as the Sales Desk\'s (UI list item 57)');
    assert.match(tips.get(s.q('.TradeCenterMaster_speciesCount')[1]), /^1 listed, \d+ stale, \d+ watch, \d+ expiring$/, 'the rest in the tooltip');
});

test('Reprice: off, a wait, then on again at the new price, found by its row key at its new slot', () => {
    const a = data({ auctionPrice: 1500 });
    const b = data({ auctionPrice: 2000 });
    const list = [a, b];
    const tips = new Map();
    const s = setup(list, { priceRule: 'fixed', fixedPrice: 2000 }, { tips });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.equal(label(s.go()), 'Reprice', 'no count (UI list item 40)');
    assert.equal(valueOf(s.go()), '1,500 → 2,000', 'the one at 2,000 already is left out: its asking total and the total after');
    assert.equal(tips.get(s.go()), '1,500 CC → 2,000 CC; 1 unchanged left out');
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

// Kitten on #51: with no engine both buttons looked live and a press did nothing, without a word
test('no engine yet: Reprice and Unlist greyed, saying why; a press does nothing', () => {
    const tips = new Map();
    const s = setup([data({ auctionPrice: 1500 })], { priceRule: 'fixed', fixedPrice: 2000 }, { tips, engine: null });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    for (const mode of ['reprice', 'unlist']) {
        assert.ok(off(s.go(mode)), `${mode} greyed`);
        assert.equal(tips.get(s.go(mode)), NO_ENGINE, `${mode} says why`);
        s.go(mode).fire('click');
    }
    assert.deepEqual(s.runs, []);
});

test('a new price of 0 never takes a listing off; Tick all shown leaves it', () => {
    const c = data({ species: 'Cheetah' });
    const tips = new Map();
    const s = setup([c], { priceRule: 'recommended', recommendedPct: 0 }, { tips });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, []);
    s.rows()[0].fire('click');
    assert.ok(off(s.go()), 'Reprice greyed');
    assert.equal(valueOf(s.go()), '', 'no value');
    assert.equal(tips.get(s.go()), 'Nothing to reprice: 1 with no price');
    s.go().fire('click');
    s.desk.go('reprice');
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
    s.rows()[0].fire('click');
    assert.equal(label(s.go('unlist')), 'Unlist');
    assert.equal(valueOf(s.go('unlist')), '1 listing', 'how many it takes off');
    assert.ok(!off(s.go('unlist')), 'open, though Reprice has no price for it');
    s.go('unlist').fire('click');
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

// S36f (the owner): Remaining shows the time left; its tooltip has the time up and the length only where this page made
// the listing (BEAST S27 a), never a guessed 12 h (a listing made in the game's dialog read "6h 20m up" 20 minutes in)
test('Remaining: the time left; the time up and length in its tooltip only where this page made the listing (S36f)', () => {
    const tips = new Map();
    const a = data({ auctionTimerSeconds: 6 * 3600 });
    const b = data({ auctionTimerSeconds: 6 * 3600 });
    const s = setup([a, b], {}, { tips, listedHours: print => (print === printOfRow(a) ? 6 : undefined) });
    const row = name => s.rows().find(r => s.cell(r, 'animal') === `n:${name}`);
    for (const r of [row(a.values.name), row(b.values.name)]) assert.equal(s.cell(r, 'market'), '6h');
    assert.equal(tips.get(row(a.values.name).all('.TradeCenterMaster_c_market')[0]), '0m up, 6h left of 6 h', 'made here for 6 h: just up');
    assert.equal(tips.get(row(b.values.name).all('.TradeCenterMaster_c_market')[0]), '6h left', 'made in the game: the time left alone');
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

// ----- UI list item 58: the right panel as the Sales Desk's -----

test('Bulk Actions: the title on the dark strip; a card for each selected listing, its asking price and the new one in its confidence\'s colour; a click deselects (UI list items 52, 58)', () => {
    const tips = new Map();
    const w = data({ name: 'Ayo', auctionPrice: 1500 });
    const c = data({ name: 'Bisi', species: 'Cheetah', auctionPrice: 900 });
    const s = setup([w, c], { priceRule: 'fixed', fixedPrice: 1420 }, { tips });
    const side = () => s.q('.TradeCenterMaster_side')[0];
    assert.equal(side().children[0].className, 'TradeCenterMaster_paneHeading BEAST_title');
    assert.equal(side().children[0].textContent, 'Bulk Actions');
    assert.equal(s.q('.TradeCenterMaster_tickedCount').length, 0, 'the count is the band\'s now');
    assert.equal(s.q('.TradeCenterMaster_card').length, 0);
    s.rows().forEach(r => r.fire('click'));
    const cards = s.q('.TradeCenterMaster_card');
    assert.equal(cards.length, 2, 'one card a selected listing');
    const ayo = cards.find(k => k.all('.TradeCenterMaster_cardName')[0].textContent === 'n:Ayo');
    assert.equal(ayo.all('.TradeCenterMaster_cardSpecies')[0].textContent, 'Warthog', 'the species at the right');
    assert.equal(tips.get(ayo), 'Click to deselect');
    const value = ayo.all('.TradeCenterMaster_cardValue_reprice')[0];
    assert.equal(value.all('.TradeCenterMaster_cardIcon')[0].style.backgroundImage, `url(/${ACTION_ICONS.reprice})`, 'Reprice\'s icon');
    assert.deepEqual(value.children.slice(1).map(e => e.textContent), ['1,500', '→', '1,420 CC'], 'asking, then the price Reprice lists it at');
    const confidence = s.desk.state().rows.find(x => x.row.key === w.key).a.confidence;
    assert.equal(confidence, 'high');
    assert.ok(ayo.all('.TradeCenterMaster_cardNew')[0].classList.contains('BEAST_good'), 'the new price in its confidence\'s colour');
    const bisi = cards.find(k => k.all('.TradeCenterMaster_cardName')[0].textContent === 'n:Bisi');
    const bisiNew = bisi.all('.TradeCenterMaster_cardNew')[0];
    assert.equal(bisiNew.textContent, '1,420 CC');
    assert.ok(!['BEAST_good', 'BEAST_warn', 'BEAST_bad'].some(k => bisiNew.classList.contains(k)), 'no comparables: no colour');
    ayo.fire('click');
    assert.deepEqual(s.desk.state().ticked, [c.key], 'the card\'s listing deselected');
    assert.equal(s.q('.TradeCenterMaster_card').length, 1);
});

test('Quick release ×: a listing the Sales Desk has checked, at so many times what releasing it pays; another keeps its price', () => {
    const w = data({ name: 'Ayo', auctionPrice: 2000 }), v = data({ name: 'Bisi', auctionPrice: 2000 });
    const s = setup([w, v], { priceRule: 'releaseTimes', releaseTimes: 10 }, { verdictOf: key => (key === w.key ? { quickReleasePrice: 128 } : undefined) });
    const row = name => s.rows().find(r => r.textContent.includes(`n:${name}`) || r.all('.TradeCenterMaster_c_animal')[0].textContent === `n:${name}`);
    assert.deepEqual([s.cell(row('Ayo'), 'new'), s.cell(row('Bisi'), 'new')], ['1,280', '–']);
});

test('Market Pricing: the Trades Desk\'s seven rules in the drop-down; the pill follows each; the cards, New price and Reprice follow the rule (UI list item 58)', () => {
    const w = data({ name: 'Ayo', auctionPrice: 2000 });
    const s = setup([w], { priceRule: 'recommended', recommendedPct: -3, cheapestPct: -5, fixedPrice: 1800, placePct: 40, releaseTimes: 7 });
    s.rows()[0].fire('click');
    const strip = s.q('.TradeCenterMaster_paneStrip')[0];
    assert.equal(strip.children[0].className, 'TradeCenterMaster_pricing', 'Market Pricing at the top of the strip');
    const drop = () => s.q('.TradeCenterMaster_dropdown')[0];
    const pill = () => s.q('.TradeCenterMaster_adjust')[0];
    const pillLabel = () => pill().all('.TradeCenterMaster_controlLabel')[0].textContent;
    const pick = i => {
        drop().fire('click');
        s.q('.TradeCenterMaster_menuItem')[i].fire('click');
    };
    assert.equal(drop().all('.TradeCenterMaster_controlValue')[0].textContent, 'Recommended', 'the settings\' default');
    assert.equal(s.q('.TradeCenterMaster_stepValue')[0].value, '-3%');
    drop().fire('click');
    assert.deepEqual(s.q('.TradeCenterMaster_menuItem').map(i => i.textContent), ['Recommended', 'Suggested', 'Cheapest', 'Fixed', 'Place in line', 'Quick release ×', 'Cut mine by']);
    drop().fire('click');
    assert.equal(s.q('.TradeCenterMaster_menuItem').length, 0, 'a second press closes the menu');
    const typed = () => s.q('.TradeCenterMaster_stepValue')[0];
    typed().value = '-80';
    typed().fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, -75, 'Recommended held to its setting\'s range');
    pick(1);
    assert.equal(s.desk.state().opts.rule.kind, 'suggested');
    assert.equal(pill().all('.TradeCenterMaster_controlValue')[0].textContent, 'N/A');
    pick(2);
    assert.equal(typed().value, '-5%', 'Cheapest from its setting');
    s.q('.TradeCenterMaster_stepUp')[0].fire('click');
    assert.equal(s.desk.state().opts.rule.pct, -4);
    typed().value = '150';
    typed().fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, 100, 'Cheapest: at most twice it');
    pick(4);
    assert.equal(typed().value, '40%', 'Place in line from its setting');
    pick(5);
    assert.equal(typed().value, '7×', 'Quick release × from its setting');
    pick(6);
    assert.deepEqual(s.desk.state().opts.rule, { kind: 'cutMine', pct: 0, price: undefined }, 'Cut mine by starts at 0%: no setting holds it');
    assert.equal(pillLabel(), 'Cut mine by');
    s.q('.TradeCenterMaster_stepDown')[0].fire('click');
    assert.equal(s.desk.state().opts.rule.pct, 0, 'Cut mine by stays at 0 or more');
    typed().value = '10';
    typed().fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, 10);
    const newText = () => s.q('.TradeCenterMaster_cardNew')[0].textContent;
    assert.equal(newText(), '1,800 CC', 'the card: 10% under its own 2,000');
    assert.equal(s.cell(s.rows()[0], 'new'), '1,800', 'and the New price column');
    assert.equal(valueOf(s.go()), '2,000 → 1,800', 'and Reprice\'s value');
    typed().value = '80';
    typed().fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, 50, 'Cut mine by held to 50');
    pick(3);
    assert.equal(pillLabel(), 'Price');
    const price = s.q('.TradeCenterMaster_priceBox')[0];
    assert.equal(price.value, '1800', 'Fixed from its setting');
    price.value = '2500';
    price.fire('keydown', { key: 'Enter' });
    assert.equal(newText(), '2,500 CC', 'the card follows the price');
    assert.equal(valueOf(s.go()), '2,000 → 2,500');
    s.go().fire('click');
    assert.equal(s.runs.length, 1, 'one click: Reprice takes it off');
    assert.equal(s.runs[0].mode, 'unlist');
    assert.equal(s.desk.state().run.want[0].price, 2500, 'to list again at the price set');
});

test('Reprice and Unlist are stacked buttons with their values; no Duration: Reprice lists again for the settings\' Duration; each starts its job on one click (UI list item 58)', () => {
    const a = data({ auctionPrice: 1500 });
    const b = data({ auctionPrice: 1500 });
    const s = setup([a, b], { priceRule: 'fixed', fixedPrice: 1300, duration: 'default' });
    for (const t of ['Longest', 'Game default', 'Duration']) assert.equal(s.q('.TradeCenterMaster_pick').filter(c => c.textContent === t).length + s.q('.TradeCenterMaster_groupLabel').filter(c => c.textContent === t).length, 0, `no ${t}`);
    assert.equal(s.q('.TradeCenterMaster_tabs').length, 0, 'no Reprice | Unlist tabs');
    assert.ok(off(s.go()) && off(s.go('unlist')), 'nothing selected: both greyed');
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const strip = s.q('.TradeCenterMaster_paneStrip')[0];
    assert.deepEqual(strip.children.map(c => c.className.match(/TradeCenterMaster_(pricing|go_\w+)/)[1]), ['pricing', 'go_reprice', 'go_unlist'],
        'Market Pricing, then Reprice, then Unlist');
    assert.equal(s.go().all('.TradeCenterMaster_goIcon')[0].style.backgroundImage, `url(/${ACTION_ICONS.reprice})`);
    assert.equal(s.go('unlist').all('.TradeCenterMaster_goIcon')[0].style.backgroundImage, `url(/${ACTION_ICONS.unlist})`);
    assert.equal(valueOf(s.go()), '3,000 → 2,600');
    assert.equal(s.go().all('.TradeCenterMaster_valueIcon')[0].style.backgroundImage, 'url(/img/icons/Icon_ConservationCutout.svg)', 'the CC icon');
    assert.equal(valueOf(s.go('unlist')), '2 listings');
    s.go().fire('click');
    assert.equal(s.runs[0].mode, 'unlist');
    assert.deepEqual(s.runs[0].items.map(i => i.rowKey).sort(), [a.key, b.key].sort());
    assert.equal(s.desk.state().run.hours, 'default', 'the settings\' Duration');
    const progress = s.q('.TradeCenterMaster_progress')[0];
    assert.equal(progress.textContent, 'Taking off 0 of 2', 'the run\'s progress in the panel');
    assert.ok(off(s.go()) && off(s.go('unlist')), 'no second run while one goes');
    for (const x of [a, b]) x.values = { ...x.values, auctionTimerSeconds: -1 };
    s.desk.onState({ req: 'R1', phase: 'done', results: [a, b].map(x => ({ key: x.context.at(-1), status: 'unlisted' })) });
    assert.equal(s.runs[1].mode, 'list');
    assert.deepEqual(s.runs[1].items.map(i => [i.price, i.hours]), [[1300, 'default'], [1300, 'default']], 'listed again for the settings\' Duration');

    const u = setup([data(), data()]);
    u.q('.TradeCenterMaster_headTick')[0].fire('click');
    u.go('unlist').fire('click');
    assert.equal(u.runs.length, 1, 'one click: no confirm (agent notes 2.8)');
    assert.equal(u.runs[0].mode, 'unlist');
    assert.equal(u.desk.state().run.mode, 'unlist', 'Unlist only takes off');
    assert.equal(u.q('.TradeCenterMaster_progress')[0].textContent, 'Unlisting 0 of 2');
});

// UI list item 94: a tooltip shown goes when the table scrolls
test('a wheel over the table takes down a tooltip shown (UI list item 94)', () => {
    let hidden = 0;
    const s = setup([data(), data()], {}, { hideTip: () => { hidden += 1; } });
    const before = hidden;
    s.q('.TradeCenterMaster_middle')[0].all('.TradeCenterMaster_content')[0].parentNode.fire('wheel', { deltaY: 1 });
    assert.equal(hidden, before + 1);
});

// UI list item 101: the Trades Desk's species list is Market Insights' (specieslist.js), as the Sales Desk's
test('the species list is Market Insights\': All species with the animals icon, the Zoopedia\'s pictures, the well (UI list items 100, 101)', () => {
    const s = setup([data(), data({ species: 'Cheetah', auctionPrice: 900 })], {}, {
        market: { refresh: async () => ({ complete: true }), busy: () => false, zoopediaIcons: () => new Map([['cheetah', 'thumbnail_Cheetah_m_normal']]) },
    });
    assert.equal(s.q('.TradeCenterMaster_spList')[0].all('.TradeCenterMaster_spWell').length, 1, 'the list\'s well');
    const rows = s.q('.TradeCenterMaster_spRow');
    assert.deepEqual(rows.map(r => r.all('.TradeCenterMaster_spName')[0].textContent).sort(), ['All species', 'Cheetah', 'Warthog']);
    assert.equal(rows[0].all('.TradeCenterMaster_spIcon').length, 1, 'All species first, the animals icon');
    const cheetah = rows.find(r => r.all('.TradeCenterMaster_spName')[0].textContent === 'Cheetah');
    assert.equal(cheetah.all('.TradeCenterMaster_spArt')[0].style.backgroundImage, 'url(/img/AnimalThumbnails/Textures/thumbnail_Cheetah_m_normal.png)');
    cheetah.fire('click');
    assert.equal(s.rows().length, 1, 'a species picked');
});
