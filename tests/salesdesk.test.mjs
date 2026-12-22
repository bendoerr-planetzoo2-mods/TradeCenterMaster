// The Sales Desk page (salesdesk.js; spec 3.1-3.7, 2.1; release 1 plan T8) on a small fake DOM: the species column,
// the filters, the table and its ticks, More filters, Check storage's verdicts and Read storage again, the toolbar
// button. Run from the repo root:  node --test "tests/**/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkItems, COLUMNS, createSalesDesk, printOfRow, typingIn, REDRAW_MS, SEARCH_MS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/salesdesk.js';
import { NO_ENGINE } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js';
import { genesOf } from './rows.mjs';
import { node } from './dom.mjs';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { createPriceBook, listingKey } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';

let k = 0;
function data(over = {}) {
    k += 1;
    return {
        key: `r${k}`, context: ['hubAnimalsData', 'animalStorageData', 'list', `animal_${k}`],
        values: {
            name: `A${k}`, species: '[Animal_Cheetah]', gender: Sex.female, maturity: Maturity.adult, ratings: 'Silver',
            colormorphLabel: '', isShoal: false, isExhibit: false, isPregnant: false, age: 5, isMoving: false, storageTag: 0,
            auctionTimerSeconds: -1, ...genesOf(0.6, 0.6, 0.6, 0.6), ...over,
        },
    };
}

let typingNow = false;
const clock = { now: 0 };
let settings = { priceRule: 'recommended', recommendedPct: -3, duration: 'longest', ifRefused: 'leave' };
function setup(list, opts = {}) {
    const body = node();
    const page = { body, shown: true, isShown() { return this.shown; } };
    const runs = [];
    const reports = [];
    const desk = createSalesDesk({
        document: {
            createElement: t => node(t), body: node(),
            addEventListener: (ev, fn) => { if (opts.docListeners) opts.docListeners[ev] = fn; },
            removeEventListener: ev => { if (opts.docListeners) delete opts.docListeners[ev]; },
        },
        page,
        data: () => list,
        priceFor: a => ({ price: a.name === 'A1' ? 1500 : 0, confidence: a.name === 'A1' ? 'high' : 'none', count: a.name === 'A1' ? 8 : 0 }),
        names: { animal: s => `n:${s}`, species: s => (s === '[Animal_Cheetah]' ? 'Cheetah' : 'Warthog'), morph: s => s },
        engine: 'engine' in opts ? opts.engine
            : { run: (mode, items) => { runs.push({ mode, items }); return { req: `R${runs.length}`, items }; }, stop: () => runs.push({ mode: "stop" }) },
        printOf: opts.printOf || (r => `print-${r.values.name}`),
        report: (lvl, t) => reports.push(t),
        addTip: (e, text) => { if (opts.tips) opts.tips.set(e, text); },
        hideTip: opts.hideTip,
        // the species list's layout rechecks (look.js scrollWell) left out: the desk's own timers are what these count
        setTimeout: (fn, ms) => (fn.layoutRecheck ? undefined : (opts.setTimeout || (f => f()))(fn, ms)),
        typing: () => typingNow,
        listPrice: (rule, a, release) => (rule.kind === 'fixed' ? rule.price : rule.kind === 'release' ? (release > 0 ? release * rule.times : 0) : a.name === 'A1' ? 1500 : 0),
        setting: key => settings[key],
        now: () => clock.now,
        market: opts.market,
        book: opts.book,
        checkOnTick: opts.checkOnTick,
    });
    desk.show();
    const q = sel => body.all(sel);
    // the table's rows: the middle's first scrolling box (the species list has its own, on the left)
    const rows = () => q('.TradeCenterMaster_middle')[0].all('.TradeCenterMaster_content')[0].children;
    const chips = label => q('.TradeCenterMaster_pick').filter(c => c.textContent === label);
    return { desk, body, page, runs, reports, q, rows, chips };
}

test('the species column, the table and the shown count', () => {
    const s = setup([data(), data({ species: '[Animal_Warthog]' }), data({ isPregnant: true }), data({ isShoal: true })]);
    const names = s.q('.TradeCenterMaster_spName').map(n => n.textContent);
    assert.deepEqual(names, ['All species', 'Cheetah', 'Warthog']);
    assert.deepEqual(s.q('.TradeCenterMaster_speciesCount').map(n => n.textContent), ['2', '1', '1'], 'sellable counts; the shoal left out');
    assert.equal(s.rows().length, 3);
    assert.equal(s.q('.TradeCenterMaster_shown')[0].textContent, '3 shown');
    const first = s.rows()[0];
    assert.equal(first.all('.TradeCenterMaster_c_animal')[0].textContent, 'n:A1');
    assert.equal(first.all('.TradeCenterMaster_c_price')[0].textContent, '1,500');
    assert.equal(first.all('.TradeCenterMaster_bar').filter(b => b.classList.contains('TradeCenterMaster_on')).length, 3, 'High: three bars');
    assert.equal(s.rows()[2].all('.TradeCenterMaster_c_state')[0].textContent, 'Pregnant');
    s.q('.TradeCenterMaster_spRow')[2].fire('click');
    assert.equal(s.rows().length, 1, 'a species picked');
    assert.equal(s.desk.state().filters.species, '[Animal_Warthog]');
});

test('filters in the pop-up; Tick all shown takes only what can be sold; a row click ticks; Reset keeps the species', () => {
    const s = setup([data({ gender: Sex.male }), data({ gender: Sex.female }), data({ gender: Sex.female, auctionTimerSeconds: 99 })]);
    assert.equal(s.chips('Female').length, 0, 'the filters wait in the pop-up');
    assert.ok(s.q('.TradeCenterMaster_reset')[0].classList.contains('TradeCenterMaster_disabled'), 'Reset faded: nothing set');
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    s.chips('Female')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_filterPopup').length, 1, 'the pop-up stays open: a pick changes the table at once');
    assert.ok(s.q('.TradeCenterMaster_filterButton')[0].classList.contains('BEAST_on'), 'Filters pink while one is set');
    assert.ok(s.q('.TradeCenterMaster_reset')[0].classList.contains('BEAST_on'), 'Reset pink while one is set');
    assert.equal(s.rows().length, 2);
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, ['r6'], 'the listed one is not ticked');
    assert.equal(s.q('.TradeCenterMaster_selectedCount')[0].textContent, '1 selected');
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, []);
    s.rows()[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, ['r6']);
    s.rows()[1].fire('click');
    assert.deepEqual(s.desk.state().ticked, ['r6'], 'a blocked row can\'t be ticked');
    s.desk.setFilters({ species: '[Animal_Cheetah]' });
    s.q('.TradeCenterMaster_reset')[0].fire('click');
    assert.equal(s.desk.state().filters.sex, 'any');
    assert.equal(s.desk.state().filters.species, '[Animal_Cheetah]');
});

test('the species list: under each name its market\'s size, the listings its last refresh read, as Market Insights counts them', () => {
    const tips = new Map();
    const book = createPriceBook({ now: () => 3600000 });     // read an hour in, looked at three hours in
    const listing = (price, i) => {
        const e = { species: '[Animal_Cheetah]', name: `C${i}`, sex: Sex.female, maturity: Maturity.adult, isShoal: false, isExhibit: false, medal: 'silver',
            colourMorph: undefined, genes: { size: 0.6, longevity: 0.6, fertility: 0.6, immunity: 0.6 }, score: 60, price };
        return { key: listingKey({ ...e, isCC: true }), ...e };
    };
    book.replace('[Animal_Cheetah]', [1000, 1200, 1400].map(listing));
    const zebra = { ...listing(900, 9), species: '[Animal_Zebra]' };
    book.replace('[Animal_Zebra]', [{ ...zebra, key: listingKey({ ...zebra, isCC: true }) }]);
    clock.now = 3 * 3600000;
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi', species: '[Animal_Warthog]' }), data({ name: 'Cora', species: '[Animal_Zebra]' })], { tips, book: () => book });
    const subs = s.q('.TradeCenterMaster_spSub');
    assert.deepEqual(subs.map(e => [e.textContent, e.className.includes('TradeCenterMaster_spNever')]), [['3 listings', false], ['Not refreshed', true], ['1 listing', false]]);
    assert.equal(tips.get(subs[0]), '3 listings, median 1,200 CC, 2 h ago');
    assert.equal(tips.get(subs[1]), 'Refresh prices reads its listings');
    assert.equal(tips.get(subs[2]), '1 listing, median 900 CC, 2 h ago');
    clock.now = 0;
});

