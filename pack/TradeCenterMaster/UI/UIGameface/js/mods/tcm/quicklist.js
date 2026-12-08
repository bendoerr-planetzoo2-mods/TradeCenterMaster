// Trade Center Master: Quick List (spec 5; release 1 plan T7). One row in the game's storage panel, after its last action
// button (Send to Trading): Quick List lists the selected animal at the default price (5.2), with the default Duration
// and If refused; its badge is that price with the CC icon, and the Recommended price's confidence as a dot (3.10); a
// round button is Refresh prices for the animal's species, its tooltip how long ago. The magnifier comes with Market
// Insights (T11).
//
// The row goes in through BEAST's component hooks (E8) and is made of clones of the panel's own buttons (its Quick trade
// button and a round one), so it looks native (spec 1.3). It shows only beside the game's own trade actions: not in the
// rehome-only view, nor while the panel shows its trade options. Disabled (5.3): no single animal selected, a price of 0
// (3.8), a run or a refresh going, or not in an online Franchise. The button shows its own run: working, then the
// result. No status panel, no explanations. No game imports at the top, so Node tests it.
import { readAnimal } from './animal.js';
import { recommend, priceBy, withinLimits } from './pricing.js';
import { speciesId } from './species.js';
import { fingerprint, tcmEngine } from './engine.js';
import { tcmMarket, priceBook } from './market.js';

export const ROOT = 'AnimalStorageInfoPanel_root';
export const ACTIONS = '.AnimalStorageInfoPanel_actionButtonsContainer';
export const ROW_CLASS = 'TradeCenterMaster_quickList';
export const ICON_LIST = 'img/icons/IconTrade.svg';
export const ICON_CC = 'img/icons/Icon_ConservationCutout.svg';
export const ICON_REFRESH = 'img/icons/Icon_Cycle.svg';
export const HELLO_MS = 60000;      // how long the engine's "online" holds before it's asked again
const STORAGE = ['hubAnimalsData', 'animalStorageData'];
const LISTING = ['animalTradeListingData'];
const TRANSIENT = ['hover', 'down', 'focused', 'disabled', 'toggled'];

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// the default price rule (spec 5.2), from TCM's settings
export function ruleOf(get) {
    switch (get('priceRule')) {
        case 'suggested': return { kind: 'suggested' };
        case 'cheapest': return { kind: 'cheapest' };
        case 'undercut': return { kind: 'undercut', pct: num(get('undercutPct'), 0) };
        case 'fixed': return { kind: 'fixed', price: num(get('fixedPrice'), 0) };
        default: return { kind: 'recommended', pct: num(get('recommendedPct'), -3) };
    }
}
export const hoursOf = get => (get('duration') === 'default' ? 'default' : 'max');
export const onRefusedOf = get => (get('ifRefused') === 'quicktrade' || get('ifRefused') === 'release' ? get('ifRefused') : undefined);

// the one selected animal's row key, or null (none, or several)
export function selectedKey(read) {
    const s = read(STORAGE, 'selectedAnimalIDs');
    return Array.isArray(s) && s.length === 1 && /^\w+$/.test(String(s[0])) ? String(s[0]) : null;
}

// the game's price limits for the selected animal, as pricing.js takes them
export function limitsOf(read) {
    const min = read(LISTING, 'tradePriceMin');
    const max = read(LISTING, 'tradePriceMax');
    return { min: typeof min === 'number' ? min : undefined, max: typeof max === 'number' ? max : undefined };
}

