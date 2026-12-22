// The Sales Desk's rows, counts, filters and cells (deskrows.js; spec 3.3-3.5; release 1 plan T8).
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    geneLevel, isColourMorph, isCommonMorph,
    activeCount, ageYears, beyondBest, cells, deskRow, filterRows, FILTERS, normalize, reset, sortRows,
    speciesCounts, STATE_WORDS, tickable, verdictBlock, problemOf, capOf, floorOf, heldToCap,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskrows.js';
import { genesOf } from './rows.mjs';
import { Maturity, Sex } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';

let n = 0;
// a storage row of BEAST's data layer
function data(over = {}) {
    n += 1;
    const values = {
        name: `[STRING_LITERAL:Value=|A${n}|]`, species: '[Animal_Cheetah]', gender: Sex.female, maturity: Maturity.adult,
        ratings: 'Silver', colormorphLabel: '', isShoal: false, isExhibit: false, isPregnant: false,
        age: '[AnimalExchange_Animal_Age:Years=(4.8)]', isMoving: false, storageTag: 0, auctionTimerSeconds: -1,
        ...genesOf(0.6, 0.6, 0.6, 0.6),
        ...over,
    };
    return { key: `k${n}`, context: `animal_${n}`, values };
}
const row = (over, ctx) => deskRow(data(over), ctx);

test('a row: the animal, its age in years, its medal and tag; a shoal is left out', () => {
    const r = row({ storageTag: 4, ...genesOf(0.81, 0.62, 0.5, 0.4) });
    assert.equal(r.age, 4.8);
    assert.equal(r.medal, 'silver');
    assert.equal(r.tag, 4);
    assert.equal(r.animal.score, 58);
    assert.equal(r.block, null);
    assert.equal(row({ isShoal: true }), null);
    assert.equal(ageYears(7.25), 7.25);
    assert.equal(ageYears('[AnimalExchange_Animal_Age:Years=(13.711668)]'), 13.711668);
    assert.equal(ageYears('soon'), null);
});

test('the State: the row\'s own blocks first, then Check storage\'s verdict', () => {
    assert.equal(row({ auctionTimerSeconds: 3600 }).block, 'listed');
    assert.equal(row({ isMoving: true }).block, 'moving');
    assert.equal(row({ isPregnant: true }).block, 'pregnant');
    assert.equal(row({ maturity: Maturity.infant }).block, 'juvenile');
    assert.equal(row({ maturity: Maturity.elderlyInfertile }).block, 'elderly');
    assert.equal(row({ maturity: Maturity.elderly }).block, null, 'a fertile elderly animal can be sold: only infertility blocks an elderly one');
    assert.equal(verdictBlock({ trade: true, quickTrade: true }), null);
    assert.equal(verdictBlock({ trade: false, quickTrade: true }), 'quick');
    assert.equal(verdictBlock({ trade: false, quickRelease: true }), 'quick');
    assert.equal(verdictBlock({ trade: false, rehome: true, quickTrade: false }), 'rehome');
    assert.equal(verdictBlock({ trade: false }), 'untradeable');
    assert.equal(verdictBlock(null), null, 'not checked: the market may take it');
    const d = data();
    const verdicts = new Map([[d.key, { trade: false, quickTrade: true }]]);
    assert.equal(deskRow(d, { verdicts }).block, 'quick');
    assert.equal(cells(deskRow(d, { verdicts })).state, STATE_WORDS.quick);
});

// the game's refusal of an injured animal, as S31 read it (BEAST#91 2.12)
const INJURED = {
    trade: false, quickTrade: false, quickRelease: false, rehome: false,
    tradeWhy: '[AnimalExchange_Conditions_Concatenate:first=[AnimalExchange_Conditions_Concatenate:first=[AnimalList_SelectionCannotTrade]:second=[AnimalExchange_Conditions_NewLine]]:second=[AnimalList_Problem_SeriouslyInjured]]',
    quickReleaseWhy: '[AnimalExchange_Conditions_Concatenate:first=[AnimalExchange_Conditions_Concatenate:first=[AnimalList_SelectionCannotRelease]:second=[AnimalExchange_Conditions_NewLine]]:second=[AnimalList_Problem_SeriouslyInjured]]',
};
const GAME_TEXT = { '[AnimalList_Problem_SeriouslyInjured]': '- Animal is injured' };

