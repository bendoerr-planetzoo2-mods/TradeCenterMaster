// The gene read and the gene score (spec 8.3): node --test tests/genes.test.mjs
// With GENELENS set to a Gene Lens Master checkout, the same rows are scored by Gene Lens Master
// too, and the two must agree. Without it, that test is skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { countedGenes, geneScore, geneValue, readGenes, toNumber } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/genes.js';
import { readAnimal } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { row, genesOf } from './rows.mjs';
import { parity } from './parity.mjs';

// The pinned rows (spec 8.3) and the score each must give.
export const PINNED = [
    { what: 'most animals: all four genes', values: genesOf(0.5, 0.75, 1, 0.25), score: 63 },
    { what: 'an exhibit animal: Longevity and Fertility only', values: { ...genesOf(0.9, 0.4, 0.6, 0.1), isExhibit: true }, score: 50 },
    { what: 'a shoal: no score', values: { ...genesOf(0.5, 0.5, 0.5, 0.5), isShoal: true }, score: null },
    { what: 'a gene missing: the mean of the three known', values: genesOf(0.2, undefined, 0.4, 0.9), score: 50 },
    { what: 'a gene outside 0 to 1: unknown, left out', values: genesOf(1.5, 0.6, -0.1, 0.8), score: 70 },
    { what: 'genes as display text', values: genesOf('0.3', '0.4', '0.5', '0.6'), score: 45 },
    { what: 'no gene known', values: genesOf(undefined, undefined, undefined, undefined), score: null },
];

test('toNumber reads numbers and display text', () => {
    assert.equal(toNumber(0.5), 0.5);
    assert.equal(toNumber('1,250'), 1250);
    assert.equal(toNumber('0.75'), 0.75);
    assert.equal(toNumber(NaN), undefined);
    assert.equal(toNumber(Infinity), undefined);
    assert.equal(toNumber(''), undefined);
    assert.equal(toNumber(null), undefined);
    assert.equal(toNumber(true), undefined);
});

test('a gene is 0 to 1; anything else is unknown', () => {
    assert.equal(geneValue(0), 0);
    assert.equal(geneValue(1), 1);
    assert.equal(geneValue(0.42), 0.42);
    assert.equal(geneValue(1.01), undefined);
    assert.equal(geneValue(-0.01), undefined);
    assert.equal(geneValue(75), undefined, 'a 0-to-100 value is not read as 0.75');
    assert.equal(geneValue(undefined), undefined);
});

test('readGenes reads the four genes from the row', () => {
    assert.deepEqual(readGenes(row(genesOf(0.1, 0.2, 0.3, 0.4))), { size: 0.1, longevity: 0.2, fertility: 0.3, immunity: 0.4 });
    assert.deepEqual(readGenes(row({})), { size: undefined, longevity: undefined, fertility: undefined, immunity: undefined });
});

test('the genes that count: none for a shoal, L and F for an exhibit animal, all four otherwise', () => {
    assert.deepEqual(countedGenes({}), ['size', 'longevity', 'fertility', 'immunity']);
    assert.deepEqual(countedGenes({ isExhibit: true }), ['longevity', 'fertility']);
    assert.deepEqual(countedGenes({ isShoal: true, isExhibit: true }), []);
});

for (const p of PINNED) {
    test(`the pinned rows: ${p.what}`, () => {
        assert.equal(readAnimal(row(p.values)).score, p.score);
    });
}

test('geneScore rounds the mean × 100', () => {
    assert.equal(geneScore({ genes: { size: 0.333, longevity: 0.333, fertility: 0.334, immunity: 0.335 } }), 33);
    assert.equal(geneScore({ genes: { size: 0.005, longevity: 0.005, fertility: 0.005, immunity: 0.005 } }), 1);
});

// Gene Lens Master scores the same rows: its badge is geneScore(readAnimal(row)) (spec 8.3).
const GLM = parity('GENELENS', 'pack/GeneLensMaster/UI/UIGameface/js/mods/genelens', 'e81445e', PINNED.length);
test('parity: the pinned rows give Gene Lens Master\'s scores at e81445e', { skip: GLM.skip }, async t => {
    const head = GLM.check(assert);
    const badge = await GLM.load('badge.js');
    const scores = await GLM.load('scores.js');
    for (const p of PINNED) {
        assert.equal(readAnimal(row(p.values)).score, scores.geneScore(badge.readAnimal(row(p.values))), p.what);
    }
    t.diagnostic(`parity: ${PINNED.length} of ${PINNED.length} compared against Gene Lens Master ${head}`);
});
