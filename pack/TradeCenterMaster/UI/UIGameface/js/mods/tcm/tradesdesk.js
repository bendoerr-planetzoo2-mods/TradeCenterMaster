// Trade Center Master: the Trades Desk page (spec 4; release 1 plan T10). A BEAST page (E1) opened from the second
// of TCM's buttons in the Storage and Trading tabs' headers (toolbar.js). BEAST draws the frame: the title "Trade Center
// Master - Trades Desk", the gear and the X; Esc closes the desk only.
//
// The player's own live listings: the storage rows on the market (reprice.js). On the left the species with their
// listing count, the stale, watch and expiring counts in its tooltip; in the middle Show, Expiring < 1h, the shown count and Tick stale, then
// the table with its heading's tick box for all shown (spec 4.4); on the right the tabs Reprice and Unlist, the ticked count,
// for Reprice the price rules (all six), Duration and the totals before and after, the go button, and at the bottom
// Refresh prices, its tooltip how long ago each species was refreshed.
// - Reprice takes each listing off (the engine's unlist job), waits SETTLE_MS at the least and then until each reads
//   back in storage (BACK_WAIT_MS at most), finds each again by its row key, else by its print, and lists it at its new
//   price (the list job). A new price of 0 never takes a listing off (spec 3.8); one equal to its asking price isn't
//   taken off either. A Stop, or an unlist that didn't finish, lists nothing again. A run's results are matched to its
//   animals by their place in the job, never by key (Old Man on #26).
// - Ticks are kept by BEAST's row key, as the Sales Desk's; a job takes each animal's slot from the desk's last read
//   and its print from the row (Kitten on #25).
// - No explanations (spec 1.3): labels, numbers and tooltips; the staleness formula is the Staleness column's tooltip.
// No game imports at the top, so Node tests it.
import { cells, CONFIDENCE_LEVELS, deskRow } from './deskrows.js';
import { byPlace, doneCount, DURATIONS, moneyText, resultText } from './deskactions.js';
import { ago, hoursOf, ruleOf } from './quicklist.js';
import { createTips, printOfRow, typingIn } from './salesdesk.js';
import { KINDS, MARKET_ROOT, STORAGE_ROOT, toolbarOf } from './toolbar.js';
import { COLUMN_LOOK, CONFIDENCE_WORDS, createLook, wheelRows } from './look.js';
import {
    assess, BACK_CHECK_MS, BACK_WAIT_MS, filterRows, foundAgain, FORMULA, isListing, newPrice, planReprice, relistJob, RULES,
    SETTLE_MS, SHOW, sortRows, spanText, speciesCounts, TABS, unlistJob, VERDICTS, vsText,
} from './reprice.js';

