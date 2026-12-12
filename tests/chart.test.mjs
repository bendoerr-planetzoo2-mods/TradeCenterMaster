// Market Insights' chart (chart.js; spec 6.3; release 1 plan T11; UI list items 81-84): where each dot, band, median
// line and the ring go, in percentages of the plot, the axes' steps, the tooltips, and the element it builds on a small
// fake DOM.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BOX_HEIGHT, buildChart, clipLine, layout, MEDAL_WORDS, niceScale, PAD, PLOT_WIDTH, pointTip, priceTop, segment, slopeTip,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/chart.js';
import { AXES } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/marketstats.js';
import { node } from './dom.mjs';

const l = (key, medal, score, price, size = 0.5) => ({ key, medal, score, price, genes: { size, longevity: 0.5 } });
const BOOK = [
    l('a', 'gold', 80, 3000), l('b', 'gold', 82, 3200), l('c', 'gold', 84, 3400), l('d', 'gold', 86, 3600),
    l('e', 'silver', 60, 1500), l('f', 'silver', 70, 2500),
];
const doc = { createElement: () => node() };
const remText = n => `${Number(n.toFixed(10))}rem`;
// every element under n, n first
const everything = n => [n, ...n.children.flatMap(everything)];
const words = n => everything(n).map(c => c.textContent).filter(Boolean);
const priceText = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// a gene axis's line: gold's Vitality from 0.6 to 0.9, its price rising with it
const GENES = [0.6, 0.7, 0.8, 0.9].map((v, i) => l(`g${i}`, 'gold', 80 + i, 3000 + 500 * i, v)).concat(BOOK.slice(4));
const plotOf = el => el.all('.TradeCenterMaster_plot')[0];

test('layout: dots by axis value across and price up, in the plot', () => {
    const g = layout(BOOK, 'score');
    const a = g.dots.find(d => d.listing.key === 'a');
    assert.equal(a.medal, 'gold');
    assert.equal(a.x, 80);
    assert.equal(a.left, ((80 - 60) / 40) * 100);
    assert.equal(a.top, (1 - 3000 / 4000) * 100);
});

// UI list item 74: across always to 100, from the whole ten at or under the least value, a value every 10
test('the gene axis: always to 100, from a whole ten, a value every 10 (UI list item 74)', () => {
    const g = layout(BOOK, 'score');
    assert.deepEqual([g.x.lo, g.x.hi], [60, 100]);
    assert.deepEqual(g.x.ticks.map(t => t.value), [60, 70, 80, 90, 100]);
    assert.deepEqual(g.x.ticks.map(t => t.left), [0, 25, 50, 75, 100]);
    assert.equal(layout([l('a', 'none', 44, 100)], 'score').x.lo, 40, '44: from 40');
    assert.equal(layout([l('a', 'none', 41, 100), l('b', 'none', 52, 100)], 'score').x.hi, 100, 'listings to 52: still to 100');
    assert.equal(layout([l('a', 'gold', 100, 100)], 'score').x.lo, 90, 'all at 100: from 90');
    assert.equal(layout([l('a', 'none', 3, 100)], 'score').x.lo, 0);
    assert.equal(layout(BOOK, 'score', { x: 35, y: 100 }).x.lo, 30, 'the ring counts');
    assert.equal(layout(BOOK, 'size').x.lo, 50, 'Vitality 0.5: from 50');
});