test('Filters opens the game-style pop-up: its header and X, the well with Genes first, its footer; Apply only closes (UI list items 27, 28)', () => {
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi' })]);
    assert.equal(s.q('.TradeCenterMaster_range').length, 0, 'no range on the band now: Genes is in the pop-up');
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    const pop = s.q('.TradeCenterMaster_filterPopup')[0];
    assert.equal(pop.all('.TradeCenterMaster_popupTitle')[0].textContent, 'Filters');
    assert.equal(pop.all('.TradeCenterMaster_popupWell').length, 1, 'the filters in a well');
    assert.deepEqual(s.q('.TradeCenterMaster_rangeLabel').map(l => l.textContent), ['Genes', 'Vitality', 'Longevity', 'Fertility', 'Immunity']);
    assert.deepEqual(pop.all('.TradeCenterMaster_popupGroups')[0].all('.TradeCenterMaster_groupLabel').map(l => l.textContent).slice(-4), ['Pregnant', 'Colormorph', 'Storage tag', 'Exclude storage tag']);
    assert.deepEqual(pop.all('.TradeCenterMaster_groupPair')[0].all('.TradeCenterMaster_groupLabel').map(l => l.textContent), ['Pregnant', 'Colormorph'], 'on one row');
    s.chips('Male')[0].fire('click');
    assert.equal(s.desk.state().filters.sex, 'male', 'a pick takes at once');
    s.q('.TradeCenterMaster_popupApply')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_filterPopup').length, 0, 'Apply closes');
    assert.equal(s.desk.state().filters.sex, 'male', 'and changes nothing: the pick was already taken');
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    s.q('.TradeCenterMaster_popupClose')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_filterPopup').length, 0, 'the X closes');
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_filterPopup').length, 0, 'a second press of Filters closes it');
});

test('the pop-up\'s Show has Rehome, and Blocked says what it holds; Exclude storage tag leaves the picked tags out', () => {
    const tips = new Map();
    const s = setup([data({ name: 'Ayo', storageTag: 1 }), data({ name: 'Bisi', storageTag: 4 }), data({ name: 'Chidi' })], { tips });
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    const group = label => s.q('.TradeCenterMaster_group').find(g => g.all('.TradeCenterMaster_groupLabel')[0].textContent === label);
    assert.deepEqual(group('Show').all('.TradeCenterMaster_pick').map(c => c.textContent), ['All', 'Sellable', 'Quick trade', 'Rehome', 'On the market', 'Blocked']);
    const blocked = s.chips('Blocked')[0];
    assert.equal(tips.get(blocked), 'Being moved, pregnant, juvenile, elderly and infertile, or refused everything by the game');
    s.chips('Rehome')[0].fire('click');
    assert.equal(s.desk.state().filters.show, 'rehome');
    s.chips('All')[0].fire('click');
    const exclude = group('Exclude storage tag');
    assert.deepEqual(exclude.all('.TradeCenterMaster_pick').map(c => c.textContent), ['No tag', 'Sell', 'Release', 'Move', 'Keep']);
    exclude.all('.TradeCenterMaster_pick')[4].fire('click');
    assert.deepEqual(s.desk.state().filters.notTags, [4]);
    assert.deepEqual(s.rows().map(r => r.all('.TradeCenterMaster_c_animal')[0].textContent), ['n:Ayo', 'n:Chidi'], 'Keep left out');
    assert.deepEqual(group('Storage tag').all('.TradeCenterMaster_on').length, 0, 'Storage tag stays as it was');
});

test('the pop-up: the choice picked is the one lit, in Colormorph, And/Or and Exclude storage tag', () => {
    const s = setup([data({ name: 'Ayo', storageTag: 4, colormorphLabel: '[Cheetah_Variation_ColourMorph1]' })]);
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    const lit = g => g.all('.TradeCenterMaster_pick').map(c => c.className.includes('BEAST_on'));
    const pair = () => s.q('.TradeCenterMaster_groupPair')[0].all('.TradeCenterMaster_group');
    pair()[1].all('.TradeCenterMaster_pick')[2].fire('click');
    assert.deepEqual(pair().map(lit), [[true, false, false], [false, false, true]], 'Colormorph Only lit, Pregnant still Any');
    s.chips('Or')[0].fire('click');
    assert.deepEqual(lit(s.q('.TradeCenterMaster_geneJoin')[0]), [false, true], 'Or lit');
    const exclude = () => s.q('.TradeCenterMaster_group').find(g => g.all('.TradeCenterMaster_groupLabel')[0].textContent === 'Exclude storage tag');
    exclude().all('.TradeCenterMaster_pick')[4].fire('click');
    assert.deepEqual(lit(exclude()), [false, false, false, false, true], 'Exclude Keep lit');
});

test('Colormorph: Only shows the colour morphs, Hide the usual coats, a shade of one included', () => {
    const s = setup([data({ name: 'Ayo', colormorphLabel: '[Cheetah_Variation_ColourMorph1]' }), data({ name: 'Bisi', colormorphLabel: '[Cheetah_Variation_Default_Value666]' })]);
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    const morph = s.q('.TradeCenterMaster_groupPair')[0].all('.TradeCenterMaster_group')[1];
    const names = () => s.rows().map(r => r.all('.TradeCenterMaster_c_animal')[0].textContent);
    morph.all('.TradeCenterMaster_pick').find(c => c.textContent === 'Only').fire('click');
    assert.deepEqual([s.desk.state().filters.morph, names()], ['only', ['n:Ayo']]);
    s.q('.TradeCenterMaster_groupPair')[0].all('.TradeCenterMaster_group')[1].all('.TradeCenterMaster_pick').find(c => c.textContent === 'Hide').fire('click');
    assert.deepEqual(names(), ['n:Bisi']);
    assert.equal(s.desk.state().filters.pregnant, 'any', 'Pregnant\'s own chips untouched');
});

test('the gene ranges\' And and Or: beside the sliders, each with its tooltip; Or shows an animal in any range set', () => {
    const tips = new Map();
    const s = setup([data({ name: 'Ayo', ...genesOf(0.9, 0.3, 0.6, 0.6) }), data({ name: 'Bisi', ...genesOf(0.3, 0.9, 0.6, 0.6) }), data({ name: 'Chidi', ...genesOf(0.3, 0.3, 0.6, 0.6) })], { tips });
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    const join = s.q('.TradeCenterMaster_geneJoin')[0];
    assert.equal(join.parentNode, s.q('.TradeCenterMaster_popupRanges')[0].parentNode, 'beside the sliders');
    assert.deepEqual(join.all('.TradeCenterMaster_pick').map(c => [c.textContent, tips.get(c), c.className.includes('BEAST_on')]),
        [['And', 'In all the ranges you set', true], ['Or', 'In any range you set', false]]);
    const names = () => s.rows().map(r => r.all('.TradeCenterMaster_c_animal')[0].textContent);
    s.desk.setFilters({ vMin: 80, lMin: 80 });
    assert.deepEqual(names(), [], 'And: both');
    s.chips('Or')[0].fire('click');
    assert.deepEqual([s.desk.state().filters.geneJoin, names()], ['or', ['n:Ayo', 'n:Bisi']]);
});

test('the pop-up\'s Reset Filters clears its filters and keeps the name; the band\'s Reset clears both; the species stays', () => {
    const s = setup([data({ name: 'Ayo', gender: Sex.male }), data({ name: 'Bisi' })]);
    s.desk.setFilters({ species: '[Animal_Cheetah]', sex: 'male', text: 'ay' });
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    s.q('.TradeCenterMaster_popupReset')[0].fire('click');
    assert.deepEqual([s.desk.state().filters.sex, s.desk.state().filters.text, s.desk.state().filters.species], ['any', 'ay', '[Animal_Cheetah]']);
    s.q('.TradeCenterMaster_reset')[0].fire('click');
    assert.deepEqual([s.desk.state().filters.text, s.desk.state().filters.species], ['', '[Animal_Cheetah]']);
});

