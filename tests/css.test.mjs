// TCM's stylesheet (css/mods/tcm.css) writes nothing Gameface doesn't support: no var() fallback, and no variable
// inside a shorthand such as border-color or border (Coherent's supported-features tables; the game writes neither
// form once in its 724 stylesheets; BEAST DESIGN.md, Layout)
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLUMNS, SIZED as TRADES_SIZED, SIZED_ROOM as TRADES_SIZED_ROOM } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/tradesdesk.js';
import { COLUMNS as SALES_COLUMNS, NAME_CELLS as SALES_NAME_CELLS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/salesdesk.js';
import { COLUMNS as INSIGHTS_COLUMNS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/insights.js';
import {
    BOX_HEIGHT, COMP_RIM, DOT, DOT_RIM, LINE, OVER_CARET, PAD, PAD_TOP, PAD_TOP_PINNED, PIN_LIFT, RING, RING_RIM,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/chart.js';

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
    assert.ok(columns <= room + 1e-9, `columns ${columns.toFixed(2)}rem, room ${room.toFixed(2)}rem`);   // a sum of tenths: equal fits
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
    assert.ok(columns <= room + 1e-9, `columns ${columns.toFixed(2)}rem, room ${room.toFixed(2)}rem`);   // a sum of tenths: equal fits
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

// UI list items 64, 74, 81, 82: the chart's values take the rows' text size from BEAST_text (chart.js), so no rule here
// sizes them smaller; the line of values across has a height; no legend, no medal names, no axis names
test('the chart\'s values at the rows\' text size, the values across a line of text; no legend, no medal names, no axis names (UI list items 64, 81, 82)', () => {
    const chartText = /\.TradeCenterMaster_(axisX|axisY|axisGutter|axisTicks|axisTick|axisValue|axisXTicks)\b/;
    const sized = rules.filter(([sels, body]) => sels.some(s => chartText.test(s.split(' ').at(-1))) && /(?:^|;)\s*font-size\s*:/.test(body))
        .map(([sels]) => sels.join(', '));
    assert.deepEqual(sized, [], 'no font-size of their own');
    assert.ok(rem('.TradeCenterMaster_axisX', 'height') >= 1.6, 'the values across as tall as a line of text');
    assert.equal(rem('.TradeCenterMaster_axisGutter', 'width') + rem('.TradeCenterMaster_axisGutter', 'margin-right'),
        rem('.TradeCenterMaster_axisY', 'width') + rem('.TradeCenterMaster_axisY', 'margin-right'), 'the values across under the box');
    assert.equal(valueOf('.TradeCenterMaster_axisXTicks', 'flex'), '1', 'as wide as the box');
    assert.deepEqual(rules.filter(([sels]) => sels.some(s => /legend|medalName|medalWord|lineEnd|axisName|axisLine|_trail/.test(s)))
        .map(([sels]) => sels.join(', ')), [], 'no legend, no medal names, no axis names, no trail of dots');
});

// UI list items 74, 84: the marks in rem, so they follow the player's UI scale: a dot 10px across at 1080p, 2px under the
// mock-up's 12, its cream rim, a comparable's brown rim and the ring in the mock-up's proportions to it. Each centred on
// its value, its edge inside its size; the plot's margin inside the box (chart.js PAD) just holds the ring whole
test('the chart\'s marks: a dot 10px at 1080p in rem, its rims and the ring in step; each centred and whole at an edge (UI list items 74, 84)', () => {
    const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} against ${b}`);
    const remOf = v => parseFloat(String(v));
    near(DOT * 18, 10, 'a dot 10px across at 1080p (1rem = 18px)');
    for (const [mark, size] of [['.TradeCenterMaster_point', DOT], ['.TradeCenterMaster_ring', RING]]) {
        assert.equal(valueOf(mark, 'box-sizing'), 'border-box', `${mark}: its edge inside its size`);
        near(rem(mark, 'width'), size, `${mark} wide`);
        near(rem(mark, 'height'), size, `${mark} high`);
        near(rem(mark, 'border-radius'), size / 2, `${mark} round`);
        near(remOf(valueOf(mark, 'margin-left')), -size / 2, `${mark}: centred across`);
        near(remOf(valueOf(mark, 'margin-top')), -size / 2, `${mark}: centred up`);
        assert.ok(PAD >= size / 2 - 1e-9, `${mark}: ${size / 2}rem from its centre, within the plot's ${PAD}rem margin`);
    }
    near(remOf(valueOf('.TradeCenterMaster_point', 'border')), DOT_RIM, 'the cream rim');
    near(remOf(valueOf('.TradeCenterMaster_point.TradeCenterMaster_comp', 'border')), COMP_RIM, 'a comparable\'s rim');
    near(remOf(valueOf('.TradeCenterMaster_ring', 'border')), RING_RIM, 'the ring\'s edge');
    near(DOT_RIM / DOT, 0.0833333333 / 0.6666666667, 'the rim in the mock-up\'s proportion');
    near(RING / DOT, 1.1111111111 / 0.6666666667, 'the ring in the mock-up\'s proportion');
    near(PAD, RING / 2, 'the margin just holds the ring');
    assert.equal(valueOf('.TradeCenterMaster_ledger .TradeCenterMaster_point', 'border-top-color'), 'var(--white)', 'the medal coin\'s cream');
    assert.equal(valueOf('.TradeCenterMaster_ledger .TradeCenterMaster_point.TradeCenterMaster_comp', 'border-top-color'), 'var(--brown)');
    assert.equal(valueOf('.TradeCenterMaster_chart', 'overflow'), 'hidden');
});

// UI list items 85, 95: a listing over the price axis's top is pinned with the game's up caret (ArrowComponent.css
// arrowDirection_up) in the game's arrows' brown. In the dot's middle it was too small to see; then above the dot at
// 12px, still hard to see, and a dot at the top price hid a pinned one on the same spot (S33i); now the dot lifted
// PIN_LIFT over the top line, the caret 16px above it, 2px clear of its rim, whole in the plot's taller top margin
// (chart.js PAD_TOP_PINNED)
test('a pinned dot\'s caret: the game\'s up caret in its arrows\' brown, above the lifted dot, wider than it, whole in the plot\'s top margin (UI list items 85, 95)', () => {
    const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} against ${b}`);
    const caret = '.TradeCenterMaster_ledger .TradeCenterMaster_overCaret';
    assert.equal(valueOf(caret, 'background-image'), 'url(/img/shapes/shapes_caretfillUp.svg)');
    assert.equal(valueOf(caret, 'filter'), 'var(--brown-filter)');
    assert.equal(valueOf(caret, 'position'), 'absolute');
    assert.equal(valueOf(caret, 'left'), '50%');
    near(parseFloat(valueOf(caret, 'margin-left')), -rem(caret, 'width') / 2, 'centred across');
    near(rem(caret, 'width'), OVER_CARET.width, 'chart.js\'s width');
    near(rem(caret, 'height'), OVER_CARET.height, 'chart.js\'s height');
    assert.ok(rem(caret, 'width') * 18 >= 16, 'at least 16px wide at 1080p (S33i)');
    // the pinned dot lifted: its centre PIN_LIFT over the top line, clear of a dot on the line
    const lifted = '.TradeCenterMaster_ledger .TradeCenterMaster_point.TradeCenterMaster_pointOver';
    near(parseFloat(valueOf(lifted, 'margin-top')), -(PIN_LIFT + DOT / 2), 'the dot\'s centre PIN_LIFT over the line');
    // its top from the dot's inner edge (inside the rim): the rim, the gap and its height above, so its foot is the gap
    // over the dot
    const top = parseFloat(valueOf(caret, 'top'));
    near(top, -(DOT_RIM + OVER_CARET.gap + OVER_CARET.height), 'above the dot, the gap clear of it');
    // in the box: the top line PAD_TOP_PINNED down, the dot's centre PIN_LIFT over it, its top half a dot above; the
    // caret's top under the box's top even over a comparable's wider rim
    assert.ok(PAD_TOP_PINNED > PAD_TOP, 'taller than the usual margin');
    for (const rim of [DOT_RIM, COMP_RIM]) {
        const caretTop = PAD_TOP_PINNED - PIN_LIFT - DOT / 2 + rim + top;
        assert.ok(caretTop >= 0, `whole in the margin with a ${rim}rem rim: ${caretTop}`);
    }
});

// UI list item 81: drawn as the game's Management graphs (LineChartGraph.js): on the panel with no ground of its own, the
// box 16rem high; an L of axis lines and a line at each price step, black at 20%, 2px; the median lines 2px in each
// medal's dark colour (Shared.css), round at the ends; the medal bands toned as the mock-up; Bargains as the game's
// on/off toggle (ToggleButton.css)
test('the chart drawn as the game\'s graphs: no ground, a 16rem box, the game\'s lines, the typical price and the animal\'s line, toned bands, the game\'s toggle (UI list items 81, 90)', () => {
    const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} against ${b}`);
    assert.equal(rem('.TradeCenterMaster_chart', 'height'), BOX_HEIGHT);
    assert.equal(BOX_HEIGHT, 16);
    assert.deepEqual(rules.filter(([sels, body]) => sels.some(s => /\.TradeCenterMaster_chart$/.test(s)) && /(?:^|;)\s*(background|border)/.test(body))
        .map(([sels]) => sels.join(', ')), [], 'no ground and no frame of its own');
    for (const line of ['.TradeCenterMaster_gridLine', '.TradeCenterMaster_axisLeft', '.TradeCenterMaster_axisBottom']) {
        assert.equal(valueOf(line, 'background-color'), 'rgba(0, 0, 0, 0.2)', `${line}: the game's black at 20%`);
    }
    for (const line of ['.TradeCenterMaster_gridLine', '.TradeCenterMaster_axisBottom', '.TradeCenterMaster_medianBar']) {
        near(rem(line, 'height'), LINE, `${line} 2px`);
        assert.equal(valueOf(line, 'margin-top'), `-${Number((LINE / 2).toFixed(10))}rem`, `${line} centred on its value`);
    }
    near(rem('.TradeCenterMaster_axisLeft', 'width'), LINE, 'the axis up the left 2px');
    near(rem('.TradeCenterMaster_medianBar', 'border-radius'), LINE / 2, 'round ends');
    near(LINE * 18, 2, 'the game\'s 2px at 1080p');
    // the typical price in the panel's brown, its ribbon brown at 15%, a faint mark at 40%; the animal's line in the
    // ring's pink (UI list item 90); no medal lines
    assert.equal(valueOf('.TradeCenterMaster_l_typical', 'background-color'), 'var(--brown)');
    assert.equal(valueOf('.TradeCenterMaster_l_faint', 'background-color'), 'rgba(var(--brown-triplet), 0.4)');
    assert.equal(valueOf('.TradeCenterMaster_l_own', 'background-color'), 'var(--pink)');
    assert.equal(valueOf('.TradeCenterMaster_ledger .TradeCenterMaster_ring', 'border-top-color'), 'var(--pink)', 'the ring\'s pink');
    assert.equal(valueOf('.TradeCenterMaster_ribbon', 'background-color'), 'rgba(var(--brown-triplet), 0.15)');
    assert.equal(valueOf('.TradeCenterMaster_medianLine.TradeCenterMaster_s_typical', 'pointer-events'), 'none', 'the mouse through to the ribbons and points');
    assert.equal(valueOf('.TradeCenterMaster_typicalPoint', 'background-color'), 'var(--brown)');
    near(rem('.TradeCenterMaster_typicalPoint', 'width'), DOT * 0.6, 'a point smaller than a dot');
    near(parseFloat(valueOf('.TradeCenterMaster_typicalPoint', 'margin-left')), -DOT * 0.3, 'centred on its value');
    assert.deepEqual(rules.filter(([sels]) => sels.some(s => /TradeCenterMaster_d_(none|bronze|silver|gold)/.test(s))).map(([s]) => s.join(', ')), [], 'no medal lines');
    const tone = { none: 'rgba(var(--white-triplet), 0.38)', bronze: 'rgba(var(--bronze-triplet), 0.4)', silver: 'rgba(var(--silver-triplet), 0.35)', gold: 'rgba(var(--gold-triplet), 0.2)' };
    for (const [m, v] of Object.entries(tone)) assert.equal(valueOf(`.TradeCenterMaster_b_${m}`, 'background-color'), v, `${m}'s band`);
    assert.equal(valueOf('.TradeCenterMaster_panelHead.TradeCenterMaster_chartHead', 'align-items'), 'center', 'the controls centred in the heading row');
    assert.equal(valueOf('.TradeCenterMaster_switchFrame', 'border-image'), 'url(/img/shapes/shapes_toggleframe.png)', 'the game\'s frame');
    assert.equal(valueOf('.TradeCenterMaster_switchFrame', 'filter'), 'var(--brown-filter)');
    assert.equal(valueOf('.TradeCenterMaster_switchFrame', 'opacity'), '0.2');
    assert.equal(valueOf('.TradeCenterMaster_switchThumb', 'background-color'), 'var(--brown)', 'off: brown at the left');
    assert.equal(valueOf('.TradeCenterMaster_switch.TradeCenterMaster_on .TradeCenterMaster_switchThumb', 'background-color'), 'var(--pink)', 'on: pink');
    assert.ok(rem('.TradeCenterMaster_switch.TradeCenterMaster_on .TradeCenterMaster_switchThumb', 'left') > rem('.TradeCenterMaster_switchThumb', 'left'), 'on: at the right');
});

