// The Market Insights page (insights.js; spec 6.1-6.4, 6.6; release 1 plan T11) on a small fake DOM: it opens on the
// storage panel's selected animal, its species column, the Market pane (chart, stats), the Animal pane (the game's price,
// the price steps, every price, a market listing against the curve), the list's tabs, Refresh prices.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInsights, listingRow, openInsights } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/insights.js';
import { createPriceBook, listingKey } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { genesOf } from './rows.mjs';
import { node } from './dom.mjs';

let n = 0;
function entry(medal, price, score) {
    n += 1;
    const e = { species: '[Animal_Warthog_Common]', name: `W${n}`, sex: Sex.female, maturity: Maturity.adult, isShoal: false,
        isExhibit: false, medal, colourMorph: undefined, genes: { size: score / 100, longevity: 0.5, fertility: 0.5, immunity: 0.5 }, score, price };
    return { key: listingKey({ ...e, isCC: true }), ...e };
}
const BOOK = [0, 1, 2, 3, 4, 5].map(i => entry('silver', 1500 + 100 * i, 60 + i));

let k = 0;
function data(over = {}) {
    k += 1;
    return {
        key: `r${k}`, context: ['hubAnimalsData', 'animalStorageData', 'list', `animal_${k}`],
        values: {
            name: `A${k}`, species: '[Animal_Warthog_Common]', gender: Sex.female, maturity: Maturity.adult, ratings: 'Silver',
            colormorphLabel: '', isShoal: false, isExhibit: false, isPregnant: false, age: 5, isMoving: false, storageTag: 0,
            auctionTimerSeconds: -1, auctionPrice: 0, ...genesOf(0.62, 0.5, 0.5, 0.5), ...over,
        },
    };
}

function setup(rows, over = {}) {
    const body = node();
    const page = { body, shown: true, isShown() { return this.shown; } };
    const book = createPriceBook({ now: () => 1000 });
    book.replace('[Animal_Warthog_Common]', over.book || BOOK);
    const refreshed = [];
    const hidden = { n: 0 };
    const ins = createInsights({
        document: { createElement: t => node(t), body: node() },
        page,
        data: () => rows,
        book: () => book,
        names: { animal: s => `n:${s}`, species: s => (String(s).includes('Warthog') ? 'Warthog' : 'Cheetah'), morph: s => `m:${s}` },
        market: { refresh: async sp => { refreshed.push(sp); return { complete: true, listings: 6 }; }, busy: () => false },
        setting: key => ({ priceRule: 'recommended', recommendedPct: -3, undercutPct: 5 })[key],
        verdictOf: key => (over.verdicts || {})[key],
        selectedSlot: () => over.selected || null,
        limits: () => ({ min: 100, max: 10000, def: 1234, ...(over.limits || {}) }),
        addTip: () => {},
        hideTip: () => { hidden.n += 1; },
        report: () => {},
        now: () => 61000,
        setTimeout: fn => fn(),
    });
    const q = sel => body.all(sel);
    const texts = sel => q(sel).map(x => x.textContent);
    return { ins, body, q, texts, refreshed, hidden, book };
}

test('opens on the storage panel\'s selected animal: its species, the chart, the stats, the Animal pane', () => {
    const a = data();
    const s = setup([a, data({ species: '[Animal_Cheetah]' })], { selected: a.context.at(-1), verdicts: { [a.key]: { quickTradePrice: 356305, quickReleasePrice: 185 } } });
    s.ins.open();
    assert.equal(s.ins.state().species, 'Warthog_Common');
    assert.deepEqual(s.ins.state().focus, { kind: 'storage', rowKey: a.key });
    assert.deepEqual(s.texts('.TradeCenterMaster_speciesName'), ['Warthog', 'Cheetah'], 'the book\'s species, then storage\'s');
    assert.deepEqual(s.texts('.TradeCenterMaster_speciesCount'), ['6 · 1,750', '–']);
    assert.equal(s.q('.TradeCenterMaster_point').length, 6);
    assert.equal(s.q('.TradeCenterMaster_ring').length, 1);
    const cellsText = s.texts('.TradeCenterMaster_statCell');
    assert.ok(cellsText.includes('Female adult'));
    assert.ok(cellsText.includes("Game's price") && cellsText.includes('1,234'), 'the selected animal: the game\'s price');
    assert.ok(cellsText.includes('Default (Recommended −3%)'));
    assert.ok(cellsText.includes('Quick trade pays') && cellsText.includes('$3,563.05'));
    assert.ok(cellsText.includes('Undercut by 5%'));
});

test('a dot puts its listing in the Animal pane, against the curve', () => {
    const s = setup([data()]);
    s.ins.open();
    s.q('.TradeCenterMaster_point')[5].fire('click');
    assert.equal(s.ins.state().focus.kind, 'market');
    const cellsText = s.texts('.TradeCenterMaster_statCell');
    assert.ok(cellsText.includes('vs curve'));
    assert.ok(cellsText.includes('2,000'), 'its asking price');
    assert.ok(!cellsText.includes('Price steps'), 'a market listing: the card and the curve');
});