// UI list item 74: up from 0 to the dearest listing rounded up to a round step, never under it; 4 or 5 steps
test('the price axis: from 0 to the dearest listing rounded up to a round step, its values at each step; no listing cut (UI list item 74)', () => {
    const g = layout(BOOK, 'score');
    assert.deepEqual([g.y.hi, g.y.step], [4000, 1000]);
    assert.deepEqual(g.y.ticks.map(t => t.value), [0, 1000, 2000, 3000, 4000]);
    assert.deepEqual(g.y.ticks.map(t => t.top), [100, 75, 50, 25, 0]);
    // the owner's Grey Wolf: listings to 4,500 under a top of 3,400; now 5,000
    assert.deepEqual(niceScale(4500), { hi: 5000, step: 1000 });
    assert.deepEqual(niceScale(9052), { hi: 10000, step: 2000 });
    assert.deepEqual(niceScale(120), { hi: 125, step: 25 });
    assert.deepEqual(niceScale(7), { hi: 8, step: 2 });
    assert.deepEqual(niceScale(1), { hi: 1, step: 1 }, 'whole CC');
    for (const max of [7, 99, 100, 101, 999, 1234, 3400, 4500, 9052, 25000, 123456]) {
        const s = niceScale(max);
        assert.ok(s.hi >= max && s.hi - s.step < max, `${max}: ${s.hi} the least round top over it`);
        assert.ok(s.hi / s.step <= 5 && s.hi / s.step >= 2, `${max}: ${s.hi / s.step} steps`);
        assert.ok(Number.isInteger(s.step), `${max}: whole steps`);
    }
    // one dear listing: the top over it, every dot inside the plot (S28a's 9,052 among a median of 900 no longer cut)
    const dear = layout([...BOOK, l('z', 'gold', 90, 90000)], 'score');
    assert.equal(dear.y.hi, 100000);
    assert.ok(dear.dots.every(d => d.top >= 0 && d.top <= 100 && d.left >= 0 && d.left <= 100));
    assert.ok(Math.abs(dear.dots.find(d => d.listing.key === 'z').top - 10) < 1e-9);
    const ring = layout(BOOK, 'score', { x: 81, y: 4200 });
    assert.equal(ring.y.hi, 5000, 'the ring counts');
});

test('layout: a median line for each medal with 4 or more points, between its fit\'s ends; the medal bands only on the gene score, touching', () => {
    const g = layout(BOOK, 'score');
    assert.deepEqual(g.lines.map(x => x.medal), ['gold'], 'two silver points: no line');
    const gold = g.lines[0];
    assert.equal(gold.slope, 100);
    assert.deepEqual([gold.from.left, gold.from.top], [50, 25], 'from 80 at 3,000');
    assert.ok(Math.abs(gold.to.left - 65) < 1e-9 && Math.abs(gold.to.top - 10) < 1e-9, 'to 86 at 3,600');
    assert.deepEqual(g.bands.map(b => [b.medal, b.slope]), [['none', null], ['bronze', null], ['silver', null], ['gold', 100]],
        'every medal a band, its slope with it; none where no line is fitted');
    assert.deepEqual(layout(BOOK, 'size').bands, [], 'no bands on a gene');
    // the bands touch from the plot's left edge to 100, no gap where there is no listing
    const [first, last] = [g.bands[0], g.bands.at(-1)];
    assert.ok(Math.abs(first.left) < 1e-9, 'the first band from the left edge');
    assert.ok(Math.abs(last.left + last.width - 100) < 1e-9, 'the last band to 100');
    for (let i = 1; i < g.bands.length; i += 1) {
        const prev = g.bands[i - 1];
        assert.ok(Math.abs(prev.left + prev.width - g.bands[i].left) < 1e-9, `no gap before ${g.bands[i].medal}`);
    }
    const r = layout([l('a', 'gold', 50, 1000), l('b', 'gold', 51, 1100)], 'score', { x: 52, y: 1200 });
    assert.ok(r.ring.left > 0 && r.ring.left < 100);
    assert.equal(layout(BOOK, 'score', { x: null, y: 100 }).ring, null);
});

