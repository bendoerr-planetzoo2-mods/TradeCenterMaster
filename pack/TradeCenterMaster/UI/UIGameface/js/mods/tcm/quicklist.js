// Trade Center Master: Quick List (spec 5; release 1 plan T7). One row in the game's storage panel, after its last action
// button (Send to Trading): Quick List lists the selected animal at the default price (5.2), with the default Duration
// and If refused; its badge is that price with the CC icon, and the Recommended price's confidence as a dot (3.10); a
// round button is Refresh prices for the animal's species, its tooltip how long ago. The magnifier comes with Market
// Insights (T11).
//
// The row goes in through BEAST's component hooks (E8) and is made of clones of the panel's own buttons (its Quick trade
// button and a round one), so it looks native (spec 1.3). It shows only beside the game's own trade actions: not in the
// rehome-only view, nor while the panel shows its trade options. Disabled (5.3): no single animal selected, a price of 0
// (3.8), a run or a refresh going, not in an online Franchise, or while the game greys out its own Send to Trading. The
// button shows its own run: working, then the result. Its tooltips are drawn as the game's, as Gameface draws no `title`.
// No status panel, no explanations. No game imports at the top, so Node tests it.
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
export const ICON_LENS = 'img/icons/IconInspect.svg';   // the magnifier: Market Insights for the animal (spec 5.1; T11)
export const TRADE_ICON = 'IconTrade.svg';   // the game's Send to Trading, known by its icon
export const HELLO_MS = 60000;      // how long the engine's "online" holds before it's asked again
export const TIP_MS = 3000;         // a tooltip hides after this, as the game's (Tooltip.js TooltipAutoHide): a panel
                                    // closed under the mouse sends no mouseleave
export const RECHECK_MS = 250;      // while the row is in the panel, it looks at the panel's actions again this often:
                                    // the hook misses some of the game's changes there (S26e)