test('Market Insights: a gap between the Market pane\'s title and its note; a table\'s values right-aligned (UI list items 61, 67, 92)', () => {
    const L = '.TradeCenterMaster_ledger';
    assert.ok(rem(`${L} .TradeCenterMaster_paneHead > .TradeCenterMaster_paneTitle`, 'margin-right') > 0, 'the title keeps a right margin');
    assert.equal(valueOf('.TradeCenterMaster_gtCell', 'justify-content'), 'flex-end');
});

// UI list item 78: the Animal pane's rows as the game's information rows: the label takes what the value leaves, cut
// at the row's end if it can't wrap; the value at its own width; the In line column a fixed width at the far right, its
// heading over it at the same width, so each panel's values stand in one line (as item 71's tables)
test('the Animal pane\'s rows: the label takes the room left, the value its own width, the In line column fixed under its heading (UI list item 78)', () => {
    assert.equal(valueOf('.TradeCenterMaster_infoLabel', 'flex'), '1', 'the label takes what the value leaves');
    assert.equal(valueOf('.TradeCenterMaster_infoLabel', 'overflow'), 'hidden', 'Gameface never shrinks a flex item below its text: cut, not pushed');
    assert.equal(valueOf('.TradeCenterMaster_infoValue', 'flex-shrink'), '0');
    assert.equal(valueOf('.TradeCenterMaster_infoValue', 'white-space'), 'nowrap');
    assert.equal(valueOf('.TradeCenterMaster_infoPlace', 'flex-shrink'), '0');
    assert.ok(rem('.TradeCenterMaster_infoPlace', 'width') > 0, 'In line at a fixed width');
    assert.equal(rem('.TradeCenterMaster_colHead', 'width'), rem('.TradeCenterMaster_infoPlace', 'width'), 'its heading as wide');
    // the heading's right edge over the column's: the panel heading's right padding and the heading's margin against the
    // row's right padding
    assert.ok(Math.abs(rem('.TradeCenterMaster_colHead', 'margin-right') + 0.3333333333 - 0.5555555556) < 1e-6, 'the heading over its column');
    assert.equal(valueOf('.TradeCenterMaster_infoRow', 'background-color'), 'var(--white)', 'cream rows');
    assert.ok(!rules.some(([sels, body]) => sels.includes('.TradeCenterMaster_infoRow') && /border(-top|-right|-bottom|-left)?-width\s*:\s*(?!0)/.test(body)), 'no outline: an outlined pill means "click me" in the game');
    assert.equal(valueOf('.TradeCenterMaster_panel', 'background-color'), 'var(--whiteBrown20)', 'the game\'s inner panel');
});

