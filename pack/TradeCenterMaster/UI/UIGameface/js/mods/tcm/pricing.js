// Trade Center Master: prices (spec 3.8-3.10). No game imports.
//
// Recommended is the fitted market price of comparable listings (3.9 steps 1-3 and 6): the
// listings like this animal, scaled to its medal and colour morph where needed; their median
// fitted to its gene score; kept within 0.75 x the cheapest and 1.25 x the dearest; rounded and
// held to the game's limits. It needs 6 comparables: fewer, and it is 0, which is no price (3.8).
// No hidden discount and no blend with the game's own price (11.1 u, y).
//
// listings: price book entries (pricebook.js readListing). animal: readAnimal's shape.
import { medalOf, MEDALS, stageOf } from './animal.js';
import { listingKey } from './pricebook.js';
import { speciesId } from './species.js';

export const MIN_COMPARABLES = 6;

// A medal step's price ratio when the book has none for it: guesses, as the reference's (Silver
// about 1.6 x Bronze, Gold about 3 x, Unranked a little under Bronze). A price that uses one is
// Low confidence (3.10).
export const DEFAULT_MEDAL_VALUE = Object.freeze({ none: 0.8, bronze: 1, silver: 1.6, gold: 3 });
// A colour morph's price over a normal animal's, when the book has none: a guess.
export const DEFAULT_MORPH_PREMIUM = 2;

// Suggested: 2% under the cheapest comparable, never above Recommended, never under 85% of it.
export const SUGGEST_UNDERCUT = 0.02;
export const SUGGEST_FLOOR = 0.85;

// The global default price to start (5.2; 11.1 u): Recommended -3%.
export const DEFAULT_RULE = Object.freeze({ kind: 'recommended', pct: -3 });

