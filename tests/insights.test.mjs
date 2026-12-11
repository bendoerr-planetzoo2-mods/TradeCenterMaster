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
    if (!over.emptyBook) book.replace('[Animal_Warthog_Common]', over.book || BOOK);
    const refreshed = [];
    const reports = [];
    const hidden = { n: 0 };
    const ins = createInsights({
        document: { createElement: t => node(t), body: node() },
        page,
        data: () => rows,
        book: () => book,
        names: { animal: s => `n:${s}`, species: s => (String(s).includes('Warthog') ? 'Warthog' : 'Cheetah'), morph: s => `m:${s}` },
        market: {
            refresh: async sp => { refreshed.push(sp); return over.refresh ? over.refresh(sp) : { complete: true, listings: 6 }; },
            busy: () => !!over.busy,
        },
        setting: key => ({ priceRule: 'recommended', recommendedPct: -3, undercutPct: 5, ...(over.settings || {}) })[key],
        buy: over.buy,
        running: over.running,
        engine: over.engine,
        printOf: over.printOf || (r => `p:${r.key}`),
        verdictOf: key => (over.verdicts || {})[key],
        selectedSlot: () => over.selected || null,
        limits: () => ({ min: 100, max: 10000, def: 1234, ...(over.limits || {}) }),
        addTip: (el, tip) => { el.tip = tip; },
        hideTip: () => { hidden.n += 1; },
        report: (level, text) => reports.push(text),
        now: over.now || (() => 61000),
        setTimeout: fn => fn(),
    });
    const q = sel => body.all(sel);
    const texts = sel => q(sel).map(x => x.textContent);
    return { ins, body, q, texts, refreshed, hidden, book, reports, page };
}

