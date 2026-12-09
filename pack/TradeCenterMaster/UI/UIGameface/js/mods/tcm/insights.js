// Trade Center Master: the Market Insights page (spec 6.1-6.4, 6.6; release 1 plan T11). A BEAST page (E1) opened from a
// button first of TCM's at the end of the Storage tab's filters, or from Quick List's magnifier for the selected animal.
// BEAST draws the frame: the title "Trade Center Master - Market Insights", the gear and the X; Esc closes the page.
//
// One species at a time. On the left the species in the price book with their listings known, median price and how long
// ago they were checked, then the species in storage the book hasn't seen. On top the Market pane (freshness and Refresh
// prices, the chart, the stats table, the premiums, the price ladder, your footprint) and the Animal pane (the card, the
// price steps, every price with its place in line, the confidence); below, the animal list: Storage, My listings, Market.
// - The book holds CC listings from players only, the player's own never among them (6.2), and only what Refresh prices
//   read (6.8): a species not refreshed shows no market.
// - Bargains, the Market tab's margin and Buy are T12's; your past sales from the game's trade history wait for a check
//   of its rows in the game (plan deviation 29).
// - No explanations (spec 1.3): labels, numbers and tooltips.
// No game imports at the top, so Node tests it.
import { cells, deskRow } from './deskrows.js';
import { moneyText } from './deskactions.js';
import { ago, ruleOf } from './quicklist.js';
import { createTips, keepButton, TOOL_ROOT, BUTTON_CLASS, deskVerdict } from './salesdesk.js';
import { isListing } from './reprice.js';
import { speciesId } from './species.js';
import { buildChart } from './chart.js';
import { recommend, comparables } from './pricing.js';
import {
    AXES, cc, confidenceDrivers, everyPrice, footprint, ladder, premiums, priceSteps, segments, speciesRows, vsCurve,
} from './marketstats.js';

export const PAGE = 'MarketInsights';
export const INSIGHTS_BUTTON_CLASS = 'TradeCenterMaster_insightsButton';
export const ICON_INSIGHTS = 'img/icons/Icon_AnimalMarket.svg';
export const ICON_REFRESH = 'img/icons/Icon_Cycle.svg';
export const TABS = Object.freeze({ storage: 'Storage', mine: 'My listings', market: 'Market' });
const KIND = Object.freeze({ cls: INSIGHTS_BUTTON_CLASS, icon: ICON_INSIGHTS, tip: 'Market Insights', before: BUTTON_CLASS });
const WHEEL_PX = 90;
const CONFIDENCE_WORDS = { high: 'High', medium: 'Medium', low: 'Low', none: 'None' };
const pctText = f => (f == null ? '–' : `${f > 0 ? '+' : f < 0 ? '−' : '±'}${Math.abs(Math.round(f * 100))}%`);
const COLUMNS = {
    storage: [['animal', 'Animal'], ['age', 'Age'], ['rating', 'Rating'], ['genes', 'Genes'], ['v', 'V'], ['l', 'L'], ['f', 'F'],
        ['i', 'I'], ['morph', 'Colour morph'], ['price', 'Recommended'], ['confidence', 'Confidence'], ['quick', 'Quick trade']],
    mine: [['animal', 'Animal'], ['age', 'Age'], ['rating', 'Rating'], ['genes', 'Genes'], ['v', 'V'], ['l', 'L'], ['f', 'F'],
        ['i', 'I'], ['morph', 'Colour morph'], ['asking', 'Asking'], ['vs', 'vs Recommended']],
    market: [['animal', 'Animal'], ['age', 'Age'], ['rating', 'Rating'], ['genes', 'Genes'], ['v', 'V'], ['l', 'L'], ['f', 'F'],
        ['i', 'I'], ['morph', 'Colour morph'], ['asking', 'Asking'], ['vs', 'vs curve']],
};

// a book entry as the desk rows' cells read an animal
export function listingRow(l) {
    return {
        key: l.key, species: l.species, age: null, medal: l.medal, price: l.price, confidence: 'none', block: null,
        animal: { name: l.name, species: l.species, sex: l.sex, maturity: l.maturity, isShoal: l.isShoal, isExhibit: l.isExhibit,
            medal: l.medal, colourMorph: l.colourMorph, genes: l.genes || {}, score: l.score, price: l.price, isCC: true },
    };
}