// UI list item 88: × Release a fixed width right of In line, its heading as wide over it; In line's heading, no longer
// the last, without its margin, so each heading stands over its column. The two leave the label and the value room in
// the 26.5rem pane (Gameface never shrinks a flex item below its content)
test('× Release: a fixed column right of In line, each heading over its column; room left for the label and the value (UI list item 88)', () => {
    const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} against ${b}`);
    assert.equal(valueOf('.TradeCenterMaster_infoTimes', 'flex-shrink'), '0');
    assert.equal(valueOf('.TradeCenterMaster_infoTimes', 'justify-content'), 'flex-end');
    assert.equal(rem('.TradeCenterMaster_colHead.TradeCenterMaster_colTimes', 'width'), rem('.TradeCenterMaster_infoTimes', 'width'), 'its heading as wide');
    near(rem('.TradeCenterMaster_colHead.TradeCenterMaster_colInner', 'margin-right'), 0, 'In line\'s heading right against × Release\'s');
    const L = '.TradeCenterMaster_ledger.TradeCenterMaster_insights .TradeCenterMaster_animalPane .TradeCenterMaster_viewport';
    const row = rem('.TradeCenterMaster_ledger .TradeCenterMaster_animalPane', 'width') - rem(L, 'padding-left') - rem(L, 'padding-right')
        - 2 * 0.4444444444 - 2 * 0.5555555556;
    const room = row - rem('.TradeCenterMaster_infoPlace', 'width') - rem('.TradeCenterMaster_infoTimes', 'width');
    // the label wraps to a second line where it must ("Default (Recommended −3%)"); the price beside it always fits
    assert.ok(room >= 12.5, `${room.toFixed(2)}rem for a label and its price`);
});

// UI list item 78: text in the pane never smaller than the rows' (BEAST DESIGN.md, the PZ2QoL Floor Rule): no rule for
// its pieces sets a size under 1em; the name at the game's page-title size
test('the Animal pane\'s text: nothing under the rows\' 1em; the name at the page-title size (UI list item 78)', () => {
    const pieces = /\.TradeCenterMaster_(animal\w*|panel\w*|colHead|info\w*|pill\w*|tl\w*|buyValue|valueText)\b/;
    const small = rules.filter(([sels, body]) => sels.some(x => pieces.test(x.split(' ').at(-1)))
        && /(?:^|;)\s*font-size\s*:\s*0?\.\d+em/.test(body)).map(([sels]) => sels.join(', '));
    assert.deepEqual(small, []);
    assert.equal(valueOf('.TradeCenterMaster_animalName', 'font-size'), '1.3333333333em');
    assert.equal(valueOf('.TradeCenterMaster_animalName', 'font-weight'), 'bold');
});

// UI list items 71, 92: Prices by group, every value column at a fixed width; nothing grows but the name, which is cut
// (Gameface never shrinks a flex item below its text: flex 1 and overflow hidden), so every row's values stand in one
// line whatever its name. The table, and What lists for more's fixed columns, fit the Market pane on the 98rem page
// beside the Animal pane at its fixed width (UI list item 78)
const MARKET_ROOM = () => {
    const L = '.TradeCenterMaster_ledger';
    // Market Insights' species list, 15rem (UI list item 99), not the desks' column
    const room = 98 - 2 * rem(`${L}.TradeCenterMaster_desk`, 'padding')
        - rem(`${L} .TradeCenterMaster_species.TradeCenterMaster_spList`, 'width')
        - rem(`${L} .TradeCenterMaster_species`, 'margin-right');
    // the Animal pane at its own width, its padding inside it; the Market pane the rest, its padding round its content
    const animal = rem(`${L} .TradeCenterMaster_animalPane`, 'width');
    const panePad = 2 * rem(`${L} .TradeCenterMaster_pane`, 'padding');
    // the well's padding, wider at the right for the scrollbar (UI list item 75)
    const wellPad = rem(`${L} .TradeCenterMaster_viewport`, 'padding') + rem(`${L}.TradeCenterMaster_insights .TradeCenterMaster_scrollPane > .TradeCenterMaster_viewport`, 'padding-right');
    return room - animal - rem(`${L} .TradeCenterMaster_animalPane`, 'margin-left') - panePad - wellPad
        - 2 * rem('.TradeCenterMaster_panel', 'padding');
};
test('Prices by group: every value column a fixed width, only the name grows and is cut; within the Market pane beside the Animal pane (UI list items 71, 78, 92)', () => {
    const L = '.TradeCenterMaster_ledger';
    const cell = '.TradeCenterMaster_gtCell';
    assert.equal(valueOf(cell, 'flex'), '0 0 auto', 'a value never grows nor shrinks');
    assert.equal(valueOf(cell, 'overflow'), 'hidden');
    assert.equal(valueOf(cell, 'white-space'), 'nowrap');
    assert.equal(valueOf(cell, 'box-sizing'), 'border-box', 'a width includes its padding, so the columns add up');
    for (const name of ['.TradeCenterMaster_gtLabel', '.TradeCenterMaster_gtName']) {
        assert.equal(valueOf(name, 'flex'), '1', `${name}: the rest`);
        assert.equal(valueOf(name, 'overflow'), 'hidden', `${name}: cut, not pushed`);
    }
    assert.equal(valueOf('.TradeCenterMaster_gtName', 'text-overflow'), 'ellipsis');
    const grows = rules.filter(([sels, body]) => sels.some(x => /\.TradeCenterMaster_gtCell$/.test(x))
        && /(?:^|;)\s*flex(-grow)?\s*:\s*(?!0)[\d.]/.test(body)).map(([sels]) => sels.join(', '));
    assert.deepEqual(grows, [], 'no flex-grow on a value');
    assert.equal(valueOf('.TradeCenterMaster_animalPane', 'flex'), '0 0 auto', 'the Animal pane never grown or shrunk');
    assert.equal(rem(`${L} .TradeCenterMaster_animalPane`, 'width'), 26.5, 'the mock-up\'s width');
    // the table: the fold's indent, the rows' side padding, the icon and at least 9rem for a name, 8 columns
    const indent = 0.5555555556;
    const rowPad = 2 * 0.5555555556;
    const icon = rem('.TradeCenterMaster_groupIcon', 'width') + rem('.TradeCenterMaster_groupIcon', 'margin-right');
    const table = indent + rowPad + icon + 9 + 8 * rem(cell, 'width');
    assert.ok(table <= MARKET_ROOM(), `Prices by group ${table.toFixed(2)}rem, room ${MARKET_ROOM().toFixed(2)}rem`);
    assert.equal(rem(cell, 'width'), 4.4, 'the mock-up\'s columns');
});

// UI list item 93: What lists for more, its fixed columns and at least 10rem of bar fit the Market pane
test('What lists for more: the name, count, median and multiple at fixed widths, the bar the rest; within the Market pane (UI list item 93)', () => {
    const fixed = ['moreName', 'moreCount', 'moreMedian', 'moreTimes'].map(k => rem(`.TradeCenterMaster_${k}`, 'width') + (rem(`.TradeCenterMaster_${k}`, 'margin-right') ?? 0));
    // the name 192px at 1080p, room for insights.js's 27 characters (S33i: Grey Wolf's morph names were cut mid-letter)
    assert.deepEqual(fixed.map(v => Number(v.toFixed(6))), [11.222222, 5.4, 5.2, 9.6], 'the widths, the name\'s with the gap after it');
    assert.ok(rem('.TradeCenterMaster_moreName', 'margin-right') > 0, 'a cut name clear of its count: a margin, as overflow clips at the padding\'s edge');
    for (const k of ['moreName', 'moreCount', 'moreMedian', 'moreTimes']) assert.equal(valueOf(`.TradeCenterMaster_${k}`, 'flex-shrink'), '0', k);
    assert.equal(valueOf('.TradeCenterMaster_moreTrack', 'flex'), '1', 'the bar takes the rest');
    assert.equal(valueOf('.TradeCenterMaster_moreBar', 'background-color'), 'var(--brown)');
    assert.equal(valueOf('.TradeCenterMaster_moreBase .TradeCenterMaster_moreBar', 'background-color'), 'rgba(var(--brown-triplet), 0.45)', 'the base\'s fainter');
    const row = rem('.TradeCenterMaster_moreGroup', 'padding-left') + 0.5555555556 + 0.6666666667
        + rem('.TradeCenterMaster_groupIcon', 'width') + rem('.TradeCenterMaster_groupIcon', 'margin-right') + fixed.reduce((a, b) => a + b, 0) + 10;
    assert.ok(row <= MARKET_ROOM(), `What lists for more ${row.toFixed(2)}rem, room ${MARKET_ROOM().toFixed(2)}rem`);
});

// UI list items 91, 92: the row that opens, as the game's ListItem with expanded: its outline (ButtonOutline.css
// listItem), the caret images ArrowComponent.css uses, 1.5556rem in brown, Rose Pink on hover, the rows under it
// indented as the filter's sub-rows; no text in it, the table or What lists for more set under the rows' 1em
test('the row that opens: the game\'s list item outline, its caret images down and up, Rose Pink on hover, the rows under it indented (UI list items 91, 92)', () => {
    const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} against ${b}`);
    const outline = '.TradeCenterMaster_foldOutline';
    for (const side of ['top', 'right', 'bottom', 'left']) assert.equal(valueOf(outline, `border-${side}-color`), 'var(--outlineLight)', `${side}: Outline Light`);
    near(rem(outline, 'border-top-width'), 0.1111111111, 'the outline 2px');
    near(rem(outline, 'border-bottom-width'), 0.2222222222, 'its foot 4px');
    assert.equal(valueOf(outline, 'opacity'), '0.9');
    assert.equal(valueOf(outline, 'pointer-events'), 'none');
    assert.equal(valueOf('.TradeCenterMaster_foldRow:hover', 'background-color'), 'var(--pink)');
    assert.equal(valueOf('.TradeCenterMaster_foldFill', 'background-color'), 'var(--white)', 'the cream fill inside the pink');
    const caret = '.TradeCenterMaster_foldCaret';
    assert.equal(valueOf(caret, 'background-image'), 'url(/img/shapes/shapes_caretfill.svg)', 'down while closed');
    assert.equal(valueOf(`${caret}.TradeCenterMaster_up`, 'background-image'), 'url(/img/shapes/shapes_caretfillUp.svg)', 'up while open');
    assert.equal(valueOf(caret, 'filter'), 'var(--brown-filter)');
    near(rem(caret, 'width'), 1.5555555556, 'ArrowComponent\'s size');
    assert.equal(valueOf('.TradeCenterMaster_foldBody', 'padding'), '0.4444444444rem 0 0 0.5555555556rem', 'indented as the filter\'s sub-rows');
    assert.equal(valueOf('.TradeCenterMaster_foldLabel', 'flex'), '1');
    assert.equal(valueOf('.TradeCenterMaster_foldValue', 'flex-shrink'), '0');
    assert.equal(valueOf('.TradeCenterMaster_foldMedal.TradeCenterMaster_ownColours', 'filter'), 'none', 'the medal in its own colours');
    const pieces = /\.TradeCenterMaster_(fold\w*|gt\w*|group\w*|more\w*)\b/;
    const small = rules.filter(([sels, body]) => sels.some(x => pieces.test(x.split(' ').at(-1)))
        && /(?:^|;)\s*font-size\s*:/.test(body)).map(([sels]) => sels.join(', '));
    assert.deepEqual(small, [], 'no size of their own: the rows\' text, the headings BEAST\'s Label');
});


