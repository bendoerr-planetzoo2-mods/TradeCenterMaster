// Trade Center Master: Market Insights' chart (spec 6.3; release 1 plan T11). Every listing a dot coloured by its medal,
// price up the side, across the gene score, Vitality or Longevity; a median line per medal band; on the gene score the
// medal bands shaded, each named at its top by the game's medal icon and word, its slope in CC a point in the name's
// tooltip; on Vitality and Longevity each median line named at its end the same way; the Animal pane's animal ringed
// and its comparables marked; a click on a dot hands its listing to the page.
// The axes (UI list item 74): across from a whole ten to 100, a value every 10; up from 0 to the dearest listing rounded
// up to a round step, a value at each step. Inside the box a margin on every side, so a dot or the ring at an edge is
// drawn whole: the plot is a layer inset by PAD (and the medal names' rows at its top), and the axes' values sit in
// boxes inset the same, so each value stands at its step.
// Drawn as plain elements placed by percentages in their layers: no canvas and no sizes in pixels, so Gameface lays it
// out at whatever size its pane has. The median lines are trails of small dots. layout() is the arithmetic, Node tests it.
import { medalOf } from './animal.js';
import { MEDAL_ICONS } from './deskrows.js';
import { createLook } from './look.js';
import { AXES, axisValue, cc, medalLines } from './marketstats.js';

