// Trade Center Master: the parts both desks draw, so the Sales Desk (salesdesk.js) and the Trades Desk (tradesdesk.js)
// look and behave alike (UI list items 58, 59). The Sales Desk drew them first (UI list items 20-23, 30, 33, 39-49):
// - the band's Refresh prices (the game's Refresh List button) and search field (the game's InputField in search mode),
//   the shown and selected counts;
// - Refresh prices itself, species by species, and the panel's view of its progress with Stop;
// - the Bulk Actions panel's heading, its cards, Market Pricing with its pill, the stacked action buttons with their
//   value chips, a run's progress line;
// - the small pieces under them: the game's toggle options, small commands, round buttons and text boxes.
// Each desk keeps its own state and passes what a part needs. No game imports, so Node tests it.
import { ago } from './quicklist.js';
import { REFRESH_GAP_MS } from './market.js';
import { CAP_ICON, wheelRows } from './look.js';
import { fitTextEm, textEm } from './marketstats.js';

// the band's buttons, the game's (AnimalMarketMarket.js: Refresh List's icon); the search field's (InputField.js in
// search mode): the table follows the search 250 ms after the last key, as the game's (onSearchInputChange)
export const ICON_REFRESH_PRICES = 'img/icons/Icon_Info.svg';
export const ICON_TICK = 'img/icons/Icon_Tick.svg';
export const SEARCH_MS = 250;
// a desk's action buttons greyed, with this reason, while TCM's engine bridge (engine.js tcmEngine) hasn't started: a
// press would do nothing and say nothing (Kitten on #51)
export const NO_ENGINE = 'Trade Center Master\'s engine hasn\'t started';
// the value chips' CC icon, the game's ButtonWithValue's (AnimalStorageInfoPanel.js:320-321)
export const ICON_CC = 'img/icons/Icon_ConservationCutout.svg';
// Market Pricing's $ (the owner's mock-up: "Icon $"), its caret as the game's expand buttons (Button.js)
export const ICON_PRICING = 'img/icons/Icon_Cash_Symbol.svg';
export const ICON_EXPAND = 'img/shapes/shapes_caretfill.svg';
export const WHEEL_ROWS = 3;       // rows a wheel step scrolls

// a table's name cut to its column (S36b: Gameface draws no "…", so the narrower Species and Name columns cut names
// mid-letter): the cells' text measured in the game at 14.7px against a 19.27px rem, 1.311em to the rem; a column's room
// its width less its padding (0.35rem a side) and CELL_SPARE_EM; the whole name in the cell's tooltip. widthRem: the
// column's width in tcm.css (tests/css.test.mjs holds the two equal); weight: 'bold' (Name) or 'regular' (Species)
export const CELL_EM_PER_REM = 1.311;
export const CELL_PAD_REM = 0.35;
export const CELL_SPARE_EM = 0.1;     // the fonts measured in the game within about 1%
export function fitCell(cell, widthRem, weight, addTip) {
    const full = cell.textContent;
    const shown = fitTextEm(full, (widthRem - 2 * CELL_PAD_REM) * CELL_EM_PER_REM - CELL_SPARE_EM, weight);
    if (shown === full) return;
    cell.textContent = shown;
    if (typeof addTip === 'function') addTip(cell, full);
}