// UI list item 63: the list under the panes a fixed height, about 8 rows, the panes the rest; 40% left 3 rows in a tall box
// while the panes ran off their foot
test('Market Insights: the list under the panes about 8 rows high, a fixed height; the panes take the rest (UI list item 63)', () => {
    const L = '.TradeCenterMaster_ledger';
    const box = lastSet('.TradeCenterMaster_insBottom', 'height').v;
    assert.match(box, /rem$/, 'a fixed height, not a share of the page');
    const h = rem('.TradeCenterMaster_insBottom', 'height');
    const row = rem(`${L} .TradeCenterMaster_row`, 'height') + 0.1111111111;   // BEAST_row + BEAST_row's gap
    assert.ok(h / row >= 7.5 && h / row <= 9, `${(h / row).toFixed(1)} rows high`);
    // its tabs (BEAST's toggle, 2.2222rem, with its line's margins), its headings, the well's padding: the rows' room
    const tabs = 2.2222222222 + 2 * 0.2777777778;
    const head = rem(`${L} .TradeCenterMaster_head`, 'height') + rem(`${L} .TradeCenterMaster_headLine`, 'margin-bottom');
    const rows = (h - tabs - head - 2 * rem(`${L} .TradeCenterMaster_viewport`, 'padding')) / row;
    assert.ok(rows >= 5 && rows < 7, `${rows.toFixed(1)} rows show`);
    assert.equal(valueOf('.TradeCenterMaster_insTop', 'flex'), '1', 'the panes take the rest');
});

