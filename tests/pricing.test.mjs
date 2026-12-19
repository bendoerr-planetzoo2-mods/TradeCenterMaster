// Prices (spec 3.8-3.10): node --test tests/pricing.test.mjs
// With PZ2QOL set to a PZ2QoL fork checkout at d9e56bf, the default price is compared with
// PZ2QoL's desk price on books where every group holds 6 or more.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    cheapest, comparables, confidenceOf, DEFAULT_RULE, fitToScore, median, MIN_COMPARABLES, morphOf,
    nicePrice, priceBy, recommend, suggested, usualMorph, withinLimits,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricing.js';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { listingKey } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';
import { parity } from './parity.mjs';

const F = Sex.female;
const M = Sex.male;
const ADULT = Maturity.adult;
const INFANT = Maturity.infant;

let n = 0;
// a book entry (pricebook.js readListing's shape)
function entry(over = {}) {
    n += 1;
    const e = { species: 'Warthog_Common', name: `W${n}`, sex: F, maturity: ADULT,
        isShoal: false, isExhibit: false, medal: 'silver', colourMorph: undefined, score: 60, price: 1000, ...over };
    e.key = e.key || `k${n}`;
    return e;
}
// count entries of one kind, prices and scores spread
function entries(count, over = {}, price = 1000, score = 60) {
    return Array.from({ length: count }, (_, i) => entry({ price: price + i * 20, score: score + i * 2, ...over }));
}
// an animal to price (readAnimal's shape)
function animal(over = {}) {
    return { id: 'storage_1', species: 'Warthog_Common', sex: F, maturity: ADULT, isShoal: false, isExhibit: false,
        medal: 'Silver', colourMorph: '', score: 64, price: undefined, ...over };
}

test('nicePrice: steps of 5, 10 and 50; never under a step; 0 stays 0', () => {
    assert.equal(nicePrice(123), 125);
    assert.equal(nicePrice(2), 5);
    assert.equal(nicePrice(1234), 1230);
    assert.equal(nicePrice(4996), 5000);
    assert.equal(nicePrice(7520), 7500);
    assert.equal(nicePrice(0), 0);
    assert.equal(nicePrice(-3), 0);
});

test('withinLimits: the game\'s min and max when known; 0 stays 0', () => {
    assert.equal(withinLimits(900, { min: 1000 }), 1000);
    assert.equal(withinLimits(9000, { max: 5000 }), 5000);
    assert.equal(withinLimits(900, {}), 900);
    assert.equal(withinLimits(0, { min: 1000 }), 0);
});

test('median', () => {
    assert.equal(median([3, 1, 2]), 2);
    assert.equal(median([4, 1, 3, 2]), 2.5);
    assert.equal(median([]), null);
});

test('colour morphs: the usual label and normal words are normal; a token or another label is a morph', () => {
    const list = [...entries(5, { colourMorph: 'Common' }), entry({ colourMorph: 'Albino' })];
    assert.equal(usualMorph(list), 'Common');
    assert.equal(morphOf({ colourMorph: 'Common' }, 'Common'), '');
    assert.equal(morphOf({ colourMorph: 'Normal' }), '');
    assert.equal(morphOf({ colourMorph: '' }), '');
    assert.equal(morphOf({ colourMorph: 'Albino' }, 'Common'), 'Albino');
    assert.equal(morphOf({ colourMorph: '[Warthog_Variation_ColourMorph1]' }, '[Warthog_Variation_ColourMorph1]'), '[Warthog_Variation_ColourMorph1]', 'a token is a morph');
    assert.equal(usualMorph(entries(2, { colourMorph: 'Common' })), '', 'fewer than 3 is no usual label');
    // the game's labels: every one but a colourmorph is the usual coat, its shades and a sex's coat too, the usual or not
    for (const coat of ['[Lion_African_Variation_Male]', '[Lion_African_Variation_Female_Value333]', '[Warthog_Common_Variation_Default_Value666]']) {
        assert.equal(morphOf({ colourMorph: coat }, ''), '', coat);
    }
    assert.equal(morphOf({ colourMorph: '[Wolf_Grey_Variation_ColourMorph0_Value000]' }, ''), '[Wolf_Grey_Variation_ColourMorph0_Value000]');
});

test('comparables: 6 of the medal in the same sex and age group first', () => {
    const book = [...entries(6), ...entries(6, { sex: M })];
    const c = comparables(animal(), book);
    assert.equal(c.tier, 1);
    assert.equal(c.medalMode, 'same');
    assert.equal(c.list.length, 6);
});

test('comparables: widen to the age group, then the species, before scaling', () => {
    const tier2 = comparables(animal(), [...entries(4), ...entries(3, { sex: M })]);
    assert.equal(tier2.tier, 2);
    assert.equal(tier2.list.length, 7);
    const tier3 = comparables(animal(), [...entries(3), ...entries(3, { maturity: INFANT, sex: M })]);
    assert.equal(tier3.tier, 3);
    assert.equal(tier3.medalMode, 'same');
});

