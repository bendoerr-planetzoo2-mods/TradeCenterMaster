// Trade Center Master: the Trades Desk page (spec 4; release 1 plan T10). A BEAST page (E1) opened from the second
// of TCM's buttons in the Storage and Trading tabs' headers (toolbar.js). BEAST draws the frame: the title "Trade Center
// Master - Trades Desk", the gear and the X; Esc closes the desk only.
//
// The player's own live listings: the storage rows on the market (reprice.js). On the left the species with their
// listing count, the stale, watch and expiring counts in its tooltip; in the middle the band as the Sales Desk's
// (deskparts.js; UI list item 59): Refresh prices, the search field, Show, Expiring < 1h, the shown and selected counts
// and Select stale; then the table with its heading's tick box for all shown (spec 4.4); on the right Bulk Actions as
// the Sales Desk's (UI list item 58): a card for each selected listing with its asking price and its new one, Market
// Pricing with all six rules, Reprice and Unlist as stacked buttons with their values. Each action is one click
// (agent notes 2.8); Reprice lists again for the settings' Duration. While Refresh prices runs the panel shows its
// progress, as the Sales Desk's.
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
import { byPlace, doneCount, moneyText, resultText } from './deskactions.js';
import { hoursOf, ruleOf } from './quicklist.js';
import { createTips, deskVerdict, printOfRow, typingIn } from './salesdesk.js';
import { KINDS, MARKET_ROOT, STORAGE_ROOT, toolbarOf } from './toolbar.js';
import { COLUMN_LOOK, CONFIDENCE_WORDS, createLook, wheelRows } from './look.js';
import { deskSpeciesColumn } from './specieslist.js';
import { speciesId } from './species.js';
import { createDeskParts, createPriceRefresh, fitCell, ICON_CC, LEVEL_TEXT, NO_ENGINE, WHEEL_ROWS } from './deskparts.js';
import {
    assess, BACK_CHECK_MS, BACK_WAIT_MS, filterRows, foundAgain, FORMULA, isListing, newPrice, planReprice, relistJob, RULES,
    SETTLE_MS, SHOW, sortRows, spanText, speciesCounts, TABS, unlistJob, VERDICTS, vsText,
} from './reprice.js';