// UI list item 65: the list's columns as the Sales Desk's: Name at its width, the tab's own columns sharing the width
// left, every tab's columns within the 98rem page
test('Market Insights: Name at its width, the tab\'s own columns sharing what is left, each tab within the 98rem page (UI list item 65)', () => {
    const L = '.TradeCenterMaster_ledger';
    const I = `${L}.TradeCenterMaster_insights`;
    const prop = (k, p) => rem(`${I} .TradeCenterMaster_c_${k}`, p) ?? rem(`${L} .TradeCenterMaster_c_${k}`, p);
    const grow = k => lastSet(`${I} .TradeCenterMaster_c_${k}`, 'flex-grow').v ?? lastSet(`${L} .TradeCenterMaster_c_${k}`, 'flex-grow').v;
    assert.equal(prop('animal', 'width'), rem(`${L}.TradeCenterMaster_sales .TradeCenterMaster_c_animal`, 'width'), 'Name at the Sales Desk\'s width');
    assert.equal(grow('animal'), '0', 'Name doesn\'t grow');
    const room = 98 - 2 * rem(`${L}.TradeCenterMaster_desk`, 'padding')
        - rem(`${L} .TradeCenterMaster_species`, 'width') - rem(`${L} .TradeCenterMaster_species`, 'margin-right')
        - rem(`${L} .TradeCenterMaster_viewport`, 'padding') - rem(`${I} .TradeCenterMaster_scrollPane > .TradeCenterMaster_viewport`, 'padding-right');
    const shared = new Set(SALES_COLUMNS);
    for (const [tab, columns] of Object.entries(INSIGHTS_COLUMNS)) {
        const keys = columns.map(([k]) => k);
        assert.deepEqual(keys.filter(k => prop(k, 'width') == null), [], `${tab}: every column has its width`);
        const sum = keys.reduce((n, k) => n + prop(k, 'width') + (prop(k, 'margin-left') ?? 0) + (prop(k, 'margin-right') ?? 0), 0);
        assert.ok(sum <= room, `${tab}: columns ${sum.toFixed(2)}rem, room ${room.toFixed(2)}rem`);
        const own = keys.filter(k => !shared.has(k) || ['price', 'confidence'].includes(k));
        assert.deepEqual(own.filter(k => grow(k) !== '1'), [], `${tab}: its own columns share the width left`);
        assert.deepEqual(keys.filter(k => !own.includes(k) && grow(k) === '1'), [], `${tab}: the animal's columns keep their widths`);
    }
});

