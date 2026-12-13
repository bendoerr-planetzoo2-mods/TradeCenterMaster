// Trade Center Master: Market Insights' chart (spec 6.3; release 1 plan T11; UI list items 81-86, 90), drawn as the game's
// Management graphs draw theirs (LineChartGraph.js, build 27123509) on the tan "Market prices" panel insights.js puts it
// in: an L of axis lines on the left and along zero, a line at each price step, black at 20%, 2px; the values bold, each
// price after the game's CC leaf; no axis names. Every listing a dot in its medal's colour with the cream rim of the
// game's medal coins; on the gene score the medal bands shaded at the game's fixed edges (marketstats.js MEDAL_EDGES, UI
// list item 86), each dot at its medal score. The whole market's typical price (UI list item 90): a soft ribbon over the
// middle half of the prices and a line through the median, in each medal's band on the gene score (its jump shows), a
// faint mark for a band too thin for them; the Animal pane's animal ringed, its comparables rimmed in brown and its own
// price line in the ring's pink. A click on a dot hands its listing to the page. No medal names and no key (UI list item
// 82): a dot's and a band's colour say the medal; a dot's tooltip is its price and its place across (item 83).
// The axes (UI list item 74): across from a whole ten to 100, a value every 10; up from 0 to the dearest listing rounded
// up to a round step, a value at each step, unless a few far-out asks would squash the rest: then they are pinned on the
// top edge (priceTop, UI list item 85), each with the game's up caret above it (item 95). Inside the box a margin on
// every side as wide as the ring's radius, so a dot or the ring at an edge is drawn whole, and at the top room for a
// pinned dot and its caret: the plot is a layer inset by PAD (PAD_TOP at the top, PAD_TOP_PINNED with a pinned dot),
// and the axes' values sit in boxes inset the same, so each value stands at its step.
// Drawn as plain elements placed by percentages in the plot's layer, so Gameface lays it out at whatever size its pane
// has. A line is a strip turned to its slope, and the angle needs the plot's shape (its height over its width):
// fit() measures the plot once the game has laid the page out and turns the lines again; until then the shape last
// measured, else the plot's on the 98rem page. layout() and segment() are the arithmetic, Node tests them.
import { medalOf } from './animal.js';
import { CC_ICON, createLook } from './look.js';
import { AXES, axisValue, cc, MEDAL_EDGES, typicalPrices } from './marketstats.js';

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
// a pinned dot (UI list items 85, 95), in rem: its centre PIN_LIFT over the top line, in a strip of its own, so a
// listing at the top price, on the line, is never on the same spot (S33i: a 4,000 dot hid a pinned 4,500 one); the
// game's up caret over it, 16px wide at 1080p (12px was hard to see in S33i), 2px above it. With a pinned dot the
// plot's top margin is PAD_TOP_PINNED, holding the dot, the gap and the caret whole; else PAD_TOP
export const PIN_LIFT = 0.6666666667;
export const OVER_CARET = Object.freeze({ width: 0.8888888889, height: 0.5925925926, gap: 0.1111111111 });
export const PAD_TOP = 0.8888888889;
export const PAD_TOP_PINNED = 1.6666666667;
export const BOX_HEIGHT = 16;           // rem: the box, the plot and its margins
export const LINE = 0.1111111111;       // rem: the game's graph lines, 2px at 1080p
// rem: the plot's width on the 98rem page (16:9), its shape until fit() measures it (its height the box's less PAD_TOP
// and PAD)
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
    // a finite top only: Infinity would loop for ever below (mag stays Infinity; Kitten on #52)
    const m = Number.isFinite(max) && max > 0 ? max : 1;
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