test('the search field: the table follows the text SEARCH_MS after the last key; only the table redraws, the box kept; its X clears (UI list items 21, 23)', () => {
    const timers = [];
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi' })], { setTimeout: (fn, ms) => timers.push({ fn, ms }) });
    const field = s.q('.TradeCenterMaster_searchField')[0];
    const name = s.q('.TradeCenterMaster_search')[0];
    const band = s.q('.TradeCenterMaster_filters')[0];
    name.value = 'b';
    name.fire('input');
    name.value = 'bi';
    name.fire('input');
    assert.ok(field.classList.contains('TradeCenterMaster_hasText'), 'pink as soon as it holds text');
    assert.equal(s.rows().length, 2, 'not yet');
    const due = timers.filter(t => t.ms === SEARCH_MS);
    assert.equal(due.length, 2);
    due[0].fn();
    assert.equal(s.rows().length, 2, 'a key came after it: the earlier one does nothing');
    due[1].fn();
    assert.equal(s.rows().length, 1, 'the last key\'s: the table follows');
    assert.equal(s.q('.TradeCenterMaster_shown')[0].textContent, '1 shown');
    assert.equal(s.q('.TradeCenterMaster_filters')[0], band, 'the band kept');
    assert.equal(s.q('.TradeCenterMaster_search')[0], name, 'the box kept, with its caret');
    s.q('.TradeCenterMaster_searchClear')[0].fire('click');
    assert.equal(s.rows().length, 2, 'the X clears at once');
    assert.ok(!field.classList.contains('TradeCenterMaster_hasText'));
    name.value = 'ayo';
    name.fire('keydown', { key: 'Enter' });
    assert.equal(s.rows().length, 1, 'Enter takes it at once');
});

test('Refresh prices refreshes every shown species, one after another (UI list items 20, 26)', async () => {
    const asked = [];
    const s = setup([data(), data({ species: '[Animal_Warthog]' }), data()], {
        market: { refresh: async sp => { asked.push(sp); return { complete: true }; }, busy: () => false },
    });
    const button = s.q('.TradeCenterMaster_refreshPrices')[0];
    assert.ok(!button.classList.contains('TradeCenterMaster_disabled'));
    button.fire('click');
    for (let i = 0; i < 10; i += 1) await new Promise(res => setImmediate(res));
    assert.deepEqual(asked, ['[Animal_Cheetah]', '[Animal_Warthog]'], 'each species shown once, in the table\'s order');
    assert.ok(s.reports.some(t => t.includes('Refresh prices, 2 species')));
    const none = setup([data()]);
    assert.ok(none.q('.TradeCenterMaster_refreshPrices')[0].classList.contains('TradeCenterMaster_disabled'), 'no market: faded');
});

test('Check storage: the shown species\' animals a check can read, by their row key and print; verdicts kept', () => {
    const list = [data(), data({ auctionTimerSeconds: 3600 }), data({ species: '[Animal_Warthog]' })];
    assert.deepEqual(checkItems([], null, () => 'p'), []);
    const s = setup(list);
    s.desk.setFilters({ species: '[Animal_Cheetah]' });
    s.desk.checkStorage();
    assert.equal(s.runs.length, 1);
    assert.equal(s.runs[0].mode, 'check');
    const ctx = list[0].context.at(-1);
    assert.deepEqual(s.runs[0].items, [{ rowKey: list[0].key, key: ctx, print: `print-${list[0].values.name}` }], 'not the listed one, not the other species');
    assert.ok(s.q('.TradeCenterMaster_checkButton')[0].classList.contains('TradeCenterMaster_disabled'), 'no second run while one goes');
    s.desk.checkStorage();
    assert.equal(s.runs.length, 1);
    s.desk.onState({ req: 'R1', phase: 'running', results: [{ key: ctx, status: 'checked', verdict: { trade: false, quickTrade: true } }] });
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, 'Checking 1 of 1');
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: ctx, status: 'checked', verdict: { trade: false, quickTrade: true } }] });
    assert.equal(s.desk.state().run, null);
    assert.equal(s.rows()[0].all('.TradeCenterMaster_c_state')[0].textContent, 'Quick trade only');
    const cheetah = s.q('.TradeCenterMaster_spRow').find(r => r.all('.TradeCenterMaster_spName')[0].textContent === 'Cheetah');
    assert.equal(cheetah.all('.TradeCenterMaster_speciesCount')[0].textContent, '0 · 1', 'the quick-only animal counts as Quick trade, not sellable');
    s.desk.onState({ req: 'R9', phase: 'done', results: [] });
    s.desk.readAgain();
    assert.equal(s.desk.state().verdicts.size, 0, 'Read storage again forgets the verdicts');
    assert.equal(s.rows()[0].all('.TradeCenterMaster_c_state')[0].textContent, '');
});

test("a verdict and a tick stay with the animal when a rebuild hands the game's slots to other animals (Old Man on #24)", () => {
    const a = data({ name: 'Ayo' });
    const b = data({ name: 'Bisi' });
    const list = [a, b];
    const s = setup(list);
    const slotA = a.context.at(-1);
    s.desk.checkStorage();
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: slotA, verdict: { trade: false, quickTrade: true } }] });
    s.rows().find(r => r.all('.TradeCenterMaster_c_animal')[0].textContent === 'n:Bisi').fire('click');
    // the game rebuilds the list: the two animals swap slots; BEAST's keys (from their values) stay theirs
    const ctxA = a.context;
    a.context = b.context;
    b.context = ctxA;
    s.desk.onRows();
    const state = name => s.rows().find(r => r.all('.TradeCenterMaster_c_animal')[0].textContent === name).all('.TradeCenterMaster_c_state')[0].textContent;
    assert.equal(state('n:Ayo'), 'Quick trade only', "the verdict is still Ayo's");
    assert.equal(state('n:Bisi'), '', "not handed to the animal now in Ayo's old slot");
    assert.deepEqual(s.desk.state().ticked, [b.key], "the tick is still Bisi's");
    s.desk.checkStorage();
    assert.deepEqual(s.runs.at(-1).items.map(it => it.key).sort(), [a.context.at(-1), b.context.at(-1)].sort(), "a new check takes each animal's slot as it is now");
});

test('nothing is drawn while the page is closed; rows that left drop their ticks', () => {
    const list = [data(), data()];
    const s = setup(list);
    s.rows()[0].fire('click');
    s.page.shown = false;
    list.shift();
    s.desk.onRows();
    assert.equal(s.rows().length, 2, 'closed: not redrawn');
    s.page.shown = true;
    s.desk.onRows();
    assert.equal(s.rows().length, 1);
    assert.deepEqual(s.desk.state().ticked, []);
});

test('rows that change while a box is typed in wait for the box to be left (Kitten on #24)', () => {
    const list = [data({ name: 'Ayo' }), data({ name: 'Bisi' })];
    const s = setup(list);
    const name = s.q('.TradeCenterMaster_search')[0];
    typingNow = true;
    name.value = 'Ay';
    list.push(data({ name: 'Chidi' }));
    s.desk.onRows();
    assert.equal(s.rows().length, 2, 'not redrawn while typing');
    assert.equal(name.value, 'Ay');
    typingNow = false;
    name.fire('blur');
    assert.equal(s.rows().length, 1, 'left: the filter taken and the new rows read');
    assert.equal(s.desk.state().rows.length, 3);
});

test('a data read while the Genes range is dragged waits for the release; the dragged range is what commits (Kitten on #33)', () => {
    const list = [data({ name: 'Ayo', ...genesOf(0.9, 0.9, 0.9, 0.9) }), data({ name: 'Bisi', ...genesOf(0.3, 0.3, 0.3, 0.3) })];
    const listeners = {};
    const s = setup(list, { docListeners: listeners });
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    const range = s.q('.TradeCenterMaster_range')[0];
    const track = range.all('.TradeCenterMaster_rangeTrack')[0];
    track.getBoundingClientRect = () => ({ left: 0, width: 100 });
    track.fire('mousedown', { clientX: 1 });
    list.push(data({ name: 'Chidi', ...genesOf(0.9, 0.9, 0.9, 0.9) }));
    s.desk.onRows();
    assert.equal(s.q('.TradeCenterMaster_range')[0], range, 'no redraw mid-drag: the range stays on the page');
    listeners.mousemove({ clientX: 60 });
    listeners.mouseup();
    assert.deepEqual([s.desk.state().filters.geneMin, s.desk.state().filters.geneMax], [60, 100], 'the dragged range');
    assert.deepEqual(s.rows().map(r => r.all('.TradeCenterMaster_c_animal')[0].textContent).sort(), ['n:Ayo', 'n:Chidi'],
        'and the rows that came meanwhile, read at the release');
});