// env: { document, page, data() -> BEAST's storage rows, book() -> the price book, names: { animal, species, morph },
//        market (tcmMarket: refresh, busy), setting(key), verdictOf(rowKey), selectedSlot() -> the storage panel's
//        selected slot, limits() -> the game's limits for it { min, max, def }, addTip, hideTip, report, now(),
//        setTimeout }
export function createInsights(env) {
    const doc = env.document;
    let species = null;             // the species id shown
    let axis = 'score';
    let tab = 'storage';
    let focus = null;               // { kind: 'storage', rowKey } | { kind: 'market', listing }
    let refreshing = false;
    let rowsSig = '';              // what the page shows of storage, at the last redraw
    const scrolls = { market: 0, animal: 0, list: 0 };

    function el(tag, cls, text) {
        const e = doc.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    const div = (cls, text) => el('div', cls, text);

    function chip(label, on, fn) {
        const c = div(`TradeCenterMaster_chip${on ? ' TradeCenterMaster_on' : ''}`, label);
        c.addEventListener('click', fn);
        return c;
    }

    // a box whose content scrolls by the wheel (Gameface scrolls an overflow: hidden box by scrollTop)
    function scroller(cls, which) {
        const vp = div(`TradeCenterMaster_viewport ${cls}`);
        const content = div('TradeCenterMaster_content');
        vp.appendChild(content);
        vp.addEventListener('wheel', e => {
            e.preventDefault();
            e.stopPropagation();
            const r = vp.getBoundingClientRect ? vp.getBoundingClientRect() : { height: 0 };
            const max = Math.max(0, (vp.scrollHeight || 0) - r.height);
            vp.scrollTop = Math.max(0, Math.min(max, (vp.scrollTop || 0) + (e.deltaY > 0 ? WHEEL_PX : -WHEEL_PX)));
            scrolls[which] = vp.scrollTop;
        });
        env.setTimeout(() => { vp.scrollTop = scrolls[which]; }, 0);
        return { vp, content };
    }

    const book = () => env.book();
    const listings = () => {
        const b = book();
        return b && species ? b.forSpecies(species) : [];
    };
    const deskRows = () => {
        const out = [];
        for (const d of env.data()) {
            const r = deskRow(d, {});
            if (r) {
                r.displayName = env.names.animal(r.animal.name);
                out.push(r);
            }
        }
        return out;
    };
    const ofSpecies = rows => rows.filter(r => speciesId(r.species) === species);
    const rawSpecies = () => {
        const l = listings()[0];
        if (l) return l.species;
        const r = deskRows().find(x => speciesId(x.species) === species);
        return r ? r.species : species;
    };
    const rule = () => (typeof env.setting === 'function' ? ruleOf(env.setting) : { kind: 'recommended', pct: -3 });
    // the game's limits for a storage row, when it is the storage panel's selected animal (the only one the game gives them
    // for); so the ring, the list and the steps agree on its Recommended (Old Man on #28)
    const limitsFor = r => (r && env.selectedSlot() === r.context[r.context.length - 1] ? env.limits() || {} : {});
    const focusRow = () => (focus && focus.kind === 'storage' ? ofSpecies(deskRows()).find(x => x.key === focus.rowKey) : null);

    // ----- the left column
    function speciesColumn() {
        const col = div('TradeCenterMaster_species');
        const b = book();
        const known = b ? speciesRows(b) : [];
        const seen = new Set(known.map(k => k.species));
        const raws = new Map();
        for (const r of deskRows()) {
            const id = speciesId(r.species);
            if (!raws.has(id)) raws.set(id, r.species);
        }
        const lines = known.map(k => ({ ...k, raw: (b.forSpecies(k.species)[0] || {}).species || raws.get(k.species) || k.species }))
            .concat([...raws].filter(([id]) => !seen.has(id)).map(([id, raw]) => ({ species: id, raw, count: 0, median: null, at: undefined })));
        for (const s of lines) {
            const line = div(`TradeCenterMaster_speciesRow${species === s.species ? ' TradeCenterMaster_on' : ''}`);
            line.appendChild(div('TradeCenterMaster_speciesName', env.names.species(s.raw)));
            const count = div('TradeCenterMaster_speciesCount', s.count ? `${s.count} · ${cc(s.median)}` : '–');
            env.addTip(count, s.at != null ? `${s.count} listings, median ${cc(s.median)} CC, ${ago(env.now() - s.at)}` : 'Not refreshed');
            line.appendChild(count);
            line.addEventListener('click', () => {
                species = s.species;
                focus = null;
                Object.keys(scrolls).forEach(k => { scrolls[k] = 0; });
                render();
            });
            col.appendChild(line);
        }
        return col;
    }

    // ----- the Market pane
    function focusAnimal() {
        if (!focus) return null;
        if (focus.kind === 'market') return { ...focus.listing, isCC: true };
        const r = ofSpecies(deskRows()).find(x => x.key === focus.rowKey);
        return r ? r.animal : null;
    }

    function table(headers, rows) {
        const t = div('TradeCenterMaster_statTable');
        const cell = (v, i) => div(`TradeCenterMaster_statCell${i === 0 ? ' TradeCenterMaster_statLabel' : ''}`, v == null ? '–' : String(v));
        if (headers.some(h => h)) {
            const head = div('TradeCenterMaster_statRow TradeCenterMaster_head');
            headers.forEach((h, i) => head.appendChild(cell(h, i)));
            t.appendChild(head);
        }
        for (const r of rows) {
            const line = div('TradeCenterMaster_statRow');
            r.forEach((v, i) => line.appendChild(cell(v, i)));
            t.appendChild(line);
        }
        return t;
    }

    function marketPane() {
        const pane = div('TradeCenterMaster_pane TradeCenterMaster_marketPane');
        const list = listings();
        const b = book();
        const at = b && species ? b.refreshedAt(species) : undefined;
        const head = div('TradeCenterMaster_paneHead');
        head.appendChild(div('TradeCenterMaster_paneTitle', species ? env.names.species(rawSpecies()) : ''));
        head.appendChild(div('TradeCenterMaster_paneNote', at != null ? `${list.length} listings · ${ago(env.now() - at)}` : 'Not refreshed'));
        head.appendChild(div('TradeCenterMaster_grow'));
        const busy = refreshing || !!(env.market && env.market.busy());
        const refresh = div(`TradeCenterMaster_icon TradeCenterMaster_small${busy || !species ? ' TradeCenterMaster_disabled' : ''}`);
        refresh.style.backgroundImage = `url(/${ICON_REFRESH})`;
        env.addTip(refresh, at != null ? `Refresh prices: ${ago(env.now() - at)}` : 'Refresh prices');
        refresh.addEventListener('click', () => {
            if (!busy && species) refreshPrices();
        });
        head.appendChild(refresh);
        pane.appendChild(head);
        const { vp, content } = scroller('TradeCenterMaster_paneBody', 'market');
        if (list.length) {
            const axes = div('TradeCenterMaster_sideLine');
            for (const [k, label] of Object.entries(AXES)) axes.appendChild(chip(label, axis === k, () => { axis = k; render(); }));
            content.appendChild(axes);
            const animal = focusAnimal();
            const comps = animal ? comparables(animal, list).list : [];
            const ringY = animal ? (focus.kind === 'market' ? animal.price : recommend(animal, list, limitsFor(focusRow())).price) : 0;
            const ringX = animal ? (axis === 'score' ? animal.score : Math.round(((animal.genes || {})[axis] ?? NaN) * 100)) : null;
            const chart = buildChart(doc, {
                listings: list, axis, ring: animal && Number.isFinite(ringX) ? { x: ringX, y: ringY } : null,
                highlight: new Set(comps.map(c => c.key)),
                onPick: l => { focus = { kind: 'market', listing: l }; render(); },
                addTip: env.addTip, priceText: cc,
            });
            content.appendChild(chart.el);
            content.appendChild(table(['', 'Count', 'Min', 'P25', 'Median', 'Average', 'P75', 'Max', 'Genes'],
                segments(list).map(s => [s.morph ? env.names.morph(s.morph) : s.label, String(s.count), cc(s.min), cc(s.p25), cc(s.median), cc(s.avg), cc(s.p75), cc(s.max),
                    s.score == null ? '–' : String(Math.round(s.score))])));
            const prem = div('TradeCenterMaster_premiums');
            for (const p of premiums(list)) {
                const label = p.morph ? `${env.names.morph(p.morph)} / normal` : p.label;
                prem.appendChild(div('TradeCenterMaster_premium', `${label} ${p.ratio == null ? '–' : `×${p.ratio.toFixed(2)}`}`));
            }
            content.appendChild(prem);
            const lad = div('TradeCenterMaster_ladder');
            const steps = ladder(list);
            const most = Math.max(1, ...steps.map(s => s.count));
            for (const s of steps) {
                const row = div('TradeCenterMaster_ladderRow');
                row.appendChild(div('TradeCenterMaster_ladderLabel', `${cc(s.from)} – ${cc(s.to)}`));
                const bar = div('TradeCenterMaster_ladderBar');
                bar.style.width = `${Math.round((s.count / most) * 100)}%`;
                const track = div('TradeCenterMaster_ladderTrack');
                track.appendChild(bar);
                row.appendChild(track);
                row.appendChild(div('TradeCenterMaster_ladderCount', `${s.count} · ${s.upTo}`));
                lad.appendChild(row);
            }
            content.appendChild(lad);
        }
        const mine = ofSpecies(deskRows()).filter(isListing).map(r => r.animal.price);
        const fp = footprint(mine, list);
        content.appendChild(div('TradeCenterMaster_paneNote', `Yours: ${fp.mine} listed · ${Math.round(fp.share * 100)}% of the market · median ${cc(fp.median)}`));
        pane.appendChild(vp);
        return pane;
    }

    // ----- the Animal pane
    function animalPane() {
        const pane = div('TradeCenterMaster_pane TradeCenterMaster_animalPane');
        const { vp, content } = scroller('TradeCenterMaster_paneBody', 'animal');
        const animal = focusAnimal();
        if (animal) {
            const list = listings();
            const r = focus.kind === 'storage' ? ofSpecies(deskRows()).find(x => x.key === focus.rowKey) : listingRow(focus.listing);
            const c = cells(r, env.names);
            content.appendChild(div('TradeCenterMaster_paneTitle', c.animal));
            const card = [['Age', c.age], ['Rating', c.rating], ['Genes', c.genes], ['V L F I', `${c.v} ${c.l} ${c.f} ${c.i}`], ['Colour morph', c.morph || '–']];
            if (focus.kind === 'market') card.push(['Asking', cc(animal.price)], ['vs curve', pctText(vsCurve(focus.listing, list))]);
            else {
                const slot = r.context[r.context.length - 1];
                const lim = env.selectedSlot() === slot ? env.limits() : null;
                card.push(["Game's price", lim && lim.def > 0 ? cc(lim.def) : '–']);
            }
            content.appendChild(table(['', ''], card));
            if (focus.kind === 'storage') {
                const slot = r.context[r.context.length - 1];
                const lim = env.selectedSlot() === slot ? env.limits() : {};
                content.appendChild(table(['Price steps', ''], priceSteps(animal, list, rule(), lim || {})
                    .map(s => [s.label, typeof s.value === 'number' ? cc(s.value) : String(s.value)])));
                // what the quick actions pay: Check storage's verdict, else the game's own for the selected animal (S28a)
                const v = env.verdictOf(r.key) || (lim && (lim.quickTrade != null || lim.quickRelease != null)
                    ? { quickTradePrice: lim.quickTrade, quickReleasePrice: lim.quickRelease } : null);
                const quick = v ? { tradeCash: typeof v.quickTradePrice === 'number' ? v.quickTradePrice / 100 : null,
                    releaseCC: typeof v.quickReleasePrice === 'number' ? v.quickReleasePrice : null } : {};
                content.appendChild(table(['Price', '', 'In line'], everyPrice(animal, list, {
                    rule: rule(), undercutPct: env.setting ? env.setting('undercutPct') : 0, limits: lim || {}, quick,
                }).map(p => [p.label, p.cash ? moneyText(p.price != null ? { amount: p.price, cash: true } : null) : cc(p.price),
                    p.place ? `${p.place} of ${p.of}` : '–'])));
                const d = confidenceDrivers(animal, list);
                content.appendChild(table(['Confidence', ''], [[CONFIDENCE_WORDS[d.level] || 'None', `${d.count} comparables`]]
                    .concat(d.count ? [['Match', d.closeness], ['Scaled', d.scaled ? 'Yes' : 'No'], ['Guessed step', d.guessed ? 'Yes' : 'No']] : [])));
            }
        }
        pane.appendChild(vp);
        return pane;
    }

    // ----- the animal list
    function listRows() {
        const list = listings();
        if (tab === 'market') {
            return list.map(l => {
                const r = listingRow(l);
                return { r, focus: { kind: 'market', listing: l }, extra: { asking: cc(l.price), vs: pctText(vsCurve(l, list)) } };
            });
        }
        const rows = ofSpecies(deskRows()).filter(r => (tab === 'mine' ? isListing(r) : !isListing(r)));
        return rows.map(r => {
            const rec = recommend(r.animal, list, limitsFor(r));
            const v = env.verdictOf(r.key);
            const extra = tab === 'mine'
                ? { asking: cc(r.animal.price), vs: rec.price > 0 && r.animal.price > 0 ? pctText(r.animal.price / rec.price - 1) : '–' }
                : { price: cc(rec.price), confidence: CONFIDENCE_WORDS[rec.confidence] || 'None',
                    quick: moneyText(v && typeof v.quickTradePrice === 'number' ? { amount: v.quickTradePrice / 100, cash: true } : null) };
            return { r, focus: { kind: 'storage', rowKey: r.key }, extra };
        });
    }

    function animalList() {
        const box = div('TradeCenterMaster_insBottom');
        const tabs = div('TradeCenterMaster_sideLine');
        for (const [k, label] of Object.entries(TABS)) tabs.appendChild(chip(label, tab === k, () => { tab = k; scrolls.list = 0; render(); }));
        box.appendChild(tabs);
        const t = div('TradeCenterMaster_table');
        const head = div('TradeCenterMaster_row TradeCenterMaster_head');
        for (const [k, label] of COLUMNS[tab]) head.appendChild(div(`TradeCenterMaster_cell TradeCenterMaster_c_${k}`, label));
        t.appendChild(head);
        const { vp, content } = scroller('', 'list');
        for (const x of listRows()) {
            const c = { ...cells(x.r, env.names), ...x.extra };
            const on = focus && ((focus.kind === 'storage' && x.focus.kind === 'storage' && focus.rowKey === x.focus.rowKey)
                || (focus.kind === 'market' && x.focus.kind === 'market' && focus.listing.key === x.focus.listing.key));
            const line = div(`TradeCenterMaster_row${on ? ' TradeCenterMaster_ticked' : ''}`);
            for (const [k] of COLUMNS[tab]) line.appendChild(div(`TradeCenterMaster_cell TradeCenterMaster_c_${k}`, c[k] == null ? '' : String(c[k])));
            line.addEventListener('click', () => { focus = x.focus; render(); });
            content.appendChild(line);
        }
        t.appendChild(vp);
        box.appendChild(t);
        return box;
    }

    // what the page shows of storage: each of the species' animals, on the market or not, and its asking price. A listing's
    // countdown isn't shown, so its 10 s re-read redraws nothing (Kitten on #28)
    const storageSig = () => ofSpecies(deskRows()).map(r => `${r.key}:${isListing(r) ? 1 : 0}:${r.animal.price || 0}`).sort().join('|');

    function render() {
        if (!env.page.isShown()) return;
        // a tooltip up on an element this redraw takes away never gets its mouseleave (Old Man on #28)
        if (typeof env.hideTip === 'function') env.hideTip();
        rowsSig = storageSig();
        const body = env.page.body;
        while (body.firstChild) body.removeChild(body.firstChild);
        const wrap = div('TradeCenterMaster_desk TradeCenterMaster_insights');
        wrap.appendChild(speciesColumn());
        const right = div('TradeCenterMaster_insRight');
        const top = div('TradeCenterMaster_insTop');
        top.appendChild(marketPane());
        top.appendChild(animalPane());
        right.appendChild(top);
        right.appendChild(animalList());
        wrap.appendChild(right);
        body.appendChild(wrap);
    }

    async function refreshPrices() {
        if (!env.market || refreshing || !species) return;
        refreshing = true;
        render();
        const sp = species;
        let r;
        try {
            r = await env.market.refresh(rawSpecies());
        } catch (e) {
            r = { complete: false, reason: String((e && e.message) || e) };
        }
        refreshing = false;
        env.report('info', `Market Insights: Refresh prices ${sp}: ${r && r.complete ? `${r.listings} listings` : (r && r.reason) || 'failed'}`);
        render();
    }

    // what the page opens on: target { slot } (Quick List's magnifier: the animal at the storage slot), or nothing (the
    // toolbar: the storage panel's selected animal, else the species shown last, else the book's first)
    function open(target = {}) {
        if (typeof env.hideTip === 'function') env.hideTip();
        const slot = target.slot || env.selectedSlot();
        const row = slot ? deskRows().find(r => r.context[r.context.length - 1] === slot) : null;
        if (row) {
            species = speciesId(row.species);
            focus = { kind: 'storage', rowKey: row.key };
            tab = isListing(row) ? 'mine' : 'storage';
        } else if (!species) {
            const b = book();
            const first = b ? speciesRows(b)[0] : null;
            const anyRow = deskRows()[0];
            species = first ? first.species : anyRow ? speciesId(anyRow.species) : null;
        }
        Object.keys(scrolls).forEach(k => { scrolls[k] = 0; });
        render();
    }

    return {
        open,
        render,
        // storage's rows changed: a redraw only when what the page shows of them did
        onRows() {
            if (env.page.isShown() && storageSig() !== rowsSig) render();
        },
        // the price book changed (a refresh): a listing in the Animal pane the refresh no longer has goes (Old Man on #28)
        onBook() {
            if (focus && focus.kind === 'market' && !listings().some(l => l.key === focus.listing.key)) focus = null;
            if (env.page.isShown()) render();
        },
        refreshPrices,
        state: () => ({ species, axis, tab, focus, refreshing }),
        setAxis(a) {
            if (AXES[a]) {
                axis = a;
                render();
            }
        },
        setTab(t) {
            if (TABS[t]) {
                tab = t;
                render();
            }
        },
        pick(f) {
            focus = f;
            render();
        },
    };
}

// the page's Market Insights, once BEAST has started the mod: Quick List's magnifier opens it for an animal
let current = null;
let currentPage = null;
export function openInsights(target) {
    if (!current || !currentPage) return false;
    currentPage.show();
    current.open(target);
    return true;
}

// BEAST calls it once the script has imported (beast.js)
export async function start(mod) {
    if (!mod.pages) throw new Error('no pages on the handle (BEAST 0.1 with mod pages needed)');
    const page = mod.pages.get(PAGE);
    if (!page) throw new Error(`page ${PAGE} not declared`);
    const [{ addComponentHook }, data, { report }, DS, Loc, speciesMod, marketMod, quick] = await Promise.all([
        import('/js/beast/hooks.js'), import('/js/beast/data.js'), import('/js/beast/beast.js'),
        import('/js/common/core/DataStore.js'), import('/js/common/core/Localisation.js'), import('/js/mods/tcm/species.js'),
        import('/js/mods/tcm/market.js'), import('/js/mods/tcm/quicklist.js'),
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
    const gameText = raw => {
        const s = raw == null ? '' : String(raw);
        if (!s.startsWith('[')) return s;
        try {
            const t = Loc.translate(s);
            return typeof t === 'string' && t ? t : s;
        } catch (e) {
            return s;
        }
    };
    const speciesName = speciesMod.createSpeciesNames({ has: id => Loc.doesTextSymbolExist(id), translate: s => Loc.translate(s) },
        e => report('TradeCenterMaster', 'warn', `species names: ${(e && e.message) || e}`));
    const insights = createInsights({
        document: doc,
        page,
        data: () => data.rows('storage').rows || [],
        book: () => marketMod.priceBook(),
        names: { animal: gameText, species: speciesName, morph: gameText },
        market: marketMod.tcmMarket(),
        setting: key => (mod.settings ? mod.settings.get(key) : undefined),
        verdictOf: rowKey => deskVerdict(rowKey),
        selectedSlot: () => quick.selectedKey(read),
        limits: () => {
            const l = quick.limitsOf(read);
            const num = f => {
                const v = read(['animalTradeListingData'], f);
                return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
            };
            // the game's default listing price, and what its quick actions pay (Quick trade in hundredths, S26e)
            return { ...l, def: num('tradePriceDefault'), quickTrade: num('quickTradePrice'), quickRelease: num('quickReleasePrice') };
        },
        report: (level, text) => report('TradeCenterMaster', level, text),
        addTip,
        hideTip: addTip.hide,
        now: () => Date.now(),
        setTimeout: (fn, n) => globalThis.setTimeout(fn, n),
    });
    current = insights;
    currentPage = page;
    data.subscribe('storage', DESK_FIELDS, ({ complete }) => {
        if (complete) insights.onRows();
    }, 'TradeCenterMaster');
    const book = marketMod.priceBook();
    if (book && typeof book.onChange === 'function') book.onChange(() => insights.onBook());
    // the page opens through its own open(), so the Animal pane starts on the selected animal
    addComponentHook({ mod: 'TradeCenterMaster', id: 'insights', root: TOOL_ROOT, order: 0,
        after: el => keepButton(doc, el, () => openInsights({}), addTip, KIND) });
    return insights;
}
