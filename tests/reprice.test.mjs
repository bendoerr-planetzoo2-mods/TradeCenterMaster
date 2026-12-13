// The Trades Desk's listings (reprice.js; spec 4, 3.8; release 1 plan T10): staleness and its verdicts, each rule's
// new price, the plan (a 0 never taken off), the counts, the filters, the unlist and relist jobs.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    assess, clockOf, filterRows, foundAgain, MAX_HOURS, newPrice, planReprice, relistJob, sortRows, spanText, speciesCounts,
    unlistJob, vsText,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/reprice.js';
import { byPlace, doneCount } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskactions.js';
import { nicePrice, recommend, suggested } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricing.js';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';

let n = 0;
// a book entry (pricebook.js readListing's shape)
function entry(over = {}) {
    n += 1;
    return { species: 'Warthog_Common', name: `W${n}`, sex: Sex.female, maturity: Maturity.adult, isShoal: false,
        isExhibit: false, medal: 'silver', colourMorph: undefined, score: 60, price: 1000, key: `k${n}`, ...over };
}
// six comparables, 1,000 to 1,500 CC
const BOOK = [1000, 1100, 1200, 1300, 1400, 1500].map((price, i) => entry({ price, score: 58 + i }));

// a desk row on the market: asking `price`, `left` seconds left
function listing(price, left = 6 * 3600, over = {}) {
    n += 1;
    return {
        key: `row${n}`, context: ['hubAnimalsData', 'animalStorageData', 'list', `animal_${n}`], species: 'Warthog_Common',
        timer: left, values: { name: `L${n}` },
        animal: { id: `a${n}`, name: `L${n}`, species: 'Warthog_Common', sex: Sex.female, maturity: Maturity.adult,
            isShoal: false, isExhibit: false, medal: 'Silver', colourMorph: '', score: 62, price, isCC: true },
        ...over,
    };
}
const REC = recommend(listing(1).animal, BOOK).price;

test('the clock: up and left from a known length; an unknown length never guessed (S36f); spans as text', () => {
    assert.deepEqual(clockOf(3 * 3600, MAX_HOURS), { left: 10800, duration: MAX_HOURS * 3600, up: 9 * 3600, frac: 0.75 });
    assert.equal(clockOf(20 * 3600, MAX_HOURS).duration, 20 * 3600, 'never shorter than what is left');
    assert.deepEqual(clockOf(3 * 3600), { left: 10800, duration: null, up: null, frac: null }, 'a listing made in the game: only its time left');
    assert.equal(spanText(4 * 3600 + 600), '4h 10m');
    assert.equal(spanText(35 * 60), '35m');
    assert.equal(spanText(20), '<1m');
    assert.equal(spanText(0), '0m');
});

test('No data: no Recommended (no comparables) or no asking price', () => {
    const a = assess(listing(1200), []);
    assert.equal(a.verdict, 'nodata');
    assert.equal(a.recommended, 0);
    assert.equal(vsText(a), '–');
    assert.equal(a.of, 1, 'alone in line');
    assert.equal(assess(listing(0), BOOK).verdict, 'nodata');
});

test('Underpriced: 15% or more under Recommended and cheaper than every comparable', () => {
    assert.ok(REC > 1000);
    const a = assess(listing(900), BOOK);
    assert.ok(a.asking < 1000);
    assert.equal(a.verdict, 'under');
    assert.equal(a.place, 1);
    assert.equal(a.of, 7);
});

test('Stale: well over Recommended and up a long while; the same price fresh is only Watch', () => {
    const old = assess(listing(nicePrice(REC * 1.4), 600), BOOK);
    assert.equal(old.verdict, 'stale');
    assert.ok(old.score >= 50);
    assert.equal(old.place, 7, 'dearest of all');
    assert.equal(vsText(old), `+${Math.round((old.asking / REC - 1) * 100)}%`);
    const fresh = assess(listing(nicePrice(REC * 1.4), MAX_HOURS * 3600), BOOK);
    assert.equal(fresh.score, 50, 'pressure 1 at half weight');
    assert.equal(fresh.verdict, 'stale');
    const mid = assess(listing(nicePrice(REC * 1.1), MAX_HOURS * 3600), BOOK);
    assert.equal(mid.verdict, 'watch');
});

test('Healthy: at the cheapest comparable, under Recommended; Expiring under 1 h left', () => {
    const a = assess(listing(1000, 1800), BOOK);
    assert.equal(a.place, 1, 'level with the cheapest: first');
    assert.equal(a.verdict, 'ok');
    assert.equal(a.expiring, true);
    assert.equal(assess(listing(1000, 7200), BOOK).expiring, false);
});

test('the new price per rule; Suggested keeps a healthy listing and raises an underpriced one', () => {
    const at = (price, rule, left) => {
        const r = listing(price, left);
        const a = assess(r, BOOK);
        return { a, p: newPrice(rule, r, a, BOOK) };
    };
    const ok = at(1000, { kind: 'suggested' });
    assert.equal(ok.p, 1000, 'healthy: kept');
    const under = at(900, { kind: 'suggested' });
    assert.equal(under.p, REC, 'underpriced: raised to Recommended');
    const stale = at(nicePrice(REC * 1.4), { kind: 'suggested' }, 600);
    assert.equal(stale.p, suggested(listing(1).animal, BOOK), 'stale: the suggestion');
    assert.equal(at(1200, { kind: 'suggested' }).a.verdict === 'nodata', false);
    const none = listing(1200);
    assert.equal(newPrice({ kind: 'suggested' }, none, assess(none, []), []), 0, 'No data: no price');
    assert.equal(at(2000, { kind: 'cutMine', pct: 10 }).p, 1800, 'Cut mine by 10%');
    assert.equal(at(2000, { kind: 'fixed', price: 5000 }).p, 5000);
    assert.equal(at(2000, { kind: 'recommended', pct: 0 }).p, REC);
    assert.equal(at(2000, { kind: 'cheapest' }).p, 1000);
});