// UI list item 75: the game's scrollbar (ScrollBar.css): its track brown at 20%, its thumb brown at 60%, 0.2222rem wide,
// shown only while on; at the box's right edge in the well's right padding, so it covers no row; the list's headings
// padded the same, so they stay over their columns
test('Market Insights\' scrollbar: the game\'s track and thumb, hidden unless on, in the well\'s right padding (UI list item 75)', () => {
    const I = '.TradeCenterMaster_ledger.TradeCenterMaster_insights';
    assert.equal(valueOf('.TradeCenterMaster_scrollBar', 'display'), 'none');
    assert.equal(valueOf('.TradeCenterMaster_scrollBar.TradeCenterMaster_scrollOn', 'display'), 'flex');
    assert.equal(valueOf('.TradeCenterMaster_scrollBar', 'position'), 'absolute');
    assert.equal(rem('.TradeCenterMaster_scrollBar', 'width'), 0.2222222222, 'the game\'s bar width');
    assert.equal(valueOf('.TradeCenterMaster_scrollTrack', 'background-color'), 'var(--brown20)');
    assert.equal(valueOf('.TradeCenterMaster_scrollThumb', 'background-color'), 'var(--brown)');
    assert.equal(valueOf('.TradeCenterMaster_scrollThumb', 'opacity'), '0.6');
    const pad = rem(`${I} .TradeCenterMaster_scrollPane > .TradeCenterMaster_viewport`, 'padding-right');
    assert.ok(rem('.TradeCenterMaster_scrollBar', 'right') + rem('.TradeCenterMaster_scrollBar', 'width') < pad, 'inside the well\'s right padding');
    assert.equal(rem(`${I} .TradeCenterMaster_headLine`, 'padding-right'), pad, 'the headings over their columns');
    for (const p of ['flex', 'min-height', 'overflow']) {
        assert.equal(valueOf('.TradeCenterMaster_scrollPane', p), valueOf('.TradeCenterMaster_viewport', p), `the wrapper fills and clips as the box: ${p}`);
    }
});

