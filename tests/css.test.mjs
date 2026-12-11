// TCM's stylesheet (css/mods/tcm.css) writes nothing Gameface doesn't support: no var() fallback, and no variable
// inside a shorthand such as border-color or border (Coherent's supported-features tables; the game writes neither
// form once in its 724 stylesheets; BEAST DESIGN.md, Layout)
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLUMNS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/tradesdesk.js';
import { COLUMNS as SALES_COLUMNS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/salesdesk.js';

const css = readFileSync(new URL('../pack/TradeCenterMaster/UI/UIGameface/css/mods/tcm.css', import.meta.url), 'utf8');
const declarations = css.replace(/\/\*[\s\S]*?\*\//g, '').split(/[;{}]/).map(d => d.trim()).filter(d => d.includes(':'));

test('no var() fallback', () => {
    assert.deepEqual(declarations.filter(d => /var\(\s*--[\w-]+\s*,/.test(d)), []);
});

test('no variable inside a shorthand', () => {
    const shorthand = /^(border|border-color|border-(top|right|bottom|left)|background|font|margin|padding|outline)\s*:/;
    assert.deepEqual(declarations.filter(d => shorthand.test(d) && d.includes('var(')), []);
});

// the rules as [selectors, body], comments dropped
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.split('{')).filter(p => p.length === 2)
    .map(([sel, body]) => [sel.split(',').map(s => s.trim().replace(/\s+/g, ' ')), body]);
// a property's value in rem on the last rule that names this selector, or null
function rem(selector, name) {
    let v = null;
    for (const [sels, body] of rules) {
        if (!sels.includes(selector)) continue;
        const m = body.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([\\d.]+)rem`));
        if (m) v = Number(m[1]);
    }
    return v;
}

// Gameface never shrinks a flex item below its content, so a table wider than its pane runs past it. The page is at
// most 98rem wide (BEAST#93), its 16:9 width, as the Sales Desk's below; the species list and the panel as the Sales
// Desk's (UI list item 58)
test('the Trades Desk\'s columns fit the table at 16:9, beside the Sales Desk\'s species list and panel', () => {
    const L = '.TradeCenterMaster_ledger';
    const T = `${L}.TradeCenterMaster_trades`;
    const unset = COLUMNS.map(([k]) => k).filter(k => rem(`${T} .TradeCenterMaster_c_${k}`, 'width') == null);
    assert.deepEqual(unset, [], 'every column has its width on this desk');
    // a column's gap (UI list item 22): this desk's rule, else the Ledger's
    const gap = (k, side) => rem(`${T} .TradeCenterMaster_c_${k}`, side) ?? rem(`${L} .TradeCenterMaster_c_${k}`, side) ?? 0;
    const columns = COLUMNS.reduce((sum, [k]) => sum + rem(`${T} .TradeCenterMaster_c_${k}`, 'width')
        + gap(k, 'margin-left') + gap(k, 'margin-right'), 0)
        + rem(`${L} .TradeCenterMaster_tick`, 'width') + (rem(`${L} .TradeCenterMaster_line > .TradeCenterMaster_tick`, 'margin-right') ?? 0);
    for (const pane of ['species', 'side']) {
        assert.equal(rem(`${T} .TradeCenterMaster_${pane}`, 'width'), rem(`${L}.TradeCenterMaster_sales .TradeCenterMaster_${pane}`, 'width'), `${pane}: the Sales Desk's width`);
    }
    const room = 98 - 2 * rem(`${L}.TradeCenterMaster_desk`, 'padding')
        - rem(`${T} .TradeCenterMaster_species`, 'width') - rem(`${L} .TradeCenterMaster_species`, 'margin-right')
        - rem(`${T} .TradeCenterMaster_side`, 'width') - rem(`${L} .TradeCenterMaster_side`, 'margin-left')
        - 2 * rem(`${L} .TradeCenterMaster_table`, 'padding') - 2 * rem(`${L} .TradeCenterMaster_viewport`, 'padding');
    assert.ok(columns <= room, `columns ${columns.toFixed(2)}rem, room ${room.toFixed(2)}rem`);
});

// a filter on the last rule that names this selector, or null
function filterOf(selector) {
    let v = null;
    for (const [sels, body] of rules) {
        if (!sels.includes(selector)) continue;
        const m = body.match(/(?:^|;)\s*filter\s*:\s*([^;]+)/);
        if (m) v = m[1].trim();
    }
    return v;
}

test('a ticked box outside the pill shows ticked: the game\'s pink fill on the cream, not the white made for a pink pill (Kitten, Lilith on #40)', () => {
    assert.equal(filterOf('.TradeCenterMaster_ledger .TradeCenterMaster_line > .TradeCenterMaster_tick .TradeCenterMaster_tickFill'), 'var(--pink-filter)');
});


// the index of the last rule that sets a property for this selector, and its value
function lastSet(selector, name) {
    let at = -1, v = null;
    rules.forEach(([sels, body], i) => {
        if (!sels.includes(selector)) return;
        const m = body.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`));
        if (m) { at = i; v = m[1].trim(); }
    });
    return { at, v };
}

test('an "on" round button shows its white icon on pink: the pink comes after the white and the hover, at equal weight (S31, BEAST#91 2.5)', () => {
    const on = lastSet('.TradeCenterMaster_ledger .TradeCenterMaster_icon.BEAST_on', 'background-color');
    const white = lastSet('.TradeCenterMaster_ledger .TradeCenterMaster_icon', 'background-color');
    const hover = lastSet('.TradeCenterMaster_ledger .TradeCenterMaster_icon:hover', 'background-color');
    assert.equal(on.v, 'var(--pink)');
    assert.equal(white.v, 'var(--white)');
    assert.ok(on.at > white.at && on.at > hover.at, 'the pink rule comes last');
});

test('a ticked row stays pink with cream text when it is also blocked: its rule after the blocked one (S31, BEAST#91 2.13)', () => {
    const ticked = '.TradeCenterMaster_ledger .TradeCenterMaster_row.TradeCenterMaster_ticked';
    const blocked = '.TradeCenterMaster_ledger .TradeCenterMaster_row.TradeCenterMaster_blocked';
    const bg = lastSet(ticked, 'background-color'), fg = lastSet(ticked, 'color');
    assert.equal(bg.v, 'var(--pink)');
    assert.equal(fg.v, 'var(--white)');
    assert.ok(bg.at > lastSet(blocked, 'background-color').at && fg.at > lastSet(blocked, 'color').at, 'the ticked rule comes after the blocked one');
});

// The Sales Desk's page is at most 98rem wide (BEAST#93), its 16:9 width: its columns, at their own widths (Species and
// Name don't grow), fit beside the species list and the wider panel (UI list items 34, 38)
test('the Sales Desk\'s columns fit its 98rem page, Species and Name at fixed widths', () => {
    const L = '.TradeCenterMaster_ledger';
    const S = `${L}.TradeCenterMaster_sales`;
    const prop = (k, p) => rem(`${S} .TradeCenterMaster_c_${k}`, p) ?? rem(`${L} .TradeCenterMaster_c_${k}`, p);
    const unset = SALES_COLUMNS.filter(k => prop(k, 'width') == null);
    assert.deepEqual(unset, [], 'every column has its width');
    const columns = SALES_COLUMNS.reduce((sum, k) => sum + prop(k, 'width') + (prop(k, 'margin-left') ?? 0) + (prop(k, 'margin-right') ?? 0), 0)
        + rem(`${L} .TradeCenterMaster_tick`, 'width') + (rem(`${L} .TradeCenterMaster_line > .TradeCenterMaster_tick`, 'margin-right') ?? 0);
    const room = 98 - 2 * rem(`${L}.TradeCenterMaster_desk`, 'padding')
        - rem(`${S} .TradeCenterMaster_species`, 'width') - rem(`${L} .TradeCenterMaster_species`, 'margin-right')
        - rem(`${S} .TradeCenterMaster_side`, 'width') - rem(`${L} .TradeCenterMaster_side`, 'margin-left')
        - 2 * rem(`${L} .TradeCenterMaster_table`, 'padding') - 2 * rem(`${L} .TradeCenterMaster_viewport`, 'padding');
    assert.ok(columns <= room, `columns ${columns.toFixed(2)}rem, room ${room.toFixed(2)}rem`);
    const grows = k => /flex-grow\s*:\s*1/.test(rules.filter(([sels]) => sels.includes(`${S} .TradeCenterMaster_c_${k}`)).map(([, b]) => b).join(';'));
    assert.ok(!grows('animal') && !grows('species'), 'Species and Name keep their widths on a wider screen (item 34)');
});

// a property's value on the last rule naming this selector, as written
const valueOf = (selector, name) => lastSet(selector, name).v;

test('the second look (UI list items 35-37, 42): underlined headings over a paper-shade well; on a selected row cream values, a ringed dial, the sorted pink full height', () => {
    const L = '.TradeCenterMaster_ledger';
    assert.equal(valueOf(`${L} .TradeCenterMaster_table`, 'background-color'), 'transparent', 'the headings sit on the page\'s cream');
    assert.equal(valueOf(`${L} .TradeCenterMaster_viewport`, 'background-color'), 'var(--whiteBrown10)', 'the rows in the well');
    const head = `${L} .TradeCenterMaster_head > .TradeCenterMaster_cell`;
    assert.equal(valueOf(head, 'border-bottom-color'), 'var(--brown20)');
    assert.equal(valueOf(head, 'font-size'), '1em');
    assert.equal(valueOf(`${L} .TradeCenterMaster_row > .BEAST_sorted`, 'align-self'), 'stretch');
    assert.equal(valueOf(`${L} .TradeCenterMaster_row.TradeCenterMaster_ticked > .BEAST_sorted`, 'background-color'), 'rgba(var(--pinkDark-triplet), 0.2)');
    assert.equal(valueOf(`${L} .TradeCenterMaster_c_age > .TradeCenterMaster_dial`, 'border-top-color'), 'var(--white)');
    for (const level of ['good', 'warn', 'bad']) assert.equal(valueOf(`${L} .TradeCenterMaster_ticked .BEAST_${level}`, 'color'), 'var(--white)');
    assert.equal(valueOf(`${L} .TradeCenterMaster_ticked .TradeCenterMaster_meter .TradeCenterMaster_bar.TradeCenterMaster_on`, 'background-color'), 'var(--white)');
    const good = lastSet(`${L} .TradeCenterMaster_good .TradeCenterMaster_bar.TradeCenterMaster_on`, 'background-color').at;
    assert.ok(lastSet(`${L} .TradeCenterMaster_ticked .TradeCenterMaster_meter .TradeCenterMaster_bar.TradeCenterMaster_on`, 'background-color').at > good, 'after the traffic light');
});

test('an action\'s value chip keeps its width at the right; the words take the rest, cut short, never under it (UI list item 40)', () => {
    const L = '.TradeCenterMaster_ledger';
    assert.equal(valueOf(`${L} .TradeCenterMaster_go > .TradeCenterMaster_buttonLabel`, 'flex'), '1');
    assert.equal(valueOf(`${L} .TradeCenterMaster_go > .TradeCenterMaster_buttonLabel`, 'overflow'), 'hidden');
    assert.equal(valueOf(`${L} .TradeCenterMaster_go > .TradeCenterMaster_goValue`, 'flex-shrink'), '0');
});

test('the S33 look (UI list items 47, 49, 50): room under the headings, the panel\'s title on the dark strip, a gap before the sex badge', () => {
    const L = '.TradeCenterMaster_ledger';
    assert.equal(valueOf(`${L} .TradeCenterMaster_headLine`, 'margin-bottom'), '0.2777777778rem');
    assert.equal(valueOf(`${L} .TradeCenterMaster_side > .TradeCenterMaster_paneHeading`, 'background-color'), 'var(--brown10)');
    assert.equal(valueOf('.TradeCenterMaster_paneStrip', 'background-color'), 'var(--brown10)', 'the same as the actions\' strip');
    assert.equal(valueOf(`${L} .TradeCenterMaster_c_sex`, 'margin-left'), '0.5555555556rem');
});

// UI list item 64: the chart's words take the rows' text size from BEAST_text (chart.js), so no rule here sizes the axes
// or the legend smaller; the axis's line and the legend's each have a height, the legend under the axis
test('the chart\'s axes and legend at the rows\' text size, each on a line of its own (UI list item 64)', () => {
    const chartText = /\.TradeCenterMaster_(axisX|axisY|axisLo|axisHi|axisName|axisGutter|legend|legendItem)\b/;
    const sized = rules.filter(([sels, body]) => sels.some(s => chartText.test(s.split(' ').at(-1))) && /(?:^|;)\s*font-size\s*:/.test(body))
        .map(([sels]) => sels.join(', '));
    assert.deepEqual(sized, [], 'no font-size of their own');
    for (const line of ['.TradeCenterMaster_axisX', '.TradeCenterMaster_legend', '.TradeCenterMaster_legendItem']) {
        assert.ok(rem(line, 'height') >= 1.6, `${line} as tall as a line of text`);
    }
    assert.ok(rem('.TradeCenterMaster_legend', 'margin-top') > 0, 'the legend a little under the axis');
    assert.equal(rem('.TradeCenterMaster_axisGutter', 'width'), rem('.TradeCenterMaster_axisY', 'width'), 'the axis\'s ends under the box\'s');
});

test('Market Insights: a gap between the Market pane\'s title and its note; a table\'s values right-aligned (UI list items 61, 67)', () => {
    const L = '.TradeCenterMaster_ledger';
    assert.ok(rem(`${L} .TradeCenterMaster_paneHead > .TradeCenterMaster_paneTitle`, 'margin-right') > 0, 'the title keeps a right margin');
    assert.equal(valueOf(`${L} .TradeCenterMaster_statValue`, 'justify-content'), 'flex-end');
});

test('the Animal pane: labels at the left, values right-aligned at the pane\'s right edge (UI list item 66)', () => {
    const A = '.TradeCenterMaster_ledger .TradeCenterMaster_animalPane';
    assert.equal(valueOf(`${A} .TradeCenterMaster_statLabel`, 'flex'), '1', 'the label takes what the values leave');
    assert.equal(valueOf(`${A} .TradeCenterMaster_statValue`, 'flex'), '0 0 auto', 'a value at its own width, at the right');
    assert.ok(rem(`${A} .TradeCenterMaster_statValue`, 'min-width') > 0, 'a value column\'s least width, so columns line up');
    assert.equal(valueOf('.TradeCenterMaster_ledger .TradeCenterMaster_statValue', 'justify-content'), 'flex-end');
});