test('comparables: fill to 6 from the nearest medals, scaled by the observed ratio', () => {
    const book = [...entries(3, { medal: 'silver' }, 1600), ...entries(3, { medal: 'bronze' }, 1000)];
    const c = comparables(animal(), book);
    assert.equal(c.medalMode, 'scaled');
    assert.equal(c.list.length, 6);
    assert.equal(c.guessed, false);
    const scaled = c.list.filter(l => l.rawPrice !== undefined);
    assert.equal(scaled.length, 3);
    assert.ok(Math.abs(scaled[0].price / scaled[0].rawPrice - median([1600, 1620, 1640]) / median([1000, 1020, 1040])) < 1e-9);
});

test('comparables: a medal step the book doesn\'t know is guessed', () => {
    const book = [...entries(5, { medal: 'silver' }), entry({ medal: 'gold', price: 3000 })];
    const c = comparables(animal(), book);
    assert.equal(c.medalMode, 'scaled');
    assert.equal(c.guessed, true);
});

test('comparables never cross the filters: species, shoal, the player\'s own, the animal itself', () => {
    // a listed animal priced: the animal itself is the listing its key matches
    const me = animal({ name: 'Me', price: 900, genes: {} });
    const book = [
        ...entries(6, { species: 'Meerkat' }),
        ...entries(6, { isShoal: true, medal: undefined }),
        ...entries(6, { isOwn: true }),
        entry({ key: listingKey(me) }),
        ...entries(2),
    ];
    const c = comparables(me, book);
    assert.equal(c.list.length, 2);
    assert.ok(c.list.every(l => !l.isOwn && l.key !== listingKey(me) && !l.isShoal && l.species === 'Warthog_Common'));
});

test('a Market row has no ID: a listing never drops out because its place on its page equals the animal id (S26e)', () => {
    // a Market row's id is its place on its page, 0 to 11 on every page; an animal in storage has an id too
    const me = animal({ id: '1' });
    const book = entries(8, { listingId: '1' });
    assert.equal(comparables(me, book).list.length, 8);
});

test('a lion\'s male and female coats are both the usual coat: each prices from the other\'s listings, not as a morph', () => {
    const book = [...entries(4, { colourMorph: '[Lion_African_Variation_Male]' }), ...entries(4, { colourMorph: '[Lion_African_Variation_Female]' })];
    const c = comparables(animal({ colourMorph: '[Lion_African_Variation_Male]' }), book);
    assert.deepEqual([c.morphMode, c.list.length], ['normal', 8], 'all eight listings, both coats, as normal animals');
});

test('comparables: a normal animal ignores colour-morph listings; a morph uses its own, any morph, or scaled normal ones', () => {
    const normalBook = [...entries(6), ...entries(6, { colourMorph: 'Albino', price: 4000 })];
    assert.ok(comparables(animal(), normalBook).list.every(l => !l.colourMorph));
    const albino = animal({ colourMorph: 'Albino' });
    assert.equal(comparables(albino, normalBook).morphMode, 'same');
    const mixed = [...entries(6), ...entries(3, { colourMorph: 'Albino' }), ...entries(3, { colourMorph: 'Melanistic' })];
    assert.equal(comparables(albino, mixed).morphMode, 'any morph');
    const few = [...entries(6), entry({ colourMorph: 'Albino', price: 2000 })];
    const s = comparables(albino, few);
    assert.equal(s.morphMode, 'scaled');
    assert.equal(s.guessed, true, 'no premium observed: the guess');
    assert.ok(s.list.every(l => l.price === l.rawPrice * 2));
});

test('the trap case: 7 listings in the species, but only 4 normal ones, give 0 for a normal animal', () => {
    const book = [...entries(4), ...entries(3, { colourMorph: 'Albino' })];
    const r = recommend(animal(), book);
    assert.equal(r.price, 0);
    assert.equal(r.confidence, 'none');
    assert.equal(r.comps.list.length, 4);
    assert.equal(priceBy(DEFAULT_RULE, animal(), book), 0);
    assert.equal(suggested(animal(), book), 0);
});

test('Recommended: the median fitted to gene score, then rounded', () => {
    // price = 500 + 10 x score: the fit finds it
    const book = [50, 55, 60, 65, 70, 75].map(s => entry({ score: s, price: 500 + 10 * s }));
    const r = recommend(animal({ score: 64 }), book);
    assert.equal(r.steps.method, 'fit');
    assert.equal(r.price, nicePrice(500 + 10 * 64));
    assert.equal(r.confidence, 'high');
});

