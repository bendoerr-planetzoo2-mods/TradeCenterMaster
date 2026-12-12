// Trade Center Master: Market Insights' chart (spec 6.3; release 1 plan T11; UI list items 81-84), drawn as the game's
// Management graphs draw theirs (LineChartGraph.js, build 27123509) on the tan "Market prices" panel insights.js puts it
// in: an L of axis lines on the left and along zero, a line at each price step, black at 20%, 2px; the values bold, each
// price after the game's CC leaf; no axis names. Every listing a dot in its medal's colour with the cream rim of the
// game's medal coins; a solid median line per medal in the medal's dark colour; on the gene score the medal bands shaded
// at the game's fixed edges (marketstats.js MEDAL_EDGES, UI list item 86), each dot at its medal score; the Animal pane's
// animal ringed and its comparables rimmed in brown; a click on a dot hands its listing to the page. No medal names and
// no key (UI list item 82): a dot's and a band's colour say the medal. A medal's slope in CC a point is the tooltip of
// its band and of its line; a dot's tooltip is its price and its place across (item 83).
// The axes (UI list item 74): across from a whole ten to 100, a value every 10; up from 0 to the dearest listing rounded
// up to a round step, a value at each step, unless a few far-out asks would squash the rest: then they are pinned on the
// top edge (priceTop, UI list item 85). Inside the box a margin on every side as wide as the ring's radius, so a dot
// or the ring at an edge is drawn whole: the plot is a layer inset by PAD, and the axes' values sit in boxes inset the
// same, so each value stands at its step.
// Drawn as plain elements placed by percentages in the plot's layer, so Gameface lays it out at whatever size its pane
// has. A median line is a strip turned to its slope, and the angle needs the plot's shape (its height over its width):
// fit() measures the plot once the game has laid the page out and turns the lines again; until then the shape last
// measured, else the plot's on the 98rem page. layout() and segment() are the arithmetic, Node tests them.
import { medalOf } from './animal.js';
import { CC_ICON, createLook } from './look.js';
import { AXES, axisValue, cc, MEDAL_EDGES, medalLines } from './marketstats.js';

