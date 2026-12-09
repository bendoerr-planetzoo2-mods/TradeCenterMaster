// The Trades Desk page (tradesdesk.js; spec 4; release 1 plan T10) on a small fake DOM: only the player's listings,
// the columns, Reprice in two phases (off, a wait, on again at the new price, found by row key), a 0 never taken off,
// Stop lists nothing again, Unlist, Refresh prices species by species, the button after the Sales Desk's.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTradesDesk } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/tradesdesk.js';
import { BUTTON_CLASS, keepButton, printOfRow, TOOL_HOST, TRADES_BUTTON_CLASS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/salesdesk.js';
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
        market: { refresh: async sp => { refreshed.push(sp); return { complete: true }; }, busy: () => false },
        printOf: printOfRow,
        setting: key => settings[key],
        report: () => {},
        addTip: () => {},
        typing: () => false,
        setTimeout: over.setTimeout || (fn => fn()),
        clearTimeout: () => {},
        now: over.now || (() => 0),
    });
    desk.show();
    const q = sel => body.all(sel);
    const rows = () => q('.TradeCenterMaster_content')[0].children;
    const chips = label => q('.TradeCenterMaster_chip').filter(c => c.textContent === label);
    const go = () => q('.TradeCenterMaster_go')[0];
    const cell = (row, k) => row.all(`.TradeCenterMaster_c_${k}`)[0].textContent;
    return { desk, body, runs, stops, refreshed, q, rows, chips, go, cell };
}

test('only the listings; the columns; the species counts', () => {
    const s = setup([data(), data({ auctionTimerSeconds: -1 }), data({ species: 'Cheetah', auctionPrice: 900 })]);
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
    assert.deepEqual(s.q('.TradeCenterMaster_speciesCount').map(x => x.textContent).slice(0, 1), ['2']);
});

test('Reprice: off, a wait, then on again at the new price, found by its row key at its new slot', () => {
    const a = data({ auctionPrice: 1500 });
    const b = data({ auctionPrice: 2000 });
    const list = [a, b];
    const s = setup(list, { priceRule: 'fixed', fixedPrice: 2000 });
    s.chips('Tick all shown')[0].fire('click');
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
    s.chips('Tick all shown')[0].fire('click');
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
    s.q('.TradeCenterMaster_chip').find(x => x.textContent === 'Stop').fire('click');
    assert.equal(s.stops.length, 1);
    s.desk.onState({ req: 'R1', phase: 'stopped', results: [{ key: a.context.at(-1), status: 'unlisted' }] });
    assert.equal(s.runs.length, 1, 'no list job');
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, '1 off the market');
});

test('Unlist: the ticked listings, whatever their price', () => {
    const c = data({ species: 'Cheetah' });
    const s = setup([c]);
    s.desk.setTab('unlist');
    s.chips('Tick all shown')[0].fire('click');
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

test("the Trades Desk's button goes after the Sales Desk's, also when the Sales Desk's comes back later", () => {
    const root = node();
    const host = root.appendChild(node());
    host.className = TOOL_HOST.slice(1);
    host.appendChild(node());
    const doc = { createElement: () => node() };
    const trades = { cls: TRADES_BUTTON_CLASS, icon: 'x.svg', tip: 'Trades Desk' };
    keepButton(doc, root, () => {}, () => {});
    keepButton(doc, root, () => {}, () => {}, trades);
    assert.ok(host.children[1].classList.contains(BUTTON_CLASS));
    assert.ok(host.children[2].classList.contains(TRADES_BUTTON_CLASS));
    host.removeChild(host.children[1]);
    keepButton(doc, root, () => {}, () => {});
    assert.ok(host.children[1].classList.contains(BUTTON_CLASS), 'put back before the Trades Desk\'s');
    assert.ok(host.children[2].classList.contains(TRADES_BUTTON_CLASS));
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
    s.chips('Tick all shown')[0].fire('click');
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