// A table's columns sized to their text at each draw (S36d; Impeccable's harden: "containers expand with text"): a
// fixed width guessed for a column's words ran "85 Underpriced" and "120 of 480" past their columns. Gameface never
// shrinks a flex item below its text and draws no "…" (min-width: 0 and text-overflow do nothing), so the widths are
// worked out here from the game font's advances. cellRem: the width a text needs in a cell, its padding and
// CELL_SPARE_EM: fitCell keeps a text that fits it whole
export function cellRem(text, weight) {
    return (textEm(text, weight) + CELL_SPARE_EM) / CELL_EM_PER_REM + 2 * CELL_PAD_REM;
}
// cols: [{ key, head (its heading, bold), texts (the column's cells), weight, name (a name column: takes what is
// left, cut with "…"), min (a name column's least width) }]; room: the rem these columns share. Each word column gets
// its widest text, heading included; the name columns share what is left, each up to its widest, any more to the last.
// When even the names' least leaves too little, the word columns give back toward their headings (their cells then cut,
// the whole text in the tooltip). -> { key: rem }
export function layoutColumns(cols, room) {
    const need = c => Math.max(cellRem(c.head, 'bold'), ...c.texts.map(t => cellRem(t, c.weight)));
    const words = cols.filter(c => !c.name);
    const names = cols.filter(c => c.name);
    const widths = {};
    for (const c of words) widths[c.key] = need(c);
    const sum = list => list.reduce((s, c) => s + widths[c.key], 0);
    const least = names.reduce((s, c) => s + (c.min || 0), 0);
    const over = sum(words) + least - room;
    if (over > 1e-9) {
        const spare = words.map(c => [c, widths[c.key] - cellRem(c.head, 'bold')]).filter(([, s]) => s > 0);
        const total = spare.reduce((s, [, x]) => s + x, 0);
        for (const [c, s] of spare) widths[c.key] -= Math.min(s, (over * s) / total);
    }
    let left = Math.max(0, room - sum(words));
    const wants = names.map(c => Math.max(c.min || 0, need(c)));
    const wanted = wants.reduce((s, w) => s + w, 0);
    names.forEach((c, i) => {
        if (i === names.length - 1) {
            widths[c.key] = Math.max(c.min || 0, left);
            return;
        }
        const others = names.slice(i + 1).reduce((s, o) => s + (o.min || 0), 0);
        const share = wanted <= left ? wants[i] : Math.max(c.min || 0, (left * wants[i]) / wanted);
        widths[c.key] = Math.min(share, Math.max(c.min || 0, left - others));
        left -= widths[c.key];
    });
    return widths;
}
// a cell at its layoutColumns width: the width set on it, no growing past it
export function sizeCell(cell, widthRem) {
    cell.style.width = `${widthRem}rem`;
    cell.style.flexGrow = '0';
}
// the % a rule takes, as its setting allows (database.tradecentermasterluadatabase.lua); Cut mine by % has no setting
// and is "less X%" as Undercut by is (pricing.js priceBy); Fixed's highest price
export const PCT_RANGE = Object.freeze({ recommended: [-50, 50], undercut: [0, 50], cutMine: [0, 50] });
export const FIXED_MAX = 1000000;
// the traffic light's text colours (fieldkit.css)
export const LEVEL_TEXT = Object.freeze({ good: 'BEAST_good', warn: 'BEAST_warn', bad: 'BEAST_bad' });
// the price rules' words in Market Pricing (UI list item 46), and the pill's label for a rule's figure
export const RULE_WORDS = Object.freeze({
    recommended: 'Recommended', suggested: 'Suggested', cheapest: 'Match cheapest', undercut: 'Undercut by', fixed: 'Fixed',
    cutMine: 'Cut mine by',
});
const FIGURE_WORDS = Object.freeze({ undercut: 'Undercut by', cutMine: 'Cut mine by', fixed: 'Price' });

// The rule a Market Pricing pick starts on: its figure from the settings (spec 5.2); Cut mine by % at 0%, as no setting
// holds it. setting(key) -> TCM's setting
export function ruleFor(kind, setting) {
    const n = key => Number(typeof setting === 'function' ? setting(key) : 0) || 0;
    return {
        kind,
        pct: kind === 'recommended' ? n('recommendedPct') : kind === 'undercut' ? n('undercutPct') : kind === 'cutMine' ? 0 : undefined,
        price: kind === 'fixed' ? n('fixedPrice') : undefined,
    };
}