export const PAGE = 'TradesDesk';
export const ICON_REFRESH = 'img/icons/Icon_Cycle.svg';
export { REFRESH_GAP_MS } from './market.js';
import { REFRESH_GAP_MS } from './market.js';
export const REDRAW_MS = 250;
const WHEEL_ROWS = 3;
// the table's columns (spec 4.4): the animal's in the shared look (look.js), the listing's own after them, with their
// heading word and weight (UI pass step 4)
// the Sales Desk's order for the animal's columns (UI list item 22), then the listing's own
// no V, L, F, I: the room goes to the listing's own (UI list item 56)
export const COLUMNS = [
    ['species', 'Species'], ['animal', 'Animal'], ['sex', 'Sex'], ['age', 'Maturity'], ['rating', 'Rating'], ['genes', 'Genes'],
    ['morph', 'Colour morph'], ['asking', 'Asking'],
    ['vs', 'vs Rec.'], ['confidence', 'Confidence'], ['line', 'In line'], ['market', 'On market'],
    ['stale', 'Staleness'], ['new', 'New price'],
];
const OWN_WEIGHT = Object.freeze({ asking: 'BEAST_strong', vs: 'BEAST_soft', line: 'BEAST_soft', market: 'BEAST_soft', stale: 'BEAST_soft', new: 'BEAST_strong' });
const RUN_WORDS = { unlist: 'Unlisting', off: 'Taking off', settle: 'Waiting', relist: 'Listing' };
const groups = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// env: { document, page (BEAST page), data() -> BEAST's storage rows, book() -> the price book (forSpecies,
//        refreshedAt), names: { animal, species, morph }, engine (tcmEngine), market (tcmMarket: refresh, busy),
//        printOf(row), setting(key), report(level, text), addTip, hideTip, typing(), setTimeout, clearTimeout, now() }
export function createTradesDesk(env) {
    const doc = env.document;
    let filters = { species: null, show: 'all', expiring: false };
    let rows = [];                  // [{ row (desk row), a (assessed) }], listings only
    let tab = 'reprice';
    let opts = { rule: { kind: 'recommended', pct: -3 }, hours: 'max' };
    let run = null;                 // { mode, phase, req, rowKeys (in the order sent), total, done, want, off, hours, timer }
    let refreshing = null;          // { species: [...], at }
    let lastResult = '';
    let scroll = 0;
    let pending = false;
    let redrawTimer = null;
    const ticked = new Set();       // BEAST row keys
    const typing = () => typeof env.typing === 'function' && env.typing();
    const listingsOf = species => {
        const book = env.book();
        return book ? book.forSpecies(species) : [];
    };

    const look = createLook(doc);
    function el(tag, cls, text) {
        const e = doc.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }

    // a choice: an option of the game's segmented toggle, Rose Pink when chosen (as the Sales Desk's)
    function chip(label, on, fn) {
        const c = el('div', `BEAST_option TradeCenterMaster_pick${on ? ' BEAST_on TradeCenterMaster_on' : ''}`, label);
        c.addEventListener('click', fn);
        return c;
    }

    // a command: the game's white button, small
    function action(label, fn) {
        const c = el('div', 'BEAST_button BEAST_secondary TradeCenterMaster_minor TradeCenterMaster_pick', label);
        c.addEventListener('click', fn);
        return c;
    }

    function toggle(items, cls = '') {
        const t = el('div', `BEAST_toggle TradeCenterMaster_toggle${cls ? ` ${cls}` : ''}`);
        for (const i of items) t.appendChild(i);
        return t;
    }
    const divider = () => el('div', 'BEAST_divider');

    function box(value, commit, cls) {
        const b = el('input', `TradeCenterMaster_box BEAST_text ${cls}`);
        b.type = 'text';
        b.value = value == null ? '' : String(value);
        b.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.keyCode === 13) commit(b.value);
        });
        b.addEventListener('blur', () => {
            commit(b.value);
            if (pending) {
                pending = false;
                refresh();
                render();
            }
        });
        return b;
    }

    // the listings among BEAST's storage rows, each assessed against its species' last refresh
    function refresh() {
        const out = [];
        for (const d of env.data()) {
            const r = deskRow(d, {});
            if (!r) continue;
            if (!isListing(r)) {
                // off the market: a length on record is that listing's, over now (Lilith on #27)
                if (env.engine && typeof env.engine.forgetListed === 'function') env.engine.forgetListed(env.printOf(r));
                continue;
            }
            r.displayName = env.names.animal(r.animal.name);
            const hours = env.engine && typeof env.engine.listedHours === 'function' ? env.engine.listedHours(env.printOf(r)) : undefined;
            out.push({ row: r, a: assess(r, listingsOf(r.species), hours) });
        }
        rows = sortRows(out);
        const keys = new Set(rows.map(x => x.row.key));
        for (const k of [...ticked]) if (!keys.has(k)) ticked.delete(k);
    }

    const priceOf = x => newPrice(opts.rule, x.row, x.a, listingsOf(x.row.species));
    const tickedRows = () => rows.filter(x => ticked.has(x.row.key));
    const slotOf = r => r.context[r.context.length - 1];

    function setFilters(patch) {
        filters = { ...filters, ...patch };
        scroll = 0;
        render();
    }

    function speciesColumn() {
        const col = el('div', 'TradeCenterMaster_species');
        const all = el('div', `TradeCenterMaster_speciesRow${filters.species ? '' : ' TradeCenterMaster_on'}`);
        all.appendChild(el('div', 'TradeCenterMaster_speciesName BEAST_text BEAST_strong', 'All species'));
        all.appendChild(el('div', 'TradeCenterMaster_speciesCount BEAST_text', String(rows.length)));
        all.addEventListener('click', () => setFilters({ species: null }));
        col.appendChild(all);
        for (const c of speciesCounts(rows)) {
            const line = el('div', `TradeCenterMaster_speciesRow${filters.species === c.species ? ' TradeCenterMaster_on' : ''}`);
            line.appendChild(el('div', 'TradeCenterMaster_speciesName BEAST_text', env.names.species(c.species)));
            // one count, the listings, as the Sales Desk's; the rest in its tooltip (UI list item 57)
            const count = el('div', 'TradeCenterMaster_speciesCount BEAST_text', String(c.listed));
            env.addTip(count, `${c.listed} listed, ${c.stale} stale, ${c.watch} watch, ${c.expiring} expiring`);
            line.appendChild(count);
            line.addEventListener('click', () => setFilters({ species: c.species }));
            col.appendChild(line);
        }
        return col;
    }

    function group(label, ...items) {
        const g = el('div', 'TradeCenterMaster_group TradeCenterMaster_bandGroup');
        g.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', label));
        g.appendChild(toggle(items));
        return g;
    }

    // Tick stale and Tick all shown take only listings with a new price under the rule: a 0 is never ticked (3.8)
    const tickable = x => priceOf(x) > 0;

    function filterBar(shown) {
        const bar = el('div', 'TradeCenterMaster_filters');
        bar.appendChild(group('Show', ...Object.entries(SHOW).map(([k, label]) => chip(label, filters.show === k, () => setFilters({ show: k })))));
        bar.appendChild(group('Expiring', chip('< 1h', filters.expiring, () => setFilters({ expiring: !filters.expiring }))));
        bar.appendChild(el('div', 'TradeCenterMaster_grow'));
        bar.appendChild(el('div', 'TradeCenterMaster_shown BEAST_text BEAST_soft', `${shown.length} shown`));
        bar.appendChild(action('Select stale', () => {
            for (const x of shown) if (x.a.verdict === 'stale' && tickable(x)) ticked.add(x.row.key);
            render();
        }));
        return bar;
    }

    function cellsOf(x) {
        const c = cells(x.row, env.names);
        const a = x.a;
        const next = priceOf(x);
        return {
            ...c,
            // the listing's own confidence (reprice.js), on the shared look's bars
            confidence: a.confidence,
            look: { ...c.look, confidence: CONFIDENCE_LEVELS[a.confidence] ?? null },
            asking: a.asking > 0 ? groups(a.asking) : '–',
            vs: vsText(a),
            line: a.asking > 0 ? `${a.place} of ${a.of}` : '–',
            market: `${spanText(a.clock.up)} · ${spanText(a.clock.left)}`,
            stale: a.score == null ? VERDICTS[a.verdict] : `${a.score} ${VERDICTS[a.verdict]}`,
            new: next > 0 ? groups(next) : '–',
        };
    }

    // the table in the shared look (look.js): the animal's columns as on the Sales Desk, the listing's own as words
    // each line: its tick box outside the row's pill, as the game's Storage list; the heading's box ticks every shown
    // listing that can be ticked, or unticks the shown ones when they all are (UI list item 24)
    function table(shown) {
        const t = el('div', 'TradeCenterMaster_table');
        const can = shown.filter(x => tab === 'unlist' || tickable(x));
        const allOn = can.length > 0 && can.every(x => ticked.has(x.row.key));
        const headLine = el('div', 'TradeCenterMaster_line TradeCenterMaster_headLine');
        const headTick = look.tickBox(allOn, 'TradeCenterMaster_headTick TradeCenterMaster_pick');
        env.addTip(headTick, allOn ? 'Deselect shown' : 'Select all shown');
        headTick.addEventListener('click', () => {
            if (allOn) for (const x of shown) ticked.delete(x.row.key);
            else for (const x of can) ticked.add(x.row.key);
            render();
        });
        headLine.appendChild(headTick);
        const head = el('div', 'BEAST_tableHead TradeCenterMaster_head');
        for (const [k, label] of COLUMNS) {
            let h;
            if (COLUMN_LOOK[k]) {
                const made = look.headCell(k);
                h = made.cell;
                if (made.tip) env.addTip(h, made.tip);
            } else h = el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k} BEAST_label`, label);
            if (k === 'stale') env.addTip(h, FORMULA);
            // the full name where the heading is cut to fit the column (S29d: it ran over Asking)
            if (k === 'vs') env.addTip(h, 'vs Recommended');
            head.appendChild(h);
        }
        headLine.appendChild(head);
        t.appendChild(headLine);
        const vp = el('div', 'TradeCenterMaster_viewport');
        const content = el('div', 'TradeCenterMaster_content');
        vp.appendChild(content);
        for (const x of shown) {
            const c = cellsOf(x);
            const on = ticked.has(x.row.key);
            const line = el('div', `TradeCenterMaster_line${on ? ' TradeCenterMaster_lineOn' : ''}`);
            line.appendChild(look.tickBox(on));
            const pill = el('div', `BEAST_row TradeCenterMaster_row${on ? ' BEAST_on TradeCenterMaster_ticked' : ''}`);
            for (const [k] of COLUMNS) {
                let cell;
                if (COLUMN_LOOK[k]) cell = look.bodyCell(k, c);
                else cell = el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k} BEAST_text ${OWN_WEIGHT[k] || ''}`, c[k]);
                if (k === 'confidence') env.addTip(cell, `${CONFIDENCE_WORDS[x.a.confidence] || 'None'}: ${x.a.count} comparable listings`);
                if (k === 'market') env.addTip(cell, `${spanText(x.a.clock.up)} up, ${spanText(x.a.clock.left)} left of ${Math.round(x.a.clock.duration / 3600)} h`);
                if (k === 'morph' && c.morph && c.morph !== '–') env.addTip(cell, c.morph);
                pill.appendChild(cell);
            }
            line.appendChild(pill);
            line.addEventListener('click', () => {
                if (ticked.has(x.row.key)) ticked.delete(x.row.key);
                else ticked.add(x.row.key);
                render();
            });
            content.appendChild(line);
        }
        wheelRows(vp, WHEEL_ROWS, top => { scroll = top; });
        t.appendChild(vp);
        env.setTimeout(() => { vp.scrollTop = scroll; }, 0);
        return t;
    }

    // a group of the pane: its label, then its options as the game's segmented toggle
    function sideGroup(label, items) {
        const g = el('div', 'TradeCenterMaster_sideGroup');
        if (label) g.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', label));
        g.appendChild(toggle(items));
        return g;
    }

    const PCT_SETTING = { recommended: 'recommendedPct', undercut: 'undercutPct' };
    function repriceOptions(p, chosen) {
        const g = sideGroup('Price', RULES.map(r => chip(r.label, opts.rule.kind === r.kind, () => {
            opts.rule = { kind: r.kind, pct: PCT_SETTING[r.kind] ? Number(env.setting(PCT_SETTING[r.kind])) || 0 : r.pct ? 0 : undefined,
                price: r.kind === 'fixed' ? Number(env.setting('fixedPrice')) || 0 : undefined };
            render();
        })));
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
        p.appendChild(sideGroup('Duration', Object.entries(DURATIONS).map(([k, label]) => chip(label, opts.hours === k, () => {
            opts.hours = k;
            render();
        }))));
        const plan = planReprice(chosen.map(x => ({ row: x.row, a: x.a, next: priceOf(x) })));
        const cc = n => moneyText({ amount: n, cash: false });
        p.appendChild(divider());
        p.appendChild(el('div', 'TradeCenterMaster_sideTotal BEAST_text BEAST_strong', `${cc(plan.before)} → ${cc(plan.after)}`));
        const rest = [plan.same ? `${plan.same} unchanged` : '', plan.noPrice ? `${plan.noPrice} with no price` : ''].filter(Boolean).join(', ');
        if (rest) p.appendChild(el('div', 'TradeCenterMaster_sideTotal BEAST_text BEAST_soft', rest));
        return plan;
    }

    function refreshTip() {
        const species = [...new Set(rows.map(x => x.row.species))];
        const book = env.book();
        const now = env.now();
        const lines = species.map(sp => {
            const at = book ? book.refreshedAt(sp) : undefined;
            return `${env.names.species(sp)}: ${typeof at === 'number' ? ago(now - at) : 'not refreshed'}`;
        });
        return lines.length ? lines.join(' · ') : 'Refresh prices';
    }

    // the game's round button with its icon; the whole button at 50% when it can't be used
    function iconButton(icon, tip, fn, disabled) {
        const b = el('div', `BEAST_round TradeCenterMaster_icon${disabled ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(icon));
        env.addTip(b, tip);
        b.addEventListener('click', () => {
            if (!disabled) fn();
        });
        return b;
    }

    const marketBusy = () => !!refreshing || !!(env.market && env.market.busy());

    // the actions pane as the Sales Desk's, the game's right panel: what is ticked, the action as the game's toggle, its
    // options split by the game's dotted divider, then the full-width button with Refresh prices beside it
    function rightPanel() {
        const p = el('div', 'TradeCenterMaster_side');
        const chosen = tickedRows();
        p.appendChild(el('div', 'TradeCenterMaster_tickedCount BEAST_title', `${chosen.length} selected`));
        p.appendChild(toggle(Object.entries(TABS).map(([k, label]) => chip(label, tab === k, () => {
            tab = k;
            render();
        })), 'TradeCenterMaster_tabs'));
        p.appendChild(divider());
        const n = tab === 'reprice' ? repriceOptions(p, chosen).ready.length : chosen.length;
        const off = !n || !!run || marketBusy() || !env.engine;
        p.appendChild(el('div', 'TradeCenterMaster_grow'));
        if (run) {
            const line = el('div', 'TradeCenterMaster_sideLine');
            line.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', `${RUN_WORDS[run.phase] || 'Working'} ${run.done} of ${run.total}`));
            line.appendChild(action('Stop', stop));
            p.appendChild(line);
        } else if (refreshing) {
            p.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', `Refreshing ${refreshing.done + 1} of ${refreshing.species.length}`));
        } else if (lastResult) {
            p.appendChild(el('div', 'TradeCenterMaster_progress BEAST_text', lastResult));
        }
        const bottom = el('div', 'TradeCenterMaster_sideBottom');
        const button = el('div', `BEAST_button TradeCenterMaster_go${off ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`, `${TABS[tab]} ${n}`);
        button.addEventListener('click', () => {
            if (!off) go();
        });
        bottom.appendChild(button);
        bottom.appendChild(iconButton(ICON_REFRESH, refreshTip(), refreshPrices, !!run || marketBusy() || !rows.length));
        p.appendChild(bottom);
        return p;
    }

    function render() {
        if (!env.page.isShown()) return;
        const body = env.page.body;
        while (body.firstChild) body.removeChild(body.firstChild);
        const shown = filterRows(rows, filters);
        const wrap = el('div', 'TradeCenterMaster_desk TradeCenterMaster_trades TradeCenterMaster_ledger');
        wrap.appendChild(speciesColumn());
        const middle = el('div', 'TradeCenterMaster_middle');
        middle.appendChild(filterBar(shown));
        middle.appendChild(table(shown));
        wrap.appendChild(middle);
        wrap.appendChild(rightPanel());
        body.appendChild(wrap);
    }

    function go() {
        if (run || !env.engine || marketBusy()) return;
        const chosen = tickedRows();
        if (tab === 'unlist') {
            const job = unlistJob(chosen, slotOf, env.printOf);
            if (!job.items.length) return;
            const started = env.engine.run('unlist', job.items);
            run = { mode: 'unlist', phase: 'unlist', req: started.req, rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
            env.report('info', `Trades Desk: Unlist ${started.items.length}`);
        } else {
            const plan = planReprice(chosen.map(x => ({ row: x.row, a: x.a, next: priceOf(x) })));
            if (!plan.ready.length) return;
            const job = unlistJob(plan.ready, slotOf, env.printOf);
            const started = env.engine.run('unlist', job.items);
            const next = new Map(plan.ready.map(x => [x.row.key, x.next]));
            run = {
                mode: 'reprice', phase: 'off', req: started.req, rowKeys: started.items.map(it => it.rowKey),
                total: started.items.length, done: 0, hours: opts.hours,
                // what each listing is listed again at, and its print to find it by
                want: started.items.map(it => ({ rowKey: it.rowKey, print: it.print, price: next.get(it.rowKey) })),
            };
            env.report('info', `Trades Desk: Reprice ${started.items.length} (${opts.rule.kind}, ${opts.hours}); ${plan.noPrice} with no price, ${plan.same} unchanged`);
        }
        lastResult = '';
        render();
    }

    function finish(text) {
        lastResult = text;
        if (run) for (const rowKey of run.ticks || run.rowKeys) ticked.delete(rowKey);
        if (run && run.timer != null && typeof env.clearTimeout === 'function') env.clearTimeout(run.timer);
        run = null;
        redrawSoon(0);
    }

    // after the unlist: SETTLE_MS at the least, then until every listing taken off reads back in storage, BACK_WAIT_MS
    // at most (Old Man on #26); then the list job for those back, the rest counted
    function waitBack() {
        if (!run || run.phase !== 'settle') return;
        const now = env.now();
        const rowsNow = allRows();
        const back = run.off.filter(w => foundAgain(w, rowsNow, env.printOf));
        if (back.length < run.off.length && now - run.offAt < BACK_WAIT_MS) {
            run.timer = env.setTimeout(waitBack, BACK_CHECK_MS);
            return;
        }
        refresh();
        const job = relistJob(run.off, rowsNow, run.hours, slotOf, env.printOf);
        if (!job.items.length) {
            finish([`${run.off.length} off the market`, resultText(run.offOther)].filter(Boolean).join(', '));
            return;
        }
        const started = env.engine.run('list', job.items);
        run = { ...run, phase: 'relist', req: started.req, rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0, missing: job.missing, timer: null };
        env.report('info', `Trades Desk: listing ${started.items.length} again${job.missing ? `, ${job.missing} not back in storage` : ''}`);
        render();
    }

    // every storage row as the desk reads it, for finding a listing taken off again
    function allRows() {
        const out = [];
        for (const d of env.data()) {
            const r = deskRow(d, {});
            if (r) out.push(r);
        }
        return out;
    }

    function stop() {
        if (!run) return;
        if (run.phase === 'settle') {
            env.report('info', 'Trades Desk: stopped before listing again');
            finish(`${run.off.length} off the market`);
            return;
        }
        env.engine.stop();
    }

    function onState(s) {
        if (!run || !s || s.req !== run.req) return;
        if (s.refused) {
            finish('Busy');
            return;
        }
        const results = Array.isArray(s.results) ? s.results : [];
        run.done = doneCount(results);
        if (s.phase === 'running') {
            redrawSoon(REDRAW_MS);
            return;
        }
        env.report('info', `Trades Desk: ${run.phase} ended (${s.phase}): ${resultText(results)}`);
        if (run.mode === 'unlist') {
            finish(resultText(results));
            return;
        }
        if (run.phase === 'off') {
            // results by place, not by key: one the engine found at another slot comes back under that slot
            const placed = byPlace(run.rowKeys, results);
            const offKeys = new Set(placed.filter(([, r]) => r && r.status === 'unlisted').map(([k]) => k));
            const off = run.want.filter(w => offKeys.has(w.rowKey));
            const offOther = results.filter(r => !r || r.status !== 'unlisted');
            // a Stop, or an unlist that didn't finish, lists nothing again: those off stay in storage
            if (s.phase !== 'done' || !off.length) {
                finish([off.length ? `${off.length} off the market` : '', resultText(offOther)].filter(Boolean).join(', '));
                return;
            }
            run = { ...run, phase: 'settle', off, offOther, offAt: env.now(), ticks: run.rowKeys, done: 0, total: off.length };
            run.timer = env.setTimeout(waitBack, SETTLE_MS);
            render();
            return;
        }
        // the relist's end
        finish([resultText(results), resultText(run.offOther), run.missing ? `${run.missing} off the market` : ''].filter(Boolean).join(', '));
    }

    // Refresh prices: the species picked, else every species with a listing, one after another
    async function refreshPrices() {
        if (refreshing || run || !env.market) return;
        const species = filters.species ? [filters.species] : [...new Set(rows.map(x => x.row.species))];
        if (!species.length) return;
        refreshing = { species, done: 0 };
        render();
        const failed = [];
        for (let i = 0; i < species.length; i += 1) {
            if (i > 0) await new Promise(res => env.setTimeout(res, REFRESH_GAP_MS));
            refreshing.done = i;
            render();
            let r;
            try {
                r = await env.market.refresh(species[i]);
            } catch (e) {
                r = { complete: false, reason: String((e && e.message) || e) };
            }
            if (!r || !r.complete) failed.push(`${env.names.species(species[i])}: ${(r && r.reason) || 'failed'}`);
        }
        refreshing = null;
        lastResult = failed.length ? `Not refreshed: ${failed.join(', ')}` : '';
        env.report('info', `Trades Desk: Refresh prices, ${species.length} species${failed.length ? `; ${failed.join(', ')}` : ''}`);
        refresh();
        render();
    }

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

    // the desk opens on the global defaults (spec 4.5, 5.2)
    function show() {
        if (typeof env.hideTip === 'function') env.hideTip();
        if (typeof env.setting === 'function') opts = { rule: ruleOf(env.setting), hours: hoursOf(env.setting) };
        refresh();
        render();
    }

    return {
        show,
        render,
        refresh,
        onState,
        onRows() {
            if (!env.page.isShown()) return;
            if (typing()) {
                pending = true;
                return;
            }
            refresh();
            render();
        },
        state: () => ({ filters, ticked: [...ticked], rows, run, tab, opts, lastResult, refreshing }),
        setFilters,
        setTab(t) {
            if (TABS[t]) {
                tab = t;
                render();
            }
        },
        go,
        stop,
        refreshPrices,
    };
}

// BEAST calls it once the script has imported (beast.js)
export async function start(mod) {
    if (!mod.pages) throw new Error('no pages on the handle (BEAST 0.1 with mod pages needed)');
    const page = mod.pages.get(PAGE);
    if (!page) throw new Error(`page ${PAGE} not declared`);
    const [{ addComponentHook }, data, { report }, Loc, species, engineMod, marketMod] = await Promise.all([
        import('/js/beast/hooks.js'), import('/js/beast/data.js'), import('/js/beast/beast.js'),
        import('/js/common/core/Localisation.js'), import('/js/mods/tcm/species.js'), import('/js/mods/tcm/engine.js'),
        import('/js/mods/tcm/market.js'),
    ]);
    const { DESK_FIELDS } = await import('/js/mods/tcm/deskrows.js');
    const doc = globalThis.document;
    const addTip = createTips(doc);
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
    const speciesName = species.createSpeciesNames({ has: id => Loc.doesTextSymbolExist(id), translate: s => Loc.translate(s) },
        e => report('TradeCenterMaster', 'warn', `species names: ${(e && e.message) || e}`));
    const desk = createTradesDesk({
        document: doc,
        page,
        data: () => data.rows('storage').rows || [],
        book: () => marketMod.priceBook(),
        names: { animal: gameText, species: speciesName, morph: gameText },
        engine: engineMod.tcmEngine(),
        market: marketMod.tcmMarket(),
        printOf: printOfRow,
        setting: key => (mod.settings ? mod.settings.get(key) : undefined),
        report: (level, text) => report('TradeCenterMaster', level, text),
        addTip,
        hideTip: addTip.hide,
        typing: () => typingIn(doc, page.body),
        setTimeout: (fn, n) => globalThis.setTimeout(fn, n),
        clearTimeout: id => globalThis.clearTimeout(id),
        now: () => Date.now(),
    });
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
    page.onHide(why => toolbar.back(why));
    for (const [root, id] of [[STORAGE_ROOT, 'tradesdesk'], [MARKET_ROOT, 'tradesdesk_market']]) {
        addComponentHook({ mod: 'TradeCenterMaster', id, root, order: 2,
            after: el => toolbar.keep(el, KINDS.trades, () => page.show()) });
    }
    return desk;
}
