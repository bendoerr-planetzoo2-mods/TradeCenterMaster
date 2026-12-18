// Quick List (spec 5; release 1 plan T7): node --test tests/quicklist.test.mjs
// The disabled rules, the labels, the settings it lists with, the job it sends, Refresh prices, and its row in a
// stand-in of the game's storage panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ROOT, ACTIONS, ROW_CLASS, ICON_LIST, ICON_CC, ICON_REFRESH, HELLO_MS, TIP_MS, RECHECK_MS, LABEL, WORKING, NOT_LISTED,
    ruleOf, hoursOf, onRefusedOf, selectedKey, limitsOf, releaseOf, priceText, ago, clickLine, redrawLine, quickModel, createQuickList,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/quicklist.js';
import { fingerprint } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/engine.js';
import { createPriceBook } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';
import { priceBy, DEFAULT_RULE } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricing.js';
import { readAnimal, Sex, Maturity } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';

// ------------------------------------------------------------------ a stand-in DOM (only what quicklist.js uses)

class ClassList {
    constructor() { this.set = new Set(); }
    add(...c) { for (const x of c) this.set.add(x); }
    remove(...c) { for (const x of c) this.set.delete(x); }
    contains(c) { return this.set.has(c); }
}

class El {
    constructor(cls = '', text = '', children = []) {
        this.classList = new ClassList();
        this.className = cls;
        this.textContent = text;
        this.title = '';
        this.style = {};
        this.children = [];
        this.parentNode = null;
        this.listeners = {};
        for (const c of children) this.appendChild(c);
    }
    get className() { return [...this.classList.set].join(' '); }
    set className(v) { this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get lastChild() { return this.children[this.children.length - 1] || null; }
    appendChild(c) {
        if (c.parentNode) c.parentNode.removeChild(c);
        this.children.push(c);
        c.parentNode = this;
        return c;
    }
    removeChild(c) {
        this.children.splice(this.children.indexOf(c), 1);
        c.parentNode = null;
        return c;
    }
    insertBefore(c, ref) {
        if (c.parentNode) c.parentNode.removeChild(c);
        const i = ref ? this.children.indexOf(ref) : -1;
        this.children.splice(i < 0 ? this.children.length : i, 0, c);
        c.parentNode = this;
        return c;
    }
    get firstChild() { return this.children[0] || null; }
    getAttribute(name) { return name === 'style' && this.style.backgroundImage ? `background-image: ${this.style.backgroundImage};` : null; }
    getBoundingClientRect() { return { left: 100, top: 400, width: 60, height: 20 }; }
    querySelectorAll(sel) {
        assert.match(sel, /^\.[\w-]+$/, `the stand-in DOM takes one class: ${sel}`);
        const out = [];
        const walk = e => {
            for (const c of e.children) {
                if (c.classList.contains(sel.slice(1))) out.push(c);
                walk(c);
            }
        };
        walk(this);
        return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    cloneNode(deep) {
        const c = new El(this.className, this.textContent);
        c.style = { ...this.style };
        if (deep) for (const k of this.children) c.appendChild(k.cloneNode(true));
        return c;
    }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    fire(type) { for (const fn of this.listeners[type] || []) fn(); }
    click() { this.fire('click'); }
}
const el = (cls, text, children) => new El(cls, text, children);
const doc = { createElement: () => new El(), body: new El('body') };
// the game's preact unmounting a panel: every element without its mark leaves its parent, and its children too
// (preact.js recollectNodeTree, removeChildren)
function unmount(node) {
    for (const c of [...node.children].reverse()) {
        node.removeChild(c);
        unmount(c);
    }
}

// the storage panel: its actions are Quick trade (a button with a value), Release (round) and Send to Trading.
// trade false: the rehome-only view, or the panel showing its trade options: no button with a value
function panel({ trade = true } = {}) {
    const host = el(ACTIONS.slice(1));
    if (trade) {
        host.appendChild(el('Button_root stretch buttonWithValue hover', '', [
            el('Button_icon stretch'), el('Button_label stretch', 'Quick trade'),
            el('stretch ButtonWithValue_buttonInfo', '', [el('StatItem_root ButtonWithValue_buttonValue stretch', '', [el('StatItem_icon'), el('StatItem_value', '4,500')])]),
        ]));
    }
    host.appendChild(el('Button_root round disabled', '', [el('Button_icon disabled')]));
    const send = el('Button_root stretch', '', [el('Button_icon stretch'), el('Button_label stretch', 'Send to Trading')]);
    send.children[0].style.backgroundImage = 'url(img/icons/IconTrade.svg)';
    host.appendChild(send);
    return { root: el(ROOT, '', [host]), host, send };
}

// ------------------------------------------------------------------ the game's data

const STORE = 'hubAnimalsData/animalStorageData';
// the game's DataStore as a flat map: path parts and field joined by "/"
const store = values => (path, field) => values[[...path, field].join('/')];
// a storage row: a silver adult female warthog, genes 0.62
function row(key, over = {}) {
    const r = `${STORE}/list/${key}`;
    return {
        [`${r}/id`]: key, [`${r}/species`]: 'Warthog_Common', [`${r}/name`]: `Fola ${key}`, [`${r}/gender`]: Sex.female,
        [`${r}/maturity`]: Maturity.adult, [`${r}/ratings`]: 'Silver', [`${r}/colormorphLabel`]: '',
        [`${r}/genetics/size/value`]: 0.62, [`${r}/genetics/longevity/value`]: 0.62,
        [`${r}/genetics/fertility/value`]: 0.62, [`${r}/genetics/immunity/value`]: 0.62,
        ...over,
    };
}
const rowAnimal = (read, key) => {
    const p = ['hubAnimalsData', 'animalStorageData', 'list', key];
    return readAnimal({ get: f => read(p, f), getAt: (q, f) => read(p.concat(q), f) });
};

let n = 0;
// book entries (pricebook.js readListing's shape) that compare with row(): count of them, prices and scores spread
function entries(count, price = 1000) {
    return Array.from({ length: count }, (_, i) => {
        n += 1;
        return { key: `m${n}`, species: 'Warthog_Common', name: `W${n}`, sex: Sex.female,
            maturity: Maturity.adult, isShoal: false, isExhibit: false, medal: 'silver', colourMorph: undefined,
            score: 55 + i * 2, price: price + i * 40 };
    });
}

// a fake engine: run() as the page's engine (engine.js), states sent by the test
function fakeEngine() {
    const fns = new Set();
    const e = {
        runs: [], hellos: 0, helloAnswer: { online: true }, last: null,
        run(mode, items, opts) {
            e.runs.push({ mode, items, opts });
            return { req: `R${e.runs.length}`, skipped: [] };
        },
        hello() {
            e.hellos += 1;
            return Promise.resolve(e.helloAnswer);
        },
        onState(fn) { fns.add(fn); return () => fns.delete(fn); },
        state: () => e.last,
        send(s) {
            if (!s.refused) e.last = s;
            for (const fn of fns) fn(s);
        },
    };
    return e;
}

// a Quick List on a panel, with the game's data, a fake engine and market, a real price book
function setup({ values = {}, settings = {}, listings = entries(8), trade = true } = {}) {
    doc.body = new El('body');
    let clock = 1_000_000;
    const timers = [];
    const looks = [];           // Quick List's look again (RECHECK_MS): run by look(), never by flush, which would never end
    const data = { ...row('animal_7'), ...row('animal_8', { [`${STORE}/list/animal_8/name`]: 'Tinashe' }),
        [`${STORE}/selectedAnimalIDs`]: ['animal_7'], ...values };
    const read = store(data);
    const book = createPriceBook({ now: () => clock });
    if (listings) book.replace('Warthog_Common', listings);
    const engine = fakeEngine();
    const market = { going: false, refreshes: [], busy: () => market.going, refresh(s) { market.refreshes.push(s); return Promise.resolve({ complete: true }); } };
    const settingFns = new Set();
    const reports = [];
    const vals = { ...settings };
    const opened = [];
    const q = createQuickList({
        doc, read, engine, market, book, openInsights: slot => opened.push(slot),
        settings: { get: k => vals[k], onChange: fn => settingFns.add(fn) },
        now: () => clock, setTimeout: (fn, ms) => (ms === RECHECK_MS ? looks : timers).push(fn),
        report: (mod, st, text) => reports.push([mod, st, text]),
    });
    const p = panel({ trade });
    return {
        q, p, data, read, book, engine, market, reports, opened,
        set(k, v) { vals[k] = v; for (const fn of settingFns) fn(k, v); },
        tick(ms) { clock += ms; },
        flush() { while (timers.length) timers.shift()(); },
        timers,
        runFirstTimer() { timers.shift()(); },
        looks,
        // RECHECK_MS later: the looks due run, then what they scheduled
        look() { for (const fn of looks.splice(0)) fn(); this.flush(); },
        async settle() {
            for (let i = 0; i < 5; i++) await Promise.resolve();
            this.flush();
        },
        keep() { q.keep(p.root); this.flush(); },
    };
}
const rowOf = host => host.children.find(c => c.classList.contains(ROW_CLASS));

// ------------------------------------------------------------------ the settings

test('ruleOf: the default price rule from the settings; Recommended -3% when unset (spec 5.2)', () => {
    const get = v => k => v[k];
    assert.deepEqual(ruleOf(get({})), DEFAULT_RULE);
    assert.deepEqual(ruleOf(get({ priceRule: 'recommended', recommendedPct: 5 })), { kind: 'recommended', pct: 5 });
    assert.deepEqual(ruleOf(get({ priceRule: 'suggested' })), { kind: 'suggested' });
    assert.deepEqual(ruleOf(get({ priceRule: 'cheapest' })), { kind: 'cheapest' });
    assert.deepEqual(ruleOf(get({ priceRule: 'undercut', undercutPct: 4 })), { kind: 'undercut', pct: 4 });
    assert.deepEqual(ruleOf(get({ priceRule: 'undercut' })), { kind: 'undercut', pct: 0 });
    assert.deepEqual(ruleOf(get({ priceRule: 'fixed', fixedPrice: 9000 })), { kind: 'fixed', price: 9000 });
    assert.deepEqual(ruleOf(get({ priceRule: 'fixed', fixedPrice: 'x' })), { kind: 'fixed', price: 0 });
    assert.deepEqual(ruleOf(get({ priceRule: 'cutMine', recommendedPct: NaN })), DEFAULT_RULE, 'Cut mine by % needs a listing: not a default');
    assert.deepEqual([ruleOf(get({ priceRule: 'place', placePct: 10 })), ruleOf(get({ priceRule: 'place' }))], [{ kind: 'place', pct: 10 }, { kind: 'place', pct: 25 }]);
    assert.deepEqual([ruleOf(get({ priceRule: 'release', releaseTimes: 15 })), ruleOf(get({ priceRule: 'release' }))], [{ kind: 'release', times: 15 }, { kind: 'release', times: 10 }]);
    // what Quick release pays: the game's figure for the selected animal
    const read = v => (paths, f) => (paths[0] === 'animalTradeListingData' && f === 'quickReleasePrice' ? v : undefined);
    assert.deepEqual([releaseOf(read(128)), releaseOf(read(0)), releaseOf(read(undefined))], [128, undefined, undefined]);
});

test('hoursOf and onRefusedOf: Longest unless Game default; If refused leaves it unless Quick trade or Release', () => {
    const get = v => k => v[k];
    assert.equal(hoursOf(get({})), 'max');
    assert.equal(hoursOf(get({ duration: 'longest' })), 'max');
    assert.equal(hoursOf(get({ duration: 'default' })), 'default');
    assert.equal(onRefusedOf(get({})), undefined);
    assert.equal(onRefusedOf(get({ ifRefused: 'leave' })), undefined);
    assert.equal(onRefusedOf(get({ ifRefused: 'quicktrade' })), 'quicktrade');
    assert.equal(onRefusedOf(get({ ifRefused: 'release' })), 'release');
    assert.equal(onRefusedOf(get({ ifRefused: 'rehome' })), undefined);
});

test('selectedKey: exactly one selected animal; limitsOf: the game\'s numbers only', () => {
    const sel = ids => store({ [`${STORE}/selectedAnimalIDs`]: ids });
    assert.equal(selectedKey(sel(['animal_7'])), 'animal_7');
    assert.equal(selectedKey(sel([])), null);
    assert.equal(selectedKey(sel(['animal_7', 'animal_8'])), null);
    assert.equal(selectedKey(sel(undefined)), null);
    assert.equal(selectedKey(sel(['a b'])), null, 'not a key the engine takes');
    const lim = store({ 'animalTradeListingData/tradePriceMin': 500, 'animalTradeListingData/tradePriceMax': 'x' });
    assert.deepEqual(limitsOf(lim), { min: 500, max: undefined });
});

test('priceText and ago', () => {
    assert.equal(priceText(9000), '9,000');
    assert.equal(priceText(1234567), '1,234,567');
    assert.equal(priceText(950), '950');
    assert.equal(ago(59_000), 'just now');
    assert.equal(ago(60_000), '1 min ago');
    assert.equal(ago(59 * 60_000), '59 min ago');
    assert.equal(ago(60 * 60_000), '1 h ago');
    assert.equal(ago(48 * 3600_000), '2 d ago');
});

// ------------------------------------------------------------------ the model

const READ = store(row('animal_7'));
const ANIMAL = rowAnimal(READ, 'animal_7');
const LISTINGS = entries(8);
const base = over => quickModel({ animal: ANIMAL, listings: LISTINGS, rule: DEFAULT_RULE, limits: {}, run: null,
    busy: false, refreshing: false, online: true, refreshedAt: 0, now: 120_000, ...over });

test('quickModel: the default rule\'s price and the confidence; enabled when it can list', () => {
    // Quick release ×: what the game pays for the selected animal, so many times; nothing while the game hasn't said
    assert.deepEqual([base({ rule: { kind: 'release', times: 10 }, release: 128 }).price, base({ rule: { kind: 'release', times: 10 } }).price], [1280, 0]);
    const m = base();
    assert.ok(m.price > 0);
    assert.equal(m.price, priceBy(DEFAULT_RULE, ANIMAL, LISTINGS, { limits: {} }));
    assert.notEqual(m.confidence, 'none');
    assert.equal(m.label, LABEL);
    assert.equal(m.disabled, false);
    assert.equal(m.refreshDisabled, false);
    assert.equal(m.refreshTitle, 'Refreshed 2 min ago');
    assert.equal(base({ online: undefined }).disabled, false, 'an engine that doesn\'t say is not offline');
    assert.equal(base({ rule: { kind: 'fixed', price: 9000 }, limits: { max: 500 } }).price, 500, 'the game\'s limits');
    assert.equal(base({ rule: { kind: 'fixed', price: 9000 }, limits: { max: 500 } }).ask, 9000, 'the job\'s price is not held here');
    assert.equal(base({ rule: { kind: 'fixed', price: 9000 }, limits: { min: 9500 } }).ask, 9000);
    assert.equal(base({ animal: null }).ask, 0);
    // the badge is the job's price held to the limits as read: what the engine lists, not the rule taken off a held price
    const ask = base().ask;
    const max = ask - 100;
    assert.equal(base({ limits: { max } }).price, max, 'Recommended -3% over the maximum lists at the maximum (Old Man on #17)');
    assert.equal(base({ limits: { min: ask + 100 } }).price, ask + 100);
    assert.equal(base({ rule: { kind: 'fixed', price: 7777 } }).price, 7777);
});

test('quickModel: disabled with no animal, at a price of 0, in a run, during a refresh, offline (spec 5.3)', () => {
    assert.equal(base({ animal: null }).disabled, true);
    assert.equal(base({ animal: null }).price, 0);
    assert.equal(base({ animal: null }).refreshDisabled, true);
    assert.equal(base({ listings: entries(5) }).price, 0, 'under 6 comparables Recommended is 0 (3.9)');
    assert.equal(base({ listings: entries(5) }).disabled, true);
    assert.equal(base({ listings: entries(5) }).refreshDisabled, false, 'Refresh prices stays: it is the way out of 0');
    assert.equal(base({ busy: true }).disabled, true);
    assert.equal(base({ busy: true }).refreshDisabled, true);
    assert.equal(base({ refreshing: true }).disabled, true);
    assert.equal(base({ refreshing: true }).refreshDisabled, true);
    assert.equal(base({ online: false }).disabled, true);
    assert.equal(base({ online: false }).refreshDisabled, false);
    assert.equal(base({ run: { state: 'working' } }).disabled, true);
    assert.equal(base({ refreshedAt: undefined }).refreshTitle, 'Not refreshed');
});

test('quickModel: the button shows its own run: working, then the result', () => {
    assert.equal(base({ run: { state: 'working' } }).label, WORKING);
    assert.equal(base({ run: { state: 'done', status: 'listed' } }).label, 'Listed');
    assert.equal(base({ run: { state: 'done', status: 'listed' } }).disabled, false);
    assert.equal(base({ run: { state: 'done', status: 'refused', detail: 'market: too high' } }).label, 'Refused');
    assert.equal(base({ run: { state: 'done', status: 'refused', detail: 'market: too high' } }).title, 'market: too high');
    assert.equal(base({ run: { state: 'done', status: 'traded' } }).label, 'Quick traded');
    assert.equal(base({ run: { state: 'done', status: 'released' } }).label, 'Released');
    assert.equal(base({ run: { state: 'done', status: 'skipped' } }).label, NOT_LISTED);
    assert.equal(base({ run: { state: 'done', status: '' } }).label, NOT_LISTED);
});

// ------------------------------------------------------------------ the row

test('the row: built from the panel\'s own buttons, last in its actions, with the price, the dot and Refresh prices', () => {
    const s = setup();
    s.keep();
    const r = rowOf(s.p.host);
    assert.ok(r, 'the row is there');
    assert.equal(s.p.host.lastChild, r, 'after Send to Trading');
    const [list, refresh] = r.children;
    assert.equal(list.querySelector('.Button_label').textContent, LABEL);
    assert.equal(list.querySelector('.Button_icon').style.backgroundImage, `url(${ICON_LIST})`);
    assert.equal(list.querySelector('.StatItem_icon').style.backgroundImage, `url(${ICON_CC})`);
    assert.equal(refresh.querySelector('.Button_icon').style.backgroundImage, `url(${ICON_REFRESH})`);
    assert.ok(refresh.classList.contains('round'));
    assert.ok(list.classList.contains('flex') && !list.classList.contains('stretch'), 'wide beside the round button, as Send to Zoo (S26)');
    assert.equal(list.querySelectorAll('.stretch').length, 0);
    assert.equal(list.querySelector('.ButtonWithValue_buttonInfo').firstChild, list.querySelector('.TradeCenterMaster_dot'), 'the dot left of the value: at its right the round end cut it (S26)');
    assert.ok(!list.classList.contains('hover'), 'the game\'s transient states are cleared');
    assert.ok(!refresh.classList.contains('disabled'));
    const price = priceBy(DEFAULT_RULE, rowAnimal(s.read, 'animal_7'), s.book.forSpecies('Warthog_Common'), { limits: {} });
    assert.equal(list.querySelector('.StatItem_value').textContent, priceText(price));
    assert.match(list.querySelector('.TradeCenterMaster_dot').className, /^TradeCenterMaster_dot TradeCenterMaster_dot_(high|medium|low)$/);
    assert.ok(!list.classList.contains('disabled'));
    assert.equal(refresh.title, 'Refreshed just now');
    assert.equal(s.p.host.querySelectorAll(`.${ROW_CLASS}`).length, 1);
});

test('Quick release × as the default: the badge is what the game pays for releasing the selected animal, so many times', () => {
    const s = setup({ settings: { priceRule: 'release', releaseTimes: 10 }, values: { 'animalTradeListingData/quickReleasePrice': 128 } });
    s.keep();
    assert.equal(rowOf(s.p.host).children[0].querySelector('.StatItem_value').textContent, priceText(1280));
});

test('the row stays last and is built once; it hides beside no trade actions and shows again', () => {
    const s = setup();
    s.keep();
    const r = rowOf(s.p.host);
    s.p.host.appendChild(el('Button_root', 'game'));
    s.keep();
    assert.equal(s.p.host.lastChild, r);
    assert.equal(s.p.host.querySelectorAll(`.${ROW_CLASS}`).length, 1);
    // the panel shows its trade options: the game's Quick trade goes
    s.p.host.children.splice(0, 1);
    s.keep();
    assert.equal(r.style.display, 'none');
    s.p.host.appendChild(el('ButtonWithValue_buttonInfo'));
    s.keep();
    assert.equal(r.style.display, '');
});

test('the panel opened again: the game took the row apart, so it is built again from the new panel (S26)', () => {
    const s = setup();
    s.keep();
    const old = rowOf(s.p.host);
    unmount(s.p.root);
    const p2 = panel();
    s.q.keep(p2.root);
    s.flush();
    const r = rowOf(p2.host);
    assert.ok(r && r !== old, 'a new row');
    assert.equal(p2.host.lastChild, r);
    assert.equal(old.parentNode, null);
    const [list, refresh] = r.children;
    assert.equal(list.querySelector('.Button_label').textContent, LABEL);
    assert.ok(refresh.classList.contains('TradeCenterMaster_refreshButton'));
    list.click();
    assert.equal(s.engine.runs.length, 1, 'the new row lists');
    s.q.keep(p2.root);
    assert.equal(rowOf(p2.host), r, 'built once for this panel');
});

test('hover: the game\'s hover look and the tooltip, drawn as the game\'s (S26: Gameface draws no title)', () => {
    const s = setup();
    s.keep();
    const [list, refresh] = rowOf(s.p.host).children;
    const tipOf = () => doc.body.children.find(c => c.classList.contains('TradeCenterMaster_tip'));
    s.tick(120000);
    refresh.fire('mouseenter');
    assert.ok(refresh.classList.contains('hover'));
    assert.ok(!list.classList.contains('hover'), 'only the hovered button');
    assert.ok(refresh.querySelector('.Button_icon').classList.contains('hover'));
    const tip = tipOf();
    assert.ok(tip, 'on the page');
    assert.equal(tip.querySelector('.Tooltip_label').textContent, 'Refreshed 2 min ago', 'worked out as the mouse comes');
    assert.ok(tip.querySelector('.Tooltip_root') && tip.querySelector('.Tooltip_bg') && tip.querySelector('.Tooltip_border'));
    assert.equal(tip.style.display, '');
    assert.equal(tip.style.left, '160px', 'its right edge on the button edge: centred, it ran off the screen (S26)');
    assert.equal(tip.style.top, '400px');
    refresh.fire('mouseleave');
    assert.ok(!refresh.classList.contains('hover'));
    assert.equal(tip.style.display, 'none');
    list.fire('mouseenter');
    assert.ok(list.classList.contains('hover'));
    assert.equal(tip.style.display, 'none', 'no result yet: no tooltip');
    list.fire('mouseleave');
    list.click();
    s.engine.send({ req: 'R1', phase: 'done', results: [{ key: 'animal_7', status: 'refused', kind: 'market', detail: 'price' }] });
    s.flush();
    list.fire('mouseenter');
    assert.equal(tip.style.display, '');
    assert.equal(tip.querySelector('.Tooltip_label').textContent, 'market: price');
    assert.equal(doc.body.children.filter(c => c.classList.contains('TradeCenterMaster_tip')).length, 1, 'one tooltip');
    s.flush();
    assert.equal(tip.style.display, 'none', `hidden after ${TIP_MS} ms, as the game's: a closed panel sends no mouseleave`);
    list.fire('mouseleave');
});

test('a tooltip shown again is not hidden by the last one\'s timer', () => {
    const s = setup();
    s.keep();
    const [, refresh] = rowOf(s.p.host).children;
    refresh.fire('mouseenter');
    const tip = doc.body.children.find(c => c.classList.contains('TradeCenterMaster_tip'));
    refresh.fire('mouseleave');
    refresh.fire('mouseenter');
    s.runFirstTimer();
    assert.equal(tip.style.display, '', 'the first timer is stale');
    s.flush();
    assert.equal(tip.style.display, 'none');
});

test('the row waits for the Quick trade value: copied before it came, the badge had no price (S26)', () => {
    const s = setup();
    const pill = s.p.host.querySelector('.ButtonWithValue_buttonValue');
    pill.parentNode.removeChild(pill);
    s.keep();
    assert.equal(rowOf(s.p.host), undefined, 'not yet');
    s.p.host.querySelector('.ButtonWithValue_buttonInfo').appendChild(pill);
    s.keep();
    const r = rowOf(s.p.host);
    assert.ok(r);
    assert.ok(r.children[0].querySelector('.StatItem_value'), 'the copy has the value');
});

test('greyed out while the game greys out its own Send to Trading (S26: an infant)', () => {
    const s = setup();
    s.p.send.classList.add('disabled');
    s.keep();
    const [list, refresh] = rowOf(s.p.host).children;
    assert.ok(list.classList.contains('disabled'));
    assert.ok(!refresh.classList.contains('disabled'), 'Refresh prices stays');
    list.click();
    assert.equal(s.engine.runs.length, 0);
    s.p.send.classList.remove('disabled');
    s.keep();
    assert.ok(!list.classList.contains('disabled'), 'and back when the game lets it trade');
    assert.equal(base({ tradeOff: true }).disabled, true);
    assert.equal(base({ tradeOff: true }).refreshDisabled, false);
});

test('Send to Trading is the game button, never the row button with the same icon', () => {
    const s = setup({ listings: entries(3) });
    s.p.host.removeChild(s.p.send);
    s.keep();
    s.keep();
    const [list] = rowOf(s.p.host).children;
    assert.ok(list.classList.contains('disabled'), 'a price of 0');
    s.book.replace('Warthog_Common', entries(8));
    s.flush();
    s.keep();
    assert.ok(!list.classList.contains('disabled'), 'its own grey look is not the game grey look');
});

test('Listed, then the game listed view, then Cancel Trade: the button reads Quick List again (S26 follow-up b)', () => {
    const s = setup();
    s.keep();
    const label = () => rowOf(s.p.host).children[0].querySelector('.Button_label').textContent;
    rowOf(s.p.host).children[0].click();
    // the game shows its listed view: no actions container (Trade Price, Cancel Trade)
    s.q.keep(el(ROOT));
    s.engine.send({ req: 'R1', phase: 'done', results: [{ key: 'animal_7', status: 'listed' }] });
    s.flush();
    s.q.keep(el(ROOT));
    s.flush();
    // Cancel Trade: the storage view back
    s.keep();
    assert.equal(label(), LABEL);
    assert.equal(rowOf(s.p.host).children[0].title, '');
});

test('the listed view never seen, the row taken apart meanwhile: Quick List again all the same (Lilith on #19)', () => {
    const s = setup();
    s.keep();
    rowOf(s.p.host).children[0].click();
    s.engine.send({ req: 'R1', phase: 'done', results: [{ key: 'animal_7', status: 'listed' }] });
    s.flush();
    unmount(s.p.root);
    const p2 = panel();
    s.q.keep(p2.root);
    s.flush();
    assert.equal(rowOf(p2.host).children[0].querySelector('.Button_label').textContent, LABEL);
});

test('the listed view as a panel without trade actions: the same', () => {
    const s = setup();
    s.keep();
    const label = () => rowOf(s.p.host).children[0].querySelector('.Button_label').textContent;
    rowOf(s.p.host).children[0].click();
    s.engine.send({ req: 'R1', phase: 'done', results: [{ key: 'animal_7', status: 'listed' }] });
    s.flush();
    assert.equal(label(), 'Listed', 'until the game shows its listed view');
    const quick = s.p.host.children[0];
    s.p.host.removeChild(quick);
    s.keep();
    assert.equal(rowOf(s.p.host).style.display, 'none');
    s.p.host.insertBefore(quick, s.p.host.firstChild);
    s.keep();
    assert.equal(label(), LABEL);
});

test('the buttons back after the rename Connecting, with no hook call: the row shows again on the next look (S26e)', () => {
    const s = setup();
    s.keep();
    const r = rowOf(s.p.host);
    const quick = s.p.host.children[0];
    // the game draws Connecting in place of its buttons: a hook call sees it
    s.p.host.removeChild(quick);
    s.keep();
    assert.equal(r.style.display, 'none');
    // its buttons back, and no hook call
    s.p.host.insertBefore(quick, s.p.host.firstChild);
    assert.equal(r.style.display, 'none', 'until the next look');
    s.look();
    assert.equal(r.style.display, '');
    assert.equal(s.p.host.lastChild, r);
});

test('the Quick trade confirm in place of the buttons, with no hook call: the row hides on the next look, and shows after (S26e)', () => {
    const s = setup();
    s.keep();
    const r = rowOf(s.p.host);
    const buttons = s.p.host.children.filter(c => c !== r);
    for (const b of buttons) s.p.host.removeChild(b);
    // AnimalMarketTradeOptions: the price, Confirm and the round X; no button with a value
    const confirm = el('InnerPanel_root AnimalMarketTradeOptions_root', '', [
        el('StatItem_root AnimalMarketTradeOptions_price', '$397.52'), el('Button_root flex white', 'Confirm'), el('Button_root round negative'),
    ]);
    s.p.host.insertBefore(confirm, s.p.host.firstChild);
    assert.equal(r.style.display, '', 'until the next look');
    s.look();
    assert.equal(r.style.display, 'none');
    // X: the buttons back
    s.p.host.removeChild(confirm);
    for (const b of buttons.reverse()) s.p.host.insertBefore(b, s.p.host.firstChild);
    s.look();
    assert.equal(r.style.display, '');
    assert.equal(s.p.host.lastChild, r);
});

test('the first hook call lands while the buttons are away; they come back with no hook call: the row on the next look (Lilith on #22)', () => {
    const s = setup();
    const quick = s.p.host.children[0];
    s.p.host.removeChild(quick);
    s.keep();
    assert.equal(rowOf(s.p.host), undefined, 'no row while the game shows no trade actions');
    s.p.host.insertBefore(quick, s.p.host.firstChild);
    s.look();
    assert.ok(rowOf(s.p.host), `the row after the next look (looks due: ${s.looks.length})`);
    assert.equal(rowOf(s.p.host).style.display, '');
});

test('the looks stop once the panel goes (S26e)', () => {
    const s = setup();
    s.keep();
    s.keep();
    assert.equal(s.looks.length, 1, 'one look due while the panel is open, however often the hook runs');
    s.look();
    assert.equal(s.looks.length, 1, 'and the next');
    // the unmount as the game's preact does it: the actions container is a component (FDiv), whose base leaves the
    // panel (preact.js:711, AnimalStorageInfoPanel.js:127), the row and the buttons with it
    s.p.root.removeChild(s.p.host);
    s.look();
    assert.equal(s.looks.length, 0, 'none once the panel went');
});

test('a hook call that throws ends the looks too, so none outlive E8 switching the hook off (Lilith on #22)', () => {
    const s = setup();
    s.keep();
    // a passing fault: it throws on the hook path once, and the looks after it would run clean
    let fault = true;
    const all = s.p.host.querySelectorAll.bind(s.p.host);
    s.p.host.querySelectorAll = sel => {
        if (fault && sel === '.Button_root') throw new Error('passing');
        return all(sel);
    };
    assert.throws(() => s.q.keep(s.p.root), /passing/, 'the throw still goes to E8, which counts it');
    fault = false;
    s.look();
    s.look();
    assert.equal(s.looks.length, 0, 'no looks after it');
});

test('a look that throws is reported once and ends the looks (Old Man on #22)', () => {
    const s = setup();
    s.keep();
    // a throw after the next look is already scheduled: Send to Trading's search (gameTradeOff) comes after it
    const all = s.p.host.querySelectorAll.bind(s.p.host);
    s.p.host.querySelectorAll = sel => {
        if (sel === '.Button_root') throw new Error('boom');
        return all(sel);
    };
    s.look();
    const warns = () => s.reports.filter(r => r[1] === 'warn' && /stopped looking/.test(r[2]));
    assert.equal(warns().length, 1);
    assert.match(warns()[0][2], /boom/);
    s.look();
    s.look();
    assert.equal(s.looks.length, 0, 'no look after it');
    assert.throws(() => s.q.keep(s.p.root), /boom/, 'the hook call still throws to E8, which counts it');
    assert.equal(s.looks.length, 0, 'and schedules no look');
    assert.equal(warns().length, 1, 'reported once');
});

test('another animal at a refused animal key: Quick List, not Refused; the refused animal back: Refused (follow-up i)', () => {
    const s = setup();
    s.keep();
    const label = () => rowOf(s.p.host).children[0].querySelector('.Button_label').textContent;
    rowOf(s.p.host).children[0].click();
    s.engine.send({ req: 'R1', phase: 'done', results: [{ key: 'animal_7', status: 'refused', kind: 'market', detail: 'price' }] });
    s.flush();
    s.keep();
    assert.equal(label(), 'Refused');
    // the game rebuilt its list: another animal sits at animal_7, still the selected key (S26e: animal_39), no hook call
    Object.assign(s.data, row('animal_7', { [`${STORE}/list/animal_7/name`]: 'Tinashe', [`${STORE}/list/animal_7/ratings`]: 'Gold' }));
    s.look();
    assert.equal(label(), LABEL, 'the next look redraws for the other animal');
    assert.equal(rowOf(s.p.host).children[0].title, '');
    Object.assign(s.data, row('animal_7'));
    s.keep();
    assert.equal(label(), 'Refused', 'the refusal is still true of its own animal');
});

test('a click while the row still shows the last animal at the same key: it redraws first and lists nothing (Kitten on #23)', () => {
    const s = setup();
    s.keep();
    // the game rebuilt its list: another animal at animal_7, before any look or hook call
    Object.assign(s.data, row('animal_7', { [`${STORE}/list/animal_7/name`]: 'Tinashe', [`${STORE}/list/animal_7/ratings`]: 'Gold' }));
    rowOf(s.p.host).children[0].click();
    assert.equal(s.engine.runs.length, 0, 'nothing listed on that click');
    assert.ok(s.reports.some(r => r[2] === 'Quick List animal_7: the click redrew first (the row showed another animal at animal_7)'));
    rowOf(s.p.host).children[0].click();
    assert.equal(s.engine.runs.length, 1, 'the next click lists the animal shown');
    assert.equal(s.engine.runs[0].items[0].print, fingerprint(s.read, 'animal_7'));
});

test('Refused stays after the panel redraws; Listed stays while the storage view never left', () => {
    const s = setup();
    s.keep();
    const label = () => rowOf(s.p.host).children[0].querySelector('.Button_label').textContent;
    rowOf(s.p.host).children[0].click();
    s.q.keep(el(ROOT));
    s.engine.send({ req: 'R1', phase: 'done', results: [{ key: 'animal_7', status: 'refused', kind: 'market', detail: 'price' }] });
    s.flush();
    s.keep();
    assert.equal(label(), 'Refused', 'a refusal is still true');
    rowOf(s.p.host).children[0].click();
    s.engine.send({ req: 'R2', phase: 'done', results: [{ key: 'animal_7', status: 'listed' }] });
    s.flush();
    s.keep();
    assert.equal(label(), 'Listed');
});

test('no row in the rehome-only view; none in a panel without its actions', () => {
    const s = setup({ trade: false });
    s.keep();
    assert.equal(rowOf(s.p.host), undefined);
    assert.equal(s.q.ui(), null);
    s.q.keep(el(ROOT));
    assert.equal(s.q.ui(), null);
});

test('greyed out at a price of 0, with Refresh prices beside it; a refresh fixes it', async () => {
    const s = setup({ listings: entries(3) });
    s.keep();
    const [list, refresh] = rowOf(s.p.host).children;
    assert.ok(list.classList.contains('disabled'));
    assert.ok(list.querySelector('.Button_label').classList.contains('disabled'), 'the class on its parts too, as the game marks them');
    assert.ok(!list.querySelector('.TradeCenterMaster_dot').classList.contains('disabled'));
    assert.equal(list.querySelector('.StatItem_value').textContent, '0');
    assert.ok(!refresh.classList.contains('disabled'));
    list.click();
    assert.equal(s.engine.runs.length, 0, 'a disabled button lists nothing');
    refresh.click();
    assert.deepEqual(s.market.refreshes, ['Warthog_Common']);
    s.book.replace('Warthog_Common', entries(8));
    await s.settle();
    assert.ok(!list.classList.contains('disabled'));
});

test('a refresh from anywhere (another page, Market Insights) shows: the book changed', () => {
    const s = setup({ listings: entries(3) });
    s.keep();
    const [list] = rowOf(s.p.host).children;
    assert.equal(list.querySelector('.StatItem_value').textContent, '0');
    s.book.replace('Warthog_Common', entries(8, 2000));
    s.flush();
    assert.equal(list.querySelector('.StatItem_value').textContent, priceText(s.q.model().price));
    assert.ok(s.q.model().price > 0);
    assert.ok(!list.classList.contains('disabled'));
});

test('Quick List lists the selected animal with the defaults: the job', () => {
    const s = setup();
    s.keep();
    const [list] = rowOf(s.p.host).children;
    const price = s.q.model().price;
    list.click();
    assert.equal(s.engine.runs.length, 1);
    assert.deepEqual(s.engine.runs[0], {
        mode: 'list',
        items: [{ key: 'animal_7', print: fingerprint(s.read, 'animal_7'), price, hours: 'max' }],
        opts: { onRefused: undefined },
    });
    assert.equal(list.querySelector('.Button_label').textContent, WORKING);
    assert.ok(list.classList.contains('disabled'), 'from the click on: no second run');
    list.click();
    assert.equal(s.engine.runs.length, 1);
});

test('the job follows the settings: Duration, If refused, the price rule', () => {
    const s = setup({ settings: { duration: 'default', ifRefused: 'release', priceRule: 'fixed', fixedPrice: 12345 } });
    s.keep();
    rowOf(s.p.host).children[0].click();
    assert.deepEqual(s.engine.runs[0].opts, { onRefused: 'release' });
    assert.equal(s.engine.runs[0].items[0].hours, 'default');
    assert.equal(s.engine.runs[0].items[0].price, 12345);
    s.set('fixedPrice', 2000);
    s.flush();
    assert.equal(rowOf(s.p.host).children[0].querySelector('.StatItem_value').textContent, '2,000', 'a setting\'s change shows');
});

test('the run\'s states: only its own req; working, then the result; a refused start', () => {
    const s = setup();
    s.keep();
    const [list] = rowOf(s.p.host).children;
    const label = () => list.querySelector('.Button_label').textContent;
    list.click();
    s.engine.send({ req: 'R9', phase: 'done', results: [{ status: 'listed' }] });
    s.flush();
    assert.equal(label(), WORKING, 'another run\'s state');
    s.engine.send({ req: 'R1', phase: 'running', results: [] });
    s.flush();
    assert.equal(label(), WORKING);
    assert.ok(list.classList.contains('disabled'));
    s.engine.send({ req: 'R1', phase: 'done', results: [{ key: 'animal_7', status: 'refused', kind: 'market', detail: 'price' }] });
    s.flush();
    assert.equal(label(), 'Refused');
    assert.equal(list.title, 'market: price');
    assert.ok(!list.classList.contains('disabled'));
    list.click();
    s.engine.send({ req: 'R2', phase: 'done', refused: true, message: 'a run is going', results: [] });
    s.flush();
    assert.equal(label(), 'Refused');
    assert.equal(list.title, 'a run is going');
    list.click();
    s.engine.send({ req: 'R3', phase: 'done', results: [{ key: 'animal_7', status: 'listed' }] });
    s.flush();
    assert.equal(label(), 'Listed');
    assert.equal(list.title, '');
    list.click();
    s.engine.send({ req: 'R4', phase: 'done', results: [{ key: 'animal_7', status: 'listed', capped: 'max', price: 9000, detail: "held to the game's max" }] });
    s.flush();
    assert.equal(label(), 'Listed');
    assert.equal(list.title, "held to the game's max", 'why the listed price is not the badge: the engine says it (Kitten on #17; S26)');
});


test('another desk\'s run greys it out; its result is not this button\'s', () => {
    const s = setup();
    s.keep();
    const [list, refresh] = rowOf(s.p.host).children;
    s.engine.send({ req: 'Rdesk_1', phase: 'running', results: [] });
    s.flush();
    assert.ok(list.classList.contains('disabled'));
    assert.ok(refresh.classList.contains('disabled'));
    assert.equal(list.querySelector('.Button_label').textContent, LABEL);
    s.engine.send({ req: 'Rdesk_1', phase: 'done', results: [{ status: 'listed' }] });
    s.flush();
    assert.ok(!list.classList.contains('disabled'));
    assert.equal(list.querySelector('.Button_label').textContent, LABEL);
});

test('the result belongs to the animal it listed: another selection shows Quick List again', () => {
    const s = setup();
    s.keep();
    const [list] = rowOf(s.p.host).children;
    list.click();
    s.engine.send({ req: 'R1', phase: 'done', results: [{ status: 'listed' }] });
    s.flush();
    assert.equal(list.querySelector('.Button_label').textContent, 'Listed');
    s.data[`${STORE}/selectedAnimalIDs`] = ['animal_8'];
    s.keep();
    assert.equal(list.querySelector('.Button_label').textContent, LABEL);
    s.data[`${STORE}/selectedAnimalIDs`] = ['animal_7', 'animal_8'];
    s.keep();
    assert.ok(list.classList.contains('disabled'), 'several selected: nothing to list');
    list.click();
    assert.equal(s.engine.runs.length, 1);
});

test('a click lists only the animal the row shows: a selection not yet redrawn is shown, not listed (Old Man on #17)', () => {
    const s = setup();
    s.keep();
    const [list] = rowOf(s.p.host).children;
    const before = list.querySelector('.StatItem_value').textContent;
    s.data[`${STORE}/selectedAnimalIDs`] = ['animal_8'];
    s.data[`${STORE}/list/animal_8/genetics/size/value`] = 0.9;
    list.click();
    assert.equal(s.engine.runs.length, 0);
    assert.notEqual(list.querySelector('.StatItem_value').textContent, before, 'the new animal\'s price shows');
    assert.deepEqual(s.reports, [['TradeCenterMaster', 'info', 'Quick List animal_8: the click redrew first (the row showed animal_7)']], 'logged, not a silence (Kitten on #21)');
    list.click();
    assert.equal(s.engine.runs.length, 1);
    assert.equal(s.engine.runs[0].items[0].key, 'animal_8');
});

test('the game\'s price limits arriving after the selection redraw the badge (Lilith on #17)', () => {
    const s = setup({ settings: { priceRule: 'fixed', fixedPrice: 9000 } });
    s.keep();
    const value = () => rowOf(s.p.host).children[0].querySelector('.StatItem_value').textContent;
    assert.equal(value(), '9,000');
    s.data['animalTradeListingData/tradePriceMin'] = 9500;
    s.keep();
    assert.equal(value(), '9,500', 'the minimum alone');
    delete s.data['animalTradeListingData/tradePriceMin'];
    s.keep();
    assert.equal(value(), '9,000');
    s.data['animalTradeListingData/tradePriceMax'] = 5000;
    s.keep();
    assert.equal(value(), '5,000', 'the maximum alone');
});

test('the job sends the rule\'s price, not one held to limits that may be the last animal\'s (Kitten on #17)', () => {
    const s = setup({ settings: { priceRule: 'fixed', fixedPrice: 9000 } });
    // the game still holds the previous animal's lower maximum when the click comes
    s.data['animalTradeListingData/tradePriceMax'] = 5000;
    s.keep();
    const [list] = rowOf(s.p.host).children;
    assert.equal(list.querySelector('.StatItem_value').textContent, '5,000', 'the badge shows the limits as read');
    list.click();
    assert.equal(s.engine.runs[0].items[0].price, 9000, 'the engine holds it to the limits it reads for this row');
});

test('each click logs the badge, the price sent and the limits read, to the BEAST log (S26d a0)', () => {
    const s = setup({ settings: { priceRule: 'fixed', fixedPrice: 9000 } });
    s.data['animalTradeListingData/tradePriceMax'] = 5000;
    s.keep();
    rowOf(s.p.host).children[0].click();
    assert.deepEqual(s.reports, [['TradeCenterMaster', 'info', 'Quick List animal_7 (R1): badge 5000, sent 9000, limits - to 5000']]);
    rowOf(s.p.host).children[0].click();
    assert.equal(s.reports.length, 1, 'no run, no line');
});

test('clickLine: numbers as they are; a missing one as "-"', () => {
    assert.equal(clickLine('animal_3', { price: 4100, ask: 1000000, limits: { min: 100, max: 4100 } }, 'R7'),
        'Quick List animal_3 (R7): badge 4100, sent 1000000, limits 100 to 4100');
    assert.equal(clickLine('animal_3', { price: 0, ask: 0, limits: {} }, 'R8'), 'Quick List animal_3 (R8): badge 0, sent 0, limits - to -');
    assert.equal(redrawLine('animal_7', 'animal_8'), 'Quick List animal_7: the click redrew first (the row showed animal_8)');
    assert.deepEqual(base({ limits: { max: 500 } }).limits, { max: 500 }, 'the model keeps the limits it used');
    assert.deepEqual(base({ limits: undefined }).limits, {});
});

test('during a refresh both are greyed out; a refresh needs an animal', () => {
    const s = setup();
    s.keep();
    const [list, refresh] = rowOf(s.p.host).children;
    s.market.going = true;
    s.q.render();
    assert.ok(list.classList.contains('disabled'));
    assert.ok(refresh.classList.contains('disabled'));
    refresh.click();
    assert.equal(s.market.refreshes.length, 0);
    s.market.going = false;
    s.data[`${STORE}/selectedAnimalIDs`] = [];
    s.keep();
    refresh.click();
    assert.equal(s.market.refreshes.length, 0);
});

test('offline (not an online Franchise): greyed out; the engine is asked at most once a minute', async () => {
    const s = setup();
    s.engine.helloAnswer = { online: false };
    s.keep();
    await s.settle();
    const [list] = rowOf(s.p.host).children;
    assert.ok(list.classList.contains('disabled'));
    assert.equal(s.engine.hellos, 1);
    s.keep();
    s.tick(HELLO_MS - 1);
    s.keep();
    assert.equal(s.engine.hellos, 1);
    s.engine.helloAnswer = { online: true };
    s.tick(1);
    s.keep();
    await s.settle();
    assert.equal(s.engine.hellos, 2);
    assert.ok(!list.classList.contains('disabled'));
    s.engine.helloAnswer = null;
    s.tick(HELLO_MS);
    s.keep();
    await s.settle();
    assert.ok(!list.classList.contains('disabled'), 'no answer is not offline');
});

test("the magnifier opens Market Insights on the row's animal (spec 5.1; T11)", () => {
    const s = setup();
    s.keep();
    const lens = rowOf(s.p.host).children[2];
    assert.ok(lens.classList.contains('TradeCenterMaster_lensButton'));
    assert.equal(lens.title, 'Market Insights');
    lens.click();
    assert.deepEqual(s.opened, ['animal_7']);
});