// The parts. doc: the page's document; env: the desk's env (addTip, setTimeout); look: look.js createLook(doc);
// leave(): after a box is left, the desk reads the rows that came while it was typed in
export function createDeskParts({ doc, env, look, leave = () => {} }) {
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

    // a command (Select stale, Stop): the game's white button, small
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
            leave();
        });
        return b;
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

    // the shown count, and under it what is selected (UI list item 43: "selected", not "ticked"). { root, shown }: the
    // search redraws the shown count in place
    function counts(shownN, selectedN) {
        const root = el('div', 'TradeCenterMaster_counts');
        const shown = el('div', 'TradeCenterMaster_shown BEAST_text BEAST_soft', `${shownN} shown`);
        root.appendChild(shown);
        root.appendChild(el('div', 'TradeCenterMaster_selectedCount BEAST_text BEAST_strong', `${selectedN} selected`));
        return { root, shown };
    }

    // the game's search field (InputField.js in search mode, as on the Trading tab; UI list item 21): its magnifier,
    // its "Search..." prompt, its hover and focus looks, pink while it holds text, its X to clear. The desk's filter
    // follows the text SEARCH_MS after the last key (UI list item 23); set(text) redraws only the table, so the box
    // keeps its caret. text() -> the filter's text now; prompt: the words shown while it's empty
    function searchField(text, set, prompt = 'Search...') {
        const root = el('div', `TradeCenterMaster_searchField${text() ? ' TradeCenterMaster_hasText' : ''}`);
        root.appendChild(el('div', 'TradeCenterMaster_searchFill'));
        root.appendChild(el('div', 'TradeCenterMaster_searchFrame'));
        root.appendChild(el('div', 'TradeCenterMaster_searchIcon'));
        root.appendChild(el('div', 'TradeCenterMaster_searchPrompt', prompt));
        const input = el('input', 'TradeCenterMaster_search');
        input.type = 'text';
        input.value = text();
        input.maxLength = 40;
        root.appendChild(input);
        const clear = el('div', 'TradeCenterMaster_searchClear TradeCenterMaster_pick');
        root.appendChild(clear);
        let seq = 0;
        const mark = () => root.classList[input.value ? 'add' : 'remove']('TradeCenterMaster_hasText');
        const apply = () => {
            seq += 1;
            if (input.value === text()) return false;
            set(input.value);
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
                leave();
            }, 0);
        });
        clear.addEventListener('click', () => {
            input.value = '';
            mark();
            apply();
        });
        return root;
    }

    // the panel's title on the darker strip across its top (UI list items 44, 49)
    const heading = text => el('div', 'TradeCenterMaster_paneHeading BEAST_title', text);

    // the cards in their own box, the wheel scrolling them as the table's (Lilith on #41). top() -> the scroll kept;
    // onScroll(top) keeps it
    function cardList(cards, top, onScroll) {
        const vp = el('div', 'TradeCenterMaster_cards');
        const list = el('div', 'TradeCenterMaster_cardList');
        for (const c of cards) list.appendChild(c);
        vp.appendChild(list);
        wheelRows(vp, WHEEL_ROWS, onScroll, { hide: env.hideTip });
        env.setTimeout(() => { vp.scrollTop = top(); }, 0);
        return vp;
    }

    // a selected animal's card: its name, its species at the right; under them its values (cardValue); a click
    // deselects it
    function card(name, species, values, onClick) {
        const c = el('div', 'TradeCenterMaster_card TradeCenterMaster_pick');
        const top = el('div', 'TradeCenterMaster_cardTop');
        top.appendChild(el('div', 'TradeCenterMaster_cardName BEAST_text BEAST_strong', name));
        top.appendChild(el('div', 'TradeCenterMaster_cardSpecies BEAST_text BEAST_soft', species));
        c.appendChild(top);
        const row = el('div', 'TradeCenterMaster_cardValues');
        for (const v of values) row.appendChild(v);
        c.appendChild(row);
        env.addTip(c, 'Click to deselect');
        c.addEventListener('click', onClick);
        return c;
    }
    // a card's value: its action's icon (UI list item 45), the game's lock and why when the cap holds it down (item 54),
    // the value bold, in a colour class when it has one (item 52)
    function cardValue(mode, icon, text, cls = '', capTipText = null) {
        const v = el('div', `TradeCenterMaster_cardValue TradeCenterMaster_cardValue_${mode}`);
        v.appendChild(look.icon(icon, 'TradeCenterMaster_cardIcon'));
        if (capTipText) {
            v.appendChild(look.icon(CAP_ICON, 'TradeCenterMaster_capIcon'));
            env.addTip(v, capTipText);
        }
        v.appendChild(el('div', `TradeCenterMaster_cardText BEAST_text BEAST_strong${cls ? ` ${cls}` : ''}`, text));
        return v;
    }

    // one of the game's stacked action buttons (AnimalStorageInfoPanel.js onGetActionsContent): full width, its icon,
    // its words, its value at the right as the game's ButtonWithValue; faded with its reason as a tooltip
    // value: words, or { text, icon } for the game's value chip (a cream StatItem with the currency's icon)
    function actionButton(mode, icon, label, value, reason, fn) {
        const b = el('div', `BEAST_button TradeCenterMaster_pick TradeCenterMaster_go TradeCenterMaster_go_${mode}${reason ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(icon, 'TradeCenterMaster_goIcon'));
        b.appendChild(el('div', 'TradeCenterMaster_buttonLabel', label));
        if (value) {
            const v = el('div', 'TradeCenterMaster_goValue');
            if (typeof value === 'object' && value.icon) v.appendChild(look.icon(value.icon, 'TradeCenterMaster_valueIcon'));
            v.appendChild(el('div', 'TradeCenterMaster_valueText', typeof value === 'object' ? value.text : value));
            b.appendChild(v);
        }
        if (reason) env.addTip(b, reason);
        b.addEventListener('click', () => {
            if (!reason) fn();
        });
        return b;
    }

    // a run's progress and Stop (spec 7.2), or the last run's result. going: the progress words while a run goes, else
    // null
    function runLine(p, going, onStop, last) {
        if (going) {
            const line = el('div', 'TradeCenterMaster_sideLine');
            line.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', going));
            line.appendChild(action('Stop', onStop));
            p.appendChild(line);
        } else if (last) p.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', last));
    }

    // Market Pricing (UI list item 46): the game's drop-down (DropDown.js: an icon, the label, the value and its caret,
    // the choices in a menu under it), with the $ icon; under it a pill for the rule's figure, the checkmark icon:
    // a % rule's % between − and + (the game's NumericStepper, its value typed too), Fixed's price typed, N/A for
    // Suggested and Match cheapest. m: { rules (the desk's, each { kind }), rule() -> the rule now, open() -> the menu
    // open, update({ rule, open }) -> the desk takes them and redraws }
    function pricing(m) {
        const g = el('div', 'TradeCenterMaster_pricing');
        const drop = el('div', `TradeCenterMaster_control TradeCenterMaster_dropdown TradeCenterMaster_pick${m.open() ? ' BEAST_on' : ''}`);
        drop.appendChild(look.icon(ICON_PRICING, 'TradeCenterMaster_controlIcon'));
        drop.appendChild(el('div', 'TradeCenterMaster_controlLabel BEAST_text', 'Market Pricing'));
        drop.appendChild(el('div', 'TradeCenterMaster_controlValue BEAST_text BEAST_strong', RULE_WORDS[m.rule().kind]));
        drop.appendChild(look.icon(ICON_EXPAND, 'TradeCenterMaster_expand'));
        drop.addEventListener('click', () => m.update({ open: !m.open() }));
        g.appendChild(drop);
        if (m.open()) {
            const menu = el('div', 'TradeCenterMaster_menu');
            for (const def of m.rules) {
                const item = el('div', `TradeCenterMaster_menuItem BEAST_text TradeCenterMaster_pick${m.rule().kind === def.kind ? ' BEAST_on' : ''}`, RULE_WORDS[def.kind]);
                item.addEventListener('click', () => {
                    m.update(m.rule().kind !== def.kind ? { rule: ruleFor(def.kind, env.setting), open: false } : { open: false });
                });
                menu.appendChild(item);
            }
            g.appendChild(menu);
        }
        g.appendChild(adjuster(m));
        return g;
    }
    function adjuster(m) {
        const k = m.rule().kind;
        const a = el('div', 'TradeCenterMaster_control TradeCenterMaster_adjust');
        a.appendChild(look.icon(ICON_TICK, 'TradeCenterMaster_controlIcon'));
        a.appendChild(el('div', 'TradeCenterMaster_controlLabel BEAST_text', FIGURE_WORDS[k] || 'Adjust price'));
        if (PCT_RANGE[k]) {
            const pct = Number(m.rule().pct) || 0;
            const set = n => {
                const [lo, hi] = PCT_RANGE[k];
                m.update({ rule: { ...m.rule(), pct: Math.max(lo, Math.min(hi, Math.round(n))) } });
            };
            a.appendChild(stepButton('−', () => set(pct - 1), 'TradeCenterMaster_stepDown'));
            a.appendChild(box(`${pct}%`, v => {
                const n = Number(String(v).replace(/[^\d.-]/g, ''));
                set(Number.isFinite(n) ? n : pct);
            }, 'TradeCenterMaster_stepValue'));
            a.appendChild(stepButton('+', () => set(pct + 1), 'TradeCenterMaster_stepUp'));
        } else if (k === 'fixed') {
            a.appendChild(box(m.rule().price || '', v => {
                const n = Number(String(v).replace(/[^\d.]/g, ''));
                m.update({ rule: { ...m.rule(), price: Number.isFinite(n) ? Math.max(0, Math.min(FIXED_MAX, n)) : 0 } });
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

    return {
        el, chip, action, toggle, divider, box, iconButton, counts, searchField, heading, cardList, card, cardValue,
        actionButton, runLine, pricing,
    };
}

// Refresh prices (UI list items 20, 26, 33): the game's Refresh List button, its icon and words; it refreshes every
// species shown, one after another, REFRESH_GAP_MS apart (Lua refuses one within 3 s of the last); its tooltip says how
// old each one's prices are. While it runs the panel shows its progress (view) and Stop ends it after the species now.
// o: { env (market, book, now, names, report, addTip, setTimeout), parts (createDeskParts), look, who (the desk's name
// for the log), idle() -> no run going on the desk, render(), renderPanel(), typing(), ended() (after a refresh
// ends, before its log line: the desk's queued work), done(text) (the last result's words; the desk reads its rows
// again and redraws) }
export function createPriceRefresh(o) {
    const { env, parts, look } = o;
    const { el } = parts;
    let R = null;       // { species, done (the species now, its index), page, pages, listings, part, parts, range, results, stop }
    // a refresh paging the Market, this desk's or another's: no run starts meanwhile (Kitten on #39)
    const busy = () => !!R || !!(env.market && typeof env.market.busy === 'function' && env.market.busy());

    function tip(species) {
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

    // the band's button. species() -> the species shown now: the search redraws the table without the band, so the
    // button reads them at the press and its tooltip at the hover (Lilith on #39)
    function button(species) {
        const off = !o.idle() || !env.market || !species().length || busy();
        const label = R ? `Refreshing ${R.done + 1} of ${R.species.length}` : 'Refresh prices';
        const b = el('div', `BEAST_button BEAST_secondary TradeCenterMaster_minor TradeCenterMaster_pick TradeCenterMaster_refreshPrices${off ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(ICON_REFRESH_PRICES));
        b.appendChild(el('div', 'TradeCenterMaster_buttonLabel', label));
        env.addTip(b, () => tip(species()));
        b.addEventListener('click', () => {
            const list = species();
            if (o.idle() && env.market && list.length && !busy()) start(list);
        });
        return b;
    }

    async function start(species) {
        if (R || !o.idle() || !env.market || !species.length) return;
        R = { species, done: 0, page: 0, pages: 0, listings: 0, part: 0, parts: 0, range: null, results: [], stop: false };
        o.render();
        const failed = [];
        for (let i = 0; i < species.length && !R.stop; i += 1) {
            if (i > 0) await new Promise(res => env.setTimeout(res, REFRESH_GAP_MS));
            if (R.stop) break;
            Object.assign(R, { done: i, page: 0, pages: 0, listings: 0, part: 0, parts: 0, range: null });
            if (!o.typing()) o.render();
            let r;
            try {
                r = await env.market.refresh(species[i], p => {
                    if (!R || !p) return;
                    // Deep Market Refresh: the read going, of four, and its Fertility range
                    Object.assign(R, { page: p.page, pages: p.pages, listings: p.listings, part: p.part || 0, parts: p.parts || 0, range: p.range || null });
                    if (!o.typing()) o.renderPanel();
                });
            } catch (e) {
                r = { complete: false, reason: String((e && e.message) || e) };
            }
            const ok = !!(r && r.complete);
            // a Deep Market Refresh read not whole names its Fertility range
            const why = ok ? '' : `${(r && r.reason) || 'failed'}${r && r.range ? ` (Fertility ${r.range[0]}–${r.range[1]})` : ''}`;
            R.results.push({ species: species[i], ok, listings: ok ? Number(r.listings) || 0 : 0, reason: why });
            if (!ok) failed.push(`${env.names.species(species[i])}: ${why}`);
        }
        const stopped = R.stop && R.results.length < species.length ? R.results.length : null;
        R = null;
        if (typeof o.ended === 'function') o.ended();
        const words = [];
        if (stopped !== null) words.push(`Refresh stopped after ${stopped} of ${species.length} species`);
        if (failed.length) words.push(`Not refreshed: ${failed.join(', ')}`);
        env.report('info', `${o.who}: Refresh prices, ${species.length} species${stopped !== null ? `, stopped after ${stopped}` : ''}${failed.length ? `; ${failed.join(', ')}` : ''}`);
        o.done(words.join('; '));
    }

    // the panel while it runs (UI list item 33; the owner's mock-up): the species now with its pages, the species
    // count, each species done with its listings (or "not refreshed", why in a tooltip), the one now with its listings
    // so far, the ones still to come; Stop ends it after the species now. The actions come back when it ends
    function view(p) {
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
        p.appendChild(parts.heading('Refreshing prices'));
        p.appendChild(line(name(R.species[R.done]), R.pages ? `page ${R.page} of ${R.pages}` : 'starting', 'BEAST_strong'));
        p.appendChild(bar(R.pages ? R.page / R.pages : 0));
        // Deep Market Refresh: which of the four Fertility reads
        if (R.parts && R.range) p.appendChild(line(`Fertility ${R.range[0]}–${R.range[1]}`, `read ${R.part} of ${R.parts}`));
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
        strip.appendChild(parts.action(R.stop ? 'Stopping after this species' : 'Stop', () => {
            if (R) {
                R.stop = true;
                o.renderPanel();
            }
        }, 'TradeCenterMaster_refreshStop'));
        p.appendChild(strip);
    }

    return { busy, going: () => !!R, now: () => R, tip, button, start, view };
}