// UI list items 81, 82: the median lines solid, the game's 2px in the medal's dark colour; a strip placed between the
// line's ends and turned to its slope on the plot as the game lays it out
test('a median line: a solid strip between its ends, turned to the plot\'s shape, measured again by fit() (UI list item 81)', () => {
    // a line from (50%, 25%) to (65%, 10%) on a plot half as high as wide
    const s = segment({ left: 50, top: 25 }, { left: 65, top: 10 }, 0.5);
    assert.deepEqual([s.left, s.top], [57.5, 17.5], 'centred between its ends');
    assert.ok(Math.abs(s.width - Math.hypot(15, 7.5)) < 1e-9, 'its length a share of the plot\'s width');
    assert.ok(Math.abs(s.angle - (Math.atan2(-7.5, 15) * 180) / Math.PI) < 1e-9, 'rising to the right: turned up');
    assert.equal(segment({ left: 10, top: 40 }, { left: 30, top: 40 }, 0.3).angle, 0, 'flat: not turned');
    // cut where a fit runs under 0 (the plot's foot), whole when inside
    assert.deepEqual(clipLine({ left: 0, top: 120 }, { left: 40, top: 80 }), { from: { left: 20, top: 100 }, to: { left: 40, top: 80 } });
    assert.deepEqual(clipLine({ left: 0, top: 60 }, { left: 40, top: 20 }), { from: { left: 0, top: 60 }, to: { left: 40, top: 20 } });
    assert.equal(clipLine({ left: 0, top: 110 }, { left: 40, top: 105 }), null, 'all under 0: no line');

    const { el, fit } = buildChart(doc, { listings: BOOK, axis: 'score', ratio: 0.5 });
    const strips = el.all('.TradeCenterMaster_medianLine');
    assert.equal(strips.length, 1, 'gold\'s; silver has too few');
    const bar = strips[0].children[0];
    assert.ok(bar.classList.contains('TradeCenterMaster_medianBar') && bar.classList.contains('TradeCenterMaster_d_gold'), 'in gold\'s dark colour');
    assert.equal(el.all('.TradeCenterMaster_trail').length, 0, 'no trail of dots');
    assert.equal(strips[0].style.left, '57.50%');
    assert.equal(strips[0].style.top, '17.50%');
    assert.equal(strips[0].style.width, `${Math.hypot(15, 7.5).toFixed(3)}%`);
    assert.equal(strips[0].style.transform, `translate(-50%, -50%) rotate(${((Math.atan2(-7.5, 15) * 180) / Math.PI).toFixed(3)}deg)`);
    assert.equal(fit(), null, 'not laid out yet: nothing measured');
    plotOf(el).getBoundingClientRect = () => ({ width: 400, height: 100 });
    assert.equal(fit(), 0.25, 'the plot\'s height over its width');
    assert.equal(strips[0].style.transform, `translate(-50%, -50%) rotate(${((Math.atan2(-3.75, 15) * 180) / Math.PI).toFixed(3)}deg)`, 'turned to the measured shape');
    // before any measure: the plot's shape on the 98rem page
    const first = buildChart(doc, { listings: BOOK, axis: 'score' }).el.all('.TradeCenterMaster_medianLine')[0];
    const guess = (BOX_HEIGHT - 2 * PAD) / PLOT_WIDTH;
    assert.equal(first.style.transform, `translate(-50%, -50%) rotate(${((Math.atan2(-15 * guess, 15) * 180) / Math.PI).toFixed(3)}deg)`);
});

