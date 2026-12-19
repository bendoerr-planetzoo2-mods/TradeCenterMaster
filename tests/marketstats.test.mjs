// Market Insights' numbers (marketstats.js; spec 6.2-6.4; release 1 plan T11) on a fixed book whose answers can be
// worked out by hand: Prices by group, What lists for more, the typical price, the price steps, every price and its
// place in line, the confidence, a listing against the curve, the species column.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    axisValue, BARGAIN_PCT, bargainOf, CHART_GROUPS, LISTING_CAP, boldEm, confidenceDrivers, everyPrice, fitName, fitNameEm, inGroup, MEDAL_EDGES,
    BAND_MIN, medalScore, morphShort, priceGroups, priceLine, listsForMore, LISTS_MIN, speciesList, STEP_MIN, STEPS_MAX, typicalPrices,
    paneTips, placeOf, placeTip, priceSteps, quantile, ruleText, speciesRows, STAT_TIPS, statsOf, timesOf, vsCurve,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/marketstats.js';
import { comparables, priceBy, recommend } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricing.js';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { createPriceBook, listingKey } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';

let n = 0;
function entry(medal, sex, price, score) {
    n += 1;
    // its four genes all at its score, so its medal score (marketstats.js medalScore) is its score
    const g = score / 100;
    const e = { species: 'Warthog_Common', name: `W${n}`, sex, maturity: Maturity.adult, isShoal: false, isExhibit: false,
        medal, colourMorph: undefined, genes: { size: g, longevity: g, fertility: g, immunity: g }, score, price };
    // the key a refresh gives it (pricebook.js readListing: a CC listing)
    return { key: listingKey({ ...e, isCC: true }), ...e };
}
// gold and silver females, prices 100 a gene point; bronze males
const GOLD = [0, 1, 2, 3, 4, 5].map(i => entry('gold', Sex.female, 3000 + 100 * i, 80 + i));
const SILVER = [0, 1, 2, 3, 4, 5].map(i => entry('silver', Sex.female, 1500 + 100 * i, 60 + i));
const BRONZE = [0, 1, 2, 3].map(i => entry('bronze', Sex.male, 800 + 100 * i, 40 + i));
const BOOK = [...GOLD, ...SILVER, ...BRONZE];
const ANIMAL = { id: 'storage_1', species: 'Warthog_Common', name: 'Ayo', sex: Sex.female, maturity: Maturity.adult, isShoal: false,
    isExhibit: false, medal: 'Silver', colourMorph: '', genes: {}, score: 62 };

test('quantiles and one segment\'s row', () => {
    assert.equal(quantile([1, 2, 3, 4], 0.25), 1.75);
    assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
    assert.equal(quantile([], 0.5), null);
    assert.deepEqual(statsOf(BRONZE), { count: 4, min: 800, p25: 875, median: 950, avg: 950, p75: 1025, max: 1100, score: 41.5 });
    assert.deepEqual(statsOf([]), { count: 0 });
});

// UI list item 92: Prices by group, the table's rows in their groups: All and Yours, then Sex and age, Medal, Colour
// morph; a group without listings left out
test('Prices by group: All and Yours, then Sex and age, Medal and Colour morph in their groups, each row with its icon\'s facts (UI list item 92)', () => {
    const groups = priceGroups(BOOK, [{ price: 2000, score: 70 }, { price: 0, score: 50 }, { price: 3000, score: 72 }]);
    assert.deepEqual(groups.map(g => g.title), [null, 'Sex and age', 'Medal'], 'no colour morph listed: no Colour morph group');
    assert.deepEqual(groups.map(g => g.rows.map(r => [r.label, r.count])), [
        [['All', 16], ['Yours', 2]], [['Female adult', 12], ['Male adult', 4]], [['Gold', 6], ['Silver', 6], ['Bronze', 4]],
    ]);
    const [all, yours] = groups[0].rows;
    assert.equal(all.median, 1850, 'the 8th and 9th of 16: 1,800 and 1,900');
    assert.deepEqual([yours.key, yours.median, yours.score], ['yours', 2500, 71], 'your own listings, an unpriced one left out');
    assert.deepEqual(groups[1].rows.map(r => r.sex), [Sex.female, Sex.male], 'the sex for its badge');
    assert.deepEqual(groups[2].rows.map(r => r.medal), ['gold', 'silver', 'bronze'], 'the medal for its coin');
    assert.equal(groups[2].rows[0].score, 82.5);
    assert.deepEqual(priceGroups(BOOK)[0].rows[1], { key: 'yours', label: 'Yours', count: 0 }, 'none yours: a row with no figures');
    // a colour morph: its own row, then the usual coat's
    const coats = [...BOOK, { ...GOLD[0], key: 'm1', colourMorph: '[King_Morph]', price: 9000 }, { ...GOLD[1], key: 'm2', colourMorph: '[King_Morph]', price: 8000 }];
    const morph = priceGroups(coats).find(g => g.title === 'Colour morph');
    assert.deepEqual(morph.rows.map(r => [r.label, r.morph, r.count, r.median]), [['[King_Morph]', '[King_Morph]', 2, 8500], ['Normal coat', '', 16, 1850]],
        'then Normal coat, the usual coat, the base What lists for more sets the morphs against (S33i)');
    assert.deepEqual(priceGroups([]).map(g => g.rows.map(r => r.count)), [[0, 0]], 'no listings: All and Yours only');
});

test('a colour morph\'s short name: before the colon of the game\'s "<name>: <coat>", else the whole name (UI list item 92)', () => {
    assert.equal(morphShort('King springbok: White pied coat with dark flank markings'), 'King springbok');
    assert.equal(morphShort('Melanistic: Black fur coat'), 'Melanistic');
    assert.equal(morphShort('White fur coat with grey mottling'), 'White fur coat with grey mottling');
    assert.equal(morphShort(null), '');
});