// 9000 -> "9,000"
export const priceText = p => String(Math.round(p)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// "12 min ago", from ms
export function ago(ms) {
    const m = Math.floor(ms / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}

// a price the engine held to the game's limits, as the result's title says it (Kitten on #17)
const CAPPED = Object.freeze({ min: 'minimum', max: 'maximum' });
export function cappedText(r) {
    if (!r || !Object.prototype.hasOwnProperty.call(CAPPED, r.capped)) return '';
    return `held to the game's ${CAPPED[r.capped]}${typeof r.price === 'number' ? `, ${priceText(r.price)}` : ''}`;
}

// what the run's result shows on the button
export const RESULT_LABEL = Object.freeze({ listed: 'Listed', refused: 'Refused', traded: 'Quick traded', released: 'Released' });
export const LABEL = 'Quick List';
export const WORKING = 'Listing';
export const NOT_LISTED = 'Not listed';

// the row's model, from plain inputs. run: { state: 'working' | 'done', status, detail } of this row's own run, or null.
// ask: the rule's price unheld, which the job sends: the limits follow the selection a moment late, and the engine
// holds the price to those it reads for the row it selected (tcm.engine.lua priceFor), both ways; a price held here to
// the last animal's lower maximum it couldn't raise (Kitten on #17). price: the badge's, ask held the same way to the
// limits as read now, so it is what the engine lists unless the limits are stale (Old Man on #17)
export function quickModel(i) {
    const animal = i.animal || null;
    const ask = animal ? priceBy(i.rule, animal, i.listings, {}) : 0;
    const price = withinLimits(ask, i.limits);
    const confidence = animal ? recommend(animal, i.listings, i.limits).confidence : 'none';
    const working = !!(i.run && i.run.state === 'working');
    let label = LABEL;
    let title = '';
    if (working) label = WORKING;
    else if (i.run && i.run.state === 'done') {
        label = RESULT_LABEL[i.run.status] || NOT_LISTED;
        title = i.run.detail || '';
    }
    const disabled = !animal || !(price > 0) || working || !!i.busy || !!i.refreshing || i.online === false;
    const refreshTitle = typeof i.refreshedAt === 'number' ? `Refreshed ${ago(i.now - i.refreshedAt)}` : 'Not refreshed';
    return {
        price, ask, confidence, label, title, disabled,
        refreshDisabled: !animal || !!i.busy || !!i.refreshing,
        refreshTitle,
    };
}

// ------------------------------------------------------------------ the DOM

// every element of a tree, the root first
function each(el, fn) {
    fn(el);
    for (const c of Array.from(el.children || [])) each(c, fn);
}

// the panel's own buttons to copy: its first button with a value (Quick trade), and a round one; null when absent
export function templates(host) {
    const buttons = Array.from(host.querySelectorAll('.Button_root'));
    const value = buttons.find(b => b.querySelector('.ButtonWithValue_buttonInfo'));
    const round = buttons.find(b => b.classList.contains('round'));
    return value && round ? { value, round } : null;
}

// a copy of a game button with its transient states cleared
function copy(button) {
    const c = button.cloneNode(true);
    each(c, e => { if (e.classList) for (const t of TRANSIENT) e.classList.remove(t); });
    return c;
}

function setIcon(button, sel, src) {
    const icon = button.querySelector(sel);
    if (icon && icon.style) icon.style.backgroundImage = `url(${src})`;
}

// the row, built once from the panel's buttons
export function buildRow(doc, t) {
    const row = doc.createElement('div');
    row.className = `AnimalStorageInfoPanel_actionButtonsRow ${ROW_CLASS}`;
    const list = copy(t.value);
    list.classList.add('TradeCenterMaster_quickListButton');
    const label = list.querySelector('.Button_label');
    if (label) label.textContent = LABEL;
    setIcon(list, '.Button_icon', ICON_LIST);
    const value = list.querySelector('.ButtonWithValue_buttonValue');
    if (value) setIcon(value, '.StatItem_icon', ICON_CC);
    const valueText = value ? value.querySelector('.StatItem_value') : null;
    const dot = doc.createElement('div');
    dot.className = 'TradeCenterMaster_dot';
    if (value) value.appendChild(dot);
    const refresh = copy(t.round);
    refresh.classList.add('TradeCenterMaster_refreshButton');
    setIcon(refresh, '.Button_icon', ICON_REFRESH);
    row.appendChild(list);
    row.appendChild(refresh);
    return { row, list, label, valueText, dot, refresh };
}

// a button's disabled look, as the game marks it: the class on the button and its parts
function setDisabled(button, on) {
    each(button, e => {
        if (e.classList && !e.classList.contains('TradeCenterMaster_dot')) {
            if (on) e.classList.add('disabled');
            else e.classList.remove('disabled');
        }
    });
}

// env: { doc, read(path, field), engine, market, book, settings: { get, onChange }, now(), setTimeout(fn, ms), report }
export function createQuickList(env) {
    let ui = null;              // the built row
    let key = null;             // the selected animal's row key
    let drawnFor = '';          // the selection and price limits the row was last worked out for
    let run = null;             // this row's run: { req, state, status, detail, key }
    let online;                 // the engine's last "online"
    let helloAt = -Infinity;
    let scheduled = false;
    const get = k => (env.settings ? env.settings.get(k) : undefined);

    const animalOf = k => {
        if (!k) return null;
        const path = [...STORAGE, 'list', k];
        const a = readAnimal({ get: f => env.read(path, f), getAt: (p, f) => env.read(path.concat(p), f) });
        return a && a.species ? a : null;
    };

    function busy() {
        const s = env.engine && env.engine.state ? env.engine.state() : null;
        return !!(s && s.phase === 'running');
    }

    function model() {
        const animal = animalOf(key);
        const species = animal ? speciesId(animal.species) : null;
        return quickModel({
            animal,
            listings: species ? env.book.forSpecies(species) : [],
            rule: ruleOf(get),
            limits: limitsOf(env.read),
            run: run && run.key === key ? run : null,
            busy: busy(),
            refreshing: !!(env.market && env.market.busy()),
            online,
            refreshedAt: species ? env.book.refreshedAt(species) : undefined,
            now: env.now(),
        });
    }

    function hello() {
        if (!env.engine || env.now() - helloAt < HELLO_MS) return;
        helloAt = env.now();
        Promise.resolve(env.engine.hello()).then(h => {
            online = h ? h.online === true : undefined;
            schedule();
        }, () => {});
    }

    function render() {
        scheduled = false;
        if (!ui) return;
        const m = model();
        if (ui.label) ui.label.textContent = m.label;
        if (ui.valueText) ui.valueText.textContent = priceText(m.price);
        ui.dot.className = `TradeCenterMaster_dot TradeCenterMaster_dot_${m.confidence}`;
        setDisabled(ui.list, m.disabled);
        setDisabled(ui.refresh, m.refreshDisabled);
        ui.list.title = m.title;
        ui.refresh.title = m.refreshTitle;
        ui.model = m;
    }

    function schedule() {
        if (scheduled) return;
        scheduled = true;
        env.setTimeout(render, 0);
    }

    // the result of this row's run, from the engine's states
    function onState(s) {
        if (!run || !s || s.req !== run.req) return;
        if (s.refused) {
            run.state = 'done';
            run.status = 'refused';
            run.detail = s.message || '';
        }
        else if (s.phase !== 'running') {
            const r = Array.isArray(s.results) ? s.results[0] : null;
            run.state = 'done';
            run.status = r ? r.status : '';
            run.detail = r ? [r.kind, r.detail, cappedText(r)].filter(Boolean).join(': ') : '';
        }
        schedule();
    }

    // the click lists only the animal the row shows: a selection the panel hasn't redrawn for yet is shown first
    function list() {
        const k = selectedKey(env.read);
        if (k !== key) {
            key = k;
            render();
            return;
        }
        const m = model();
        if (!ui || m.disabled || !key) return;
        const item = { key, print: fingerprint(env.read, key), price: m.ask, hours: hoursOf(get) };
        const started = env.engine.run('list', [item], { onRefused: onRefusedOf(get) });
        run = { req: started.req, state: 'working', key };
        render();
    }

    function refresh() {
        const m = model();
        const animal = animalOf(key);
        if (!ui || m.refreshDisabled || !animal) return;
        const p = env.market.refresh(animal.species);
        render();
        Promise.resolve(p).then(schedule, schedule);
    }

    function build(host) {
        const t = templates(host);
        if (!t) return false;
        ui = buildRow(env.doc, t);
        ui.list.addEventListener('click', list);
        ui.refresh.addEventListener('click', refresh);
        return true;
    }

    // the game's own trade actions are there: a button with a value that isn't in this row (its clone has one)
    function gameActions(host, own) {
        return Array.from(host.querySelectorAll('.ButtonWithValue_buttonInfo')).some(b => {
            for (let e = b; e && e !== host; e = e.parentNode) if (e === own) return false;
            return true;
        });
    }

    // the component hook's after(el): keep the row at the end of the panel's actions, shown only beside the game's own
    // trade actions; work out the row again when the selection changed. Cheap: a few DOM reads
    function keep(el) {
        const host = el.querySelector(ACTIONS);
        if (!host) return;
        const actions = gameActions(host, ui ? ui.row : null);
        if (!ui) {
            if (!actions || !build(host)) return;
            schedule();
        }
        if (ui.row.parentNode !== host || host.lastChild !== ui.row) host.appendChild(ui.row);
        ui.row.style.display = actions ? '' : 'none';
        // the game fills the new animal's price limits a moment after the selection: their arrival redraws the badge too
        const k = selectedKey(env.read);
        const lim = limitsOf(env.read);
        const shown = `${k}|${lim.min}|${lim.max}`;
        if (shown !== drawnFor) {
            drawnFor = shown;
            key = k;
            schedule();
        }
        hello();
    }

    if (env.engine && env.engine.onState) env.engine.onState(s => { onState(s); schedule(); });
    if (env.book && env.book.onChange) env.book.onChange(schedule);
    if (env.settings && env.settings.onChange) env.settings.onChange(schedule);

    return { keep, render, list, refresh, model, ui: () => ui };
}

// BEAST calls it once the script has imported (beast.js), after engine.js and market.js. Without BEAST's component
// hooks (an older BEAST) Quick List says so in BEAST's log and stays out; the rest of the mod goes on
export async function start(mod) {
    const { report } = await import('/js/beast/beast.js');
    let hooks;
    try {
        hooks = await import('/js/beast/hooks.js');
    } catch (e) {
        report('TradeCenterMaster', 'warn', 'Quick List needs BEAST\'s component hooks (E8)');
        return null;
    }
    const DS = await import('/js/common/core/DataStore.js');
    const read = (path, field) => {
        try {
            return DS.getValue(path, field);
        } catch (e) {
            return undefined;
        }
    };
    const q = createQuickList({
        doc: globalThis.document, read, engine: tcmEngine(), market: tcmMarket(), book: priceBook(), settings: mod.settings,
        now: () => Date.now(), setTimeout: (fn, n) => globalThis.setTimeout(fn, n), report,
    });
    hooks.addComponentHook({ mod: 'TradeCenterMaster', id: 'quicklist', root: ROOT, after: el => q.keep(el) });
    return q;
}