export const LINE_STEPS = 24;     // dots in a median line's trail
// the axes' names; their words in the table rows' text (BEAST_text, 1em): the names bold, the values in the quieter
// ink (UI list items 64, 70)
export const PRICE_AXIS = 'Price (CC)';
const AXIS_NAME_CLASS = 'BEAST_text BEAST_strong';
const AXIS_VALUE_CLASS = 'BEAST_text BEAST_soft';
export const X_STEP = 10;          // a value across every 10 points; the axis ends at 100
export const Y_STEPS = 5;          // at most this many steps up the price axis
export const PAD = 0.8333333333;   // rem inside the box on every side: a dot (0.3rem) or the ring (0.55rem) whole
export const LABEL_ROW = 1.5555555556;   // rem: one row of medal names at the top of the box
export const LABEL_TOP = 0.2777777778;   // rem from the box's top to the first row
// a medal's name with its icon, as a share of the plot's width (about 5.5rem of a chart about 40rem wide): two names
// nearer than this go on separate rows, so none covers another
export const LABEL_PCT = 15;
export const MEDAL_WORDS = Object.freeze({ none: 'None', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' });

const pct = v => `${Math.max(0, Math.min(100, v)).toFixed(2)}%`;
const rem = n => `${Number(n.toFixed(10))}rem`;

// The price axis: from 0 to the smallest round top at or over max, in at most `most` equal steps of 1, 2, 2.5 or 5
// times a power of ten, whole CC (2.5 only from 25). { hi, step }
export function niceScale(max, most = Y_STEPS) {
    const m = max > 0 ? max : 1;
    let mag = Math.max(1, 10 ** Math.floor(Math.log10(m / most)));
    for (;;) {
        for (const s of [1, 2, 2.5, 5]) {
            const step = s * mag;
            if (!Number.isInteger(step)) continue;
            if (Math.ceil(m / step) <= most) return { hi: Math.ceil(m / step) * step, step };
        }
        mag *= 10;
    }
}

// a medal line's slope as its name's tooltip: "Bronze: +353 CC per gene point", or "Silver: too few listings"
export function slopeTip(medal, slope, axis = 'score') {
    const name = MEDAL_WORDS[medal] || medal;
    if (slope == null || !Number.isFinite(slope)) return `${name}: too few listings`;
    const n = Math.round(Math.abs(slope));
    const per = axis === 'score' ? 'gene' : AXES[axis] || axis;
    return `${name}: ${slope < 0 && n ? '−' : '+'}${n ? cc(n) : '0'} CC per ${per} point`;
}

// the band names' rows: each name centred on its band, kept inside the plot; a name nearer than LABEL_PCT to the last on
// a row goes on the next row down
function rowsFor(names) {
    const lasts = [];
    for (const n of names.sort((a, b) => a.left - b.left)) {
        n.left = Math.max(LABEL_PCT / 2, Math.min(100 - LABEL_PCT / 2, n.left));
        let row = lasts.findIndex(last => n.left - last >= LABEL_PCT);
        if (row < 0) row = lasts.length;
        lasts[row] = n.left;
        n.row = row;
    }
    return lasts.length;
}

// The chart's geometry, in percentages of the plot: { x: { lo, hi, ticks }, y: { hi, step, ticks }, dots, lines,
// bands, names, rows, plotTop, ring }. listings: the species' book entries; axis: 'score' | 'size' | 'longevity';
// ring: { x, y } in axis and CC, or null. names: the medals' names, on a band's top (rows of them, `rows`) or at a
// line's end (`end: true`); plotTop: the plot's inset from the box's top, in rem
export function layout(listings, axis, ring = null) {
    const pts = (listings || []).filter(l => l && l.price > 0).map(l => ({ listing: l, x: axisValue(l, axis), y: l.price }))
        .filter(p => p.x != null);
    const xs = pts.map(p => p.x).concat(ring && ring.x != null ? [ring.x] : []);
    const ys = pts.map(p => p.y).concat(ring && ring.y > 0 ? [ring.y] : []);
    // across: from the whole ten at or under the least value to 100, always (UI list item 74)
    const hi = 100;
    const lo = xs.length ? Math.max(0, Math.min(hi - X_STEP, Math.floor(Math.min(...xs) / X_STEP) * X_STEP)) : 0;
    // up: from 0 to the dearest listing (or the ring) rounded up to a round step: no listing is cut off (item 74)
    const y = niceScale(ys.length ? Math.max(...ys) : 0);
    const left = x => ((x - lo) / (hi - lo)) * 100;
    const top = v => (1 - v / y.hi) * 100;
    const lines = medalLines(listings, axis).map(m => ({
        ...m,
        trail: m.from ? Array.from({ length: LINE_STEPS + 1 }, (_, i) => {
            const x = m.from.x + ((m.to.x - m.from.x) * i) / LINE_STEPS;
            const v = m.from.y + ((m.to.y - m.from.y) * i) / LINE_STEPS;
            return { left: left(x), top: top(v) };
        }) : [],
    }));
    // the medal bands touch, with no gap where there is no listing (owner on S33f): the first from the plot's left edge,
    // each to where the next medal's listings start, the last to 100
    const order = axis === 'score' ? [...lines].sort((a, b) => a.band.lo - b.band.lo) : [];
    const spans = order.map((m, i) => {
        const from = i === 0 ? lo : order[i].band.lo;
        const to = i === order.length - 1 ? hi : Math.max(from, order[i + 1].band.lo);
        return { m, from, to };
    });
    const bands = spans.map(({ m, from, to }) => ({ medal: m.medal, left: left(from), width: left(to) - left(from) }));
    // the medals' names (UI list items 72, 73): on the gene score at the middle of each band's top; on a gene at each
    // line's end
    const names = axis === 'score'
        ? spans.map(({ m, from, to }) => ({ medal: m.medal, slope: m.slope, left: left((from + to) / 2), row: 0 }))
        : lines.filter(m => m.to).map(m => ({ medal: m.medal, slope: m.slope, left: left(m.to.x), top: top(m.to.y), end: true }));
    const rows = axis === 'score' ? rowsFor(names) : 0;
    const xTicks = [];
    for (let v = lo; v <= hi; v += X_STEP) xTicks.push({ value: v, left: left(v) });
    const yTicks = [];
    for (let v = 0; v <= y.hi; v += y.step) yTicks.push({ value: v, top: top(v) });
    return {
        x: { lo, hi, ticks: xTicks },
        y: { hi: y.hi, step: y.step, ticks: yTicks },
        dots: pts.map(p => ({ listing: p.listing, medal: medalOf(p.listing) || 'none', left: left(p.x), top: top(p.y) })),
        lines,
        bands,
        names,
        rows,
        plotTop: PAD + rows * LABEL_ROW,
        ring: ring && ring.x != null && ring.y > 0 ? { left: left(ring.x), top: top(ring.y) } : null,
    };
}

// The chart element. opts: { listings, axis, ring, highlight: Set of listing keys, only: Set of listing keys (the Bargains
// filter: only their dots; the bands and lines stay the whole market's), onPick(listing), addTip(el, text), priceText(n) }
export function buildChart(doc, opts) {
    const g = layout(opts.listings, opts.axis, opts.ring);
    const look = createLook(doc);
    const el = (cls, text) => {
        const e = doc.createElement('div');
        e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    // a layer or a box of axis values, inset in the box: { top, right, bottom, left } in rem
    const inset = (e, sides) => {
        for (const [k, v] of Object.entries(sides)) e.style[k] = rem(v);
        return e;
    };
    const priceText = v => (v === 0 ? '0' : opts.priceText ? opts.priceText(v) : String(Math.round(v)));
    const tip = (e, text) => {
        if (typeof opts.addTip === 'function') opts.addTip(e, text);
    };
    const wrap = el('TradeCenterMaster_chartWrap');
    // the price axis's name over its column of values
    const yName = el('TradeCenterMaster_axisLine');
    yName.appendChild(el(`TradeCenterMaster_axisName ${AXIS_NAME_CLASS}`, PRICE_AXIS));
    wrap.appendChild(yName);

    const body = el('TradeCenterMaster_chartBody');
    const yAxis = el('TradeCenterMaster_axisY');
    const yTicks = inset(el('TradeCenterMaster_axisTicks'), { top: g.plotTop, bottom: PAD });
    for (const t of g.y.ticks) {
        const v = el(`TradeCenterMaster_axisTick ${AXIS_VALUE_CLASS}`, priceText(t.value));
        v.style.top = pct(t.top);
        yTicks.appendChild(v);
    }
    yAxis.appendChild(yTicks);
    body.appendChild(yAxis);

    const box = el('TradeCenterMaster_chart');
    // the medal bands, the box's full height
    const back = inset(el('TradeCenterMaster_chartLayer'), { top: 0, bottom: 0, left: PAD, right: PAD });
    for (const b of g.bands) {
        const band = el(`TradeCenterMaster_band TradeCenterMaster_m_${b.medal}`);
        band.style.left = pct(b.left);
        band.style.width = pct(Math.max(0.5, b.width));
        back.appendChild(band);
    }
    box.appendChild(back);
    // a medal's name: the game's medal icon (none: its dash, faint, as the tables'), the word; its slope in the tooltip
    const medalName = (n, cls) => {
        const name = el(`TradeCenterMaster_medalName${cls ? ` ${cls}` : ''}`);
        name.appendChild(look.icon(MEDAL_ICONS[n.medal] || MEDAL_ICONS.none, `TradeCenterMaster_medal${n.medal === 'none' ? '' : ' TradeCenterMaster_noFilter'}`));
        name.appendChild(el(`TradeCenterMaster_medalWord ${AXIS_NAME_CLASS}`, MEDAL_WORDS[n.medal] || n.medal));
        name.style.left = pct(n.left);
        tip(name, slopeTip(n.medal, n.slope, opts.axis));
        return name;
    };
    if (g.rows) {
        const names = inset(el('TradeCenterMaster_chartLayer'), { top: LABEL_TOP, left: PAD, right: PAD });
        names.style.height = rem(g.rows * LABEL_ROW);
        for (const n of g.names) {
            const name = medalName(n);
            name.style.top = rem(n.row * LABEL_ROW);
            names.appendChild(name);
        }
        box.appendChild(names);
    }
    const plot = inset(el('TradeCenterMaster_chartLayer'), { top: g.plotTop, bottom: PAD, left: PAD, right: PAD });
    for (const t of g.y.ticks) {
        const line = el('TradeCenterMaster_gridLine');
        line.style.top = pct(t.top);
        plot.appendChild(line);
    }
    for (const line of g.lines) {
        for (const p of line.trail) {
            const d = el(`TradeCenterMaster_trail TradeCenterMaster_m_${line.medal}`);
            d.style.left = pct(p.left);
            d.style.top = pct(p.top);
            plot.appendChild(d);
        }
    }
    for (const n of g.names.filter(x => x.end)) {
        const name = medalName(n, 'TradeCenterMaster_lineEnd');
        name.style.top = pct(n.top);
        plot.appendChild(name);
    }
    const marked = opts.highlight || new Set();
    for (const d of g.dots) {
        if (opts.only && !opts.only.has(d.listing.key)) continue;
        const dot = el(`TradeCenterMaster_point TradeCenterMaster_m_${d.medal}${marked.has(d.listing.key) ? ' TradeCenterMaster_comp' : ''}`);
        dot.style.left = pct(d.left);
        dot.style.top = pct(d.top);
        tip(dot, `${opts.priceText ? opts.priceText(d.listing.price) : d.listing.price} CC`);
        dot.addEventListener('click', () => {
            if (typeof opts.onPick === 'function') opts.onPick(d.listing);
        });
        plot.appendChild(dot);
    }
    if (g.ring) {
        const ring = el('TradeCenterMaster_ring');
        ring.style.left = pct(g.ring.left);
        ring.style.top = pct(g.ring.top);
        plot.appendChild(ring);
    }
    box.appendChild(plot);
    body.appendChild(box);
    wrap.appendChild(body);

    // under the box: the chosen axis's values, past a gutter as wide as the price column, inset as the plot is; its name
    // on the line under them
    const axis = el('TradeCenterMaster_axisX');
    axis.appendChild(el('TradeCenterMaster_axisGutter'));
    const xBox = el('TradeCenterMaster_axisXTicks');
    const xTicks = inset(el('TradeCenterMaster_axisTicks'), { top: 0, bottom: 0, left: PAD, right: PAD });
    for (const t of g.x.ticks) {
        const v = el(`TradeCenterMaster_axisTick ${AXIS_VALUE_CLASS}`, String(t.value));
        v.style.left = pct(t.left);
        xTicks.appendChild(v);
    }
    xBox.appendChild(xTicks);
    axis.appendChild(xBox);
    wrap.appendChild(axis);
    const xName = el('TradeCenterMaster_axisLine');
    xName.appendChild(el('TradeCenterMaster_axisGutter'));
    xName.appendChild(el('TradeCenterMaster_grow'));
    xName.appendChild(el(`TradeCenterMaster_axisName ${AXIS_NAME_CLASS}`, AXES[opts.axis] || String(opts.axis)));
    xName.appendChild(el('TradeCenterMaster_grow'));
    wrap.appendChild(xName);
    return { el: wrap, geometry: g };
}