// S33i: the game draws no "…" for text-overflow, so What lists for more's long morph names stopped mid-letter
test('a name cut to its column: at a word with "…" where that leaves two thirds of it, else mid-word; short names whole (S33i)', () => {
    // Grey Wolf's morphs at What lists for more's 27 characters
    assert.equal(fitName('White fur coat with black mottling', 27), 'White fur coat with black…');
    assert.equal(fitName('Red-brown fur coat with black mottling', 27), 'Red-brown fur coat with…');
    assert.equal(fitName('Red fur coat with grey mottling', 27), 'Red fur coat with grey…');
    assert.equal(fitName('Melanistic', 27), 'Melanistic');
    assert.equal(fitName('White fur coat with light grey', 30), 'White fur coat with light grey', 'exactly its room: whole');
    assert.ok(['White fur coat with black mottling', 'Red-brown fur coat with black mottling'].every(n => fitName(n, 27).length <= 27));
    // no space late enough: cut mid-word, never a stray space or dash before the "…"
    assert.equal(fitName('Pinkfurcoatwithnospaces', 10), 'Pinkfurco…');
    assert.equal(fitName('Spotted - pale coat with dark rosettes', 12), 'Spotted…');
    assert.equal(fitName(null, 10), '');
    assert.equal(fitName('No limit given', undefined), 'No limit given');
});

// S35b: the species list's names cut to a width in ems of the game's bold font (Noto Sans Bold), not a count of letters
test('a name cut to its width in the game\'s bold font: whole when it fits, else at a word or mid-word with "…" (S35b)', () => {
    // Noto Sans Bold's advances: "Thomson's Gazelle" is 9.241em, "–" 0.5em, the figures 0.572em
    assert.equal(boldEm('Thomson\'s Gazelle'), 9.241);
    assert.equal(boldEm('888'), 1.716);
    assert.equal(boldEm('–'), 0.5);
    assert.equal(boldEm('é'), 0.65, 'a character outside the table counts as a wide letter');
    assert.equal(fitNameEm('Thomson\'s Gazelle', 9.3), 'Thomson\'s Gazelle', 'it fits: whole');
    assert.equal(fitNameEm('Thomson\'s Gazelle', 9.241), 'Thomson\'s Gazelle', 'exactly its room: whole');
    for (const n of ['Common Hippopotamus', 'Amazonian Giant Centipede', 'African Savannah Elephant']) {
        const s = fitNameEm(n, 9.3);
        assert.ok(s.endsWith('…') && boldEm(s) <= 9.3, `${n} -> ${s}, ${boldEm(s)}em`);
    }
    assert.equal(fitNameEm('Common Hippopotamus', 9.3), 'Common Hippop…', 'no word late enough: mid-word');
    assert.equal(fitNameEm('Grevy\'s Zebra Grevy\'s Zebra', 9.3), 'Grevy\'s Zebra…', 'a word that leaves two thirds: at the word');
    assert.equal(fitNameEm(null, 9.3), '');
    assert.equal(fitNameEm('No room given', undefined), 'No room given');
});

// UI list item 93: What lists for more, each group against one base row: no step-by-step medals (Gold at 0.33 times
// Silver came from 4 Silver listings near 9,000), no ratio from fewer than 2 listings on either side
test('What lists for more: each medal against No medal, each colour morph against the usual coat, Female against Male; the bars on one scale (UI list item 93)', () => {
    const none = [0, 1, 2].map(i => ({ ...entry('none', Sex.male, 600 + 50 * i, 50), key: `n${i}` }));
    const coats = [{ ...GOLD[0], key: 'k1', colourMorph: '[King_Morph]', price: 9000 }, { ...GOLD[1], key: 'k2', colourMorph: '[King_Morph]', price: 8000 },
        { ...SILVER[0], key: 's1', colourMorph: '[Spotless_Morph]', price: 1000 }];
    const groups = listsForMore([...BOOK, ...none, ...coats]);
    assert.deepEqual(groups.map(g => g.title), ['Medal', 'Colour morph', 'Sex'], 'no juveniles listed: no Age group');
    const medal = groups[0].rows;
    assert.deepEqual(medal.map(r => [r.label, r.count, r.median, r.base]), [
        ['Gold', 8, 3350, false], ['Silver', 7, 1700, false], ['Bronze', 4, 950, false], ['No medal', 3, 650, true],
    ], 'the base last');
    assert.deepEqual(medal.map(r => r.times), [timesOf(3350, 650), timesOf(1700, 650), timesOf(950, 650), null]);
    assert.deepEqual(medal.map(r => r.times), ['5.2', '2.6', '1.5', null]);
    const morph = groups[1].rows;
    assert.deepEqual(morph.map(r => [r.label, r.count, r.median, r.base]), [
        ['[King_Morph]', 2, 8500, false], ['[Spotless_Morph]', 1, 1000, false], ['Normal coat', 19, 1700, true],
    ], 'the dearest morph first, the usual coat the base');
    assert.deepEqual(morph.map(r => r.times), ['5.0', null, null], `one listing: no ratio (LISTS_MIN ${LISTS_MIN})`);
    const sex = groups[2].rows;
    assert.deepEqual(sex.map(r => [r.label, r.sex, r.count, r.base]), [['Female', Sex.female, 15, false], ['Male', Sex.male, 7, true]]);
    // the bars: each median over the dearest of all the rows, King's 8,500
    const shares = groups.flatMap(g => g.rows.map(r => r.share));
    assert.equal(Math.max(...shares), 1);
    assert.equal(medal[3].share, 650 / 8500);
    assert.equal(LISTS_MIN, 2);
});

