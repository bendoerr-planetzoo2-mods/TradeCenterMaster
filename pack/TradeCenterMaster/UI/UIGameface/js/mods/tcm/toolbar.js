// Trade Center Master: the toolbar buttons that open its pages (spec 2.1; UI list items 2-4). Sales Desk, Trades Desk
// and Market Insights, in that order, at the right of the Storage and Trading tabs' headers:
// - Storage: first in the header's right side (AnimalMarketStorage_rightSideHeader), before the location toggle.
// - Trading: the header has no right side, so after its filters, pushed to its right end.
// Each button is a copy of the header's own white round button (its Reset filters button, `round40 white`), as Quick
// List copies the storage panel's buttons: the game's look, sizes and colours (BEAST DESIGN.md: follow the game). Its
// hover look is the game's `hover` class; its tooltip the game's (quicklist.js buildTip).
// The game's differ keeps a mod's element at the end of a container and may drop one in the middle (BEAST hookcore.js).
// On Storage it removes the group, first in its container, on every update of the tab (preact.js:333-334, a plain
// removeChild that leaves the group whole). So the group is kept per header and the same element is put back, with its
// buttons, their listeners and their hover state; a missing button is built again.
// No game imports at the top, so Node tests it.
import { buildTip, TIP_MS } from './quicklist.js';

export const STORAGE_ROOT = 'AnimalMarketStorage_root';
export const MARKET_ROOT = 'AnimalMarketMarket_root';
export const TOOLS_CLASS = 'TradeCenterMaster_toolbar';
export const BUTTON_CLASS = 'TradeCenterMaster_deskButton';
export const TRADES_BUTTON_CLASS = 'TradeCenterMaster_tradesButton';
export const INSIGHTS_BUTTON_CLASS = 'TradeCenterMaster_insightsButton';
// the pages read the Storage list's rows (BEAST's data layer), which the game fills only once its Storage tab shows: a
// button on the Trading tab first selects that tab, as a player's click does, then opens its page once the list shows
export const TRADE_ROOT = 'AnimalMarketModule_root';
export const TAB_LIST = 'TabBar_content';       // the trade centre's tabs, in its screens' order (AnimalMarketModule.js)
export const TRADING_TAB = 0;                   // Trading, then Storage
export const STORAGE_TAB = 1;
// a page opened from the Trading tab puts the player back there when it closes, as Refresh prices puts back the tab it
// started on (owner: TCM puts you back where you were). Not when another page took its place (it closes later) or the
// trade centre itself closed. 'mod' (the page hiding itself) goes back too: no TCM code hides its own page today, and
// a path that hides one to show the player something on the Storage tab must drop the trip first (Lilith on #35)
export const BACK_ON = Object.freeze(['x', 'esc', 'mod', 'lua']);
export const STORAGE_WAIT_MS = 50;              // how often it looks for the Storage list after the tab click
export const STORAGE_TRIES = 40;                // and how many times: 2 s

// where the group goes in each tab's header: the header's filters (the template's home), the host, and first or last
export const PLACES = Object.freeze({
    [STORAGE_ROOT]: Object.freeze({ filters: 'AnimalMarketStorage_headerFilters', host: 'AnimalMarketStorage_rightSideHeader', first: true }),
    [MARKET_ROOT]: Object.freeze({ filters: 'AnimalMarketMarket_headerFilters', host: 'AnimalMarketMarket_header', first: false }),
});

// the three buttons, in their order on screen
export const KINDS = Object.freeze({
    sales: Object.freeze({ cls: BUTTON_CLASS, icon: 'img/icons/IconTrade.svg', tip: 'Sales Desk' }),
    trades: Object.freeze({ cls: TRADES_BUTTON_CLASS, icon: 'img/icons/TimeRemaining.svg', tip: 'Trades Desk' }),
    insights: Object.freeze({ cls: INSIGHTS_BUTTON_CLASS, icon: 'img/icons/Icon_AnimalMarket.svg', tip: 'Market Insights' }),
});
const ORDER = [KINDS.sales, KINDS.trades, KINDS.insights];
const TRANSIENT = ['hover', 'down', 'focused', 'disabled', 'toggled'];

function each(el, fn) {
    fn(el);
    for (const c of Array.from(el.children || [])) each(c, fn);
}

// a direct child of el with the class, or null
function child(el, cls) {
    for (const c of Array.from(el.children || [])) if (c.classList && c.classList.contains(cls)) return c;
    return null;
}

// the header's own white round button (Reset filters), or null while the header hasn't drawn it
export function template(root, place) {
    const filters = root.querySelector(`.${place.filters}`);
    if (!filters) return null;
    return Array.from(filters.querySelectorAll('.Button_root'))
        .find(b => b.classList.contains('round40') && b.classList.contains('white')) || null;
}

// a copy of the game's button with its transient states cleared and the kind's icon
export function copyButton(t, kind) {
    const b = t.cloneNode(true);
    each(b, e => { if (e.classList) for (const s of TRANSIENT) e.classList.remove(s); });
    b.classList.add(kind.cls);
    const icon = b.querySelector('.Button_icon');
    if (icon && icon.style) icon.style.backgroundImage = `url(/${kind.icon})`;
    return b;
}

