// TCM's toolbar (js/mods/tcm/toolbar.js; spec 2.1; UI list items 2-4): Sales Desk, Trades Desk, Market Insights, in
// that order, copies of the header's own round button, on the Storage tab before the location toggle and on the
// Trading tab at the header's right end; put back after the game's redraws; hover is the game's class; a click opens.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createToolbar, KINDS, MARKET_ROOT, STORAGE_ROOT, TOOLS_CLASS, BUTTON_CLASS, TRADES_BUTTON_CLASS, INSIGHTS_BUTTON_CLASS,
    STORAGE_TRIES, TAB_LIST, TRADE_ROOT,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/toolbar.js';

// a DOM stand-in: classes, children, one-class queries, cloneNode, listeners
class El {
    constructor(cls = '', children = []) {
        this.classList = {
            set: new Set(String(cls).split(/\s+/).filter(Boolean)),
            contains(c) { return this.set.has(c); },
            add(c) { this.set.add(c); },
            remove(c) { this.set.delete(c); },
        };
        this.style = {};
        this.children = [];
        this.parentNode = null;
        this.listeners = {};
        this.title = '';
        for (const c of children) this.appendChild(c);
    }
    get className() { return [...this.classList.set].join(' '); }
    set className(v) { this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get firstChild() { return this.children[0] || null; }
    get firstElementChild() { return this.children[0] || null; }
    get lastChild() { return this.children[this.children.length - 1] || null; }
    appendChild(c) { return this.insertBefore(c, null); }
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
    querySelectorAll(sel) {
        assert.match(sel, /^\.[\w-]+$/, `one class: ${sel}`);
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
        const c = new El(this.className);
        c.style = { ...this.style };
        if (deep) for (const k of this.children) c.appendChild(k.cloneNode(true));
        return c;
    }
    getBoundingClientRect() { return { left: 500, top: 60, width: 40, height: 40 }; }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    fire(type) { for (const fn of this.listeners[type] || []) fn(); }
}

// the game's round button, as Button.js draws it: its parts carry its modifiers
const gameButton = (mods, extra = '') => new El(`Button_root ${mods} ${extra}`, [
    new El(`Button_bg ${mods} ${extra}`), new El(`ButtonOutline_root ${mods}`), new El(`Button_icon ${mods} ${extra}`),
]);

// the Storage tab's header (AnimalMarketStorage.js): its filters with Reset filters, and its right side
function storage() {
    const reset = gameButton('round40 white roundInputIconOutsideTop', 'disabled');
    const filters = new El('AnimalMarketStorage_headerFilters', [new El('Icon_root'), new El('InputField_root'), reset]);
    const toggle = new El('ToggleSwitch_root AnimalMarketStorage_geneticsToggle');
    const right = new El('AnimalMarketStorage_rightSideHeader', [toggle, new El('CapacityBar_root')]);
    const root = new El(`${STORAGE_ROOT}`, [new El('AnimalMarketStorage_contentRoot', [new El('AnimalMarketStorage_header', [new El('SpecialHeaderBackground_root'), filters, right])])]);
    return { root, right, toggle, reset };
}

// the Trading tab's header (AnimalMarketMarket.js): its filters with the heart, the lock and Reset filters; no right side
function market() {
    const filters = new El('AnimalMarketMarket_headerFilters', [
        new El('Icon_root'), gameButton('autoWidth white altProgress'), gameButton('white round'), gameButton('white round'),
        gameButton('round40 white roundInputIconOutsideTop', 'toggled'),
    ]);
    const header = new El('AnimalMarketMarket_header', [new El('SpecialHeaderBackground_root'), filters]);
    const root = new El(`${MARKET_ROOT} hidden`, [header]);
    return { root, header };
}

function setup() {
    const timers = [];
    const doc = { createElement: () => new El(), body: new El('body'), querySelector: () => null };
    const tb = createToolbar({ doc, setTimeout: (fn, ms) => timers.push({ fn, ms }) });
    const opened = [];
    const all = root => {
        tb.keep(root, KINDS.insights, () => opened.push('insights'));
        tb.keep(root, KINDS.trades, () => opened.push('trades'));
        tb.keep(root, KINDS.sales, () => opened.push('sales'));
    };
    return { doc, tb, opened, all, timers };
}

const order = group => group.children.map(b => [BUTTON_CLASS, TRADES_BUTTON_CLASS, INSIGHTS_BUTTON_CLASS].find(c => b.classList.contains(c)));

test('Storage: Sales Desk, Trades Desk, Market Insights, first in the header\'s right side, before the location toggle', () => {
    const s = setup();
    const st = storage();
    s.all(st.root);
    s.all(st.root);
    const group = st.right.firstChild;
    assert.ok(group.classList.contains(TOOLS_CLASS));
    assert.equal(st.right.children[1], st.toggle, 'the location toggle right after');
    assert.deepEqual(order(group), [BUTTON_CLASS, TRADES_BUTTON_CLASS, INSIGHTS_BUTTON_CLASS], 'in order, whatever order the hooks ran in; once each');
});

test('Trading: the same three at the header\'s right end', () => {
    const s = setup();
    const m = market();
    s.all(m.root);
    const group = m.header.lastChild;
    assert.ok(group.classList.contains(TOOLS_CLASS));
    assert.deepEqual(order(group), [BUTTON_CLASS, TRADES_BUTTON_CLASS, INSIGHTS_BUTTON_CLASS]);
});

test('each button is a copy of the header\'s own Reset filters button, its states cleared, with its own icon and name', () => {
    const s = setup();
    const st = storage();
    s.all(st.root);
    const [sales, trades, insights] = st.right.firstChild.children;
    for (const b of [sales, trades, insights]) {
        assert.ok(b.classList.contains('Button_root') && b.classList.contains('round40') && b.classList.contains('white'), 'the game\'s white round button');
        for (const part of [b, ...b.children]) assert.ok(!part.classList.contains('disabled'), 'the template\'s disabled state cleared');
    }
    assert.equal(sales.querySelector('.Button_icon').style.backgroundImage, `url(/${KINDS.sales.icon})`);
    assert.equal(trades.querySelector('.Button_icon').style.backgroundImage, `url(/${KINDS.trades.icon})`);
    assert.equal(insights.querySelector('.Button_icon').style.backgroundImage, `url(/${KINDS.insights.icon})`);
    assert.deepEqual([sales.title, trades.title, insights.title], ['Sales Desk', 'Trades Desk', 'Market Insights']);
    assert.ok(!st.reset.querySelector('.Button_icon').style.backgroundImage, 'the game\'s own button untouched');
    const m = market();
    s.all(m.root);
    for (const b of m.header.lastChild.children) {
        assert.ok(b.classList.contains('round40'), 'Trading: the Reset filters button too, not the heart or the lock');
        for (const part of [b, ...b.children]) assert.ok(!part.classList.contains('toggled'), 'its toggled state cleared');
    }
});

test('the game\'s redraw: a group moved off its place goes back; a dropped button is built again in its place', () => {
    const s = setup();
    const st = storage();
    s.all(st.root);
    const group = st.right.firstChild;
    st.right.appendChild(group);
    group.removeChild(group.children[1]);
    s.tb.keep(st.root, KINDS.sales, () => {});
    assert.equal(st.right.firstChild, group, 'back before the toggle');
    s.tb.keep(st.root, KINDS.trades, () => {});
    assert.deepEqual(order(group), [BUTTON_CLASS, TRADES_BUTTON_CLASS, INSIGHTS_BUTTON_CLASS], 'the Trades Desk\'s back between');
    st.right.removeChild(group);
    s.all(st.root);
    assert.deepEqual(order(st.right.firstChild), [BUTTON_CLASS, TRADES_BUTTON_CLASS, INSIGHTS_BUTTON_CLASS], 'a group gone: built again');
    const m = market();
    s.all(m.root);
    const mg = m.header.lastChild;
    m.header.appendChild(new El('TagsItem_root AnimalMarketMarket_filterTag'));
    s.tb.keep(m.root, KINDS.sales, () => {});
    assert.equal(m.header.lastChild, mg, 'Trading: back at the end, after a tag the game added');
});

test('Storage: the game\'s differ removing the group on an update puts back the same group, its buttons and their hover (Lilith on #32)', () => {
    const s = setup();
    const st = storage();
    s.all(st.root);
    const group = st.right.firstChild;
    const buttons = [...group.children];
    buttons[0].fire('mouseenter');
    st.right.removeChild(group);    // preact.js:333-334: a foreign first child removed whole
    s.all(st.root);
    assert.equal(st.right.firstChild, group, 'the same group, first again');
    assert.deepEqual(group.children, buttons, 'the same three buttons, not copies');
    assert.ok(buttons[0].classList.contains('hover'), 'the button under the pointer keeps its hover');
    buttons[1].fire('click');
    assert.deepEqual(s.opened, ['trades'], 'its listeners kept');
});

test('no header or no template yet: nothing built, nothing thrown', () => {
    const s = setup();
    assert.equal(s.tb.keep(new El('Other_root'), KINDS.sales, () => {}), false);
    assert.equal(s.tb.keep(new El(STORAGE_ROOT), KINDS.sales, () => {}), false);
    const st = storage();
    st.reset.parentNode.removeChild(st.reset);
    assert.equal(s.tb.keep(st.root, KINDS.sales, () => {}), false, 'no Reset filters drawn yet');
    assert.equal(st.right.firstChild.children.length, 0);
});

test('hover: the game\'s hover class on the button and its parts, and the game\'s tooltip with its name; a click opens and clears them', () => {
    const s = setup();
    const st = storage();
    s.all(st.root);
    const trades = st.right.firstChild.children[1];
    trades.fire('mouseenter');
    for (const part of [trades, ...trades.children]) assert.ok(part.classList.contains('hover'));
    const tip = s.doc.body.children[0];
    assert.ok(tip, 'the tooltip on the page');
    assert.equal(tip.querySelector('.Tooltip_label').textContent, 'Trades Desk');
    assert.ok(tip.querySelector('.Tooltip_root'), 'the game\'s tooltip classes');
    trades.fire('click');
    assert.deepEqual(s.opened, ['trades']);
    for (const part of [trades, ...trades.children]) assert.ok(!part.classList.contains('hover'), 'the page covers it: no mouseleave comes');
    assert.equal(tip.style.display, 'none');
    st.right.firstChild.children[0].fire('click');
    st.right.firstChild.children[2].fire('click');
    assert.deepEqual(s.opened, ['trades', 'sales', 'insights']);
});

test('a page opened from the Trading tab: the Storage tab clicked first, as a player does; the page once its list shows', () => {
    const timers = [];
    const sent = [];
    const tabLabel = new El('Tab_label');
    const tabs = new El(TAB_LIST, [new El('Tab_root', [new El('Tab_label')]), new El('Tab_root', [new El('ButtonBehaviour', [tabLabel])])]);
    const storageRoot = new El(`${STORAGE_ROOT} hidden`);
    const trade = new El(TRADE_ROOT, [new El('HUBSubMenu_tabs', [tabs]), storageRoot]);
    const body = new El('body', [trade]);
    const doc = { createElement: () => new El(), body, querySelector: sel => body.querySelector(sel) };
    const tb = createToolbar({ doc, setTimeout: fn => timers.push(fn), mouse: (el, type) => sent.push([el, type]) });
    const m = market();
    const opened = [];
    tb.keep(m.root, KINDS.sales, () => opened.push('sales'));
    m.header.lastChild.children[0].fire('click');
    assert.deepEqual(sent.map(([el, type]) => [el === tabLabel, type]), [[true, 'mousedown'], [true, 'click']],
        'the press, then the click, on the Storage tab\'s innermost element, so it bubbles through its button');
    assert.deepEqual(opened, [], 'not yet: the Storage list is still hidden');
    timers.shift()();
    assert.deepEqual(opened, []);
    storageRoot.classList.remove('hidden');
    timers.shift()();
    assert.deepEqual(opened, ['sales'], 'opened once the Storage list shows');
    assert.equal(timers.length, 0, 'and it stops looking');
    // the Storage list never shows: nothing opens after STORAGE_TRIES looks (an empty page is the bug this fixes); a
    // click while it waits waits with it
    storageRoot.classList.add('hidden');
    m.header.lastChild.children[0].fire('click');
    m.header.lastChild.children[0].fire('click');
    assert.equal(sent.length, 4, 'the second click while waiting sends nothing');
    for (let i = 0; i < STORAGE_TRIES; i += 1) timers.shift()();
    assert.deepEqual(opened, ['sales'], 'no empty page');
    assert.equal(timers.length, 0, 'bounded');
    storageRoot.classList.remove('hidden');
    m.header.lastChild.children[0].fire('click');
    timers.shift()();
    assert.deepEqual(opened, ['sales', 'sales'], 'the next click works again');
});

test('on the Storage tab, or with no tab list found, a button opens its page at once', () => {
    const s = setup();
    const st = storage();
    s.all(st.root);
    st.right.firstChild.children[0].fire('click');
    assert.deepEqual(s.opened, ['sales']);
    const m = market();
    s.all(m.root);
    m.header.lastChild.children[1].fire('click');
    assert.deepEqual(s.opened, ['sales', 'trades'], 'no mouse and no tab list: straight to the page');
});

test('a page opened from the Trading tab puts the player back on Trading when it closes (owner: back where you were)', () => {
    const timers = [];
    const sent = [];
    const tradingLabel = new El('Tab_label');
    const storageLabel = new El('Tab_label');
    const tabs = new El(TAB_LIST, [new El('Tab_root', [tradingLabel]), new El('Tab_root', [storageLabel])]);
    const storageRoot = new El(`${STORAGE_ROOT}`);
    const trade = new El(TRADE_ROOT, [new El('HUBSubMenu_tabs', [tabs]), storageRoot]);
    const body = new El('body', [trade]);
    const doc = { createElement: () => new El(), body, querySelector: sel => body.querySelector(sel) };
    const tb = createToolbar({ doc, setTimeout: fn => timers.push(fn), mouse: (el, type) => sent.push([el, type]) });
    const m = market();
    tb.keep(m.root, KINDS.sales, () => tb.shown());     // the page's onShow, which BEAST runs on every show
    const toTab = () => sent.filter(([, type]) => type === 'click').map(([el]) => (el === tradingLabel ? 'trading' : 'storage'));
    m.header.lastChild.children[0].fire('click');
    timers.shift()();
    assert.deepEqual(toTab(), ['storage']);
    tb.back('another');
    assert.deepEqual(toTab(), ['storage'], 'another page took its place: still on Storage, back later');
    tb.back('x');
    assert.deepEqual(toTab(), ['storage', 'trading'], 'closed: back to Trading, pressed and clicked');
    tb.back('x');
    assert.deepEqual(toTab(), ['storage', 'trading'], 'once only');
    m.header.lastChild.children[0].fire('click');
    timers.shift()();
    tb.back('closed');
    tb.back('esc');
    assert.deepEqual(toTab(), ['storage', 'trading', 'storage'], 'the trade centre closed: nothing, and nothing later');
    const st = storage();
    tb.keep(st.root, KINDS.sales, () => tb.shown());
    st.right.firstChild.children[0].fire('click');
    tb.back('esc');
    assert.deepEqual(toTab(), ['storage', 'trading', 'storage'], 'opened from Storage: it stays on Storage');
    // another mod's page takes the place of a page opened from Trading, then closes: TCM never hears of it, so the
    // trip is still set. The next TCM page opened another way drops it (the Old Man on #35)
    m.header.lastChild.children[0].fire('click');
    timers.shift()();
    tb.back('another');
    st.right.firstChild.children[0].fire('click');
    tb.back('x');
    assert.deepEqual(toTab(), ['storage', 'trading', 'storage', 'storage'], 'opened from Storage after a stale trip: stays');
    m.header.lastChild.children[0].fire('click');
    timers.shift()();
    tb.back('another');
    tb.shown();                                         // Quick List's magnifier: a show with no toolbar click
    tb.back('x');
    assert.deepEqual(toTab(), ['storage', 'trading', 'storage', 'storage', 'storage'], 'the magnifier: stays');
    m.header.lastChild.children[0].fire('click');
    timers.shift()();
    tb.back('esc');
    assert.deepEqual(toTab().slice(-2), ['storage', 'trading'], 'the Trading path still goes back');
});

test('each page\'s header icon (its declaration in the Lua database) is its toolbar button\'s icon (UI list item 25)', async () => {
    const { readFileSync } = await import('node:fs');
    const lua = readFileSync(new URL('../pack/TradeCenterMaster/Main/database.tradecentermasterluadatabase.lua', import.meta.url), 'utf8');
    const icons = Object.fromEntries([...lua.matchAll(/name = "(\w+)", title = "[^"]*", icon = "([^"]+)"/g)].map(m => [m[1], m[2]]));
    assert.deepEqual(icons, { SalesDesk: KINDS.sales.icon, TradesDesk: KINDS.trades.icon, MarketInsights: KINDS.insights.icon });
});

