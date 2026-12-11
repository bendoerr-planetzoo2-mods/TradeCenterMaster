// Market Insights' chart (chart.js; spec 6.3; release 1 plan T11): where each dot, band, line, medal name and the ring
// go, in percentages of the plot, the axes' steps, and the element it builds on a small fake DOM.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildChart, LABEL_ROW, layout, LINE_STEPS, niceScale, PAD, PRICE_AXIS, slopeTip,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/chart.js';
import { node } from './dom.mjs';

const l = (key, medal, score, price, size = 0.5) => ({ key, medal, score, price, genes: { size, longevity: 0.5 } });
const BOOK = [
    l('a', 'gold', 80, 3000), l('b', 'gold', 82, 3200), l('c', 'gold', 84, 3400), l('d', 'gold', 86, 3600),
    l('e', 'silver', 60, 1500), l('f', 'silver', 70, 2500),
];
const doc = { createElement: () => node() };
const words = n => n.children.filter(c => c.textContent).map(c => c.textContent);
const remText = n => `${Number(n.toFixed(10))}rem`;
// a gene axis's line: gold's Vitality from 0.6 to 0.9, its price rising with it
const GENES = [0.6, 0.7, 0.8, 0.9].map((v, i) => l(`g${i}`, 'gold', 80 + i, 3000 + 500 * i, v)).concat(BOOK.slice(4));