test('an animal the game refuses everything: State in the game\'s words for why (UI list item 29)', () => {
    assert.equal(problemOf(INJURED), '[AnimalList_Problem_SeriouslyInjured]');
    assert.equal(problemOf({ trade: false, tradeWhy: '[AnimalList_SelectionCannotTrade] [AnimalList_Problem_Infected]' }), '[AnimalList_Problem_Infected]', 'sick, as the game words it');
    assert.equal(problemOf({ trade: false, tradeWhy: '' }), null);
    assert.equal(problemOf(null), null);
    const d = data();
    const r = deskRow(d, { verdicts: new Map([[d.key, INJURED]]) });
    assert.equal(r.block, 'untradeable');
    assert.equal(cells(r, { problem: s => GAME_TEXT[s] || s }).state, 'Animal is injured', 'the game\'s words, without its list dash');
    assert.equal(cells(r).state, STATE_WORDS.untradeable, 'no game text: the desk\'s own word');
    assert.equal(cells(r, { problem: s => s }).state, STATE_WORDS.untradeable, 'a symbol the game doesn\'t know: the desk\'s own word');
    const quick = deskRow(d, { verdicts: new Map([[d.key, { ...INJURED, quickTrade: true }]]) });
    assert.equal(cells(quick, { problem: s => GAME_TEXT[s] || s }).state, STATE_WORDS.quick, 'a quick trade still open: "Quick trade only"');
});

test('species counts: total, sellable, quick only; most sellable first', () => {
    const rows = [
        row({ species: '[Animal_Warthog]' }),
        row({ species: '[Animal_Cheetah]' }), row({ species: '[Animal_Cheetah]' }), row({ species: '[Animal_Cheetah]', isPregnant: true }),
    ];
    rows.push({ ...row({ species: '[Animal_Warthog]' }), block: 'quick' });
    assert.deepEqual(speciesCounts(rows), [
        { species: '[Animal_Cheetah]', total: 3, sellable: 2, quick: 0 },
        { species: '[Animal_Warthog]', total: 2, sellable: 1, quick: 1 },
    ]);
});

test('the main filters: species, sex, age, fertile, rating, genes, show', () => {
    const rehomed = data({ maturity: Maturity.adult });
    const rows = [
        row({ gender: Sex.male, maturity: Maturity.adult, ratings: 'Gold', ...genesOf(0.9, 0.9, 0.9, 0.9) }),
        row({ gender: Sex.female, maturity: Maturity.youngAdultInfertile, ratings: 'Bronze', ...genesOf(0.3, 0.3, 0.3, 0.3) }),
        row({ gender: Sex.female, maturity: Maturity.elderly, ratings: 'None', ...genesOf(0.5, 0.5, 0.5, 0.5), auctionTimerSeconds: 100 }),
        row({ species: '[Animal_Warthog]', gender: Sex.male, maturity: Maturity.infant }),
        // a check found the game takes it only to rehome
        deskRow(rehomed, { verdicts: new Map([[rehomed.key, { trade: false, quickTrade: false, quickRelease: false, rehome: true }]]) }),
    ];
    const names = f => filterRows(rows, f).map(r => r.key);
    const [a, b, c, d, e] = rows.map(r => r.key);
    assert.deepEqual(names({}), [a, b, c, d, e]);
    assert.deepEqual(names({ species: '[Animal_Warthog]' }), [d]);
    assert.deepEqual(names({ sex: 'male' }), [a, d]);
    assert.deepEqual(names({ ages: ['young', 'elderly'] }), [b, c]);
    assert.deepEqual(names({ fertile: 'yes' }), [a, c, e]);
    assert.deepEqual(names({ fertile: 'no' }), [b, d]);
    assert.deepEqual(names({ medals: ['gold', 'bronze'] }), [a, b]);
    assert.deepEqual(names({ geneMin: 70, geneMax: 100 }), [a]);
    assert.deepEqual(names({ geneMax: 40 }), [b]);
    assert.deepEqual(names({ show: 'sellable' }), [a, b]);
    assert.deepEqual(names({ show: 'listed' }), [c]);
    assert.deepEqual(names({ show: 'rehome' }), [e]);
    assert.deepEqual(names({ show: 'blocked' }), [d], 'not a rehome-only one: Rehome shows those');
});

