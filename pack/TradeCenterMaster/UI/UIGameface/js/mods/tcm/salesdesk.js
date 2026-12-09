// Trade Center Master: the Sales Desk page (spec 3.1-3.7, 2.1; release 1 plan T8). A BEAST page (E1) opened from a
// button at the end of the Storage tab's filters, just before the game's location toggle. BEAST draws the frame: the
// title "Trade Center Master - Sales Desk", the gear (its settings page) and the X; Esc closes the desk only.
//
// Body: on the left the species in storage with their sellable and Quick trade only counts; in the middle the
// filters (Sex, Age, Fertility, Rating, Genes with presets, Show; Tick all shown, Untick shown, Reset, More filters,
// the shown count) and the table (spec 3.5); on the right the ticked count and, at the bottom, Check storage and Read
// storage again as icon buttons with tooltips. The actions (List N, the quick tabs) are T9's.
// - Rows come from BEAST's data layer (the Storage list's rows, deskrows.js). Prices are the Recommended price from the
//   price book, which only Refresh prices fills (spec 6.8).
// - Check storage runs the engine's check job on the shown species' animals the market might take: the engine
//   selects each one and records what the game allows (spec 3.2). Its verdicts are kept by the row's key until Read
//   storage again forgets them.
// - No explanations (spec 1.3): labels, numbers and tooltips.
// No game imports at the top, so Node tests it.
import {
    activeCount, AGES, cells, deskRow, filterRows, GENE_PRESETS, normalize, reset, SHOW, sortRows, speciesCounts, tickable,
} from './deskrows.js';
import { MEDALS } from './animal.js';

