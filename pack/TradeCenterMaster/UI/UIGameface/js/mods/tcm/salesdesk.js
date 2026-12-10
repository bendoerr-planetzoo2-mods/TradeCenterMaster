// Trade Center Master: the Sales Desk page (spec 3.1-3.7, 2.1; release 1 plan T8). A BEAST page (E1) opened from the
// first of TCM's buttons in the Storage and Trading tabs' headers (toolbar.js). BEAST draws the frame: the
// title "Trade Center Master - Sales Desk", the gear (its settings page) and the X; Esc closes the desk only.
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
    activeCount, AGES, cells, deskRow, filterRows, normalize, reset, SHOW, sortRows, speciesCounts, tickable,
} from './deskrows.js';
import { MEDALS } from './animal.js';
import {
    buttonText, byPlace, doneCount, DURATIONS, eligible, listJob, moneyText, quickJob, quickSheet,
    quickValue, REFUSED, resultText,
    RULES, RUN_WORDS, TABS,
} from './deskactions.js';
import { hoursOf, onRefusedOf, ruleOf } from './quicklist.js';
import { printOfValues } from './engine.js';
import { KINDS, MARKET_ROOT, STORAGE_ROOT, toolbarOf } from './toolbar.js';
import { CONFIDENCE_WORDS, createLook, wheelRows } from './look.js';
import { createRange, dragging as sliderDragging, letGo } from './slider.js';

