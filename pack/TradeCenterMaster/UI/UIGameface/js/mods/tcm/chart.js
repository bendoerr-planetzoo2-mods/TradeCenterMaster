// Trade Center Master: Market Insights' chart (spec 6.3; release 1 plan T11). Every listing a dot coloured by its medal,
// price up the side, across the gene score, Vitality or Longevity; a median line per medal band and its slope in CC a
// point; on the gene score the medal bands shaded; the Animal pane's animal ringed and its comparables marked; a click
// on a dot hands its listing to the page.
// Drawn as plain elements placed by percentages in a box: no canvas and no sizes in pixels, so Gameface lays it out at
// whatever size its pane has. The median lines are trails of small dots. layout() is the arithmetic, Node tests it.
import { medalOf } from './animal.js';
import { AXES, axisValue, medalLines } from './marketstats.js';

export const LINE_STEPS = 24;     // dots in a median line's trail
// the price axis's name, on two lines to fit the column of its values; the axes' words in the table rows' text
// (BEAST_text, 1em): the names bold, the values in the quieter ink (UI list items 64, 70)
export const PRICE_AXIS = Object.freeze(['Price', '(CC)']);
const AXIS_NAME_CLASS = 'BEAST_text BEAST_strong';
const AXIS_VALUE_CLASS = 'BEAST_text BEAST_soft';

const pct = v => `${Math.max(0, Math.min(100, v)).toFixed(2)}%`;

// The chart's geometry: { x: { lo, hi }, y: { hi }, dots: [{ listing, medal, left, top }], lines, bands, ring }.
// listings: the species' book entries; axis: 'score' | 'size' | 'longevity'; ring: { x, y } in axis and CC, or null
export function layout(listings, axis, ring = null) {
    const pts = (listings || []).filter(l => l && l.price > 0).map(l => ({ listing: l, x: axisValue(l, axis), y: l.price }))
        .filter(p => p.x != null);
    const xs = pts.map(p => p.x).concat(ring && ring.x != null ? [ring.x] : []);
    const ys = pts.map(p => p.y).concat(ring && ring.y > 0 ? [ring.y] : []);
    let lo = xs.length ? Math.min(...xs) : 0;
    let hi = xs.length ? Math.max(...xs) : 100;
    if (hi - lo < 10) {
        lo = Math.max(0, lo - 5);
        hi = Math.min(100, hi + 5);
        if (hi - lo < 10) hi = lo + 10;
    }
    // the top: 1.25 x the 90th percentile, or the ring, so one dear listing doesn't flatten the rest; any dearer dot sits
    // on the top edge (S28a: a 9,052 among a median of 900)
    const sorted = pts.map(p => p.y).sort((a, b) => a - b);
    const p90 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] : 1;
    const yHi = Math.max(p90 * 1.25, ring && ring.y > 0 ? ring.y * 1.08 : 0, 1);
    const left = x => ((x - lo) / (hi - lo)) * 100;
    const top = y => Math.max(0, (1 - y / yHi) * 100);
    const lines = medalLines(listings, axis).map(m => ({
        ...m,
        trail: m.from ? Array.from({ length: LINE_STEPS + 1 }, (_, i) => {
            const x = m.from.x + ((m.to.x - m.from.x) * i) / LINE_STEPS;
            const y = m.from.y + ((m.to.y - m.from.y) * i) / LINE_STEPS;
            return { left: left(x), top: top(y) };
        }) : [],
    }));
    return {
        x: { lo, hi },
        y: { hi: yHi },
        dots: pts.map(p => ({ listing: p.listing, medal: medalOf(p.listing) || 'none', left: left(p.x), top: top(p.y) })),
        lines,
        bands: axis === 'score' ? lines.map(m => ({ medal: m.medal, left: left(m.band.lo), width: left(m.band.hi) - left(m.band.lo) })) : [],
        ring: ring && ring.x != null && ring.y > 0 ? { left: left(ring.x), top: top(ring.y) } : null,
    };
}

// "Gold +45 CC/pt"
export const slopeText = (medal, slope) => `${medal[0].toUpperCase()}${medal.slice(1)} ${slope == null ? '–' : `+${Math.round(slope)} CC/pt`}`;