// UI list item 82: no medal names and no key; the colours say the medal. The slope per point stays reachable: a band's
// tooltip on the gene score, a median line's on every axis
test('no medal names and no key on any axis; the slope per point in a band\'s and a median line\'s tooltip (UI list item 82)', () => {
    for (const axis of Object.keys(AXES)) {
        const { el } = buildChart(doc, { listings: axis === 'score' ? BOOK : GENES, axis, addTip: () => {} });
        const medals = new Set([...Object.values(MEDAL_WORDS), 'No medal']);
        assert.deepEqual(words(el).filter(w => medals.has(w)), [], `${axis}: no medal's word`);
        assert.equal(el.all('.TradeCenterMaster_medalName').length + el.all('.TradeCenterMaster_legend').length, 0, `${axis}: no name, no key`);
        assert.equal(el.all('.BEAST_icon').filter(i => /Genetics_|Trend/.test(i.style.backgroundImage)).length, 0, `${axis}: no medal icon`);
    }
    const tips = new Map();
    const { el } = buildChart(doc, { listings: BOOK, axis: 'score', addTip: (e, t) => tips.set(e, t) });
    const bands = el.all('.TradeCenterMaster_band');
    assert.deepEqual(bands.map(b => ['none', 'bronze', 'silver', 'gold'].find(m => b.classList.contains(`TradeCenterMaster_b_${m}`))),
        ['none', 'bronze', 'silver', 'gold']);
    assert.deepEqual(bands.map(b => tips.get(b)),
        ['None: too few listings', 'Bronze: too few listings', 'Silver: too few listings', 'Gold: +100 CC per gene point']);
    assert.deepEqual(el.all('.TradeCenterMaster_medianLine').map(s => tips.get(s)), ['Gold: +100 CC per gene point']);
    // the bands in the plot's layer under the dots (so they still take the mouse), from the box's top to zero
    const plot = plotOf(el);
    assert.ok(bands.every(b => b.parentNode === plot && b.style.top === remText(-PAD)));
    assert.ok(plot.children.indexOf(bands.at(-1)) < plot.children.indexOf(el.all('.TradeCenterMaster_point')[0]), 'the dots over the bands');
    const vTips = new Map();
    const v = buildChart(doc, { listings: GENES, axis: 'size', addTip: (e, t) => vTips.set(e, t) }).el;
    assert.equal(v.all('.TradeCenterMaster_band').length, 0, 'no bands on a gene');
    const lines = v.all('.TradeCenterMaster_medianLine');
    assert.equal(lines.length, 1, 'the gold line; silver has no line');
    assert.match(vTips.get(lines[0]), /^Gold: [+−][\d,]+ CC per Vitality point$/);
    assert.equal(slopeTip('bronze', 353.2), 'Bronze: +353 CC per gene point');
    assert.equal(slopeTip('gold', 1234.4), 'Gold: +1,234 CC per gene point');
    assert.equal(slopeTip('silver', -12.4, 'longevity'), 'Silver: −12 CC per Longevity point');
    assert.equal(slopeTip('none', 0.2), 'None: +0 CC per gene point');
    assert.equal(slopeTip('none', null), 'None: too few listings');
});

// UI list item 83: a dot's tooltip has both values, its price in CC and its place across under the axis's name; the
// ring's the same after the animal's name
test('a dot\'s tooltip: its price in CC and its place across with the axis\'s name; the ring\'s after the animal\'s name (UI list item 83)', () => {
    const tipsOn = (axis, ring) => {
        const tips = new Map();
        const { el } = buildChart(doc, { listings: GENES, axis, ring, priceText, addTip: (e, t) => tips.set(e, t) });
        return { el, tips, of: key => tips.get(el.all('.TradeCenterMaster_point')[GENES.findIndex(x => x.key === key)]) };
    };
    assert.equal(tipsOn('score').of('g1'), '3,500 CC · Average genetics 81');
    assert.equal(tipsOn('size').of('g1'), '3,500 CC · Vitality 70');
    assert.equal(tipsOn('longevity').of('g1'), '3,500 CC · Longevity 50');
    const r = tipsOn('size', { x: 83, y: 3400, name: 'Xiaofan' });
    assert.equal(r.tips.get(r.el.all('.TradeCenterMaster_ring')[0]), 'Xiaofan · 3,400 CC · Vitality 83');
    assert.equal(pointTip('2,450', 85, 'score'), '2,450 CC · Average genetics 85');
    assert.equal(pointTip('120', 66.6, 'longevity'), '120 CC · Longevity 67', 'a whole number');
});

