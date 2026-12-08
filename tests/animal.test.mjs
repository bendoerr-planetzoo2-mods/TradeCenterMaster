// An animal from a row: node --test tests/animal.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANIMAL_FIELDS, isInfertileElderly, Maturity, medalOf, readAnimal, Sex, Stage, stageOf } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { row, genesOf } from './rows.mjs';

const LISTING = {
    id: 'animal_7', name: 'Fola', species: '[Animal_Warthog_Common]', gender: 1, maturity: 2,
    isPregnant: true, ratings: 'silver', colormorphLabel: 'Normal',
    auctionPrice: '1,250', auctionIsConservationCredits: true,
    ...genesOf(0.33, 0.5, 1, 1),
};

test('readAnimal reads what TCM needs from the row', () => {
    const a = readAnimal(row(LISTING));
    assert.equal(a.id, 'animal_7');
    assert.equal(a.name, 'Fola');
    assert.equal(a.species, '[Animal_Warthog_Common]');
    assert.equal(a.sex, Sex.female);
    assert.equal(a.maturity, Maturity.adult);
    assert.equal(a.stage, Stage.adult);
    assert.equal(a.isPregnant, true);
    assert.equal(a.isShoal, false);
    assert.equal(a.isExhibit, false);
    assert.equal(a.medal, 'silver');
    assert.equal(a.colourMorph, 'Normal');
    assert.equal(a.price, 1250, 'display text read for its digits');
    assert.equal(a.isCC, true);
    assert.deepEqual(a.genes, { size: 0.33, longevity: 0.5, fertility: 1, immunity: 1 });
    assert.equal(a.score, 71);
});

test('a row with nothing in it reads as unknowns, not errors', () => {
    const a = readAnimal(row({}));
    assert.equal(a.price, undefined);
    assert.equal(a.isCC, false);
    assert.equal(a.score, null);
    assert.equal(a.stage, Stage.adult);
});

test('age groups: an infant is juvenile, an elderly animal elderly, the rest adult', () => {
    assert.equal(stageOf(Maturity.infant), Stage.juvenile);
    assert.equal(stageOf(Maturity.youngAdult), Stage.adult);
    assert.equal(stageOf(Maturity.adult), Stage.adult);
    assert.equal(stageOf(Maturity.elderly), Stage.elderly);
    assert.equal(stageOf(Maturity.youngAdultInfertile), Stage.adult);
    assert.equal(stageOf(Maturity.adultInfertile), Stage.adult);
    assert.equal(stageOf(Maturity.elderlyInfertile), Stage.adult);
});

test('an infertile elderly animal is the one the market refuses', () => {
    assert.equal(isInfertileElderly({ maturity: Maturity.elderlyInfertile }), true);
    assert.equal(isInfertileElderly({ maturity: Maturity.elderly }), false);
    assert.equal(isInfertileElderly({ maturity: Maturity.adultInfertile }), false);
});

test('ANIMAL_FIELDS names every field readAnimal reads', () => {
    const read = new Set();
    const spy = {
        get: f => { read.add(f); },
        getAt: (p, f) => { read.add([...p, f].join('/')); },
    };
    readAnimal(spy);
    assert.deepEqual([...read].sort(), [...ANIMAL_FIELDS].sort());
});

test('medalOf: the Rating column\'s medal, lower case; none for a shoal or an unknown value', () => {
    assert.equal(medalOf({ medal: 'Gold' }), 'gold');
    assert.equal(medalOf({ medal: ' none ' }), 'none');
    assert.equal(medalOf({ medal: 'Platinum' }), undefined);
    assert.equal(medalOf({ medal: 3 }), undefined);
    assert.equal(medalOf({ medal: 'silver', isShoal: true }), undefined);
});
