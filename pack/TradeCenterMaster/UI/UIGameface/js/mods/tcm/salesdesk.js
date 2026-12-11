// Trade Center Master: the Sales Desk page (spec 3.1-3.7, 2.1; release 1 plan T8). A BEAST page (E1) opened from the
// first of TCM's buttons in the Storage and Trading tabs' headers (toolbar.js). BEAST draws the frame: the
// icon and title "TCM Sales Desk", the gear (its settings page) and the X; Esc closes the desk only.
//
// Body: on the left the species in storage with their sellable and Quick trade only counts; in the middle the
// filters (Sex, Age, Fertility, Rating, Genes with presets, Show; Tick all shown, Untick shown, Reset, More filters,
// the shown count) and the table (spec 3.5); on the right the ticked count and, at the bottom, Check storage and Read
// storage again as icon buttons with tooltips, and the actions (T9, deskactions.js): the tabs List on market, Quick
// trade, Quick release and Quick rehome; for a listing the price rule, Duration and If refused, opening on the global
// defaults (spec 5.2); List N, which leaves out a price of 0; the quick tabs' prices before the run. Every action is
// one click, as the spec says (spec 3.6; agent notes: no second-click confirms).
// - Rows come from BEAST's data layer (the Storage list's rows, deskrows.js). Prices are the Recommended price from the
//   price book, which only Refresh prices fills (spec 6.8).
// - Check storage runs the engine's check job on the shown species' animals the market might take: the engine
//   selects each one and records what the game allows (spec 3.2). Its verdicts are kept by the row's key until Read
//   storage again forgets them.
// - No explanations (spec 1.3): labels, numbers and tooltips.
// No game imports at the top, so Node tests it.
import {
    activeCount, AGES, cells, CONFIDENCE_LEVELS, deskRow, filterRows, heldToCap, normalize, reset, SHOW, sortRows,
    speciesCounts, TAG_KEEP,
} from './deskrows.js';
import { MEDALS } from './animal.js';
import {
    byPlace, doneCount, eligible, listJob, moneyText, quickJob, quickSheet, quickValue, resultText,
    RULES, RUN_WORDS, TABS,
} from './deskactions.js';
import { ago, hoursOf, onRefusedOf, ruleOf } from './quicklist.js';
import { printOfValues } from './engine.js';
import { KINDS, MARKET_ROOT, STORAGE_ROOT, toolbarOf } from './toolbar.js';
import { CAP_ICON, CONFIDENCE_WORDS, createLook, wheelRows } from './look.js';
import { createRange, dragging as sliderDragging, letGo } from './slider.js';
import { REFRESH_GAP_MS } from './market.js';

