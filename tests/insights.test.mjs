// The Market Insights page (insights.js; spec 6.1-6.4, 6.6; release 1 plan T11) on a small fake DOM: it opens on the
// storage panel's selected animal, its species column, the Market pane (chart, stats), the Animal pane (the game's price,
// the price steps, every price, a market listing against the curve), the list's tabs, Refresh prices.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInsights, LAYOUT_RECHECK_MS, listingRow, openInsights } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/insights.js';
import { fitName } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/marketstats.js';
import { createPriceBook, listingKey } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { genesOf } from './rows.mjs';
import { node } from './dom.mjs';

let n = 0;
function entry(medal, price, score) {
    n += 1;
    // its four genes all at its score, so its medal score (marketstats.js medalScore) is its score
    const g = score / 100;
    const e = { species: '[Animal_Warthog_Common]', name: `W${n}`, sex: Sex.female, maturity: Maturity.adult, isShoal: false,
        isExhibit: false, medal, colourMorph: undefined, genes: { size: g, longevity: g, fertility: g, immunity: g }, score, price };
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
        names: { animal: s => `n:${s}`, species: over.speciesName || (s => (String(s).includes('Warthog') ? 'Warthog' : 'Cheetah')), morph: over.morph || (s => `m:${s}`) },
        market: {
            refresh: async sp => { refreshed.push(sp); return over.refresh ? over.refresh(sp) : { complete: true, listings: 6 }; },
            busy: () => !!over.busy,
            // the game's species list (market.js speciesAll; UI list item 99)
            speciesAll: () => over.allSpecies || [],
            // the Zoopedia's pictures (market.js zoopediaIcons; UI list item 100)
            zoopediaIcons: () => over.zooIcons || new Map(),
        },
        iconOf: over.iconOf,
        setting: key => ({ priceRule: 'recommended', recommendedPct: -3, cheapestPct: 0, ...(over.settings || {}) })[key],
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
        setTimeout: over.setTimeout || (fn => fn()),
    });
    const q = sel => body.all(sel);
    const texts = sel => q(sel).map(x => x.textContent);
    return { ins, body, q, texts, refreshed, hidden, book, reports, page };
}

// the Animal pane (UI list item 78): its panels' titles, and its information rows as { label, value, place, cc, row },
// all of them or one panel's
const animalPane = s => s.q('.TradeCenterMaster_animalPane')[0];
const panelTitles = s => animalPane(s).all('.TradeCenterMaster_panelTitle').map(t => t.textContent);
function paneRows(s, panel) {
    const box = panel == null ? animalPane(s)
        : animalPane(s).all('.TradeCenterMaster_panel').find(p => (p.all('.TradeCenterMaster_panelTitle')[0] || {}).textContent === panel);
    return box.all('.TradeCenterMaster_infoRow').map(r => {
        const one = cls => r.all(cls)[0];
        return {
            label: (one('.TradeCenterMaster_infoLabel') || {}).textContent, value: (one('.TradeCenterMaster_infoText') || {}).textContent,
            place: one('.TradeCenterMaster_infoPlace') ? one('.TradeCenterMaster_infoPlace').textContent : undefined,
            cc: r.all('.TradeCenterMaster_ccIcon').length > 0, row: r,
        };
    });
}
const paneValue = (s, label) => (paneRows(s).find(r => r.label === label) || {}).value;
// Buy as the game's Adopt: its words, then the price at its right, read as one line
const buyText = b => [b.all('.TradeCenterMaster_buttonLabel')[0].textContent, ...b.all('.TradeCenterMaster_valueText').map(v => v.textContent)].join(' ');
// a folded row (UI list items 91, 92) by its label, and a click on it
const foldOf = (s, label) => s.q('.TradeCenterMaster_fold').find(f => f.all('.TradeCenterMaster_foldLabel')[0].textContent === label);
const flip = (s, label) => foldOf(s, label).all('.TradeCenterMaster_foldRow')[0].fire('click');
// Prices by group's rows, open: { name, cells, row }
const groupRows = s => s.q('.TradeCenterMaster_gtRow').map(row => ({
    name: row.all('.TradeCenterMaster_gtName')[0].textContent, cells: row.all('.TradeCenterMaster_gtCell').map(c => c.textContent), row,
}));

test('opens on the storage panel\'s selected animal: its species, the chart, the stats, the Animal pane', () => {
    const a = data();
    const s = setup([a, data({ species: '[Animal_Cheetah]' })], { selected: a.context.at(-1), verdicts: { [a.key]: { quickTradePrice: 356305, quickReleasePrice: 185 } } });
    s.ins.open();
    assert.equal(s.ins.state().species, 'Warthog_Common');
    assert.deepEqual(s.ins.state().focus, { kind: 'storage', rowKey: a.key });
    // both in storage: one group, A to Z (UI list item 99)
    assert.deepEqual(s.texts('.TradeCenterMaster_spHead'), ['In storage']);
    assert.deepEqual(s.texts('.TradeCenterMaster_spName'), ['Cheetah', 'Warthog'], 'the species in storage, A to Z');
    assert.deepEqual(s.texts('.TradeCenterMaster_spSub'), ['1 in storage', '1 in storage']);
    assert.deepEqual(s.texts('.TradeCenterMaster_speciesCount'), ['–', '6'], 'one count a species, the listings (UI list item 62)');
    assert.deepEqual(s.q('.TradeCenterMaster_speciesCount').map(c => c.tip), ['Not refreshed', '6 listings, median 1,750 CC, 1 min ago'],
        'the median and the age in its tooltip');
    assert.equal(s.q('.TradeCenterMaster_point').length, 6);
    assert.equal(s.q('.TradeCenterMaster_ring').length, 1);
    flip(s, 'Prices by group');
    assert.ok(s.texts('.TradeCenterMaster_gtName').includes('Female adult'));
    assert.equal(paneValue(s, "Game's price"), '1,234', 'the selected animal: the game\'s price');
    assert.ok(paneRows(s).some(r => r.label === 'Default (Recommended −3%)'));
    assert.equal(paneValue(s, 'Quick trade pays'), '$3,563.05');
    assert.ok(paneRows(s).some(r => r.label === 'Cheapest ±0%'));
});

test('Prices: Cheapest at the % its setting holds', () => {
    const a = data();
    const s = setup([a], { selected: a.context.at(-1), settings: { cheapestPct: 20 } });
    s.ins.open();
    assert.ok(paneRows(s).some(r => r.label === 'Cheapest +20%'));
});

test('each scrolling box measures its bar again as the game lays the page out, not only at once (S33f: the list\'s bar showed only after a wheel)', () => {
    const delays = [];
    const a = data();
    const s = setup([a], { selected: a.context.at(-1), setTimeout: (fn, ms) => { delays.push(ms); fn(); } });
    s.ins.open();
    assert.ok(LAYOUT_RECHECK_MS.some(ms => ms >= 250), 'a recheck after layout');
    for (const ms of LAYOUT_RECHECK_MS) assert.ok(delays.filter(d => d === ms).length >= 3, `the Market pane, the Animal pane and the list again at ${ms} ms`);
});