test('leaving the name box unchanged redraws nothing, so a press that took its focus keeps its button (the Old Man on #33)', () => {
    const s = setup([data({ name: 'Ayo' })]);
    const reset = s.q('.TradeCenterMaster_reset')[0];
    s.q('.TradeCenterMaster_search')[0].fire('blur');
    assert.equal(s.q('.TradeCenterMaster_reset')[0], reset, 'the same button: its click still lands');
});

test("a run's burst of states redraws once in REDRAW_MS, and not while a box is typed in (Lilith on #24)", () => {
    const list = [data({ name: 'Ayo' }), data({ name: 'Bisi' }), data({ name: 'Chidi' })];
    const timers = [];
    const s = setup(list, { setTimeout: (fn, ms) => { timers.push({ fn, ms }); } });
    const redraws = () => timers.filter(t => t.ms === REDRAW_MS);
    const progress = () => s.q('.TradeCenterMaster_progress')[0].textContent;
    s.desk.checkStorage();
    const slots = list.map(d => d.context.at(-1));
    const results = n => slots.slice(0, n).map(key => ({ key, verdict: { trade: true } }));
    for (let n = 1; n <= 3; n += 1) s.desk.onState({ req: 'R1', phase: 'running', results: results(n) });
    assert.equal(redraws().length, 1, 'three states, one redraw queued');
    assert.equal(progress(), 'Checking 0 of 3', 'not drawn before it falls due');
    const name = s.q('.TradeCenterMaster_search')[0];
    typingNow = true;
    name.value = 'Ch';
    redraws()[0].fn();
    assert.equal(progress(), 'Checking 0 of 3', 'not redrawn while a box is typed in');
    assert.equal(s.q('.TradeCenterMaster_search')[0], name, 'the box kept');
    s.desk.onState({ req: 'R1', phase: 'running', results: results(3) });
    assert.equal(redraws().length, 2, 'fired: the next state queues another');
    typingNow = false;
    name.fire('blur');
    // the blur's step runs after the click that took the focus (Kitten on #39)
    for (const t of timers.filter(x => x.ms === 0).splice(0)) t.fn();
    assert.equal(progress(), 'Checking 3 of 3', 'left: redrawn');
    assert.equal(s.rows().length, 1, 'the filter taken');
});

test("typing: an input inside the desk has the keyboard, whatever the tag name's case (Lilith on #24)", () => {
    const body = node();
    const input = body.appendChild(node('input'));
    for (const tagName of ['input', 'INPUT']) {
        input.tagName = tagName;
        assert.equal(typingIn({ activeElement: input }, body), true, tagName);
    }
    const chip = body.appendChild(node());
    chip.tagName = 'DIV';
    assert.equal(typingIn({ activeElement: chip }, body), false, 'not a box');
    const outside = node('input');
    outside.tagName = 'input';
    assert.equal(typingIn({ activeElement: outside }, body), false, 'not on the desk');
    assert.equal(typingIn({ activeElement: null }, body), false);
});

// ----- T9: the actions -----

// the pane's parts (UI list item 30)
const label = b => b.all('.TradeCenterMaster_buttonLabel')[0].textContent;
const valueOf = b => (b.all('.TradeCenterMaster_valueText')[0] || { textContent: '' }).textContent;
const off = b => b.classList.contains('TradeCenterMaster_disabled');
// Check storage's verdicts for the rows, as the engine's results give them
function checked(s, verdict) {
    s.desk.checkStorage();
    const run = s.runs.at(-1);
    s.desk.onState({ req: `R${s.runs.length}`, phase: 'done', results: run.items.map((it, i) => ({ key: it.key, verdict: typeof verdict === 'function' ? verdict(i) : verdict })) });
}
const ALL = { trade: true, quickTrade: true, quickRelease: true, rehome: true, quickTradePrice: 100000, quickReleasePrice: 50 };

const cards = s => s.q('.TradeCenterMaster_card').map(c => c.all('.TradeCenterMaster_cardText').map(t => t.textContent));
const quickTexts = s => cards(s).map(c => c.slice(1));
const WORDS = { list: 'List on market', quicktrade: 'Quick trade', release: 'Quick release', rehome: 'Rehome' };

