// Trade Center Master: the Trades Desk's listings, their staleness, the new prices and the jobs (spec 4, 3.8;
// release 1 plan T10). Written new; PZ2QoL's My listings (d9e56bf: marketreprice.js, repricecore.js, repricerun.js) is
// the reference for the game facts only (plan 3.9):
//  - the player's own listings are the storage rows on the market (auctionTimerSeconds over 0), asking the row's
//    auctionPrice; the game's Market never shows them (S26b), so the price book holds none of them;
//  - the game's longest listing is 12 h (S26a), its default 6 h (BEAST S27). A listing this page's engine made has its
//    length on record (engine.js listedHours); any other is taken as 12 h, the desks' default (spec 5.2);
//  - the game has no "change price": a reprice takes a listing off the market and lists it again, after a short wait
//    (5 s) for the game to have it back in storage;
//  - staleness: the price's premium over Recommended (0 at 5% under, 1 at 30% over) and its place in line among the
//    comparable listings, half each, weighted by how long it has been up (half at the start, whole at the end);
//    Stale from 50, Watch from 25; Underpriced is 15% or more under Recommended and cheaper than every comparable.
// No game imports, so Node tests it.
import { comparables, priceBy, recommend, suggested } from './pricing.js';
import { nameMatch } from './deskrows.js';

export const MAX_HOURS = 12;
export const DEFAULT_HOURS = 6;
export const EXPIRING_S = 3600;        // Expiring < 1h (spec 4.3)
export const STALE_AT = 50;
export const WATCH_AT = 25;
export const PREMIUM_FROM = -0.05;
export const PREMIUM_SPAN = 0.35;
export const UNDER_BY = 0.15;
export const TIE = 0.005;              // prices within this share of each other stand level in line
export const SETTLE_MS = 5000;         // between taking listings off and listing them again, at the least
export const BACK_CHECK_MS = 500;      // then how often the desk looks for them back in storage
export const BACK_WAIT_MS = 30000;     // and for how long, before it lists those back and counts the rest

export const VERDICTS = Object.freeze({ stale: 'Stale', watch: 'Watch', under: 'Underpriced', ok: 'Healthy', nodata: 'No data' });
export const SHOW = Object.freeze({ all: 'All', ...VERDICTS });
export const TABS = Object.freeze({ reprice: 'Reprice', unlist: 'Unlist' });
// the Trades Desk's price rules: all six (spec 3.8, 4.5)
export const RULES = Object.freeze([
    Object.freeze({ kind: 'recommended', label: 'Recommended ±%', pct: true }),
    Object.freeze({ kind: 'suggested', label: 'Suggested' }),
    Object.freeze({ kind: 'cheapest', label: 'Match cheapest' }),
    Object.freeze({ kind: 'undercut', label: 'Undercut by %', pct: true }),
    Object.freeze({ kind: 'fixed', label: 'Fixed', price: true }),
    Object.freeze({ kind: 'place', label: 'Place in line %', pct: true }),
    Object.freeze({ kind: 'release', label: 'Quick release ×', times: true }),
    Object.freeze({ kind: 'cutMine', label: 'Cut mine by %', pct: true }),
]);
// the staleness formula, the Staleness column's tooltip (spec 4.3)
export const FORMULA = 'Staleness = 100 × (½ premium + ½ place in line) × (½ + ½ time up). Premium: 0 at 5% under Recommended, 1 at 30% over. Stale ≥ 50, Watch ≥ 25. Underpriced: 15% under Recommended and the cheapest. Time up not known (a listing made in the game\'s own dialog): counted as none';

const clamp01 = x => Math.max(0, Math.min(1, x));

// a desk row (deskrows.js deskRow) that is one of the player's listings
export const isListing = r => r.timer > 0;

