// The Sales Desk page (salesdesk.js; spec 3.1-3.7, 2.1; release 1 plan T8) on a small fake DOM: the species column,
// the filters, the table and its ticks, More filters, Check storage's verdicts and Read storage again, the toolbar
// button. Run from the repo root:  node --test "tests/**/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkItems, createSalesDesk, keepButton, printOfRow, typingIn, BUTTON_CLASS, REDRAW_MS, TOOL_HOST } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/salesdesk.js';
import { genesOf } from './rows.mjs';
import { node } from './dom.mjs';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';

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
        document: { createElement: t => node(t), body: node() },
        page,
        data: () => list,
        priceFor: a => ({ price: a.name === 'A1' ? 1500 : 0, confidence: a.name === 'A1' ? 'high' : 'none', count: a.name === 'A1' ? 8 : 0 }),
        names: { animal: s => `n:${s}`, species: s => (s === '[Animal_Cheetah]' ? 'Cheetah' : 'Warthog'), morph: s => s },
        engine: { run: (mode, items) => { runs.push({ mode, items }); return { req: `R${runs.length}`, items }; }, stop: () => runs.push({ mode: "stop" }) },
        printOf: opts.printOf || (r => `print-${r.values.name}`),
        report: (lvl, t) => reports.push(t),
        addTip: () => {},
        setTimeout: opts.setTimeout || (fn => fn()),
        typing: () => typingNow,
        listPrice: (rule, a) => (rule.kind === 'fixed' ? rule.price : a.name === 'A1' ? 1500 : 0),
        setting: key => settings[key],
        now: () => clock.now,
    });
    desk.show();
    const q = sel => body.all(sel);
    const rows = () => q('.TradeCenterMaster_content')[0].children;
    const chips = label => q('.TradeCenterMaster_chip').filter(c => c.textContent === label);
    return { desk, body, page, runs, reports, q, rows, chips };
}

test('the species column, the table and the shown count', () => {
    const s = setup([data(), data({ species: '[Animal_Warthog]' }), data({ isPregnant: true }), data({ isShoal: true })]);
    const names = s.q('.TradeCenterMaster_speciesName').map(n => n.textContent);
    assert.deepEqual(names, ['All species', 'Cheetah', 'Warthog']);
    assert.deepEqual(s.q('.TradeCenterMaster_speciesCount').map(n => n.textContent), ['2', '1', '1'], 'sellable counts; the shoal left out');
    assert.equal(s.rows().length, 3);
    assert.equal(s.q('.TradeCenterMaster_shown')[0].textContent, '3 shown');
    const first = s.rows()[0];
    assert.equal(first.all('.TradeCenterMaster_c_animal')[0].textContent, 'n:A1');
    assert.equal(first.all('.TradeCenterMaster_c_price')[0].textContent, '1,500');
    assert.equal(first.all('.TradeCenterMaster_bar').filter(b => b.classList.contains('TradeCenterMaster_on')).length, 3, 'High: three bars');
    assert.equal(s.rows()[2].all('.TradeCenterMaster_c_state')[0].textContent, 'Pregnant');
    s.q('.TradeCenterMaster_speciesRow')[2].fire('click');
    assert.equal(s.rows().length, 1, 'a species picked');
    assert.equal(s.desk.state().filters.species, '[Animal_Warthog]');
});

test('filters by chip; Tick all shown takes only what can be sold; a row click ticks; Reset keeps the species', () => {
    const s = setup([data({ gender: Sex.male }), data({ gender: Sex.female }), data({ gender: Sex.female, auctionTimerSeconds: 99 })]);
    s.chips('Female')[0].fire('click');
    assert.equal(s.rows().length, 2);
    s.chips('Tick all shown')[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, ['r6'], 'the listed one is not ticked');
    assert.equal(s.q('.TradeCenterMaster_tickedCount')[0].textContent, '1 ticked');
    s.chips('Untick shown')[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, []);
    s.rows()[0].fire('click');
    assert.deepEqual(s.desk.state().ticked, ['r6']);
    s.rows()[1].fire('click');
    assert.deepEqual(s.desk.state().ticked, ['r6'], 'a blocked row can\'t be ticked');
    s.desk.setFilters({ species: '[Animal_Cheetah]' });
    s.chips('Reset')[0].fire('click');
    assert.equal(s.desk.state().filters.sex, 'any');
    assert.equal(s.desk.state().filters.species, '[Animal_Cheetah]');
});

