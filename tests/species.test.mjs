// Species names (spec 8.3): node --test tests/species.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeciesNames, internalName, speciesId } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/species.js';

// a stand-in for the game's text lookup, counting the lookups
function textOf(table) {
    const text = {
        asked: 0,
        has: symbol => Object.prototype.hasOwnProperty.call(table, symbol),
        translate: token => {
            text.asked += 1;
            return table[token.slice(1, -1)] ?? token;
        },
    };
    return text;
}

test('the species id from each form a row may send', () => {
    assert.equal(speciesId('[Animal_Warthog_Common]'), 'Warthog_Common');
    assert.equal(speciesId('Animal_Warthog_Common'), 'Warthog_Common');
    assert.equal(speciesId('Warthog_Common'), 'Warthog_Common');
    assert.equal(speciesId(' Warthog_Common '), 'Warthog_Common');
    assert.equal(speciesId(null), '');
});

test('the internal name, readable', () => {
    assert.equal(internalName('[Animal_Warthog_Common]'), 'Warthog Common');
    assert.equal(internalName('RedPanda'), 'RedPanda');
    assert.equal(internalName(''), 'Unknown species');
});

test('the game\'s name when it has one', () => {
    const name = createSpeciesNames(textOf({ Animal_Warthog_Common: 'Common Warthog' }));
    assert.equal(name('[Animal_Warthog_Common]'), 'Common Warthog');
    assert.equal(name('Warthog_Common'), 'Common Warthog');
});

test('the internal name when the game has none', () => {
    const name = createSpeciesNames(textOf({}));
    assert.equal(name('Animal_Meerkat'), 'Meerkat');
});

test('a failing lookup shows the internal name and is told', () => {
    const errors = [];
    const name = createSpeciesNames({ has: () => true, translate: () => { throw new Error('no text'); } }, e => errors.push(e));
    assert.equal(name('Warthog_Common'), 'Warthog Common');
    assert.equal(errors.length, 1);
});

test('each species is looked up once', () => {
    const text = textOf({ Animal_Okapi: 'Okapi' });
    const name = createSpeciesNames(text);
    name('Okapi');
    name('[Animal_Okapi]');
    name('Animal_Okapi');
    assert.equal(text.asked, 1);
});