// The chart element. opts: { listings, axis, ring, highlight: Set of listing keys, only: Set of listing keys (the Bargains
// filter: only their dots; the bands and lines stay the whole market's), onPick(listing), addTip(el, text), priceText(n) }
export function buildChart(doc, opts) {
    const g = layout(opts.listings, opts.axis, opts.ring);
    const el = (cls, text) => {
        const e = doc.createElement('div');
        e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    const wrap = el('TradeCenterMaster_chartWrap');
    const box = el('TradeCenterMaster_chart');
    for (const b of g.bands) {
        const band = el(`TradeCenterMaster_band TradeCenterMaster_m_${b.medal}`);
        band.style.left = pct(b.left);
        band.style.width = pct(Math.max(0.5, b.width));
        box.appendChild(band);
    }
    for (const line of g.lines) {
        for (const p of line.trail) {
            const d = el(`TradeCenterMaster_trail TradeCenterMaster_m_${line.medal}`);
            d.style.left = pct(p.left);
            d.style.top = pct(p.top);
            box.appendChild(d);
        }
    }
    const marked = opts.highlight || new Set();
    for (const d of g.dots) {
        if (opts.only && !opts.only.has(d.listing.key)) continue;
        const dot = el(`TradeCenterMaster_point TradeCenterMaster_m_${d.medal}${marked.has(d.listing.key) ? ' TradeCenterMaster_comp' : ''}`);
        dot.style.left = pct(d.left);
        dot.style.top = pct(d.top);
        if (typeof opts.addTip === 'function') opts.addTip(dot, `${opts.priceText ? opts.priceText(d.listing.price) : d.listing.price} CC`);
        dot.addEventListener('click', () => {
            if (typeof opts.onPick === 'function') opts.onPick(d.listing);
        });
        box.appendChild(dot);
    }
    if (g.ring) {
        const ring = el('TradeCenterMaster_ring');
        ring.style.left = pct(g.ring.left);
        ring.style.top = pct(g.ring.top);
        box.appendChild(ring);
    }
    // the axes named, each with its ends (UI list item 70), in the rows' text (item 64): the price's top and bottom and
    // its name between them in a column left of the box, so no number covers a dot; under the box the chosen axis's
    // ends with its name between them; the legend under that, on its own line
    const body = el('TradeCenterMaster_chartBody');
    const yAxis = el('TradeCenterMaster_axisY');
    yAxis.appendChild(el(`TradeCenterMaster_axisHi ${AXIS_VALUE_CLASS}`, opts.priceText ? opts.priceText(g.y.hi) : String(Math.round(g.y.hi))));
    yAxis.appendChild(el('TradeCenterMaster_grow'));
    for (const word of PRICE_AXIS) yAxis.appendChild(el(`TradeCenterMaster_axisName ${AXIS_NAME_CLASS}`, word));
    yAxis.appendChild(el('TradeCenterMaster_grow'));
    yAxis.appendChild(el(`TradeCenterMaster_axisLo ${AXIS_VALUE_CLASS}`, '0'));
    body.appendChild(yAxis);
    body.appendChild(box);
    wrap.appendChild(body);
    const axis = el('TradeCenterMaster_axisX');
    axis.appendChild(el('TradeCenterMaster_axisGutter'));
    axis.appendChild(el(`TradeCenterMaster_axisLo ${AXIS_VALUE_CLASS}`, String(Math.round(g.x.lo))));
    axis.appendChild(el('TradeCenterMaster_grow'));
    axis.appendChild(el(`TradeCenterMaster_axisName ${AXIS_NAME_CLASS}`, AXES[opts.axis] || String(opts.axis)));
    axis.appendChild(el('TradeCenterMaster_grow'));
    axis.appendChild(el(`TradeCenterMaster_axisHi ${AXIS_VALUE_CLASS}`, String(Math.round(g.x.hi))));
    wrap.appendChild(axis);
    const legend = el('TradeCenterMaster_legend');
    for (const line of g.lines) legend.appendChild(el(`TradeCenterMaster_legendItem BEAST_text TradeCenterMaster_m_${line.medal}`, slopeText(line.medal, line.slope)));
    wrap.appendChild(legend);
    return { el: wrap, geometry: g };
}