test('More filters opens its bar and counts what it holds; a box commits on Enter', () => {
    const s = setup([data({ name: 'Ayo' }), data({ name: 'Bisi' })]);
    assert.equal(s.q('.TradeCenterMaster_filters').length, 1);
    s.chips('More filters')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_filters').length, 2);
    const name = s.q('.TradeCenterMaster_filters')[1].all('.TradeCenterMaster_mid').at(-1);
    name.value = 'bis';
    name.fire('keydown', { key: 'Enter' });
    assert.equal(s.rows().length, 1);
    assert.equal(s.chips('More filters (1)').length, 1);
});

test('Check storage: the shown species\' animals the market might take, by their row key and print; verdicts kept', () => {
    const list = [data(), data({ isPregnant: true }), data({ species: '[Animal_Warthog]' })];
    assert.deepEqual(checkItems([], null, () => 'p'), []);
    const s = setup(list);
    s.desk.setFilters({ species: '[Animal_Cheetah]' });
    s.desk.checkStorage();
    assert.equal(s.runs.length, 1);
    assert.equal(s.runs[0].mode, 'check');
    const ctx = list[0].context.at(-1);
    assert.deepEqual(s.runs[0].items, [{ rowKey: list[0].key, key: ctx, print: `print-${list[0].values.name}` }], 'not the pregnant one, not the other species');
    assert.ok(s.q('.TradeCenterMaster_icon')[0].classList.contains('TradeCenterMaster_disabled'), 'no second run while one goes');
    s.desk.checkStorage();
    assert.equal(s.runs.length, 1);
    s.desk.onState({ req: 'R1', phase: 'running', results: [{ key: ctx, status: 'checked', verdict: { trade: false, quickTrade: true } }] });
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, 'Checking 1 of 1');
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: ctx, status: 'checked', verdict: { trade: false, quickTrade: true } }] });
    assert.equal(s.desk.state().run, null);
    assert.equal(s.rows()[0].all('.TradeCenterMaster_c_state')[0].textContent, 'Quick trade only');
    const cheetah = s.q('.TradeCenterMaster_speciesRow').find(r => r.all('.TradeCenterMaster_speciesName')[0].textContent === 'Cheetah');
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

test('the toolbar button: once, at the end of the Storage tab\'s filters; it opens the desk', () => {
    const root = node();
    const host = root.appendChild(node());
    host.className = TOOL_HOST.slice(1);
    host.appendChild(node());
    let opened = 0;
    const doc = { createElement: () => node() };
    keepButton(doc, root, () => { opened += 1; }, () => {});
    keepButton(doc, root, () => { opened += 1; }, () => {});
    assert.equal(host.children.length, 2);
    const b = host.children[1];
    assert.ok(b.classList.contains(BUTTON_CLASS));
    b.fire('click');
    assert.equal(opened, 1);
    keepButton(doc, node(), () => {}, () => {});
});

