// Trade Center Master: Market Insights' numbers (spec 6.2-6.4, 6.6; release 1 plan T11). Written new; PZ2QoL's market
// lister (d9e56bf) is the reference for the game facts only (plan 3.9). Everything here works on one species' price
// book entries (pricebook.js readListing): CC listings from players only, the player's own never among them (6.2).
// No game imports, so Node tests it.
import { medalOf, MEDALS, Sex, stageOf } from './animal.js';
import { comparables, fitToScore, median, MIN_COMPARABLES, morphOf, priceBy, recommend, suggested, usualMorph } from './pricing.js';

export const AXES = Object.freeze({ score: 'Gene score', size: 'Vitality', longevity: 'Longevity' });
const MEDAL_WORDS = Object.freeze({ none: 'No medal', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' });
const STAGE_WORDS = Object.freeze({ juvenile: 'Juvenile', adult: 'Adult', elderly: 'Elderly' });
const SEX_WORDS = Object.freeze({ [Sex.male]: 'Male', [Sex.female]: 'Female', [Sex.unisex]: 'Unisex' });
const TIER_WORDS = Object.freeze({ 1: 'Same sex and age', 2: 'Same age', 3: 'Whole species' });

const priced = list => (Array.isArray(list) ? list : []).filter(l => l && l.price > 0);

// the q-quantile (0 to 1) of sorted values, linear between ranks; null for none
export function quantile(sorted, q) {
    if (!sorted.length) return null;
    const at = (sorted.length - 1) * q;
    const lo = Math.floor(at);
    const hi = Math.ceil(at);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

// one segment's row: count, min, P25, median, average, P75, max, median gene score
export function statsOf(list) {
    const prices = priced(list).map(l => l.price).sort((a, b) => a - b);
    if (!prices.length) return { count: 0 };
    const scores = priced(list).map(l => l.score).filter(s => typeof s === 'number');
    return {
        count: prices.length,
        min: prices[0],
        p25: quantile(prices, 0.25),
        median: quantile(prices, 0.5),
        avg: prices.reduce((s, p) => s + p, 0) / prices.length,
        p75: quantile(prices, 0.75),
        max: prices[prices.length - 1],
        score: median(scores),
    };
}

// The game's medal rule, the same for every species (the band survey, 389 Market listings, and the game's files): each
// gene rounded to a whole percent, the four averaged; Gold from 73.0, Silver from 70.9, Bronze from 66.6. An exhibit
// animal's is its Longevity and Fertility averaged, not rounded, against the same edges (the game's code; no exhibit
// animal was in the survey)
export const MEDAL_EDGES = Object.freeze({ bronze: 66.6, silver: 70.9, gold: 73.0 });
const RULE_GENES = ['size', 'longevity', 'fertility', 'immunity'];
const EXHIBIT_GENES = ['longevity', 'fertility'];
// an animal's medal score, 0 to 100: its four genes each rounded to a whole percent, averaged; an exhibit animal's
// Longevity and Fertility averaged. Null without every gene the rule takes
export function medalScore(genes, exhibit = false) {
    if (!genes) return null;
    let sum = 0;
    for (const id of exhibit ? EXHIBIT_GENES : RULE_GENES) {
        const g = genes[id];
        if (typeof g !== 'number' || !Number.isFinite(g)) return null;
        sum += exhibit ? g * 100 : Math.round(g * 100);
    }
    return sum / (exhibit ? EXHIBIT_GENES : RULE_GENES).length;
}

// a listing's axis value, 0 to 100: on the gene score its medal score, so each dot sits in its own medal's band, else
// the gene score (a shoal has none); a gene as the game shows it; null when unknown
export function axisValue(l, axis) {
    if (axis === 'score') {
        const m = l.isShoal ? null : medalScore(l.genes, !!l.isExhibit);
        if (m != null) return m;
        return typeof l.score === 'number' ? l.score : null;
    }
    const g = l.genes ? l.genes[axis] : undefined;
    return typeof g === 'number' && Number.isFinite(g) ? Math.round(g * 100) : null;
}

// Prices by group (6.2, UI list item 92): the table's rows in their groups, each row statsOf its listings. listings:
// the species' shown (the chart's group); mine: the player's own live listings of it, as { price, score }. First All and
// Yours (title null), then Sex and age, Medal and Colour morph, each row with what its icon needs (sex, medal, morph); a
// group without listings is left out. Colour morph shows when a morph is listed: each morph, then Normal coat (the
// species' usual coat, morph ''), the base What lists for more sets the morphs against (S33i: it was missing here).
// [{ title, rows: [{ key, label, ...statsOf, sex?, medal?, morph? }] }]
export function priceGroups(listings, mine = []) {
    const list = priced(listings);
    const usual = usualMorph(list);
    const out = [{ title: null, rows: [{ key: 'all', label: 'All', ...statsOf(list) }, { key: 'yours', label: 'Yours', ...statsOf(mine) }] }];
    const ages = new Map();
    for (const l of list) {
        const label = `${SEX_WORDS[l.sex] || '?'} ${(STAGE_WORDS[stageOf(l.maturity)] || '?').toLowerCase()}`;
        if (!ages.has(label)) ages.set(label, { sex: l.sex, list: [] });
        ages.get(label).list.push(l);
    }
    const group = (title, rows) => {
        if (rows.length) out.push({ title, rows });
    };
    group('Sex and age', [...ages].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([label, g]) => ({ key: `age:${label}`, label, sex: g.sex, ...statsOf(g.list) })));
    group('Medal', [...MEDALS].reverse().map(m => ({ m, g: list.filter(l => medalOf(l) === m) })).filter(x => x.g.length)
        .map(({ m, g }) => ({ key: `medal:${m}`, label: MEDAL_WORDS[m], medal: m, ...statsOf(g) })));
    const morphs = new Map();
    for (const l of list) {
        const m = morphOf(l, usual);
        if (!m) continue;
        if (!morphs.has(m)) morphs.set(m, []);
        morphs.get(m).push(l);
    }
    const usualCoat = list.filter(l => morphOf(l, usual) === '');
    if (morphs.size) {
        group('Colour morph', [...morphs].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .map(([m, g]) => ({ key: `morph:${m}`, label: m, morph: m, ...statsOf(g) }))
            .concat(usualCoat.length ? [{ key: 'morph:', label: 'Normal coat', morph: '', ...statsOf(usualCoat) }] : []));
    }
    return out;
}

// A name cut to fit a fixed column (S33i): the game's UI draws no "…" for text-overflow, so a long colour morph's name
// stopped mid-letter at the column's edge. Over max characters, cut at the last word that leaves room for "…" (or
// mid-word when that word would leave under two thirds of max) and add "…"; the whole name stays in the row's tooltip
export function fitName(name, max) {
    const s = name == null ? '' : String(name);
    if (!(max > 1) || s.length <= max) return s;
    const room = s.slice(0, max - 1);
    const space = room.lastIndexOf(' ');
    const cut = space >= Math.ceil((max * 2) / 3) ? room.slice(0, space) : room;
    return `${cut.replace(/[\s,:;–-]+$/, '')}…`;
}

// A name cut to a width, in ems of the game's font (S35b): counting characters can't fit a proportional font, so the
// species list cut "Common Hippopotamus" past the room its count left and kept short names a column could hold; the
// desks' tables cut names mid-letter at their columns' edges (S36b; Gameface draws no "…"). The advance of each
// character of Noto Sans, the game's font (ui/fonts/NotoSans-Bold.ttf and -Regular.ttf), in thousandths of an em, from
// " " to "~"; any other character counts as a wide letter. The cut follows fitName's: the last word when it leaves two
// thirds of the room, else mid-word, then "…"
const ADVANCE = Object.freeze({
    bold: [
        260, 286, 472, 646, 572, 901, 750, 266, 339, 339, 545, 572, 285, 322, 285, 413, 572, 572, 572, 572, 572, 572, 572, 572,
        572, 572, 285, 285, 572, 572, 572, 477, 897, 690, 672, 637, 740, 560, 549, 724, 765, 389, 331, 664, 565, 943, 813, 796,
        628, 796, 660, 551, 579, 756, 650, 967, 667, 624, 579, 331, 413, 331, 572, 411, 362, 604, 633, 514, 633, 591, 387, 633,
        657, 305, 305, 620, 305, 982, 657, 619, 633, 633, 454, 497, 434, 657, 569, 856, 578, 569, 488, 394, 551, 394, 572,
    ],
    regular: [
        260, 269, 408, 646, 572, 831, 732, 225, 300, 300, 551, 572, 268, 322, 268, 372, 572, 572, 572, 572, 572, 572, 572, 572,
        572, 572, 268, 268, 572, 572, 572, 434, 899, 639, 650, 632, 730, 556, 519, 728, 741, 339, 273, 619, 524, 907, 760, 781,
        605, 781, 622, 549, 556, 731, 600, 930, 586, 566, 572, 329, 372, 329, 572, 444, 281, 561, 615, 480, 615, 564, 344, 615,
        618, 258, 258, 534, 258, 935, 618, 605, 615, 615, 413, 479, 361, 618, 508, 786, 529, 510, 470, 380, 551, 380, 572,
    ],
});
const OTHER = Object.freeze({
    bold: { '…': 855, '–': 500, '·': 285, '−': 570, '±': 572 },
    regular: { '…': 791, '–': 500, '·': 268, '−': 551, '±': 572 },
});
const WIDE = 650;
export function textEm(text, weight = 'bold') {
    const table = ADVANCE[weight] || ADVANCE.bold;
    const other = OTHER[weight] || OTHER.bold;
    let w = 0;
    for (const ch of String(text == null ? '' : text)) {
        const c = ch.charCodeAt(0);
        w += c >= 32 && c < 127 ? table[c - 32] : (other[ch] ?? WIDE);
    }
    return w / 1000;
}
// a text exactly as wide as its room fits: a column sized to its widest text (deskparts.js layoutColumns) gives back a
// room that floating point can put a hair under the text (S36e: every column's widest cell was cut), so widths within
// FIT_SLACK_EM count as equal
const FIT_SLACK_EM = 1e-6;
export function fitTextEm(name, maxEm, weight = 'bold') {
    const s = name == null ? '' : String(name);
    if (!(maxEm > 0) || textEm(s, weight) <= maxEm + FIT_SLACK_EM) return s;
    let n = s.length - 1;
    while (n > 0 && textEm(s.slice(0, n), weight) + textEm('…', weight) > maxEm + FIT_SLACK_EM) n -= 1;
    const room = s.slice(0, n);
    const space = room.lastIndexOf(' ');
    const cut = space >= Math.ceil(((n + 1) * 2) / 3) ? room.slice(0, space) : room;
    return `${cut.replace(/[\s,:;–-]+$/, '')}…`;
}
// the bold font's, the species list's names
export const boldEm = text => textEm(text, 'bold');
export const fitNameEm = (name, maxEm) => fitTextEm(name, maxEm, 'bold');

// A colour morph's short name (UI list item 92): the game names many "<name>: <coat>" ("King springbok: White pied coat
// with dark flank markings"); the part before the colon, else the whole name
export function morphShort(name) {
    const s = name == null ? '' : String(name);
    const at = s.indexOf(': ');
    return at > 0 ? s.slice(0, at) : s;
}

// What lists for more (6.2, UI list item 93): each group's rows against one base row, the base last: Medal (Gold,
// Silver, Bronze) against No medal; Colour morph (each, dearest first) against the species' usual coat, Normal coat;
// Sex: Female against Male; Age: Juvenile against Adult, only when juveniles are listed. Each row its count and median;
// share: its median over the dearest median of all the rows (the bars share one scale); times: its median as a multiple
// of the base's ("4.7", "14"; timesOf), only when both have LISTS_MIN listings or more, so one far-out ask makes no
// ratio, else null. A group shows when two of its rows have listings. [{ title, rows: [{ key, label, count, median,
// share, times, base, medal?, morph?, sex?, stage? }] }]
export const LISTS_MIN = 2;
export function listsForMore(listings) {
    const list = priced(listings);
    const usual = usualMorph(list);
    const row = (key, label, g, extra = {}) => ({ key, label, count: g.length, median: median(g.map(l => l.price)), ...extra });
    const byMedal = m => list.filter(l => medalOf(l) === m);
    const groups = [
        { title: 'Medal', rows: ['gold', 'silver', 'bronze'].map(m => row(`medal:${m}`, MEDAL_WORDS[m], byMedal(m), { medal: m })),
            base: row('medal:none', MEDAL_WORDS.none, byMedal('none'), { medal: 'none' }) },
    ];
    const morphs = [...new Set(list.map(l => morphOf(l, usual)).filter(Boolean))]
        .map(m => row(`morph:${m}`, m, list.filter(l => morphOf(l, usual) === m), { morph: m }))
        .sort((a, b) => (b.median || 0) - (a.median || 0) || (a.morph < b.morph ? -1 : a.morph > b.morph ? 1 : 0));
    groups.push({ title: 'Colour morph', rows: morphs, base: row('morph:', 'Normal coat', list.filter(l => morphOf(l, usual) === ''), { morph: '' }) });
    groups.push({ title: 'Sex', rows: [row('sex:female', 'Female', list.filter(l => l.sex === Sex.female), { sex: Sex.female })],
        base: row('sex:male', 'Male', list.filter(l => l.sex === Sex.male), { sex: Sex.male }) });
    const young = list.filter(l => stageOf(l.maturity) === 'juvenile');
    if (young.length) {
        groups.push({ title: 'Age', rows: [row('age:juvenile', 'Juvenile', young, { stage: 'juvenile' })],
            base: row('age:adult', 'Adult', list.filter(l => stageOf(l.maturity) === 'adult'), { stage: 'adult' }) });
    }
    const shown = groups.filter(g => [...g.rows, g.base].filter(r => r.count).length >= 2);
    const top = Math.max(0, ...shown.flatMap(g => [...g.rows, g.base].map(r => r.median || 0)));
    return shown.map(g => ({
        title: g.title,
        rows: [...g.rows.filter(r => r.count), g.base].map(r => ({
            ...r, base: r === g.base, share: top > 0 && r.median > 0 ? r.median / top : 0,
            times: r !== g.base && r.count >= LISTS_MIN && g.base.count >= LISTS_MIN ? timesOf(r.median, g.base.median) : null,
        })),
    }));
}

// The chart's typical price (6.3, UI list items 90, 96): for the whole market shown, the median asking price and the
// middle half (P25 to P75) along the axis. On the gene score in each medal's band (MEDAL_EDGES, x the medal score), so a
// medal's jump shows; on a gene one band across. A band's listings, in order across, are cut by count into steps of
// STEP_MIN or more, at most STEPS_MAX to a band, listings at one value never split (the cut moves past them; a step
// left thin joins its nearer neighbour). A band with fewer than BAND_MIN in all is one faint mark (faint: true).
// Steps about 5 points wide with 4 or more listings zigzagged: medians of 10 to 20 asks wander more than the market
// rises (S33h's Grey Wolf Gold, 900 → 1,450 → 700 → 1,950 across 75-95). [{ band, faint, from, to, x, count, median,
// p25, p75 }]: band the medal ('none' .. 'gold') or null on a gene, from and to the step's listings' least and greatest
// value across, x their median, in band order then across
export const BAND_MIN = 4;
export const STEP_MIN = 16;
export const STEPS_MAX = 3;
const BAND_OF = x => (x >= MEDAL_EDGES.gold ? 'gold' : x >= MEDAL_EDGES.silver ? 'silver' : x >= MEDAL_EDGES.bronze ? 'bronze' : 'none');
function stepOf(pts, band, faint = false) {
    const prices = pts.map(p => p.price).sort((a, b) => a - b);
    const xs = pts.map(p => p.x);
    return { band, faint, from: Math.min(...xs), to: Math.max(...xs), x: median(xs), count: pts.length,
        median: median(prices), p25: quantile(prices, 0.25), p75: quantile(prices, 0.75) };
}
// steps in order across, each a list of points: the thinnest under STEP_MIN joins the neighbour nearer across, until
// none is thin or one is left
function mergeThin(groups) {
    const g = groups.filter(x => x.length);
    for (;;) {
        const thin = g.filter(x => x.length < STEP_MIN);
        if (!thin.length || g.length < 2) return g;
        const i = g.indexOf(thin.reduce((a, b) => (b.length < a.length ? b : a)));
        const lo = Math.min(...g[i].map(p => p.x));
        const hi = Math.max(...g[i].map(p => p.x));
        const gapL = i > 0 ? lo - Math.max(...g[i - 1].map(p => p.x)) : Infinity;
        const gapR = i < g.length - 1 ? Math.min(...g[i + 1].map(p => p.x)) - hi : Infinity;
        const j = gapL <= gapR ? i - 1 : i + 1;
        g[Math.min(i, j)] = [...g[Math.min(i, j)], ...g[Math.max(i, j)]];
        g.splice(Math.max(i, j), 1);
    }
}
// a band's points, in order across, cut by count into equal steps of STEP_MIN or more, at most STEPS_MAX; a cut inside a
// run of one value moves past it
function byCount(list) {
    const n = list.length;
    const k = Math.max(1, Math.min(STEPS_MAX, Math.floor(n / STEP_MIN)));
    const groups = [];
    let start = 0;
    for (let i = 1; i <= k && start < n; i += 1) {
        let end = i === k ? n : Math.round((n * i) / k);
        while (end < n && end > start && list[end].x === list[end - 1].x) end += 1;
        groups.push(list.slice(start, end));
        start = end;
    }
    return mergeThin(groups);
}
export function typicalPrices(listings, axis) {
    const pts = priced(listings).map(l => ({ x: axisValue(l, axis), price: l.price })).filter(p => p.x != null)
        .sort((a, b) => a.x - b.x);
    const bands = axis === 'score' ? MEDALS.map(m => [m, pts.filter(p => BAND_OF(p.x) === m)]) : [[null, pts]];
    const out = [];
    for (const [band, list] of bands) {
        if (!list.length) continue;
        if (list.length < BAND_MIN) {
            out.push(stepOf(list, band, true));
            continue;
        }
        for (const g of byCount(list)) out.push(stepOf(g, band));
    }
    return out;
}

// The chart's groups (UI list item 90): the listings shown, by sex and age as Prices by group's rows. key -> label
export const CHART_GROUPS = Object.freeze({ all: 'All', femaleAdult: 'Female adult', maleAdult: 'Male adult', elderly: 'Elderly' });
export function inGroup(l, group) {
    const stage = stageOf(l.maturity);
    if (group === 'femaleAdult') return l.sex === Sex.female && stage === 'adult';
    if (group === 'maleAdult') return l.sex === Sex.male && stage === 'adult';
    if (group === 'elderly') return stage === 'elderly';
    return true;
}

// The Animal pane's animal's own price line (UI list item 90): the fit Recommended uses (pricing.js fitToScore, the
// Theil-Sen median line) on its comparables, across the axis shown, from the least to the greatest of their values and
// the animal's own. { slope, count, from: { x, y }, to: { x, y } }, or null without a fit (fewer than 4 comparables with
// a value across, or 3 pairs 3 points apart)
export function priceLine(animal, listings, axis) {
    const pts = comparables(animal, listings).list.map(l => ({ score: axisValue(l, axis), price: l.price }))
        .filter(p => p.score != null && p.price > 0);
    const fit = fitToScore(pts);
    if (!fit) return null;
    const own = axisValue(animal, axis);
    const xs = pts.map(p => p.score).concat(own != null ? [own] : []);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return { slope: fit.slope, count: pts.length, from: { x: lo, y: fit.at(lo) }, to: { x: hi, y: fit.at(hi) } };
}

// where a price stands among the comparables' asking prices, as the Market lists them: { place, of } with 1 the cheapest.
// A comparable scaled from another medal or colour morph counts at its own asking price, not the scaled one (Old Man on #28)
export function placeOf(price, comps) {
    const ladderPrices = (comps && comps.list ? comps.list : []).map(l => l.rawPrice ?? l.price).filter(p => p > 0);
    return { place: ladderPrices.filter(p => p < price).length + 1, of: ladderPrices.length + 1 };
}

// a place in line in words, the In line value's tooltip (UI list item 87): "3 of the 6 listings are cheaper." for 4 of 7
// (the place counts the price itself, so 6 listings)
export function placeTip(place, of) {
    const n = of - 1;
    return place > 1 ? `${place - 1} of the ${n} listings ${place === 2 ? 'is' : 'are'} cheaper.` : `None of the ${n} listings are cheaper.`;
}

// a price as a multiple of what Quick release pays (UI list item 88): one decimal under 10 ("4.5"), whole from 10
// ("48", "1,200"); null without both above 0
export function timesOf(price, release) {
    if (!(price > 0) || !(release > 0)) return null;
    const r = Math.round((price / release) * 10) / 10;
    return r < 10 ? r.toFixed(1) : cc(Math.round(price / release));
}

// The price steps (6.4), as numbers in 3.9's order, then the default's: [{ key, label, value }] with value a number or
// text; key names the step (count, group, scaled, median, fitted, range, limits, recommended, default). rule: the default
// price rule (5.2); limits: the game's for this animal when known
export function priceSteps(animal, listings, rule, limits = {}) {
    const rec = recommend(animal, listings, limits);
    const s = rec.steps;
    const scaled = [s.medalMode === 'scaled' ? 'medals scaled' : '', s.morphMode === 'scaled' ? 'colour morph scaled' : '',
        s.morphMode === 'any morph' ? 'any colour morph' : ''].filter(Boolean).join(', ');
    const steps = [{ key: 'count', label: 'Comparables', value: s.count }];
    // with none, nothing else holds a figure (S28a)
    if (!s.count) return steps.concat([{ key: 'recommended', label: 'Recommended', value: 0 }]);
    steps.push({ key: 'group', label: 'Group', value: TIER_WORDS[s.tier] || '–' });
    if (scaled) steps.push({ key: 'scaled', label: 'Scaled', value: scaled });
    steps.push({ key: 'median', label: 'Median', value: s.median });
    if (rec.price > 0) {
        steps.push({ key: 'fitted', label: s.method === 'fit' ? 'Fitted to genes' : s.method === 'median, gene-adjusted' ? 'Gene-adjusted' : 'Median used', value: s.fitted });
        steps.push({ key: 'range', label: 'Allowed range', value: `${cc(s.lowest * 0.75)} – ${cc(s.highest * 1.25)}` });
        // the game's limits for this animal, when it gives them (the selected animal only)
        if (limits.min > 0 || limits.max > 0) steps.push({ key: 'limits', label: "Game's limits", value: `${cc(limits.min)} – ${cc(limits.max)}` });
        steps.push({ key: 'recommended', label: 'Recommended', value: rec.price });
        const def = priceBy(rule, animal, listings, { limits });
        steps.push({ key: 'default', label: `Default (${ruleText(rule)})`, value: def });
    } else {
        steps.push({ key: 'recommended', label: 'Recommended', value: 0 });
    }
    return steps;
}

// "Recommended −3%", "Suggested", "Fixed 5,000"
export function ruleText(rule) {
    const pct = Number(rule.pct) || 0;
    switch (rule.kind) {
        case 'recommended': return `Recommended ${pct > 0 ? '+' : pct < 0 ? '−' : '±'}${Math.abs(pct)}%`;
        case 'suggested': return 'Suggested';
        case 'cheapest': return 'Match cheapest';
        case 'undercut': return `Undercut by ${pct < 0 ? '−' : ''}${Math.abs(pct)}%`;
        case 'fixed': return `Fixed ${Math.round(Number(rule.price) || 0)}`;
        case 'place': return `Place in line ${pct}%`;
        case 'release': return `Quick release ×${Number(rule.times) || 0}`;
        default: return String(rule.kind);
    }
}

// Every price (6.4), each with the place in line it takes: [{ key, label, price, place, of, cash, quick }]; key names the
// price (recommended, suggested, cheapest, undercut, default, quickTrade, quickRelease). opts: { rule (the default),
// undercutPct, placePct, releaseTimes, limits, quick: { tradeCash, releaseCC } from Check storage when known }
export function everyPrice(animal, listings, opts = {}) {
    const limits = opts.limits || {};
    const comps = comparables(animal, listings);
    const rows = [
        ['recommended', 'Recommended', recommend(animal, listings, limits).price],
        ['suggested', 'Suggested', suggested(animal, listings, limits)],
        ['cheapest', 'Match cheapest', priceBy({ kind: 'cheapest' }, animal, listings, { limits })],
        ['undercut', ruleText({ kind: 'undercut', pct: Number(opts.undercutPct) || 0 }), priceBy({ kind: 'undercut', pct: Number(opts.undercutPct) || 0 }, animal, listings, { limits })],
        ['place', ruleText({ kind: 'place', pct: Number(opts.placePct) || 0 }), priceBy({ kind: 'place', pct: Number(opts.placePct) || 0 }, animal, listings, { limits })],
        ['release', ruleText({ kind: 'release', times: Number(opts.releaseTimes) || 0 }), priceBy({ kind: 'release', times: Number(opts.releaseTimes) || 0 }, animal, listings, { limits, release: (opts.quick || {}).releaseCC })],
        ['default', 'Default', opts.rule ? priceBy(opts.rule, animal, listings, { limits, release: (opts.quick || {}).releaseCC }) : 0],
    ].map(([key, label, price]) => ({ key, label, price, ...(price > 0 ? placeOf(price, comps) : { place: null, of: null }) }));
    const q = opts.quick || {};
    rows.push({ key: 'quickTrade', label: 'Quick trade pays', price: q.tradeCash ?? null, cash: true, place: null, of: null, quick: 'trade' });
    rows.push({ key: 'quickRelease', label: 'Quick release pays', price: q.releaseCC ?? null, place: null, of: null, quick: 'release' });
    return rows;
}

// The confidence and its drivers (6.4, 3.10): { level, count, closeness, scaled, guessed }
export function confidenceDrivers(animal, listings) {
    const rec = recommend(animal, listings);
    const s = rec.steps;
    return {
        level: rec.confidence,
        count: s.count,
        closeness: TIER_WORDS[s.tier] || '–',
        scaled: s.medalMode === 'scaled' || s.morphMode === 'scaled' || s.morphMode === 'any morph',
        guessed: !!(rec.comps && rec.comps.guessed),
    };
}

// The Animal pane's tooltips (UI list item 89): one short sentence about this animal with its own numbers, by the row's
// key: count, group, scaled, median, fitted, range, limits (Price steps); recommended, suggested, cheapest, undercut,
// default, quickTrade, quickRelease (Prices, Quick actions); level, confScaled, guessed (Confidence). The comparables'
// groups as pricing.js comparables builds them. opts: { rule, limits, undercutPct, placePct, releaseTimes, name, species }: the default price
// rule, the game's limits when known, Undercut by's %, the animal's and its species' names in the game's words
const SEX_LOWER = Object.freeze({ [Sex.male]: 'male', [Sex.female]: 'female' });
const MEDAL_ADJ = Object.freeze({ none: 'no-medal', bronze: 'Bronze', silver: 'Silver', gold: 'Gold' });
const words = (...w) => w.filter(Boolean).join(' ');
export function paneTips(animal, listings, opts = {}) {
    const name = opts.name || 'this animal';
    const species = opts.species || '';
    const limits = opts.limits || {};
    const rec = recommend(animal, listings, limits);
    const s = rec.steps;
    const n = s.count;
    const medal = MEDAL_ADJ[medalOf(animal)] || '';
    const sex = SEX_LOWER[animal.sex] || '';
    const age = stageOf(animal.maturity);
    let group = '';
    if (s.medalMode === 'scaled') {
        const kept = [words(sex, age), age, ''][s.tier - 1];
        group = `Fewer than 6 ${words(medal, species)} listings, so ${words(kept, 'listings')} of other medals were added.`;
    } else if (s.tier === 1) {
        group = `${n} ${words(s.medalMode === 'same' ? medal : '', sex, age)} listings were enough.`;
    } else if (s.medalMode === 'same') {
        group = s.tier === 2 ? `Fewer than 6 ${words(medal, sex, age)} listings, so all ${words(medal, age, species)} listings were used.`
            : `Fewer than 6 ${words(medal, age)} listings, so all ${words(medal, species)} listings were used.`;
    } else {
        // medals unknown: the same sex and age, then the same sex, then the species
        group = s.tier === 2 ? `Fewer than 6 ${words(sex, age)} listings, so all ${words(sex, species)} listings were used.`
            : `Fewer than 6 ${words(sex, species)} listings, so all ${words(species)} listings were used.`;
    }
    const scaled = [
        s.medalMode === 'scaled' ? `Fewer than 6 ${words(medal, species)} listings, so other medals' prices were adjusted to ${medal} level.` : '',
        s.morphMode === 'scaled' ? `Fewer than 6 listings share ${name}'s colour morph, so normal ones were priced up to match.` : '',
        s.morphMode === 'any morph' ? `Fewer than 6 listings share ${name}'s colour morph, so other colour morphs were used.` : '',
    ].filter(Boolean).join(' ');
    const fitted = s.method === 'fit' ? `A ${species} with ${Math.round(animal.score)}% genetics is listed for about ${cc(s.fitted)} CC.`
        : s.method === 'median, gene-adjusted' ? 'The listings\' genetics are too alike for a trend, so the median was moved about 1% per gene point.'
            : animal.score == null ? `${name} has no genetics to fit, so the median is used.` : 'The listings have no genetics to fit, so the median is used.';
    const medalGuess = s.medalMode === 'scaled';
    const morphGuess = s.morphMode === 'scaled';
    const guessed = !(rec.comps && rec.comps.guessed) ? 'Nothing was guessed.'
        : medalGuess && !morphGuess ? 'No listings to compare two medals, so a standard ratio was used.'
            : morphGuess && !medalGuess ? 'No listings to compare colour morphs with normal ones, so a colour morph was taken as 2× a normal price.'
                : 'No listings to compare two medals, or colour morphs with normal ones, so standard ratios were used.';
    const level = {
        high: `6 or more listings close to ${name}: a good price.`,
        medium: 'Only the whole species, or adjusted prices: a rough guide.',
        low: 'Part of it is a guess: check the Market yourself.',
        none: 'Fewer than 6 listings, so there\'s no price.',
    }[rec.confidence] || '';
    const pct = Number(opts.undercutPct) || 0;
    return {
        count: n >= MIN_COMPARABLES ? `${n} ${words(species)} listings were used to price ${name}.` : `Fewer than 6 ${words(species)} listings like ${name}, so there's no price.`,
        group,
        scaled,
        median: s.median > 0 ? `Half of the ${n} are listed below ${cc(s.median)} CC.` : '',
        fitted,
        range: s.lowest > 0 ? `Recommended stays between ${cc(s.lowest * 0.75)} CC and ${cc(s.highest * 1.25)} CC: 75% of the cheapest listing and 125% of the dearest.` : '',
        limits: limits.min > 0 || limits.max > 0 ? `The game won't let you list ${name} below ${cc(limits.min)} CC or above ${cc(limits.max)} CC.` : '',
        recommended: `The fitted price, rounded and kept inside the allowed range${limits.min > 0 || limits.max > 0 ? ' and the game\'s limits' : ''}.`,
        suggested: '2% under the cheapest listing, kept within 15% of Recommended.',
        cheapest: 'The same as the cheapest listing.',
        undercut: pct < 0 ? `${-pct}% over the cheapest listing.` : `${pct}% under the cheapest listing.`,
        place: `About ${Number(opts.placePct) || 0}% of the listings are cheaper.`,
        release: `${Number(opts.releaseTimes) || 0} times what releasing ${name} pays.`,
        default: opts.rule ? `What List on market uses: ${ruleText(opts.rule)}, your default in settings.` : '',
        quickTrade: `The game buys ${name} for this at once.`,
        quickRelease: `The game gives you this in CC at once for releasing ${name}.`,
        level,
        confScaled: scaled || `${name}'s own medal and colour morph had enough listings.`,
        guessed,
    };
}

// Prices by group's headings in words (UI list items 89, 92), in its column order after the name
export const STAT_TIPS = Object.freeze(['Listings', 'Cheapest', 'A quarter are cheaper', 'Half are cheaper', 'Average price',
    'Three quarters are cheaper', 'Dearest', 'Average genetics']);

// A market listing against the curve (6.4): its asking price over its own Recommended, the listing itself left out of
// its comparables (comparables leaves out a listing whose key is the animal's; a book entry is a CC listing, which its
// key holds). A fraction, or null without one
export function vsCurve(listing, listings) {
    const r = recommend({ ...listing, isCC: true }, listings).price;
    return r > 0 && listing.price > 0 ? listing.price / r - 1 : null;
}

// Bargains (6.5): a listing at least this many percent under its own Recommended, a TCM setting (bargainPct)
export const BARGAIN_PCT = 30;
// The game's listing cap a market animal's Recommended and margin are held to: the game gives an animal's own limits only once it is the
// storage panel's selection, and 10,000 is the cap the owner knows across animals (owner, 2026-12-09; BEAST S28 5 a)
export const LISTING_CAP = 10000;

// A market listing as a buy (6.5): its own Recommended and confidence, with itself left out of its comparables (as
// vsCurve); its price against it; a bargain when that is at least pct% under, with Medium or High confidence, and never
// the player's own; its margin: what it would list at under the default price (rule; 5.2), held to LISTING_CAP, less its
// asking price, in CC and as a fraction of the asking price. { recommended, confidence, vs, bargain, price, margin,
// marginPct }
export function bargainOf(listing, listings, rule, pct = BARGAIN_PCT) {
    const animal = { ...listing, isCC: true };
    // Recommended held to the same cap, as 3.9 holds it to the limits it knows: a bargain and its margin side by side
    // agree (Old Man on #30)
    const rec = recommend(animal, listings, { max: LISTING_CAP });
    const vs = rec.price > 0 && listing.price > 0 ? listing.price / rec.price - 1 : null;
    const price = rule ? priceBy(rule, animal, listings, { limits: { max: LISTING_CAP } }) : 0;
    const margin = price > 0 && listing.price > 0 ? price - listing.price : null;
    return {
        recommended: rec.price, confidence: rec.confidence, vs,
        // a hair's tolerance: 700 against 1,000 is 30% under, though 0.7 - 1 is a shade past -0.3 in floating point
        bargain: listing.isOwn !== true && vs != null && vs <= -pct / 100 + 1e-9 && (rec.confidence === 'high' || rec.confidence === 'medium'),
        price, margin, marginPct: margin == null ? null : margin / listing.price,
    };
}

// The left column (6.1): each species in the book with its listings known, median price and when it was checked.
// book: the price book. [{ species, count, median, at }], most listings first
export function speciesRows(book) {
    return book.species().map(sp => {
        const list = priced(book.forSpecies(sp));
        // icon: the portrait's file name a listing of it gave (UI list item 99), raw: a listing's species as the game names it
        const withIcon = list.find(l => typeof l.icon === 'string' && l.icon);
        return { species: sp, count: list.length, median: median(list.map(l => l.price)), at: book.refreshedAt(sp),
            icon: withIcon ? withIcon.icon : undefined, raw: list.length ? list[0].species : undefined };
    }).sort((a, b) => b.count - a.count || String(a.species).localeCompare(String(b.species)));
}

// Market Insights' species list (UI list item 99): every species the game lists, the ones in Animal Storage first,
// each group A to Z by its name. all: [{ id, raw }], the Market's species list (market.js speciesAll); stored: Map
// id -> { raw, count, icon }, Animal Storage's animals by species; known: speciesRows(book); nameOf(raw) -> its name.
// A species in storage or the book but not in the game's list is shown too. Each row { species, raw, stored, count,
// median, at, icon } (count, median, at: the listings known, as speciesRows; icon: the portrait's file name when a
// row of it gave one). { stored: [row], rest: [row] }
export function speciesList(all, stored, known, nameOf) {
    const byId = new Map();
    const add = (id, raw) => {
        if (id && !byId.has(id)) byId.set(id, raw);
    };
    for (const s of all || []) add(s.id, s.raw);
    for (const [id, s] of stored || []) add(id, s.raw);
    const facts = new Map((known || []).map(k => [k.species, k]));
    for (const k of known || []) add(k.species, k.raw || k.species);
    const name = raw => String(nameOf(raw) || '');
    const rows = [...byId].map(([id, raw]) => {
        const st = stored && stored.get(id);
        const k = facts.get(id);
        return {
            species: id, raw, name: name(raw), stored: st ? st.count : 0, icon: (st && st.icon) || (k && k.icon) || undefined,
            count: k ? k.count : 0, median: k ? k.median : null, at: k ? k.at : undefined,
        };
    }).sort((a, b) => a.name.localeCompare(b.name) || (a.species < b.species ? -1 : a.species > b.species ? 1 : 0));
    return { stored: rows.filter(r => r.stored > 0), rest: rows.filter(r => !(r.stored > 0)) };
}

// A price as the panes show it: "3,450", or "–"
export const cc = v => (typeof v === 'number' && Number.isFinite(v) && v > 0
    ? String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '–');