// UI list items 64, 74, 81: no axis names (the axis choice in the heading names the one across, the leaf marks CC); the
// values bold and full brown, each price after the game's CC leaf; an L of axis lines and a line at each price step;
// the plot and the values' boxes inset alike, so a dot at an edge is whole and each value stands at its step
test('the axes: no names; the prices each after the CC leaf in a column left of the box, the values across under it, bold; an L of axis lines, a line at each step (UI list item 81)', () => {
    const { el, geometry } = buildChart(doc, { listings: BOOK, axis: 'size', priceText: v => `p${Math.round(v)}`, ring: { x: 55, y: 1000 } });
    const [body, axisX] = el.children;
    assert.equal(el.children.length, 2, 'the box with its prices, the values across: no line of names');
    for (const name of ['Price (CC)', 'Price', 'Gene score', 'Vitality', 'Longevity', 'Average genetics']) {
        assert.ok(!words(el).includes(name), `no "${name}"`);
    }
    const [yAxis, box] = body.children;
    assert.ok(yAxis.classList.contains('TradeCenterMaster_axisY') && box.classList.contains('TradeCenterMaster_chart'), 'the price column left of the box');
    const yTicks = yAxis.children[0];
    assert.deepEqual(yTicks.children.map(t => t.all('.TradeCenterMaster_axisValue')[0].textContent), ['0', 'p1000', 'p2000', 'p3000', 'p4000']);
    assert.ok(yTicks.children.every(t => t.children[0].style.backgroundImage === 'url(/img/icons/Icon_ConservationCredits.svg)'), 'each price after the CC leaf');
    assert.deepEqual(yTicks.children.map(c => c.style.top), geometry.y.ticks.map(t => `${t.top.toFixed(2)}%`));
    assert.ok(axisX.children[0].classList.contains('TradeCenterMaster_axisGutter'), 'the values across under the box, past the price column');
    const xTicks = axisX.children[1].children[0];
    assert.deepEqual(xTicks.children.map(c => c.textContent), ['50', '60', '70', '80', '90', '100']);
    assert.deepEqual(xTicks.children.map(c => c.style.left), geometry.x.ticks.map(t => `${t.left.toFixed(2)}%`));
    const values = [...yTicks.all('.TradeCenterMaster_axisValue'), ...xTicks.children];
    assert.deepEqual(values.filter(c => !(c.classList.contains('BEAST_text') && c.classList.contains('BEAST_strong'))).map(c => c.textContent), [], 'bold, at the rows\' text size');
    assert.deepEqual(values.filter(c => c.classList.contains('BEAST_soft')).map(c => c.textContent), [], 'full brown');
    // the plot: the lines, the dots and the ring, inset PAD on every side
    const plot = box.children[0];
    assert.ok(plot.classList.contains('TradeCenterMaster_chartLayer') && plot.classList.contains('TradeCenterMaster_plot'));
    const r = remText(PAD);
    assert.deepEqual([plot.style.top, plot.style.right, plot.style.bottom, plot.style.left], [r, r, r, r]);
    assert.equal(plot.all('.TradeCenterMaster_ring').length, 1);
    assert.deepEqual([yTicks.style.top, yTicks.style.bottom], [plot.style.top, plot.style.bottom], 'the prices at the plot\'s steps');
    assert.deepEqual([xTicks.style.left, xTicks.style.right], [plot.style.left, plot.style.right], 'the values across at the plot\'s steps');
    // the L: up the left from the box's top, along zero; a line at each step over zero
    const left = plot.all('.TradeCenterMaster_axisLeft');
    assert.equal(left.length, 1);
    assert.equal(left[0].style.top, remText(-PAD), 'from the box\'s top');
    assert.equal(plot.all('.TradeCenterMaster_axisBottom').length, 1, 'along zero');
    assert.deepEqual(plot.all('.TradeCenterMaster_gridLine').map(x => x.style.top), geometry.y.ticks.filter(t => t.value > 0).map(t => `${t.top.toFixed(2)}%`));
});

test('the element: a point per listing, the comparables marked, a click hands back its listing; Bargains shows its dots only', () => {
    const picked = [];
    const { el } = buildChart(doc, { listings: BOOK, axis: 'score', highlight: new Set(['a']), onPick: x => picked.push(x.key), ring: { x: 81, y: 3100 } });
    const points = el.all('.TradeCenterMaster_point');
    assert.equal(points.length, 6);
    assert.equal(points.filter(p => p.classList.contains('TradeCenterMaster_comp')).length, 1);
    points[2].fire('click');
    assert.deepEqual(picked, ['c']);
    assert.equal(el.all('.TradeCenterMaster_ring').length, 1);
    const only = buildChart(doc, { listings: BOOK, axis: 'score', only: new Set(['e']) }).el;
    assert.equal(only.all('.TradeCenterMaster_point').length, 1);
    assert.equal(only.all('.TradeCenterMaster_medianLine').length, 1, 'the lines stay the whole market\'s');
    assert.equal(only.all('.TradeCenterMaster_band').length, 4, 'the bands too');
});