test('What lists for more: a group shows when two of its rows have listings; juveniles against adults only when listed; no base, no ratio (UI list item 93)', () => {
    // females of one medal: nothing to compare
    assert.deepEqual(listsForMore(SILVER), []);
    // Gold and Silver but no No medal: the base row stays, empty, and no ratio
    const medal = listsForMore([...GOLD, ...SILVER]).find(g => g.title === 'Medal');
    assert.deepEqual(medal.rows.map(r => [r.label, r.count, r.times]), [['Gold', 6, null], ['Silver', 6, null], ['No medal', 0, null]]);
    assert.equal(medal.rows[2].share, 0, 'an empty base: no bar');
    const young = [0, 1].map(i => ({ ...entry('gold', Sex.female, 500 + 100 * i, 80), key: `j${i}`, maturity: Maturity.infant }));
    const age = listsForMore([...BOOK, ...young]).find(g => g.title === 'Age');
    assert.deepEqual(age.rows.map(r => [r.label, r.stage, r.count, r.base]), [['Juvenile', 'juvenile', 2, false], ['Adult', 'adult', 16, true]]);
    assert.equal(age.rows[0].times, timesOf(550, 1850));
});

// UI list items 90, 96: the chart's typical price, by medal band on the gene score (x the medal score). A band's listings,
// in order across, cut by count into steps of 16 or more, at most 3 to a band, a run of one value never split; a band
// under 4 one faint mark. Steps about 5 points wide of 4 or more zigzagged (S33h)
const at = (medal, x, price, over = {}) => ({ ...entry(medal, Sex.female, price, x), ...over });
const pick = s => [s.band, s.faint, s.from, s.to, s.x, s.count, s.median, s.p25, s.p75];
// a listing whose medal score is x, in quarters: its four genes whole percents adding to 4x
const scored = (x, price) => {
    const base = Math.floor(x);
    const up = Math.round((x - base) * 4);
    const g = [0, 1, 2, 3].map(i => (base + (i < up ? 1 : 0)) / 100);
    return { ...entry('gold', Sex.female, price, x), genes: { size: g[0], longevity: g[1], fertility: g[2], immunity: g[3] } };
};
test('the typical price: each medal band\'s median and middle half; under 32 listings one step (UI list items 90, 96)', () => {
    assert.deepEqual([BAND_MIN, STEP_MIN, STEPS_MAX], [4, 16, 3]);
    // None's band holds the silver (60-65) and bronze (40-43) fixtures by their medal score: 10 listings, one step;
    // Gold's 80-85 one step
    assert.deepEqual(typicalPrices(BOOK, 'score').map(pick), [
        ['none', false, 40, 65, 60.5, 10, 1550, 1025, 1775],
        ['gold', false, 80, 85, 82.5, 6, 3250, 3125, 3375],
    ]);
    assert.deepEqual(typicalPrices(GOLD.slice(0, 3), 'score').map(pick), [['gold', true, 80, 82, 81, 3, 3100, 3050, 3150]], 'under 4: a faint mark');
    // the bands by the medal score, not the listing's medal: 70.75 is Bronze's, 71 Silver's
    const edge = [{ ...at('bronze', 71, 1000), genes: genes(6, 8, 5, 5) }, { ...at('silver', 71, 2000), genes: genes(8, 8, 4, 5) }];
    assert.deepEqual(typicalPrices(edge, 'score').map(s => [s.band, s.faint]), [['bronze', true], ['silver', true]]);
    assert.deepEqual(typicalPrices([], 'score'), []);
    // 31 across Gold: one step; 32: two of 16
    const ramp = n => Array.from({ length: n }, (_, i) => scored(73 + i * 0.25, 1000 + 10 * i));
    assert.deepEqual(typicalPrices(ramp(31), 'score').map(s => s.count), [31]);
    assert.deepEqual(typicalPrices(ramp(32), 'score').map(s => [s.from, s.to, s.count]), [[73, 76.75, 16], [77, 80.75, 16]]);
    // 48: three of 16; 100: still three, by count
    assert.deepEqual(typicalPrices(ramp(48), 'score').map(s => s.count), [16, 16, 16]);
    assert.deepEqual(typicalPrices(ramp(100), 'score').map(s => s.count), [33, 34, 33], 'at most 3 to a band');
});

test('the typical price: a cut never splits listings at one value; a step left thin joins its neighbour (UI list item 96)', () => {
    // 10 at 74, 20 at 75, 2 at 80: the cut at 16 moves past the run of 75 to 30, which leaves 2: they join it
    const list = [...Array(10).fill(74), ...Array(20).fill(75), 80, 80].map((x, i) => at('gold', x, 1000 + 10 * i));
    assert.deepEqual(typicalPrices(list, 'score').map(s => [s.from, s.to, s.count]), [[74, 80, 32]]);
    // 16 at 74 then 16 at 75: the cut falls between them
    const two = [...Array(16).fill(74), ...Array(16).fill(75)].map((x, i) => at('gold', x, 1000 + 10 * i));
    assert.deepEqual(typicalPrices(two, 'score').map(s => [s.from, s.to, s.count]), [[74, 74, 16], [75, 75, 16]]);
});