// how long it has been up: { left, duration, up, frac } in seconds. hours: its length when known, a listing this page's
// engine made (S27 follow-up a). The game gives a listing's time left but not its length or start (auctionDate is the
// History screen's), so for one made in the game's own dialog duration, up and frac are null, never guessed (S36f: taken
// as 12 h, Cheetahs listed 20 minutes before read "6h 20m up")
export function clockOf(left, hours) {
    const l = Math.max(0, Number(left) || 0);
    if (!(hours > 0)) return { left: l, duration: null, up: null, frac: null };
    const duration = Math.max(hours * 3600, l);
    const up = Math.max(0, duration - l);
    return { left: l, duration, up, frac: duration > 0 ? clamp01(up / duration) : 0 };
}

// "4h 10m", "35m", "<1m"
export function spanText(seconds) {
    if (!(seconds > 0)) return '0m';
    const m = Math.floor(seconds / 60);
    if (m < 1) return '<1m';
    const h = Math.floor(m / 60);
    return h ? `${h}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
}

// One listing against the market. r: a desk row on the market; listings: its species' price book entries; hours: its
// length when known. { asking, recommended, confidence, count, place, of, cheapest, clock, premium, score, verdict,
// expiring }
export function assess(r, listings, hours) {
    const asking = r.animal.price > 0 ? r.animal.price : 0;
    const rec = recommend(r.animal, listings);
    const recommended = rec.price > 0 ? rec.price : 0;
    const ladder = comparables(r.animal, listings).list.map(l => l.price).filter(p => p > 0).sort((x, y) => x - y);
    let cheaper = 0;
    let level = 0;
    for (const p of ladder) {
        if (asking && Math.abs(p - asking) <= asking * TIE) level += 1;
        else if (p < asking) cheaper += 1;
    }
    const n = ladder.length;
    const queue = n && asking ? (cheaper + level / 2) / n : null;
    const clock = clockOf(r.timer, hours);
    const premium = asking && recommended ? asking / recommended - 1 : null;
    const premScore = premium == null ? null : clamp01((premium - PREMIUM_FROM) / PREMIUM_SPAN);
    const pressure = premScore == null ? null : queue == null ? premScore : (premScore + queue) / 2;
    // a time up not known counts as none: the score never grows with time the listing may not have been up
    const score = pressure == null ? null : Math.round(100 * pressure * (0.5 + 0.5 * (clock.frac ?? 0)));
    const cheapest = n ? ladder[0] : 0;
    let verdict;
    if (!recommended || !asking) verdict = 'nodata';
    else if (premium <= -UNDER_BY && (!cheapest || asking < cheapest)) verdict = 'under';
    else if (score >= STALE_AT) verdict = 'stale';
    else if (score >= WATCH_AT) verdict = 'watch';
    else verdict = 'ok';
    return {
        asking, recommended, confidence: rec.confidence, count: rec.steps.count, place: cheaper + 1, of: n + 1, cheapest,
        clock, premium, score, verdict, expiring: clock.left > 0 && clock.left < EXPIRING_S,
    };
}

// The new price of an assessed listing under a rule (spec 3.8), 0 for no price. Suggested on the Trades Desk keeps a
// listing in line with the market (Healthy, or a Watch already at or under its suggestion) and raises an underpriced
// one to Recommended; Cut mine by % moves the listing's own price. release: what Quick release pays for the animal,
// when the Sales Desk has checked it since storage was last read (Quick release ×).
export function newPrice(rule, r, a, listings, release) {
    if (rule.kind === 'suggested') {
        if (a.verdict === 'nodata') return 0;
        if (a.verdict === 'ok') return a.asking;
        if (a.verdict === 'under') return a.recommended;
        const s = suggested(r.animal, listings);
        return a.verdict === 'watch' && s >= a.asking ? a.asking : s;
    }
    return priceBy(rule, r.animal, listings, { own: a.asking, release });
}

// Reprice N: the ticked listings with a new price that differs from their asking price. A new price of 0 is no price:
// the listing stays on the market as it is, never taken off (spec 3.8). One at its own price isn't taken off either:
// it would go back unchanged. rows: [{ row, a, next }]
export function planReprice(rows) {
    const ready = rows.filter(x => x.next > 0 && x.next !== x.a.asking);
    const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
    return {
        ready,
        noPrice: rows.filter(x => !(x.next > 0)).length,
        same: rows.filter(x => x.next > 0 && x.next === x.a.asking).length,
        before: sum(ready, x => x.a.asking),
        after: sum(ready, x => x.next),
    };
}

// The left column: each species with its listings, stale, watch and expiring counts, most listings first.
export function speciesCounts(rows) {
    const m = new Map();
    for (const x of rows) {
        let c = m.get(x.row.species);
        if (!c) m.set(x.row.species, c = { species: x.row.species, listed: 0, stale: 0, watch: 0, expiring: 0 });
        c.listed += 1;
        if (x.a.verdict === 'stale') c.stale += 1;
        if (x.a.verdict === 'watch') c.watch += 1;
        if (x.a.expiring) c.expiring += 1;
    }
    return [...m.values()].sort((p, q) => q.listed - p.listed || String(p.species).localeCompare(String(q.species)));
}

// filters: { species, show (SHOW), expiring (Expiring < 1h only), text (the search: the name holds it, as the Sales
// Desk's, deskrows.js nameMatch) }
export function filterRows(rows, f) {
    const named = nameMatch(f.text);
    return rows.filter(x => (!f.species || x.row.species === f.species)
        && (f.show === 'all' || !SHOW[f.show] || x.a.verdict === f.show)
        && (!f.expiring || x.a.expiring)
        && named(x.row));
}

const ORDER = ['stale', 'watch', 'under', 'ok', 'nodata'];
// most urgent first, then the highest score, then the least time left
export function sortRows(rows) {
    return rows.slice().sort((p, q) => ORDER.indexOf(p.a.verdict) - ORDER.indexOf(q.a.verdict)
        || ((q.a.score ?? -1) - (p.a.score ?? -1)) || (p.a.clock.left - q.a.clock.left));
}

// The unlist job: each listing by its slot and the print of the animal its row shows. slotOf(row), printOf(row)
export function unlistJob(rows, slotOf, printOf) {
    return { items: rows.map(x => ({ key: slotOf(x.row), print: printOf(x.row), rowKey: x.row.key })) };
}

// A listing taken off, as it reads in storage now: the row with its row key, else the one row in storage with its print
// (a key built from a value the listing changed would miss it). null while it still reads as listed, or isn't there:
// BEAST's data layer reads the list on its own pace (Old Man on #26). want: { rowKey, print }
export function foundAgain(want, rows, printOf) {
    const r = rows.find(x => x.key === want.rowKey);
    if (r) return r.timer > 0 ? null : r;
    const same = rows.filter(x => !(x.timer > 0) && printOf(x) === want.print);
    return same.length === 1 ? same[0] : null;
}

// The relist job, after the unlist: each listing taken off, found again (the game hands out slots again when it
// rebuilds the list), at its new price, by its slot now and the print of its row. off: [{ rowKey, print, price }];
// rows: the desk rows now. Those not found are left out and counted
export function relistJob(off, rows, hours, slotOf, printOf) {
    const items = [];
    let missing = 0;
    for (const w of off) {
        const r = w.price > 0 ? foundAgain(w, rows, printOf) : null;
        if (!r) {
            missing += 1;
            continue;
        }
        items.push({ key: slotOf(r), print: printOf(r), price: w.price, hours, rowKey: w.rowKey });
    }
    return { items, missing };
}

// "+12%", "−8%", "±0%", "–" with no Recommended (spec 4.4)
export function vsText(a) {
    if (a.premium == null) return '–';
    const p = Math.round(a.premium * 100);
    return `${p > 0 ? '+' : p < 0 ? '−' : '±'}${Math.abs(p)}%`;
}