test('List on market lists at once at the panel\'s price, with the settings\' Duration and If refused; its chip is the total (UI list items 39, 40, 46)', () => {
    settings = { priceRule: 'fixed', fixedPrice: 1000000, duration: 'default', ifRefused: 'release' };
    const list = [data(), data(), data({ isPregnant: true })];
    const s = setup(list);
    assert.deepEqual(s.desk.state().opts, { rule: { kind: 'fixed', price: 1000000 }, hours: 'default', onRefused: 'release' });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_selectedCount')[0].textContent, '3 selected', 'every selected animal, under the shown count (UI list item 43)');
    assert.equal(s.q('.TradeCenterMaster_paneHeading')[0].textContent, 'Bulk Actions', 'the panel\'s title (UI list item 44)');
    const go = s.q('.TradeCenterMaster_go_list')[0];
    assert.equal(label(go), 'List on market', 'no count');
    assert.equal(valueOf(go), '2,000,000 CC', 'the two the market takes, at the fixed price');
    go.fire('click');
    const runs = s.runs;
    assert.equal(runs.length, 1, 'one click lists: no second view');
    assert.equal(runs[0].mode, 'list');
    assert.deepEqual(runs[0].items.map(i => i.price), [1000000, 1000000]);
    assert.equal(runs[0].items[0].hours, 'default');
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: runs[0].items[0].key, status: 'listed' }, { key: runs[0].items[1].key, status: 'refused' }] });
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, '1 listed, 1 refused');
    assert.deepEqual(s.desk.state().ticked, [list[2].key], 'the run\'s selections go; the pregnant one stays selected');
    settings = { priceRule: 'recommended', recommendedPct: -3, duration: 'longest', ifRefused: 'leave' };
});
// Kitten on #51: with no engine the desks' buttons looked live and a press did nothing, without a word
test('no engine yet: List on market and the quick actions greyed, saying why; a press does nothing', () => {
    const tips = new Map();
    const s = setup([data({ name: 'A1' })], { tips, engine: null });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    for (const mode of ['list', 'quicktrade', 'release', 'rehome']) {
        const b = s.q(`.TradeCenterMaster_go_${mode}`)[0];
        assert.ok(off(b), `${mode} greyed`);
        assert.equal(tips.get(b), NO_ENGINE, `${mode} says why`);
        b.fire('click');
    }
    assert.deepEqual(s.runs, []);
});
test('Market Pricing: its menu has the five rules; the pill under it follows the rule; the cards and List on market follow both (UI list item 46)', () => {
    const tips = new Map();
    const list = [data({ name: 'A1' }), data()];
    const s = setup(list, { tips });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const listed = () => cards(s).map(c => c[0]);
    assert.deepEqual(listed(), ['1,500 CC', '–'], 'each card lists at its price; one with no price shows none');
    const go = () => s.q('.TradeCenterMaster_go_list')[0];
    assert.equal(valueOf(go()), '1,500 CC');
    assert.equal(tips.get(go()), '1 with no price left out');
    assert.equal(s.q('.TradeCenterMaster_dropdown')[0].all('.TradeCenterMaster_controlValue')[0].textContent, 'Recommended', 'the settings\' default');
    assert.equal(s.q('.TradeCenterMaster_stepValue')[0].value, '-3%');
    s.q('.TradeCenterMaster_stepUp')[0].fire('click');
    assert.equal(s.desk.state().opts.rule.pct, -2, '+ adds a point');
    s.q('.TradeCenterMaster_stepDown')[0].fire('click');
    s.q('.TradeCenterMaster_stepDown')[0].fire('click');
    assert.equal(s.desk.state().opts.rule.pct, -4, '− takes one');
    const typed = s.q('.TradeCenterMaster_stepValue')[0];
    typed.value = '-80';
    typed.fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, -75, 'typed, and held to the setting\'s range');
    const top = s.q('.TradeCenterMaster_stepValue')[0];
    top.value = '90';
    top.fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, 75, 'and at the top');
    const pasted = s.q('.TradeCenterMaster_stepValue')[0];
    pasted.value = '−20';
    pasted.fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, -20, 'the minus Market Insights writes is a minus');
    s.q('.TradeCenterMaster_dropdown')[0].fire('click');
    assert.deepEqual(s.q('.TradeCenterMaster_menuItem').map(i => i.textContent), ['Recommended', 'Suggested', 'Cheapest', 'Fixed', 'Place in line', 'Quick release ×']);
    s.q('.TradeCenterMaster_menuItem')[1].fire('click');
    assert.equal(s.desk.state().opts.rule.kind, 'suggested');
    assert.equal(s.q('.TradeCenterMaster_menuItem').length, 0, 'the menu closes');
    assert.equal(s.q('.TradeCenterMaster_adjust')[0].all('.TradeCenterMaster_controlValue')[0].textContent, 'N/A');
    s.q('.TradeCenterMaster_dropdown')[0].fire('click');
    s.q('.TradeCenterMaster_menuItem')[2].fire('click');
    assert.deepEqual(s.desk.state().opts.rule, { kind: 'cheapest', pct: 0, price: undefined }, 'Cheapest from its setting: unset, it matches the cheapest');
    assert.equal(s.q('.TradeCenterMaster_stepValue')[0].value, '0%');
    s.q('.TradeCenterMaster_stepDown')[0].fire('click');
    assert.equal(s.desk.state().opts.rule.pct, -1, 'under the cheapest listing');
    const over = s.q('.TradeCenterMaster_stepValue')[0];
    over.value = '150';
    over.fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.pct, 100, 'at most twice the cheapest');
    s.q('.TradeCenterMaster_dropdown')[0].fire('click');
    s.q('.TradeCenterMaster_menuItem')[3].fire('click');
    const price = s.q('.TradeCenterMaster_priceBox')[0];
    price.value = '2000';
    price.fire('keydown', { key: 'Enter' });
    assert.deepEqual(listed(), ['2,000 CC', '2,000 CC'], 'the cards follow the price');
    // Esc while typing: the number typed is dropped, and the caret leaving commits nothing
    const again = s.q('.TradeCenterMaster_priceBox')[0];
    again.value = '20';
    again.fire('keydown', { key: 'Escape' });
    again.fire('blur');
    assert.deepEqual([s.q('.TradeCenterMaster_priceBox')[0].value, listed()], ['2000', ['2,000 CC', '2,000 CC']]);
    assert.equal(valueOf(go()), '4,000 CC', 'and List on market\'s total');
    go().fire('click');
    assert.deepEqual(s.runs.at(-1).items.map(i => i.price), [2000, 2000]);
});
test('a card deselects its animal; Check storage and Read storage again sit under Rehome (UI list items 41, 45)', () => {
    const tips = new Map();
    const list = [data(), data()];
    const s = setup(list, { tips });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const first = s.q('.TradeCenterMaster_card')[0];
    assert.equal(tips.get(first), 'Click to deselect');
    assert.equal(first.all('.TradeCenterMaster_cardSpecies')[0].textContent, 'Cheetah', 'the species at the right');
    first.fire('click');
    assert.equal(s.desk.state().ticked.length, 1);
    assert.equal(s.q('.TradeCenterMaster_card').length, 1);
    const strip = s.q('.TradeCenterMaster_paneStrip')[0];
    const order = strip.children.map(c => c.className);
    assert.ok(order.findIndex(c => c.includes('TradeCenterMaster_go_rehome')) < order.findIndex(c => c.includes('TradeCenterMaster_paneTools')), 'the tools under Rehome');
});
test('the actions: each ticked animal with what the quick actions pay; each button with its total; one click runs it', () => {
    const list = [data(), data(), data({ auctionTimerSeconds: 50 })];
    const s = setup(list);
    checked(s, i => [{ trade: true, quickTrade: true, quickRelease: true, quickTradePrice: 356305, quickReleasePrice: 185 },
        { trade: true, quickTrade: true, quickRelease: true, quickTradePrice: 100000, quickReleasePrice: 90 }][i]);
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.equal(s.desk.state().ticked.length, 2, 'not the one on the market');
    assert.deepEqual(quickTexts(s), [['$3,563.05', '185 CC'], ['$1,000.00', '90 CC']], 'each card with what the quick actions pay');
    const trade = () => s.q('.TradeCenterMaster_go_quicktrade')[0];
    assert.equal(label(trade()), 'Quick trade', 'no count (UI list item 40)');
    assert.equal(valueOf(trade()), '$4,563.05');
    assert.equal(valueOf(s.q('.TradeCenterMaster_go_release')[0]), '275 CC');
    trade().fire('click');
    assert.equal(s.runs.length, 2, 'one click runs it: no second-click confirm (agent notes 2.8)');
    assert.equal(s.runs[1].mode, 'quicktrade');
    assert.equal(s.runs[1].items.length, 2);
});
test('Quick release ×: each checked animal at so many times what releasing it pays; one not checked has no price', () => {
    settings = { priceRule: 'releaseTimes', releaseTimes: 10, duration: 'longest', ifRefused: 'leave' };
    const s = setup([data(), data(), data()]);
    checked(s, i => [{ trade: true, quickRelease: true, quickReleasePrice: 185 }, { trade: true, quickRelease: true, quickReleasePrice: 90 }, null][i]);
    const price = i => s.rows()[i].all('.TradeCenterMaster_c_price')[0].textContent;
    assert.deepEqual([0, 1, 2].map(price), ['1,850', '900', '–']);
    const pill = s.q('.TradeCenterMaster_adjust')[0];
    assert.deepEqual([pill.all('.TradeCenterMaster_controlLabel')[0].textContent, s.q('.TradeCenterMaster_stepValue')[0].value], ['Times', '10×']);
    s.q('.TradeCenterMaster_stepUp')[0].fire('click');
    assert.deepEqual([s.desk.state().opts.rule, price(0)], [{ kind: 'release', times: 11 }, '2,035']);
    const typed = s.q('.TradeCenterMaster_stepValue')[0];
    typed.value = '500';
    typed.fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.times, 100, 'held to its setting\'s range');
    s.q('.TradeCenterMaster_stepDown')[0].fire('click');
    const again = s.q('.TradeCenterMaster_stepValue')[0];
    again.value = '0';
    again.fire('keydown', { key: 'Enter' });
    assert.equal(s.desk.state().opts.rule.times, 99, 'nothing typed that is no multiple');
    settings = { priceRule: 'recommended', recommendedPct: -3, duration: 'longest', ifRefused: 'leave' };
});

test('every quick action runs on one click, for the rows ticked at the click (agent notes 2.8)', () => {
    for (const mode of ['quicktrade', 'release', 'rehome']) {
        const s = setup([data(), data(), data(), data()]);
        checked(s, ALL);
        const go = () => s.q(`.TradeCenterMaster_go_${mode}`)[0];
        s.q('.TradeCenterMaster_headTick')[0].fire('click');
        s.rows()[3].fire('click');
        assert.equal(label(go()), WORDS[mode]);
        go().fire('click');
        assert.equal(s.runs.length, 2, mode);
        assert.equal(s.runs[1].mode, mode);
        assert.equal(s.runs[1].items.length, 3, 'the three ticked');
    }
});

test('a quick action waits, greyed with its reason, until its animals are checked; Rehome shows no value', () => {
    const tips = new Map();
    const s = setup([data(), data()], { tips });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const release = () => s.q('.TradeCenterMaster_go_release')[0];
    assert.ok(off(release()));
    assert.equal(tips.get(release()), '2 animals not checked: Check storage, or deselect and select again', 'nothing is checking them');
    assert.equal(valueOf(release()), '2 not checked');
    release().fire('click');
    assert.equal(s.runs.length, 0, 'greyed: nothing runs');
    assert.deepEqual(quickTexts(s), [['not checked', 'not checked'], ['not checked', 'not checked']]);
    checked(s, ALL);
    assert.ok(!off(release()));
    assert.equal(valueOf(release()), '100 CC');
    assert.equal(valueOf(s.q('.TradeCenterMaster_go_rehome')[0]), '', 'the game has no value for Rehome');
    assert.equal(s.q('.TradeCenterMaster_rereadButton')[0].all('.BEAST_icon')[0].style.backgroundImage, 'url(/img/icons/Icon_CircleWithArrows.svg)',
        'Read storage again: not Refresh prices\' icon (UI list item 20)');
});