// UI list item 86: the game's medal rule is the same for every species (the band survey: 389 Market listings, 57
// species; the game's files), so the bands stand at its edges whatever the listings, and each dot at its medal score
const spanOf = (g, b) => [g.x.lo + (b.left / 100) * (g.x.hi - g.x.lo), g.x.lo + ((b.left + b.width) / 100) * (g.x.hi - g.x.lo)];
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} against ${b}`);
test('the medal bands at the game\'s edges, 66.6, 70.9 and 73.0, whatever the listings; a medal with no line "too few listings"; none left of the plot (UI list item 86)', () => {
    // bronze listings only, across from 60: still all four bands, at the game's edges
    const BRONZE = [l('a', 'bronze', 67, 1000), l('b', 'bronze', 67.5, 1100), l('c', 'bronze', 70.5, 1400), l('d', 'bronze', 70.8, 1500)];
    const g = layout(BRONZE, 'score');
    assert.equal(g.x.lo, 60);
    assert.deepEqual(g.bands.map(b => b.medal), ['none', 'bronze', 'silver', 'gold']);
    const edges = [[60, 66.6], [66.6, 70.9], [70.9, 73], [73, 100]];
    g.bands.forEach((b, i) => spanOf(g, b).forEach((v, j) => near(v, edges[i][j], `${b.medal} ${j ? 'to' : 'from'}`)));
    assert.deepEqual(g.bands.map(b => b.slope == null), [true, false, true, true], 'a slope where a line is fitted, else none');
    const tips = new Map();
    const { el } = buildChart(doc, { listings: BRONZE, axis: 'score', addTip: (e, t) => tips.set(e, t) });
    assert.deepEqual(el.all('.TradeCenterMaster_band').map(b => tips.get(b)).filter(t => /too few/.test(t)),
        ['None: too few listings', 'Silver: too few listings', 'Gold: too few listings']);
    // across from 70: None's band is left of the plot, Bronze's from the plot's left edge
    const from70 = layout([l('a', 'gold', 75, 3000), l('b', 'silver', 72, 2000)], 'score');
    assert.equal(from70.x.lo, 70);
    assert.deepEqual(from70.bands.map(b => b.medal), ['bronze', 'silver', 'gold']);
    assert.deepEqual(spanOf(from70, from70.bands[0]).map(v => Number(v.toFixed(9))), [70, 70.9]);
    assert.equal(from70.bands[0].left, 0);
    // across from 80: Gold's only
    assert.deepEqual(layout([l('a', 'gold', 85, 3000)], 'score').bands.map(b => [b.medal, b.left, b.width]), [['gold', 0, 100]]);
});

test('each dot at its medal score: the genes each rounded to a whole percent, averaged, so it sits in its own medal\'s band (UI list item 86)', () => {
    // the survey's narrow Silver: one exact average, 70.83%, is Bronze or Silver by how each gene rounds
    const genes = (v, lo, f, i) => ({ size: v / 12, longevity: lo / 12, fertility: f / 6, immunity: i / 6 });
    const BOOK86 = [
        { key: 'b', medal: 'bronze', score: 71, price: 1200, genes: genes(6, 8, 5, 5) },
        { key: 's', medal: 'silver', score: 71, price: 1400, genes: genes(8, 8, 4, 5) },
        { key: 'n', medal: 'none', score: 67, price: 900, genes: genes(6, 6, 5, 5) },
        { key: 'g', medal: 'gold', score: 79, price: 2000, genes: genes(10, 10, 5, 4) },
    ];
    const g = layout(BOOK86, 'score');
    assert.deepEqual(g.dots.map(d => [d.listing.key, d.x]), [['b', 70.75], ['s', 71], ['n', 66.5], ['g', 79]]);
    for (const d of g.dots) {
        const band = g.bands.find(b => d.left >= b.left && d.left < b.left + b.width);
        assert.equal(band && band.medal, d.medal, `${d.listing.key} in its own medal's band`);
    }
    // the gene score where a listing lacks a gene
    assert.equal(layout([l('a', 'gold', 84, 3000)], 'score').dots[0].x, 84);
});