export const PAGE = 'TradesDesk';
export const REDRAW_MS = 250;
// the actions' icons, the game's: Reprice lists again, as the Sales Desk's List on market (IconTrade); Unlist is the
// game's own Cancel on a listed storage animal (AnimalStorageInfoPanel.js, onSelectCancelMoveOrTrade). They mark the
// cards' values too, as the Sales Desk's (UI list item 45)
export const ACTION_ICONS = Object.freeze({ reprice: 'img/icons/IconTrade.svg', unlist: 'img/icons/Icon_Close.svg' });
// the table's columns (spec 4.4): the animal's in the shared look (look.js), the listing's own after them, with their
// heading word and weight (UI pass step 4)
// the Sales Desk's order for the animal's columns (UI list item 22), then the listing's own
// no V, L, F, I: the room goes to the listing's own (UI list item 56)
export const COLUMNS = [
    ['species', 'Species'], ['animal', 'Animal'], ['sex', 'Sex'], ['age', 'Maturity'], ['rating', 'Rating'], ['genes', 'Genes'],
    ['morph', 'Colour morph'], ['asking', 'Asking'],
    ['vs', 'vs Rec.'], ['confidence', 'Confidence'], ['line', 'In line'], ['market', 'Remaining'],
    ['stale', 'Staleness'], ['new', 'New price'],
];
// the name columns' widths (tcm.css) and weights, their names cut to them with "…" (deskparts.js fitCell; S36b). The
// listing's own columns hold their longest text at fixed widths (S36f, the owner: In line "X/N", Staleness a dot,
// Remaining the time left), so tcm.css sizes them; tests/css.test.mjs measures each against its longest text
export const NAME_CELLS = Object.freeze({ animal: Object.freeze([8.13, 'bold']), species: Object.freeze([5, 'regular']) });
// Staleness as a dot in the game's traffic-light colours (S36f, the owner): Stale bad, Watch a warning, Healthy good;
// Underpriced a warning too (its asking price can go up); No data the dash
export const STALE_LEVEL = Object.freeze({ stale: 'bad', watch: 'warn', under: 'warn', ok: 'good' });
const OWN_WEIGHT = Object.freeze({ asking: 'BEAST_strong', vs: 'BEAST_soft', line: 'BEAST_soft', market: 'BEAST_soft', stale: 'BEAST_soft', new: 'BEAST_strong' });
const RUN_WORDS = { unlist: 'Unlisting', off: 'Taking off', settle: 'Waiting', relist: 'Listing' };
const groups = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// env: { document, page (BEAST page), data() -> BEAST's storage rows, book() -> the price book (forSpecies,
//        refreshedAt), names: { animal, species, morph }, engine (tcmEngine), market (tcmMarket: refresh, busy),
//        printOf(row), setting(key), report(level, text), addTip, hideTip, typing(), setTimeout, clearTimeout, now() }
export function createTradesDesk(env) {
    const doc = env.document;
    let filters = { species: null, show: 'all', expiring: false, text: '' };
    let rows = [];                  // [{ row (desk row), a (assessed) }], listings only
    let opts = { rule: { kind: 'recommended', pct: -3 }, hours: 'max' };
    let pricingOpen = false;        // Market Pricing's menu
    let wellScroll = 0;             // the cards, scrolled
    let run = null;                 // { mode, phase, req, rowKeys (in the order sent), total, done, want, off, hours, timer }
    let lastResult = '';
    let scroll = 0;
    let speciesScroll = 0;         // the species list's place, kept across redraws
    let pending = false;
    let redrawTimer = null;
    let ui = null;                  // the drawn desk's parts redrawn in place: { middle, table, shown, wrap, side }
    const ticked = new Set();       // BEAST row keys
    const typing = () => typeof env.typing === 'function' && env.typing();
    const listingsOf = species => {
        const book = env.book();
        return book ? book.forSpecies(species) : [];
    };

    const look = createLook(doc);
    // the parts the Sales Desk draws (deskparts.js), so the desks look and behave alike; a box left reads the rows that
    // came while it was typed in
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
    const { el, chip, action, toggle } = parts;
    // Refresh prices as the Sales Desk's (UI list item 59): the species shown, one after another; its progress in the panel
    const refresher = createPriceRefresh({
        env, parts, look, who: 'Trades Desk',
        idle: () => !run,
        render: () => render(),
        renderPanel: () => renderPanel(),
        typing,
        done: text => {
            lastResult = text;
            refresh();
            if (typing()) pending = true;
            else render();
        },
    });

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

    const releaseOf = r => { const v = typeof env.verdictOf === 'function' ? env.verdictOf(r.key) : null; return v && v.quickReleasePrice > 0 ? v.quickReleasePrice : undefined; };
    const priceOf = x => newPrice(opts.rule, x.row, x.a, listingsOf(x.row.species), releaseOf(x.row));
    const tickedRows = () => rows.filter(x => ticked.has(x.row.key));
    const slotOf = r => r.context[r.context.length - 1];

    function setFilters(patch) {
        filters = { ...filters, ...patch };
        scroll = 0;
        render();
    }
    // the species shown now: the search redraws the table without the band, so Refresh prices reads them at the press
    // and its tooltip at the hover, as the Sales Desk's
    const shownRows = () => filterRows(rows, filters);
    const shownSpecies = () => [...new Set(shownRows().map(x => x.row.species))];

    // the species list, Market Insights' (specieslist.js; S35d): All species on top, then the species listed; one count,
    // the listings, as the Sales Desk's; the rest in its tooltip (UI list item 57)
    const zooIcons = () => (env.market && typeof env.market.zoopediaIcons === 'function' ? env.market.zoopediaIcons() : null);
    function speciesColumn() {
        return deskSpeciesColumn(doc, env, {
            all: { count: rows.length },
            items: speciesCounts(rows).map(c => ({
                species: c.species,
                count: c.listed,
                countTip: `${c.listed} listed, ${c.stale} stale, ${c.watch} watch, ${c.expiring} expiring`,
            })),
            chosen: filters.species,
            pick: sp => setFilters({ species: sp }),
            names: raw => env.names.species(raw),
            id: speciesId,
            icons: zooIcons(),
            keep: { get: () => speciesScroll, set: top => { speciesScroll = top; } },
        });
    }

    function group(label, ...items) {
        const g = el('div', 'TradeCenterMaster_group TradeCenterMaster_bandGroup');
        g.appendChild(el('div', 'TradeCenterMaster_groupLabel BEAST_label BEAST_soft', label));
        g.appendChild(toggle(items));
        return g;
    }

    // Select stale and the heading's box take only listings with a new price under the rule: a 0 is never ticked for
    // Reprice (3.8); a row click selects any listing, for Unlist
    const tickable = x => priceOf(x) > 0;

    // the band (UI list item 59): Refresh prices first and the search field, as the Sales Desk's; Show and Expiring;
    // at the right the shown count with the selected count under it (as the Sales Desk's, UI list item 43), then
    // Select stale
    function filterBar(shown) {
        const bar = el('div', 'TradeCenterMaster_filters');
        bar.appendChild(refresher.button(shownSpecies));
        bar.appendChild(parts.searchField(() => filters.text, text => {
            filters = { ...filters, text: String(text).slice(0, 40) };
            scroll = 0;
            renderTable();
        }));
        bar.appendChild(group('Show', ...Object.entries(SHOW).map(([k, label]) => chip(label, filters.show === k, () => setFilters({ show: k })))));
        bar.appendChild(group('Expiring', chip('< 1h', filters.expiring, () => setFilters({ expiring: !filters.expiring }))));
        bar.appendChild(el('div', 'TradeCenterMaster_grow'));
        const counts = parts.counts(shown.length, ticked.size);
        bar.appendChild(counts.root);
        ui = { ...(ui || {}), shown: counts.shown };
        // the rows shown at the press: the search redraws the table in place
        bar.appendChild(action('Select stale', () => {
            for (const x of shownRows()) if (x.a.verdict === 'stale' && tickable(x)) ticked.add(x.row.key);
            render();
        }));
        return bar;
    }

    // the table and the shown count redrawn in place, the band kept (the search typing)
    function renderTable() {
        if (!ui || !ui.middle || !ui.table || !env.page.isShown()) {
            render();
            return;
        }
        const shown = shownRows();
        const t = table(shown);
        ui.middle.insertBefore(t, ui.table);
        ui.middle.removeChild(ui.table);
        ui.table = t;
        if (ui.shown) ui.shown.textContent = `${shown.length} shown`;
    }

    // Staleness: a dot in its verdict's colour, the score and the verdict in its tooltip; No data the dash
    function staleCell(a) {
        const level = STALE_LEVEL[a.verdict];
        if (!level) return el('div', 'TradeCenterMaster_cell TradeCenterMaster_c_stale BEAST_text BEAST_soft', '–');
        const cell = el('div', 'TradeCenterMaster_cell TradeCenterMaster_c_stale');
        cell.appendChild(el('div', `TradeCenterMaster_staleDot TradeCenterMaster_stale_${level}`));
        const unknown = a.clock.up == null ? ', time up not known' : '';
        env.addTip(cell, a.score == null ? `${VERDICTS[a.verdict]}${unknown}` : `${VERDICTS[a.verdict]}: staleness ${a.score}${unknown}`);
        return cell;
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
            line: a.asking > 0 ? `${a.place}/${a.of}` : '–',
            market: spanText(a.clock.left),
            stale: a.score == null ? VERDICTS[a.verdict] : `${a.score} ${VERDICTS[a.verdict]}`,
            new: next > 0 ? groups(next) : '–',
        };
    }

    // the table in the shared look (look.js): the animal's columns as on the Sales Desk, the listing's own as words
    // each line: its tick box outside the row's pill, as the game's Storage list; the heading's box ticks every shown
    // listing that can be ticked, or unticks the shown ones when they all are (UI list item 24)
    function table(shown) {
        const t = el('div', 'TradeCenterMaster_table');
        const can = shown.filter(tickable);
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
                else if (k === 'stale') cell = staleCell(x.a);
                else cell = el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k} BEAST_text ${OWN_WEIGHT[k] || ''}`, c[k]);
                if (NAME_CELLS[k]) fitCell(cell, NAME_CELLS[k][0], NAME_CELLS[k][1], env.addTip);
                if (k === 'confidence') env.addTip(cell, `${CONFIDENCE_WORDS[x.a.confidence] || 'None'}: ${x.a.count} comparable listings`);
                // the time up and the length only where this page made the listing; else the time left alone (S36f)
                if (k === 'market') env.addTip(cell, x.a.clock.up == null ? `${spanText(x.a.clock.left)} left`
                    : `${spanText(x.a.clock.up)} up, ${spanText(x.a.clock.left)} left of ${Math.round(x.a.clock.duration / 3600)} h`);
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
        wheelRows(vp, WHEEL_ROWS, top => { scroll = top; }, { hide: env.hideTip });
        t.appendChild(vp);
        env.setTimeout(() => { vp.scrollTop = scroll; }, 0);
        return t;
    }

    // a refresh paging the Market, this desk's or another's: no run starts meanwhile
    const marketBusy = () => refresher.busy();
    const cc = n => moneyText({ amount: n, cash: false });
    const nameOf = r => r.displayName ?? String(r.animal.name ?? '');
    const planOf = list => planReprice(list.map(x => ({ row: x.row, a: x.a, next: priceOf(x) })));

    // Market Pricing and its pill (deskparts.js), as the Sales Desk's, with this desk's six rules (spec 3.8): each
    // change redraws the cards, the New price column and Reprice's value; a rule picked starts on its global default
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

    // the right panel (UI list item 58): Bulk Actions as the Sales Desk's. While Refresh prices runs, its progress instead
    function rightPanel() {
        const p = el('div', 'TradeCenterMaster_side');
        if (refresher.going()) refresher.view(p);
        else actionsView(p);
        return p;
    }

    // the title "Bulk Actions" on the dark strip; a card for each selected listing, a click on it deselecting it; a
    // run's progress with Stop, or the last result; in the strip at the foot Market Pricing and its pill, then Reprice
    // (the asking total and the total after, as the game's ButtonWithValue: the number with the CC icon) and Unlist (how
    // many). Each greys with its reason as a tooltip
    function actionsView(p) {
        const chosen = tickedRows();
        p.appendChild(parts.heading('Bulk Actions'));
        p.appendChild(parts.cardList(chosen.map(card), () => wellScroll, top => { wellScroll = top; }));
        p.appendChild(el('div', 'TradeCenterMaster_grow'));
        parts.runLine(p, run ? `${RUN_WORDS[run.phase] || 'Working'} ${run.done} of ${run.total}` : null, stop, lastResult);
        const strip = el('div', 'TradeCenterMaster_paneStrip');
        strip.appendChild(parts.pricing(pricingModel));
        const plan = planOf(chosen);
        const rest = [plan.same ? `${plan.same} unchanged` : '', plan.noPrice ? `${plan.noPrice} with no price` : ''].filter(Boolean).join(', ');
        const busy = !env.engine ? NO_ENGINE : run ? 'Wait for the run going to end'
            : marketBusy() ? 'Wait for Refresh prices to end' : '';
        const repriceReason = !chosen.length ? 'Nothing selected' : !plan.ready.length ? `Nothing to reprice: ${rest}` : busy;
        const reprice = parts.actionButton('reprice', ACTION_ICONS.reprice, TABS.reprice,
            plan.ready.length ? { text: `${groups(plan.before)} → ${groups(plan.after)}`, icon: ICON_CC } : '', repriceReason, () => go('reprice'));
        if (!repriceReason) env.addTip(reprice, `${cc(plan.before)} → ${cc(plan.after)}${rest ? `; ${rest} left out` : ''}`);
        strip.appendChild(reprice);
        const n = chosen.length;
        strip.appendChild(parts.actionButton('unlist', ACTION_ICONS.unlist, TABS.unlist, n ? `${n} listing${n === 1 ? '' : 's'}` : '',
            !n ? 'Nothing selected' : busy, () => go('unlist')));
        p.appendChild(strip);
    }

    // a selected listing's card: its name, its species at the right; under them its asking price and the price Reprice
    // lists it at, in the listing's confidence's colour (as the Sales Desk's, UI list item 52)
    function card(x) {
        const next = priceOf(x);
        const level = next > 0 ? CONFIDENCE_LEVELS[x.a.confidence] : null;
        const value = parts.cardValue('reprice', ACTION_ICONS.reprice, x.a.asking > 0 ? groups(x.a.asking) : '–');
        value.appendChild(el('div', 'TradeCenterMaster_cardArrow BEAST_text BEAST_soft', '→'));
        value.appendChild(el('div', `TradeCenterMaster_cardText TradeCenterMaster_cardNew BEAST_text BEAST_strong${level ? ` ${LEVEL_TEXT[level]}` : ''}`,
            next > 0 ? cc(next) : '–'));
        return parts.card(nameOf(x.row), env.names.species(x.row.species), [value], () => {
            ticked.delete(x.row.key);
            render();
        });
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
        const shown = shownRows();
        const wrap = el('div', 'TradeCenterMaster_desk TradeCenterMaster_trades TradeCenterMaster_ledger');
        wrap.appendChild(speciesColumn());
        const middle = el('div', 'TradeCenterMaster_middle');
        middle.appendChild(filterBar(shown));
        const t = table(shown);
        middle.appendChild(t);
        wrap.appendChild(middle);
        const side = rightPanel();
        wrap.appendChild(side);
        ui = { ...ui, middle, table: t, wrap, side };
        body.appendChild(wrap);
    }

    // mode: 'reprice' (take off, wait, list again at the new price) or 'unlist'; one click, no confirm
    function go(mode = 'reprice') {
        if (run || !env.engine || marketBusy() || !TABS[mode]) return;
        const chosen = tickedRows();
        if (mode === 'unlist') {
            const job = unlistJob(chosen, slotOf, env.printOf);
            if (!job.items.length) return;
            const started = env.engine.run('unlist', job.items);
            run = { mode: 'unlist', phase: 'unlist', req: started.req, rowKeys: started.items.map(it => it.rowKey), total: started.items.length, done: 0 };
            env.report('info', `Trades Desk: Unlist ${started.items.length}`);
        } else {
            const plan = planOf(chosen);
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
        state: () => ({ filters, ticked: [...ticked], rows, run, opts, pricingOpen, lastResult, refreshing: refresher.now() }),
        setFilters,
        go,
        stop,
        // Refresh prices for the species shown, as its button
        refreshPrices: () => refresher.start(shownSpecies()),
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
        // the Sales Desk's check of an animal: what Quick release pays for it
        verdictOf: rowKey => deskVerdict(rowKey),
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