test('Recommended: the median, gene-adjusted, when no fit; the median when the animal has no score', () => {
    const flat = entries(6, { score: 60 }, 1000).map((e, i) => ({ ...e, score: 60, price: 1000 + i }));
    assert.equal(recommend(animal({ score: 70 }), flat).steps.method, 'median, gene-adjusted');
    assert.equal(recommend(animal({ score: null }), flat).steps.method, 'median');
});

test('Recommended stays within 0.75 x the cheapest and 1.25 x the dearest', () => {
    // price = 50 x score - 1500: 1,000 to 2,250 over scores 50 to 75
    const book = [50, 55, 60, 65, 70, 75].map(s => entry({ score: s, price: 50 * s - 1500 }));
    const high = recommend(animal({ score: 100 }), book);
    assert.equal(high.steps.fitted, 3500);
    assert.equal(high.market, 2250 * 1.25);
    const low = recommend(animal({ score: 0 }), book);
    assert.equal(low.market, 1000 * 0.75);
});

test('Recommended holds to the game\'s limits', () => {
    const book = entries(6);
    assert.equal(recommend(animal(), book, { max: 900 }).price, 900);
    assert.equal(recommend(animal(), book, { min: 5000 }).price, 5000);
});

test('confidence: High close to the animal, Medium from the species, Low with a guessed step, None under 6', () => {
    assert.equal(recommend(animal(), entries(6)).confidence, 'high');
    assert.equal(recommend(animal(), [...entries(3, { sex: M }), ...entries(3)]).confidence, 'high', 'tier 2');
    assert.equal(recommend(animal(), [...entries(3), ...entries(3, { maturity: INFANT })]).confidence, 'medium');
    assert.equal(recommend(animal(), [...entries(5), entry({ medal: 'gold' })]).confidence, 'low');
    assert.equal(recommend(animal(), entries(5)).confidence, 'none');
    assert.equal(confidenceOf({ list: [1, 2, 3, 4, 5, 6], tier: 1, medalMode: 'scaled', guessed: false }), 'medium');
});

test('the rules: Recommended ±%; the default is Recommended -3%', () => {
    const book = entries(6);
    const r = recommend(animal(), book).price;
    assert.equal(priceBy({ kind: 'recommended', pct: 0 }, animal(), book), r);
    assert.equal(priceBy({ kind: 'recommended', pct: 10 }, animal(), book), nicePrice(r * 1.1));
    assert.equal(priceBy(DEFAULT_RULE, animal(), book), nicePrice(r * 0.97));
});

test('Suggested: 2% under the cheapest, never above Recommended, never under 85% of it', () => {
    const book = entries(6, {}, 1000);
    const r = recommend(animal(), book).price;
    const s = suggested(animal(), book);
    assert.ok(s <= r && s >= nicePrice(r * 0.85) - 10, `${s} against ${r}`);
    const cheapOne = [...entries(6, {}, 2000), entry({ price: 500 })];
    const r2 = recommend(animal(), cheapOne).price;
    assert.equal(suggested(animal(), cheapOne), nicePrice(r2 * 0.85), 'the floor');
    const dear = entries(6, { score: 60 }, 3000).map(e => ({ ...e, score: 60 }));
    assert.ok(suggested(animal({ score: 30 }), dear) <= recommend(animal({ score: 30 }), dear).price, 'the cap');
});

test('Cheapest ±%, Fixed, Cut mine by %', () => {
    const book = entries(6, {}, 1000);
    assert.equal(cheapest(animal(), book), 1000);
    assert.equal(priceBy({ kind: 'cheapest' }, animal(), book), 1000);
    assert.equal(priceBy({ kind: 'cheapest', pct: 0 }, animal(), book), 1000, '±0%: matches it');
    assert.equal(priceBy({ kind: 'cheapest', pct: -10 }, animal(), book), 900);
    assert.equal(priceBy({ kind: 'cheapest', pct: 20 }, animal(), book), 1200);
    assert.equal(priceBy({ kind: 'cheapest', pct: 100 }, animal(), book), 2000, 'twice it');
    assert.equal(priceBy({ kind: 'fixed', price: 777 }, animal(), book), 777);
    assert.equal(priceBy({ kind: 'fixed', price: 777 }, animal(), book, { limits: { min: 800 } }), 800);
    assert.equal(priceBy({ kind: 'fixed', price: 0 }, animal(), book), 0);
    assert.equal(priceBy({ kind: 'cutMine', pct: 5 }, animal(), book, { own: 2000 }), 1900);
    assert.equal(priceBy({ kind: 'cutMine', pct: 5 }, animal(), book), 0, 'a new listing has no price of its own');
});