test('opens on the storage panel\'s selected animal: its species, the chart, the stats, the Animal pane', () => {
    const a = data();
    const s = setup([a, data({ species: '[Animal_Cheetah]' })], { selected: a.context.at(-1), verdicts: { [a.key]: { quickTradePrice: 356305, quickReleasePrice: 185 } } });
    s.ins.open();
    assert.equal(s.ins.state().species, 'Warthog_Common');
    assert.deepEqual(s.ins.state().focus, { kind: 'storage', rowKey: a.key });
    assert.deepEqual(s.texts('.TradeCenterMaster_speciesName'), ['Warthog', 'Cheetah'], 'the book\'s species, then storage\'s');
    assert.deepEqual(s.texts('.TradeCenterMaster_speciesCount'), ['6', '–'], 'one count a species, the listings (UI list item 62)');
    assert.deepEqual(s.q('.TradeCenterMaster_speciesCount').map(c => c.tip), ['6 listings, median 1,750 CC, 1 min ago', 'Not refreshed'],
        'the median and the age in its tooltip');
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

// T12: Bargains, the margin, Buy (spec 6.5)
const CHEAP = entry('silver', 1000, 63);
const OWN = { ...entry('silver', 900, 64), isOwn: true };
const T12_BOOK = [...BOOK, CHEAP, OWN];
const marketRowsOf = s => s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children;
const cellOf = (row, k) => row.all(`.TradeCenterMaster_c_${k}`)[0].textContent;

test('the Market tab: the margin, best first; the player\'s own left out (spec 6.5)', () => {
    const s = setup([data()], { book: T12_BOOK });
    s.ins.open();
    s.ins.setTab('market');
    const rows = marketRowsOf(s);
    assert.equal(rows.length, 7, 'the six and the cheap one; not the own');
    assert.ok(s.texts('.TradeCenterMaster_c_margin').includes('Margin'), 'its column');
    const margins = rows.map(r => cellOf(r, 'margin'));
    assert.match(margins[0], /^\+[\d,]+ · \+\d+%$/, 'the cheap one first, a gain');
    assert.equal(cellOf(rows[0], 'asking'), '1,000');
    const signed = m => (m === '–' ? -Infinity : Number(m.split(' · ')[0].replace('−', '-').replace(/[+,±]/g, '')));
    const values = margins.map(signed);
    assert.deepEqual(values, [...values].sort((a, b) => b - a), 'sorted by margin, highest first');
});

test('Bargains: one chip on the chart and in the Market tab shows only them; the setting moves the line', () => {
    const s = setup([data()], { book: T12_BOOK });
    s.ins.open();
    s.ins.setTab('market');
    const chips = () => s.q('.TradeCenterMaster_pick').filter(c => c.textContent === 'Bargains');
    assert.equal(chips().length, 2, 'beside the chart\'s axes and the Market tab');
    const dots = s.q('.TradeCenterMaster_point').length;
    chips()[1].fire('click');
    assert.equal(s.ins.state().bargainsOnly, true);
    assert.equal(marketRowsOf(s).length, 1, 'the Market tab: the bargain only');
    assert.equal(cellOf(marketRowsOf(s)[0], 'asking'), '1,000');
    assert.equal(s.q('.TradeCenterMaster_point').length, 1, 'the chart: its dot only');
    assert.ok(dots > 1);
    assert.ok(s.q('.TradeCenterMaster_trail').length > 0, 'the lines stay the whole market\'s');
    chips()[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_point').length, dots, 'off again from the chart\'s chip');
    const strict = setup([data()], { book: T12_BOOK, settings: { bargainPct: 60 } });
    strict.ins.open();
    strict.ins.setTab('market');
    strict.q('.TradeCenterMaster_pick').filter(c => c.textContent === 'Bargains')[1].fire('click');
    assert.equal(marketRowsOf(strict).length, 0, 'bargainPct 60: none');
});

test('a market listing in the Animal pane: its Recommended, the default, the margin, whether a bargain, and Buy', () => {
    const stored = data();
    const s = setup([stored], { book: T12_BOOK, buy: async () => ({ status: 'bought', price: 1000 }) });
    s.ins.open();
    s.ins.pick({ kind: 'market', listing: CHEAP });
    const cellsText = s.texts('.TradeCenterMaster_statCell');
    const after = label => cellsText[cellsText.indexOf(label) + 1];
    assert.equal(after('Asking'), '1,000');
    assert.match(after('Recommended'), /^[\d,]+$/);
    assert.ok(cellsText.includes('Default (Recommended −3%)'));
    assert.match(after('Margin'), /^\+/);
    assert.equal(after('Bargain'), 'Yes');
    const buy = s.q('.TradeCenterMaster_buy');
    assert.equal(buy.length, 1);
    assert.equal(buy[0].textContent, 'Buy', 'no price before the game selects it');
    assert.ok(!buy[0].classList.contains('TradeCenterMaster_disabled'));
    s.ins.pick({ kind: 'storage', rowKey: s.ins.state().buying === null ? stored.key : null });
    assert.ok(s.texts('.TradeCenterMaster_statCell').includes('Price steps'), 'a storage animal in the pane');
    assert.equal(s.q('.TradeCenterMaster_buy').length, 0, 'and no Buy for it');
});

test('Buy: one click buys; one buy; the live price once told; the end on the button; disabled during runs', async () => {
    let calls = 0;
    let finish;
    let update;
    const s = setup([data()], {
        book: T12_BOOK,
        buy: (listing, onUpdate) => {
            calls += 1;
            update = onUpdate;
            assert.equal(listing.key, CHEAP.key);
            return new Promise(resolve => { finish = resolve; });
        },
    });
    s.ins.open();
    s.ins.pick({ kind: 'market', listing: CHEAP });
    const button = () => s.q('.TradeCenterMaster_buy')[0];
    assert.equal(button().textContent, 'Buy');
    button().fire('click');
    assert.equal(calls, 1, 'one click: no second-click confirm (agent notes 2.8)');
    assert.equal(button().textContent, 'Buy …');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'));
    button().fire('click');
    assert.equal(calls, 1, 'a second click while it goes is not a second buy');
    update({ phase: 'running', results: [{ status: 'working', price: 1000 }] });
    assert.equal(button().textContent, 'Buy 1,000', 'the live price, as the game told it');
    finish({ status: 'bought', price: 1000 });
    await new Promise(r => setImmediate(r));
    assert.equal(button().textContent, 'Bought 1,000');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'), 'bought: never again');
    button().fire('click');
    assert.equal(calls, 1);
    assert.ok(s.reports.some(t => t.startsWith('Market Insights: Buy') && t.includes('bought')), 'one line in BEAST\'s log');
    const running = setup([data()], { book: T12_BOOK, buy: async () => ({ status: 'bought' }), running: () => true });
    running.ins.open();
    running.ins.pick({ kind: 'market', listing: CHEAP });
    running.q('.TradeCenterMaster_buy')[0].fire('click');
    assert.ok(running.q('.TradeCenterMaster_buy')[0].classList.contains('TradeCenterMaster_disabled'), 'an engine run going: disabled');
    assert.equal(running.ins.state().buying, null);
});

test("Buy: the game's reason in its own words; a listing not found can be tried again", async () => {
    const outs = [{ status: 'skipped', kind: 'cannotafford', detail: '[AnimalExchange_CannotAfford]' }, { status: 'notfound', detail: 'gone' }];
    const s = setup([data()], { book: T12_BOOK, buy: async () => outs.shift() });
    s.ins.open();
    s.ins.pick({ kind: 'market', listing: CHEAP });
    const once = async () => {
        s.q('.TradeCenterMaster_buy')[0].fire('click');
        await new Promise(r => setImmediate(r));
    };
    await once();
    assert.equal(s.q('.TradeCenterMaster_buy')[0].textContent, 'n:[AnimalExchange_CannotAfford]', "through the game's text");
    await once();
    assert.equal(s.q('.TradeCenterMaster_buy')[0].textContent, 'Not found');
    assert.ok(!s.q('.TradeCenterMaster_buy')[0].classList.contains('TradeCenterMaster_disabled'));
});

test('Buy: after an Adopt that may have gone, the button stays off (Old Man on #29)', async () => {
    let calls = 0;
    const outs = [{ status: 'timeout', kind: 'timeout' }, { status: 'unconfirmed', detail: 'check the trade centre' }];
    const other = entry('silver', 1100, 62);
    const s = setup([data()], { book: [...T12_BOOK, other], buy: async () => { calls += 1; return outs.shift(); } });
    s.ins.open();
    s.ins.pick({ kind: 'market', listing: CHEAP });
    const button = () => s.q('.TradeCenterMaster_buy')[0];
    button().fire('click');
    await new Promise(r => setImmediate(r));
    assert.equal(calls, 1);
    assert.equal(button().textContent, 'Check the trade centre', 'a timeout after the Adopt: not "No answer"');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'));
    button().fire('click');
    button().fire('click');
    assert.equal(calls, 1, 'and never clicked again into a second Adopt');
    s.ins.pick({ kind: 'market', listing: other });
    button().fire('click');
    await new Promise(r => setImmediate(r));
    assert.equal(calls, 2);
    assert.equal(button().textContent, 'Check the trade centre');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'), 'the engine gone quiet mid-run: the same');
});

test('the Market tab works its bargains out again when the Bargains setting or the book changes, not on every redraw (S28)', () => {
    const settings = { bargainPct: 30 };
    const s = setup([data()], { book: T12_BOOK, settings });
    s.ins.open();
    s.ins.setTab('market');
    s.q('.TradeCenterMaster_pick').filter(c => c.textContent === 'Bargains')[1].fire('click');
    assert.equal(marketRowsOf(s).length, 1);
    settings.bargainPct = 60;
    s.ins.render();
    assert.equal(marketRowsOf(s).length, 0, 'a new setting: worked out again');
    settings.bargainPct = 30;
    s.ins.render();
    assert.equal(marketRowsOf(s).length, 1);
    s.book.replace('[Animal_Warthog_Common]', BOOK);
    s.ins.onBook();
    assert.equal(marketRowsOf(s).length, 0, 'a refresh without the cheap one: worked out again');
});

test('opened before Storage\'s rows came (from the Trading tab right after a start, the book empty): their arrival fills the page (S30b)', () => {
    const rows = [];
    const s = setup(rows, { emptyBook: true });
    s.ins.open();
    assert.equal(s.q('.TradeCenterMaster_speciesRow').length, 0, 'nothing to show yet');
    rows.push(data());
    s.ins.onRows();
    const lines = s.q('.TradeCenterMaster_speciesRow');
    assert.equal(lines.length, 1, 'the species list fills');
    assert.ok(lines[0].classList.contains('TradeCenterMaster_on'), 'its species chosen, as open() would');
    rows.push(data({ species: '[Animal_Cheetah]' }));
    s.ins.onRows();
    assert.equal(s.q('.TradeCenterMaster_speciesRow').length, 2, 'a species of rows that come later joins the list');
    const before = s.q('.TradeCenterMaster_speciesRow')[0];
    s.ins.onRows();
    assert.equal(s.q('.TradeCenterMaster_speciesRow')[0], before, 'nothing new: not redrawn');
    // one update takes the last cheetah away as the first flamingo comes: the same count, another species
    rows.splice(1, 1, data({ species: '[Animal_Flamingo]' }));
    s.ins.onRows();
    assert.notEqual(s.q('.TradeCenterMaster_speciesRow')[0], before, 'a species swapped for another: redrawn');
    assert.equal(s.q('.TradeCenterMaster_speciesRow').length, 2);
});

// UI list items 61, 67, 68: the Market pane's head as the desks' band, its stats table's headings over their values
test('the Market pane: its title, its note, the desks\' Refresh prices for the species shown, greyed while busy (UI list items 61, 68)', async () => {
    let finish;
    const s = setup([data()], { refresh: () => new Promise(r => { finish = r; }) });
    s.ins.open();
    const head = () => s.q('.TradeCenterMaster_marketPane')[0].all('.TradeCenterMaster_paneHead')[0];
    assert.deepEqual(head().children.slice(0, 2).map(c => c.textContent), ['Warthog', '6 listings · 1 min ago']);
    assert.ok(head().children[0].classList.contains('TradeCenterMaster_paneTitle') && head().children[1].classList.contains('TradeCenterMaster_paneNote'));
    assert.equal(head().all('.TradeCenterMaster_icon').length, 0, 'not the bare round icon');
    const button = () => head().all('.TradeCenterMaster_refreshPrices')[0];
    assert.ok(button().classList.contains('BEAST_button'));
    assert.equal(button().all('.TradeCenterMaster_buttonLabel')[0].textContent, 'Refresh prices', 'its icon and words');
    assert.equal(button().all('.BEAST_icon').length, 1);
    assert.equal(button().tip(), 'Warthog: 1 min ago', 'its tooltip how old the prices are');
    assert.ok(!button().classList.contains('TradeCenterMaster_disabled'));
    button().fire('click');
    assert.deepEqual(s.refreshed, ['[Animal_Warthog_Common]'], 'the one species shown');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'), 'greyed while it goes');
    assert.equal(s.ins.state().refreshing, true);
    button().fire('click');
    assert.equal(s.refreshed.length, 1, 'one refresh at a time');
    finish({ complete: true, listings: 6 });
    await new Promise(r => setImmediate(r));
    assert.ok(!button().classList.contains('TradeCenterMaster_disabled'));
    assert.equal(button().all('.TradeCenterMaster_buttonLabel')[0].textContent, 'Refresh prices');
    assert.ok(s.reports.some(t => t.startsWith('Market Insights: Refresh prices')), 'one line in BEAST\'s log');
    const busy = setup([data()], { busy: true });
    busy.ins.open();
    const other = busy.q('.TradeCenterMaster_refreshPrices')[0];
    assert.ok(other.classList.contains('TradeCenterMaster_disabled'), 'greyed while another refresh pages the Market');
    other.fire('click');
    assert.deepEqual(busy.refreshed, []);
});

test('the stats table: the heading\'s first cell in the label column, so each heading sits over its values; the values right-aligned and bold (UI list item 67)', () => {
    const s = setup([data()]);
    s.ins.open();
    const stats = s.q('.TradeCenterMaster_marketPane')[0].all('.TradeCenterMaster_statTable')[0];
    const [head, ...body] = stats.children;
    assert.ok(head.classList.contains('TradeCenterMaster_head'));
    assert.equal(head.children.length, body[0].children.length);
    const col = (row, i) => ['TradeCenterMaster_statLabel', 'TradeCenterMaster_statValue'].filter(c => row.children[i].classList.contains(c));
    const values = row => row.children.filter(c => c.classList.contains('TradeCenterMaster_statCell')).slice(1);
    for (const row of [head, ...body]) {
        assert.deepEqual(col(row, 0), ['TradeCenterMaster_statLabel'], 'the label column, heading too');
        assert.equal(values(row).length, 8);
        for (const c of values(row)) assert.ok(c.classList.contains('TradeCenterMaster_statValue'));
    }
    assert.deepEqual(values(head).map(c => c.textContent).slice(0, 2), ['Count', 'Min']);
    assert.ok(body.every(r => values(r).every(c => c.classList.contains('BEAST_strong'))), 'values bold');
});

// UI list item 71: the numbers in one straight line down each table. Every row the same cells in the same order: the
// label, one empty gap, then the value columns, each with its column's class, so the fixed widths (tcm.css) line them
// up; the label's full words in its tooltip, as a long label is cut
test('the numbers tables: label, gap, then each value in its column\'s cell in every row; the label\'s words in its tooltip (UI list item 71)', () => {
    const a = data();
    const morphs = [...BOOK, entry('silver', 3000, 61), entry('silver', 3200, 62)].map((e, i) => (i >= 6 ? { ...e, colourMorph: '[White_fur_coat_with_grey_mottling]' } : e));
    const s = setup([a], { selected: a.context.at(-1), book: morphs });
    s.ins.open();
    const shape = row => row.children.map(c => (c.classList.contains('TradeCenterMaster_statGap') ? 'gap'
        : c.classList.contains('TradeCenterMaster_statLabel') ? 'label' : (c.className.match(/TradeCenterMaster_v\d+/) || ['?'])[0]));
    const tables = [...s.q('.TradeCenterMaster_marketPane')[0].all('.TradeCenterMaster_statTable'),
        ...s.q('.TradeCenterMaster_animalPane')[0].all('.TradeCenterMaster_statTable').filter(t => !t.classList.contains('TradeCenterMaster_t_card'))];
    assert.deepEqual(tables.map(t => t.className.match(/TradeCenterMaster_t_(\w+)/)[1]), ['stats', 'steps', 'price', 'confidence']);
    for (const t of tables) {
        const shapes = t.children.map(shape);
        const n = shapes[0].length - 2;
        assert.deepEqual(shapes[0], ['label', 'gap', ...Array.from({ length: n }, (_, i) => `TradeCenterMaster_v${i + 1}`)]);
        assert.ok(shapes.every(x => JSON.stringify(x) === JSON.stringify(shapes[0])), `${t.className}: every row the same columns`);
    }
    const stats = tables[0].children.slice(1);
    const morphRow = stats.find(r => r.children[0].textContent === 'm:[White_fur_coat_with_grey_mottling]');
    assert.ok(morphRow, 'the colour morph\'s row');
    assert.equal(morphRow.children[0].tip, 'm:[White_fur_coat_with_grey_mottling]', 'its full words in the label\'s tooltip');
    assert.ok(stats.every(r => r.children[0].tip === r.children[0].textContent), 'every label carries its tooltip');
});

test('the Animal pane: label and value cells; the game\'s price only when the game gives it (UI list items 66, 69)', () => {
    const a = data();
    const b = data();
    const s = setup([a, b], { selected: a.context.at(-1) });
    s.ins.open();
    const pane = () => s.q('.TradeCenterMaster_animalPane')[0];
    const card = () => pane().all('.TradeCenterMaster_statTable')[0].children;
    const labels = () => card().map(r => r.children[0].textContent);
    assert.ok(card().every(r => r.children[0].classList.contains('TradeCenterMaster_statLabel')
        && r.children.slice(1).every(c => c.classList.contains('TradeCenterMaster_statValue'))), 'labels, then values');
    assert.ok(labels().includes("Game's price"), 'the animal selected in the game\'s list: its price');
    s.ins.pick({ kind: 'storage', rowKey: b.key });
    assert.ok(labels().includes('Colour morph'));
    assert.ok(!labels().includes("Game's price"), 'another animal: no line, not a dash');
    const none = setup([a], { selected: a.context.at(-1), limits: { def: 0 } });
    none.ins.open();
    assert.ok(!none.texts('.TradeCenterMaster_statCell').includes("Game's price"), 'no price from the game: no line');
});

test('the Animal pane\'s card names the gene score "Average genetics", for a storage animal and a market listing (UI list item 77)', () => {
    const s = setup([data()], { book: T12_BOOK });
    s.ins.open();
    const labels = () => s.q('.TradeCenterMaster_animalPane')[0].all('.TradeCenterMaster_t_card')[0].children.map(r => r.children[0].textContent);
    s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children[0].fire('click');
    assert.equal(s.ins.state().focus.kind, 'storage');
    assert.ok(labels().includes('Average genetics'));
    assert.ok(!labels().includes('Genes'));
    s.ins.pick({ kind: 'market', listing: CHEAP });
    assert.ok(labels().includes('Average genetics'), 'a market listing\'s card too');
});

// UI list item 75: the Market pane, the Animal pane and the list each scroll in a box with the game's scrollbar, its
// thumb following the wheel
test('the panes and the list each scroll with the game\'s scrollbar beside them, the thumb following the wheel (UI list item 75)', () => {
    const a = data();
    const s = setup([a, data(), data()], { selected: a.context.at(-1) });
    s.ins.open();
    const boxes = [s.q('.TradeCenterMaster_marketPane')[0], s.q('.TradeCenterMaster_animalPane')[0], s.q('.TradeCenterMaster_insBottom')[0]];
    for (const box of boxes) {
        const panes = box.all('.TradeCenterMaster_scrollPane');
        assert.equal(panes.length, 1, `${box.className}: one scrolling box`);
        const [vp, bar] = panes[0].children;
        assert.ok(vp.classList.contains('TradeCenterMaster_viewport') && bar.classList.contains('TradeCenterMaster_scrollBar'));
        assert.ok(vp.children[0].classList.contains('TradeCenterMaster_content'));
        assert.ok(!bar.classList.contains('TradeCenterMaster_scrollOn'), 'nothing measured yet');
        vp.getBoundingClientRect = () => ({ height: 100 });
        vp.scrollHeight = 500;
        vp.fire('wheel', { deltaY: 1 });
        assert.ok(bar.classList.contains('TradeCenterMaster_scrollOn'), 'taller content: the bar shows');
        const thumb = bar.children[1];
        assert.equal(thumb.style.height, '20.00%');
        assert.equal(thumb.style.top, `${((90 / 400) * 80).toFixed(2)}%`, 'one wheel step down');
    }
});

test('the list\'s headings in a line over the rows\' well, as the desks\' (UI list item 65)', () => {
    const s = setup([data()]);
    s.ins.open();
    const table = s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_table')[0];
    const [line] = table.children;
    assert.ok(line.classList.contains('TradeCenterMaster_line') && line.classList.contains('TradeCenterMaster_headLine'));
    assert.ok(line.children[0].classList.contains('TradeCenterMaster_head'));
    assert.deepEqual(line.children[0].children.map(c => c.textContent).filter(Boolean), ['Name', 'Maturity', 'Genes', 'Price', 'Confidence', 'Quick trade']);
});

// UI list item 76: choosing a storage animal checks it, as ticking one on the Sales Desk does; the quick prices fill from
// the check's verdict, "checking…" while it runs
function fakeEngine() {
    const runs = [];
    return {
        runs,
        run(mode, items) {
            runs.push({ mode, items });
            return { req: `R${runs.length}`, items, skipped: [] };
        },
    };
}
const VERDICT = { quickTradePrice: 356305, quickReleasePrice: 185, trade: true };
const quickCells = s => {
    const t = s.texts('.TradeCenterMaster_statCell');
    return [t[t.indexOf('Quick trade pays') + 1], t[t.indexOf('Quick release pays') + 1]];
};
const storageRows = s => s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children;

test('choosing a storage animal checks it: "checking…" while it runs, then what Quick trade and Quick release pay (UI list item 76)', () => {
    const engine = fakeEngine();
    const a = data();
    const b = data();
    const s = setup([a, b], { engine });
    s.ins.open();
    assert.equal(engine.runs.length, 0, 'no animal chosen: no check');
    storageRows(s)[1].fire('click');
    assert.equal(s.ins.state().focus.rowKey, b.key);
    assert.equal(engine.runs.length, 1, 'one check, at once');
    assert.equal(engine.runs[0].mode, 'check');
    assert.deepEqual(engine.runs[0].items, [{ rowKey: b.key, key: b.context.at(-1), print: `p:${b.key}` }], 'its slot and print, as the Sales Desk sends');
    assert.deepEqual(quickCells(s), ['checking…', 'checking…']);
    assert.equal(storageRows(s)[1].all('.TradeCenterMaster_c_quick')[0].textContent, 'checking…', 'and in the list');
    assert.ok(s.reports.some(t => t.startsWith('Market Insights: checking')), 'a line in BEAST\'s log');
    s.ins.render();
    assert.equal(engine.runs.length, 1, 'a redraw while it runs: no second check');
    s.ins.onState({ req: 'R1', phase: 'running', results: [{ status: 'working' }] });
    assert.deepEqual(quickCells(s), ['checking…', 'checking…']);
    s.ins.onState({ req: 'R1', phase: 'done', results: [{ status: 'checked', verdict: VERDICT }] });
    assert.deepEqual(quickCells(s), ['$3,563.05', '185']);
    assert.equal(storageRows(s)[1].all('.TradeCenterMaster_c_quick')[0].textContent, '$3,563.05');
    assert.equal(s.ins.state().check, null);
    storageRows(s)[0].fire('click');
    storageRows(s)[1].fire('click');
    assert.equal(engine.runs.length, 2, 'the other animal checked; this one, known, not again');
    assert.equal(engine.runs[1].items[0].rowKey, a.key);
});

test('a check waits for a run or a refresh going and goes at its end; one that found nothing is not repeated until chosen again (UI list item 76)', () => {
    const engine = fakeEngine();
    let running = true;
    const a = data();
    const s = setup([a], { engine, running: () => running });
    s.ins.open();
    storageRows(s)[0].fire('click');
    assert.equal(engine.runs.length, 0, 'a run going: it waits');
    assert.equal(s.ins.state().wanted, a.key);
    assert.deepEqual(quickCells(s), ['checking…', 'checking…'], 'waiting reads as checking');
    running = false;
    s.ins.onState({ req: 'Rother', phase: 'done', results: [] });
    assert.equal(engine.runs.length, 1, 'the other run ended: the check goes');
    s.ins.onState({ req: 'R1', phase: 'done', results: [{ status: 'notfound' }] });
    assert.deepEqual(quickCells(s), ['–', '–'], 'nothing found: dashes, not checking');
    s.ins.render();
    s.ins.onRows();
    assert.equal(engine.runs.length, 1, 'no loop of checks');
    storageRows(s)[0].fire('click');
    assert.equal(engine.runs.length, 2, 'chosen again: checked again');
    s.ins.onState({ req: 'R2', phase: 'done', refused: true, message: 'a run is going', results: [] });
    assert.equal(s.ins.state().check, null);
    assert.deepEqual(quickCells(s), ['–', '–'], 'refused: dashes');
    const busy = setup([data()], { engine: fakeEngine(), busy: true });
    busy.ins.open();
    storageRows(busy)[0].fire('click');
    assert.equal(busy.ins.state().check, null, 'a refresh paging the Market: no check yet');
    assert.ok(busy.ins.state().wanted);
});

test('no check for an animal on the market, one the Sales Desk checked, or the game\'s selected animal with its quick prices (UI list item 76)', () => {
    const engine = fakeEngine();
    const listed = data({ auctionTimerSeconds: 3600, auctionPrice: 2400 });
    const desk = data();
    const sel = data();
    const s = setup([listed, desk, sel], { engine, verdicts: { [desk.key]: VERDICT }, selected: sel.context.at(-1), limits: { quickTrade: 73944, quickRelease: 48 } });
    s.ins.open();
    assert.equal(s.ins.state().focus.rowKey, sel.key);
    assert.deepEqual(quickCells(s), ['$739.44', '48'], 'the game\'s own');
    s.ins.pick({ kind: 'storage', rowKey: desk.key });
    assert.deepEqual(quickCells(s), ['$3,563.05', '185'], 'the Sales Desk\'s verdict');
    s.ins.pick({ kind: 'storage', rowKey: listed.key });
    assert.equal(engine.runs.length, 0);
    const none = setup([data()], {});
    none.ins.open();
    storageRows(none)[0].fire('click');
    assert.deepEqual(quickCells(none), ['–', '–'], 'no engine: dashes');
});

test('a waiting check goes only for the animal still in the pane, and only while the page shows (UI list item 76)', () => {
    const engine = fakeEngine();
    let running = true;
    const a = data();
    const b = data();
    const s = setup([a, b], { engine, running: () => running });
    s.ins.open();
    storageRows(s)[0].fire('click');
    assert.equal(s.ins.state().wanted, a.key);
    s.ins.pick({ kind: 'market', listing: BOOK[0] });
    assert.equal(s.ins.state().wanted, null, 'a listing in the pane: the storage animal\'s check dropped');
    storageRows(s)[1].fire('click');
    assert.equal(s.ins.state().wanted, b.key);
    s.page.shown = false;
    running = false;
    s.ins.onState({ req: 'Rother', phase: 'done', results: [] });
    assert.equal(engine.runs.length, 0, 'the page closed while it waited: the run\'s end starts nothing');
    s.page.shown = true;
    s.ins.render();
    assert.equal(engine.runs.length, 1, 'shown again: it goes');
    assert.equal(engine.runs[0].items[0].rowKey, b.key);
});