test('More filters: one gene, pregnancy, colour morphs, tags, the best N kept out, Recommended, the name', () => {
    const price = { a: 900, b: 0, c: 2500 };
    const rows = [
        row({ name: 'Ayo', gender: Sex.male, ...genesOf(0.95, 0.4, 0.8, 0.7), storageTag: 1, colormorphLabel: '[Cheetah_Variation_ColourMorph0]' }, { price: () => ({ price: price.a, confidence: 'high', count: 9 }) }),
        row({ name: 'Bisi', gender: Sex.male, ...genesOf(0.6, 0.6, 0.6, 0.6), isPregnant: false, colormorphLabel: '[Cheetah_Variation_Default_Value333]' }, { price: () => ({ price: price.b }) }),
        row({ name: 'Chidi', gender: Sex.male, ...genesOf(0.3, 0.3, 0.3, 0.3) }, { price: () => ({ price: price.c, confidence: 'low', count: 6 }) }),
        row({ name: 'Dayo', gender: Sex.female, isPregnant: true }),
    ];
    const keys = f => filterRows(rows, f).map(r => r.animal.name);
    assert.deepEqual(keys({ vMin: 90 }), ['Ayo']);
    assert.deepEqual(keys({ lMax: 50 }), ['Ayo', 'Chidi']);
    assert.deepEqual(keys({ pregnant: 'only' }), ['Dayo']);
    assert.deepEqual(keys({ pregnant: 'hide' }), ['Ayo', 'Bisi', 'Chidi']);
    assert.deepEqual([keys({ morph: 'only' }), keys({ morph: 'hide' })], [['Ayo'], ['Bisi', 'Chidi', 'Dayo']], 'Colormorph: a shade of the usual coat is no morph');
    assert.deepEqual(keys({ tags: [1] }), ['Ayo']);
    assert.deepEqual(keys({ notTags: [1] }), ['Bisi', 'Chidi', 'Dayo'], 'Exclude storage tag: every tag but those');
    // the gene ranges set: all of them, or any one; a range at 0-100 isn't set
    assert.deepEqual(keys({ vMin: 90, lMin: 50 }), []);
    assert.deepEqual(keys({ vMin: 90, lMin: 50, geneJoin: 'or' }), ['Ayo', 'Bisi', 'Dayo']);
    assert.deepEqual(keys({ vMin: 90, geneJoin: 'or' }), ['Ayo'], 'one range: the same either way');
    assert.deepEqual(keys({ geneJoin: 'or' }).length, 4, 'none set: every animal');
    assert.deepEqual(keys({ geneMax: 40, iMin: 65, geneJoin: 'or' }), ['Ayo', 'Chidi'], 'Genes counts as a range too');
    assert.deepEqual([keys({ vMin: 95, vMax: 95 }), keys({ vMin: 30, vMax: 30 })], [['Ayo'], ['Chidi']], 'a range holds both its ends');
    const unknown = row({ name: 'Efe', ...genesOf(undefined, undefined, undefined, undefined) });
    for (const geneJoin of ['and', 'or']) assert.deepEqual(filterRows([unknown], { vMax: 50, geneJoin }), [], `an unknown gene is in no range, not even one from 0 (${geneJoin})`);
    assert.deepEqual([keys({ notTags: [0, 1] }), keys({ tags: [1], notTags: [1] })], [[], []]);
    assert.deepEqual(keys({ keepBest: 1 }), ['Bisi', 'Chidi'], 'the best male is kept out; the pregnant female takes no place');
    assert.deepEqual([...beyondBest(rows, 2)].length, 1);
    assert.deepEqual(keys({ priceMin: 1000 }), ['Chidi']);
    assert.deepEqual(keys({ priceMax: 1000 }), ['Ayo'], 'an upper bound leaves out rows with no price');
    assert.deepEqual(keys({ text: 'AY' }), ['Ayo', 'Dayo']);
});

test('filters: normalised, counted, reset keeping the species', () => {
    assert.deepEqual(normalize(null), { ...FILTERS, ages: [], medals: [], tags: [], notTags: [] });
    assert.deepEqual([normalize({ notTags: ['4', 9, 4] }).notTags, normalize({ notTags: ['4', 9] }).notTags], [[4], [4]]);
    assert.deepEqual([normalize({ geneJoin: 'or' }).geneJoin, normalize({ geneJoin: 'xor' }).geneJoin], ['or', 'and']);
    assert.deepEqual(activeCount({ geneJoin: 'or' }).total, 0, 'Or alone filters nothing');
    const f = normalize({ sex: 'robot', ages: ['adult', 'nope', 'adult'], geneMin: 80, geneMax: 20, vMin: 150, priceMin: 500, priceMax: 100 });
    assert.equal(f.sex, 'any');
    assert.deepEqual(f.ages, ['adult']);
    assert.equal(f.geneMin, 20);
    assert.equal(f.geneMax, 80);
    assert.equal(f.vMin, 100);
    assert.equal(f.priceMax, 500);
    assert.deepEqual(activeCount({ sex: 'male', geneMin: 10, vMax: 50, text: ' x ', keepBest: 2 }), { main: 2, more: 3, total: 5 });
    assert.deepEqual(activeCount({ notTags: [4] }), { main: 0, more: 1, total: 1 });
    assert.deepEqual([activeCount({ morph: 'only' }).more, normalize({ morph: 'some' }).morph], [1, 'any']);
    assert.deepEqual(activeCount({}), { main: 0, more: 0, total: 0 });
    assert.deepEqual(reset({ species: '[Animal_Cheetah]', sex: 'male' }), { ...normalize(null), species: '[Animal_Cheetah]' });
});