test('the list\'s tabs: Storage, My listings, Market', () => {
    const listed = data({ auctionTimerSeconds: 3600, auctionPrice: 2400 });
    const s = setup([data(), listed], {});
    s.ins.open();
    const rows = () => s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children;
    assert.equal(rows().length, 1, 'storage: not the listed one');
    s.ins.setTab('mine');
    assert.equal(rows().length, 1);
    assert.equal(rows()[0].all('.TradeCenterMaster_c_asking')[0].textContent, '2,400');
    s.ins.setTab('market');
    assert.equal(rows().length, 6);
    rows()[0].fire('click');
    assert.equal(s.ins.state().focus.kind, 'market');
});

test('a species the book hasn\'t seen; Refresh prices asks for its species', async () => {
    const s = setup([data({ species: '[Animal_Cheetah]' })], {});
    s.ins.open();
    assert.equal(s.ins.state().species, 'Warthog_Common', 'no selection: the book\'s first');
    s.q('.TradeCenterMaster_speciesRow')[1].fire('click');
    assert.equal(s.ins.state().species, 'Cheetah');
    assert.equal(s.q('.TradeCenterMaster_point').length, 0);
    await s.ins.refreshPrices();
    assert.deepEqual(s.refreshed, ['[Animal_Cheetah]']);
});

test('listingRow reads a book entry as the desk cells read an animal; openInsights waits for BEAST', () => {
    const r = listingRow(BOOK[0]);
    assert.equal(r.animal.price, 1500);
    assert.equal(r.animal.isCC, true);
    assert.equal(openInsights({}), false);
});

test('S28a: colour morphs in the game’s words; the quick prices from the game for the selected animal', () => {
    const a = data();
    const morphs = [...BOOK, entry('silver', 3000, 61), entry('silver', 3200, 62)].map((e, i) => (i >= 6 ? { ...e, colourMorph: '[Wolf_Variation_ColourMorph1]' } : e));
    const s = setup([a], { selected: a.context.at(-1), book: morphs, limits: { quickTrade: 73944, quickRelease: 48 } });
    s.ins.open();
    const cellsText = s.texts('.TradeCenterMaster_statCell');
    assert.ok(cellsText.includes('m:[Wolf_Variation_ColourMorph1]'), 'the stats row');
    assert.ok(s.texts('.TradeCenterMaster_premium').some(t => t.startsWith('m:[Wolf_Variation_ColourMorph1] / normal')), 'the premium');
    const after = label => cellsText[cellsText.indexOf(label) + 1];
    assert.equal(after('Quick trade pays'), '$739.44', 'no Check storage yet: the game’s own, in hundredths');
    assert.equal(after('Quick release pays'), '48');
});

test("a listing's countdown redraws nothing; a change to what the page shows of storage does (Kitten on #28)", () => {
    const listed = data({ auctionTimerSeconds: 3600, auctionPrice: 2400 });
    const rows = [data(), listed];
    const s = setup(rows, {});
    s.ins.open();
    const chart = s.q('.TradeCenterMaster_chart')[0];
    listed.values = { ...listed.values, auctionTimerSeconds: 3590 };
    s.ins.onRows();
    assert.equal(s.q('.TradeCenterMaster_chart')[0], chart, 'the same elements: not redrawn');
    listed.values = { ...listed.values, auctionTimerSeconds: -1, auctionPrice: 0 };
    s.ins.onRows();
    assert.notEqual(s.q('.TradeCenterMaster_chart')[0], chart, 'off the market: redrawn');
    const again = s.q('.TradeCenterMaster_chart')[0];
    s.ins.onBook();
    assert.notEqual(s.q('.TradeCenterMaster_chart')[0], again, 'a refresh redraws');
});

test('the selected animal’s Recommended under its game limits in the list too; a redraw hides a tip; a listing a refresh drops leaves the pane (Old Man on #28)', () => {
    const a = data();
    const b = data();
    const s = setup([a, b], { selected: a.context.at(-1), limits: { min: 100, max: 1000 } });
    s.ins.open();
    const rows = s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children;
    const price = r => r.all('.TradeCenterMaster_c_price')[0].textContent;
    assert.deepEqual(rows.map(price).sort(), ['1,000', '1,130'], 'the selected one held to the game’s 1,000');
    const before = s.hidden.n;
    s.ins.setTab('market');
    assert.ok(s.hidden.n > before, 'each redraw hides a tip');
    s.ins.pick({ kind: 'market', listing: BOOK[0] });
    s.book.replace('[Animal_Warthog_Common]', BOOK.slice(1));
    s.ins.onBook();
    assert.equal(s.ins.state().focus, null, 'gone from the book: gone from the pane');
});