test('a check that ends without a verdict (stopped, refused, not found) stops saying "Waiting": its animal is not checked (Lilith, Kitten on #41)', () => {
    const tips = new Map();
    const list = [data(), data()];
    const s = setup(list, { checkOnTick: true, tips });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const trade = () => s.q('.TradeCenterMaster_go_quicktrade')[0];
    assert.equal(tips.get(trade()), 'Waiting for 2 animals to be checked', 'a check going for them');
    s.desk.onState({ req: 'R1', phase: 'stopped', results: [{ key: s.runs[0].items[0].key, status: 'checked', verdict: ALL }, { key: s.runs[0].items[1].key, status: 'failed' }] });
    assert.ok(off(trade()));
    assert.equal(tips.get(trade()), '1 animal not checked: Check storage, or deselect and select again');
    assert.deepEqual(quickTexts(s), [['$1,000.00', '50 CC'], ['not checked', 'not checked']]);
    s.rows()[1].fire('click');
    s.rows()[1].fire('click');
    assert.equal(s.runs.length, 2, 'untick and tick again checks it');
});

// Kitten on #52: Market Insights checks its animal without a click; a selection's check started meanwhile is refused.
// Its animals wait in the queue, still "checking…", and their check starts when the other run ends
test('a selection\'s check refused while another page\'s run holds the engine waits, then starts when that run ends', () => {
    const list = [data(), data()];
    const s = setup(list, { checkOnTick: true });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.equal(s.runs.length, 1);
    s.desk.onState({ req: 'R1', refused: true, phase: 'idle', results: [] });
    assert.deepEqual(quickTexts(s), [['checking…', 'checking…'], ['checking…', 'checking…']], 'still waiting, not "not checked"');
    s.desk.onState({ req: 'X7', phase: 'running', results: [] });
    assert.equal(s.runs.length, 1, 'not while the other run goes');
    s.desk.onState({ req: 'X7', phase: 'done', results: [] });
    assert.equal(s.runs.length, 2, 'the other run ended: the check starts');
    assert.equal(s.runs[1].mode, 'check');
    assert.deepEqual(s.runs[1].items.map(i => i.rowKey), list.map(a => a.key));
});

test('ticking checks the animal at once; ticks made while a check runs wait for it (owner, UI list item 30)', () => {
    const list = [data(), data(), data()];
    const s = setup(list, { checkOnTick: true });
    s.rows()[0].fire('click');
    assert.equal(s.runs.length, 1);
    assert.equal(s.runs[0].mode, 'check');
    assert.deepEqual(s.runs[0].items.map(i => i.rowKey), [list[0].key]);
    assert.deepEqual(quickTexts(s)[0], ['checking…', 'checking…']);
    s.rows()[1].fire('click');
    s.rows()[2].fire('click');
    assert.equal(s.runs.length, 1, 'queued behind the check going');
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: s.runs[0].items[0].key, verdict: ALL }] });
    assert.equal(s.runs.length, 2, 'the queued ones start when it ends');
    assert.deepEqual(s.runs[1].items.map(i => i.rowKey), [list[1].key, list[2].key]);
    s.rows()[0].fire('click');
    s.rows()[0].fire('click');
    assert.equal(s.runs.length, 2, 'an animal already checked isn\'t checked again');
});

test('Check storage asks about a pregnant animal too, so it no longer stays "not checked" (S32; Kitten, Lilith on #45)', () => {
    const tips = new Map();
    const list = [data(), data({ isPregnant: true }), data({ auctionTimerSeconds: 3600 })];
    const s = setup(list, { tips });
    s.desk.checkStorage();
    const run = s.runs.at(-1);
    assert.deepEqual(run.items.map(it => it.rowKey).sort(), [list[0].key, list[1].key].sort(), 'the pregnant one too; not the listed one');
    const refused = { trade: false, quickTrade: false, quickRelease: false, rehome: false };
    s.desk.onState({ req: `R${s.runs.length}`, phase: 'done',
        results: run.items.map(it => ({ key: it.key, status: 'checked', verdict: it.rowKey === list[1].key ? refused : ALL })) });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_selectedCount')[0].textContent, '2 selected');
    const trade = s.q('.TradeCenterMaster_go_quicktrade')[0];
    assert.ok(!off(trade), 'Quick trade open: the pregnant one is checked, and the game left her out');
    assert.equal(tips.get(trade), undefined);
    assert.equal(valueOf(trade), '$1,000.00', 'the other animal only');
});

test('a tick queued while Check storage runs isn\'t checked again when Check storage has checked it', () => {
    const list = [data(), data()];
    const s = setup(list, { checkOnTick: true });
    s.desk.checkStorage();
    s.rows()[1].fire('click');
    assert.equal(s.runs.length, 1, 'queued behind Check storage');
    s.desk.onState({ req: 'R1', phase: 'done', results: s.runs[0].items.map(it => ({ key: it.key, verdict: ALL })) });
    assert.equal(s.runs.length, 1, 'Check storage gave it its verdict: no second check');
});
test("a job's print is the ticked row's animal, whoever the game has put in its slot since (Kitten on #25)", async () => {
    const { printOfValues } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/engine.js');
    const ayo = data({ name: 'Ayo' });
    const bisi = data({ name: 'Bisi' });
    const s = setup([ayo, bisi], { printOf: r => printOfValues(r.values) });
    checked(s, ALL);
    s.rows().find(r => r.all('.TradeCenterMaster_c_animal')[0].textContent === 'n:Ayo').fire('click');
    const slot = ayo.context.at(-1);
    // the game rebuilds: Bisi now sits in Ayo's slot; the desk hasn't read the list again
    [ayo.context, bisi.context] = [bisi.context, ayo.context];
    const go = () => s.q('.TradeCenterMaster_go_release')[0];
    go().fire('click');
    go().fire('click');
    assert.equal(s.runs.length, 2, 'one run');
    assert.deepEqual(s.runs[1].items, [{ key: slot, print: printOfValues(ayo.values), rowKey: ayo.key }], "Ayo's print: the engine finds Ayo, or stops");
    assert.equal(s.runs[1].items[0].print.split('\x1f')[1], 'Ayo');
});
test('a list read that drops a selected row: the button totals the rows left and runs only them (Kitten on #25)', () => {
    const list = [data(), data()];
    const s = setup(list);
    checked(s, ALL);
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const go = () => s.q('.TradeCenterMaster_go_release')[0];
    assert.equal(valueOf(go()), '100 CC');
    list.pop();
    s.desk.onRows();
    assert.equal(valueOf(go()), '50 CC');
    go().fire('click');
    assert.equal(s.runs.length, 2);
    assert.equal(s.runs[1].items.length, 1, 'the one left');
});
test("the desk's print in the game is the row's values, whatever its slot (Kitten on #25)", async () => {
    const { printOfValues } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/engine.js');
    const ayo = data({ name: 'Ayo' });
    const moved = { ...ayo, context: ['hubAnimalsData', 'animalStorageData', 'list', 'animal_999'] };
    assert.equal(printOfRow(ayo), printOfValues(ayo.values));
    assert.equal(printOfRow(moved), printOfRow(ayo), 'the slot plays no part');
});

test('Stop beside a run\'s progress asks the engine to stop (spec 7.2)', () => {
    const s = setup([data(), data()]);
    s.desk.checkStorage();
    const stop = s.q('.TradeCenterMaster_pick').find(c => c.textContent === 'Stop');
    assert.ok(stop, 'shown while the run goes');
    stop.fire('click');
    assert.equal(s.runs.at(-1).mode, 'stop');
    s.desk.onState({ req: 'R1', phase: 'stopped', results: [] });
    assert.equal(s.q('.TradeCenterMaster_pick').find(c => c.textContent === 'Stop'), undefined, 'gone with the run');
});