// S33h's Grey Wolf Gold, read off the owner's screenshot (63 listings under the axis top: medal score, price): its 5-point
// steps read 890, 1,470, 800, 1,925 across 73-98; by count they rise and never turn back
const S33H_GOLD = [[73, 290], [73, 400], [73, 510], [73, 650], [73, 1490], [73, 1950], [73, 2060], [73, 2780], [73.25, 900], [74.75, 500],
    [74.75, 950], [75, 300], [75, 690], [75, 880], [75, 3080], [75.25, 1000], [77, 610], [77, 750], [77, 3080], [77.25, 460], [77.25, 950],
    [77.25, 1450], [78.75, 1930], [79, 950], [79, 3000], [79.25, 260], [79.25, 750], [79.25, 1490], [79.25, 2000], [79.25, 2120], [79.25, 3500],
    [81, 680], [81.25, 790], [81.25, 900], [81.25, 1470], [81.5, 960], [81.5, 1920], [83.25, 340], [83.25, 660], [83.25, 900], [83.25, 2160],
    [83.5, 550], [83.75, 290], [85.5, 400], [85.5, 700], [85.5, 1500], [85.5, 2060], [85.5, 2160], [87.25, 2710], [87.5, 300], [87.5, 460],
    [87.5, 2000], [87.5, 2130], [89.5, 2000], [89.75, 300], [89.75, 440], [89.75, 950], [89.75, 1860], [91.5, 500], [91.75, 2160],
    [93.75, 1990], [93.75, 2900], [98, 2000]];
test('the typical price on S33h\'s Grey Wolf Gold: three steps by count that rise, not four that zigzag (UI list item 96)', () => {
    const steps = typicalPrices(S33H_GOLD.map(([x, p]) => scored(x, p)), 'score');
    assert.deepEqual(steps.map(s => [s.from, s.to, s.count, s.median]), [[73, 77.25, 22, 890], [78.75, 83.5, 20, 955], [83.75, 98, 21, 1860]]);
    const medians = steps.map(s => s.median);
    assert.ok(medians.every((m, i) => i === 0 || m >= medians[i - 1]), 'never down and up again');
    assert.ok(steps.every(s => s.p25 < s.median && s.median <= s.p75), 'each step its middle half (the ribbon)');
});

test('the typical price on a gene: one band across, cut by count, a gene value never split (UI list items 90, 96)', () => {
    const v = (x, n, p) => Array.from({ length: n }, (_, i) => ({ ...entry('gold', Sex.female, p + 10 * i, 80), genes: { size: x / 12, longevity: 0.5 } }));
    // Vitality 7/12 (58) five times, 8/12 (67) twice, 9/12 (75) four times: 11 listings, one step
    assert.deepEqual(typicalPrices([...v(7, 5, 1000), ...v(8, 2, 2000), ...v(9, 4, 3000)], 'size').map(s => [s.band, s.faint, s.from, s.to, s.count]), [[null, false, 58, 75, 11]]);
    // 58 twenty times, 67 twenty times: two steps, cut between the values
    assert.deepEqual(typicalPrices([...v(7, 20, 1000), ...v(8, 20, 2000)], 'size').map(s => [s.band, s.from, s.to, s.count]), [[null, 58, 58, 20], [null, 67, 67, 20]]);
    assert.deepEqual(typicalPrices(v(7, 3, 1000), 'size').map(s => [s.band, s.faint, s.count]), [[null, true, 3]], 'under 4 in all: a faint mark');
});

test('the chart\'s groups: All, Female adult, Male adult, Elderly, by sex and age as the stats table\'s rows (UI list item 90)', () => {
    assert.deepEqual(Object.values(CHART_GROUPS), ['All', 'Female adult', 'Male adult', 'Elderly']);
    const f = { sex: Sex.female, maturity: Maturity.adult };
    const m = { sex: Sex.male, maturity: Maturity.youngAdult };
    const old = { sex: Sex.male, maturity: Maturity.elderly };
    const young = { sex: Sex.female, maturity: Maturity.infant };
    const which = l => Object.keys(CHART_GROUPS).filter(k => inGroup(l, k));
    assert.deepEqual(which(f), ['all', 'femaleAdult']);
    assert.deepEqual(which(m), ['all', 'maleAdult'], 'a young adult is an adult');
    assert.deepEqual(which(old), ['all', 'elderly']);
    assert.deepEqual(which(young), ['all'], 'a juvenile only under All');
});

test('the animal\'s own price line: Recommended\'s fit on its comparables, from the least of their values and its own to the greatest (UI list item 90)', () => {
    // Ayo's comparables: the six Silver female adults, 60-65, 100 CC a point
    assert.deepEqual(priceLine(ANIMAL, BOOK, 'score'), { slope: 100, count: 6, from: { x: 60, y: 1500 }, to: { x: 65, y: 2000 } });
    assert.deepEqual(priceLine({ ...ANIMAL, score: 70 }, BOOK, 'score').to, { x: 70, y: 2500 }, 'out to the animal');
    assert.deepEqual(priceLine(ANIMAL, BOOK, 'size'), { slope: 100, count: 6, from: { x: 60, y: 1500 }, to: { x: 65, y: 2000 } }, 'on Vitality, its comparables\' Vitality');
    assert.equal(priceLine(ANIMAL, SILVER.slice(0, 3), 'score'), null, 'under 4 comparables: no fit, no line');
    assert.equal(priceLine(ANIMAL, SILVER.map(l => ({ ...l, genes: {} })), 'longevity'), null, 'no values on that axis: no line');
    assert.equal(axisValue(GOLD[0], 'size'), 80, 'Vitality shown as the game shows it');
    assert.equal(axisValue({ genes: {} }, 'longevity'), null);
});