test('Place in line %: that far up the comparables\' prices, 0% the cheapest, 50% the median, 100% the dearest', () => {
    const book = [9000, 1400, 1000, 3000, 1200, 2000].flatMap((price, i) => entries(1, {}, price).map(e => Object.assign({}, e, { key: `p${i}` })));
    const at = pct => priceBy({ kind: 'place', pct }, animal(), book);
    assert.deepEqual([at(0), at(20), at(50), at(100)], [1000, 1200, 1700, 9000]);
    assert.equal(at(0), priceBy({ kind: 'cheapest' }, animal(), book), '0%: the cheapest');
    assert.equal(at(10), 1100, 'between the two nearest');
    assert.equal(at(150), 9000, 'held to 100%');
    assert.equal(priceBy({ kind: 'place', pct: 50 }, animal(), book, { limits: { max: 1500 } }), 1500, 'the game\'s limits still apply');
    assert.equal(priceBy({ kind: 'place', pct: 50 }, animal(), []), 0, 'no listings: no price');
});

test('Quick release ×: what releasing it pays, so many times; no price till a check knows that', () => {
    const book = entries(6, {}, 1000);
    assert.equal(priceBy({ kind: 'release', times: 10 }, animal(), book, { release: 128 }), 1280);
    assert.equal(priceBy({ kind: 'release', times: 10 }, animal(), [], { release: 128 }), 1280, 'no market needed');
    assert.equal(priceBy({ kind: 'release', times: 10 }, animal(), book), 0, 'not checked');
    assert.equal(priceBy({ kind: 'release', times: 10 }, animal(), book, { limits: { min: 2000 } }), 0, 'not checked: no price, not the game\'s lowest');
    assert.equal(priceBy({ kind: 'release', times: 10 }, animal(), book, { release: 128, limits: { min: 2000 } }), 2000);
    assert.equal(priceBy({ kind: 'cheapest' }, animal(), []), 0);
});

test('fitToScore: the slope is never negative; too few points give none', () => {
    assert.equal(fitToScore(entries(3)), null);
    const falling = [50, 55, 60, 65, 70].map(s => entry({ score: s, price: 2000 - 10 * s }));
    assert.equal(fitToScore(falling).slope, 0);
    assert.equal(MIN_COMPARABLES, 6);
});

// PZ2QoL's desk price on the same books (spec 3.9: TCM's default keeps about today's prices).
function parityBooks() {
    const book = [
        ...[40, 45, 50, 55, 60, 65, 70, 75].map((s, i) => entry({ score: s, price: 1000 + 18 * s + (i % 3) * 25 })),
        ...[35, 42, 48, 53, 61, 66, 72].map((s, i) => entry({ sex: M, medal: 'bronze', score: s, price: 600 + 9 * s + (i % 2) * 40 })),
        ...[50, 56, 62, 68, 74, 80].map(s => entry({ maturity: INFANT, medal: 'gold', score: s, price: 3000 + 30 * s })),
    ];
    const animals = [
        animal({ score: 58 }),
        animal({ sex: M, medal: 'Bronze', score: 50 }),
        animal({ maturity: INFANT, medal: 'Gold', score: 71 }),
        animal({ score: 90 }),
    ];
    return { book, animals };
}
const REF = parity('PZ2QOL', 'mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol', 'd9e56bf', parityBooks().animals.length);
test('parity: the default price is within one rounding step of PZ2QoL\'s desk price at d9e56bf', { skip: REF.skip }, async t => {
    const head = REF.check(assert);
    const ref = await REF.load('pricing.js');
    const { book, animals } = parityBooks();
    const theirBook = book.map(l => ({ id: l.key, species: l.species, gender: l.sex, maturity: l.maturity, isShoal: l.isShoal,
        isExhibit: l.isExhibit, score: l.score, medal: l.medal, colormorph: l.colourMorph, price: l.price, isCC: true, source: 'market' }));
    for (const a of animals) {
        const g = a.score / 100;
        const theirs = ref.recommendPrice({ id: a.id, species: a.species, gender: a.sex, maturity: a.maturity, isShoal: a.isShoal,
            isExhibit: a.isExhibit, medal: a.medal, colormorph: a.colourMorph,
            genes: { size: g, longevity: g, fertility: g, immunity: g } }, theirBook, {}, { offset: 0 }).price;
        const ours = priceBy(DEFAULT_RULE, a, book);
        // TCM rounds twice (Recommended, then Recommended -3%: spec 3.8), PZ2QoL once (its fitted
        // price x 0.97), so the step that bounds the gap is Recommended's
        const r = recommend(a, book).price;
        const step = r < 500 ? 5 : r < 5000 ? 10 : 50;
        assert.ok(Math.abs(ours - theirs) <= step, `${JSON.stringify({ sex: a.sex, medal: a.medal, score: a.score })}: ${ours} against ${theirs}`);
    }
    t.diagnostic(`parity: ${animals.length} of ${animals.length} compared against PZ2QoL ${head}`);
});