test("Check storage: a verdict found at another slot goes to its own row; done counts only what's done (Old Man on #26)", () => {
    const list = [data({ name: 'Ayo' }), data({ name: 'Bisi' })];
    const s = setup(list, { setTimeout: () => {} });
    s.desk.checkStorage();
    const sent = s.runs[0].items.map(i => i.key);
    // the engine found Ayo at a third slot; Bisi not done yet
    s.desk.onState({ req: 'R1', phase: 'running', results: [
        { key: 'animal_999', status: 'checked', verdict: { trade: false, quickTrade: true } },
        { key: sent[1], status: 'pending' },
    ] });
    assert.equal(s.desk.state().run.done, 1);
    assert.deepEqual([...s.desk.state().verdicts.keys()], [list[0].key], "Ayo's verdict, by its place in the job");
});

test('no run starts while Refresh prices pages the Market, this desk\'s or another\'s (Kitten on #39)', async () => {
    let release;
    const s = setup([data({ name: 'A1' }), data()], {
        market: { refresh: () => new Promise(res => { release = res; }), busy: () => false },
    });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    s.q('.TradeCenterMaster_refreshPrices')[0].fire('click');
    await new Promise(res => setImmediate(res));
    s.desk.go('list');
    s.desk.checkStorage();
    assert.equal(s.runs.length, 0, 'nothing runs while the refresh goes');
    release({ complete: true });
    for (let i = 0; i < 5; i += 1) await new Promise(res => setImmediate(res));
    s.desk.checkStorage();
    assert.equal(s.runs.length, 1, 'after it, runs start again');
    const other = setup([data()], { market: { refresh: async () => ({ complete: true }), busy: () => true } });
    other.desk.checkStorage();
    assert.equal(other.runs.length, 0, 'another page\'s refresh going: none either');
});

test('after a search, Refresh prices refreshes only the species shown now (Lilith on #39)', async () => {
    const asked = [];
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi', species: '[Animal_Warthog]' })], {
        market: { refresh: async sp => { asked.push(sp); return { complete: true }; }, busy: () => false },
    });
    const name = s.q('.TradeCenterMaster_search')[0];
    name.value = 'bisi';
    name.fire('keydown', { key: 'Enter' });
    s.q('.TradeCenterMaster_refreshPrices')[0].fire('click');
    for (let i = 0; i < 10; i += 1) await new Promise(res => setImmediate(res));
    assert.deepEqual(asked, ['[Animal_Warthog]']);
});

test('the table: the owner\'s column order, the colour morph as the game\'s icon with its name as a tooltip, faint for the common colouring (UI list item 22)', () => {
    const tips = new Map();
    // named, so the rows' order (sellable, genes, then name) doesn't hang on the generated names' counter
    const s = setup([data({ name: 'Ayo', colormorphLabel: '[Cheetah_colourmorph1]' }), data({ name: 'Bisi', colormorphLabel: '[Cheetah_variation_default]' }), data({ name: 'Chidi' })], { tips });
    assert.deepEqual(COLUMNS, ['species', 'animal', 'sex', 'age', 'rating', 'genes', 'v', 'l', 'f', 'i', 'morph', 'price', 'confidence', 'state']);
    const head = s.q('.TradeCenterMaster_head')[0];
    assert.deepEqual(head.children.map(c => c.className.match(/TradeCenterMaster_c_(\w+)/)[1]), COLUMNS, 'the headings in that order');
    const [variant, common, none] = s.rows().map(r => r.all('.TradeCenterMaster_c_morph')[0]);
    assert.equal(variant.all('.TradeCenterMaster_morphIcon').length, 1, 'a colour morph: the icon');
    assert.equal(tips.get(variant), '[Cheetah_colourmorph1]', 'its name in the tooltip');
    assert.ok(!variant.all('.TradeCenterMaster_morphIcon')[0].classList.contains('TradeCenterMaster_faintIcon'));
    assert.ok(common.all('.TradeCenterMaster_morphIcon')[0].classList.contains('TradeCenterMaster_faintIcon'), 'the common colouring faint');
    assert.equal(none.all('.TradeCenterMaster_morphIcon').length, 0, 'no colour morph: no icon');
    assert.equal(variant.textContent, '', 'no text in the cell');
});

test('each line: its tick box outside the row\'s pill; the heading\'s box ticks all that can be ticked, then unticks the shown (UI list item 24)', () => {
    const tips = new Map();
    const s = setup([data(), data({ auctionTimerSeconds: 99 }), data()], { tips });
    const line = s.rows()[0];
    assert.deepEqual(line.children.map(c => (c.classList.contains('TradeCenterMaster_tick') ? 'tick' : c.classList.contains('TradeCenterMaster_row') ? 'pill' : '?')), ['tick', 'pill'],
        'the box, then the pill');
    assert.equal(s.chips('Tick all shown').length + s.chips('Untick shown').length, 0, 'the band\'s buttons are gone');
    const box = () => s.q('.TradeCenterMaster_headTick')[0];
    assert.equal(tips.get(box()), 'Select all shown');
    box().fire('click');
    assert.equal(s.desk.state().ticked.length, 2, 'the two some action can take, not the one on the market');
    assert.equal(box().all('.TradeCenterMaster_tickFill').length, 1, 'the heading\'s box ticked');
    assert.equal(tips.get(box()), 'Deselect shown');
    box().fire('click');
    assert.deepEqual(s.desk.state().ticked, [], 'a second press unticks the shown');
});


test('while Refresh prices runs the panel shows its progress; Stop ends it after the species now; the actions come back (UI list item 33)', async () => {
    const asked = [];
    let progress = null;
    let release = null;
    const s = setup([data(), data({ species: '[Animal_Warthog]' })], {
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
    const heading = () => s.q('.TradeCenterMaster_paneHeading')[0].textContent;
    const lines = () => s.q('.TradeCenterMaster_refreshLine').map(l => [l.all('.TradeCenterMaster_refreshName')[0].textContent, l.all('.TradeCenterMaster_refreshValue')[0].textContent]);
    assert.equal(heading(), 'Refreshing prices');
    progress({ page: 1, pages: 3, listings: 12 });
    assert.deepEqual(lines()[0], ['Cheetah', 'page 1 of 3']);
    assert.deepEqual(lines()[1], ['Species', '1 of 2']);
    assert.deepEqual(lines().at(-2), ['Cheetah', '12 so far']);
    assert.deepEqual(lines().at(-1), ['Warthog', 'waiting']);
    assert.equal(s.q('.TradeCenterMaster_refreshFill')[0].style.width, '33%');
    s.q('.TradeCenterMaster_refreshStop')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_refreshStop')[0].textContent, 'Stopping after this species');
    release({ complete: true, listings: 27 });
    for (let i = 0; i < 10; i += 1) await new Promise(res => setImmediate(res));
    assert.deepEqual(asked, ['[Animal_Cheetah]'], 'the next species never starts');
    assert.equal(heading(), 'Bulk Actions', 'the actions come back');
    assert.equal(s.desk.state().lastResult, 'Refresh stopped after 1 of 2 species');
});

// Deep Market Refresh (owner): the panel names the read going, of four, and its Fertility range; a read not whole is
// named in the species' "not refreshed" tooltip
test('Deep Market Refresh in the panel: the Fertility read going, of four; a read not whole named in the tooltip', async () => {
    const tips = new Map();
    let progress = null;
    let release = null;
    // named, so the table's order (sellable, genes, then name) doesn't hang on the generated names' counter
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi', species: '[Animal_Warthog]' })], {
        tips,
        market: {
            refresh: (sp, onProgress) => {
                progress = onProgress;
                return new Promise(res => { release = res; });
            },
            busy: () => false,
        },
    });
    s.q('.TradeCenterMaster_refreshPrices')[0].fire('click');
    const lines = () => s.q('.TradeCenterMaster_refreshLine').map(l => [l.all('.TradeCenterMaster_refreshName')[0].textContent, l.all('.TradeCenterMaster_refreshValue')[0].textContent]);
    progress({ page: 3, pages: 10, listings: 41, part: 2, parts: 4, range: [56, 75] });
    assert.deepEqual(lines()[0], ['Cheetah', 'page 3 of 10']);
    assert.deepEqual(lines()[1], ['Fertility 56–75', 'read 2 of 4']);
    assert.deepEqual(lines()[2], ['Species', '1 of 2']);
    assert.deepEqual(lines().at(-2), ['Cheetah', '41 so far'], 'the listings of every read so far');
    release({ complete: false, reason: 'nocount', part: 2, range: [56, 75] });
    for (let i = 0; i < 10; i += 1) await new Promise(res => setImmediate(res));
    progress({ page: 1, pages: 2, listings: 0 });
    assert.ok(!lines().some(l => l[0].startsWith('Fertility')), 'a plain read: no Fertility line');
    const failed = s.q('.TradeCenterMaster_refreshLine').find(l => l.all('.TradeCenterMaster_refreshValue')[0].textContent === 'not refreshed');
    assert.equal(tips.get(failed), 'nocount (Fertility 56–75)');
});