// UI list item 86: the game's medal rule, the same for every species (the band survey: 389 Market listings, 57 species,
// none breaking it; the game's files)
const genes = (v, lo, f, i) => ({ size: v / 12, longevity: lo / 12, fertility: f / 6, immunity: i / 6 });
test('the medal score: each gene rounded to a whole percent, the four averaged, against the game\'s edges; null without all four (UI list item 86)', () => {
    assert.deepEqual(MEDAL_EDGES, { bronze: 66.6, silver: 70.9, gold: 73.0 });
    assert.equal(medalScore(genes(8, 8, 4, 4)), 67, '8/12 = 66.67% counts as 67');
    // one exact average, 70.83%, two medals: how each gene rounds decides (the survey's narrow Silver)
    assert.equal(medalScore(genes(6, 8, 5, 5)), 70.75, 'Bronze');
    assert.equal(medalScore(genes(8, 8, 4, 5)), 71, 'Silver');
    assert.equal(medalScore({ size: 1, longevity: 1, fertility: 1, immunity: 1 }), 100);
    assert.equal(medalScore({ size: 0.8, longevity: 0.8, fertility: 0.8 }), null, 'no Immunity');
    assert.equal(medalScore({ size: 0.8, longevity: 0.8, fertility: 0.8, immunity: NaN }), null);
    assert.equal(medalScore({ size: 0.8, longevity: 0.8, fertility: 0.8, immunity: '0.8' }), null);
    assert.equal(medalScore(null), null);
    assert.equal(medalScore(undefined), null);
    // an exhibit animal: Longevity and Fertility averaged, not rounded (the game's code)
    assert.ok(Math.abs(medalScore({ longevity: 9 / 12, fertility: 4 / 6 }, true) - 70.8333333333) < 1e-9);
    assert.equal(medalScore({ size: 0.5, longevity: 0.75 }, true), null, 'no Fertility');
});

test('axisValue on the gene score: the medal score, so a dot sits in its own medal\'s band; else the gene score (UI list item 86)', () => {
    const bronze = { score: 71, genes: genes(6, 8, 5, 5) };
    assert.equal(axisValue(bronze, 'score'), 70.75, 'the gene score\'s 71 is past Silver\'s 70.9; the medal score keeps it in Bronze');
    assert.equal(axisValue(bronze, 'size'), 50, 'a gene as before');
    assert.equal(axisValue({ score: 64, genes: { size: 0.6, longevity: 0.7 } }, 'score'), 64, 'a gene missing: its gene score');
    assert.equal(axisValue({ score: 64 }, 'score'), 64);
    assert.equal(axisValue({ genes: {} }, 'score'), null);
    assert.equal(axisValue({ isShoal: true, score: null, genes: { size: 0, longevity: 0, fertility: 0, immunity: 0 } }, 'score'), null,
        'a shoal has no gene score: off the chart');
    const exhibit = { isExhibit: true, score: 71, genes: { size: 0.9, longevity: 9 / 12, fertility: 4 / 6, immunity: 0.9 } };
    assert.ok(Math.abs(axisValue(exhibit, 'score') - 70.8333333333) < 1e-9, 'an exhibit animal by its own rule');
});

test('the price steps, in 3.9\'s order, then the default\'s', () => {
    const steps = priceSteps(ANIMAL, BOOK, { kind: 'recommended', pct: -3 });
    assert.deepEqual(steps.map(s => [s.label, s.value]), [
        ['Comparables', 6], ['Group', 'Same sex and age'], ['Median', 1750], ['Fitted to genes', 1700],
        ['Allowed range', '1,125 – 2,500'], ['Recommended', 1700], ['Default (Recommended −3%)', 1650],
    ]);
    const held = priceSteps(ANIMAL, BOOK, { kind: 'recommended', pct: -3 }, { min: 100, max: 1600 });
    assert.deepEqual(held.slice(4, 7).map(s => [s.label, s.value]), [['Allowed range', '1,125 – 2,500'], ["Game's limits", '100 – 1,600'], ['Recommended', 1600]],
        'the selected animal: the game’s limits, which hold Recommended (S28a)');
    assert.deepEqual(priceSteps(ANIMAL, [], { kind: 'recommended', pct: -3 }).map(s => [s.label, s.value]), [['Comparables', 0], ['Recommended', 0]],
        'none: nothing else holds a figure (S28a)');
    const thin = priceSteps({ ...ANIMAL, medal: 'Gold', sex: Sex.male }, BRONZE, { kind: 'recommended', pct: -3 });
    assert.equal(thin.at(-1).label, 'Recommended');
    assert.equal(thin.at(-1).value, 0, 'under 6 comparables: no price');
    assert.equal(ruleText({ kind: 'fixed', price: 5000 }), 'Fixed 5000');
    assert.deepEqual(held.map(s => s.key), ['count', 'group', 'median', 'fitted', 'range', 'limits', 'recommended', 'default'],
        'each step named, so the Animal pane shows Recommended and the default once, in Prices (UI list item 78)');
});

test('every price with the place in line it takes; the quick prices from Check storage', () => {
    const rows = everyPrice(ANIMAL, BOOK, { rule: { kind: 'recommended', pct: -3 }, cheapestPct: -5, placePct: 50, releaseTimes: 10, quick: { tradeCash: 3563.05, releaseCC: 185 } });
    assert.deepEqual(rows.map(r => [r.label, r.price, r.place, r.of]), [
        ['Recommended', 1700, 3, 7], ['Suggested', 1470, 1, 7], ['Cheapest −5%', 1430, 1, 7],
        ['Place in line 50%', 1750, 4, 7], ['Quick release 10×', 1850, 5, 7], ['Default', 1650, 3, 7], ['Quick trade pays', 3563.05, null, null], ['Quick release pays', 185, null, null],
    ]);
    assert.deepEqual(rows.map(r => r.key), ['recommended', 'suggested', 'cheapest', 'place', 'release', 'default', 'quickTrade', 'quickRelease']);
    const byDefault = rule => everyPrice(ANIMAL, BOOK, { rule, quick: { releaseCC: 185 } }).find(r => r.key === 'default').price;
    assert.deepEqual([byDefault({ kind: 'release', times: 10 }), byDefault({ kind: 'release', times: 4 })], [1850, 740], 'Default as Quick release × takes what releasing it pays');
    assert.deepEqual(placeOf(1600, { list: [{ price: 1500 }, { price: 1600 }, { price: 1700 }] }), { place: 2, of: 4 });
});