test('rows that change while a box is typed in wait for the box to be left (Kitten on #24)', () => {
    const list = [data({ name: 'Ayo' }), data({ name: 'Bisi' })];
    const s = setup(list);
    s.chips('More filters')[0].fire('click');
    const name = s.q('.TradeCenterMaster_filters')[1].all('.TradeCenterMaster_mid').at(-1);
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

test("a run's burst of states redraws once in REDRAW_MS, and not while a box is typed in (Lilith on #24)", () => {
    const list = [data({ name: 'Ayo' }), data({ name: 'Bisi' }), data({ name: 'Chidi' })];
    const timers = [];
    const s = setup(list, { setTimeout: (fn, ms) => { timers.push({ fn, ms }); } });
    const redraws = () => timers.filter(t => t.ms === REDRAW_MS);
    const progress = () => s.q('.TradeCenterMaster_progress')[0].textContent;
    s.chips('More filters')[0].fire('click');
    s.desk.checkStorage();
    const slots = list.map(d => d.context.at(-1));
    const results = n => slots.slice(0, n).map(key => ({ key, verdict: { trade: true } }));
    for (let n = 1; n <= 3; n += 1) s.desk.onState({ req: 'R1', phase: 'running', results: results(n) });
    assert.equal(redraws().length, 1, 'three states, one redraw queued');
    assert.equal(progress(), 'Checking 0 of 3', 'not drawn before it falls due');
    const name = s.q('.TradeCenterMaster_filters')[1].all('.TradeCenterMaster_mid').at(-1);
    typingNow = true;
    name.value = 'Ch';
    redraws()[0].fn();
    assert.equal(progress(), 'Checking 0 of 3', 'not redrawn while a box is typed in');
    assert.equal(s.q('.TradeCenterMaster_filters')[1].all('.TradeCenterMaster_mid').at(-1), name, 'the box kept');
    s.desk.onState({ req: 'R1', phase: 'running', results: results(3) });
    assert.equal(redraws().length, 2, 'fired: the next state queues another');
    typingNow = false;
    name.fire('blur');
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
test('List on market: opens on the global defaults; List N sends the rule\'s prices, leaves out 0s, with If refused', () => {
    settings = { priceRule: 'fixed', fixedPrice: 1000000, duration: 'default', ifRefused: 'release' };
    const list = [data(), data(), data({ isPregnant: true })];
    const s = setup(list);
    assert.deepEqual(s.desk.state().opts, { rule: { kind: 'fixed', price: 1000000 }, hours: 'default', onRefused: 'release' });
    s.chips('Tick all shown')[0].fire('click');
    const go = s.q('.TradeCenterMaster_go')[0];
    assert.equal(go.textContent, 'List 2');
    go.fire('click');
    const runs = s.runs;
    assert.equal(runs.length, 1);
    assert.equal(runs[0].mode, 'list');
    assert.deepEqual(runs[0].items.map(i => i.price), [1000000, 1000000]);
    assert.equal(runs[0].items[0].hours, 'default');
    s.desk.onState({ req: 'R1', phase: 'done', results: [{ key: runs[0].items[0].key, status: 'listed' }, { key: runs[0].items[1].key, status: 'refused' }] });
    assert.equal(s.q('.TradeCenterMaster_progress')[0].textContent, '1 listed, 1 refused');
    assert.deepEqual(s.desk.state().ticked, [], 'the run\'s ticks go');
    settings = { priceRule: 'recommended', recommendedPct: -3, duration: 'longest', ifRefused: 'leave' };
});

test('List N with Recommended: an animal with no price is left out and counted', () => {
    const list = [data({ name: 'A1' }), data()];
    const s = setup(list);
    s.chips('Tick all shown')[0].fire('click');
    assert.equal(s.q('.TradeCenterMaster_sideTotal')[0].textContent, '1 at 1,500 CC, 1 with no price');
    s.q('.TradeCenterMaster_go')[0].fire('click');
    assert.equal(s.runs[0].items.length, 1);
});

test('a quick tab: what the game pays per animal and in all; a second click within the limit runs it', () => {
    const list = [data(), data(), data({ auctionTimerSeconds: 50 })];
    const s = setup(list);
    s.desk.checkStorage();
    const slots = s.runs[0].items.map(i => i.key);
    s.desk.onState({ req: 'R1', phase: 'done', results: [
        { key: slots[0], verdict: { trade: true, quickTrade: true, quickRelease: true, quickTradePrice: 356305, quickReleasePrice: 185 } },
        { key: slots[1], verdict: { trade: true, quickTrade: true, quickRelease: true, quickTradePrice: 100000, quickReleasePrice: 90 } },
    ] });
    s.desk.setTab('quicktrade');
    assert.equal(s.rows()[0].all('.TradeCenterMaster_c_price')[0].textContent, '$3,563.05', 'the Price column shows what the game pays');
    s.chips('Tick all shown')[0].fire('click');
    assert.equal(s.desk.state().ticked.length, 2, 'not the one on the market');
    assert.deepEqual(s.q('.TradeCenterMaster_sheetValue').map(v => v.textContent), ['$3,563.05', '$1,000.00']);
    assert.equal(s.q('.TradeCenterMaster_sideTotal')[0].textContent, 'Total $4,563.05');
    const go = () => s.q('.TradeCenterMaster_go')[0];
    assert.equal(go().textContent, 'Quick trade 2');
    go().fire('click');
    assert.equal(s.runs.length, 1, 'the first click only asks');
    assert.equal(go().textContent, 'Confirm: Quick trade 2', 'it says what the second click does');
    clock.now += 5000;
    s.desk.render();
    assert.equal(go().textContent, 'Quick trade 2', 'unconfirmed in time: asks again');
    go().fire('click');
    go().fire('click');
    assert.equal(s.runs.length, 2);
    assert.equal(s.runs[1].mode, 'quicktrade');
    assert.deepEqual(s.runs[1].items.map(i => i.key).sort(), slots.slice().sort());
    s.desk.setTab('release');
    assert.deepEqual(s.q('.TradeCenterMaster_sheetValue').map(v => v.textContent), ['185 CC', '90 CC']);
});

test('Confirm is for the animals and the tab of the first click: a changed set or a tab change asks again (Lilith on #25)', () => {
    const list = [data(), data(), data(), data()];
    const s = setup(list);
    s.desk.setTab('release');
    const go = () => s.q('.TradeCenterMaster_go')[0];
    s.rows()[0].fire('click');
    assert.equal(go().textContent, 'Quick release 1');
    go().fire('click');
    assert.equal(go().textContent, 'Confirm: Quick release 1');
    s.chips('Tick all shown')[0].fire('click');
    assert.equal(go().textContent, 'Quick release 4', 'four ticked now: not armed');
    go().fire('click');
    assert.equal(s.runs.length, 0, 'that click only asks, for the four');
    assert.equal(go().textContent, 'Confirm: Quick release 4');
    s.desk.setTab('quicktrade');
    s.desk.setTab('release');
    assert.equal(go().textContent, 'Quick release 4', 'a tab change disarms');
    go().fire('click');
    assert.equal(s.runs.length, 0, 'asks again');
    s.rows()[3].fire('click');
    assert.equal(go().textContent, 'Quick release 3', 'an untick changes the set');
    go().fire('click');
    go().fire('click');
    assert.equal(s.runs.length, 1);
    assert.equal(s.runs[0].mode, 'release');
    assert.equal(s.runs[0].items.length, 3, 'the three confirmed');
});

test('the tab chip disarms a quick action (Lilith on #25)', () => {
    const s = setup([data(), data()]);
    s.desk.setTab('release');
    const go = () => s.q('.TradeCenterMaster_go')[0];
    s.rows()[0].fire('click');
    go().fire('click');
    assert.equal(go().textContent, 'Confirm: Quick release 1');
    const chip = label => s.q('.TradeCenterMaster_chip').find(c => c.textContent === label);
    chip('Quick trade').fire('click');
    chip('Quick release').fire('click');
    go().fire('click');
    assert.equal(s.runs.length, 0, 'the click after the tab chips only asks');
});

test("a job's print is the ticked row's animal, whoever the game has put in its slot since (Kitten on #25)", async () => {
    const { printOfValues } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/engine.js');
    const ayo = data({ name: 'Ayo' });
    const bisi = data({ name: 'Bisi' });
    const s = setup([ayo, bisi], { printOf: r => printOfValues(r.values) });
    s.desk.setTab('release');
    s.rows().find(r => r.all('.TradeCenterMaster_c_animal')[0].textContent === 'n:Ayo').fire('click');
    const slot = ayo.context.at(-1);
    // the game rebuilds: Bisi now sits in Ayo's slot; the desk hasn't read the list again
    [ayo.context, bisi.context] = [bisi.context, ayo.context];
    const go = () => s.q('.TradeCenterMaster_go')[0];
    go().fire('click');
    go().fire('click');
    assert.deepEqual(s.runs[0].items, [{ key: slot, print: printOfValues(ayo.values), rowKey: ayo.key }], "Ayo's print: the engine finds Ayo, or stops");
    assert.equal(s.runs[0].items[0].print.split('\x1f')[1], 'Ayo');
});

test('a list read that drops a ticked row disarms Confirm (Kitten on #25)', () => {
    const list = [data(), data()];
    const s = setup(list);
    s.desk.setTab('release');
    s.chips('Tick all shown')[0].fire('click');
    const go = () => s.q('.TradeCenterMaster_go')[0];
    go().fire('click');
    assert.equal(go().textContent, 'Confirm: Quick release 2');
    list.pop();
    s.desk.onRows();
    assert.equal(go().textContent, 'Quick release 1');
    go().fire('click');
    assert.equal(s.runs.length, 0, 'asks again, for the one left');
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
    const stop = s.q('.TradeCenterMaster_chip').find(c => c.textContent === 'Stop');
    assert.ok(stop, 'shown while the run goes');
    stop.fire('click');
    assert.equal(s.runs.at(-1).mode, 'stop');
    s.desk.onState({ req: 'R1', phase: 'stopped', results: [] });
    assert.equal(s.q('.TradeCenterMaster_chip').find(c => c.textContent === 'Stop'), undefined, 'gone with the run');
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