test('the plan: a 0 is never taken off, nor a listing at its own price; totals before and after', () => {
    const rows = [
        { row: { key: 'a' }, a: { asking: 1000 }, next: 900 },
        { row: { key: 'b' }, a: { asking: 1000 }, next: 1000 },
        { row: { key: 'c' }, a: { asking: 1000 }, next: 0 },
        { row: { key: 'd' }, a: { asking: 800 }, next: 1100 },
    ];
    const plan = planReprice(rows);
    assert.deepEqual(plan.ready.map(x => x.row.key), ['a', 'd']);
    assert.equal(plan.same, 1);
    assert.equal(plan.noPrice, 1);
    assert.equal(plan.before, 1800);
    assert.equal(plan.after, 2000);
});

test('the species counts, the filters and the order', () => {
    const rows = [
        { row: { key: 'a', species: 'W' }, a: { verdict: 'stale', expiring: true, score: 70, clock: { left: 100 } } },
        { row: { key: 'b', species: 'W' }, a: { verdict: 'ok', expiring: false, score: 5, clock: { left: 9000 } } },
        { row: { key: 'c', species: 'C' }, a: { verdict: 'watch', expiring: false, score: 30, clock: { left: 9000 } } },
    ];
    assert.deepEqual(speciesCounts(rows), [
        { species: 'W', listed: 2, stale: 1, watch: 0, expiring: 1 },
        { species: 'C', listed: 1, stale: 0, watch: 1, expiring: 0 },
    ]);
    assert.deepEqual(filterRows(rows, { show: 'all' }).length, 3);
    assert.deepEqual(filterRows(rows, { show: 'stale' }).map(x => x.row.key), ['a']);
    assert.deepEqual(filterRows(rows, { show: 'all', expiring: true }).map(x => x.row.key), ['a']);
    assert.deepEqual(filterRows(rows, { show: 'all', species: 'C' }).map(x => x.row.key), ['c']);
    assert.deepEqual(sortRows(rows).map(x => x.row.key), ['a', 'c', 'b']);
});

test("the jobs: unlist by slot and the row's print; relist found again by row key, else by print, once back in storage", () => {
    const slotOf = r => r.context.at(-1);
    const printOf = r => `p-${r.values.name}`;
    const a = listing(1000);
    const b = listing(1000);
    const off = unlistJob([{ row: a }, { row: b }], slotOf, printOf);
    assert.deepEqual(off.items, [
        { key: slotOf(a), print: printOf(a), rowKey: a.key }, { key: slotOf(b), print: printOf(b), rowKey: b.key },
    ]);
    // back in storage: a at another slot; b's row key changed but its print is the same; c still listed; d gone
    const aNow = { ...a, timer: 0, context: ['hubAnimalsData', 'animalStorageData', 'list', 'animal_900'] };
    const bNow = { ...b, key: 'b-new', timer: 0, context: ['hubAnimalsData', 'animalStorageData', 'list', 'animal_901'] };
    const c = listing(1000);
    const want = [
        { rowKey: a.key, print: printOf(a), price: 900 }, { rowKey: b.key, print: printOf(b), price: 800 },
        { rowKey: c.key, print: printOf(c), price: 700 }, { rowKey: 'gone', print: 'p-gone', price: 600 },
    ];
    assert.equal(foundAgain(want[0], [aNow, bNow, c], printOf), aNow);
    assert.equal(foundAgain(want[1], [aNow, bNow, c], printOf), bNow, 'by its print');
    assert.equal(foundAgain(want[2], [aNow, bNow, c], printOf), null, 'still reads as listed');
    assert.equal(foundAgain(want[1], [aNow, bNow, { ...bNow, key: 'twin' }], printOf), null, 'two rows with its print: neither');
    const job = relistJob(want, [aNow, bNow, c], 'default', slotOf, printOf);
    assert.deepEqual(job.items, [
        { key: 'animal_900', print: printOf(a), price: 900, hours: 'default', rowKey: a.key },
        { key: 'animal_901', print: printOf(b), price: 800, hours: 'default', rowKey: b.key },
    ]);
    assert.equal(job.missing, 2);
});

test("a run's results by their place; done counts neither pending nor working", () => {
    const results = [{ key: 'animal_9', status: 'unlisted' }, { key: 'animal_2', status: 'pending' }, { key: 'animal_3', status: 'working' }];
    assert.deepEqual(byPlace(['ra', 'rb', 'rc'], results).map(([k, r]) => [k, r.status]), [['ra', 'unlisted'], ['rb', 'pending'], ['rc', 'working']]);
    assert.equal(doneCount(results), 1);
    assert.equal(doneCount(undefined), 0);
});

test('time up with a known length: a fresh 6 h listing is fresh, not half-way (BEAST S27 a)', () => {
    assert.equal(clockOf(6 * 3600 - 5, 6).frac < 0.001, true);
    assert.equal(clockOf(6 * 3600 - 5).frac, null, 'unknown: not guessed');
    const r = listing(nicePrice(REC * 1.4), 6 * 3600 - 5);
    assert.equal(assess(r, BOOK, 6).score, 50, 'pressure 1 at half weight');
    assert.equal(assess(r, BOOK).score, 50, 'length not known: time up counted as none, never the old 12 h guess (75)');
});