// a typical-price step's tooltip (UI list item 90), short and concrete: "Typical 1,300 CC (half between 900 and 2,400) ·
// Average genetics 85–90 · 14 listings"; a faint mark's without the half, as it has too few for one
export function typicalTip(step, axis, priceText = v => cc(v)) {
    const a = Math.round(step.from);
    const b = Math.round(step.to);
    const half = step.faint ? '' : ` (half between ${priceText(step.p25)} and ${priceText(step.p75)})`;
    const across = `${X_WORDS[axis] || AXES[axis] || axis} ${a === b ? a : `${a}–${b}`}`;
    return `Typical ${priceText(step.median)} CC${half} · ${across} · ${step.count} listing${step.count === 1 ? '' : 's'}`;
}

// the Animal pane's animal's own price line's tooltip (UI list item 90): "Xiaofan's price line from its 6 comparables:
// +353 CC per point"
export function ownTip(name, line) {
    const n = Math.round(Math.abs(line.slope));
    const slope = `${line.slope < 0 && n ? '−' : '+'}${n ? cc(n) : '0'}`;
    return `${name}'s price line from its ${line.count} comparables: ${slope} CC per point`;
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

// A line as a strip: centred between its ends, its length as a share of the plot's width, turned by its angle.
// from and to in the plot's percentages; ratio the plot's height over its width. { left, top, width, angle }
export function segment(from, to, ratio) {
    const dx = to.left - from.left;
    const dy = (to.top - from.top) * ratio;
    return { left: (from.left + to.left) / 2, top: (from.top + to.top) / 2, width: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

// The chart's geometry, in percentages of the plot: { x: { lo, hi, ticks }, y: { hi, step, ticks }, dots, bands,
// ribbons, points, lines, ring }. listings: the listings shown; axis: 'score' | 'size' | 'longevity'; ring: { x, y } in
// axis and CC, or null; own: the Animal pane's animal's price line (marketstats.js priceLine), or null. dots: over: true
// for one pinned on the top edge. bands: on the gene score, the four medals at the game's edges inside the plot.
// ribbons, points: the typical price's steps (marketstats.js typicalPrices), each ribbon over its step's middle half,
// touching the next in its band, each point at its step's median; lines: { kind: 'typical' | 'faint' | 'own', from,
// to, step?, own? }, cut to the price axis: the typical line across each band's ribbon through its points, a faint
// band's flat mark, the animal's line. The typical price leaves out listings pinned over the top
const MIN_SPAN = 1;         // points across: a step or a mark whose listings share one value is drawn this wide
export function layout(listings, axis, ring = null, own = null) {
    const pts = (listings || []).filter(l => l && l.price > 0).map(l => ({ listing: l, x: axisValue(l, axis), y: l.price }))
        .filter(p => p.x != null);
    const xs = pts.map(p => p.x).concat(ring && ring.x != null ? [ring.x] : [], own ? [own.from.x, own.to.x] : []);
    // across: from the whole ten at or under the least value to 100, always (UI list item 74)
    const hi = 100;
    const lo = xs.length ? Math.max(0, Math.min(hi - X_STEP, Math.floor(Math.min(...xs) / X_STEP) * X_STEP)) : 0;
    // up: from 0 to a round top over the listings and the ring (item 74); far-out asks over it are pinned on the top
    // edge (priceTop)
    const y = priceTop(pts.map(p => p.y), ring && ring.y > 0 ? ring.y : 0);
    const left = x => ((x - lo) / (hi - lo)) * 100;
    const top = v => (1 - v / y.hi) * 100;
    const at = (x, v) => ({ left: left(x), top: top(v) });
    const lines = [];
    const cut = (kind, a, b, extra = {}) => {
        const c = clipLine(a, b);
        if (c) lines.push({ kind, from: c.from, to: c.to, ...extra });
    };
    // the typical price: each band's steps, a ribbon each from the middle between it and the next, the line across them
    // through each step's median. Far-out asks pinned over the top are left out, as the cap leaves them out of the axis:
    // two at 10,000 among a few made a step's median run off the chart
    const ribbons = [];
    const points = [];
    const steps = typicalPrices(pts.filter(p => p.y <= y.hi).map(p => p.listing), axis);
    const widen = (a, b) => {
        if (b - a >= MIN_SPAN) return [a, b];
        const m = Math.min(hi - MIN_SPAN / 2, Math.max(lo + MIN_SPAN / 2, (a + b) / 2));
        return [m - MIN_SPAN / 2, m + MIN_SPAN / 2];
    };
    for (const band of [...new Set(steps.map(s => s.band))]) {
        const mine = steps.filter(s => s.band === band);
        if (mine[0].faint) {
            const [a, b] = widen(mine[0].from, mine[0].to);
            cut('faint', at(a, mine[0].median), at(b, mine[0].median), { step: mine[0] });
            continue;
        }
        const spans = mine.map((s, i) => widen(i === 0 ? s.from : (mine[i - 1].to + s.from) / 2,
            i === mine.length - 1 ? s.to : (s.to + mine[i + 1].from) / 2));
        mine.forEach((s, i) => {
            const t = Math.max(0, top(s.p75));
            const b = Math.min(100, top(s.p25));
            const [x0, x1] = spans[i].map(left);
            if (b > t) ribbons.push({ step: s, left: x0, width: x1 - x0, top: t, height: b - t });
            if (top(s.median) >= 0) points.push({ step: s, ...at(s.x, s.median) });
        });
        const path = [at(spans[0][0], mine[0].median), ...mine.map(s => at(s.x, s.median)),
            at(spans[mine.length - 1][1], mine[mine.length - 1].median)];
        for (let i = 1; i < path.length; i += 1) {
            if (path[i].left !== path[i - 1].left || path[i].top !== path[i - 1].top) cut('typical', path[i - 1], path[i]);
        }
    }
    if (own) cut('own', at(own.from.x, own.from.y), at(own.to.x, own.to.y), { own });
    // the medal bands at the game's fixed edges, the same for every species, drawn whether or not a medal has a listing
    // (UI list item 86): None from the plot's left edge, Gold to 100; a band left of the plot isn't drawn
    const edges = [['none', lo, MEDAL_EDGES.bronze], ['bronze', MEDAL_EDGES.bronze, MEDAL_EDGES.silver],
        ['silver', MEDAL_EDGES.silver, MEDAL_EDGES.gold], ['gold', MEDAL_EDGES.gold, hi]];
    const bands = axis !== 'score' ? [] : edges
        .map(([medal, a, b]) => [medal, Math.max(lo, a), Math.min(hi, b)])
        .filter(([, a, b]) => b > a)
        .map(([medal, a, b]) => ({ medal, left: left(a), width: left(b) - left(a) }));
    const xTicks = [];
    for (let v = lo; v <= hi; v += X_STEP) xTicks.push({ value: v, left: left(v) });
    const yTicks = [];
    for (let v = 0; v <= y.hi; v += y.step) yTicks.push({ value: v, top: top(v) });
    return {
        x: { lo, hi, ticks: xTicks },
        y: { hi: y.hi, step: y.step, ticks: yTicks, pinned: pts.some(p => p.y > y.hi) },
        dots: pts.map(p => ({ listing: p.listing, medal: medalOf(p.listing) || 'none', x: p.x, left: left(p.x),
            top: p.y > y.hi ? 0 : top(p.y), over: p.y > y.hi })),
        bands,
        ribbons,
        points,
        lines,
        ring: ring && ring.x != null && ring.y > 0 ? { x: ring.x, y: ring.y, left: left(ring.x), top: top(ring.y) } : null,
    };
}

// The chart element. opts: { listings, axis, ring: { x, y, name }, own: the ring's animal's price line or null,
// highlight: Set of listing keys, only: Set of listing keys (the Bargains filter: only their dots; the bands and the
// typical price stay the whole market's shown), onPick(listing), addTip(el, text), priceText(n), ratio: the plot's
// height over its width as last measured }. { el, geometry, fit }: fit() measures the plot, turns the lines to its shape
// and returns the shape, or null before the game has laid it out
export function buildChart(doc, opts) {
    const g = layout(opts.listings, opts.axis, opts.ring, opts.own);
    // the plot's top margin: taller when a dot is pinned over the top line, for it and its caret
    const padTop = g.y.pinned ? PAD_TOP_PINNED : PAD_TOP;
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
    const yTicks = inset(el('TradeCenterMaster_axisTicks'), { top: padTop, bottom: PAD });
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
    // the plot: everything placed in one layer: the bands, the lines of the axes, the typical price's ribbons, its line
    // and points, the animal's line, the dots, the ring
    const plot = inset(el('TradeCenterMaster_chartLayer TradeCenterMaster_plot'), { top: padTop, bottom: PAD, left: PAD, right: PAD });
    // the medal bands, from the box's top to zero
    for (const b of g.bands) {
        const band = el(`TradeCenterMaster_band TradeCenterMaster_b_${b.medal}`);
        band.style.left = pct(b.left);
        band.style.width = pct(Math.max(0.5, b.width));
        band.style.top = rem(-padTop);
        plot.appendChild(band);
    }
    // a line at each price step over zero; the axis an L, up the left from the box's top and along zero
    for (const t of g.y.ticks.filter(x => x.value > 0)) {
        const line = el('TradeCenterMaster_gridLine');
        line.style.top = pct(t.top);
        plot.appendChild(line);
    }
    const axisLeft = el('TradeCenterMaster_axisLeft');
    axisLeft.style.top = rem(-padTop);
    plot.appendChild(axisLeft);
    plot.appendChild(el('TradeCenterMaster_axisBottom'));
    // the typical price (UI list item 90): the ribbons over each step's middle half, then the lines, each a strip a dot
    // tall with the line drawn through its middle (the typical line's lets the mouse through to the ribbons and points;
    // a faint mark and the animal's line take it for their tooltips), then the points at each step's median
    for (const r of g.ribbons) {
        const ribbon = el('TradeCenterMaster_ribbon');
        ribbon.style.left = pct(r.left);
        ribbon.style.width = pct(r.width);
        ribbon.style.top = pct(r.top);
        ribbon.style.height = pct(r.height);
        tip(ribbon, typicalTip(r.step, opts.axis, priceText));
        plot.appendChild(ribbon);
    }
    const strips = [...g.lines].sort((a, b) => (a.kind === 'own') - (b.kind === 'own')).map(line => {
        const strip = el(`TradeCenterMaster_medianLine TradeCenterMaster_s_${line.kind}`);
        strip.appendChild(el(`TradeCenterMaster_medianBar TradeCenterMaster_l_${line.kind}`));
        if (line.kind === 'faint') tip(strip, typicalTip(line.step, opts.axis, priceText));
        if (line.kind === 'own') tip(strip, ownTip(opts.ring && opts.ring.name ? opts.ring.name : 'This animal', line.own));
        plot.appendChild(strip);
        return { strip, line };
    });
    for (const p of g.points) {
        const point = el('TradeCenterMaster_typicalPoint');
        point.style.left = pct(p.left);
        point.style.top = pct(p.top);
        tip(point, typicalTip(p.step, opts.axis, priceText));
        plot.appendChild(point);
    }
    let ratio = opts.ratio > 0 ? opts.ratio : (BOX_HEIGHT - padTop - PAD) / PLOT_WIDTH;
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
        // pinned on the top edge: the game's up caret above the dot, in the plot's top margin (UI list item 95); its own
        // price in the tooltip, on the caret too
        const text = `${pointTip(priceText(d.listing.price), d.x, opts.axis)}${d.over ? ' · above the chart' : ''}`;
        if (d.over) {
            const caret = el('TradeCenterMaster_overCaret');
            tip(caret, text);
            dot.appendChild(caret);
        }
        tip(dot, text);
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
