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
    activeCount, AGES, cells, CONFIDENCE_LEVELS, deskRow, filterRows, heldToCap, normalize, reset, SHOW, SHOW_TIPS, sortRows,
    speciesCounts, TAG_KEEP,
} from './deskrows.js';
import { MEDALS } from './animal.js';
import {
    byPlace, doneCount, eligible, listJob, moneyText, quickJob, quickSheet, quickValue, resultText,
    RULES, RUN_WORDS, TABS,
} from './deskactions.js';
import { ago, hoursOf, onRefusedOf, ruleOf } from './quicklist.js';
import { cc, listingsText, speciesRows } from './marketstats.js';
import { printOfValues } from './engine.js';
import { KINDS, MARKET_ROOT, STORAGE_ROOT, toolbarOf } from './toolbar.js';
import { CONFIDENCE_WORDS, createLook, wheelRows } from './look.js';
import { deskSpeciesColumn } from './specieslist.js';
import { speciesId } from './species.js';
import { createRange, dragging as sliderDragging, letGo } from './slider.js';
import { createDeskParts, createPriceRefresh, fitCell, ICON_CC, ICON_TICK, LEVEL_TEXT, NO_ENGINE, WHEEL_ROWS } from './deskparts.js';

// the parts this desk shares with the Trades Desk (deskparts.js), as this desk named them
export { ICON_CC, ICON_EXPAND, ICON_PRICING, ICON_REFRESH_PRICES, ICON_TICK, SEARCH_MS, WHEEL_ROWS } from './deskparts.js';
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
// the value chips' currency icons, the game's ButtonWithValue's (AnimalStorageInfoPanel.js:320-321); CC's is deskparts.js's
export const ICON_CASH = 'img/icons/Icon_Cash.svg';
// the actions' words: no count (UI list item 40)
export const ACTION_WORDS = Object.freeze({ list: 'List on market', quicktrade: 'Quick trade', release: 'Quick release', rehome: 'Rehome' });
const QUICK = ['quicktrade', 'release', 'rehome'];
export const REDRAW_MS = 250;      // a run's results redraw the desk at most this often
// the band's round buttons, the game's (AnimalMarketMarket.js: the round filter and reset buttons)
export const ICON_FILTER = 'img/icons/Icon_Filter.svg';
export const ICON_RESET = 'img/icons/reset.svg';
// what Check storage leaves out: an animal listed or being moved, as the engine's check does (tcm.engine.lua). A pregnant,
// juvenile or infertile elderly one is checked: the quick actions read its verdict (S32; Kitten, Lilith on #45)
const CHECK_SKIPS = new Set(['listed', 'moving']);
const AGE_LABELS = { juvenile: 'Juvenile', young: 'Young', adult: 'Adult', elderly: 'Elderly' };
const MEDAL_LABELS = { none: 'None', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
const TAG_LABELS = ['No tag', 'Sell', 'Release', 'Move', 'Keep'];
// the gene ranges' And and Or: each choice's words and tooltip
const GENE_JOIN = Object.freeze({ and: ['And', 'In all the ranges you set'], or: ['Or', 'In any range you set'] });
// the table's columns, in order (spec 3.5; UI list items 8, 9, 12-15, 22): their look is look.js's; a small gap
// before the medal and after the colour morph (tcm.css)
export const COLUMNS = ['species', 'animal', 'sex', 'age', 'rating', 'genes', 'v', 'l', 'f', 'i', 'morph', 'price', 'confidence', 'state'];
// the name columns' widths (tcm.css) and weights, their names cut to them with "…" (deskparts.js fitCell; S36b)
export const NAME_CELLS = Object.freeze({ animal: Object.freeze([9.5, 'bold']), species: Object.freeze([5.5, 'regular']) });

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
//        listPrice(rule, animal, release) -> the rule's price (release: what Quick release pays, when checked), setting(key) -> TCM's setting, names: { animal, species, morph },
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
    let speciesScroll = 0;         // the species list's place, kept across redraws
    let pending = false;            // rows changed while a box was being typed in
    let redrawTimer = null;
    let ui = null;                  // the drawn desk's parts the search redraws in place: { middle, table, shown, reset }
    // a box typed in, or a range dragged: redraws wait (Kitten on #24, #33)
    const typing = () => (typeof env.typing === 'function' && env.typing()) || sliderDragging();
    // Ticks and verdicts are kept by BEAST's row key, which the data layer builds from the animal's values (species,
    // name, sex, the four genes, colour morph, source; BEAST datacore.js), not the game's slot (animal_N): a rebuild,
    // which hands slots to other animals (S26e), leaves an animal its key. A rename makes a new key, so its tick and
    // verdict go (Old Man on #24). A job takes each animal's slot and print as they are when it starts
    const ticked = new Set();
    const verdicts = new Map();     // row key -> the engine's verdict

    // the parts both desks draw (deskparts.js); a box left reads the rows that came while it was typed in
    const parts = createDeskParts({
        doc, env, look,
        leave: () => {
            if (pending) {
                pending = false;
                refresh();
                render();
            }
        },
    });
    const { el, chip, toggle, divider, box, iconButton } = parts;
    // Refresh prices (UI list items 20, 26, 33): every species shown, one after another; its progress in the panel
    const refresher = createPriceRefresh({
        env, parts, look, who: 'Sales Desk',
        idle: () => !run,
        render: () => render(),
        renderPanel: () => renderPanel(),
        typing,
        // the selected animals' checks that waited for the Market
        ended: () => startChecks(),
        done: text => {
            lastResult = text;
            refresh();
            if (typing()) pending = true;
            else render();
        },
    });
    // a refresh paging the Market, this desk's or another's: no run starts meanwhile, as the Trades Desk keeps them
    // apart (Kitten on #39)
    const marketBusy = () => refresher.busy();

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

    // the species list, Market Insights' (specieslist.js; S35d): All species on top, then the species in storage, most
    // sellable first; each its count of sellable animals and the Quick trade only ones ("6 · 2"), told in its tooltip
    const zooIcons = () => (env.market && typeof env.market.zoopediaIcons === 'function' ? env.market.zoopediaIcons() : null);
    // under a species' name, its market's size: the listings its last Refresh prices read, as Market Insights counts them
    function marketLine(k) {
        if (!k) return { sub: 'Not refreshed', subNever: true, subTip: 'Refresh prices reads its listings' };
        return { sub: listingsText(k.count), subTip: `${listingsText(k.count)}, median ${cc(k.median)} CC, ${ago(env.now() - k.at)}` };
    }
    function speciesColumn() {
        const book = typeof env.book === 'function' ? env.book() : null;
        const known = new Map(book ? speciesRows(book).map(k => [k.species, k]) : []);
        return deskSpeciesColumn(doc, env, {
            all: { count: rows.filter(r => !r.block).length },
            items: speciesCounts(rows).map(c => ({
                species: c.species,
                count: c.quick > 0 ? `${c.sellable} · ${c.quick}` : c.sellable,
                countTip: c.quick > 0 ? `${c.sellable} sellable, ${c.quick} Quick trade only` : `${c.sellable} sellable`,
                ...marketLine(known.get(speciesId(c.species))),
            })),
            chosen: filters.species,
            pick: sp => setFilters({ species: sp }),
            names: raw => env.names.species(raw),
            id: speciesId,
            icons: zooIcons(),
            keep: { get: () => speciesScroll, set: top => { speciesScroll = top; } },
        });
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
        bar.appendChild(refresher.button(shownSpecies));
        bar.appendChild(parts.searchField(() => filters.text, text => {
            filters = normalize({ ...filters, text });
            scroll = 0;
            renderTable();
        }));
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
        const counts = parts.counts(shown.length, ticked.size);
        bar.appendChild(counts.root);
        ui = { ...(ui || {}), shown: counts.shown, reset };
        return bar;
    }

    // every filter back to its start; the species chosen stays (the left column)
    const resetFilters = f => ({ ...reset(f), species: f.species });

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

    // the species shown now, for Refresh prices (deskparts.js createPriceRefresh): the search redraws the table without
    // the band, so the button reads them at the press and its tooltip at the hover (Lilith on #39)
    const shownSpecies = () => [...new Set(filterRows(rows, filters).map(r => r.species))];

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
        grid.appendChild(group('Show', ...Object.entries(SHOW).map(([k, label]) => {
            const c = chip(label, filters.show === k, () => setFilters({ show: k }));
            if (SHOW_TIPS[k]) env.addTip(c, SHOW_TIPS[k]);
            return c;
        })));
        // Pregnant and Colormorph (the game's filter's name) share a row, so the pop-up stays within the page
        const anyHideOnly = key => ['any', 'hide', 'only'].map(v => chip(v === 'any' ? 'Any' : v === 'hide' ? 'Hide' : 'Only', filters[key] === v, () => setFilters({ [key]: v })));
        const flags = el('div', 'TradeCenterMaster_groupPair');
        flags.appendChild(group('Pregnant', ...anyHideOnly('pregnant')));
        flags.appendChild(group('Colormorph', ...anyHideOnly('morph')));
        grid.appendChild(flags);
        grid.appendChild(group('Storage tag', ...TAG_LABELS.map((t, i) => chip(t, filters.tags.includes(i), () => setFilters({ tags: toggleIn(filters.tags, i) })))));
        grid.appendChild(group('Exclude storage tag', ...TAG_LABELS.map((t, i) => chip(t, filters.notTags.includes(i), () => setFilters({ notTags: toggleIn(filters.notTags, i) })))));
        inside.appendChild(grid);
        inside.appendChild(divider());
        const genes = el('div', 'TradeCenterMaster_popupRanges');
        genes.appendChild(range('gene', 'Genes'));
        genes.appendChild(range('v', 'Vitality'));
        genes.appendChild(range('l', 'Longevity'));
        genes.appendChild(range('f', 'Fertility'));
        genes.appendChild(range('i', 'Immunity'));
        // beside them, whether an animal must be in all the ranges set or in any one (the owner)
        const join = el('div', 'TradeCenterMaster_geneJoin');
        join.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', 'Ranges'));
        join.appendChild(toggle(Object.entries(GENE_JOIN).map(([k, [label, tip]]) => {
            const c = chip(label, filters.geneJoin === k, () => setFilters({ geneJoin: k }));
            env.addTip(c, tip);
            return c;
        })));
        const ranges = el('div', 'TradeCenterMaster_popupGenes');
        ranges.appendChild(genes);
        ranges.appendChild(join);
        inside.appendChild(ranges);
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
                if (NAME_CELLS[k]) fitCell(cell, NAME_CELLS[k][0], NAME_CELLS[k][1], env.addTip);
                if (k === 'genes') cell.classList.add('BEAST_sorted');
                if (k === 'confidence') env.addTip(cell, c.look.capped ? `Held to the game's cap, so one bar; ${r.count} comparable listings`
                    : `${CONFIDENCE_WORDS[r.confidence] || 'None'}: ${r.count} comparable listings`);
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
        wheelRows(vp, WHEEL_ROWS, top => { scroll = top; }, { hide: env.hideTip });
        t.appendChild(vp);
        env.setTimeout(() => { vp.scrollTop = scroll; }, 0);
        return t;
    }

    const tickedRows = () => rows.filter(r => ticked.has(r.key));
    const slotOf = r => r.context[r.context.length - 1];


    const nameOf = r => r.displayName ?? String(r.animal.name ?? '');
    // what an animal lists for at the price set, held to the game's cap once a check knows it (UI list item 51)
    const rulePriceOf = r => Number(env.listPrice(opts.rule, r.animal, (quickValue(r, 'release') || {}).amount)) || 0;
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
        if (!env.engine) reason = NO_ENGINE;
        else if (!rowsFor.length) reason = 'Nothing selected that the game takes for this';
        else if (waiting) reason = `Waiting for ${plural(waiting)} to be checked`;
        else if (unchecked) reason = `${plural(unchecked)} not checked: Check storage, or deselect and select again`;
        else if (run) reason = 'Wait for the run going to end';
        else if (marketBusy()) reason = 'Wait for Refresh prices to end';
        return { n: rowsFor.length, waiting, unchecked, total: sheet.total, reason };
    }

    // one of the game's stacked action buttons (deskparts.js), with its action's icon
    const actionButton = (mode, label, value, reason, fn) => parts.actionButton(mode, ACTION_ICONS[mode], label, value, reason, fn);

    // a run's progress and Stop (spec 7.2), or the last run's result
    function runLine(p) {
        parts.runLine(p, run ? `${RUN_WORDS[run.mode] || 'Working'} ${run.done} of ${run.total}` : null, () => {
            if (run && env.engine) env.engine.stop();
        }, lastResult);
    }

    // the Bulk Actions panel (UI list items 39-41, 44-46; the owner's mock-up): a card for each selected animal with what it
    // lists for and what the quick actions pay, a click on it deselecting it; the price to list at (Market Pricing and the
    // pill under it, opening on the settings' defaults); the actions stacked, each with its total at the right, no counts;
    // Check storage and Read storage again at the foot, under Rehome. List on market lists at once: Duration and If
    // refused are the settings' (owner)
    function actionsView(p) {
        const all = tickedRows();
        p.appendChild(parts.heading('Bulk Actions'));
        // every selected animal, the wheel scrolling them as the table's (Lilith on #41)
        p.appendChild(parts.cardList(all.map(card), () => wellScroll, top => { wellScroll = top; }));
        p.appendChild(el('div', 'TradeCenterMaster_grow'));
        runLine(p);
        // Market Pricing and its pill in the actions' strip (UI list item 48)
        const strip = el('div', 'TradeCenterMaster_paneStrip');
        strip.appendChild(parts.pricing(pricingModel));
        const job = listJob(all, listPriceOf, opts.hours, slotOf, () => 'x');
        const listN = all.filter(r => eligible(r, 'list')).length;
        const listReason = !env.engine ? NO_ENGINE : !listN ? 'Nothing selected that the market takes'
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
        const values = [];
        const rule = eligible(r, 'list') ? rulePriceOf(r) : 0;
        const price = heldToCap(rule, r.cap, r.floor);
        // in the confidence's colour, as the table's bars (UI list item 52); the lock when the cap holds it down (item 54),
        // and then red (item 55)
        const capped = price > 0 && r.cap != null && rule > r.cap;
        const level = !(price > 0) ? null : capped ? 'bad' : CONFIDENCE_LEVELS[r.confidence];
        values.push(cardValue('list', price > 0 ? moneyText({ amount: price, cash: false }) : '–', level ? LEVEL_TEXT[level] : '', capped ? capTip(rule, r.cap) : null));
        const quick = mode => (checking(r) ? 'checking…' : !r.verdict ? 'not checked' : moneyText(quickValue(r, mode)));
        values.push(cardValue('quicktrade', quick('quicktrade')));
        values.push(cardValue('release', quick('release')));
        return parts.card(nameOf(r), env.names.species(r.species), values, () => {
            ticked.delete(r.key);
            checkQueue.delete(r.key);
            render();
        });
    }
    // a card's value with its action's icon (deskparts.js)
    const cardValue = (mode, text, cls = '', capTipText = null) => parts.cardValue(mode, ACTION_ICONS[mode], text, cls, capTipText);

    // Market Pricing and its pill (deskparts.js; UI list item 46) with this desk's five rules: each change redraws the
    // cards' prices and List on market's total; a rule picked starts on its global default
    const pricingModel = {
        rules: RULES,
        rule: () => opts.rule,
        open: () => pricingOpen,
        update(patch) {
            if (patch.rule) opts.rule = patch.rule;
            if ('open' in patch) pricingOpen = patch.open;
            render();
        },
    };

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
        if (refresher.going()) refresher.view(p);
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
                // refused: another page's run holds the engine (Market Insights checks its animal without a click). The
                // selection's own check waits in the queue, its animals still "checking…", not left with no verdict
                // and no word (Kitten on #52)
                if (run.auto) for (const k of run.rowKeys) checkQueue.add(k);
                run = null;
                render();
            } else if (!run && s && s.phase !== 'running' && checkQueue.size) {
                // another page's run has ended: the queued checks start now
                startChecks();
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
        listPrice: (rule, animal, release) => {
            const book = marketMod.priceBook();
            return pricing.priceBy(rule, animal, book ? book.forSpecies(animal.species) : [], { release });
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