// UI list item 99: Market Insights' species list as the game's Zoopedia: 15rem, rows of the game's list-item height with
// the small portrait (3.5556rem), the sticker's inner shape in the land green, the name bold
test('the species list: 15rem, the Zoopedia\'s rows and small portrait, the sticker in the land green (UI list item 99)', () => {
    const L = '.TradeCenterMaster_ledger';
    assert.equal(rem(`${L} .TradeCenterMaster_species.TradeCenterMaster_spList`, 'width'), 15);
    assert.equal(rem('.TradeCenterMaster_spRow', 'height'), 3.5555555556);
    assert.equal(rem('.TradeCenterMaster_spPortrait', 'width'), 3.5555555556);
    assert.equal(rem('.TradeCenterMaster_spPortrait', 'height'), 3.5555555556);
    assert.equal(valueOf('.TradeCenterMaster_spShape', 'background-image'), 'url(/img/shapes/shapes_StickerInner.svg)');
    assert.equal(valueOf('.TradeCenterMaster_spShape', 'filter'), 'var(--land-filter)');
    assert.equal(valueOf('.TradeCenterMaster_spName', 'font-weight'), 'bold');
    assert.ok(rem('.TradeCenterMaster_spInner', 'left') >= rem('.TradeCenterMaster_spPortrait', 'width'), 'the text clear of the portrait');
    assert.equal(valueOf('.TradeCenterMaster_spRow.TradeCenterMaster_on .TradeCenterMaster_spPill', 'background-color'), 'var(--pink)');
});

// S35: Gameface's divs are blocks, so the row of name and count stacked the count under "N in storage" at the left; and
// the circle sat centred in the portrait's box, the animals low and right of it. The game's placement:
// AnimalListButton_image (0.5556rem left of the pill, 0.3889rem up from its bottom), the pill the row's full height
// (ListItemBackground), the circle at the box's lower right (AnimalPortrait_stickerContainer small, top and left 0.7778rem)
test('the species row: the count at the right, the portrait placed as the game places it (S35)', () => {
    for (const s of ['.TradeCenterMaster_spInner', '.TradeCenterMaster_spText']) {
        assert.equal(valueOf(s, 'display'), 'flex', `${s} lays out as flex`);
    }
    assert.equal(valueOf('.TradeCenterMaster_spInner', 'flex-direction'), 'row', 'name and count side by side');
    assert.equal(valueOf('.TradeCenterMaster_spText', 'flex'), '1', 'the text takes the room, the count goes to the right');
    assert.equal(valueOf('.TradeCenterMaster_spInner .TradeCenterMaster_speciesCount', 'flex-shrink'), '0');
    assert.equal(rem('.TradeCenterMaster_spInner', 'right'), 0.5555555556, 'the inset the names\' room (SPECIES_NAME_EM) was measured with');
    // the pill fills the row's height; the portrait 0.5556rem left of it, 0.3889rem up from its bottom
    assert.equal(rem('.TradeCenterMaster_spPill', 'top') ?? Number(valueOf('.TradeCenterMaster_spPill', 'top')), 0);
    assert.equal(rem('.TradeCenterMaster_spPill', 'bottom') ?? Number(valueOf('.TradeCenterMaster_spPill', 'bottom')), 0);
    assert.equal(rem('.TradeCenterMaster_spPill', 'left') - Number(valueOf('.TradeCenterMaster_spPortrait', 'left').replace('rem', '')), 0.5555555556);
    assert.equal(rem('.TradeCenterMaster_spPortrait', 'bottom'), 0.3888888889);
    assert.ok(rem('.TradeCenterMaster_spRow', 'margin-top') >= rem('.TradeCenterMaster_spPortrait', 'bottom'),
        'room above each row for the portrait standing over its pill');
    // the circle (2.7778rem, AnimalPortrait small) at the box's lower right, the shape filling it, the picture the box
    assert.equal(rem('.TradeCenterMaster_spSticker', 'top'), 0.7777777778);
    assert.equal(rem('.TradeCenterMaster_spSticker', 'left'), 0.7777777778);
    for (const side of ['right', 'bottom']) assert.equal(valueOf('.TradeCenterMaster_spSticker', side), '0');
    for (const side of ['left', 'right', 'top', 'bottom']) {
        assert.equal(valueOf('.TradeCenterMaster_spShape', side), '0', `shape ${side}`);
        assert.equal(valueOf('.TradeCenterMaster_spArt', side), '0', `picture ${side}`);
    }
    assert.equal(valueOf('.TradeCenterMaster_spPortrait', 'pointer-events'), 'none', 'the portrait passes clicks to the row');
});