// env: { doc, setTimeout, mouse(el, type) } ; one per page: the tooltip is shared by the buttons on both tabs. mouse
// sends the element a left-button mouse event that bubbles, as the game's own clicks do
export function createToolbar(env) {
    let tip = null;
    let tipSeq = 0;
    const groups = new WeakMap();   // a header's container -> its group, kept while the game removes it

    function hover(b, on) {
        each(b, e => {
            if (!e.classList) return;
            if (on) e.classList.add('hover');
            else e.classList.remove('hover');
        });
        const seq = ++tipSeq;
        if (!on) {
            if (tip) tip.root.style.display = 'none';
            return;
        }
        if (!tip) tip = buildTip(env.doc);
        tip.label.textContent = b.title || '';
        const r = b.getBoundingClientRect ? b.getBoundingClientRect() : null;
        if (r) {
            tip.root.style.left = `${r.left + r.width}px`;
            tip.root.style.top = `${r.top}px`;
        }
        tip.root.style.display = '';
        if (env.doc.body && tip.root.parentNode !== env.doc.body) env.doc.body.appendChild(tip.root);
        env.setTimeout(() => {
            if (seq === tipSeq && tip) tip.root.style.display = 'none';
        }, TIP_MS);
    }

    // one of the trade centre's tabs, pressed and clicked as the mouse does it (ButtonBehaviour.js: the press arms the
    // button, the click selects); false when it can't be found
    function clickTab(index) {
        const trade = env.doc.querySelector(`.${TRADE_ROOT}`);
        const tabs = trade && trade.querySelector(`.${TAB_LIST}`);
        let target = tabs && tabs.children ? tabs.children[index] : null;
        if (!target || typeof env.mouse !== 'function') return false;
        while (target.firstElementChild) target = target.firstElementChild;
        env.mouse(target, 'mousedown');
        env.mouse(target, 'click');
        return true;
    }

    // open a page from the Trading tab: the Storage tab first, then the page once the Storage list is no longer hidden.
    // A list that doesn't show in time opens nothing: the player is on the Storage tab, whose buttons open the page with
    // its rows; an empty page would be the bug this path fixes (Lilith, the Old Man on #33). Clicks while it waits wait
    // with it
    let waiting = false;
    let trip = false;               // a page is being opened from the Trading tab, for shown()
    let fromTrading = false;        // the page showing was opened from the Trading tab
    function openFromTrading(open) {
        if (waiting) return;
        if (!clickTab(STORAGE_TAB)) {
            open();
            return;
        }
        waiting = true;
        let tries = 0;
        const look = () => {
            const st = env.doc.querySelector(`.${STORAGE_ROOT}`);
            if (st && !st.classList.contains('hidden')) {
                waiting = false;
                trip = true;
                try {
                    open();
                } finally {
                    trip = false;
                }
            } else if (++tries >= STORAGE_TRIES) waiting = false;
            else env.setTimeout(look, STORAGE_WAIT_MS);
        };
        env.setTimeout(look, STORAGE_WAIT_MS);
    }

    // after each update of a tab's component: the group in its place, and this kind's button in it, in order
    function keep(root, kind, open) {
        const place = PLACES[[STORAGE_ROOT, MARKET_ROOT].find(c => root.classList && root.classList.contains(c))];
        if (!place) return false;
        const host = root.querySelector(`.${place.host}`);
        if (!host) return false;
        let group = child(host, TOOLS_CLASS) || groups.get(host);
        if (!group) {
            group = env.doc.createElement('div');
            group.className = TOOLS_CLASS;
        }
        groups.set(host, group);
        if (place.first ? host.firstChild !== group : host.lastChild !== group) {
            if (place.first) host.insertBefore(group, host.firstChild);
            else host.appendChild(group);
        }
        if (child(group, kind.cls)) return true;
        const t = template(root, place);
        if (!t) return false;
        const b = copyButton(t, kind);
        b.title = kind.tip;
        b.addEventListener('mouseenter', () => hover(b, true));
        b.addEventListener('mouseleave', () => hover(b, false));
        // the page covers the button, so its mouseleave never comes: the look and the tip go with the click (S27c)
        const onTrading = place === PLACES[MARKET_ROOT];
        b.addEventListener('click', () => {
            hover(b, false);
            if (onTrading) openFromTrading(open);
            else open();
        });
        const later = ORDER.slice(ORDER.indexOf(kind) + 1).map(k => child(group, k.cls)).find(Boolean) || null;
        group.insertBefore(b, later);
        return true;
    }

    // a TCM page showed (BEAST's onShow, which every way of opening it runs): it was opened from the Trading tab only
    // when the Trading path opened it. Any other open (the Storage tab's buttons, Quick List's magnifier, Lua) drops
    // the trip, so the flag always describes the page showing now (the Old Man and Kitten on #35)
    function shown() {
        fromTrading = trip;
    }

    // a page closed (BEAST's onHide reason): back to the Trading tab when the page was opened from there
    function back(why) {
        if (!fromTrading || why === 'another') return;
        fromTrading = false;
        if (BACK_ON.includes(why)) clickTab(TRADING_TAB);
    }

    return { keep, shown, back };
}

// one toolbar a document: the three pages' scripts share it
const toolbars = new WeakMap();
export function toolbarOf(doc, setTimeoutFn) {
    if (!toolbars.has(doc)) {
        const mouse = (el, type) => el.dispatchEvent(new globalThis.MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
        toolbars.set(doc, createToolbar({ doc, setTimeout: setTimeoutFn, mouse }));
    }
    return toolbars.get(doc);
}
