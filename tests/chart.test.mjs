// Market Insights' chart (chart.js; spec 6.3; release 1 plan T11): where each dot, band, line and the ring go, in
// percentages of the chart's box, and the element it builds on a small fake DOM.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart, layout, LINE_STEPS, slopeText } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/chart.js';
import { node } from './dom.mjs';

const l = (key, medal, score, price, size = 0.5) => ({ key, medal, score, price, genes: { size, longevity: 0.5 } });
const BOOK = [
    l('a', 'gold', 80, 3000), l('b', 'gold', 82, 3200), l('c', 'gold', 84, 3400), l('d', 'gold', 86, 3600),
    l('e', 'silver', 60, 1500), l('f', 'silver', 70, 2500),
];

test('layout: dots by axis value across and price up; the top 1.25 x the 90th percentile', () => {
    const g = layout(BOOK, 'score');
    assert.deepEqual(g.x, { lo: 60, hi: 86 });
    assert.equal(g.y.hi, 3600 * 1.25);
    const a = g.dots.find(d => d.listing.key === 'a');
    assert.equal(a.medal, 'gold');
    assert.equal(a.left, ((80 - 60) / 26) * 100);
    assert.equal(a.top, (1 - 3000 / (3600 * 1.25)) * 100);
    // one dear listing doesn't flatten the rest: it sits on the top edge (S28a)
    const lone = layout([...BOOK, ...BOOK.map(x => ({ ...x, key: `${x.key}2` })), l('z', 'gold', 90, 90000)], 'score');
    assert.equal(lone.y.hi, 3600 * 1.25);
    assert.equal(lone.dots.find(d => d.listing.key === 'z').top, 0);
});

test('layout: a median line per medal with 4 or more points, as a trail; medal bands only on the gene score', () => {
    const g = layout(BOOK, 'score');
    const gold = g.lines.find(x => x.medal === 'gold');
    assert.equal(gold.slope, 100);
    assert.equal(gold.trail.length, LINE_STEPS + 1);
    assert.equal(g.lines.find(x => x.medal === 'silver').trail.length, 0, 'two points: no line');
    assert.deepEqual(g.bands.map(b => b.medal), ['silver', 'gold']);
    assert.deepEqual(layout(BOOK, 'size').bands, [], 'no bands on a gene');
});

test('layout: a narrow axis is widened to 10 points; the ring at its animal', () => {
    const g = layout([l('a', 'gold', 50, 1000), l('b', 'gold', 51, 1100)], 'score', { x: 52, y: 1200 });
    assert.deepEqual(g.x, { lo: 45, hi: 57 }, '50 to 52 with the ring, 5 each side');
    assert.ok(g.ring.left > 0 && g.ring.left < 100);
    assert.equal(layout(BOOK, 'score', { x: null, y: 100 }).ring, null);
});

test('the element: a point per listing, the comparables marked, a click hands back its listing; the legend', () => {
    const picked = [];
    const doc = { createElement: () => node() };
    const { el } = buildChart(doc, { listings: BOOK, axis: 'score', highlight: new Set(['a']), onPick: x => picked.push(x.key), ring: { x: 81, y: 3100 } });
    const points = el.all('.TradeCenterMaster_point');
    assert.equal(points.length, 6);
    assert.equal(points.filter(p => p.classList.contains('TradeCenterMaster_comp')).length, 1);
    points[2].fire('click');
    assert.deepEqual(picked, ['c']);
    assert.equal(el.all('.TradeCenterMaster_ring').length, 1);
    assert.deepEqual(el.all('.TradeCenterMaster_legendItem').map(x => x.textContent), ['Silver –', 'Gold +100 CC/pt']);
    assert.equal(slopeText('bronze', 12.4), 'Bronze +12 CC/pt');
});