export const PAGE = 'SalesDesk';
export const ICON_CHECK = 'img/icons/IconInspect.svg';
// Read storage again: not Icon_Cycle, which is Refresh prices' on the other pages (UI list item 20)
export const ICON_REREAD = 'img/icons/Icon_CircleWithArrows.svg';
// the actions' icons, the game's own (AnimalStorageInfoPanel.js: Quick trade's cash, Quick release's credits, Rehome's;
// the toolbar's Sales Desk gavel for the market); they mark the cards' values too (UI list items 30, 45)
export const ACTION_ICONS = Object.freeze({
    list: 'img/icons/IconTrade.svg', quicktrade: 'img/icons/Icon_Cash_Symbol.svg',
    release: 'img/icons/Icon_ConservationCredits.svg', rehome: 'img/icons/IconRehome.svg',
});
// the value chips' currency icons, the game's ButtonWithValue's (AnimalStorageInfoPanel.js:320-321)
export const ICON_CASH = 'img/icons/Icon_Cash.svg';
export const ICON_CC = 'img/icons/Icon_ConservationCutout.svg';
// Market Pricing's $ (the owner's mock-up: "Icon $"), its caret as the game's expand buttons (Button.js)
export const ICON_PRICING = 'img/icons/Icon_Cash_Symbol.svg';
export const ICON_EXPAND = 'img/shapes/shapes_caretfill.svg';
// the actions' words: no count (UI list item 40)
export const ACTION_WORDS = Object.freeze({ list: 'List on market', quicktrade: 'Quick trade', release: 'Quick release', rehome: 'Rehome' });
// the % a rule takes, as its setting allows (database.tradecentermasterluadatabase.lua); Fixed's highest price
const PCT_RANGE = Object.freeze({ recommended: [-50, 50], undercut: [0, 50] });
const FIXED_MAX = 1000000;
const QUICK = ['quicktrade', 'release', 'rehome'];
// the traffic light's text colours (fieldkit.css)
const LEVEL_TEXT = Object.freeze({ good: 'BEAST_good', warn: 'BEAST_warn', bad: 'BEAST_bad' });
// the price rules' words in Market Pricing (UI list item 46)
const RULE_WORDS = Object.freeze({ recommended: 'Recommended', suggested: 'Suggested', cheapest: 'Match cheapest', undercut: 'Undercut by', fixed: 'Fixed' });
export const WHEEL_ROWS = 3;       // rows a wheel step scrolls
export const REDRAW_MS = 250;      // a run's results redraw the desk at most this often
// the band's buttons, the game's (AnimalMarketMarket.js: Refresh List's icon, the round filter and reset buttons) and the
// search field's (InputField.js in search mode); the table follows the search 250 ms after the last key, as the
// game's (onSearchInputChange)
export const ICON_REFRESH_PRICES = 'img/icons/Icon_Info.svg';
export const ICON_FILTER = 'img/icons/Icon_Filter.svg';
export const ICON_RESET = 'img/icons/reset.svg';
export const ICON_TICK = 'img/icons/Icon_Tick.svg';
export const SEARCH_MS = 250;
// what Check storage leaves out: an animal listed or being moved, as the engine's check does (tcm.engine.lua). A pregnant,
// juvenile or infertile elderly one is checked: the quick actions read its verdict (S32; Kitten, Lilith on #45)
const CHECK_SKIPS = new Set(['listed', 'moving']);
const AGE_LABELS = { juvenile: 'Juvenile', young: 'Young', adult: 'Adult', elderly: 'Elderly' };
const MEDAL_LABELS = { none: 'None', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
const TAG_LABELS = ['No tag', 'Sell', 'Release', 'Move', 'Keep'];
// the table's columns, in order (spec 3.5; UI list items 8, 9, 12-15, 22): their look is look.js's; a small gap
// before the medal and after the colour morph (tcm.css)
export const COLUMNS = ['species', 'animal', 'sex', 'age', 'rating', 'genes', 'v', 'l', 'f', 'i', 'morph', 'price', 'confidence', 'state'];

// the print of the animal a desk row shows, from the row's own values, never from its slot (Kitten on #25): the desk's
// printOf in the game
export const printOfRow = r => printOfValues(r.values);

// the check job's animals: the shown species' rows a check can read (not checked yet or checked)
export function checkItems(rows, species, printOf) {
    return rows
        .filter(r => (!species || r.species === species) && !CHECK_SKIPS.has(r.block))
        .map(r => ({ rowKey: r.key, key: r.context[r.context.length - 1], print: printOf(r) }))
        .filter(it => typeof it.print === 'string' && it.print !== '');
}

// env: { document, page (BEAST page), data() -> BEAST's storage rows, priceFor(animal) -> { price, confidence, count },
//        listPrice(rule, animal) -> the rule's price, setting(key) -> TCM's setting, names: { animal, species, morph },
//        engine (tcmEngine), printOf(row) -> the print of the row's animal, report(level, text), addTip(el, text),
//        setTimeout, now(), market (tcmMarket: refresh, busy), book() -> the price book (refreshedAt), checkOnTick (a
//        tick checks the animal at once) }
export function createSalesDesk(env) {
    const doc = env.document;
    const look = createLook(doc);
    let filters = normalize(null);
    let rows = [];
    let filtersOpen = false;      // the filter pop-up
    let run = null;                 // the run going: { req, mode, rowKeys (in the order sent), total, done }
    let wellScroll = 0;             // the actions view's well, scrolled
    let pricingOpen = false;        // Market Pricing's menu (UI list item 46)
    const checkQueue = new Set();   // ticked rows waiting for their check (ticking checks an animal at once)
    let opts = { rule: { kind: 'recommended', pct: -3 }, hours: 'max', onRefused: 'leave' };
    let lastResult = '';            // the last run's results, counted
    let scroll = 0;
    let pending = false;            // rows changed while a box was being typed in
    let redrawTimer = null;
    let refreshing = null;          // Refresh prices going: { species, done, page, pages, listings, results, stop }
    let ui = null;                  // the drawn desk's parts the search redraws in place: { middle, table, shown, reset }
    // a refresh paging the Market, this desk's or another's: no run starts meanwhile, as the Trades Desk keeps them
    // apart (tradesdesk.js marketBusy; Kitten on #39)
    const marketBusy = () => !!refreshing || !!(env.market && typeof env.market.busy === 'function' && env.market.busy());
    // a box typed in, or a range dragged: redraws wait (Kitten on #24, #33)
    const typing = () => (typeof env.typing === 'function' && env.typing()) || sliderDragging();
    // Ticks and verdicts are kept by BEAST's row key, which the data layer builds from the animal's values (species,
    // name, sex, the four genes, colour morph, source; BEAST datacore.js), not the game's slot (animal_N): a rebuild,
    // which hands slots to other animals (S26e), leaves an animal its key. A rename makes a new key, so its tick and
    // verdict go (Old Man on #24). A job takes each animal's slot and print as they are when it starts
    const ticked = new Set();
    const verdicts = new Map();     // row key -> the engine's verdict

    function el(tag, cls, text) {
        const e = doc.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }

    // a choice: an option of the game's segmented toggle (BEAST_option), Rose Pink when chosen
    function chip(label, on, fn, cls = '') {
        const c = el('div', `BEAST_option TradeCenterMaster_pick${on ? ' BEAST_on TradeCenterMaster_on' : ''}${cls ? ` ${cls}` : ''}`, label);
        c.addEventListener('click', fn);
        return c;
    }

    // a command (Tick all shown, Reset, Stop): the game's white button, small
    function action(label, fn, cls = '') {
        const c = el('div', `BEAST_button BEAST_secondary TradeCenterMaster_minor TradeCenterMaster_pick${cls ? ` ${cls}` : ''}`, label);
        c.addEventListener('click', fn);
        return c;
    }

    // the game's segmented toggle around options; the game's dotted divider between a pane's groups
    function toggle(items, cls = '') {
        const t = el('div', `BEAST_toggle TradeCenterMaster_toggle${cls ? ` ${cls}` : ''}`);
        for (const i of items) t.appendChild(i);
        return t;
    }
    const divider = () => el('div', 'BEAST_divider');

    function box(value, commit, cls = '') {
        const b = el('input', `TradeCenterMaster_box BEAST_text${cls ? ` ${cls}` : ''}`);
        b.type = 'text';
        b.value = value == null ? '' : String(value);
        const go = () => commit(b.value);
        b.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.keyCode === 13) go();
        });
        // a blur commits only a changed value: a redraw for nothing would rebuild the band under the press that took
        // the box's focus, and that button's click would be lost (the Old Man on #33)
        b.addEventListener('blur', () => {
            if (b.value !== String(value == null ? '' : value)) go();
            if (pending) {
                pending = false;
                refresh();
                render();
            }
        });
        return b;
    }

    function setFilters(patch) {
        filters = normalize({ ...filters, ...patch });
        scroll = 0;
        // rows that came while a range was dragged or a box typed in are read now
        if (pending && !typing()) {
            pending = false;
            refresh();
        }
        render();
    }

    const toggleIn = (list, v) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

    // the rows from BEAST's data layer, made desk rows
    function refresh() {
        const out = [];
        for (const d of env.data()) {
            const r = deskRow(d, { verdicts, price: env.priceFor });
            if (r) {
                r.displayName = env.names.animal(r.animal.name);
                out.push(r);
            }
        }
        rows = sortRows(out);
        const keys = new Set(rows.map(r => r.key));
        for (const k of [...ticked]) if (!keys.has(k)) ticked.delete(k);
    }

    function speciesColumn() {
        const col = el('div', 'TradeCenterMaster_species');
        const all = el('div', `TradeCenterMaster_speciesRow${filters.species ? '' : ' TradeCenterMaster_on'}`);
        all.appendChild(el('div', 'TradeCenterMaster_speciesName BEAST_text BEAST_strong', 'All species'));
        all.appendChild(el('div', 'TradeCenterMaster_speciesCount BEAST_text', String(rows.filter(r => !r.block).length)));
        all.addEventListener('click', () => setFilters({ species: null }));
        col.appendChild(all);
        for (const c of speciesCounts(rows)) {
            const line = el('div', `TradeCenterMaster_speciesRow${filters.species === c.species ? ' TradeCenterMaster_on' : ''}`);
            line.appendChild(el('div', 'TradeCenterMaster_speciesName BEAST_text', env.names.species(c.species)));
            const count = el('div', 'TradeCenterMaster_speciesCount BEAST_text', c.quick > 0 ? `${c.sellable} · ${c.quick}` : String(c.sellable));
            env.addTip(count, c.quick > 0 ? `${c.sellable} sellable, ${c.quick} Quick trade only` : `${c.sellable} sellable`);
            line.appendChild(count);
            line.addEventListener('click', () => setFilters({ species: c.species }));
            col.appendChild(line);
        }
        return col;
    }

    // a group of filters in the pop-up: its label, then its options as the game's toggle
    function group(label, ...items) {
        const g = el('div', 'TradeCenterMaster_group');
        g.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', label));
        g.appendChild(toggle(items));
        return g;
    }

    // a min-max range in whole points, the game's way to pick a span (UI list items 17, 18)
    const range = (prefix, label) => createRange({
        doc, label, lo: filters[`${prefix}Min`], hi: filters[`${prefix}Max`],
        commit: (lo, hi) => setFilters({ [`${prefix}Min`]: lo, [`${prefix}Max`]: hi }),
    });

    // the filters in the pop-up: all but the name, which sits on the band
    const popupCount = f => activeCount(f).total - (f.text.trim() ? 1 : 0);
    const anyFilter = f => activeCount(f).total > 0;

    // the band above the table (UI list items 6, 20, 21, 26): Refresh prices, the search field, then the game's round
    // Filters and Reset buttons, each with its tooltip; the shown count and the tick commands at the right
    function filterBar(shown) {
        const bar = el('div', 'TradeCenterMaster_filters');
        bar.appendChild(refreshButton(shown));
        bar.appendChild(searchField());
        const n = popupCount(filters);
        bar.appendChild(iconButton(ICON_FILTER, n > 0 ? `Filters (${n} set)` : 'Filters', () => {
            filtersOpen = !filtersOpen;
            render();
        }, false, `TradeCenterMaster_pick TradeCenterMaster_filterButton${filtersOpen || n > 0 ? ' BEAST_on' : ''}`));
        // the game's Reset filters: pink while a filter is set, faded when none (AnimalMarketMarket.js:162)
        const reset = iconButton(ICON_RESET, 'Reset filters', () => {
            if (anyFilter(filters)) setFilters(resetFilters(filters));
        }, !anyFilter(filters), `TradeCenterMaster_pick TradeCenterMaster_reset${anyFilter(filters) ? ' BEAST_on' : ''}`, true);
        bar.appendChild(reset);
        bar.appendChild(el('div', 'TradeCenterMaster_grow'));
        // the shown count, and under it what is selected (UI list item 43: "selected", not "ticked")
        const counts = el('div', 'TradeCenterMaster_counts');
        const count = el('div', 'TradeCenterMaster_shown BEAST_text BEAST_soft', `${shown.length} shown`);
        counts.appendChild(count);
        counts.appendChild(el('div', 'TradeCenterMaster_selectedCount BEAST_text BEAST_strong', `${ticked.size} selected`));
        bar.appendChild(counts);
        ui = { ...(ui || {}), shown: count, reset };
        return bar;
    }

    // every filter back to its start; the species chosen stays (the left column)
    const resetFilters = f => ({ ...reset(f), species: f.species });

    // the game's search field (InputField.js in search mode, as on the Trading tab; UI list item 21): its magnifier,
    // its "Search..." prompt, its hover and focus looks, pink while it holds text, its X to clear. The table follows
    // the text SEARCH_MS after the last key (UI list item 23); only the table redraws, so the box keeps its caret
    function searchField() {
        const root = el('div', `TradeCenterMaster_searchField${filters.text ? ' TradeCenterMaster_hasText' : ''}`);
        root.appendChild(el('div', 'TradeCenterMaster_searchFill'));
        root.appendChild(el('div', 'TradeCenterMaster_searchFrame'));
        root.appendChild(el('div', 'TradeCenterMaster_searchIcon'));
        root.appendChild(el('div', 'TradeCenterMaster_searchPrompt', 'Search...'));
        const input = el('input', 'TradeCenterMaster_search');
        input.type = 'text';
        input.value = filters.text;
        input.maxLength = 40;
        root.appendChild(input);
        const clear = el('div', 'TradeCenterMaster_searchClear TradeCenterMaster_pick');
        root.appendChild(clear);
        let seq = 0;
        const mark = () => root.classList[input.value ? 'add' : 'remove']('TradeCenterMaster_hasText');
        const apply = () => {
            seq += 1;
            if (input.value === filters.text) return false;
            filters = normalize({ ...filters, text: input.value });
            scroll = 0;
            renderTable();
            return true;
        };
        const later = () => {
            mark();
            seq += 1;
            const mine = seq;
            env.setTimeout(() => {
                if (mine === seq) apply();
            }, SEARCH_MS);
        };
        input.addEventListener('input', later);
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.keyCode === 13) apply();
        });
        input.addEventListener('focus', () => root.classList.add('TradeCenterMaster_focused'));
        // leaving the box takes what it holds; a redraw only when rows came meanwhile (a blur that rebuilt the band
        // would take the click that moved the focus, the Old Man on #33)
        input.addEventListener('blur', () => {
            root.classList.remove('TradeCenterMaster_focused');
            // after the click that took the focus: a redraw now would replace the table under it (Kitten on #39); then
            // the rows that came while typing
            env.setTimeout(() => {
                apply();
                if (pending) {
                    pending = false;
                    refresh();
                    render();
                }
            }, 0);
        });
        clear.addEventListener('click', () => {
            input.value = '';
            mark();
            apply();
        });
        return root;
    }

    // the table and what follows it redrawn in place, the band kept (the search typing)
    function renderTable() {
        if (!ui || !ui.middle || !ui.table || !env.page.isShown()) {
            render();
            return;
        }
        const shown = filterRows(rows, filters);
        const t = table(shown);
        ui.middle.insertBefore(t, ui.table);
        ui.middle.removeChild(ui.table);
        ui.table = t;
        if (ui.shown) ui.shown.textContent = `${shown.length} shown`;
        if (ui.reset && ui.reset.classList) {
            const on = anyFilter(filters);
            ui.reset.classList[on ? 'add' : 'remove']('BEAST_on');
            ui.reset.classList[on ? 'remove' : 'add']('BEAST_disabled');
            ui.reset.classList[on ? 'remove' : 'add']('TradeCenterMaster_disabled');
        }
    }

    // Refresh prices (UI list items 20, 26): the game's Refresh List button, its icon and words; it refreshes every
    // species shown, one after another, as the Trades Desk does; its tooltip says how old each one's prices are
    // the species shown now: the search redraws the table without the band, so the button reads them at the press and
    // its tooltip at the hover (Lilith on #39)
    const shownSpecies = () => [...new Set(filterRows(rows, filters).map(r => r.species))];
    function refreshButton(shown) {
        const busy = !!run || !env.market || !shown.length || marketBusy();
        const label = refreshing ? `Refreshing ${refreshing.done + 1} of ${refreshing.species.length}` : 'Refresh prices';
        const b = el('div', `BEAST_button BEAST_secondary TradeCenterMaster_minor TradeCenterMaster_pick TradeCenterMaster_refreshPrices${busy ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(ICON_REFRESH_PRICES));
        b.appendChild(el('div', 'TradeCenterMaster_buttonLabel', label));
        env.addTip(b, () => refreshTip(shownSpecies()));
        b.addEventListener('click', () => {
            const species = shownSpecies();
            if (!run && env.market && species.length && !marketBusy()) refreshPrices(species);
        });
        return b;
    }

    function refreshTip(species) {
        const book = typeof env.book === 'function' ? env.book() : null;
        const now = typeof env.now === 'function' ? env.now() : 0;
        const age = sp => {
            const at = book && typeof book.refreshedAt === 'function' ? book.refreshedAt(sp) : undefined;
            return typeof at === 'number' ? ago(now - at) : 'not refreshed';
        };
        if (!species.length) return 'Refresh prices: no species shown';
        if (species.length > 6) {
            const never = species.filter(sp => age(sp) === 'not refreshed').length;
            return `Refresh prices for the ${species.length} species shown${never ? `; ${never} not refreshed yet` : ''}`;
        }
        return species.map(sp => `${env.names.species(sp)}: ${age(sp)}`).join(' · ');
    }

    async function refreshPrices(species) {
        if (refreshing || run || !env.market || !species.length) return;
        // done: the species now (its index); page, pages, listings: its progress; results: the species done; stop: Stop
        // pressed, ending it after the species now (UI list item 33)
        refreshing = { species, done: 0, page: 0, pages: 0, listings: 0, results: [], stop: false };
        render();
        const failed = [];
        for (let i = 0; i < species.length && !refreshing.stop; i += 1) {
            if (i > 0) await new Promise(res => env.setTimeout(res, REFRESH_GAP_MS));
            if (refreshing.stop) break;
            Object.assign(refreshing, { done: i, page: 0, pages: 0, listings: 0 });
            if (!typing()) render();
            let r;
            try {
                r = await env.market.refresh(species[i], p => {
                    if (!refreshing || !p) return;
                    Object.assign(refreshing, { page: p.page, pages: p.pages, listings: p.listings });
                    if (!typing()) renderPanel();
                });
            } catch (e) {
                r = { complete: false, reason: String((e && e.message) || e) };
            }
            const ok = !!(r && r.complete);
            refreshing.results.push({ species: species[i], ok, listings: ok ? Number(r.listings) || 0 : 0, reason: ok ? '' : (r && r.reason) || 'failed' });
            if (!ok) failed.push(`${env.names.species(species[i])}: ${(r && r.reason) || 'failed'}`);
        }
        const stopped = refreshing.stop && refreshing.results.length < species.length ? refreshing.results.length : null;
        refreshing = null;
        // the selected animals' checks that waited for the Market
        startChecks();
        const parts = [];
        if (stopped !== null) parts.push(`Refresh stopped after ${stopped} of ${species.length} species`);
        if (failed.length) parts.push(`Not refreshed: ${failed.join(', ')}`);
        lastResult = parts.join('; ');
        env.report('info', `Sales Desk: Refresh prices, ${species.length} species${stopped !== null ? `, stopped after ${stopped}` : ''}${failed.length ? `; ${failed.join(', ')}` : ''}`);
        refresh();
        if (typing()) pending = true;
        else render();
    }

    // the panel while Refresh prices runs (UI list item 33; the owner's mock-up): the species now with its pages, the
    // species count, each species done with its listings (or "not refreshed", why in a tooltip), the one now with its
    // listings so far, the ones still to come; Stop ends it after the species now. The actions come back when it ends
    function refreshView(p) {
        const R = refreshing;
        const n = R.species.length;
        const name = sp => env.names.species(sp);
        const line = (left, right, cls = '', icon = null) => {
            const l = el('div', `TradeCenterMaster_refreshLine${cls ? ` ${cls}` : ''}`);
            if (icon) l.appendChild(look.icon(icon, 'TradeCenterMaster_refreshIcon'));
            l.appendChild(el('div', 'TradeCenterMaster_refreshName BEAST_text', left));
            l.appendChild(el('div', 'TradeCenterMaster_refreshValue BEAST_text', right));
            return l;
        };
        const bar = frac => {
            const b = el('div', 'TradeCenterMaster_refreshBar');
            const f = el('div', 'TradeCenterMaster_refreshFill');
            f.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
            b.appendChild(f);
            return b;
        };
        p.appendChild(el('div', 'TradeCenterMaster_paneHeading BEAST_title', 'Refreshing prices'));
        p.appendChild(line(name(R.species[R.done]), R.pages ? `page ${R.page} of ${R.pages}` : 'starting', 'BEAST_strong'));
        p.appendChild(bar(R.pages ? R.page / R.pages : 0));
        p.appendChild(line('Species', `${R.done + 1} of ${n}`));
        p.appendChild(bar(R.done / n));
        const list = el('div', 'TradeCenterMaster_refreshList');
        for (const d of R.results) {
            const l = line(name(d.species), d.ok ? `${d.listings} listings` : 'not refreshed', d.ok ? '' : 'BEAST_soft', d.ok ? ICON_TICK : null);
            if (!d.ok) env.addTip(l, d.reason);
            list.appendChild(l);
        }
        list.appendChild(line(name(R.species[R.done]), `${R.listings} so far`, 'BEAST_strong', ICON_REFRESH_PRICES));
        const rest = R.species.slice(R.done + 1).map(name);
        if (rest.length) {
            list.appendChild(line(rest.length <= 2 ? rest.join(', ') : `${rest[0]}, ${rest[1]} and ${rest.length - 2} more`, 'waiting', 'BEAST_soft'));
        }
        p.appendChild(list);
        p.appendChild(el('div', 'TradeCenterMaster_grow'));
        const strip = el('div', 'TradeCenterMaster_paneStrip');
        strip.appendChild(action(R.stop ? 'Stopping after this species' : 'Stop', () => {
            if (refreshing) {
                refreshing.stop = true;
                renderPanel();
            }
        }, 'TradeCenterMaster_refreshStop'));
        p.appendChild(strip);
    }

    // the pop-up under Filters (UI list items 17, 18, 27, 28): the game's filter pop-up frame (FiltersPopup.js): its
    // green header with the filter icon, "Filters" and an X; the filters in a well (InnerPanel's background); a footer
    // strip with Reset Filters and Apply. The layout inside is the owner's: one filter a row, toggles and ranges, Genes
    // first. A pick changes the table at once, as the game's; Apply only closes (owner: "a placebo")
    function filterPopup() {
        const pop = el('div', 'TradeCenterMaster_filterPopup');
        const head = el('div', 'TradeCenterMaster_popupHead');
        head.appendChild(look.icon(ICON_FILTER, 'TradeCenterMaster_popupIcon'));
        head.appendChild(el('div', 'TradeCenterMaster_popupTitle', 'Filters'));
        const close = () => {
            filtersOpen = false;
            render();
        };
        const x = el('div', 'BEAST_round TradeCenterMaster_pick TradeCenterMaster_popupClose');
        x.appendChild(el('div', 'BEAST_icon BEAST_iconClose'));
        x.addEventListener('click', close);
        head.appendChild(x);
        pop.appendChild(head);
        const well = el('div', 'TradeCenterMaster_popupWell');
        well.appendChild(el('div', 'TradeCenterMaster_popupWellBg'));
        const inside = el('div', 'TradeCenterMaster_popupInside');
        const grid = el('div', 'TradeCenterMaster_popupGroups');
        grid.appendChild(group('Sex', ...['any', 'male', 'female'].map(v => chip(v === 'any' ? 'Any' : v === 'male' ? 'Male' : 'Female',
            filters.sex === v, () => setFilters({ sex: v })))));
        grid.appendChild(group('Age', ...AGES.map(a => chip(AGE_LABELS[a], filters.ages.includes(a), () => setFilters({ ages: toggleIn(filters.ages, a) })))));
        grid.appendChild(group('Fertility', ...['any', 'yes', 'no'].map(v => chip(v === 'any' ? 'Any' : v === 'yes' ? 'Fertile' : 'Infertile',
            filters.fertile === v, () => setFilters({ fertile: v })))));
        grid.appendChild(group('Genetic rating', ...MEDALS.map(m => chip(MEDAL_LABELS[m], filters.medals.includes(m), () => setFilters({ medals: toggleIn(filters.medals, m) })))));
        grid.appendChild(group('Show', ...Object.entries(SHOW).map(([k, label]) => chip(label, filters.show === k, () => setFilters({ show: k })))));
        grid.appendChild(group('Pregnant', ...['any', 'hide', 'only'].map(v => chip(v === 'any' ? 'Any' : v === 'hide' ? 'Hide' : 'Only',
            filters.pregnant === v, () => setFilters({ pregnant: v })))));
        grid.appendChild(group('Storage tag', ...TAG_LABELS.map((t, i) => chip(t, filters.tags.includes(i), () => setFilters({ tags: toggleIn(filters.tags, i) })))));
        inside.appendChild(grid);
        inside.appendChild(divider());
        const genes = el('div', 'TradeCenterMaster_popupRanges');
        genes.appendChild(range('gene', 'Genes'));
        genes.appendChild(range('v', 'Vitality'));
        genes.appendChild(range('l', 'Longevity'));
        genes.appendChild(range('f', 'Fertility'));
        genes.appendChild(range('i', 'Immunity'));
        inside.appendChild(genes);
        inside.appendChild(divider());
        const rest = el('div', 'TradeCenterMaster_popupGroups');
        const best = el('div', 'TradeCenterMaster_group');
        best.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', 'Past the best'));
        best.appendChild(box(filters.keepBest || '', v => setFilters({ keepBest: v }), 'TradeCenterMaster_small'));
        env.addTip(best, 'Sellable animals past the best N of each species and sex');
        rest.appendChild(best);
        const price = el('div', 'TradeCenterMaster_group');
        // the filter reads the Market's Recommended price, not the Price column, which follows Market Pricing (item 53):
        // under Fixed every row shows the one price, so a filter on it would keep all or none (Kitten and Lilith on #50)
        price.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', 'Recommended price'));
        env.addTip(price, 'The Market\'s Recommended price, before Market Pricing');
        const prices = el('div', 'TradeCenterMaster_sideLine');
        prices.appendChild(box(filters.priceMin || '', v => setFilters({ priceMin: String(v).replace(/,/g, '') }), 'TradeCenterMaster_mid'));
        prices.appendChild(el('div', 'TradeCenterMaster_dash BEAST_text', '–'));
        prices.appendChild(box(filters.priceMax || '', v => setFilters({ priceMax: String(v).replace(/,/g, '') }), 'TradeCenterMaster_mid'));
        price.appendChild(prices);
        rest.appendChild(price);
        inside.appendChild(rest);
        well.appendChild(inside);
        pop.appendChild(well);
        const foot = el('div', 'TradeCenterMaster_popupFoot');
        // the pop-up's Reset clears its own filters and keeps the name, as the game's (OnFilterMenuClear)
        const clearAll = el('div', 'BEAST_button BEAST_secondary TradeCenterMaster_pick TradeCenterMaster_popupReset');
        clearAll.appendChild(look.icon(ICON_RESET));
        clearAll.appendChild(el('div', 'TradeCenterMaster_buttonLabel', 'Reset Filters'));
        clearAll.addEventListener('click', () => setFilters({ ...resetFilters(filters), text: filters.text }));
        foot.appendChild(clearAll);
        const apply = el('div', 'BEAST_button TradeCenterMaster_pick TradeCenterMaster_popupApply');
        apply.appendChild(look.icon(ICON_TICK));
        apply.appendChild(el('div', 'TradeCenterMaster_buttonLabel', 'Apply'));
        apply.addEventListener('click', close);
        foot.appendChild(apply);
        pop.appendChild(foot);
        return pop;
    }

    // the table (spec 3.5): the game's checkbox, then the columns in the game's look (look.js); the sorted column
    // tinted pink, as the game's (the desk's order: sellable first, then genes)
    // a row a tick can take: any some action can (not on the market, not moving); each action's button counts the
    // ones it takes (critique F2). Tick all leaves the Keep tag alone unless the player filtered to it, as before
    const pickable = r => r.block !== 'listed' && r.block !== 'moving';
    const canTick = list => list.filter(r => pickable(r) && !(r.tag === TAG_KEEP && !filters.tags.includes(TAG_KEEP)));

    // each line: its tick box outside the row's pill, as the game's Storage list (UI list item 24); the heading's box
    // ticks every shown row that can be ticked, or unticks the shown ones when they all are (Tick all shown and
    // Untick shown, as the game's select-all box, ManagementListHeadingContainer.js)
    function table(shown) {
        const t = el('div', 'TradeCenterMaster_table');
        const can = canTick(shown);
        const allOn = can.length > 0 && can.every(r => ticked.has(r.key));
        const headLine = el('div', 'TradeCenterMaster_line TradeCenterMaster_headLine');
        const headTick = look.tickBox(allOn, 'TradeCenterMaster_headTick TradeCenterMaster_pick');
        env.addTip(headTick, allOn ? 'Deselect shown' : 'Select all shown');
        headTick.addEventListener('click', () => {
            // the shown rows as they are when pressed: the search redraws the table in place
            const now = filterRows(rows, filters);
            const able = canTick(now);
            if (able.length && able.every(r => ticked.has(r.key))) for (const r of now) ticked.delete(r.key);
            else {
                for (const r of able) ticked.add(r.key);
                ensureChecked(able);
            }
            render();
        });
        headLine.appendChild(headTick);
        const head = el('div', 'BEAST_tableHead TradeCenterMaster_head');
        for (const k of COLUMNS) {
            const { cell, tip } = look.headCell(k, k === 'genes' ? 'BEAST_sorted' : '');
            if (tip) env.addTip(cell, tip);
            head.appendChild(cell);
        }
        headLine.appendChild(head);
        t.appendChild(headLine);
        // the viewport clips, the content scrolls in it: Gameface scrolls an overflow: hidden box by scrollTop
        // (PZ2QoL's scroll areas, d9e56bf; S27c: without min-height 0 the box grew and nothing scrolled)
        const vp = el('div', 'TradeCenterMaster_viewport');
        const content = el('div', 'TradeCenterMaster_content');
        vp.appendChild(content);
        for (const r of shown) {
            // the Price column follows Market Pricing: the price the panel would list at, held to the cap (UI list item 53)
            const priced = { ...r, price: rulePriceOf(r) };
            const c = cells(priced, env.names);
            const on = ticked.has(r.key);
            const line = el('div', `TradeCenterMaster_line${on ? ' TradeCenterMaster_lineOn' : ''}`);
            line.appendChild(look.tickBox(on));
            const pill = el('div', `BEAST_row TradeCenterMaster_row${r.block ? ' TradeCenterMaster_blocked' : ''}${on ? ' BEAST_on TradeCenterMaster_ticked' : ''}`);
            for (const k of COLUMNS) {
                const cell = look.bodyCell(k, c);
                if (k === 'genes') cell.classList.add('BEAST_sorted');
                if (k === 'confidence') env.addTip(cell, `${CONFIDENCE_WORDS[r.confidence] || 'None'}: ${r.count} comparable listings`);
                if (k === 'morph' && c.morph && c.morph !== '–') env.addTip(cell, c.morph);
                // State's words in full: the column is narrow on a 98rem page (UI list item 34)
                if (k === 'state' && c.state) env.addTip(cell, c.state);
                if (k === 'price' && c.look.capped) env.addTip(cell, capTip(priced.price, r.cap));
                pill.appendChild(cell);
            }
            line.appendChild(pill);
            line.addEventListener('click', () => {
                if (ticked.has(r.key)) ticked.delete(r.key);
                else if (pickable(r)) {
                    ticked.add(r.key);
                    ensureChecked([r]);
                }
                render();
            });
            content.appendChild(line);
        }
        wheelRows(vp, WHEEL_ROWS, top => { scroll = top; });
        t.appendChild(vp);
        env.setTimeout(() => { vp.scrollTop = scroll; }, 0);
        return t;
    }

    // the game's round button with its icon (BEAST_round); the whole button at 50% when it can't be used. live: fn
    // decides at the press, for a button the search redraws in place
    function iconButton(icon, tip, fn, disabled, cls = '', live = false) {
        const b = el('div', `BEAST_round TradeCenterMaster_icon${cls ? ` ${cls}` : ''}${disabled ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(icon));
        env.addTip(b, tip);
        b.addEventListener('click', () => {
            if (live || !disabled) fn();
        });
        return b;
    }

    const tickedRows = () => rows.filter(r => ticked.has(r.key));
    const slotOf = r => r.context[r.context.length - 1];


    const nameOf = r => r.displayName ?? String(r.animal.name ?? '');
    // what an animal lists for at the price set, held to the game's cap once a check knows it (UI list item 51)
    const rulePriceOf = r => Number(env.listPrice(opts.rule, r.animal)) || 0;
    // what the panel shows a row listing at; the run sends the rule's own price, which the engine holds to the limits it
    // reads at the run (#17; Lilith and Kitten on #50)
    const listPriceOf = r => heldToCap(rulePriceOf(r), r.cap, r.floor);
    // why a price shows lower than the rule gives
    const capTip = (price, cap) => `Held to the game's cap of ${moneyText({ amount: cap, cash: false })}; the price set is ${moneyText({ amount: price, cash: false })}`;

    // ticking checks an animal at once (owner, UI list item 30: "it should just check the value as I checkmark them"):
    // a check job for the ticked rows with no verdict, queued behind a run going. Each takes about half a second (spec 3.6)
    function ensureChecked(list) {
        if (!env.checkOnTick) return;
        for (const r of list) if (!verdicts.has(r.key) && pickable(r)) checkQueue.add(r.key);
        startChecks();
    }
    function startChecks() {
        if (run || !env.engine || !checkQueue.size || marketBusy()) return;
        // the verdicts as they stand: a run's end sets them before the rows are read again
        const want = rows.filter(r => checkQueue.has(r.key) && ticked.has(r.key) && !verdicts.has(r.key));
        checkQueue.clear();
        if (!want.length) return;
        const items = want.map(r => ({ rowKey: r.key, key: slotOf(r), print: env.printOf(r) }));
        const started = env.engine.run('check', items);
        run = { req: started.req, mode: 'check', auto: true, rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
        env.report('info', `Sales Desk: checking ${items.length} selected`);
    }
    const checking = r => !verdicts.has(r.key) && (checkQueue.has(r.key) || !!(run && run.mode === 'check' && run.rowKeys.includes(r.key)));

    // a quick action for the ticked rows it takes: its count, how many still wait for their check, its total and why it
    // can't run now (the game greys its own button with a reason, AnimalStorageInfoPanel.js quickReleaseDisallowedReason)
    // waiting: animals a check is going for or queued; unchecked: animals with no verdict and no check coming (a check
    // stopped, refused or that found nothing), which only Check storage or a fresh tick can check (Lilith, Kitten on #41)
    function quickState(mode) {
        const rowsFor = tickedRows().filter(r => eligible(r, mode));
        const waiting = rowsFor.filter(checking).length;
        const unchecked = rowsFor.filter(r => !verdicts.has(r.key) && !checking(r)).length;
        const sheet = quickSheet(rowsFor, mode, nameOf);
        const plural = n => `${n} animal${n > 1 ? 's' : ''}`;
        let reason = '';
        if (!rowsFor.length) reason = 'Nothing selected that the game takes for this';
        else if (waiting) reason = `Waiting for ${plural(waiting)} to be checked`;
        else if (unchecked) reason = `${plural(unchecked)} not checked: Check storage, or deselect and select again`;
        else if (run) reason = 'Wait for the run going to end';
        else if (marketBusy()) reason = 'Wait for Refresh prices to end';
        return { n: rowsFor.length, waiting, unchecked, total: sheet.total, reason };
    }

    // one of the game's stacked action buttons (AnimalStorageInfoPanel.js onGetActionsContent): full width, its icon,
    // its words, its value at the right as the game's ButtonWithValue; faded with its reason as a tooltip
    // value: words, or { text, icon } for the game's value chip (a cream StatItem with the currency's icon)
    function actionButton(mode, label, value, reason, fn) {
        const b = el('div', `BEAST_button TradeCenterMaster_pick TradeCenterMaster_go TradeCenterMaster_go_${mode}${reason ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(ACTION_ICONS[mode], 'TradeCenterMaster_goIcon'));
        b.appendChild(el('div', 'TradeCenterMaster_buttonLabel', label));
        if (value) {
            const chip = el('div', 'TradeCenterMaster_goValue');
            if (typeof value === 'object' && value.icon) chip.appendChild(look.icon(value.icon, 'TradeCenterMaster_valueIcon'));
            chip.appendChild(el('div', 'TradeCenterMaster_valueText', typeof value === 'object' ? value.text : value));
            b.appendChild(chip);
        }
        if (reason) env.addTip(b, reason);
        b.addEventListener('click', () => {
            if (!reason) fn();
        });
        return b;
    }


    // a run's progress and Stop (spec 7.2), or the last run's result
    function runLine(p) {
        if (run) {
            const line = el('div', 'TradeCenterMaster_sideLine');
            line.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', `${RUN_WORDS[run.mode] || 'Working'} ${run.done} of ${run.total}`));
            line.appendChild(action('Stop', () => {
                if (run && env.engine) env.engine.stop();
            }));
            p.appendChild(line);
        } else if (lastResult) p.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', lastResult));
    }

    // the Bulk Actions panel (UI list items 39-41, 44-46; the owner's mock-up): a card for each selected animal with what it
    // lists for and what the quick actions pay, a click on it deselecting it; the price to list at (Market Pricing and the
    // pill under it, opening on the settings' defaults); the actions stacked, each with its total at the right, no counts;
    // Check storage and Read storage again at the foot, under Rehome. List on market lists at once: Duration and If
    // refused are the settings' (owner)
    function actionsView(p) {
        const all = tickedRows();
        p.appendChild(el('div', 'TradeCenterMaster_paneHeading BEAST_title', 'Bulk Actions'));
        // every selected animal, the wheel scrolling them as the table's (Lilith on #41)
        const vp = el('div', 'TradeCenterMaster_cards');
        const list = el('div', 'TradeCenterMaster_cardList');
        for (const r of all) list.appendChild(card(r));
        vp.appendChild(list);
        wheelRows(vp, WHEEL_ROWS, top => { wellScroll = top; });
        env.setTimeout(() => { vp.scrollTop = wellScroll; }, 0);
        p.appendChild(vp);
        p.appendChild(el('div', 'TradeCenterMaster_grow'));
        runLine(p);
        // Market Pricing and its pill in the actions' strip (UI list item 48)
        const strip = el('div', 'TradeCenterMaster_paneStrip');
        strip.appendChild(pricing());
        const job = listJob(all, listPriceOf, opts.hours, slotOf, () => 'x');
        const listN = all.filter(r => eligible(r, 'list')).length;
        const listReason = !listN ? 'Nothing selected that the market takes'
            : !job.items.length ? 'No price for them at this setting'
                : run ? (run.auto ? 'Waiting for the selected animals\' checks (Stop ends them)' : 'Wait for the run going to end')
                    : marketBusy() ? 'Wait for Refresh prices to end' : '';
        const listButton = actionButton('list', ACTION_WORDS.list,
            job.items.length ? { text: moneyText({ amount: job.total, cash: false }), icon: ICON_CC } : '', listReason, () => go('list'));
        if (!listReason && job.left) env.addTip(listButton, `${job.left} with no price left out`);
        strip.appendChild(listButton);
        for (const mode of QUICK) {
            const q = quickState(mode);
            const value = mode === 'rehome' || !q.n ? '' : q.waiting ? `checking ${q.waiting}` : q.unchecked ? `${q.unchecked} not checked`
                : { text: moneyText(q.total), icon: mode === 'quicktrade' ? ICON_CASH : ICON_CC };
            strip.appendChild(actionButton(mode, ACTION_WORDS[mode], value, q.reason, () => go(mode)));
        }
        const tools = el('div', 'TradeCenterMaster_paneTools');
        const check = el('div', `BEAST_button BEAST_secondary TradeCenterMaster_pick TradeCenterMaster_checkButton${run || marketBusy() ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        check.appendChild(look.icon(ICON_CHECK));
        check.appendChild(el('div', 'TradeCenterMaster_buttonLabel', 'Check storage'));
        env.addTip(check, 'What the game allows for each animal of the species shown');
        check.addEventListener('click', () => {
            if (!run && !marketBusy()) checkStorage();
        });
        tools.appendChild(check);
        tools.appendChild(iconButton(ICON_REREAD, 'Read storage again', readAgain, !!run || marketBusy(), 'TradeCenterMaster_rereadButton'));
        strip.appendChild(tools);
        p.appendChild(strip);
    }

    // a selected animal's card: its name, its species at the right; under them what it lists for at the price set, and
    // what Quick trade and Quick release pay (its check's verdict); a click deselects it
    function card(r) {
        const c = el('div', 'TradeCenterMaster_card TradeCenterMaster_pick');
        const top = el('div', 'TradeCenterMaster_cardTop');
        top.appendChild(el('div', 'TradeCenterMaster_cardName BEAST_text BEAST_strong', nameOf(r)));
        top.appendChild(el('div', 'TradeCenterMaster_cardSpecies BEAST_text BEAST_soft', env.names.species(r.species)));
        c.appendChild(top);
        const values = el('div', 'TradeCenterMaster_cardValues');
        const rule = eligible(r, 'list') ? rulePriceOf(r) : 0;
        const price = heldToCap(rule, r.cap, r.floor);
        // in the confidence's colour, as the table's bars (UI list item 52); the lock when the cap holds it down (item 54),
        // and then red (item 55)
        const capped = price > 0 && r.cap != null && rule > r.cap;
        const level = !(price > 0) ? null : capped ? 'bad' : CONFIDENCE_LEVELS[r.confidence];
        values.appendChild(cardValue('list', price > 0 ? moneyText({ amount: price, cash: false }) : '–', level ? LEVEL_TEXT[level] : '', capped ? capTip(rule, r.cap) : null));
        const quick = mode => (checking(r) ? 'checking…' : !r.verdict ? 'not checked' : moneyText(quickValue(r, mode)));
        values.appendChild(cardValue('quicktrade', quick('quicktrade')));
        values.appendChild(cardValue('release', quick('release')));
        c.appendChild(values);
        env.addTip(c, 'Click to deselect');
        c.addEventListener('click', () => {
            ticked.delete(r.key);
            checkQueue.delete(r.key);
            render();
        });
        return c;
    }
    function cardValue(mode, text, cls = '', capTipText = null) {
        const v = el('div', `TradeCenterMaster_cardValue TradeCenterMaster_cardValue_${mode}`);
        v.appendChild(look.icon(ACTION_ICONS[mode], 'TradeCenterMaster_cardIcon'));
        if (capTipText) {
            v.appendChild(look.icon(CAP_ICON, 'TradeCenterMaster_capIcon'));
            env.addTip(v, capTipText);
        }
        v.appendChild(el('div', `TradeCenterMaster_cardText BEAST_text BEAST_strong${cls ? ` ${cls}` : ''}`, text));
        return v;
    }

    // Market Pricing (UI list item 46): the game's drop-down (DropDown.js: an icon, the label, the value and its caret,
    // the choices in a menu under it), with the $ icon; under it a pill for the rule's figure, the checkmark icon:
    // Recommended's and Undercut by's % between − and + (the game's NumericStepper, its value typed too), Fixed's price
    // typed, N/A for Suggested and Match cheapest. Each change redraws the cards' prices and List on market's total
    function pricing() {
        const g = el('div', 'TradeCenterMaster_pricing');
        const drop = el('div', `TradeCenterMaster_control TradeCenterMaster_dropdown TradeCenterMaster_pick${pricingOpen ? ' BEAST_on' : ''}`);
        drop.appendChild(look.icon(ICON_PRICING, 'TradeCenterMaster_controlIcon'));
        drop.appendChild(el('div', 'TradeCenterMaster_controlLabel BEAST_text', 'Market Pricing'));
        drop.appendChild(el('div', 'TradeCenterMaster_controlValue BEAST_text BEAST_strong', RULE_WORDS[opts.rule.kind]));
        drop.appendChild(look.icon(ICON_EXPAND, 'TradeCenterMaster_expand'));
        drop.addEventListener('click', () => {
            pricingOpen = !pricingOpen;
            render();
        });
        g.appendChild(drop);
        if (pricingOpen) {
            const menu = el('div', 'TradeCenterMaster_menu');
            for (const def of RULES) {
                const item = el('div', `TradeCenterMaster_menuItem BEAST_text TradeCenterMaster_pick${opts.rule.kind === def.kind ? ' BEAST_on' : ''}`, RULE_WORDS[def.kind]);
                item.addEventListener('click', () => {
                    if (opts.rule.kind !== def.kind) opts.rule = ruleFor(def.kind);
                    pricingOpen = false;
                    render();
                });
                menu.appendChild(item);
            }
            g.appendChild(menu);
        }
        g.appendChild(adjuster());
        return g;
    }
    function adjuster() {
        const k = opts.rule.kind;
        const a = el('div', 'TradeCenterMaster_control TradeCenterMaster_adjust');
        a.appendChild(look.icon(ICON_TICK, 'TradeCenterMaster_controlIcon'));
        a.appendChild(el('div', 'TradeCenterMaster_controlLabel BEAST_text', k === 'undercut' ? 'Undercut by' : k === 'fixed' ? 'Price' : 'Adjust price'));
        if (PCT_RANGE[k]) {
            const pct = Number(opts.rule.pct) || 0;
            const set = n => {
                const [lo, hi] = PCT_RANGE[k];
                opts.rule = { ...opts.rule, pct: Math.max(lo, Math.min(hi, Math.round(n))) };
                render();
            };
            a.appendChild(stepButton('−', () => set(pct - 1), 'TradeCenterMaster_stepDown'));
            a.appendChild(box(`${pct}%`, v => {
                const n = Number(String(v).replace(/[^\d.-]/g, ''));
                set(Number.isFinite(n) ? n : pct);
            }, 'TradeCenterMaster_stepValue'));
            a.appendChild(stepButton('+', () => set(pct + 1), 'TradeCenterMaster_stepUp'));
        } else if (k === 'fixed') {
            a.appendChild(box(opts.rule.price || '', v => {
                const n = Number(String(v).replace(/[^\d.]/g, ''));
                opts.rule = { ...opts.rule, price: Number.isFinite(n) ? Math.max(0, Math.min(FIXED_MAX, n)) : 0 };
                render();
            }, 'TradeCenterMaster_priceBox'));
            a.appendChild(el('div', 'TradeCenterMaster_unit BEAST_text', 'CC'));
        } else a.appendChild(el('div', 'TradeCenterMaster_controlValue BEAST_text BEAST_soft', 'N/A'));
        return a;
    }
    // the stepper's − and +: the game's round buttons
    function stepButton(sign, fn, cls) {
        const b = el('div', `BEAST_round TradeCenterMaster_step TradeCenterMaster_pick ${cls}`, sign);
        b.addEventListener('click', fn);
        return b;
    }

    // the price a rule gives: the chosen rule as set, another at its global default
    function ruleFor(kind) {
        if (kind === opts.rule.kind) return opts.rule;
        const n = key => Number(typeof env.setting === 'function' ? env.setting(key) : 0) || 0;
        return { kind, pct: kind === 'recommended' ? n('recommendedPct') : kind === 'undercut' ? n('undercutPct') : undefined, price: kind === 'fixed' ? n('fixedPrice') : undefined };
    }

    function go(mode) {
        if (run || !env.engine || marketBusy()) return;
        const chosen = tickedRows();
        if (mode === 'list') {
            const job = listJob(chosen.filter(r => eligible(r, 'list')), rulePriceOf, opts.hours, slotOf, env.printOf);
            if (!job.items.length) return;
            const onRefused = opts.onRefused === 'leave' ? undefined : opts.onRefused;
            const started = env.engine.run('list', job.items, { onRefused });
            run = { req: started.req, mode: 'list', rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
            env.report('info', `Sales Desk: List ${job.items.length} (${opts.rule.kind}, ${opts.hours}, if refused ${opts.onRefused}); ${job.left} left out with no price`);
        } else if (TABS[mode]) {
            const job = quickJob(chosen, mode, slotOf, env.printOf);
            if (!job.items.length) return;
            const started = env.engine.run(mode, job.items);
            run = { req: started.req, mode, rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
            env.report('info', `Sales Desk: ${TABS[mode]} ${job.items.length}`);
        } else return;
        lastResult = '';
        render();
    }

    // the Bulk Actions panel, laid out as the game's right panel for a selected storage animal (AnimalStorageInfoPanel.js;
    // UI list items 11, 30, 39-46)
    function rightPanel() {
        const p = el('div', 'TradeCenterMaster_side');
        if (refreshing) refreshView(p);
        else actionsView(p);
        return p;
    }

    // the panel alone redrawn in place: a refresh's pages come often, and the table needn't follow them
    function renderPanel() {
        if (!ui || !ui.wrap || !ui.side || !env.page.isShown()) {
            render();
            return;
        }
        const p = rightPanel();
        ui.wrap.insertBefore(p, ui.side);
        ui.wrap.removeChild(ui.side);
        ui.side = p;
    }

    function render() {
        if (!env.page.isShown()) return;
        const body = env.page.body;
        while (body.firstChild) body.removeChild(body.firstChild);
        const shown = filterRows(rows, filters);
        const wrap = el('div', 'TradeCenterMaster_desk TradeCenterMaster_sales TradeCenterMaster_ledger');
        wrap.appendChild(speciesColumn());
        const middle = el('div', 'TradeCenterMaster_middle');
        middle.appendChild(filterBar(shown));
        const t = table(shown);
        middle.appendChild(t);
        ui.middle = middle;
        ui.table = t;
        if (filtersOpen) middle.appendChild(filterPopup());
        wrap.appendChild(middle);
        ui.wrap = wrap;
        ui.side = rightPanel();
        wrap.appendChild(ui.side);
        body.appendChild(wrap);
    }

    function checkStorage() {
        if (run || !env.engine || marketBusy()) return;
        const items = checkItems(rows, filters.species, env.printOf);
        if (!items.length) return;
        const started = env.engine.run('check', items);
        run = { req: started.req, mode: 'check', rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
        lastResult = '';
        env.report('info', `Sales Desk: Check storage, ${items.length} animals`);
        render();
    }

    function readAgain() {
        if (run) return;
        verdicts.clear();
        refresh();
        render();
    }

    // the engine's state: the check's verdicts as they come, and its end
    function onState(s) {
        if (!run || !s || s.req !== run.req || s.refused) {
            if (run && s && s.req === run.req && s.refused) {
                run = null;
                render();
            }
            return;
        }
        // results by their place in the job, not by key: one the engine found at another slot comes back under that slot
        // (Old Man on #26)
        for (const [rowKey, res] of byPlace(run.rowKeys, s.results)) {
            if (rowKey && res && res.verdict && typeof res.verdict === 'object') verdicts.set(rowKey, res.verdict);
        }
        run.done = doneCount(s.results);
        if (s.phase !== 'running') {
            const results = Array.isArray(s.results) ? s.results : [];
            if (run.mode === 'check') {
                env.report('info', `Sales Desk: Check storage ended (${s.phase}), ${verdicts.size} verdicts kept`);
            } else {
                lastResult = resultText(results);
                env.report('info', `Sales Desk: ${run.mode} ended (${s.phase}): ${lastResult}`);
                // what this run took is done: its ticks go
                for (const rowKey of run.rowKeys) ticked.delete(rowKey);
            }
            run = null;
            // the next ticked animals' checks, queued while this ran
            startChecks();
            redrawSoon(0);
            return;
        }
        redrawSoon(REDRAW_MS);
    }

    // a run's states come one per animal: the desk redraws at most once in REDRAW_MS for them (Kitten on #24)
    function redrawSoon(ms) {
        if (redrawTimer !== null && ms > 0) return;
        redrawTimer = env.setTimeout(() => {
            redrawTimer = null;
            if (typing()) {
                pending = true;
                return;
            }
            refresh();
            render();
        }, ms);
    }

    // the desk opens on the global defaults (spec 3.6, 5.2)
    function show() {
        if (typeof env.hideTip === 'function') env.hideTip();
        if (typeof env.setting === 'function') {
            opts = { rule: ruleOf(env.setting), hours: hoursOf(env.setting), onRefused: onRefusedOf(env.setting) || 'leave' };
        }
        refresh();
        render();
    }

    return {
        show,
        render,
        refresh,
        onState,
        // the data layer's rows changed (every 10 s while an animal is listed: its countdown). Not while a box on
        // the page is being typed in: the redraw would take its text and focus; it comes when the box is left
        // (Kitten on #24)
        onRows() {
            if (!env.page.isShown()) return;
            if (typing()) {
                pending = true;
                return;
            }
            refresh();
            render();
        },
        state: () => ({ filters, ticked: [...ticked], verdicts: new Map(verdicts), run, rows, opts, pricingOpen, lastResult }),
        // Check storage's verdict for a row key, for Market Insights' quick prices (T11)
        verdictOf: rowKey => verdicts.get(rowKey),
        go,
        setFilters,
        checkStorage,
        readAgain,
    };
}

// a tooltip under an element, on the page's own layer
export function createTips(doc) {
    let tip = null;
    const hide = () => {
        if (tip) tip.classList.remove('TradeCenterMaster_tipOn');
    };
    const addTip = function addTip(target, text) {
        target.addEventListener('mouseenter', () => {
            if (!tip) {
                tip = doc.createElement('div');
                tip.className = 'TradeCenterMaster_deskTip';
                doc.body.appendChild(tip);
            }
            tip.textContent = typeof text === 'function' ? text() : text;
            const r = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
            if (r) {
                tip.style.left = `${Math.round(r.left)}px`;
                tip.style.top = `${Math.round(r.bottom + 4)}px`;
            }
            tip.classList.add('TradeCenterMaster_tipOn');
        });
        target.addEventListener('mouseleave', hide);
        target.addEventListener('mousedown', hide);
    };
    addTip.hide = hide;
    return addTip;
}

// a box on the desk has the keyboard. The tag name's case isn't relied on: Gameface may give it in lower case
// (Lilith on #24)
export function typingIn(doc, body) {
    const active = doc.activeElement;
    for (let n = active; n; n = n.parentNode) {
        if (n === body) return String(active.tagName || '').toUpperCase() === 'INPUT';
    }
    return false;
}

// the game's text for a name or a colour morph token; the raw text when the game has none
function gameText(translate, raw) {
    const s = raw == null ? '' : String(raw);
    if (!s.startsWith('[')) return s;
    try {
        const t = translate(s);
        return typeof t === 'string' && t ? t : s;
    } catch (e) {
        return s;
    }
}

// the page's Sales Desk, once BEAST has started the mod: its verdicts for Market Insights
let currentDesk = null;
export const deskVerdict = rowKey => (currentDesk ? currentDesk.verdictOf(rowKey) : undefined);

// BEAST calls it once the script has imported (beast.js)
export async function start(mod) {
    if (!mod.pages) throw new Error('no pages on the handle (BEAST 0.1 with mod pages needed)');
    const page = mod.pages.get(PAGE);
    if (!page) throw new Error(`page ${PAGE} not declared`);
    const [{ addComponentHook }, data, { report }, Loc, species, engineMod, marketMod, pricing] = await Promise.all([
        import('/js/beast/hooks.js'), import('/js/beast/data.js'), import('/js/beast/beast.js'),
        import('/js/common/core/Localisation.js'),
        import('/js/mods/tcm/species.js'), import('/js/mods/tcm/engine.js'), import('/js/mods/tcm/market.js'), import('/js/mods/tcm/pricing.js'),
    ]);
    const { DESK_FIELDS } = await import('/js/mods/tcm/deskrows.js');
    const doc = globalThis.document;
    const addTip = createTips(doc);
    const speciesName = species.createSpeciesNames({ has: id => Loc.doesTextSymbolExist(id), translate: s => Loc.translate(s) },
        e => report('TradeCenterMaster', 'warn', `species names: ${(e && e.message) || e}`));
    const desk = createSalesDesk({
        document: doc,
        page,
        data: () => data.rows('storage').rows || [],
        priceFor: animal => {
            const book = marketMod.priceBook();
            const r = pricing.recommend(animal, book ? book.forSpecies(animal.species) : [], {});
            return { price: r.price, confidence: r.confidence, count: r.steps.count };
        },
        // the rule's price, with no limits: the engine holds it to the game's for the animal it selects
        listPrice: (rule, animal) => {
            const book = marketMod.priceBook();
            return pricing.priceBy(rule, animal, book ? book.forSpecies(animal.species) : [], {});
        },
        setting: key => (mod.settings ? mod.settings.get(key) : undefined),
        now: () => Date.now(),
        names: { animal: s => gameText(Loc.translate, s), species: speciesName, morph: s => gameText(Loc.translate, s), problem: s => gameText(Loc.translate, s) },
        engine: engineMod.tcmEngine(),
        market: marketMod.tcmMarket(),
        book: () => marketMod.priceBook(),
        checkOnTick: true,
        printOf: printOfRow,
        report: (level, text) => report('TradeCenterMaster', level, text),
        addTip,
        hideTip: addTip.hide,
        typing: () => typingIn(doc, page.body),
        setTimeout: (fn, n) => globalThis.setTimeout(fn, n),
    });
    currentDesk = desk;
    data.subscribe('storage', DESK_FIELDS, ({ complete }) => {
        if (complete) desk.onRows();
    }, 'TradeCenterMaster');
    const eng = engineMod.tcmEngine();
    if (eng) eng.onState(s => desk.onState(s));
    const toolbar = toolbarOf(doc, (fn, n) => globalThis.setTimeout(fn, n));
    page.onShow(() => {
        toolbar.shown();
        desk.show();
    });
    const book = marketMod.priceBook();
    if (book && typeof book.onChange === 'function') book.onChange(() => desk.onRows());
    page.onHide(why => {
        letGo();
        toolbar.back(why);
    });
    for (const [root, id] of [[STORAGE_ROOT, 'salesdesk'], [MARKET_ROOT, 'salesdesk_market']]) {
        addComponentHook({ mod: 'TradeCenterMaster', id, root, order: 1,
            after: el => toolbar.keep(el, KINDS.sales, () => page.show()) });
    }
    return desk;
}