export const X_STEP = 10;          // a value across every 10 points; the axis ends at 100
export const Y_STEPS = 5;          // at most this many steps up the price axis
// the marks, in rem so they follow the player's UI scale. A dot 10px across at 1080p (UI list item 84: 2px under the
// mock-up's 12); its rim, a comparable's rim and the ring keep the mock-up's proportions to it
export const DOT = 0.5555555556;
export const DOT_RIM = DOT / 8;         // the cream rim of the game's medal coins
export const COMP_RIM = DOT / 6;        // a comparable's brown rim
export const RING = (DOT * 5) / 3;      // the Animal pane's animal
export const RING_RIM = DOT / 4;
// rem inside the box on every side: the ring, the widest mark, whole at an edge
export const PAD = RING / 2;
export const BOX_HEIGHT = 16;           // rem: the box, the plot and its margins
export const LINE = 0.1111111111;       // rem: the game's graph lines, 2px at 1080p
// rem: the plot's width on the 98rem page (16:9), its shape until fit() measures it
export const PLOT_WIDTH = 47;
export const MEDAL_WORDS = Object.freeze({ none: 'None', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' });
// the axes across in a tooltip: the gene score in the game's words (the Animal pane's Average genetics card)
export const X_WORDS = Object.freeze({ score: 'Average genetics', size: 'Vitality', longevity: 'Longevity' });
const VALUE_CLASS = 'BEAST_text BEAST_strong';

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

// The price axis's top (UI list item 85, "Cap and pin them"): a few far-out asks (two wolves at 10,000 among listings
// under 3,000) mustn't squash the rest into the chart's foot. The top is the round value over CAP_SHARE of the listings
// (and the ring, always in view), used only when the dearest is over CAP_SLACK times that top; a listing over it is
// pinned on the top edge, marked, its own price in its tooltip. Under 20 listings 95% of them is all of them, so
// nothing is pinned. { hi, step, capped }
export const CAP_SHARE = 0.95;
export const CAP_SLACK = 1.25;
export function priceTop(prices, ringY = 0) {
    const s = (prices || []).filter(v => v > 0).sort((a, b) => a - b);
    const ring = ringY > 0 ? ringY : 0;
    if (!s.length) return { ...niceScale(ring), capped: false };
    const max = s[s.length - 1];
    const cap = niceScale(Math.max(s[Math.max(0, Math.ceil(CAP_SHARE * s.length) - 1)], ring));
    if (max > cap.hi * CAP_SLACK) return { ...cap, capped: true };
    return { ...niceScale(Math.max(max, ring)), capped: false };
}

// a medal's slope, the tooltip of its band and its line: "Bronze: +353 CC per gene point", or "Silver: too few listings"
export function slopeTip(medal, slope, axis = 'score') {
    const name = MEDAL_WORDS[medal] || medal;
    if (slope == null || !Number.isFinite(slope)) return `${name}: too few listings`;
    const n = Math.round(Math.abs(slope));
    const per = axis === 'score' ? 'gene' : AXES[axis] || axis;
    return `${name}: ${slope < 0 && n ? '−' : '+'}${n ? cc(n) : '0'} CC per ${per} point`;
}

// a dot's tooltip, its price and its place across (UI list item 83): "2,450 CC · Average genetics 85"; the ring's has
// the animal's name first
export function pointTip(priceText, x, axis, name) {
    return `${name ? `${name} · ` : ''}${priceText} CC · ${X_WORDS[axis] || AXES[axis] || axis} ${Math.round(x)}`;
}

// a line in the plot's percentages cut to the price axis's range (0 to its top): a fit can run under 0 at its low end.
// { from, to }, or null when none of it is in range
export function clipLine(a, b) {
    let t0 = 0;
    let t1 = 1;
    const dy = b.top - a.top;
    for (const [p, q] of [[-dy, a.top], [dy, 100 - a.top]]) {
        if (p === 0) {
            if (q < 0) return null;
            continue;
        }
        const t = q / p;
        if (p < 0) t0 = Math.max(t0, t);
        else t1 = Math.min(t1, t);
    }
    if (t0 > t1) return null;
    const at = t => ({ left: a.left + (b.left - a.left) * t, top: a.top + dy * t });
    return { from: at(t0), to: at(t1) };
}

// A median line as a strip: centred between its ends, its length as a share of the plot's width, turned by its angle.
// from and to in the plot's percentages; ratio the plot's height over its width. { left, top, width, angle }
export function segment(from, to, ratio) {
    const dx = to.left - from.left;
    const dy = (to.top - from.top) * ratio;
    return { left: (from.left + to.left) / 2, top: (from.top + to.top) / 2, width: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

// The chart's geometry, in percentages of the plot: { x: { lo, hi, ticks }, y: { hi, step, ticks }, dots, lines, bands,
// ring }. listings: the species' book entries; axis: 'score' | 'size' | 'longevity'; ring: { x, y } in axis and CC, or
// null. dots: over: true for one pinned on the top edge. lines: the medals with a fitted median line, cut to the price
// axis; bands: on the gene score, the four medals at the game's edges inside the plot, each with its slope for the
// tooltip or null
export function layout(listings, axis, ring = null) {
    const pts = (listings || []).filter(l => l && l.price > 0).map(l => ({ listing: l, x: axisValue(l, axis), y: l.price }))
        .filter(p => p.x != null);
    const xs = pts.map(p => p.x).concat(ring && ring.x != null ? [ring.x] : []);
    const ys = pts.map(p => p.y).concat(ring && ring.y > 0 ? [ring.y] : []);
    // across: from the whole ten at or under the least value to 100, always (UI list item 74)
    const hi = 100;
    const lo = xs.length ? Math.max(0, Math.min(hi - X_STEP, Math.floor(Math.min(...xs) / X_STEP) * X_STEP)) : 0;
    // up: from 0 to a round top over the listings and the ring (item 74); far-out asks over it are pinned on the top
    // edge (priceTop)
    const y = priceTop(pts.map(p => p.y), ring && ring.y > 0 ? ring.y : 0);
    const left = x => ((x - lo) / (hi - lo)) * 100;
    const top = v => (1 - v / y.hi) * 100;
    const fits = medalLines(listings, axis);
    const lines = fits.filter(m => m.from && m.to).map(m => {
        const c = clipLine({ left: left(m.from.x), top: top(m.from.y) }, { left: left(m.to.x), top: top(m.to.y) });
        return c ? { medal: m.medal, slope: m.slope, from: c.from, to: c.to } : null;
    }).filter(Boolean);
    // the medal bands at the game's fixed edges, the same for every species, drawn whether or not a medal has a listing
    // (UI list item 86): None from the plot's left edge, Gold to 100; a band left of the plot isn't drawn
    const slopes = new Map(fits.map(m => [m.medal, m.slope]));
    const edges = [['none', lo, MEDAL_EDGES.bronze], ['bronze', MEDAL_EDGES.bronze, MEDAL_EDGES.silver],
        ['silver', MEDAL_EDGES.silver, MEDAL_EDGES.gold], ['gold', MEDAL_EDGES.gold, hi]];
    const bands = axis !== 'score' ? [] : edges
        .map(([medal, a, b]) => [medal, Math.max(lo, a), Math.min(hi, b)])
        .filter(([, a, b]) => b > a)
        .map(([medal, a, b]) => ({ medal, slope: slopes.has(medal) ? slopes.get(medal) : null, left: left(a),
            width: left(b) - left(a) }));
    const xTicks = [];
    for (let v = lo; v <= hi; v += X_STEP) xTicks.push({ value: v, left: left(v) });
    const yTicks = [];
    for (let v = 0; v <= y.hi; v += y.step) yTicks.push({ value: v, top: top(v) });
    return {
        x: { lo, hi, ticks: xTicks },
        y: { hi: y.hi, step: y.step, ticks: yTicks },
        dots: pts.map(p => ({ listing: p.listing, medal: medalOf(p.listing) || 'none', x: p.x, left: left(p.x),
            top: p.y > y.hi ? 0 : top(p.y), over: p.y > y.hi })),
        lines,
        bands,
        ring: ring && ring.x != null && ring.y > 0 ? { x: ring.x, y: ring.y, left: left(ring.x), top: top(ring.y) } : null,
    };
}

// The chart element. opts: { listings, axis, ring: { x, y, name }, highlight: Set of listing keys, only: Set of listing
// keys (the Bargains filter: only their dots; the bands and lines stay the whole market's), onPick(listing),
// addTip(el, text), priceText(n), ratio: the plot's height over its width as last measured }. { el, geometry, fit }:
// fit() measures the plot, turns the median lines to its shape and returns the shape, or null before the game has laid
// it out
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
    const body = el('TradeCenterMaster_chartBody');
    // the prices in a column left of the box, each after the game's CC leaf, at its step
    const yAxis = el('TradeCenterMaster_axisY');
    const yTicks = inset(el('TradeCenterMaster_axisTicks'), { top: PAD, bottom: PAD });
    for (const t of g.y.ticks) {
        const v = el('TradeCenterMaster_axisTick');
        v.appendChild(look.icon(CC_ICON, 'TradeCenterMaster_ccIcon'));
        v.appendChild(el(`TradeCenterMaster_axisValue ${VALUE_CLASS}`, priceText(t.value)));
        v.style.top = pct(t.top);
        yTicks.appendChild(v);
    }
    yAxis.appendChild(yTicks);
    body.appendChild(yAxis);

    const box = el('TradeCenterMaster_chart');
    // the plot: everything placed in one layer, so the bands under the dots still take the mouse for their tooltips
    const plot = inset(el('TradeCenterMaster_chartLayer TradeCenterMaster_plot'), { top: PAD, bottom: PAD, left: PAD, right: PAD });
    // the medal bands, from the box's top to zero
    for (const b of g.bands) {
        const band = el(`TradeCenterMaster_band TradeCenterMaster_b_${b.medal}`);
        band.style.left = pct(b.left);
        band.style.width = pct(Math.max(0.5, b.width));
        band.style.top = rem(-PAD);
        tip(band, slopeTip(b.medal, b.slope, opts.axis));
        plot.appendChild(band);
    }
    // a line at each price step over zero; the axis an L, up the left from the box's top and along zero
    for (const t of g.y.ticks.filter(x => x.value > 0)) {
        const line = el('TradeCenterMaster_gridLine');
        line.style.top = pct(t.top);
        plot.appendChild(line);
    }
    const axisLeft = el('TradeCenterMaster_axisLeft');
    axisLeft.style.top = rem(-PAD);
    plot.appendChild(axisLeft);
    plot.appendChild(el('TradeCenterMaster_axisBottom'));
    // the median lines: a strip a dot tall that takes the mouse, the line drawn through its middle
    const strips = g.lines.map(line => {
        const strip = el('TradeCenterMaster_medianLine');
        strip.appendChild(el(`TradeCenterMaster_medianBar TradeCenterMaster_d_${line.medal}`));
        tip(strip, slopeTip(line.medal, line.slope, opts.axis));
        plot.appendChild(strip);
        return { strip, line };
    });
    let ratio = opts.ratio > 0 ? opts.ratio : (BOX_HEIGHT - 2 * PAD) / PLOT_WIDTH;
    const place = () => {
        for (const { strip, line } of strips) {
            const s = segment(line.from, line.to, ratio);
            strip.style.left = pct(s.left);
            strip.style.top = pct(s.top);
            strip.style.width = `${s.width.toFixed(3)}%`;
            strip.style.transform = `translate(-50%, -50%) rotate(${s.angle.toFixed(3)}deg)`;
        }
    };
    place();
    const marked = opts.highlight || new Set();
    for (const d of g.dots) {
        if (opts.only && !opts.only.has(d.listing.key)) continue;
        const dot = el(`TradeCenterMaster_point TradeCenterMaster_m_${d.medal}${marked.has(d.listing.key) ? ' TradeCenterMaster_comp' : ''}${d.over ? ' TradeCenterMaster_pointOver' : ''}`);
        dot.style.left = pct(d.left);
        dot.style.top = pct(d.top);
        // pinned on the top edge: the game's up caret on the dot; its own price in the tooltip
        if (d.over) dot.appendChild(el('TradeCenterMaster_overCaret'));
        tip(dot, `${pointTip(priceText(d.listing.price), d.x, opts.axis)}${d.over ? ' · above the chart' : ''}`);
        dot.addEventListener('click', () => {
            if (typeof opts.onPick === 'function') opts.onPick(d.listing);
        });
        plot.appendChild(dot);
    }
    if (g.ring) {
        const ring = el('TradeCenterMaster_ring');
        ring.style.left = pct(g.ring.left);
        ring.style.top = pct(g.ring.top);
        tip(ring, pointTip(priceText(g.ring.y), g.ring.x, opts.axis, opts.ring.name));
        plot.appendChild(ring);
    }
    box.appendChild(plot);
    body.appendChild(box);
    wrap.appendChild(body);

    // under the box: the values across, past a gutter as wide as the price column, inset as the plot is
    const axis = el('TradeCenterMaster_axisX');
    axis.appendChild(el('TradeCenterMaster_axisGutter'));
    const xBox = el('TradeCenterMaster_axisXTicks');
    const xTicks = inset(el('TradeCenterMaster_axisTicks'), { top: 0, bottom: 0, left: PAD, right: PAD });
    for (const t of g.x.ticks) {
        const v = el(`TradeCenterMaster_axisTick ${VALUE_CLASS}`, String(t.value));
        v.style.left = pct(t.left);
        xTicks.appendChild(v);
    }
    xBox.appendChild(xTicks);
    axis.appendChild(xBox);
    wrap.appendChild(axis);

    function fit() {
        const r = typeof plot.getBoundingClientRect === 'function' ? plot.getBoundingClientRect() : null;
        if (!r || !(r.width > 0) || !(r.height > 0)) return null;
        ratio = r.height / r.width;
        place();
        return ratio;
    }
    return { el: wrap, geometry: g, fit };
}