export const PAGE = 'SalesDesk';
export const TOOL_ROOT = 'AnimalMarketStorage_root';
export const TOOL_HOST = '.AnimalMarketStorage_headerFilters';
export const BUTTON_CLASS = 'TradeCenterMaster_deskButton';
export const ICON_DESK = 'img/icons/IconTrade.svg';
export const ICON_CHECK = 'img/icons/IconInspect.svg';
export const ICON_REREAD = 'img/icons/Icon_Cycle.svg';
export const WHEEL_ROWS = 3;       // rows a wheel step scrolls
export const ROW_PX = 30;          // a table row's height, for the wheel
export const REDRAW_MS = 250;      // a run's results redraw the desk at most this often
const OWN_BLOCKS = new Set(['listed', 'moving', 'pregnant', 'juvenile', 'elderly']);
const AGE_LABELS = { juvenile: 'Juvenile', young: 'Young', adult: 'Adult', elderly: 'Elderly' };
const MEDAL_LABELS = { none: 'None', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
const TAG_LABELS = ['No tag', 'Sell', 'Release', 'Move', 'Keep'];
const COLUMNS = [
    ['animal', 'Animal'], ['species', 'Species'], ['age', 'Age'], ['rating', 'Rating'], ['genes', 'Genes'],
    ['v', 'V'], ['l', 'L'], ['f', 'F'], ['i', 'I'], ['morph', 'Colour morph'], ['price', 'Price'],
    ['confidence', 'Confidence'], ['state', 'State'],
];
const CONFIDENCE_BARS = { high: 3, medium: 2, low: 1, none: 0 };
const CONFIDENCE_WORDS = { high: 'High', medium: 'Medium', low: 'Low', none: 'None' };

// the check job's animals: the shown species' rows the market might take (not checked yet or checked)
export function checkItems(rows, species, printOf) {
    return rows
        .filter(r => (!species || r.species === species) && !OWN_BLOCKS.has(r.block))
        .map(r => ({ rowKey: r.key, key: r.context[r.context.length - 1], print: printOf(r.context[r.context.length - 1]) }))
        .filter(it => typeof it.print === 'string' && it.print !== '');
}

// env: { document, page (BEAST page), data() -> BEAST's storage rows, priceFor(animal) -> { price, confidence, count },
//        names: { animal, species, morph }, engine (tcmEngine), printOf(key), report(level, text), addTip(el, text) }
export function createSalesDesk(env) {
    const doc = env.document;
    let filters = normalize(null);
    let rows = [];
    let moreOpen = false;
    let run = null;                 // the check going: { req, byKey: Map(context key -> row key), total, done }
    let scroll = 0;
    let pending = false;            // rows changed while a box was being typed in
    let redrawTimer = null;
    const typing = () => typeof env.typing === 'function' && env.typing();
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

    function chip(label, on, fn, cls = '') {
        const c = el('div', `TradeCenterMaster_chip${on ? ' TradeCenterMaster_on' : ''}${cls ? ` ${cls}` : ''}`, label);
        c.addEventListener('click', fn);
        return c;
    }

    function box(value, commit, cls = '') {
        const b = el('input', `TradeCenterMaster_box${cls ? ` ${cls}` : ''}`);
        b.type = 'text';
        b.value = value == null ? '' : String(value);
        const go = () => commit(b.value);
        b.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.keyCode === 13) go();
        });
        b.addEventListener('blur', () => {
            go();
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
        all.appendChild(el('div', 'TradeCenterMaster_speciesName', 'All species'));
        all.appendChild(el('div', 'TradeCenterMaster_speciesCount', String(rows.filter(r => !r.block).length)));
        all.addEventListener('click', () => setFilters({ species: null }));
        col.appendChild(all);
        for (const c of speciesCounts(rows)) {
            const line = el('div', `TradeCenterMaster_speciesRow${filters.species === c.species ? ' TradeCenterMaster_on' : ''}`);
            line.appendChild(el('div', 'TradeCenterMaster_speciesName', env.names.species(c.species)));
            const count = el('div', 'TradeCenterMaster_speciesCount', c.quick > 0 ? `${c.sellable} · ${c.quick}` : String(c.sellable));
            env.addTip(count, c.quick > 0 ? `${c.sellable} sellable, ${c.quick} Quick trade only` : `${c.sellable} sellable`);
            line.appendChild(count);
            line.addEventListener('click', () => setFilters({ species: c.species }));
            col.appendChild(line);
        }
        return col;
    }

    function group(label, ...items) {
        const g = el('div', 'TradeCenterMaster_group');
        g.appendChild(el('div', 'TradeCenterMaster_groupLabel', label));
        for (const i of items) g.appendChild(i);
        return g;
    }

    function range(prefix, label) {
        const lo = box(filters[`${prefix}Min`], v => setFilters({ [`${prefix}Min`]: v }), 'TradeCenterMaster_small');
        const hi = box(filters[`${prefix}Max`], v => setFilters({ [`${prefix}Max`]: v }), 'TradeCenterMaster_small');
        return group(label, lo, el('div', 'TradeCenterMaster_dash', '–'), hi);
    }

    function filterBar(shown) {
        const bar = el('div', 'TradeCenterMaster_filters');
        bar.appendChild(group('Sex', ...['any', 'male', 'female'].map(s => chip(s === 'any' ? 'Any' : s === 'male' ? 'Male' : 'Female',
            filters.sex === s, () => setFilters({ sex: s })))));
        bar.appendChild(group('Age', ...AGES.map(a => chip(AGE_LABELS[a], filters.ages.includes(a), () => setFilters({ ages: toggleIn(filters.ages, a) })))));
        bar.appendChild(group('Fertility', ...['any', 'yes', 'no'].map(v => chip(v === 'any' ? 'Any' : v === 'yes' ? 'Fertile' : 'Infertile',
            filters.fertile === v, () => setFilters({ fertile: v })))));
        bar.appendChild(group('Rating', ...MEDALS.map(m => chip(MEDAL_LABELS[m], filters.medals.includes(m), () => setFilters({ medals: toggleIn(filters.medals, m) })))));
        const genes = range('gene', 'Genes');
        for (const p of GENE_PRESETS) genes.appendChild(chip(p.label, filters.geneMin === p.min && filters.geneMax === p.max, () => setFilters({ geneMin: p.min, geneMax: p.max })));
        bar.appendChild(genes);
        bar.appendChild(group('Show', ...Object.entries(SHOW).map(([k, label]) => chip(label, filters.show === k, () => setFilters({ show: k })))));
        const tools = el('div', 'TradeCenterMaster_group');
        tools.appendChild(chip('Tick all shown', false, () => {
            for (const r of shown) if (tickable(r, filters)) ticked.add(r.key);
            render();
        }));
        tools.appendChild(chip('Untick shown', false, () => {
            for (const r of shown) ticked.delete(r.key);
            render();
        }));
        tools.appendChild(chip('Reset', false, () => setFilters(reset(filters))));
        const more = activeCount(filters).more;
        tools.appendChild(chip(more > 0 ? `More filters (${more})` : 'More filters', moreOpen, () => {
            moreOpen = !moreOpen;
            render();
        }));
        tools.appendChild(el('div', 'TradeCenterMaster_shown', `${shown.length} shown`));
        bar.appendChild(tools);
        return bar;
    }

    function moreFilters() {
        const bar = el('div', 'TradeCenterMaster_filters');
        bar.appendChild(range('v', 'V'));
        bar.appendChild(range('l', 'L'));
        bar.appendChild(range('f', 'F'));
        bar.appendChild(range('i', 'I'));
        bar.appendChild(group('Pregnant', ...['any', 'hide', 'only'].map(v => chip(v === 'any' ? 'Any' : v === 'hide' ? 'Hide' : 'Only',
            filters.pregnant === v, () => setFilters({ pregnant: v })))));
        bar.appendChild(group('Tag', ...TAG_LABELS.map((t, i) => chip(t, filters.tags.includes(i), () => setFilters({ tags: toggleIn(filters.tags, i) })))));
        const best = group('Past the best', box(filters.keepBest || '', v => setFilters({ keepBest: v }), 'TradeCenterMaster_small'));
        env.addTip(best, 'Sellable animals past the best N of each species and sex');
        bar.appendChild(best);
        bar.appendChild(group('Price', box(filters.priceMin || '', v => setFilters({ priceMin: String(v).replace(/,/g, '') }), 'TradeCenterMaster_mid'),
            el('div', 'TradeCenterMaster_dash', '–'), box(filters.priceMax || '', v => setFilters({ priceMax: String(v).replace(/,/g, '') }), 'TradeCenterMaster_mid')));
        bar.appendChild(group('Name', box(filters.text, v => setFilters({ text: v }), 'TradeCenterMaster_mid')));
        return bar;
    }

    function meter(level, count) {
        const m = el('div', 'TradeCenterMaster_meter');
        for (let i = 1; i <= 3; i += 1) m.appendChild(el('div', `TradeCenterMaster_bar${i <= CONFIDENCE_BARS[level] ? ' TradeCenterMaster_on' : ''}`));
        env.addTip(m, `${CONFIDENCE_WORDS[level] || 'None'}: ${count} comparable listings`);
        return m;
    }

    function table(shown) {
        const t = el('div', 'TradeCenterMaster_table');
        const head = el('div', 'TradeCenterMaster_row TradeCenterMaster_head');
        head.appendChild(el('div', 'TradeCenterMaster_cell TradeCenterMaster_tick'));
        for (const [k, label] of COLUMNS) head.appendChild(el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k}`, label));
        t.appendChild(head);
        // the viewport clips, the content scrolls in it: Gameface scrolls an overflow: hidden box by scrollTop
        // (PZ2QoL's scroll areas, d9e56bf; S27c: without min-height 0 the box grew and nothing scrolled)
        const vp = el('div', 'TradeCenterMaster_viewport');
        const content = el('div', 'TradeCenterMaster_content');
        vp.appendChild(content);
        for (const r of shown) {
            const c = cells(r, env.names);
            const line = el('div', `TradeCenterMaster_row${r.block ? ' TradeCenterMaster_blocked' : ''}${ticked.has(r.key) ? ' TradeCenterMaster_ticked' : ''}`);
            const tick = el('div', 'TradeCenterMaster_cell TradeCenterMaster_tick', ticked.has(r.key) ? '✓' : '');
            line.appendChild(tick);
            for (const [k] of COLUMNS) {
                if (k === 'confidence') {
                    const cell = el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k}`);
                    cell.appendChild(meter(r.confidence, r.count));
                    line.appendChild(cell);
                } else {
                    line.appendChild(el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k}`, c[k]));
                }
            }
            line.addEventListener('click', () => {
                if (ticked.has(r.key)) ticked.delete(r.key);
                else if (!r.block) ticked.add(r.key);
                render();
            });
            content.appendChild(line);
        }
        vp.addEventListener('wheel', e => {
            e.preventDefault();
            e.stopPropagation();
            const step = (e.deltaY > 0 ? 1 : -1) * WHEEL_ROWS * ROW_PX;
            const box = vp.getBoundingClientRect ? vp.getBoundingClientRect() : { height: 0 };
            const max = Math.max(0, (vp.scrollHeight || 0) - box.height);
            vp.scrollTop = Math.max(0, Math.min(max, (vp.scrollTop || 0) + step));
            scroll = vp.scrollTop;
        });
        t.appendChild(vp);
        env.setTimeout(() => { vp.scrollTop = scroll; }, 0);
        return t;
    }

    function iconButton(icon, tip, fn, disabled) {
        const b = el('div', `TradeCenterMaster_icon${disabled ? ' TradeCenterMaster_disabled' : ''}`);
        b.style.backgroundImage = `url(/${icon})`;
        env.addTip(b, tip);
        b.addEventListener('click', () => {
            if (!disabled) fn();
        });
        return b;
    }

    function rightPanel() {
        const p = el('div', 'TradeCenterMaster_side');
        p.appendChild(el('div', 'TradeCenterMaster_tickedCount', `${ticked.size} ticked`));
        p.appendChild(el('div', 'TradeCenterMaster_grow'));
        if (run) p.appendChild(el('div', 'TradeCenterMaster_progress', `Checking ${run.done} of ${run.total}`));
        const tools = el('div', 'TradeCenterMaster_tools');
        tools.appendChild(iconButton(ICON_CHECK, 'Check storage', checkStorage, !!run));
        tools.appendChild(iconButton(ICON_REREAD, 'Read storage again', readAgain, !!run));
        p.appendChild(tools);
        return p;
    }

    function render() {
        if (!env.page.isShown()) return;
        const body = env.page.body;
        while (body.firstChild) body.removeChild(body.firstChild);
        const shown = filterRows(rows, filters);
        const wrap = el('div', 'TradeCenterMaster_desk');
        wrap.appendChild(speciesColumn());
        const middle = el('div', 'TradeCenterMaster_middle');
        middle.appendChild(filterBar(shown));
        if (moreOpen) middle.appendChild(moreFilters());
        middle.appendChild(table(shown));
        wrap.appendChild(middle);
        wrap.appendChild(rightPanel());
        body.appendChild(wrap);
    }

    function checkStorage() {
        if (run || !env.engine) return;
        const items = checkItems(rows, filters.species, env.printOf);
        if (!items.length) return;
        const started = env.engine.run('check', items.map(({ key, print }) => ({ key, print })));
        run = { req: started.req, byKey: new Map(items.map(it => [it.key, it.rowKey])), total: items.length, done: 0 };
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
        let done = 0;
        for (const res of Array.isArray(s.results) ? s.results : []) {
            done += 1;
            const rowKey = run.byKey.get(res.key);
            if (rowKey && res.verdict && typeof res.verdict === 'object') verdicts.set(rowKey, res.verdict);
        }
        run.done = done;
        if (s.phase !== 'running') {
            env.report('info', `Sales Desk: Check storage ended (${s.phase}), ${verdicts.size} verdicts kept`);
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

    function show() {
        if (typeof env.hideTip === 'function') env.hideTip();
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
        state: () => ({ filters, ticked: [...ticked], verdicts: new Map(verdicts), run, rows }),
        setFilters,
        checkStorage,
        readAgain,
    };
}

// the Sales Desk button at the end of the Storage tab's filters, rebuilt when the game's redraw drops it
export function keepButton(doc, el, open, addTip) {
    const host = el.querySelector(TOOL_HOST);
    if (!host || host.querySelector(`.${BUTTON_CLASS}`)) return;
    const b = doc.createElement('div');
    b.className = `${BUTTON_CLASS} TradeCenterMaster_toolButton`;
    b.style.backgroundImage = `url(/${ICON_DESK})`;
    addTip(b, 'Sales Desk');
    // the page covers the button, so its mouseleave never comes: the tip goes with the click (S27c)
    b.addEventListener('click', () => {
        if (typeof addTip.hide === 'function') addTip.hide();
        open();
    });
    host.appendChild(b);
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

// BEAST calls it once the script has imported (beast.js)
export async function start(mod) {
    if (!mod.pages) throw new Error('no pages on the handle (BEAST 0.1 with mod pages needed)');
    const page = mod.pages.get(PAGE);
    if (!page) throw new Error(`page ${PAGE} not declared`);
    const [{ addComponentHook }, data, { report }, DS, Loc, species, engineMod, marketMod, pricing] = await Promise.all([
        import('/js/beast/hooks.js'), import('/js/beast/data.js'), import('/js/beast/beast.js'),
        import('/js/common/core/DataStore.js'), import('/js/common/core/Localisation.js'),
        import('/js/mods/tcm/species.js'), import('/js/mods/tcm/engine.js'), import('/js/mods/tcm/market.js'), import('/js/mods/tcm/pricing.js'),
    ]);
    const { DESK_FIELDS } = await import('/js/mods/tcm/deskrows.js');
    const doc = globalThis.document;
    const addTip = createTips(doc);
    const read = (path, field) => {
        try {
            return DS.getValue(path, field);
        } catch (e) {
            return undefined;
        }
    };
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
        names: { animal: s => gameText(Loc.translate, s), species: speciesName, morph: s => gameText(Loc.translate, s) },
        engine: engineMod.tcmEngine(),
        printOf: key => engineMod.fingerprint(read, key),
        report: (level, text) => report('TradeCenterMaster', level, text),
        addTip,
        hideTip: addTip.hide,
        typing: () => typingIn(doc, page.body),
        setTimeout: (fn, n) => globalThis.setTimeout(fn, n),
    });
    data.subscribe('storage', DESK_FIELDS, ({ complete }) => {
        if (complete) desk.onRows();
    }, 'TradeCenterMaster');
    const eng = engineMod.tcmEngine();
    if (eng) eng.onState(s => desk.onState(s));
    page.onShow(() => desk.show());
    const book = marketMod.priceBook();
    if (book && typeof book.onChange === 'function') book.onChange(() => desk.onRows());
    addComponentHook({ mod: 'TradeCenterMaster', id: 'salesdesk', root: TOOL_ROOT, order: 1,
        after: el => keepButton(doc, el, () => page.show(), addTip) });
    return desk;
}