test('order and ticks: sellable first, best genes, name; Keep-tagged rows not ticked unless filtered to Keep', () => {
    const rows = [
        row({ name: 'Low', ...genesOf(0.2, 0.2, 0.2, 0.2) }),
        row({ name: 'Listed', ...genesOf(0.99, 0.99, 0.99, 0.99), auctionTimerSeconds: 50 }),
        row({ name: 'High', ...genesOf(0.9, 0.9, 0.9, 0.9) }),
        row({ name: 'Kept', ...genesOf(0.5, 0.5, 0.5, 0.5), storageTag: 4 }),
    ];
    assert.deepEqual(sortRows(rows).map(r => r.animal.name), ['High', 'Kept', 'Low', 'Listed']);
    assert.deepEqual(rows.filter(r => tickable(r, {})).map(r => r.animal.name), ['Low', 'High']);
    assert.deepEqual(rows.filter(r => tickable(r, { tags: [4] })).map(r => r.animal.name), ['Low', 'High', 'Kept']);
});

test('cells: names through the game\'s text, the age rounded down, V L F I as the game shows them', () => {
    const r = row({ name: 'N', species: '[Animal_Cheetah]', age: 3.99, ratings: 'Gold', colormorphLabel: '[Morph_King]', gender: Sex.female, maturity: 2,
        ...genesOf(0.812, 0.5, 0.3, 0.99) }, { price: () => ({ price: 12500, confidence: 'medium', count: 7 }) });
    const { look, ...c } = cells(r, { animal: s => `name:${s}`, species: s => `sp:${s}`, morph: s => `m:${s}` });
    assert.deepEqual(c, {
        animal: 'name:N', species: 'sp:[Animal_Cheetah]', age: '3.9', rating: 'Gold', genes: '65',
        v: '81', l: '50', f: '30', i: '99', morph: 'm:[Morph_King]', price: '12,500', confidence: 'medium', state: '',
    });
    assert.deepEqual(look, {
        sex: { icon: 'img/icons/IconFemale.svg', cls: 'female' }, age: 'img/icons/Icon_AgeDial_Adult.svg',
        medal: 'img/icons/Icon_Genetics_Gold.svg', v: 'good', l: 'warn', f: 'bad', i: 'good', confidence: 'warn', capped: false, commonMorph: false,
    }, 'the game\'s icons, and its traffic light on each gene');
    const exhibit = cells(row({ isExhibit: true, ...genesOf(0.9, 0.4, 0.6, 0.9) }));
    assert.deepEqual([exhibit.v, exhibit.l, exhibit.f, exhibit.i, exhibit.genes], ['–', '40', '60', '–', '50']);
    assert.deepEqual([exhibit.look.v, exhibit.look.i], [null, null], 'no colour where the gene doesn\'t count');
    assert.equal(cells(row({})).price, '–');
});

test('a common colouring is the species\' default; a colour variant is a morph (UI list item 16)', () => {
    assert.equal(isCommonMorph('[leopard_african_variation_default]'), true);
    assert.equal(isCommonMorph('leopard_african_variation_default'), true);
    assert.equal(isCommonMorph('[leopard_african_variation_colourmorph3]'), false);
    assert.equal(isCommonMorph('[wolf_grey_variation_colourmorph0_value333]'), false);
    assert.equal(isCommonMorph(undefined), false);
    // the usual coat in its shades and sexes is no morph; a morph with a shade or a sex after it still is
    for (const usual of ['[Warthog_Common_Variation_Default_Value333]', '[antelope_sable_variation_male]', '[wrasse_humphead_variation_female_value000]']) {
        assert.deepEqual([isCommonMorph(usual), isColourMorph(usual)], [true, false], usual);
    }
    for (const morph of ['[Wolf_Grey_Variation_ColourMorph0_Value000]', '[x_variation_colourmorph2_male_value666]', '[Beaver_Eurasian_Variation_ColourMorph0]']) {
        assert.deepEqual([isCommonMorph(morph), isColourMorph(morph)], [false, true], morph);
    }
    assert.deepEqual([isCommonMorph('  '), isCommonMorph('[Morph_King]'), isColourMorph('[Morph_King]')], [false, false, false], 'no label, or one in no game form: neither');
});