export function median(values) {
    const v = values.filter(x => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
    if (v.length === 0) {
        return null;
    }
    const mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// A price a person would pick: steps of 5 under 500, 10 under 5,000, 50 from there, never under
// one step. 0 stays 0.
export function nicePrice(p) {
    if (!(p > 0)) {
        return 0;
    }
    const step = p < 500 ? 5 : p < 5000 ? 10 : 50;
    return Math.max(step, Math.round(p / step) * step);
}

// The game's own limits, when it gives them: { min, max }. 0 stays 0.
export function withinLimits(p, limits = {}) {
    if (!(p > 0)) {
        return 0;
    }
    let q = p;
    if (limits.min > 0) {
        q = Math.max(limits.min, q);
    }
    if (limits.max > 0) {
        q = Math.min(limits.max, q);
    }
    return q;
}

// ------------------------------------------------------------------ colour morphs
// A row's colour morph is what the info panel shows under Colour morph: empty for a normal
// animal, or a label, maybe a text token. A species' usual label (3 or more listings and at least
// 60% of all its listings) counts as normal, as do words like "Normal"; a variation token is a
// morph whatever else holds. TCM: any other of the game's variation labels is normal too, the
// species' usual coat in its shades and, where the sexes differ, its male and female coats
// (animals.fdb Visual_ColourVariationData; PZ2QoL counts a male or female coat as a morph when
// neither is the usual label, as in 8 species whose sexes are near even on the market)
const NORMAL_WORDS = /\b(normal|default|standard|regular|none|no colou?r ?morph|no colou?r ?variant)\b/i;
const MORPH_TOKEN = /_variation_colou?rmorph\d/i;
const GAME_LABEL = /_variation_/i;

function label(x) {
    return typeof x.colourMorph === 'string' ? x.colourMorph.trim() : '';
}

export function usualMorph(speciesListings) {
    const counts = new Map();
    for (const l of speciesListings) {
        const t = label(l);
        if (t && !MORPH_TOKEN.test(t)) {
            counts.set(t, (counts.get(t) || 0) + 1);
        }
    }
    let best = '';
    let n = 0;
    for (const [t, c] of counts) {
        if (c > n) {
            best = t;
            n = c;
        }
    }
    return n >= 3 && n / speciesListings.length >= 0.6 ? best : '';
}

// '' for a normal animal, else its morph's label.
export function morphOf(x, usual = '') {
    const t = label(x);
    if (!t) {
        return '';
    }
    if (MORPH_TOKEN.test(t)) {
        return t;
    }
    if (GAME_LABEL.test(t) || (usual && t === usual) || NORMAL_WORDS.test(t.replace(/[[\]_|]/g, ' '))) {
        return '';
    }
    return t;
}

function morphRatio(list, usual) {
    const m = list.filter(l => morphOf(l, usual) !== '').map(l => l.price);
    const n = list.filter(l => morphOf(l, usual) === '').map(l => l.price);
    if (m.length < 2 || n.length < 2) {
        return null;
    }
    const r = median(m) / median(n);
    return Number.isFinite(r) && r > 0 ? Math.max(1, Math.min(10, r)) : null;
}

// A colour morph's price over a normal animal's: in this species (2 or more of each), else the
// median over the other species, else the guess.
function morphPremium(species, listings) {
    const bySpecies = groupBySpecies(listings);
    const ratioIn = sp => {
        const list = bySpecies.get(sp) || [];
        return morphRatio(list, usualMorph(list));
    };
    const own = ratioIn(species);
    if (own != null) {
        return { ratio: own, guessed: false };
    }
    const others = [...bySpecies.keys()].filter(sp => sp !== species).map(ratioIn).filter(r => r != null);
    return others.length ? { ratio: median(others), guessed: false } : { ratio: DEFAULT_MORPH_PREMIUM, guessed: true };
}

function groupBySpecies(listings) {
    const by = new Map();
    for (const l of listings) {
        if (l.price > 0) {
            const sp = speciesId(l.species);
            if (!by.has(sp)) {
                by.set(sp, []);
            }
            by.get(sp).push(l);
        }
    }
    return by;
}

// ------------------------------------------------------------------ medals
const rankOf = m => MEDALS.indexOf(m);

// medal `hi` over medal `lo` in one list, with 2 or more of each
function observedRatio(list, lo, hi) {
    const hiP = list.filter(l => medalOf(l) === hi).map(l => l.price);
    const loP = list.filter(l => medalOf(l) === lo).map(l => l.price);
    if (hiP.length < 2 || loP.length < 2) {
        return null;
    }
    const r = median(hiP) / median(loP);
    return Number.isFinite(r) && r > 0 ? r : null;
}

// a better medal is never priced lower, nor more than 4 x higher per step
const boundRatio = (r, steps) => Math.max(1, Math.min(4 ** steps, r));

// One step up, to medal `upper`: from the narrowest group with 2 or more of both medals, else the
// median over every species in the book, else null.
function stepRatio(upper, groups, listings) {
    const lower = MEDALS[rankOf(upper) - 1];
    for (const g of groups) {
        const r = observedRatio(g, lower, upper);
        if (r != null) {
            return boundRatio(r, 1);
        }
    }
    const ratios = [...groupBySpecies(listings).values()].map(list => observedRatio(list, lower, upper)).filter(r => r != null);
    return ratios.length ? boundRatio(median(ratios), 1) : null;
}

// The price factor from medal `from` to medal `to`: observed between the two directly, else
// chained step by step, a step the book doesn't know taking the guess. { ratio, guessed }.
function medalRatio(from, to, groups, listings) {
    const a = rankOf(from);
    const b = rankOf(to);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    let up = null;
    for (const g of groups) {
        const r = observedRatio(g, MEDALS[lo], MEDALS[hi]);
        if (r != null) {
            up = { ratio: boundRatio(r, hi - lo), guessed: false };
            break;
        }
    }
    if (!up) {
        up = { ratio: 1, guessed: false };
        for (let k = lo + 1; k <= hi; k += 1) {
            const step = stepRatio(MEDALS[k], groups, listings);
            if (step == null) {
                up.ratio *= DEFAULT_MEDAL_VALUE[MEDALS[k]] / DEFAULT_MEDAL_VALUE[MEDALS[k - 1]];
                up.guessed = true;
            }
            else {
                up.ratio *= step;
            }
        }
    }
    return b > a ? up : { ratio: 1 / up.ratio, guessed: up.guessed };
}

// ------------------------------------------------------------------ comparables
// The listings this animal's price stands on. Always the same species, shoal or not, never the
// animal itself (a listing its key matches: a Market row has no ID, its `id` is its place on its
// page, S26e) nor the player's own live listings; one colour-morph class (3.9). Within that,
// the narrowest group holding 6:
//   - medals known: 6 of the animal's medal in the same sex and age group, then the same age
//     group, then the whole species ('same'); else the narrowest group with 6 rated listings, the
//     animal's medal filled up to 6 from the nearest other medals, their prices scaled ('scaled');
//   - medals unknown: the same sex and age group, then the same sex, then the whole species.
// A colour morph: 6 of its own morph, else 6 of any morph, else normal listings scaled by the
// morph premium. A normal animal: normal listings only.
// Returns { list, tier (1 narrowest .. 3 species), medalMode, morphMode, guessed }; each list entry
// is a book entry, scaled copies with `rawPrice`.
export function comparables(animal, listings) {
    const species = speciesId(animal.species);
    const ownKey = listingKey(animal);
    const base = listings.filter(l => speciesId(l.species) === species && l.price > 0 && !l.isOwn
        && l.key !== ownKey && !!l.isShoal === !!animal.isShoal);
    const usual = usualMorph(listings.filter(l => speciesId(l.species) === species));
    const morph = morphOf(animal, usual);
    const normal = base.filter(l => morphOf(l, usual) === '');
    if (!morph) {
        return { ...withinMorph(animal, normal, listings), morphMode: 'normal' };
    }
    const same = base.filter(l => morphOf(l, usual) === morph);
    if (same.length >= MIN_COMPARABLES) {
        return { ...withinMorph(animal, same, listings), morphMode: 'same' };
    }
    const any = base.filter(l => morphOf(l, usual) !== '');
    if (any.length >= MIN_COMPARABLES) {
        return { ...withinMorph(animal, any, listings), morphMode: 'any morph' };
    }
    const c = withinMorph(animal, normal, listings);
    const premium = morphPremium(species, listings);
    return {
        ...c,
        list: c.list.map(l => ({ ...l, price: l.price * premium.ratio, rawPrice: l.rawPrice ?? l.price })),
        morphMode: 'scaled',
        guessed: c.guessed || premium.guessed,
    };
}

function withinMorph(animal, pool, listings) {
    const stage = stageOf(animal.maturity);
    const sameStage = pool.filter(l => stageOf(l.maturity) === stage);
    const narrow = sameStage.filter(l => l.sex === animal.sex);
    const medal = medalOf(animal);
    if (medal !== undefined && pool.some(l => medalOf(l) !== undefined)) {
        const groups = [narrow, sameStage, pool];
        for (let t = 0; t < groups.length; t += 1) {
            const same = groups[t].filter(l => medalOf(l) === medal);
            if (same.length >= MIN_COMPARABLES) {
                return { list: same, tier: t + 1, medalMode: 'same', guessed: false };
            }
        }
        const rated = groups.findIndex(g => g.filter(l => medalOf(l) !== undefined).length >= MIN_COMPARABLES);
        const t = rated === -1 ? 2 : rated;
        return { ...fillFromOtherMedals(medal, groups[t], [narrow, pool], listings), tier: t + 1, medalMode: 'scaled' };
    }
    const groups = [narrow, pool.filter(l => l.sex === animal.sex), pool];
    const t = groups.findIndex(g => g.length >= MIN_COMPARABLES);
    const at = t === -1 ? 2 : t;
    return { list: groups[at], tier: at + 1, medalMode: 'none', guessed: false };
}

// The animal's medal, then the nearest other medals (one rank away, then two...) until there are
// 6, each scaled to the animal's medal.
function fillFromOtherMedals(medal, group, ratioGroups, listings) {
    const rank = rankOf(medal);
    const list = group.filter(l => medalOf(l) === medal);
    let guessed = false;
    for (let d = 1; d < MEDALS.length && list.length < MIN_COMPARABLES; d += 1) {
        for (const other of [MEDALS[rank - d], MEDALS[rank + d]]) {
            const those = other ? group.filter(l => medalOf(l) === other) : [];
            if (those.length === 0) {
                continue;
            }
            const r = medalRatio(other, medal, ratioGroups, listings);
            guessed = guessed || r.guessed;
            for (const l of those) {
                list.push({ ...l, price: l.price * r.ratio, rawPrice: l.price });
            }
        }
    }
    return { list, guessed };
}

// ------------------------------------------------------------------ the fit
// Theil-Sen fit of price against gene score, over pairs at least 3 points apart: a few odd listings
// don't move it, and the slope is never negative. Null with fewer than 4 points or 3 slopes.
export function fitToScore(list) {
    const pts = list.filter(l => l.score != null && l.price > 0);
    if (pts.length < 4) {
        return null;
    }
    const slopes = [];
    for (let i = 0; i < pts.length; i += 1) {
        for (let j = i + 1; j < pts.length; j += 1) {
            const dx = pts[j].score - pts[i].score;
            if (Math.abs(dx) >= 3) {
                slopes.push((pts[j].price - pts[i].price) / dx);
            }
        }
    }
    if (slopes.length < 3) {
        return null;
    }
    const slope = Math.max(0, median(slopes));
    const intercept = median(pts.map(p => p.price - slope * p.score));
    return { slope, intercept, at: score => intercept + slope * score };
}

// ------------------------------------------------------------------ Recommended
const CONFIDENCE = ['none', 'low', 'medium', 'high'];
const atMost = (c, cap) => (CONFIDENCE.indexOf(c) > CONFIDENCE.indexOf(cap) ? cap : c);

// High: 6 or more close to the animal (tier 1 or 2); Medium: 6 or more from the whole species;
// a price scaled from other medals or morphs at most Medium, and Low when a step was a guess;
// None: fewer than 6 (3.10).
export function confidenceOf(comps) {
    if (comps.list.length < MIN_COMPARABLES) {
        return 'none';
    }
    let c = comps.tier <= 2 ? 'high' : 'medium';
    if (comps.medalMode === 'scaled' || comps.morphMode === 'any morph' || comps.morphMode === 'scaled') {
        c = atMost(c, 'medium');
    }
    if (comps.guessed) {
        c = atMost(c, 'low');
    }
    return c;
}

// The Recommended price, with how it was reached (the Animal pane's price steps, 6.4).
// limits: the game's { min, max } when known.
export function recommend(animal, listings, limits = {}) {
    const comps = comparables(animal, listings);
    const confidence = confidenceOf(comps);
    const prices = comps.list.map(l => l.price);
    const steps = {
        count: comps.list.length,
        tier: comps.tier,
        medalMode: comps.medalMode,
        morphMode: comps.morphMode,
        median: median(prices),
        medianScore: median(comps.list.map(l => l.score)),
    };
    if (comps.list.length < MIN_COMPARABLES) {
        return { price: 0, market: null, confidence, comps, steps: { ...steps, method: 'too few' } };
    }
    let market;
    let method;
    const fit = animal.score != null ? fitToScore(comps.list) : null;
    if (fit) {
        market = fit.at(animal.score);
        method = 'fit';
    }
    else if (animal.score != null && steps.medianScore != null) {
        // about 1% a gene point from the typical listing, at most 40%
        market = steps.median * (1 + Math.max(-0.4, Math.min(0.4, (animal.score - steps.medianScore) * 0.01)));
        method = 'median, gene-adjusted';
    }
    else {
        market = steps.median;
        method = 'median';
    }
    const lowest = Math.min(...prices);
    const highest = Math.max(...prices);
    const bounded = Math.max(lowest * 0.75, Math.min(highest * 1.25, market));
    const price = withinLimits(nicePrice(bounded), limits);
    return { price, market: bounded, confidence, comps, steps: { ...steps, method, fitted: market, lowest, highest } };
}

// ------------------------------------------------------------------ the price rules (3.8)
// rule: { kind: 'recommended', pct } | { kind: 'suggested' } | { kind: 'cheapest', pct }
//     | { kind: 'fixed', price } | { kind: 'cutMine', pct } | { kind: 'place', pct }
//     | { kind: 'release', times }
// opts: { limits, own, release } (own: the listing's price now, for Cut mine by %; release: what Quick release pays
// for the animal, when a check knows it, for Quick release ×). Returns a price, 0 for
// no price. pct is in percent, and its sign depends on the rule, as spec 3.8 words them:
//   - recommended: signed, Recommended ±%: -3 is 3% under, 10 is 10% over;
//   - cheapest: signed, Cheapest ±%: -5 is 5% under the cheapest listing, 20 is 20% over, 0 matches it;
//   - cutMine: positive, "less X%": 5 is 5% under;
//   - place: 0 to 100, how far up the comparables' prices: 0 the cheapest, 50 their median, 100 the dearest.
export function priceBy(rule, animal, listings, opts = {}) {
    const limits = opts.limits || {};
    const pct = Number.isFinite(rule.pct) ? rule.pct : 0;
    const round = p => withinLimits(nicePrice(p), limits);
    switch (rule.kind) {
        case 'recommended': {
            const r = recommend(animal, listings, limits).price;
            return r > 0 ? round(r * (1 + pct / 100)) : 0;
        }
        case 'suggested':
            return suggested(animal, listings, limits);
        case 'cheapest': {
            const c = cheapest(animal, listings);
            return c > 0 ? round(c * (1 + pct / 100)) : 0;
        }
        case 'fixed':
            return rule.price > 0 ? withinLimits(rule.price, limits) : 0;
        case 'cutMine':
            return opts.own > 0 ? round(opts.own * (1 - pct / 100)) : 0;
        case 'place': {
            // between the two prices nearest that point, as the Prices by group table's P25 and P75 (marketstats.js
            // quantile); the comparables' prices as compared, so 0% is Cheapest ±0%
            const prices = comparables(animal, listings).list.map(l => l.price).sort((x, y) => x - y);
            if (!prices.length) return 0;
            const at = (prices.length - 1) * Math.max(0, Math.min(100, pct)) / 100, lo = Math.floor(at), hi = Math.ceil(at);
            return round(prices[lo] + (prices[hi] - prices[lo]) * (at - lo));
        }
        case 'release': {
            const times = Number.isFinite(rule.times) ? rule.times : 0;
            return opts.release > 0 && times > 0 ? round(opts.release * times) : 0;
        }
        default:
            return 0;
    }
}

// The cheapest comparable on the market, as compared (scaled to this animal's medal and morph
// where its group needed it). 0 when there are none.
export function cheapest(animal, listings) {
    const prices = comparables(animal, listings).list.map(l => l.price);
    return prices.length ? Math.min(...prices) : 0;
}

// 2% under the cheapest comparable, to be first in line; never above Recommended, never under 85%
// of it; 0 when Recommended is. The Trades Desk's keep and raise come with its verdicts (spec 4).
export function suggested(animal, listings, limits = {}) {
    const r = recommend(animal, listings, limits).price;
    if (!(r > 0)) {
        return 0;
    }
    const c = cheapest(animal, listings);
    let target = r;
    if (c > 0) {
        target = Math.min(r, c * (1 - SUGGEST_UNDERCUT));
    }
    target = Math.max(target, r * SUGGEST_FLOOR);
    return withinLimits(nicePrice(target), limits);
}