test('a dot puts its listing in the Animal pane, against the curve', () => {
    const s = setup([data()]);
    s.ins.open();
    s.q('.TradeCenterMaster_point')[5].fire('click');
    assert.equal(s.ins.state().focus.kind, 'market');
    assert.ok(paneRows(s).some(r => r.label === 'vs curve'));
    assert.equal(paneValue(s, 'Asking'), '2,000', 'its asking price');
    assert.ok(!panelTitles(s).includes('Price steps'), 'a market listing: the animal and the curve');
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
    assert.deepEqual(s.texts('.TradeCenterMaster_spHead'), ['In storage', 'All species'], 'the book\'s species not in storage: in All species');
    s.q('.TradeCenterMaster_spRow')[0].fire('click');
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
    flip(s, 'Prices by group');
    assert.ok(s.texts('.TradeCenterMaster_gtName').includes('m:[Wolf_Variation_ColourMorph1]'), 'its row in Prices by group');
    // What lists for more's name column is narrower: the name cut to it with "…" (S33i: the game draws none itself)
    assert.ok(s.texts('.TradeCenterMaster_moreName').includes(fitName('m:[Wolf_Variation_ColourMorph1]', 27)), 'and in What lists for more, cut to its column');
    assert.ok(fitName('m:[Wolf_Variation_ColourMorph1]', 27).endsWith('…'));
    assert.equal(paneValue(s, 'Quick trade pays'), '$739.44', 'no Check storage yet: the game’s own, in hundredths');
    assert.equal(paneValue(s, 'Quick release pays'), '48');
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

test('Bargains: the game\'s on/off toggle in the chart\'s heading and a chip in the Market tab show only them; the setting moves the line', () => {
    const s = setup([data()], { book: T12_BOOK });
    s.ins.open();
    s.ins.setTab('market');
    const chips = () => s.q('.TradeCenterMaster_pick').filter(c => c.textContent === 'Bargains');
    const toggles = () => s.q('.TradeCenterMaster_switch');
    assert.equal(chips().length, 1, 'the Market tab\'s chip');
    assert.equal(toggles().length, 1, 'the chart\'s toggle');
    assert.ok(!toggles()[0].classList.contains('TradeCenterMaster_on'));
    const dots = s.q('.TradeCenterMaster_point').length;
    chips()[0].fire('click');
    assert.equal(s.ins.state().bargainsOnly, true);
    assert.ok(toggles()[0].classList.contains('TradeCenterMaster_on'), 'the chart\'s toggle shows it on');
    assert.equal(marketRowsOf(s).length, 1, 'the Market tab: the bargain only');
    assert.equal(cellOf(marketRowsOf(s)[0], 'asking'), '1,000');
    assert.equal(s.q('.TradeCenterMaster_point').length, 1, 'the chart: its dot only');
    assert.ok(dots > 1);
    assert.ok(s.q('.TradeCenterMaster_medianLine').length > 0, 'the lines stay the whole market\'s');
    toggles()[0].fire('click');
    assert.equal(s.ins.state().bargainsOnly, false);
    assert.equal(s.q('.TradeCenterMaster_point').length, dots, 'off again from the chart\'s toggle');
    assert.ok(chips()[0].classList.contains('TradeCenterMaster_on') === false, 'the chip follows');
    const strict = setup([data()], { book: T12_BOOK, settings: { bargainPct: 60 } });
    strict.ins.open();
    strict.ins.setTab('market');
    strict.q('.TradeCenterMaster_switch')[0].fire('click');
    assert.equal(marketRowsOf(strict).length, 0, 'bargainPct 60: none');
});

// UI list item 81: the chart in a tan panel as the Animal pane's, headed "Market prices", the axis choice and Bargains
// at the right of the heading row; no row of controls over it
test('the chart in a tan "Market prices" panel, the axis choice and Bargains as the game\'s toggle in its heading row (UI list item 81)', () => {
    const s = setup([data()]);
    s.ins.open();
    const market = s.q('.TradeCenterMaster_marketPane')[0];
    const panels = market.all('.TradeCenterMaster_panel');
    assert.equal(panels.length, 2, 'the chart\'s, then Prices by group\'s (one medal and one sex: nothing lists for more)');
    const [head, groups, chart] = panels[0].children;
    assert.ok(head.classList.contains('TradeCenterMaster_panelHead') && head.classList.contains('TradeCenterMaster_chartHead'));
    assert.ok(groups.classList.contains('TradeCenterMaster_chartGroups'), 'the groups\' row under the heading (UI list item 90)');
    assert.ok(chart.classList.contains('TradeCenterMaster_chartWrap') && chart.all('.TradeCenterMaster_chart').length === 1, 'the chart under them');
    const [title, axes, bargains] = head.children;
    assert.equal(head.children.length, 3);
    assert.ok(title.classList.contains('TradeCenterMaster_panelTitle') && title.classList.contains('BEAST_title'));
    assert.equal(title.textContent, 'Market prices');
    assert.ok(axes.classList.contains('BEAST_toggle'));
    assert.deepEqual(axes.children.map(c => c.textContent), ['Gene score', 'Vitality', 'Longevity']);
    assert.deepEqual(axes.children.map(c => c.classList.contains('BEAST_on')), [true, false, false]);
    // Bargains: the game's ToggleButton, its label, then the frame and the thumb
    assert.ok(bargains.classList.contains('TradeCenterMaster_switch'));
    assert.equal(bargains.all('.TradeCenterMaster_switchLabel')[0].textContent, 'Bargains');
    assert.equal(bargains.all('.TradeCenterMaster_switchFrame').length + bargains.all('.TradeCenterMaster_switchThumb').length, 2);
    assert.equal(market.all('.TradeCenterMaster_paneTools').length, 0, 'no row of controls over the chart');
    axes.children[1].fire('click');
    assert.equal(s.ins.state().axis, 'size');
    const now = s.q('.TradeCenterMaster_chartHead')[0].children[1];
    assert.deepEqual(now.children.map(c => c.classList.contains('BEAST_on')), [false, true, false]);
    assert.match(s.q('.TradeCenterMaster_point')[0].tip, /^[\d,]+ CC · Vitality \d+$/, 'the dots across Vitality');
});

// UI list item 83: the ring's tooltip names the Animal pane's animal, its price and its place across
test('the ring\'s tooltip: the Animal pane\'s animal, its price, its place across (UI list item 83)', () => {
    const a = data();
    const s = setup([a], { selected: a.context.at(-1) });
    s.ins.open();
    assert.match(s.q('.TradeCenterMaster_ring')[0].tip, /^n:A\d+ · [\d,]+ CC · Average genetics \d+$/);
});

// UI list item 86: the ring is placed across as the dots are, at the medal score on the gene score, so a market
// listing in the Animal pane is ringed on its own dot. This one's gene score is 71, its medal score 70.75 (Bronze)
test('the ring across at the medal score, as the dots: a listing in the Animal pane ringed on its own dot (UI list item 86)', () => {
    const e = { ...entry('bronze', 1750, 71), genes: { size: 6 / 12, longevity: 8 / 12, fertility: 5 / 6, immunity: 5 / 6 } };
    const odd = { ...e, key: listingKey({ ...e, isCC: true }) };
    const s = setup([data()], { book: [...BOOK, odd] });
    s.ins.open();
    s.ins.pick({ kind: 'market', listing: odd });
    const dot = s.q('.TradeCenterMaster_point').find(p => /^1,750 CC/.test(p.tip));
    const ring = s.q('.TradeCenterMaster_ring')[0];
    assert.ok(dot && ring);
    assert.equal(ring.style.left, dot.style.left);
    assert.equal(ring.style.top, dot.style.top);
});

// UI list item 81: the median lines are turned to the plot's shape once the game has laid the page out, as the
// scrolling boxes measure their bars; the next redraw starts from the shape measured
test('the lines turned to the plot\'s shape as the game lays the page out; the next redraw starts from it (UI list item 81)', () => {
    const later = [];
    const a = data();
    const s = setup([a], { selected: a.context.at(-1), setTimeout: (fn, ms) => later.push({ fn, ms }) });
    s.ins.open();
    // the animal's own price line, rising 100 CC a point
    const turn = () => s.q('.TradeCenterMaster_s_own')[0].style.transform;
    const before = turn();
    s.q('.TradeCenterMaster_plot')[0].getBoundingClientRect = () => ({ width: 800, height: 100 });
    const runs = later.splice(0);
    assert.deepEqual([...new Set(runs.map(r => r.ms))].sort((x, y) => x - y), [...LAYOUT_RECHECK_MS].sort((x, y) => x - y));
    for (const r of runs) r.fn();
    const measured = turn();
    assert.notEqual(measured, before, 'turned to the measured shape');
    s.ins.render();
    assert.equal(turn(), measured, 'redrawn from the shape measured');
});

test('a market listing in the Animal pane: its Recommended, the default, the margin, whether a bargain, and Buy', () => {
    const stored = data();
    const s = setup([stored], { book: T12_BOOK, buy: async () => ({ status: 'bought', price: 1000 }) });
    s.ins.open();
    s.ins.pick({ kind: 'market', listing: CHEAP });
    assert.equal(paneValue(s, 'Asking'), '1,000');
    assert.match(paneValue(s, 'Recommended'), /^[\d,]+$/);
    assert.ok(paneRows(s).some(r => r.label === 'Default (Recommended −3%)'));
    assert.match(paneValue(s, 'Margin'), /^\+/);
    assert.equal(paneValue(s, 'Bargain'), 'Yes');
    const buy = s.q('.TradeCenterMaster_buy');
    assert.equal(buy.length, 1);
    assert.equal(buyText(buy[0]), 'Buy', 'no price before the game selects it');
    assert.ok(!buy[0].classList.contains('TradeCenterMaster_disabled'));
    s.ins.pick({ kind: 'storage', rowKey: s.ins.state().buying === null ? stored.key : null });
    assert.ok(panelTitles(s).includes('Price steps'), 'a storage animal in the pane');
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
    assert.equal(buyText(button()), 'Buy');
    button().fire('click');
    assert.equal(calls, 1, 'one click: no second-click confirm (agent notes 2.8)');
    assert.equal(buyText(button()), 'Buy …');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'));
    button().fire('click');
    assert.equal(calls, 1, 'a second click while it goes is not a second buy');
    update({ phase: 'running', results: [{ status: 'working', price: 1000 }] });
    assert.equal(buyText(button()), 'Buy 1,000', 'the live price, as the game told it');
    finish({ status: 'bought', price: 1000 });
    await new Promise(r => setImmediate(r));
    assert.equal(buyText(button()), 'Bought 1,000');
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
    assert.equal(buyText(s.q('.TradeCenterMaster_buy')[0]), 'n:[AnimalExchange_CannotAfford]', "through the game's text");
    await once();
    assert.equal(buyText(s.q('.TradeCenterMaster_buy')[0]), 'Not found');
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
    assert.equal(buyText(button()), 'Check the trade centre', 'a timeout after the Adopt: not "No answer"');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'));
    button().fire('click');
    button().fire('click');
    assert.equal(calls, 1, 'and never clicked again into a second Adopt');
    s.ins.pick({ kind: 'market', listing: other });
    button().fire('click');
    await new Promise(r => setImmediate(r));
    assert.equal(calls, 2);
    assert.equal(buyText(button()), 'Check the trade centre');
    assert.ok(button().classList.contains('TradeCenterMaster_disabled'), 'the engine gone quiet mid-run: the same');
});

test('the Market tab works its bargains out again when the Bargains setting or the book changes, not on every redraw (S28)', () => {
    const settings = { bargainPct: 30 };
    const s = setup([data()], { book: T12_BOOK, settings });
    s.ins.open();
    s.ins.setTab('market');
    s.q('.TradeCenterMaster_pick').filter(c => c.textContent === 'Bargains')[0].fire('click');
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
    assert.equal(s.q('.TradeCenterMaster_spRow').length, 0, 'nothing to show yet');
    rows.push(data());
    s.ins.onRows();
    const lines = s.q('.TradeCenterMaster_spRow');
    assert.equal(lines.length, 1, 'the species list fills');
    assert.ok(lines[0].classList.contains('TradeCenterMaster_on'), 'its species chosen, as open() would');
    rows.push(data({ species: '[Animal_Cheetah]' }));
    s.ins.onRows();
    assert.equal(s.q('.TradeCenterMaster_spRow').length, 2, 'a species of rows that come later joins the list');
    const before = s.q('.TradeCenterMaster_spRow')[0];
    s.ins.onRows();
    assert.equal(s.q('.TradeCenterMaster_spRow')[0], before, 'nothing new: not redrawn');
    // one update takes the last cheetah away as the first flamingo comes: the same count, another species
    rows.splice(1, 1, data({ species: '[Animal_Flamingo]' }));
    s.ins.onRows();
    assert.notEqual(s.q('.TradeCenterMaster_spRow')[0], before, 'a species swapped for another: redrawn');
    assert.equal(s.q('.TradeCenterMaster_spRow').length, 2);
});

// UI list items 61, 67, 68: the Market pane's head as the desks' band, its stats table's headings over their values
test('the Market pane: its title, its note, the desks\' Refresh prices for the species shown, greyed while busy (UI list items 61, 68)', async () => {
    let finish;
    const s = setup([data()], { refresh: () => new Promise(r => { finish = r; }) });
    s.ins.open();
    const head = () => s.q('.TradeCenterMaster_marketPane')[0].all('.TradeCenterMaster_paneHead')[0];
    assert.deepEqual(head().children.slice(0, 2).map(c => c.textContent), ['Warthog', '6 listings · none yours · 1 min ago']);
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

// UI list item 92: Prices by group, one row closed at first, the median of the listings shown at its right; open, the
// table in groups: the headings over fixed columns (each with its words in a tooltip), only Median bold, a colour
// morph's short name with its whole name in a tooltip, Yours faint while none is yours. Every row the same cells in the
// same order, so the fixed widths (tcm.css) line the values up (item 71)
const KING = '[Springbok_Variation_ColourMorph5]';
const MORPH_BOOK = [...BOOK, entry('silver', 3000, 61), entry('silver', 3200, 62)].map((e, i) => (i >= 6 ? { ...e, colourMorph: KING } : e));
// the game's words for the colour morph: its short name, then its coat
const morphNames = s => (s === KING ? 'King springbok: White pied coat' : `m:${s}`);
test('Prices by group: one row with the median, closed at first; open, the table in its groups, only Median bold (UI list items 71, 92)', () => {
    const a = data();
    const listed = data({ auctionTimerSeconds: 3600, auctionPrice: 2400 });
    const s = setup([a, listed], { selected: a.context.at(-1), book: MORPH_BOOK, morph: morphNames });
    s.ins.open();
    const fold = () => foldOf(s, 'Prices by group');
    assert.ok(fold(), 'its row');
    assert.equal(iconOf(fold().all('.TradeCenterMaster_foldIcon')[0]), 'url(/img/icons/Icon_ConservationCredits.svg)');
    const value = fold().all('.TradeCenterMaster_foldValue')[0];
    assert.equal(value.all('.TradeCenterMaster_foldNote')[0].textContent, 'Median');
    assert.equal(value.all('.TradeCenterMaster_foldText')[0].textContent, '1,850', 'the median of the 8 listings shown');
    assert.equal(s.q('.TradeCenterMaster_gtRow').length, 0, 'closed at first');
    assert.ok(!fold().all('.TradeCenterMaster_foldCaret')[0].classList.contains('TradeCenterMaster_up'), 'the caret down');
    flip(s, 'Prices by group');
    assert.equal(s.ins.state().folds.prices, true);
    assert.ok(fold().all('.TradeCenterMaster_foldCaret')[0].classList.contains('TradeCenterMaster_up'), 'open: the caret up');
    const head = s.q('.TradeCenterMaster_gtHead')[0];
    const heads = head.all('.TradeCenterMaster_gtCell');
    assert.deepEqual(heads.map(c => c.textContent), ['Count', 'Min', 'P25', 'Median', 'Average', 'P75', 'Max', '']);
    assert.equal(iconOf(heads[7].children[0]), 'url(/img/icons/IconGenetics.svg)', 'Genes as the game\'s Genetics icon');
    assert.deepEqual(heads.map(c => c.classList.contains('BEAST_soft')), [true, true, true, false, true, true, true, true], 'Median\'s heading in full ink');
    // the groups: All and Yours, then each group's heading over its rows
    const titles = s.q('.TradeCenterMaster_groupTable')[0].children.filter(c => c.classList.contains('TradeCenterMaster_groupHead')).map(c => c.textContent);
    assert.deepEqual(titles, ['Sex and age', 'Medal', 'Colour morph']);
    const rows = groupRows(s);
    assert.deepEqual(rows.map(r => r.name), ['All', 'Yours', 'Female adult', 'Silver', 'King springbok', 'Normal coat'], 'Normal coat last, What lists for more\'s base (S33i)');
    assert.ok(rows.every(r => r.cells.length === 8), 'every row the same columns');
    assert.deepEqual(rows[1].cells.slice(0, 4), ['1', '2,400', '2,400', '2,400'], 'Yours: your listing of the species');
    assert.ok(!rows[1].row.classList.contains('TradeCenterMaster_dim'));
    for (const r of rows) {
        const bold = r.row.all('.TradeCenterMaster_gtCell').map(c => c.classList.contains('BEAST_strong'));
        assert.deepEqual(bold, [false, false, false, true, false, false, false, false], `${r.name}: only Median bold`);
        assert.ok(!r.row.all('.TradeCenterMaster_gtName')[0].classList.contains('BEAST_soft'), `${r.name}: its name in full ink`);
    }
    assert.ok(rows[0].row.classList.contains('TradeCenterMaster_gtAll'), 'All\'s name bold (tcm.css)');
    const morph = rows[4].row.all('.TradeCenterMaster_gtName')[0];
    assert.equal(morph.tip, 'King springbok: White pied coat', 'the whole name in its tooltip');
    // the icons: none for All, the trade icon for Yours, the sex badge, the medal coin in its colours, the morph's
    const icons = rows.map(r => r.row.all('.TradeCenterMaster_groupIcon')[0]);
    assert.equal(icons[0].children.length, 0);
    assert.equal(iconOf(icons[1].children[0]), 'url(/img/icons/IconTrade.svg)');
    assert.ok(icons[2].children[0].classList.contains('TradeCenterMaster_female'));
    assert.equal(iconOf(icons[3].children[0]), 'url(/img/icons/Icon_Genetics_Silver.svg)');
    assert.ok(icons[3].children[0].classList.contains('TradeCenterMaster_ownColours'));
    assert.equal(iconOf(icons[4].children[0]), 'url(/img/icons/Icon_ColourVariant.svg)');
    // none yours: Yours faint, its figures dashes
    const none = setup([data()], { book: MORPH_BOOK, morph: morphNames });
    none.ins.open();
    flip(none, 'Prices by group');
    const yours = groupRows(none)[1];
    assert.ok(yours.row.classList.contains('TradeCenterMaster_dim'));
    assert.deepEqual(yours.cells, ['0', '–', '–', '–', '–', '–', '–', '–']);
    assert.equal(animalPane(s).all('.TradeCenterMaster_groupTable').length, 0, 'the Animal pane\'s figures in the game\'s rows');
});

// UI list item 93: What lists for more, each group against one base row, in place of the premiums' line and the price
// histogram, which are gone; your listings' count in the pane's head
test('What lists for more: each group against its base row, a bar each on one scale, the multiple of the base\'s median; no premiums\' line, no histogram (UI list item 93)', () => {
    const males = [0, 1, 2].map(i => relist(entry('silver', 1000 + 50 * i, 60 + i), { sex: Sex.male }));
    const s = setup([data()], { book: [...MORPH_BOOK, ...males], morph: morphNames });
    s.ins.open();
    const panel = s.q('.TradeCenterMaster_more')[0];
    assert.equal(panel.all('.TradeCenterMaster_panelTitle')[0].textContent, 'What lists for more');
    assert.deepEqual(panel.children.filter(c => c.classList.contains('TradeCenterMaster_groupHead')).map(c => c.textContent), ['Colour morph', 'Sex']);
    const rows = panel.all('.TradeCenterMaster_moreRow').map(r => ({
        name: r.all('.TradeCenterMaster_moreName')[0].textContent, count: r.all('.TradeCenterMaster_moreCount')[0].textContent,
        median: r.all('.TradeCenterMaster_valueText')[0].textContent, bar: r.all('.TradeCenterMaster_moreBar')[0].style.width,
        times: r.all('.TradeCenterMaster_moreTimes')[0], base: r.classList.contains('TradeCenterMaster_moreBase'), r,
    }));
    assert.deepEqual(rows.map(r => [r.name, r.count, r.median, r.base]), [
        ['King springbok', '2 listed', '3,100', false], ['Normal coat', '9 listed', '1,600', true],
        ['Female', '8 listed', '1,850', false], ['Male', '3 listed', '1,050', true],
    ]);
    assert.deepEqual(rows.map(r => r.bar), ['100.0%', `${((1600 / 3100) * 100).toFixed(1)}%`, `${((1850 / 3100) * 100).toFixed(1)}%`, `${((1050 / 3100) * 100).toFixed(1)}%`], 'one scale');
    const text = r => r.times.children.map(c => c.textContent).join(' ');
    assert.deepEqual(rows.map(text), ['1.9× Normal coat', '', '1.8× Male', ''], 'the base has none');
    assert.ok(rows[0].times.all('.TradeCenterMaster_moreFigure')[0].classList.contains('BEAST_strong'), 'the figure bold');
    assert.equal(rows[0].times.tip, 'King springbok: 3,100 CC, 1.9 times Normal coat\'s 1,600 CC.');
    assert.equal(rows[0].r.all('.TradeCenterMaster_moreName')[0].tip, 'King springbok: White pied coat');
    assert.ok(rows[0].r.all('.TradeCenterMaster_moreMedian')[0].classList.contains('BEAST_strong'), 'the median bold');
    assert.ok(!rows[0].r.all('.TradeCenterMaster_moreCount')[0].classList.contains('BEAST_soft'), 'the count in full ink');
    assert.equal(iconOf(rows[1].r.all('.TradeCenterMaster_groupIcon')[0].children[0]), 'url(/img/icons/Icon_Trend_Neutral.svg)', 'the usual coat: the game\'s dash');
    assert.ok(rows[3].r.all('.TradeCenterMaster_groupIcon')[0].children[0].classList.contains('TradeCenterMaster_male'));
    for (const gone of ['.TradeCenterMaster_premium', '.TradeCenterMaster_premiums', '.TradeCenterMaster_ladder', '.TradeCenterMaster_ladderRow']) {
        assert.equal(s.q(gone).length, 0, `${gone}: gone`);
    }
    assert.ok(!s.texts('.TradeCenterMaster_paneNote').some(t => t.startsWith('Yours:')), 'no footprint line');
    // too few on one side: "–", its tooltip says so
    const one = setup([data()], { book: [...MORPH_BOOK.slice(0, 7), ...males], morph: morphNames });
    one.ins.open();
    const king = one.q('.TradeCenterMaster_moreRow')[0];
    assert.equal(king.all('.TradeCenterMaster_moreFigure')[0].textContent, '–');
    assert.equal(king.all('.TradeCenterMaster_moreTimes')[0].tip, 'Too few listings of King springbok or Normal coat to compare.');
});

test('the Market pane\'s head: your live listings of the species counted, "none yours" without (UI list item 93)', () => {
    const listed = [data({ auctionTimerSeconds: 3600, auctionPrice: 2400 }), data({ auctionTimerSeconds: 3600, auctionPrice: 2600 })];
    const s = setup([data(), ...listed]);
    s.ins.open();
    assert.equal(s.q('.TradeCenterMaster_paneNote')[0].textContent, '6 listings · 2 yours · 1 min ago');
    const fresh = setup([data()], { emptyBook: true });
    fresh.ins.open();
    assert.equal(fresh.q('.TradeCenterMaster_paneNote')[0].textContent, 'Not refreshed · none yours');
});

test('the Animal pane: labels at the left, values bold at the right; the game\'s price, in Prices, only when the game gives it (UI list items 66, 69, 78)', () => {
    const a = data();
    const b = data({ colormorphLabel: '[Wolf_Variation_ColourMorph1]' });
    const s = setup([a, b], { selected: a.context.at(-1) });
    s.ins.open();
    const labels = () => paneRows(s).map(r => r.label);
    assert.ok(paneRows(s).every(r => r.row.children.some(c => c.classList.contains('TradeCenterMaster_infoLabel'))), 'every row its label');
    assert.ok(animalPane(s).all('.TradeCenterMaster_infoValue').every(v => v.classList.contains('BEAST_strong')), 'values bold');
    const game = paneRows(s, 'Prices').find(r => r.label === "Game's price");
    assert.ok(game, 'the animal selected in the game\'s list: its price, in Prices');
    assert.deepEqual([game.value, game.cc, game.place], ['1,234', true, ''], 'a CC amount, no place in line');
    s.ins.pick({ kind: 'storage', rowKey: b.key });
    flip(s, 'Average genetics');
    assert.ok(labels().includes('m:[Wolf_Variation_ColourMorph1]'), 'its colour morph\'s row, the genetics open');
    assert.ok(!labels().includes("Game's price"), 'another animal: no line, not a dash');
    const none = setup([a], { selected: a.context.at(-1), limits: { def: 0 } });
    none.ins.open();
    assert.ok(!paneRows(none).some(r => r.label === "Game's price"), 'no price from the game: no line');
});

test('the Animal pane names the gene score "Average genetics", for a storage animal and a market listing (UI list items 77, 91)', () => {
    const s = setup([data()], { book: T12_BOOK });
    s.ins.open();
    const labels = () => animalPane(s).all('.TradeCenterMaster_foldLabel').map(l => l.textContent);
    s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children[0].fire('click');
    assert.equal(s.ins.state().focus.kind, 'storage');
    assert.deepEqual(labels(), ['Average genetics']);
    s.ins.pick({ kind: 'market', listing: CHEAP });
    assert.deepEqual(labels(), ['Average genetics'], 'a market listing\'s too');
});

// UI list item 94: a tooltip shown goes when its pane scrolls (the colour morph's stayed while the Animal pane scrolled
// to Prices), and when a redraw takes its element away (a fold opened)
test('a wheel over the Market pane, the Animal pane or the list takes down a tooltip shown; so does a redraw (UI list item 94)', () => {
    const a = data();
    const s = setup([a, data()], { selected: a.context.at(-1) });
    s.ins.open();
    for (const box of ['.TradeCenterMaster_marketPane', '.TradeCenterMaster_animalPane', '.TradeCenterMaster_insBottom']) {
        const vp = s.q(box)[0].all('.TradeCenterMaster_viewport')[0];
        const before = s.hidden.n;
        vp.fire('wheel', { deltaY: 1 });
        assert.equal(s.hidden.n, before + 1, `${box}: hidden as it scrolls`);
    }
    const before = s.hidden.n;
    flip(s, 'Average genetics');
    assert.ok(s.hidden.n > before, 'a redraw too');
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
const quickCells = s => [paneValue(s, 'Quick trade pays'), paneValue(s, 'Quick release pays')];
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

// UI list items 78, 79: the Animal pane as the game's animal panel (the owner's approved mock-up)
const content = s => animalPane(s).all('.TradeCenterMaster_content')[0];
const iconOf = e => e.style.backgroundImage;

test('the header band: the name, the species in the game\'s italics, the sex badge, over the scrolling body; none without an animal (UI list item 78)', () => {
    const a = data({ gender: Sex.male });
    const s = setup([a], { selected: a.context.at(-1), book: T12_BOOK });
    s.ins.open();
    const head = () => animalPane(s).children[0];
    assert.ok(head().classList.contains('TradeCenterMaster_animalHead'), 'the band first');
    assert.ok(animalPane(s).children[1].classList.contains('TradeCenterMaster_scrollPane'), 'the body under it scrolls');
    const name = head().all('.TradeCenterMaster_animalName')[0];
    assert.equal(name.textContent, `n:${a.values.name}`, 'the game\'s text for the name');
    assert.equal(name.tip, name.textContent, 'its words in a tooltip, as a long one is cut');
    assert.equal(head().all('.TradeCenterMaster_animalSpeciesText')[0].textContent, 'Warthog');
    const badge = head().all('.TradeCenterMaster_sex')[0];
    assert.ok(badge.classList.contains('TradeCenterMaster_male'));
    assert.equal(iconOf(badge.children[0]), 'url(/img/icons/IconMale.svg)');
    s.ins.pick({ kind: 'market', listing: CHEAP });
    assert.equal(head().all('.TradeCenterMaster_animalName')[0].textContent, `n:${CHEAP.name}`, 'a listing\'s too');
    assert.ok(head().all('.TradeCenterMaster_sex')[0].classList.contains('TradeCenterMaster_female'));
    s.ins.pick(null);
    assert.equal(animalPane(s).all('.TradeCenterMaster_animalHead').length, 0, 'no animal: no band');
    assert.equal(paneRows(s).length, 0);
});

test('the Timeline: the stage and age in the game\'s words; the bar from the species\' stage ages, the arrow at the age; for a listing from its age when read (UI list item 79)', () => {
    const a = data({ age: '[AnimalExchange_Animal_Age:Years=(7.46)]' });
    const aged = { ...entry('silver', 1800, 61), maturity: Maturity.elderly, age: 10.5 };
    const s = setup([a], { selected: a.context.at(-1), book: [...BOOK, aged] });
    s.ins.open();
    const life = () => animalPane(s).all('.TradeCenterMaster_panel')[0];
    assert.equal(life().all('.TradeCenterMaster_tlRow')[0].all('.TradeCenterMaster_infoText')[0].textContent, 'Adult, 7.4 years old', 'the first panel');
    const card = () => life().all('.TradeCenterMaster_tl')[0];
    assert.equal(card().tip, 'Young adult at 2 · Adult at 4 · Elderly at 10 · Lives 11 to 21 years', 'the warthog\'s, from the game\'s data');
    const arrow = () => card().all('.TradeCenterMaster_tlArrow')[0];
    assert.equal(arrow().style.left, `${((7.46 / 21) * 100).toFixed(2)}%`, 'its age on the warthog\'s 21 years');
    assert.ok(arrow().classList.contains('TradeCenterMaster_tl_greenDark'), 'an adult\'s colour');
    assert.deepEqual(card().all('.TradeCenterMaster_tlMark').map(m => m.style.left), ['0.00%', `${((2 / 21) * 100).toFixed(2)}%`, `${((4 / 21) * 100).toFixed(2)}%`, `${((10 / 21) * 100).toFixed(2)}%`, '100.00%']);
    assert.equal(card().all('.TradeCenterMaster_tlMark').filter(m => /_tl_/.test(m.className)).length, 3, 'juvenile, young adult and adult reached');
    s.ins.pick({ kind: 'market', listing: aged });
    assert.equal(life().all('.TradeCenterMaster_infoText')[0].textContent, 'Elderly, 10.5 years old', 'a listing: the age its refresh read');
    assert.equal(arrow().style.left, `${((10.5 / 21) * 100).toFixed(2)}%`);
    s.ins.pick({ kind: 'market', listing: CHEAP });
    assert.equal(life().all('.TradeCenterMaster_infoText')[0].textContent, 'Adult', 'no age read: the stage alone');
    assert.equal(card().all('.TradeCenterMaster_tlArrow').length, 0, 'and no arrow');
    s.ins.setTab('market');
    const ages = s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children.map(r => r.all('.TradeCenterMaster_c_age')[0].children.at(-1).textContent);
    assert.ok(ages.includes('10.5'), 'the Market tab\'s Maturity column has the listing\'s age too');
    const okapi = data({ species: '[Animal_Okapi]', age: 4 });
    const unknown = setup([okapi], { selected: okapi.context.at(-1) });
    unknown.ins.open();
    const tl = animalPane(unknown).all('.TradeCenterMaster_tl')[0];
    assert.equal(tl.all('.TradeCenterMaster_tlArrow').length, 0, 'a species the table lacks: the stages in equal parts, no place claimed');
    assert.equal(tl.tip, undefined, 'and no tooltip');
    assert.equal(animalPane(unknown).all('.TradeCenterMaster_tlRow')[0].all('.TradeCenterMaster_infoText')[0].textContent, 'Adult, 4.0 years old');
});

// UI list item 91: the genetics fold into one row as the game's Market filter's Genetics row: the caret, the Genetics
// icon, "Average genetics", the medal in its own colours and the gene score at the right; closed at first, a click opens
// the genes as the game's pills and the colour morph; the Genetic Rating and Average genetics cards gone. The row keeps
// its state while the page is open, through other animals; the page opened again starts closed
test('the genetics: one row, Average genetics with the medal and %, closed at first; open, the genes as the game\'s pills; no cards (UI list item 91)', () => {
    const a = data({ ...genesOf(1, 0.66, 0.65, 0.32), colormorphLabel: '[Wolf_Variation_ColourMorph1]' });
    const s = setup([a, data()], { selected: a.context.at(-1) });
    s.ins.open();
    assert.equal(animalPane(s).all('.TradeCenterMaster_infoCard').length + animalPane(s).all('.TradeCenterMaster_infoCards').length, 0, 'no cards');
    const fold = () => foldOf(s, 'Average genetics');
    const row = fold().all('.TradeCenterMaster_foldFill')[0];
    assert.deepEqual(row.children.map(c => c.className.split(' ')[0]), ['TradeCenterMaster_foldCaret', 'BEAST_icon', 'TradeCenterMaster_foldLabel', 'TradeCenterMaster_foldValue'],
        'the caret before the icon, as the game\'s');
    assert.equal(iconOf(row.children[1]), 'url(/img/icons/IconGenetics.svg)');
    const [medal, pct] = row.children[3].children;
    assert.equal(iconOf(medal), 'url(/img/icons/Icon_Genetics_Silver.svg)');
    assert.ok(medal.classList.contains('TradeCenterMaster_ownColours'), 'the medal in its own colours');
    assert.equal(medal.tip, 'Genetic Rating: Silver');
    assert.equal(pct.textContent, '66%');
    assert.ok(row.children[3].classList.contains('BEAST_strong'), 'bold');
    assert.equal(fold().all('.TradeCenterMaster_foldOutline').length, 1, 'the list item\'s outline: a row to click');
    assert.equal(paneRows(s).filter(r => r.row.classList.contains('TradeCenterMaster_gene')).length, 0, 'closed at first');
    assert.equal(s.ins.state().folds.genetics, false);
    flip(s, 'Average genetics');
    assert.equal(s.ins.state().folds.genetics, true);
    assert.ok(fold().all('.TradeCenterMaster_foldCaret')[0].classList.contains('TradeCenterMaster_up'), 'open: the caret up');
    const body = fold().all('.TradeCenterMaster_foldBody')[0];
    const genes = body.children.filter(r => r.classList.contains('TradeCenterMaster_gene'));
    assert.deepEqual(genes.map(r => r.all('.TradeCenterMaster_infoLabel')[0].textContent), ['Vitality', 'Longevity', 'Fertility', 'Immunity']);
    assert.deepEqual(genes.map(r => iconOf(r.children[0])), ['IconSize', 'IconLongevity', 'IconFertility', 'IconImmunity'].map(i => `url(/img/icons/${i}.svg)`));
    const pills = genes.map(r => r.all('.TradeCenterMaster_pill')[0]);
    assert.deepEqual(pills.map(p => p.className.match(/TradeCenterMaster_pill_(\w+)/)[1]), ['good', 'good', 'warn', 'bad'], 'teal from 66, orange 33 to 65, red under 33');
    assert.deepEqual(pills.map(p => p.all('.TradeCenterMaster_pillValue')[0].textContent), ['100%', '66%', '65%', '32%']);
    assert.deepEqual(pills.map(p => p.all('.TradeCenterMaster_pillFill')[0].style.width), ['100%', '66%', '65%', '32%']);
    const morph = body.children.at(-1);
    assert.ok(morph.classList.contains('TradeCenterMaster_dim'), 'then the colour morph\'s row');
    assert.equal(morph.all('.TradeCenterMaster_infoLabel')[0].textContent, 'm:[Wolf_Variation_ColourMorph1]');
    // kept open through another animal and a market listing, while the page is open
    s.ins.pick({ kind: 'storage', rowKey: s.ins.state().focus.rowKey === a.key ? data().key : a.key });
    s.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children[1].fire('click');
    assert.ok(foldOf(s, 'Average genetics').all('.TradeCenterMaster_foldBody').length === 1, 'another animal: still open');
    s.ins.pick({ kind: 'market', listing: BOOK[0] });
    assert.ok(foldOf(s, 'Average genetics').all('.TradeCenterMaster_foldBody').length === 1, 'a listing: still open');
    // the page opened again: closed, as the game's filter pop-up
    s.ins.open();
    assert.equal(s.ins.state().folds.genetics, false);
    assert.equal(foldOf(s, 'Average genetics').all('.TradeCenterMaster_foldBody').length, 0);
    // no medal: the game's dash in the ink; an exhibit animal: the genes the game shows for it
    const none = setup([data({ ratings: 'None', ...genesOf(0.33, 0.5, 0.5, 0.5) })], {});
    none.ins.open();
    none.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children[0].fire('click');
    const noMedal = foldOf(none, 'Average genetics').all('.TradeCenterMaster_foldValue')[0].children[0];
    assert.equal(iconOf(noMedal), 'url(/img/icons/Icon_Trend_Neutral.svg)');
    assert.ok(!noMedal.classList.contains('TradeCenterMaster_ownColours'), 'no medal: the game\'s dash in the ink');
    assert.equal(noMedal.tip, 'Genetic Rating: None');
    flip(none, 'Average genetics');
    assert.equal(paneRows(none).find(r => r.row.classList.contains('TradeCenterMaster_gene')).row.all('.TradeCenterMaster_pill')[0].className.match(/pill_(\w+)/)[1], 'warn', '33 is orange');
    const exhibit = setup([data({ isExhibit: true })], {});
    exhibit.ins.open();
    exhibit.q('.TradeCenterMaster_insBottom')[0].all('.TradeCenterMaster_content')[0].children[0].fire('click');
    flip(exhibit, 'Average genetics');
    assert.deepEqual(paneRows(exhibit).filter(r => r.row.classList.contains('TradeCenterMaster_gene')).map(r => r.label), ['Longevity', 'Fertility'], 'an exhibit animal: the genes the game shows for it');
});

test('a storage animal\'s panels: Price steps, Prices with In line, Quick actions, Confidence; Recommended and the default once, in Prices; the comparables and their group once, in Price steps (UI list item 78)', () => {
    const a = data();
    const s = setup([a], { selected: a.context.at(-1), verdicts: { [a.key]: VERDICT } });
    s.ins.open();
    assert.deepEqual(panelTitles(s), ['Price steps', 'Prices', 'Quick actions', 'Confidence'], 'the genetics a row, no title (UI list item 91)');
    const steps = paneRows(s, 'Price steps');
    assert.deepEqual(steps.map(r => r.label), ['Comparables', 'Group', 'Median', 'Fitted to genes', 'Allowed range', "Game's limits"]);
    assert.deepEqual(steps.map(r => r.cc), [false, false, true, true, true, true], 'the game\'s CC leaf on CC amounts only');
    assert.equal(steps[0].value, '6');
    assert.equal(animalPane(s).all('.TradeCenterMaster_colHead')[0].textContent, 'In line', 'Prices\' column heading');
    const prices = paneRows(s, 'Prices');
    assert.deepEqual(prices.map(r => r.label), ['Recommended', 'Suggested', 'Cheapest ±0%', 'Place in line 25%', 'Quick release ×10', 'Default (Recommended −3%)', "Game's price"]);
    assert.ok(prices.slice(0, 5).every(r => r.cc && /^\d+ of \d+$/.test(r.place)), 'each a CC amount with its place in line');
    const all = paneRows(s).map(r => r.label);
    for (const once of ['Recommended', 'Default (Recommended −3%)', 'Comparables', 'Group']) {
        assert.equal(all.filter(l => l === once).length, 1, `${once} once`);
    }
    assert.ok(!all.includes('Match') && !all.some(l => /comparables/.test(l)), 'the confidence\'s count and match not repeated');
    const quick = paneRows(s, 'Quick actions');
    assert.deepEqual(quick.map(r => [r.label, r.value, r.cc, r.place]), [['Quick trade pays', '$3,563.05', false, undefined], ['Quick release pays', '185', true, undefined]],
        'cash keeps its $, CC its leaf; no In line');
    assert.deepEqual(quick.map(r => iconOf(r.row.children[0])), ['url(/img/icons/IconTrade.svg)', 'url(/img/icons/IconReleaseToWild.svg)']);
    const conf = paneRows(s, 'Confidence');
    assert.deepEqual(conf.map(r => [r.label, r.value]), [['Level', 'High'], ['Scaled', 'No'], ['Guessed step', 'No']]);
    const meter = conf[0].row.children[0];
    assert.ok(meter.classList.contains('TradeCenterMaster_meter') && meter.classList.contains('TradeCenterMaster_good'), 'the tables\' meter first');
    assert.equal(meter.all('.TradeCenterMaster_on').length, 3);
});

test('Quick actions: "checking…" without a leaf while the check runs, then the values (UI list items 76, 78)', () => {
    const engine = fakeEngine();
    const a = data();
    const s = setup([a], { engine });
    s.ins.open();
    storageRows(s)[0].fire('click');
    const quick = () => paneRows(s, 'Quick actions').map(r => [r.value, r.cc]);
    assert.deepEqual(quick(), [['checking…', false], ['checking…', false]]);
    s.ins.onState({ req: 'R1', phase: 'done', results: [{ status: 'checked', verdict: VERDICT }] });
    assert.deepEqual(quick(), [['$3,563.05', false], ['185', true]]);
});

// UI list items 87, 88: Prices' In line and × Release, each heading and each value with its tooltip in words; × Release
// "–" until what Quick release pays is known, or when it pays nothing. The Quick actions panel has neither column
const pricesPanel = s => animalPane(s).all('.TradeCenterMaster_panel').find(p => (p.all('.TradeCenterMaster_panelTitle')[0] || {}).textContent === 'Prices');
const cellOfRow = (r, k) => r.row.all(`.TradeCenterMaster_info${k}`)[0];
test('Prices: In line and × Release, each heading and value with a tooltip in words; × Release "–" until Quick release is known (UI list items 87, 88)', () => {
    const a = data();
    const s = setup([a], { selected: a.context.at(-1), verdicts: { [a.key]: VERDICT } });
    s.ins.open();
    const heads = pricesPanel(s).all('.TradeCenterMaster_colHead');
    assert.deepEqual(heads.map(h => h.textContent), ['In line', '× Release']);
    assert.ok(heads[0].classList.contains('TradeCenterMaster_colInner') && !heads[1].classList.contains('TradeCenterMaster_colInner'), 'the last heading keeps the margin');
    assert.ok(heads[1].classList.contains('TradeCenterMaster_colTimes'));
    assert.equal(heads[0].tip, 'Where each price would sit among the 6 listings it\'s priced from, cheapest first.');
    assert.equal(heads[1].tip, `Each price as a multiple of what Quick release pays for n:${a.values.name} (185 CC).`);
    const rows = paneRows(s, 'Prices');
    const of = label => rows.find(r => r.label === label);
    // Cheapest ±0%, 1,500: the cheapest; 1,500 / 185 = 8.1. The game's price, 1,234: 6.7 times
    assert.equal(of('Cheapest ±0%').place, '1 of 7');
    assert.equal(cellOfRow(of('Cheapest ±0%'), 'Place').tip, 'None of the 6 listings are cheaper.');
    assert.equal(cellOfRow(of('Cheapest ±0%'), 'Times').textContent, '8.1×');
    assert.equal(cellOfRow(of('Cheapest ±0%'), 'Times').tip, '1,500 CC is 8.1 times what Quick release pays (185 CC).');
    assert.equal(cellOfRow(of("Game's price"), 'Times').textContent, '6.7×');
    assert.equal(cellOfRow(of("Game's price"), 'Place').tip, undefined, 'the game\'s price has no place: no tooltip');
    for (const r of rows.filter(x => x.place)) {
        const [k, n] = r.place.split(' of ').map(Number);
        assert.equal(cellOfRow(r, 'Place').tip, k > 1 ? `${k - 1} of the ${n - 1} listings ${k === 2 ? 'is' : 'are'} cheaper.` : `None of the ${n - 1} listings are cheaper.`, r.label);
        assert.match(cellOfRow(r, 'Times').textContent, /^\d+(\.\d)?×$/, `${r.label}: a multiple`);
    }
    assert.ok(paneRows(s, 'Quick actions').every(r => !cellOfRow(r, 'Times') && !cellOfRow(r, 'Place')), 'the quick actions: neither column');
    // not yet known: every multiple "–", no value tooltips
    const b = data();
    const u = setup([b], { selected: b.context.at(-1) });
    u.ins.open();
    assert.ok(paneRows(u, 'Prices').every(r => cellOfRow(r, 'Times').textContent === '–' && cellOfRow(r, 'Times').tip === undefined));
    assert.equal(pricesPanel(u).all('.TradeCenterMaster_colTimes')[0].tip, `Each price as a multiple of what Quick release pays for n:${b.values.name}, once that is known.`);
    // Quick release pays nothing: "–"
    const c = data();
    const z = setup([c], { selected: c.context.at(-1), verdicts: { [c.key]: { ...VERDICT, quickReleasePrice: 0 } } });
    z.ins.open();
    assert.ok(paneRows(z, 'Prices').every(r => cellOfRow(r, 'Times').textContent === '–'));
});

// UI list item 89: each row's tooltip on its label, and on its value where the value is a word (Scaled, Level, Guessed
// step); "×0.75 – ×1.25" is now "Allowed range"; the stats table's headings each with theirs
test('the Animal pane\'s tooltips on each row\'s label, and on the value where it is a word; the stats headings\' (UI list item 89)', () => {
    const a = data();
    const s = setup([a], { selected: a.context.at(-1), verdicts: { [a.key]: VERDICT } });
    s.ins.open();
    const name = `n:${a.values.name}`;
    const tipOf = (panel, label, cls = 'Label') => paneRows(s, panel).find(x => x.label === label).row.all(`.TradeCenterMaster_info${cls}`)[0].tip;
    assert.equal(tipOf('Price steps', 'Comparables'), `6 Warthog listings were used to price ${name}.`);
    assert.equal(tipOf('Price steps', 'Group'), '6 Silver female adult listings were enough.');
    assert.match(tipOf('Price steps', 'Median'), /^Half of the 6 are listed below [\d,]+ CC\.$/);
    assert.match(tipOf('Price steps', 'Fitted to genes'), /^A Warthog with 53% genetics is listed for about [\d,]+ CC\.$/);
    assert.match(tipOf('Price steps', 'Allowed range'), /^Recommended stays between [\d,]+ CC and [\d,]+ CC: 75% of the cheapest listing and 125% of the dearest\.$/);
    assert.equal(tipOf('Price steps', "Game's limits"), `The game won't let you list ${name} below 100 CC or above 10,000 CC.`);
    assert.equal(tipOf('Prices', 'Recommended'), 'The fitted price, rounded and kept inside the allowed range and the game\'s limits.');
    assert.equal(tipOf('Prices', 'Suggested'), '2% under the cheapest listing, kept within 15% of Recommended.');
    assert.equal(tipOf('Prices', 'Cheapest ±0%'), 'The same as the cheapest listing.');
    assert.equal(tipOf('Prices', 'Place in line 25%'), 'About 25% of the listings are cheaper.');
    assert.match(tipOf('Prices', 'Quick release ×10'), /^10 times what releasing .+ pays\.$/);
    assert.equal(tipOf('Prices', 'Default (Recommended −3%)'), 'What List on market uses: Recommended −3%, your default in settings.');
    assert.equal(tipOf('Prices', 'Recommended', 'Value'), undefined, 'a price\'s value has none: its place and multiple have theirs');
    assert.equal(tipOf('Quick actions', 'Quick trade pays'), `The game buys ${name} for this at once.`);
    assert.equal(tipOf('Quick actions', 'Quick release pays'), `The game gives you this in CC at once for releasing ${name}.`);
    assert.equal(tipOf('Confidence', 'Level'), `6 or more listings close to ${name}: a good price.`);
    assert.equal(tipOf('Confidence', 'Level', 'Value'), tipOf('Confidence', 'Level'), 'on the value too');
    assert.equal(tipOf('Confidence', 'Scaled', 'Value'), `${name}'s own medal and colour morph had enough listings.`);
    assert.equal(tipOf('Confidence', 'Guessed step', 'Value'), 'Nothing was guessed.');
    flip(s, 'Prices by group');
    const head = s.q('.TradeCenterMaster_gtHead')[0];
    assert.deepEqual(head.children.filter(c => c.tip).map(c => [c.textContent || 'Genetics icon', c.tip]), [
        ['Count', 'Listings'], ['Min', 'Cheapest'], ['P25', 'A quarter are cheaper'], ['Median', 'Half are cheaper'], ['Average', 'Average price'],
        ['P75', 'Three quarters are cheaper'], ['Max', 'Dearest'], ['Genetics icon', 'Average genetics'],
    ]);
});

// UI list item 90: the chart's groups as the game's toggle chips under its heading, filtering the dots, the typical price
// and the stats table together; the Animal pane's animal's own price line
const relist = (e, over) => {
    const x = { ...e, ...over };
    return { ...x, key: listingKey({ ...x, isCC: true }) };
};
test('the chart\'s groups: All, Female adult, Male adult, Elderly under the heading; one filters the dots, the typical price and the stats table together (UI list item 90)', () => {
    const males = [0, 1, 2, 3].map(i => relist(entry('silver', 1200 + 50 * i, 60 + i), { sex: Sex.male }));
    const old = [0, 1].map(i => relist(entry('silver', 800 + 50 * i, 61 + i), { maturity: Maturity.elderly }));
    const s = setup([data()], { book: [...BOOK, ...males, ...old] });
    s.ins.open();
    const chips = () => s.q('.TradeCenterMaster_chartGroups')[0].all('.TradeCenterMaster_pick');
    flip(s, 'Prices by group');
    const allCount = () => groupRows(s)[0].cells[0];
    const ribbonTips = () => s.q('.TradeCenterMaster_ribbon').map(r => r.tip);
    assert.deepEqual(chips().map(c => c.textContent), ['All', 'Female adult', 'Male adult', 'Elderly']);
    assert.deepEqual(chips().map(c => c.classList.contains('BEAST_on')), [true, false, false, false], 'All at first');
    assert.equal(s.ins.state().group, 'all');
    assert.equal(s.q('.TradeCenterMaster_point').length, 12);
    assert.equal(allCount(), '12');
    chips()[2].fire('click');
    assert.equal(s.ins.state().group, 'maleAdult');
    assert.deepEqual(chips().map(c => c.classList.contains('BEAST_on')), [false, false, true, false]);
    assert.equal(s.q('.TradeCenterMaster_point').length, 4, 'the dots: the male adults');
    assert.equal(allCount(), '4', 'Prices by group too, still open');
    assert.ok(ribbonTips().length > 0 && ribbonTips().every(t => / · 4 listings$/.test(t)), 'the typical price too');
    chips()[3].fire('click');
    assert.equal(s.q('.TradeCenterMaster_point').length, 2, 'the elderly');
    assert.deepEqual(ribbonTips(), [], 'two listings: no ribbon');
    assert.deepEqual(s.q('.TradeCenterMaster_s_faint').map(x => x.tip), ['Typical 825 CC · Average genetics 61–62 · 2 listings'], 'a faint mark');
    chips()[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_point').length, 12, 'All again');
});

test('the Animal pane\'s animal\'s own price line, in pink, from Recommended\'s comparables, its tooltip; none without a fit (UI list item 90)', () => {
    const a = data();
    const s = setup([a], { selected: a.context.at(-1) });
    s.ins.open();
    const own = () => s.q('.TradeCenterMaster_s_own');
    assert.equal(own().length, 1);
    assert.equal(own()[0].tip, `n:${a.values.name}'s price line from its 6 comparables: +100 CC per point`);
    assert.ok(own()[0].children[0].classList.contains('TradeCenterMaster_l_own'));
    // on Vitality: the comparables' Vitality
    s.q('.TradeCenterMaster_chartHead')[0].children[1].children[1].fire('click');
    assert.equal(s.ins.state().axis, 'size');
    assert.equal(own().length, 1);
    // a market listing picked: its own line too
    s.ins.pick({ kind: 'market', listing: BOOK[2] });
    assert.equal(s.q('.TradeCenterMaster_ring').length, 1);
    // three listings: no fit, no line; the ring stays
    const b = data();
    const t = setup([b], { selected: b.context.at(-1), book: BOOK.slice(0, 3) });
    t.ins.open();
    assert.equal(t.q('.TradeCenterMaster_s_own').length, 0);
    assert.equal(t.q('.TradeCenterMaster_point').length, 3);
});

test('a market listing: the Listing panel with the good readings in the positive colour, then Buy as the game\'s Adopt, its live price at the right (UI list item 78)', async () => {
    let update;
    let finish;
    const s = setup([data()], { book: T12_BOOK, buy: (l, onUpdate) => { update = onUpdate; return new Promise(r => { finish = r; }); } });
    s.ins.open();
    s.ins.pick({ kind: 'market', listing: CHEAP });
    assert.deepEqual(panelTitles(s), ['Listing'], 'no price panels for a listing');
    const rows = paneRows(s, 'Listing');
    assert.deepEqual(rows.map(r => r.label), ['Asking', 'vs curve', 'Recommended', 'Default (Recommended −3%)', 'Margin', 'Bargain']);
    assert.deepEqual(rows.map(r => r.cc), [true, false, true, true, true, false]);
    const good = r => r.row.all('.TradeCenterMaster_infoText')[0].classList.contains('BEAST_good');
    assert.deepEqual(rows.map(good), [false, true, false, false, true, true], 'under the curve, a gain, a bargain: the positive colour');
    const button = () => s.q('.TradeCenterMaster_buy')[0];
    assert.equal(content(s).children.at(-1), button(), 'Buy last, under the Listing panel');
    assert.ok(button().classList.contains('TradeCenterMaster_adopt'), 'the game\'s Adopt');
    assert.equal(iconOf(button().children[0]), 'url(/img/icons/IconTrade.svg)');
    assert.equal(button().all('.TradeCenterMaster_buyValue').length, 0, 'no price before the game tells it: never the book\'s');
    button().fire('click');
    update({ phase: 'running', results: [{ status: 'working', price: 1000 }] });
    const value = button().all('.TradeCenterMaster_buyValue')[0];
    assert.equal(iconOf(value.children[0]), 'url(/img/icons/Icon_ConservationCutout.svg)');
    assert.equal(value.all('.TradeCenterMaster_valueText')[0].textContent, '1,000', 'the live price at the right');
    finish({ status: 'bought', price: 1000 });
    await new Promise(r => setImmediate(r));
    assert.equal(buyText(button()), 'Bought 1,000');
    const dear = setup([data()], { book: T12_BOOK });
    dear.ins.open();
    dear.ins.pick({ kind: 'market', listing: BOOK[5] });
    assert.deepEqual(paneRows(dear, 'Listing').map(good), [false, false, false, false, false, false], 'over the curve, a loss, no bargain: plain');
});

// UI list item 99: every species the game lists, as the Zoopedia lists them, the ones in storage first; Species Search
// redraws only the list, so the box keeps its caret; a species never refreshed asks for its name in the game's list
test('the species list: every species, the ones in storage first; Species Search filters it, the box kept; one never refreshed refreshes by its game name (UI list item 99)', async () => {
    const names = { '[Animal_Aardvark]': 'Aardvark', '[Animal_Cheetah]': 'Cheetah', '[Animal_Okapi]': 'Okapi' };
    const s = setup([data({ species: '[Animal_Cheetah]' })], {
        allSpecies: [{ id: 'Okapi', raw: '[Animal_Okapi]' }, { id: 'Aardvark', raw: '[Animal_Aardvark]' }, { id: 'Cheetah', raw: '[Animal_Cheetah]' }],
        speciesName: raw => names[raw] || (String(raw).includes('Warthog') ? 'Warthog' : '?'),
        iconOf: () => 'thumbnail_Cheetah_m_normal',
    });
    s.ins.open();
    assert.deepEqual(s.texts('.TradeCenterMaster_spHead'), ['In storage', 'All species']);
    assert.deepEqual(s.texts('.TradeCenterMaster_spName'), ['Cheetah', 'Aardvark', 'Okapi', 'Warthog'], 'storage\'s, then every other species A to Z');
    assert.deepEqual(s.texts('.TradeCenterMaster_spSub'), ['1 in storage'], 'how many in storage, only where there are some');
    assert.deepEqual(s.texts('.TradeCenterMaster_speciesCount'), ['–', '–', '–', '6'], 'the listings known');
    // the portrait, with no Zoopedia picture filled in: the Zoopedia's by the game's naming, the adult male in the usual
    // coat, never the storage animal's (UI list item 100)
    const arts = s.q('.TradeCenterMaster_spArt').map(a => a.style.backgroundImage);
    assert.equal(arts[0], 'url(/img/AnimalThumbnails/Textures/thumbnail_Cheetah_m_normal.png)');
    assert.equal(arts[1], 'url(/img/AnimalThumbnails/Textures/thumbnail_Aardvark_m_normal.png)');
    assert.equal(s.texts('.TradeCenterMaster_searchPrompt')[0], 'Species Search');
    const box = s.q('.TradeCenterMaster_search')[0];
    box.value = 'ok';
    box.fire('input');
    assert.deepEqual(s.texts('.TradeCenterMaster_spName'), ['Okapi'], 'any part of the name');
    assert.equal(s.q('.TradeCenterMaster_search')[0], box, 'the box kept, with its caret');
    box.value = 'zz';
    box.fire('input');
    assert.deepEqual(s.texts('.TradeCenterMaster_spNone'), ['No species match']);
    box.value = '';
    box.fire('input');
    s.q('.TradeCenterMaster_spRow').find(r => r.all('.TradeCenterMaster_spName')[0].textContent === 'Aardvark').fire('click');
    assert.equal(s.ins.state().species, 'Aardvark');
    await s.ins.refreshPrices();
    assert.deepEqual(s.refreshed, ['[Animal_Aardvark]'], 'its name in the game\'s species list');
});

// S35b: a name cut to its width in the game's bold font beside a three-figure count, the whole name in its tooltip; a
// name that fits stays whole and has none
test('the species list cuts a name to its width, the whole name in its tooltip (S35b)', () => {
    const names = { '[Animal_Hippo]': 'Common Hippopotamus', '[Animal_Thomsons]': 'Thomson\'s Gazelle' };
    const s = setup([data({ species: '[Animal_Cheetah]' })], {
        allSpecies: [{ id: 'Hippo', raw: '[Animal_Hippo]' }, { id: 'Thomsons', raw: '[Animal_Thomsons]' }],
        speciesName: raw => names[raw] || 'Cheetah',
    });
    s.ins.open();
    const row = n => s.q('.TradeCenterMaster_spName').find(e => e.textContent.startsWith(n));
    assert.equal(row('Common').textContent, 'Common Hippop…', 'cut to its width, not 17 letters ("Common Hippopota…" ran past its room)');
    assert.equal(row('Common').tip, 'Common Hippopotamus');
    assert.equal(row('Thomson').textContent, 'Thomson\'s Gazelle', 'it fits: whole');
    assert.equal(row('Thomson').tip, undefined, 'no tooltip for a whole name');
});

// UI list item 100: the list's pictures as the Zoopedia's, the adult in the usual coat, never the first storage
// animal's (a juvenile, a colour morph): the picture the game filled in, else by the game's naming
test('the species list\'s pictures are the Zoopedia\'s, over a storage animal\'s (UI list item 100)', () => {
    const names = { '[Animal_Cheetah]': 'Cheetah', '[Animal_Okapi]': 'Okapi' };
    const s = setup([data({ species: '[Animal_Cheetah]' })], {
        allSpecies: [{ id: 'Okapi', raw: '[Animal_Okapi]' }, { id: 'Cheetah', raw: '[Animal_Cheetah]' }],
        speciesName: raw => names[raw] || 'Cheetah',
        zooIcons: new Map([['cheetah', 'thumbnail_Cheetah_f_normal']]),
    });
    s.ins.open();
    const art = n => s.q('.TradeCenterMaster_spRow').find(r => r.all('.TradeCenterMaster_spName')[0].textContent === n)
        .all('.TradeCenterMaster_spArt')[0].style.backgroundImage;
    assert.equal(art('Cheetah'), 'url(/img/AnimalThumbnails/Textures/thumbnail_Cheetah_f_normal.png)', 'the picture the game filled in');
    assert.equal(art('Okapi'), 'url(/img/AnimalThumbnails/Textures/thumbnail_Okapi_m_normal.png)', 'none filled in: by the game\'s naming');
});