// UI list item 85: two Grey Wolves at 10,000 among listings under 3,000 squashed the rest into the chart's foot
const EVEN = Array.from({ length: 40 }, (_, i) => 1000 + 50 * i);   // 1,000 to 2,950
test('the price axis\'s top: over 95% of the listings and the ring, a round value, only when the dearest is over 1.25 times it (UI list item 85)', () => {
    assert.deepEqual(priceTop(EVEN), { ...niceScale(2950), capped: false }, 'a normal spread: over the dearest, as before');
    assert.deepEqual(priceTop([...EVEN, 3600]), { hi: 4000, step: 1000, capped: false }, '3,600 within 1.25 times 3,000: over it');
    // 95% at 2,102 rounds up to a top of 2,500; 2,700 is within 1.25 times that drawn top, so it is no far-out ask
    const ramp = Array.from({ length: 40 }, (_, i) => 1000 + 29 * i);
    assert.deepEqual(priceTop([...ramp, 2700]), { hi: 3000, step: 1000, capped: false }, 'the slack against the drawn top');
    assert.deepEqual(priceTop([...EVEN, 10000, 10000]), { hi: 3000, step: 1000, capped: true }, 'the wolves: the top over the rest');
    assert.deepEqual(priceTop([...EVEN, 10000, 10000], 5200), { hi: 6000, step: 2000, capped: true }, 'the ring in view');
    assert.deepEqual(priceTop([...EVEN, 10000, 10000], 9000), { hi: 10000, step: 2000, capped: false }, 'the ring near the wolves: all in view');
    assert.deepEqual(priceTop(EVEN.slice(0, 28).concat([10000, 10000])), { hi: 10000, step: 2000, capped: false },
        '2 of 30 is more than 5%: not far out');
    assert.equal(priceTop([1000, 1200, 1500, 10000]).capped, false, 'under 20 listings, 95% is all of them');
    assert.deepEqual(priceTop([], 4200), { hi: 5000, step: 1000, capped: false }, 'no listing: the ring');
});

const WOLVES = [
    ...EVEN.map((p, i) => l(`w${i}`, 'none', 50 + (i % 16), p)),
    l('x', 'gold', 85, 2600), l('y', 'gold', 88, 2800), l('z', 'gold', 92, 10000), l('v', 'gold', 96, 10000),
];
test('a listing over the top pinned on its edge: top 0, marked with the game\'s up caret, its own price in its tooltip; the median lines cut at the edge (UI list item 85)', () => {
    const g = layout(WOLVES, 'score', { x: 86, y: 2700 });
    assert.deepEqual([g.y.hi, g.y.step], [3000, 1000]);
    const over = g.dots.filter(d => d.over);
    assert.deepEqual(over.map(d => [d.listing.key, d.top]), [['z', 0], ['v', 0]]);
    assert.ok(g.dots.filter(d => !d.over).every(d => d.top > 0 && d.top <= 100), 'the rest inside, none on the edge');
    assert.ok(g.ring.top > 0 && g.ring.top < 100, 'the ring in view');
    const gold = g.lines.find(x => x.medal === 'gold');
    assert.ok(gold.from.top > 0 && Math.abs(gold.to.top) < 1e-9, 'gold\'s line cut at the top edge');
    assert.ok(g.lines.every(x => [x.from, x.to].every(p => p.top >= -1e-9 && p.top <= 100 + 1e-9)));
    const tips = new Map();
    const { el } = buildChart(doc, { listings: WOLVES, axis: 'score', priceText, addTip: (e, t) => tips.set(e, t) });
    const points = el.all('.TradeCenterMaster_point');
    const pinned = points.filter(p => p.classList.contains('TradeCenterMaster_pointOver'));
    assert.deepEqual(pinned.map(p => points.indexOf(p)), [42, 43]);
    assert.ok(pinned.every(p => p.style.top === '0.00%'));
    assert.ok(pinned.every(p => p.children.length === 1 && p.children[0].classList.contains('TradeCenterMaster_overCaret')), 'the caret on it');
    assert.deepEqual(pinned.map(p => tips.get(p)), ['10,000 CC · Average genetics 92 · above the chart', '10,000 CC · Average genetics 96 · above the chart']);
    const inside = points[41];
    assert.equal(tips.get(inside), '2,800 CC · Average genetics 88');
    assert.equal(inside.children.length, 0, 'no caret inside the chart');
});