// UI list items 87, 88: a place in line in words; a price as a multiple of what Quick release pays
test('a place in line in words; a price as times what Quick release pays, one decimal under 10 (UI list items 87, 88)', () => {
    assert.equal(placeTip(4, 7), '3 of the 6 listings are cheaper.', 'the place counts the price itself');
    assert.equal(placeTip(2, 7), '1 of the 6 listings is cheaper.');
    assert.equal(placeTip(1, 7), 'None of the 6 listings are cheaper.');
    assert.equal(timesOf(2300, 48), '48', '47.9: whole from 10');
    assert.equal(timesOf(216, 48), '4.5');
    assert.equal(timesOf(480, 48), '10');
    assert.equal(timesOf(478, 48), '10', '9.96 rounds to 10.0: whole');
    assert.equal(timesOf(100, 48), '2.1');
    assert.equal(timesOf(57600, 48), '1,200');
    assert.equal(timesOf(2300, 0), null, 'Quick release pays nothing: no multiple');
    assert.equal(timesOf(2300, null), null, 'not known yet');
    assert.equal(timesOf(0, 48), null);
});

// UI list item 89: the Animal pane's tooltips, one short sentence about this animal with its own numbers, filled in
// from what priced it. The groups as pricing.js comparables builds them
const TIPS = { rule: { kind: 'recommended', pct: -3 }, cheapestPct: -5, name: 'Ayo', species: 'Warthog' };
const other = (medal, sex, maturity, price, score, over = {}) => {
    const e = { ...entry(medal, sex, price, score), maturity, ...over };
    return { ...e, key: listingKey({ ...e, isCC: true }) };
};
test('the tooltips: Ayo\'s own numbers in each Price steps, Prices, Quick actions and Confidence row (UI list item 89)', () => {
    const t = paneTips(ANIMAL, BOOK, TIPS);
    assert.equal(t.count, '6 Warthog listings were used to price Ayo.');
    assert.equal(t.group, '6 Silver female adult listings were enough.');
    assert.equal(t.scaled, '');
    assert.equal(t.median, 'Half of the 6 are listed below 1,750 CC.');
    assert.equal(t.fitted, 'A Warthog with 62% genetics is listed for about 1,700 CC.');
    assert.equal(t.range, 'Recommended stays between 1,125 CC and 2,500 CC: 75% of the cheapest listing and 125% of the dearest.');
    assert.equal(t.limits, '', 'the game\'s limits not known');
    assert.equal(t.recommended, 'The fitted price, rounded and kept inside the allowed range.');
    assert.equal(t.suggested, '2% under the cheapest listing, kept within 15% of Recommended.');
    assert.equal(t.cheapest, '5% under the cheapest listing.');
    assert.equal(paneTips(ANIMAL, BOOK, Object.assign({}, TIPS, { cheapestPct: 20 })).cheapest, '20% over the cheapest listing.');
    assert.equal(paneTips(ANIMAL, BOOK, Object.assign({}, TIPS, { cheapestPct: 0 })).cheapest, 'The same as the cheapest listing.');
    assert.deepEqual([20, 0, -5].map(pct => everyPrice(ANIMAL, BOOK, { cheapestPct: pct }).find(r => r.key === 'cheapest').label), ['Cheapest +20%', 'Cheapest ±0%', 'Cheapest −5%']);
    assert.equal(t.default, 'What List on market uses: Recommended −3%, your default in settings.');
    assert.equal(t.quickTrade, 'The game buys Ayo for this at once.');
    assert.equal(t.quickRelease, 'The game gives you this in CC at once for releasing Ayo.');
    assert.equal(t.level, '6 or more listings close to Ayo: a good price.');
    assert.equal(t.confScaled, 'Ayo\'s own medal and colour morph had enough listings.');
    assert.equal(t.guessed, 'Nothing was guessed.');
    const held = paneTips(ANIMAL, BOOK, { ...TIPS, limits: { min: 100, max: 1600 } });
    assert.equal(held.limits, 'The game won\'t let you list Ayo below 100 CC or above 1,600 CC.');
    assert.equal(held.recommended, 'The fitted price, rounded and kept inside the allowed range and the game\'s limits.');
    // too few
    const few = paneTips(ANIMAL, SILVER.slice(0, 3), TIPS);
    assert.equal(few.count, 'Fewer than 6 Warthog listings like Ayo, so there\'s no price.');
    assert.equal(few.level, 'Fewer than 6 listings, so there\'s no price.');
});

test('the Group tooltip says which listings were used, as comparables picks them: same sex and age, same age, the whole species (UI list item 89)', () => {
    // a Silver male adult: no Silver males, six Silver adults (High)
    const male = paneTips({ ...ANIMAL, sex: Sex.male }, BOOK, TIPS);
    assert.equal(male.group, 'Fewer than 6 Silver male adult listings, so all Silver adult Warthog listings were used.');
    assert.equal(male.level, '6 or more listings close to Ayo: a good price.');
    // a Silver juvenile: no Silver juveniles, the six Silver of the species (Medium)
    const young = paneTips({ ...ANIMAL, maturity: Maturity.infant }, BOOK, TIPS);
    assert.equal(young.group, 'Fewer than 6 Silver juvenile listings, so all Silver Warthog listings were used.');
    assert.equal(young.level, 'Only the whole species, or adjusted prices: a rough guide.');
    // medals unknown: no female adults, six female juveniles
    const unrated = [0, 1, 2, 3, 4, 5].map(i => other(undefined, Sex.female, Maturity.infant, 500 + 10 * i, 50 + i));
    assert.equal(paneTips({ ...ANIMAL, medal: undefined }, unrated, TIPS).group, 'Fewer than 6 female adult listings, so all female Warthog listings were used.');
});