test('layout: dots by axis value across and price up, in the plot', () => {
    const g = layout(BOOK, 'score');
    const a = g.dots.find(d => d.listing.key === 'a');
    assert.equal(a.medal, 'gold');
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

test('layout: a median line per medal with 4 or more points, as a trail; medal bands only on the gene score', () => {
    const g = layout(BOOK, 'score');
    const gold = g.lines.find(x => x.medal === 'gold');
    assert.equal(gold.slope, 100);
    assert.equal(gold.trail.length, LINE_STEPS + 1);
    assert.equal(g.lines.find(x => x.medal === 'silver').trail.length, 0, 'two points: no line');
    assert.deepEqual(g.bands.map(b => b.medal), ['silver', 'gold']);
    assert.deepEqual(layout(BOOK, 'size').bands, [], 'no bands on a gene');
    // the bands touch from the plot's left edge to 100, no gap where there is no listing (owner on S33f)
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

// UI list items 72, 73: each band named at its top by the game's medal icon and word, its slope in the tooltip; the
// legend's chips gone
test('the medal bands named at their top: the game\'s medal icon and word, the slope in the tooltip; no legend chips (UI list items 72, 73)', () => {
    const tips = new Map();
    const { el, geometry } = buildChart(doc, { listings: BOOK, axis: 'score', addTip: (e, t) => tips.set(e, t) });
    const names = el.all('.TradeCenterMaster_medalName');
    assert.equal(names.length, 2, 'one a band');
    assert.deepEqual(names.map(n => n.all('.TradeCenterMaster_medalWord')[0].textContent), ['Silver', 'Gold']);
    const icons = names.map(n => n.all('.BEAST_icon')[0]);
    assert.deepEqual(icons.map(i => i.style.backgroundImage), ['url(/img/icons/Icon_Genetics_Silver.svg)', 'url(/img/icons/Icon_Genetics_Gold.svg)']);
    assert.ok(icons.every(i => i.classList.contains('TradeCenterMaster_medal')));
    assert.deepEqual(names.map(n => tips.get(n)), ['Silver: too few listings', 'Gold: +100 CC per gene point']);
    // each name over its band, in the strip over the plot
    const band = geometry.bands.find(b => b.medal === 'gold');
    assert.equal(names[1].style.left, `${(band.left + band.width / 2).toFixed(2)}%`);
    assert.equal(geometry.rows, 1);
    assert.equal(geometry.plotTop, PAD + LABEL_ROW, 'the plot under the names\' row');
    assert.equal(el.all('.TradeCenterMaster_legend').length + el.all('.TradeCenterMaster_legendItem').length, 0, 'no chips');
    assert.equal(slopeTip('bronze', 353.2), 'Bronze: +353 CC per gene point');
    assert.equal(slopeTip('gold', 1234.4), 'Gold: +1,234 CC per gene point');
    assert.equal(slopeTip('silver', -12.4, 'longevity'), 'Silver: −12 CC per Longevity point');
    assert.equal(slopeTip('none', 0.2), 'None: +0 CC per gene point');
    assert.equal(slopeTip('none', null), 'None: too few listings');
    assert.equal(buildChart(doc, { listings: [l('a', 'none', 44, 500)], axis: 'score' }).el.all('.TradeCenterMaster_medalName')[0]
        .all('.BEAST_icon')[0].classList.contains('TradeCenterMaster_noFilter'), false, 'none: the game\'s dash, faint, as the tables\'');
});

test('the medal names: two bands too close for one row take two; on a gene each line named at its end, its slope per that gene\'s point', () => {
    const close = [l('a', 'bronze', 70, 1000), l('b', 'silver', 72, 1100), l('c', 'gold', 74, 1200)];
    const g = layout(close, 'score');
    // the bands touch (bronze 70-72, silver 72-74, gold 74-100): bronze's and silver's names, close, take two rows; gold's,
    // centred on its band to 100, sits back on the first
    assert.equal(g.rows, 2, 'names within LABEL_PCT of the last: their own row');
    assert.deepEqual(g.names.map(n => n.row), [0, 1, 0]);
    assert.equal(g.plotTop, PAD + 2 * LABEL_ROW);
    assert.ok(g.names.every(n => n.left >= 0 && n.left <= 100));
    const spread = layout([l('a', 'bronze', 20, 1000), l('b', 'silver', 55, 1100), l('c', 'gold', 95, 1200)], 'score');
    assert.equal(spread.rows, 1, 'far apart: one row');
    const tips = new Map();
    const { el, geometry } = buildChart(doc, { listings: GENES, axis: 'size', addTip: (e, t) => tips.set(e, t) });
    assert.equal(geometry.rows, 0, 'no bands, no names\' row');
    assert.equal(geometry.plotTop, PAD);
    const names = el.all('.TradeCenterMaster_medalName');
    assert.equal(names.length, 1, 'the gold line; silver has no line');
    assert.ok(names[0].classList.contains('TradeCenterMaster_lineEnd'));
    assert.match(tips.get(names[0]), /^Gold: [+−][\d,]+ CC per Vitality point$/);
});

// UI list items 64, 70, 74: the axes named, their values at their steps, each word in the rows' text (BEAST_text); the
// plot and the values' boxes inset alike, so a dot at an edge is whole and each value stands at its step
test('the axes: Price (CC) over its column of values; under the box the chosen axis\'s values, then its name; the plot and the values inset alike', () => {
    const { el, geometry } = buildChart(doc, { listings: BOOK, axis: 'size', priceText: v => `p${Math.round(v)}`, ring: { x: 55, y: 1000 } });
    const [yName, body, axisX, xName] = el.children;
    assert.deepEqual(words(yName), [PRICE_AXIS]);
    assert.equal(PRICE_AXIS, 'Price (CC)');
    const [yAxis, box] = body.children;
    assert.ok(yAxis.classList.contains('TradeCenterMaster_axisY') && box.classList.contains('TradeCenterMaster_chart'), 'the price column left of the box');
    const yTicks = yAxis.children[0];
    assert.deepEqual(words(yTicks), ['0', 'p1000', 'p2000', 'p3000', 'p4000']);
    assert.deepEqual(yTicks.children.map(c => c.style.top), geometry.y.ticks.map(t => `${t.top.toFixed(2)}%`));
    assert.ok(axisX.children[0].classList.contains('TradeCenterMaster_axisGutter'), 'its values under the box, past the price column');
    const xTicks = axisX.children[1].children[0];
    assert.deepEqual(words(xTicks), ['50', '60', '70', '80', '90', '100']);
    assert.deepEqual(xTicks.children.map(c => c.style.left), geometry.x.ticks.map(t => `${t.left.toFixed(2)}%`));
    assert.deepEqual(words(xName), ['Vitality']);
    assert.deepEqual(words(buildChart(doc, { listings: BOOK, axis: 'score' }).el.children[3]), ['Gene score']);
    assert.deepEqual(words(buildChart(doc, { listings: BOOK, axis: 'longevity' }).el.children[3]), ['Longevity']);
    // the plot: the dots, the lines and the ring, inset PAD on every side (and the names' rows on top)
    const plot = box.children.find(c => c.all('.TradeCenterMaster_point').length);
    assert.ok(plot.classList.contains('TradeCenterMaster_chartLayer'));
    const r = remText(PAD);
    assert.deepEqual([plot.style.top, plot.style.right, plot.style.bottom, plot.style.left], [remText(geometry.plotTop), r, r, r]);
    assert.equal(plot.all('.TradeCenterMaster_ring').length, 1);
    assert.deepEqual([yTicks.style.top, yTicks.style.bottom], [plot.style.top, plot.style.bottom], 'the price values at the plot\'s steps');
    assert.deepEqual([xTicks.style.left, xTicks.style.right], [plot.style.left, plot.style.right], 'the gene values at the plot\'s steps');
    assert.equal(plot.all('.TradeCenterMaster_gridLine').length, geometry.y.ticks.length, 'a faint line at each price step');
    const text = [...yName.children, ...yTicks.children, ...xTicks.children, ...xName.children].filter(c => c.textContent);
    assert.ok(text.length > 0);
    assert.deepEqual(text.filter(c => !c.classList.contains('BEAST_text')).map(c => c.textContent), [], 'every word at the rows\' text size');
});

test('the element: a point per listing, the comparables marked, a click hands back its listing', () => {
    const picked = [];
    const { el } = buildChart(doc, { listings: BOOK, axis: 'score', highlight: new Set(['a']), onPick: x => picked.push(x.key), ring: { x: 81, y: 3100 } });
    const points = el.all('.TradeCenterMaster_point');
    assert.equal(points.length, 6);
    assert.equal(points.filter(p => p.classList.contains('TradeCenterMaster_comp')).length, 1);
    points[2].fire('click');
    assert.deepEqual(picked, ['c']);
    assert.equal(el.all('.TradeCenterMaster_ring').length, 1);
});