test('a price over the game\'s cap shows the cap with the lock; a card lists at it, in red; the pricing sits in the actions\' strip (UI list items 48, 51, 52)', () => {
    const tips = new Map();
    const list = [data({ name: 'A1' })];
    const s = setup(list, { tips });
    checked(s, { ...ALL, priceMax: 1000 });
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const price = s.rows()[0].all('.TradeCenterMaster_c_price')[0];
    assert.equal(price.all('.TradeCenterMaster_capIcon').length, 1, 'the lock');
    assert.equal(price.all('.TradeCenterMaster_capIcon')[0].style.backgroundImage, 'url(/img/icons/IconLock.svg)');
    assert.equal(price.children.at(-1).textContent, '1,000', 'the cap after the lock');
    assert.equal(tips.get(price), 'Held to the game\'s cap of 1,000 CC; the price set is 1,500 CC');
    const listed = s.q('.TradeCenterMaster_card')[0].all('.TradeCenterMaster_cardText')[0];
    assert.equal(listed.textContent, '1,000 CC', 'the card lists at the cap');
    assert.ok(listed.classList.contains('BEAST_bad'), 'held to the cap: red, whatever the confidence (UI list item 55)');
    assert.equal(valueOf(s.q('.TradeCenterMaster_go_list')[0]), '1,000 CC', 'and List on market\'s total');
    s.q('.TradeCenterMaster_go_list')[0].fire('click');
    assert.deepEqual(s.runs.at(-1).items.map(i => i.price), [1500], 'the run sends the rule\'s price; the engine holds it to the limits it reads (#17)');
    s.q('.TradeCenterMaster_filterButton')[0].fire('click');
    assert.ok(s.q('.TradeCenterMaster_groupLabel').some(l => l.textContent === 'Recommended price'), 'the price filter says what it reads');
    const strip = s.q('.TradeCenterMaster_paneStrip')[0];
    assert.equal(strip.all('.TradeCenterMaster_pricing').length, 1, 'Market Pricing in the strip');
});

test('the Price column follows Market Pricing, held to each cap with the lock; a capped card value has the lock and says why (UI list items 53, 54)', () => {
    const tips = new Map();
    const list = [data({ name: 'A1' }), data({ name: 'B2' })];
    const s = setup(list, { tips });
    checked(s, i => [{ ...ALL, priceMax: 1000 }, { ...ALL, priceMax: 9000 }][i]);
    s.q('.TradeCenterMaster_headTick')[0].fire('click');
    const priceText = i => {
        const cell = s.rows()[i].all('.TradeCenterMaster_c_price')[0];
        return cell.children.length ? cell.children.at(-1).textContent : cell.textContent;
    };
    const locks = i => s.rows()[i].all('.TradeCenterMaster_capIcon').length;
    assert.equal(priceText(0), '1,000', 'Recommended 1,500, held to A1\'s cap');
    assert.equal(priceText(1), '–', 'no price for B2 at Recommended');
    s.q('.TradeCenterMaster_dropdown')[0].fire('click');
    s.q('.TradeCenterMaster_menuItem')[3].fire('click');
    const box = s.q('.TradeCenterMaster_priceBox')[0];
    box.value = '2000';
    box.fire('keydown', { key: 'Enter' });
    assert.equal(priceText(0), '1,000');
    assert.equal(locks(0), 1, 'A1 held to its cap: the lock');
    assert.equal(priceText(1), '2,000', 'B2 at the fixed price, under its cap');
    assert.equal(locks(1), 0);
    const cardList = s.q('.TradeCenterMaster_card')[0].all('.TradeCenterMaster_cardValue_list')[0];
    assert.equal(cardList.all('.TradeCenterMaster_capIcon').length, 1, 'the card\'s value has the lock too');
    assert.equal(tips.get(cardList), 'Held to the game\'s cap of 1,000 CC; the price set is 2,000 CC');
    assert.equal(s.q('.TradeCenterMaster_card')[1].all('.TradeCenterMaster_capIcon').length, 0, 'none where the cap is higher');
    // a capped price shows red: the card's value and the row's bars (UI list item 55)
    assert.ok(cardList.all('.TradeCenterMaster_cardText')[0].classList.contains('BEAST_bad'), 'the capped card value in red');
    assert.ok(!s.q('.TradeCenterMaster_card')[1].all('.TradeCenterMaster_cardText')[0].classList.contains('BEAST_bad'), 'B2\'s, under its cap, not red');
    assert.equal(s.rows()[0].all('.TradeCenterMaster_bad').length, 1, 'the capped row\'s bars in red');
    assert.equal(s.rows()[0].all('.TradeCenterMaster_bad')[0].all('.TradeCenterMaster_on').length, 1, 'one bar (UI list item 60)');
    assert.equal(s.rows()[1].all('.TradeCenterMaster_bad').length, 0, 'not where the price is under the cap');
});

// UI list item 94: a tooltip shown goes when the table scrolls: its element moves away under it and never gets its
// mouseleave
test('a wheel over the table takes down a tooltip shown (UI list item 94)', () => {
    let hidden = 0;
    const s = setup([data(), data(), data()], { hideTip: () => { hidden += 1; } });
    const vp = s.q('.TradeCenterMaster_middle')[0].all('.TradeCenterMaster_content')[0].parentNode;
    vp.getBoundingClientRect = () => ({ height: 10 });
    vp.scrollHeight = 500;
    const before = hidden;
    vp.fire('wheel', { deltaY: 1 });
    assert.equal(hidden, before + 1);
    assert.ok(vp.scrollTop > 0, 'and it scrolls');
});

// UI list item 101: the Sales Desk's species list is Market Insights' (specieslist.js): All species with the animals
// icon, then the species in storage with the Zoopedia's pictures (UI list item 100), in the list's scrolling well
test('the species list is Market Insights\': All species with the animals icon, the Zoopedia\'s pictures, the well (UI list items 100, 101)', () => {
    const s = setup([data(), data({ species: '[Animal_Warthog]' })], {
        market: { refresh: async () => ({ complete: true }), busy: () => false, zoopediaIcons: () => new Map([['cheetah', 'thumbnail_Cheetah_m_normal']]) },
    });
    const col = s.q('.TradeCenterMaster_spList')[0];
    assert.ok(col && col.all('.TradeCenterMaster_spWell').length === 1, 'the list\'s well');
    const rows = s.q('.TradeCenterMaster_spRow');
    assert.ok(rows[0].classList.contains('TradeCenterMaster_spAll') && rows[0].classList.contains('TradeCenterMaster_on'), 'All species first, chosen');
    assert.equal(rows[0].all('.TradeCenterMaster_spIcon').length, 1);
    assert.deepEqual(s.q('.TradeCenterMaster_spArt').map(a => a.style.backgroundImage), [
        'url(/img/AnimalThumbnails/Textures/thumbnail_Cheetah_m_normal.png)', 'url(/img/AnimalThumbnails/Textures/thumbnail_Warthog_m_normal.png)',
    ], 'the Zoopedia\'s picture, else by the game\'s naming');
    rows[1].fire('click');
    assert.equal(s.desk.state().filters.species, '[Animal_Cheetah]');
    assert.ok(s.q('.TradeCenterMaster_spRow')[1].classList.contains('TradeCenterMaster_on'), 'the species picked pink');
});