const STORAGE = ['hubAnimalsData', 'animalStorageData'];
const LISTING = ['animalTradeListingData'];
const TRANSIENT = ['hover', 'down', 'focused', 'disabled', 'toggled'];

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// the default price rule (spec 5.2), from TCM's settings. Quick release ×'s choice there is releaseTimes: BEAST's settings
// page shows a choice as it is, and If refused has a release of its own (Kitten on #63)
export function ruleOf(get) {
    switch (get('priceRule')) {
        case 'suggested': return { kind: 'suggested' };
        case 'cheapest': return { kind: 'cheapest', pct: num(get('cheapestPct'), 0) };
        case 'fixed': return { kind: 'fixed', price: num(get('fixedPrice'), 0) };
        case 'place': return { kind: 'place', pct: num(get('placePct'), 25) };
        case 'releaseTimes': return { kind: 'release', times: num(get('releaseTimes'), 10) };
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

// what Quick release pays for the selected animal, or undefined: the game gives it for that one only (spec 3.11)
export function releaseOf(read) {
    const v = read(LISTING, 'quickReleasePrice');
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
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

// BEAST's log line for a click: the badge and the price sent, and the limits the badge was worked out from (the
// model's own reading), so a session can see whether a click came while the page still held the last animal's limits
// (BEAST#73, S26d a0)
export function clickLine(key, m, req) {
    const n = v => (typeof v === 'number' ? String(v) : '-');
    return `Quick List ${key} (${req}): badge ${n(m.price)}, sent ${n(m.ask)}, limits ${n(m.limits.min)} to ${n(m.limits.max)}`;
}
// and for a click that only redrew the row, as it still showed another animal: the event a0 looks for (Kitten on #21)
export const redrawLine = (k, shown) => `Quick List ${k}: the click redrew first (the row showed ${shown})`;

// what the run's result shows on the button
export const RESULT_LABEL = Object.freeze({ listed: 'Listed', refused: 'Refused', traded: 'Quick traded', released: 'Released' });
export const LABEL = 'Quick List';
export const WORKING = 'Listing';
export const NOT_LISTED = 'Not listed';

// the row's model, from plain inputs. run: { state: 'working' | 'done', status, detail } of this row's own run, or null.
// ask: the rule's price unheld, which the job sends: the engine holds the price to the limits it reads for the row it
// selected (tcm.engine.lua priceFor), both ways. The game writes a selection's listing data, the limits and Quick
// release's figure, during its own select call, in the same frame as the selected ID (plan row 31: S31, S37 test 4).
// price: the badge's, ask held the same way to the limits as read now, so it is what the engine lists unless the limits
// are stale (Old Man on #17)
export function quickModel(i) {
    const animal = i.animal || null;
    const ask = animal ? priceBy(i.rule, animal, i.listings, { release: i.release }) : 0;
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
    // tradeOff: the game greys out its own Send to Trading (an infant, S26)
    const disabled = !animal || !(price > 0) || working || !!i.busy || !!i.refreshing || i.online === false || !!i.tradeOff;
    const refreshTitle = typeof i.refreshedAt === 'number' ? `Refreshed ${ago(i.now - i.refreshedAt)}` : 'Not refreshed';
    return {
        price, ask, limits: i.limits || {}, confidence, label, title, disabled,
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

// the panel's own buttons to copy: its first button with a value (Quick trade), and a round one; null when absent.
// Quick trade's value comes a moment after the panel opens, so it is copied only once it holds its value (S26)
export function templates(host) {
    const buttons = Array.from(host.querySelectorAll('.Button_root'));
    const value = buttons.find(b => b.querySelector('.ButtonWithValue_buttonValue'));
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
    // beside a round button the game's wide button is `flex` (Send to Zoo's row), where Quick trade alone is `stretch`
    each(list, e => {
        if (e.classList && e.classList.contains('stretch')) {
            e.classList.remove('stretch');
            e.classList.add('flex');
        }
    });
    list.classList.add('TradeCenterMaster_quickListButton');
    const label = list.querySelector('.Button_label');
    if (label) label.textContent = LABEL;
    setIcon(list, '.Button_icon', ICON_LIST);
    const value = list.querySelector('.ButtonWithValue_buttonValue');
    if (value) setIcon(value, '.StatItem_icon', ICON_CC);
    const valueText = value ? value.querySelector('.StatItem_value') : null;
    // the dot left of the value, in the button's info row: inside the value's box it didn't show, and at its right the
    // button's round end cut it (S26)
    const dot = doc.createElement('div');
    dot.className = 'TradeCenterMaster_dot';
    const info = list.querySelector('.ButtonWithValue_buttonInfo');
    if (info) info.insertBefore(dot, info.firstChild);
    const refresh = copy(t.round);
    refresh.classList.add('TradeCenterMaster_refreshButton');
    setIcon(refresh, '.Button_icon', ICON_REFRESH);
    const lens = copy(t.round);
    lens.classList.add('TradeCenterMaster_lensButton');
    setIcon(lens, '.Button_icon', ICON_LENS);
    row.appendChild(list);
    row.appendChild(refresh);
    row.appendChild(lens);
    return { row, list, label, valueText, dot, refresh, lens };
}

// el is inside own, looking up no further than host
function inside(el, host, own) {
    for (let e = el; e && e !== host; e = e.parentNode) if (e === own) return true;
    return false;
}

// a tooltip as the game draws one (Tooltip.js TooltipContent, its classes), above a point: the row's own, as the game's
// is a preact component
export function buildTip(doc) {
    const el = (tag, cls) => {
        const e = doc.createElement(tag);
        e.className = cls;
        return e;
    };
    const root = el('div', 'TradeCenterMaster_tip');
    const box = el('div', 'Tooltip_root positionTop hasBody');
    const content = el('div', 'Tooltip_content positionTop hasBody');
    const body = el('div', 'Tooltip_body positionTop hasBody');
    const label = el('div', 'Tooltip_label');
    content.appendChild(el('span', 'Tooltip_bg positionTop hasBody'));
    content.appendChild(el('span', 'Tooltip_border positionTop hasBody'));
    body.appendChild(label);
    content.appendChild(body);
    box.appendChild(content);
    root.appendChild(box);
    return { root, label };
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
    let drawnPrint = '';        // and the print of the animal at it, as the row shows it
    let drawnFor = '';          // the selection, its animal, price limits and Send to Trading's state the row was last
                                // worked out for
    let tradeOff = false;       // the game's Send to Trading is greyed out
    let run = null;             // this row's run: { req, state, status, detail, key, print, away }; away: the row was
                                // out of view for any reason (the listed view, trade options, a move, a rebuild). It
                                // belongs to the animal it listed, its key and print: row keys change hands when the
                                // game rebuilds the list (S26e, animal_39), so a key alone would hand "Refused" to the
                                // next animal at it (follow-up i, Lilith on BEAST#74)
    let online;                 // the engine's last "online"
    let helloAt = -Infinity;
    let scheduled = false;
    let lastEl = null;          // the panel the hook last ran on, while its actions are there
    let rechecking = false;     // a look again is due
    let lookFailed = false;     // a look threw: no more looks on this page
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
            release: releaseOf(env.read),
            run: run && run.key === key && run.print === fingerprint(env.read, key) ? run : null,
            busy: busy(),
            refreshing: !!(env.market && env.market.busy()),
            tradeOff,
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
        setDisabled(ui.lens, !animalOf(key));
        ui.list.title = m.title;
        ui.refresh.title = m.refreshTitle;
        ui.lens.title = 'Market Insights';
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
            // a price held to a limit: the engine's detail says so ("held to the game's max", tcm.engine.lua)
            run.detail = r ? [r.kind, r.detail].filter(Boolean).join(': ') : '';
        }
        schedule();
    }

    // the click lists only the animal the row shows: a selection the panel hasn't redrawn for yet, or another animal at
    // the same key after the game rebuilt its list, is shown first (Kitten on #23)
    function list() {
        const k = selectedKey(env.read);
        const p = k ? fingerprint(env.read, k) : '';
        if (k !== key || p !== drawnPrint) {
            if (env.report) env.report('TradeCenterMaster', 'info', redrawLine(k, k !== key ? key : `another animal at ${k}`));
            key = k;
            drawnPrint = p;
            render();
            return;
        }
        const m = model();
        if (!ui || m.disabled || !key) return;
        const item = { key, print: fingerprint(env.read, key), price: m.ask, hours: hoursOf(get) };
        const started = env.engine.run('list', [item], { onRefused: onRefusedOf(get) });
        run = { req: started.req, state: 'working', key, print: item.print };
        if (env.report) env.report('TradeCenterMaster', 'info', clickLine(key, m, started.req));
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
        // the magnifier opens Market Insights on this animal (spec 5.1)
        ui.lens.addEventListener('click', () => {
            if (key && animalOf(key) && typeof env.openInsights === 'function') env.openInsights(key);
        });
        for (const b of [ui.list, ui.refresh, ui.lens]) {
            b.addEventListener('mouseenter', () => hover(b, true));
            b.addEventListener('mouseleave', () => hover(b, false));
        }
        return true;
    }

    // a hovered button: the game's hover look, and its tooltip (the game draws no `title`, S26)
    let tip = null;
    let tipSeq = 0;
    function hover(b, on) {
        for (const x of ui ? [ui.list, ui.refresh, ui.lens] : []) {
            each(x, e => {
                if (e.classList && !e.classList.contains('TradeCenterMaster_dot')) {
                    if (on && x === b) e.classList.add('hover');
                    else e.classList.remove('hover');
                }
            });
        }
        if (on) render();
        const text = on && b ? b.title : '';
        const seq = ++tipSeq;
        if (!text) {
            if (tip) tip.root.style.display = 'none';
            return;
        }
        if (!tip) tip = buildTip(env.doc);
        tip.label.textContent = text;
        const r = b.getBoundingClientRect();
        tip.root.style.left = `${r.left + r.width}px`;
        tip.root.style.top = `${r.top}px`;
        tip.root.style.display = '';
        if (tip.root.parentNode !== env.doc.body) env.doc.body.appendChild(tip.root);
        env.setTimeout(() => {
            if (seq === tipSeq) tip.root.style.display = 'none';
        }, TIP_MS);
    }

    // the game's own trade actions are there: a button with a value that isn't in this row (its clone has one)
    function gameActions(host, own) {
        return Array.from(host.querySelectorAll('.ButtonWithValue_buttonInfo')).some(b => !inside(b, host, own));
    }

    // the game's own Send to Trading is greyed out: Quick List is too (S26: an infant)
    function gameTradeOff(host, own) {
        for (const b of Array.from(host.querySelectorAll('.Button_root'))) {
            const icon = inside(b, host, own) ? null : b.querySelector('.Button_icon');
            if (icon && String(icon.getAttribute('style') || '').includes(TRADE_ICON)) return b.classList.contains('disabled');
        }
        return false;
    }

    // The hook doesn't hear every change of the panel's actions: the game draws "Connecting" during its rename, and the
    // Quick trade confirm, in their place, and its buttons again after, with no update the hook runs on (S26e: the row
    // stayed hidden after a rename until another selection, and stayed shown under the confirm). So while the panel's
    // actions container is there, row or not yet, keep runs again every RECHECK_MS: the same few DOM reads. It stops
    // once the panel goes: the container is a component (FDiv, AnimalStorageInfoPanel.js:127), whose base preact takes
    // out of the panel on unmount (preact.js:711, build 27123509), so keep finds none and returns before it looks again.
    // A look runs outside E8's guard, so any throw from keep, on either path, ends the looks for good (keep): a fault
    // can't repeat every RECHECK_MS, nor leave looks running once E8 switches the hook off. A timed throw is reported
    // once; a hook one still goes to E8, which counts it (Old Man, Lilith on #22)
    function recheck() {
        if (rechecking || lookFailed) return;
        rechecking = true;
        env.setTimeout(() => {
            rechecking = false;
            if (lookFailed || !lastEl) return;
            try {
                keep(lastEl);
            } catch (e) {
                lookFailed = true;
                if (env.report) env.report('TradeCenterMaster', 'warn', `Quick List stopped looking at the panel again: ${(e && e.message) || e}`);
            }
        }, RECHECK_MS);
    }

    // the component hook's after(el), and each look's: any throw ends the looks, and goes on to the caller (recheck)
    function keep(el) {
        try {
            keepRow(el);
        } catch (e) {
            lookFailed = true;
            throw e;
        }
    }

    // keep the row at the end of the panel's actions, shown only beside the game's own trade actions; work out the row
    // again when the selection changed. Cheap: a few DOM reads, and it must stay so: it also runs every RECHECK_MS while
    // the panel is open (recheck), not only on the game's updates
    function keepRow(el) {
        lastEl = el;
        const host = el.querySelector(ACTIONS);
        // the game's preact, unmounting the last panel, took the row apart: it removes an element without its mark from
        // its parent, and that element's children too (preact.js:436-457, build 27123509). So the row is built again from
        // this panel's buttons (a tooltip left showing hides on its timer). The row was out of view meanwhile
        if (ui && ui.list.parentNode !== ui.row) {
            ui = null;
            if (run) run.away = true;
        }
        const actions = !!host && gameActions(host, ui ? ui.row : null);
        // after a listing the panel shows the game's listed view, with no trade actions, until Cancel Trade (S26). Its
        // storage view back, "Listed" is no longer true: the button reads Quick List again (S26 follow-up b). A refusal
        // never leaves the storage view, so "Refused" stays
        if (run && !actions) run.away = true;
        else if (run && run.away && run.status === 'listed') {
            run = null;
            schedule();
        }
        if (!host) {
            lastEl = null;
            return;
        }
        // before the build: a first hook call under Connecting or the confirm builds no row, and the look must still
        // come, or the row never shows when the buttons come back (Lilith on #22)
        recheck();
        if (!ui) {
            if (!actions || !build(host)) return;
            schedule();
        }
        if (ui.row.parentNode !== host || host.lastChild !== ui.row) host.appendChild(ui.row);
        ui.row.style.display = actions ? '' : 'none';
        // the game fills the new animal's price limits a moment after the selection: their arrival redraws the badge too.
        // So does another animal at the same key (run)
        const k = selectedKey(env.read);
        const lim = limitsOf(env.read);
        tradeOff = gameTradeOff(host, ui.row);
        const p = k ? fingerprint(env.read, k) : '';
        const shown = `${k}|${p}|${lim.min}|${lim.max}|${tradeOff}`;
        if (shown !== drawnFor) {
            drawnFor = shown;
            key = k;
            drawnPrint = p;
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
        openInsights: slot => import('/js/mods/tcm/insights.js').then(m => m.openInsights({ slot })),
    });
    hooks.addComponentHook({ mod: 'TradeCenterMaster', id: 'quicklist', root: ROOT, after: el => q.keep(el) });
    return q;
}