test("a gene's traffic light at the game's thresholds: under 0.33 bad, from 0.66 good (animaldatabasetab.lua)", () => {
    assert.deepEqual([0, 0.3299, 0.33, 0.5, 0.6599, 0.66, 1].map(geneLevel), ['bad', 'bad', 'warn', 'warn', 'warn', 'good', 'good']);
    assert.deepEqual([undefined, null, NaN, '0.7'].map(geneLevel), [null, null, null, null]);
});

test('Past the best: a blocked animal takes no kept place, so the best sellable one is kept out (Lilith on #24)', () => {
    const rows = [
        row({ name: 'BestPregnant', gender: Sex.female, isPregnant: true, ...genesOf(0.99, 0.99, 0.99, 0.99) }),
        row({ name: 'Good', gender: Sex.female, ...genesOf(0.8, 0.8, 0.8, 0.8) }),
        row({ name: 'Weak', gender: Sex.female, ...genesOf(0.3, 0.3, 0.3, 0.3) }),
    ];
    assert.deepEqual(filterRows(rows, { keepBest: 1 }).map(r => r.animal.name), ['Weak'],
        'Good is the best sellable female and is kept; the pregnant one never counts');
});

test('the game\'s cap: from a check\'s verdict; a price over it is shown held to it, marked capped (UI list item 51)', () => {
    assert.equal(capOf({ priceMax: 4100 }), 4100);
    assert.equal(capOf({ priceMax: 0 }), null, 'no cap');
    assert.equal(capOf(null), null, 'not checked');
    assert.equal(heldToCap(6700, 4100), 4100);
    assert.equal(heldToCap(3000, 4100), 3000);
    assert.equal(heldToCap(6700, null), 6700);
    // as the engine's priceFor: rounded, raised to the least (up), lowered to the cap (down)
    assert.equal(heldToCap(500, 4100, 800), 800, 'raised to the least');
    assert.equal(heldToCap(799.2, null, 799.1), 800, 'the least rounded up');
    assert.equal(heldToCap(4100.7, 4100.5), 4100, 'the cap rounded down');
    assert.equal(heldToCap(1499.6, null), 1500, 'rounded');
    assert.equal(heldToCap(0, 4100, 800), 0, 'no price stays none');
    assert.equal(floorOf({ priceMin: 800 }), 800);
    assert.equal(floorOf({ priceMin: 0 }), null);
    assert.equal(floorOf(null), null);
    const d = data();
    const over = deskRow(d, { verdicts: new Map([[d.key, { trade: true, priceMax: 4100 }]]), price: () => ({ price: 6700, confidence: 'high', count: 9 }) });
    assert.equal(over.cap, 4100);
    const c = cells(over);
    assert.equal(c.price, '4,100', 'the price the market would take');
    assert.equal(c.look.capped, true);
    const under = deskRow(d, { verdicts: new Map([[d.key, { trade: true, priceMax: 10000 }]]), price: () => ({ price: 6700, confidence: 'high', count: 9 }) });
    assert.equal(cells(under).price, '6,700');
    assert.equal(cells(under).look.capped, false);
    const low = deskRow(d, { verdicts: new Map([[d.key, { trade: true, priceMin: 800, priceMax: 10000 }]]), price: () => ({ price: 500, confidence: 'high', count: 9 }) });
    assert.equal(low.floor, 800);
    assert.equal(cells(low).price, '800', 'a price under the game\'s least shows the least (Lilith on #50)');
    assert.equal(c.look.confidence, 'bad', 'a capped price: its confidence in red (UI list item 55)');
    assert.equal(c.confidence, 'low', 'and one bar (UI list item 60)');
    assert.equal(cells(under).confidence, 'high', 'under the cap: its own bars');
    assert.equal(cells(under).look.confidence, 'good', 'under the cap: the confidence\'s own colour');
});