// UI list item 101 (S35d): the desks' species lists are Market Insights' at its 15rem (the owner's pick), their tables 3rem
// narrower (the room tests above); All species draws the game's animals icon white in the circle
test('the desks\' species lists: Market Insights\' 15rem; All species\' icon white, centred in the circle (UI list item 101)', () => {
    const L = '.TradeCenterMaster_ledger';
    for (const d of ['sales', 'trades']) assert.equal(rem(`${L}.TradeCenterMaster_${d} .TradeCenterMaster_species`, 'width'), 15, d);
    assert.equal(rem(`${L} .TradeCenterMaster_species.TradeCenterMaster_spList`, 'width'), 15);
    assert.equal(valueOf('.TradeCenterMaster_spIcon', 'filter'), 'var(--white-filter)');
    const centre = rem('.TradeCenterMaster_spSticker', 'left') + (3.5555555556 - rem('.TradeCenterMaster_spSticker', 'left')) / 2;
    assert.ok(Math.abs(rem('.TradeCenterMaster_spIcon', 'left') + rem('.TradeCenterMaster_spIcon', 'width') / 2 - centre) < 1e-6, 'centred across');
    assert.ok(Math.abs(rem('.TradeCenterMaster_spIcon', 'top') + rem('.TradeCenterMaster_spIcon', 'height') / 2 - centre) < 1e-6, 'and down');
});

// S36b: the desks cut their Name and Species cells to the columns' widths in code (deskparts.js fitCell), so those widths
// are the CSS's
test('the desks\' name cells are cut to their columns\' widths as tcm.css sets them (S36b)', () => {
    const L = '.TradeCenterMaster_ledger';
    for (const k of Object.keys(SALES_NAME_CELLS)) assert.equal(rem(`${L}.TradeCenterMaster_sales .TradeCenterMaster_c_${k}`, 'width'), SALES_NAME_CELLS[k][0], `sales ${k}`);
});

// S36d: the Trades Desk sizes its names and its listing's own words to their text at each draw (layoutColumns), sharing
// the room tcm.css gives those columns on the 98rem page, so the table still fits it
test('the Trades Desk\'s sized columns share the room tcm.css gives them (S36d)', () => {
    const T = '.TradeCenterMaster_ledger.TradeCenterMaster_trades';
    const css = TRADES_SIZED.reduce((s, k) => s + rem(`${T} .TradeCenterMaster_c_${k}`, 'width'), 0);
    assert.ok(Math.abs(css - TRADES_SIZED_ROOM) < 1e-9, `tcm.css ${css}rem, the desk's ${TRADES_SIZED_ROOM}rem`);
});

// S36c: the Trades Desk's On market ran into Staleness. Its widest text over a 12 h listing (the game's longest: time up
// and time left add up to it) fits the column in the game's font at the cells' size (deskparts.js CELL_EM_PER_REM), and
// Asking and vs Rec., which gave it their room, still hold their headings (bold, at the cells' size: "Asking" measured
// 50.6px in S36b) and values; 0.1em to spare, the fonts measured within about 1%
test('the Trades Desk\'s On market holds its widest two times; Asking and vs Rec. their headings and values (S36c)', async () => {
    const { textEm } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/marketstats.js');
    const { spanText } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/reprice.js');
    const { CELL_EM_PER_REM, CELL_PAD_REM } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js');
    const T = '.TradeCenterMaster_ledger.TradeCenterMaster_trades';
    const needs = (text, weight) => (textEm(text, weight) + 0.1) / CELL_EM_PER_REM + 2 * CELL_PAD_REM;
    let widest = '';
    for (let left = 0; left <= 12 * 60; left += 1) {
        const t = `${spanText((12 * 60 - left) * 60)} · ${spanText(left * 60)}`;
        if (textEm(t, 'regular') > textEm(widest, 'regular')) widest = t;
    }
    assert.ok(needs(widest, 'regular') <= rem(`${T} .TradeCenterMaster_c_market`, 'width'), `"${widest}" needs ${needs(widest, 'regular').toFixed(2)}rem`);
    for (const [k, head, values, weight] of [['asking', 'Asking', ['99,999'], 'bold'], ['vs', 'vs Rec.', ['+100%', '−100%', '±0%'], 'regular']]) {
        const width = rem(`${T} .TradeCenterMaster_c_${k}`, 'width');
        assert.ok(needs(head, 'bold') <= width, `${k}'s heading`);
        for (const v of values) assert.ok(needs(v, weight) <= width, `${k} ${v}`);
    }
});

// S36c (owner): the desks' bands start a second row with what doesn't fit, its pieces at the right; the band's
// pieces keep their own widths (Show's options stay together)
test('the desks\' band wraps what doesn\'t fit to a second row, at the right (S36c)', () => {
    const band = '.TradeCenterMaster_ledger .TradeCenterMaster_filters';
    assert.equal(valueOf(band, 'flex-wrap'), 'wrap');
    assert.equal(valueOf(band, 'justify-content'), 'flex-end', 'a second row\'s pieces at the right');
    assert.ok(rem(band, 'row-gap') > 0, 'room between the rows');
    assert.equal(valueOf('.TradeCenterMaster_ledger .TradeCenterMaster_group > .TradeCenterMaster_toggle', 'flex-wrap'), 'nowrap', 'a group\'s options stay on one row');
});