test('the Scaled and Guessed step tooltips name what was adjusted or guessed for this animal (UI list item 89)', () => {
    // a Bronze male adult: four Bronze, so the adults' other medals scaled to Bronze from the book's own ratio
    const bronze = paneTips({ ...ANIMAL, sex: Sex.male, medal: 'Bronze', score: 42 }, BOOK, TIPS);
    assert.equal(bronze.group, 'Fewer than 6 Bronze Warthog listings, so adult listings of other medals were added.');
    assert.equal(bronze.scaled, 'Fewer than 6 Bronze Warthog listings, so other medals\' prices were adjusted to Bronze level.');
    assert.equal(bronze.confScaled, bronze.scaled, 'Confidence\'s Scaled says the same');
    assert.equal(bronze.guessed, 'Nothing was guessed.');
    // a Bronze among Gold only: the book can't compare them, so the standard ratio
    const guess = paneTips({ ...ANIMAL, medal: 'Bronze' }, GOLD, TIPS);
    assert.equal(guess.guessed, 'No listings to compare two medals, so a standard ratio was used.');
    assert.equal(guess.level, 'Part of it is a guess: check the Market yourself.');
    // a colour morph among normal listings only: priced up by the standard morph ratio
    const white = paneTips({ ...ANIMAL, colourMorph: 'White' }, SILVER, TIPS);
    assert.equal(white.scaled, 'Fewer than 6 listings share Ayo\'s colour morph, so normal ones were priced up to match.');
    assert.equal(white.guessed, 'No listings to compare colour morphs with normal ones, so a colour morph was taken as 2× a normal price.');
    // six of another morph
    const black = SILVER.map(l => ({ ...l, colourMorph: 'Black' }));
    assert.equal(paneTips({ ...ANIMAL, colourMorph: 'White' }, [...black, ...GOLD], TIPS).scaled,
        'Fewer than 6 listings share Ayo\'s colour morph, so other colour morphs were used.');
});

test('the Fitted to genes tooltip: the price for this animal\'s genetics, or why the median stands in (UI list item 89)', () => {
    // genetics 60 and 61 only: no pair 3 apart, no trend
    const close = [0, 1, 2, 3, 4, 5].map(i => entry('silver', Sex.female, 1500 + 100 * i, 60 + (i % 2)));
    assert.equal(paneTips(ANIMAL, close, TIPS).fitted, 'The listings\' genetics are too alike for a trend, so the median was moved about 1% per gene point.');
    assert.equal(paneTips({ ...ANIMAL, score: null }, BOOK, TIPS).fitted, 'Ayo has no genetics to fit, so the median is used.');
});

test('the stats table\'s headings in words (UI list item 89)', () => {
    assert.deepEqual(STAT_TIPS, ['Listings', 'Cheapest', 'A quarter are cheaper', 'Half are cheaper', 'Average price', 'Three quarters are cheaper', 'Dearest', 'Average genetics']);
});

test('the confidence and its drivers', () => {
    assert.deepEqual(confidenceDrivers(ANIMAL, BOOK), { level: 'high', count: 6, closeness: 'Same sex and age', scaled: false, guessed: false });
});

test('a market listing against the curve leaves itself out of its comparables', () => {
    const l = SILVER[5];
    assert.ok(!comparables({ ...l, isCC: true }, BOOK).list.some(c => c.key === l.key));
    const without = recommend({ ...l, isCC: true }, BOOK.filter(x => x.key !== l.key)).price;
    assert.equal(vsCurve(l, BOOK), l.price / without - 1, 'as if it weren’t in the book');
    assert.notEqual(vsCurve(l, BOOK), 0, 'with itself among them it would sit on its own curve');
    assert.equal(vsCurve(BRONZE[0], BRONZE), null, 'no Recommended: no figure');
});

test('the species column', () => {
    let t = 1000;
    const book = createPriceBook({ now: () => t });
    book.replace('[Animal_Warthog_Common]', BOOK.map(e => ({ ...e })));
    t = 2000;
    book.replace('[Animal_Cheetah]', [{ ...GOLD[0], key: 'c1', species: 'Cheetah' }]);
    assert.deepEqual(speciesRows(book).map(r => [r.species, r.count, r.median, r.at]),
        [['Warthog_Common', 16, 1850, 1000], ['Cheetah', 1, 3000, 2000]]);
});

test("place in line counts the comparables' own asking prices, not their scaled ones (Old Man on #28); a ratio needs 2 of each (Lilith on #28)", () => {
    assert.deepEqual(placeOf(1600, { list: [{ price: 3000, rawPrice: 1000 }, { price: 1700 }] }), { place: 2, of: 3 });
    const none = [0, 1].map(i => ({ ...entry('none', Sex.female, 500, 50), key: `x${i}` }));
    const medal = listsForMore([GOLD[0], ...SILVER, ...none]).find(g => g.title === 'Medal');
    assert.equal(medal.rows.find(r => r.label === 'Gold').times, null, 'one Gold listing: no ratio');
    assert.equal(medal.rows.find(r => r.label === 'Silver').times, timesOf(1750, 500));
});