export const PAGE = 'SalesDesk';
export const ICON_CHECK = 'img/icons/IconInspect.svg';
export const ICON_REREAD = 'img/icons/Icon_Cycle.svg';
export const WHEEL_ROWS = 3;       // rows a wheel step scrolls
export const REDRAW_MS = 250;      // a run's results redraw the desk at most this often
const OWN_BLOCKS = new Set(['listed', 'moving', 'pregnant', 'juvenile', 'elderly']);
const AGE_LABELS = { juvenile: 'Juvenile', young: 'Young', adult: 'Adult', elderly: 'Elderly' };
const MEDAL_LABELS = { none: 'None', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
const TAG_LABELS = ['No tag', 'Sell', 'Release', 'Move', 'Keep'];
// the table's columns, in order (spec 3.5; UI list items 8, 9, 12-15): their look is look.js's
const COLUMNS = ['animal', 'species', 'sex', 'age', 'rating', 'genes', 'v', 'l', 'f', 'i', 'morph', 'price', 'confidence', 'state'];

// the check job's animals: the shown species' rows the market might take (not checked yet or checked)
// the print of the animal a desk row shows, from the row's own values, never from its slot (Kitten on #25): the desk's
// printOf in the game
export const printOfRow = r => printOfValues(r.values);

export function checkItems(rows, species, printOf) {
    return rows
        .filter(r => (!species || r.species === species) && !OWN_BLOCKS.has(r.block))
        .map(r => ({ rowKey: r.key, key: r.context[r.context.length - 1], print: printOf(r) }))
        .filter(it => typeof it.print === 'string' && it.print !== '');
}

// env: { document, page (BEAST page), data() -> BEAST's storage rows, priceFor(animal) -> { price, confidence, count },
//        listPrice(rule, animal) -> the rule's price, setting(key) -> TCM's setting, names: { animal, species, morph },
//        engine (tcmEngine), printOf(row) -> the print of the row's animal, report(level, text), addTip(el, text),
//        setTimeout, now() }
export function createSalesDesk(env) {
    const doc = env.document;
    const look = createLook(doc);
    let filters = normalize(null);
    let rows = [];
    let filtersOpen = false;      // the filter pop-up
    let run = null;                 // the run going: { req, mode, rowKeys (in the order sent), total, done }
    let tab = 'list';
    let opts = { rule: { kind: 'recommended', pct: -3 }, hours: 'max', onRefused: 'leave' };
    let lastResult = '';            // the last run's results, counted
    let scroll = 0;
    let pending = false;            // rows changed while a box was being typed in
    let redrawTimer = null;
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

    // the filters in the pop-up: all but Genes and the name, which sit on the band
    const popupCount = f => {
        const n = activeCount(f);
        return n.total - (f.geneMin > 0 || f.geneMax < 100 ? 1 : 0) - (f.text.trim() ? 1 : 0);
    };

    // the band above the table (UI list item 6): Filters opens the game-style pop-up, the name box, the Genes range,
    // then the shown count and the commands
    function filterBar(shown) {
        const bar = el('div', 'TradeCenterMaster_filters');
        const n = popupCount(filters);
        bar.appendChild(action(n > 0 ? `Filters (${n})` : 'Filters', () => {
            filtersOpen = !filtersOpen;
            render();
        }, `TradeCenterMaster_filterButton${filtersOpen ? ' TradeCenterMaster_open' : ''}${n > 0 ? ' TradeCenterMaster_set' : ''}`));
        const name = box(filters.text, v => setFilters({ text: v }), 'TradeCenterMaster_search');
        if (name.setAttribute) name.setAttribute('placeholder', 'Name');
        bar.appendChild(name);
        bar.appendChild(range('gene', 'Genes'));
        bar.appendChild(el('div', 'TradeCenterMaster_grow'));
        bar.appendChild(el('div', 'TradeCenterMaster_shown BEAST_text BEAST_soft', `${shown.length} shown`));
        bar.appendChild(action('Tick all shown', () => {
            for (const r of shown) if (tab === 'list' ? tickable(r, filters) : eligible(r, tab)) ticked.add(r.key);
            render();
        }));
        bar.appendChild(action('Untick shown', () => {
            for (const r of shown) ticked.delete(r.key);
            render();
        }));
        bar.appendChild(action('Reset', () => setFilters(reset(filters))));
        return bar;
    }

    // the pop-up under Filters: each filter a group of the game's toggles, pink when on; V L F I as ranges with
    // their full names (UI list item 18)
    function filterPopup() {
        const pop = el('div', 'TradeCenterMaster_filterPopup');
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
        pop.appendChild(grid);
        pop.appendChild(divider());
        const genes = el('div', 'TradeCenterMaster_popupRanges');
        genes.appendChild(range('v', 'Vitality'));
        genes.appendChild(range('l', 'Longevity'));
        genes.appendChild(range('f', 'Fertility'));
        genes.appendChild(range('i', 'Immunity'));
        pop.appendChild(genes);
        pop.appendChild(divider());
        const rest = el('div', 'TradeCenterMaster_popupGroups');
        const best = el('div', 'TradeCenterMaster_group');
        best.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', 'Past the best'));
        best.appendChild(box(filters.keepBest || '', v => setFilters({ keepBest: v }), 'TradeCenterMaster_small'));
        env.addTip(best, 'Sellable animals past the best N of each species and sex');
        rest.appendChild(best);
        const price = el('div', 'TradeCenterMaster_group');
        price.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', 'Price'));
        const prices = el('div', 'TradeCenterMaster_sideLine');
        prices.appendChild(box(filters.priceMin || '', v => setFilters({ priceMin: String(v).replace(/,/g, '') }), 'TradeCenterMaster_mid'));
        prices.appendChild(el('div', 'TradeCenterMaster_dash BEAST_text', '–'));
        prices.appendChild(box(filters.priceMax || '', v => setFilters({ priceMax: String(v).replace(/,/g, '') }), 'TradeCenterMaster_mid'));
        price.appendChild(prices);
        rest.appendChild(price);
        pop.appendChild(rest);
        return pop;
    }

    // the table (spec 3.5): the game's checkbox, then the columns in the game's look (look.js); the sorted column
    // tinted pink, as the game's (the desk's order: sellable first, then genes)
    function table(shown) {
        const t = el('div', 'TradeCenterMaster_table');
        const head = el('div', 'BEAST_tableHead TradeCenterMaster_head');
        head.appendChild(el('div', 'TradeCenterMaster_cell TradeCenterMaster_tick'));
        for (const k of COLUMNS) {
            const { cell, tip } = look.headCell(k, k === 'genes' ? 'BEAST_sorted' : '');
            if (tip) env.addTip(cell, tip);
            head.appendChild(cell);
        }
        t.appendChild(head);
        // the viewport clips, the content scrolls in it: Gameface scrolls an overflow: hidden box by scrollTop
        // (PZ2QoL's scroll areas, d9e56bf; S27c: without min-height 0 the box grew and nothing scrolled)
        const vp = el('div', 'TradeCenterMaster_viewport');
        const content = el('div', 'TradeCenterMaster_content');
        vp.appendChild(content);
        for (const r of shown) {
            const c = cells(r, env.names);
            const on = ticked.has(r.key);
            const line = el('div', `BEAST_row TradeCenterMaster_row${r.block ? ' TradeCenterMaster_blocked' : ''}${on ? ' BEAST_on TradeCenterMaster_ticked' : ''}`);
            line.appendChild(look.tickBox(on));
            for (const k of COLUMNS) {
                if (k === 'price' && tab !== 'list') {
                    // a quick tab: what the game pays (spec 3.11), known once Check storage or a run selected it
                    line.appendChild(look.bodyCell(k, { ...c, price: moneyText(quickValue(r, tab)) }));
                    continue;
                }
                const cell = look.bodyCell(k, c);
                if (k === 'genes') cell.classList.add('BEAST_sorted');
                if (k === 'confidence') env.addTip(cell, `${CONFIDENCE_WORDS[r.confidence] || 'None'}: ${r.count} comparable listings`);
                line.appendChild(cell);
            }
            line.addEventListener('click', () => {
                if (ticked.has(r.key)) ticked.delete(r.key);
                else if (eligible(r, tab)) ticked.add(r.key);
                render();
            });
            content.appendChild(line);
        }
        wheelRows(vp, WHEEL_ROWS, top => { scroll = top; });
        t.appendChild(vp);
        env.setTimeout(() => { vp.scrollTop = scroll; }, 0);
        return t;
    }

    // the game's round button with its icon (BEAST_round); the whole button at 50% when it can't be used
    function iconButton(icon, tip, fn, disabled) {
        const b = el('div', `BEAST_round TradeCenterMaster_icon${disabled ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(icon));
        env.addTip(b, tip);
        b.addEventListener('click', () => {
            if (!disabled) fn();
        });
        return b;
    }

    const tickedRows = () => rows.filter(r => ticked.has(r.key));
    const slotOf = r => r.context[r.context.length - 1];

    // a group of the pane: its label, then its options as the game's segmented toggle
    function sideGroup(label, ...items) {
        const g = el('div', 'TradeCenterMaster_sideGroup');
        if (label) g.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', label));
        g.appendChild(toggle(items));
        return g;
    }

    function listOptions(p, chosen) {
        const rules = RULES.map(r => chip(r.label, opts.rule.kind === r.kind, () => {
            opts.rule = { kind: r.kind, pct: r.kind === 'recommended' ? Number(env.setting('recommendedPct')) || 0 : r.kind === 'undercut' ? Number(env.setting('undercutPct')) || 0 : undefined, price: r.kind === 'fixed' ? Number(env.setting('fixedPrice')) || 0 : undefined };
            render();
        }));
        const g = el('div', 'TradeCenterMaster_sideGroup');
        g.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', 'Price'));
        g.appendChild(toggle(rules));
        const def = RULES.find(r => r.kind === opts.rule.kind) || {};
        if (def.pct) {
            g.appendChild(box(opts.rule.pct ?? 0, v => {
                const n = Number(String(v).replace(/[^\d.-]/g, ''));
                opts.rule = { ...opts.rule, pct: Number.isFinite(n) ? n : 0 };
                render();
            }, 'TradeCenterMaster_small'));
        }
        if (def.price) {
            g.appendChild(box(opts.rule.price || '', v => {
                const n = Number(String(v).replace(/[^\d.]/g, ''));
                opts.rule = { ...opts.rule, price: Number.isFinite(n) ? n : 0 };
                render();
            }, 'TradeCenterMaster_mid'));
        }
        p.appendChild(g);
        p.appendChild(divider());
        p.appendChild(sideGroup('Duration', ...Object.entries(DURATIONS).map(([k, label]) => chip(label, opts.hours === k, () => {
            opts.hours = k;
            render();
        }))));
        p.appendChild(divider());
        p.appendChild(sideGroup('If refused', ...Object.entries(REFUSED).map(([k, label]) => chip(label, opts.onRefused === k, () => {
            opts.onRefused = k;
            render();
        }))));
        const job = listJob(chosen, r => env.listPrice(opts.rule, r.animal), opts.hours, slotOf, () => 'x');
        p.appendChild(divider());
        p.appendChild(el('div', 'TradeCenterMaster_sideTotal BEAST_text BEAST_strong', `${job.items.length} at ${moneyText({ amount: job.total, cash: false })}`
            + (job.left ? `, ${job.left} with no price` : '')));
        return job.items.length;
    }

    function quickLines(p, chosen) {
        const sheet = quickSheet(chosen, tab, r => r.displayName ?? String(r.animal.name ?? ''));
        const list = el('div', 'TradeCenterMaster_sheet');
        for (const l of sheet.lines) {
            const line = el('div', 'TradeCenterMaster_sheetLine');
            line.appendChild(el('div', 'TradeCenterMaster_sheetName BEAST_text', l.name));
            line.appendChild(el('div', 'TradeCenterMaster_sheetValue BEAST_text BEAST_strong', moneyText(l.value)));
            list.appendChild(line);
        }
        p.appendChild(list);
        p.appendChild(divider());
        p.appendChild(el('div', 'TradeCenterMaster_sideTotal BEAST_text BEAST_strong', `Total ${moneyText(sheet.total)}${sheet.unknown ? `, ${sheet.unknown} not checked` : ''}`));
        return sheet.lines.length;
    }

    function go() {
        if (run || !env.engine) return;
        const chosen = tickedRows();
        if (tab === 'list') {
            const job = listJob(chosen, r => env.listPrice(opts.rule, r.animal), opts.hours, slotOf, env.printOf);
            if (!job.items.length) return;
            const onRefused = opts.onRefused === 'leave' ? undefined : opts.onRefused;
            const started = env.engine.run('list', job.items, { onRefused });
            run = { req: started.req, mode: 'list', rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
            env.report('info', `Sales Desk: List ${job.items.length} (${opts.rule.kind}, ${opts.hours}, if refused ${opts.onRefused}); ${job.left} left out with no price`);
        } else {
            const job = quickJob(chosen, tab, slotOf, env.printOf);
            if (!job.items.length) return;
            const started = env.engine.run(tab, job.items);
            run = { req: started.req, mode: tab, rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
            env.report('info', `Sales Desk: ${TABS[tab]} ${job.items.length}`);
        }
        lastResult = '';
        render();
    }

    // the actions pane, laid out as the game's right panel (UI list item 11): what is ticked, the action as the game's
    // segmented toggle, its options in groups split by the game's dotted divider, then at the bottom one full-width
    // button for the action with Check storage and Read storage again beside it as the game's round buttons
    // (spec 3.2), as the game puts a round button beside a wide one (Send to Zoo's row)
    function rightPanel() {
        const p = el('div', 'TradeCenterMaster_side');
        const chosen = tickedRows().filter(r => eligible(r, tab));
        p.appendChild(el('div', 'TradeCenterMaster_tickedCount BEAST_title', `${chosen.length} ticked`));
        p.appendChild(toggle(Object.entries(TABS).map(([k, label]) => chip(label, tab === k, () => {
            tab = k;
            render();
        })), 'TradeCenterMaster_tabs'));
        p.appendChild(divider());
        const n = tab === 'list' ? listOptions(p, chosen) : quickLines(p, chosen);
        p.appendChild(el('div', 'TradeCenterMaster_grow'));
        if (run) {
            // Stop ends a run (spec 7.2): the engine stops before its next animal
            const line = el('div', 'TradeCenterMaster_sideLine');
            line.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', `${RUN_WORDS[run.mode] || 'Working'} ${run.done} of ${run.total}`));
            line.appendChild(action('Stop', () => {
                if (run && env.engine) env.engine.stop();
            }));
            p.appendChild(line);
        } else if (lastResult) p.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', lastResult));
        const bottom = el('div', 'TradeCenterMaster_sideBottom');
        const off = !n || run;
        const button = el('div', `BEAST_button TradeCenterMaster_go TradeCenterMaster_go_${tab}${off ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`, buttonText(tab, n));
        button.addEventListener('click', () => {
            if (n && !run) go();
        });
        bottom.appendChild(button);
        bottom.appendChild(iconButton(ICON_CHECK, 'Check storage', checkStorage, !!run));
        bottom.appendChild(iconButton(ICON_REREAD, 'Read storage again', readAgain, !!run));
        p.appendChild(bottom);
        return p;
    }

    function render() {
        if (!env.page.isShown()) return;
        const body = env.page.body;
        while (body.firstChild) body.removeChild(body.firstChild);
        const shown = filterRows(rows, filters);
        const wrap = el('div', 'TradeCenterMaster_desk TradeCenterMaster_ledger');
        wrap.appendChild(speciesColumn());
        const middle = el('div', 'TradeCenterMaster_middle');
        middle.appendChild(filterBar(shown));
        middle.appendChild(table(shown));
        if (filtersOpen) middle.appendChild(filterPopup());
        wrap.appendChild(middle);
        wrap.appendChild(rightPanel());
        body.appendChild(wrap);
    }

    function checkStorage() {
        if (run || !env.engine) return;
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
        state: () => ({ filters, ticked: [...ticked], verdicts: new Map(verdicts), run, rows, tab, opts, lastResult }),
        // Check storage's verdict for a row key, for Market Insights' quick prices (T11)
        verdictOf: rowKey => verdicts.get(rowKey),
        setTab(t) {
            if (TABS[t]) {
                tab = t;
                render();
            }
        },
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
            tip.textContent = text;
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
        names: { animal: s => gameText(Loc.translate, s), species: speciesName, morph: s => gameText(Loc.translate, s) },
        engine: engineMod.tcmEngine(),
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