test('Bargains (spec 6.5): 30% or more under its own Recommended, itself left out, at Medium or High confidence; the margin under the default price', () => {
    const rule = { kind: 'recommended', pct: -3 };
    const cheap = entry('silver', Sex.female, 1000, 63);
    const fair = entry('silver', Sex.female, 1700, 63);
    const all = [...SILVER, cheap, fair];
    const b = bargainOf(cheap, all, rule);
    assert.equal(BARGAIN_PCT, 30);
    assert.equal(b.recommended, recommend({ ...cheap, isCC: true }, all).price, 'its own Recommended');
    assert.ok(!comparables({ ...cheap, isCC: true }, all).list.some(l => l.key === cheap.key), 'itself not among its comparables');
    assert.equal(b.confidence, 'high');
    assert.equal(b.vs, 1000 / b.recommended - 1);
    assert.ok(b.vs <= -0.3 && b.bargain === true, `${Math.round(b.vs * 100)}%: a bargain`);
    assert.equal(b.price, priceBy(rule, { ...cheap, isCC: true }, all), 'what it would list at under the default price');
    assert.equal(b.margin, b.price - 1000);
    assert.equal(b.marginPct, b.margin / 1000);
    const f = bargainOf(fair, all, rule);
    assert.ok(f.vs > -0.3 && f.bargain === false, 'less than 30% under: not one');
    assert.equal(bargainOf(fair, all, rule, Math.floor(-f.vs * 100)).bargain, true, 'the setting moves the line');
    assert.equal(bargainOf({ ...cheap, isOwn: true }, all, rule).bargain, false, "never the player's own");
    assert.equal(bargainOf(cheap, all, null).margin, null, 'no default price: no margin');
});

test('Bargains: none on a thin market (no Recommended); exactly the setting under counts (floating point)', () => {
    const thin = [...BRONZE, entry('bronze', Sex.male, 300, 42)];
    const t = bargainOf(thin[4], thin, { kind: 'recommended', pct: 0 });
    assert.equal(t.confidence, 'none');
    assert.equal(t.vs, null);
    assert.equal(t.bargain, false);
    const probe = entry('silver', Sex.female, 1, 62);
    const r = recommend({ ...probe, isCC: true }, SILVER).price;
    for (const pct of [10, 25, 30, 35]) {
        const edge = { ...probe, price: r * (1 - pct / 100) };
        assert.equal(bargainOf(edge, [...SILVER, edge], null, pct).bargain, true, `exactly ${pct}% under`);
    }
});

test('Bargains: never on a Low price (a guessed medal step), however cheap', () => {
    const gold = entry('gold', Sex.female, 300, 85);
    const b = bargainOf(gold, [...SILVER, gold], null);
    assert.equal(b.confidence, 'low', 'no gold to compare with: scaled from silver by a guess');
    assert.ok(b.vs <= -0.3);
    assert.equal(b.bargain, false);
});

test('the margin holds the default price to the 10,000 listing cap (owner, 2026-12-09)', () => {
    const dear = [0, 1, 2, 3, 4, 5].map(i => entry('gold', Sex.female, 12000 + 500 * i, 80 + i));
    const cheap = entry('gold', Sex.female, 4000, 83);
    const all = [...dear, cheap];
    assert.equal(LISTING_CAP, 10000);
    const b = bargainOf(cheap, all, { kind: 'recommended', pct: 0 });
    assert.ok(recommend({ ...cheap, isCC: true }, all).price > 10000, 'its fitted Recommended is over the cap');
    assert.equal(b.recommended, 10000, 'held to the cap, as 3.9 holds it to known limits (Old Man on #30)');
    assert.equal(b.vs, 4000 / 10000 - 1, 'its price against the capped Recommended');
    assert.equal(b.price, 10000, 'what it would list at: no more than the cap');
    assert.equal(b.margin, 6000);
    const near = entry('gold', Sex.female, 9000, 83);
    const n = bargainOf(near, [...dear, near], { kind: 'recommended', pct: 0 });
    assert.equal(n.bargain, false, '9,000 against a capped 10,000 is 10% under: not a bargain, and its margin +1,000 agrees');
    const fixed = bargainOf(cheap, all, { kind: 'fixed', price: 25000 });
    assert.equal(fixed.price, 10000, 'a Fixed default too');
});

// UI list item 99: every species the game lists, the ones in Animal Storage first, each group A to Z
test('the species list: every species, the ones in storage first, each group A to Z; a species only in storage or the book shown too (UI list item 99)', () => {
    const names = { '[Animal_Aardvark]': 'Aardvark', '[Animal_Wolf_Grey]': 'Grey Wolf', '[Animal_Cheetah]': 'Cheetah', '[Animal_Zebra]': 'Plains Zebra', '[Animal_Okapi]': 'Okapi' };
    const all = [{ id: 'Zebra', raw: '[Animal_Zebra]' }, { id: 'Aardvark', raw: '[Animal_Aardvark]' }, { id: 'Wolf_Grey', raw: '[Animal_Wolf_Grey]' }, { id: 'Cheetah', raw: '[Animal_Cheetah]' }];
    const stored = new Map([['Wolf_Grey', { raw: '[Animal_Wolf_Grey]', count: 3, icon: 'thumbnail_Wolf_Grey_f_normal' }], ['Cheetah', { raw: '[Animal_Cheetah]', count: 1 }]]);
    const known = [{ species: 'Wolf_Grey', count: 293, median: 600, at: 5, icon: 'thumbnail_Wolf_Grey_m_normal' }, { species: 'Okapi', raw: '[Animal_Okapi]', count: 4, median: 900, at: 6, icon: 'thumbnail_Okapi_f_normal' }];
    const g = speciesList(all, stored, known, raw => names[raw]);
    assert.deepEqual(g.stored.map(r => [r.name, r.stored, r.count]), [['Cheetah', 1, 0], ['Grey Wolf', 3, 293]], 'in storage, A to Z, with their listings known');
    assert.deepEqual(g.rest.map(r => r.name), ['Aardvark', 'Okapi', 'Plains Zebra'], 'the rest A to Z, the book\'s Okapi too');
    assert.equal(g.stored[1].icon, 'thumbnail_Wolf_Grey_f_normal', 'a storage row\'s portrait first');
    assert.equal(g.rest[1].icon, 'thumbnail_Okapi_f_normal', 'else a listing\'s');
    assert.equal(g.rest[0].icon, undefined, 'none known');
    assert.equal(g.rest[1].at, 6);
    assert.deepEqual(speciesList([], new Map(), [], () => ''), { stored: [], rest: [] });
});
