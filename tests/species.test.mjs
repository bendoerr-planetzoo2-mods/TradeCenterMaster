// Species names (spec 8.3): node --test tests/species.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeciesNames, internalName, lifeStagesOf, speciesId } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/species.js';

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

test('the species id is the key in the first brackets, whatever follows: the species list adds text (S26a 4.1)', () => {
    assert.equal(speciesId('[Animal_Cheetah]n'), 'Cheetah');
    assert.equal(speciesId(' [Animal_Cheetah]n '), 'Cheetah');
    assert.equal(speciesId('[Animal_Cheetah] (2)'), 'Cheetah');
    assert.equal(speciesId('[Animal_Cheetah]n]'), 'Cheetah');
    assert.equal(speciesId('[]n'), '');
    assert.equal(speciesId('[Animal_Cheetah'), '[Animal_Cheetah', 'no closing bracket: no key in brackets');
    const name = createSpeciesNames(textOf({ Animal_Cheetah: 'Cheetah (game)' }));
    assert.equal(name('[Animal_Cheetah]n'), 'Cheetah (game)');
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

test('the row\'s own bracketed symbol first, then Animal_<id>', () => {
    const name = createSpeciesNames(textOf({ SpeciesName_Okapi: 'Okapi (row)', Animal_Okapi: 'Okapi' }));
    assert.equal(name('[SpeciesName_Okapi]'), 'Okapi (row)');
    const name2 = createSpeciesNames(textOf({ Animal_SpeciesName_Okapi: 'Okapi via id' }));
    assert.equal(name2('[SpeciesName_Okapi]'), 'Okapi via id', 'falls back to Animal_<id>');
});

test('the internal name when the game has none', () => {
    const name = createSpeciesNames(textOf({}));
    assert.equal(name('Animal_Meerkat'), 'Meerkat');
});

test('no text from the game is not a name: empty, the symbol back, or the missing-text marker', () => {
    for (const answer of ['', '  ', '[Animal_Warthog_Common]', '!Animal_Warthog_Common!', undefined]) {
        let asked = 0;
        const name = createSpeciesNames({ has: () => true, translate: () => { asked += 1; return answer; } });
        assert.equal(name('[Animal_Warthog_Common]'), 'Warthog Common', JSON.stringify(answer));
        name('[Animal_Warthog_Common]');
        assert.equal(asked, 2, `${JSON.stringify(answer)} is not kept: asked again`);
    }
});

test('a failing lookup shows the internal name and is told once', () => {
    const errors = [];
    const name = createSpeciesNames({ has: () => true, translate: () => { throw new Error('no text'); } }, e => errors.push(e));
    assert.equal(name('Warthog_Common'), 'Warthog Common');
    assert.equal(name('Warthog_Common'), 'Warthog Common');
    assert.equal(name('Okapi'), 'Okapi');
    assert.equal(errors.length, 1);
});

test('a failing handler never breaks a name', () => {
    const name = createSpeciesNames({ has: () => true, translate: () => { throw new Error('no text'); } }, () => { throw new Error('handler'); });
    assert.equal(name('Warthog_Common'), 'Warthog Common');
});

test('a name asked for before the game\'s text is ready is asked again', () => {
    let ready = false;
    const table = { Animal_Warthog_Common: 'Common Warthog' };
    const name = createSpeciesNames({
        has: symbol => ready && symbol in table,
        translate: token => table[token.slice(1, -1)],
    });
    assert.equal(name('Warthog_Common'), 'Warthog Common', 'a miss: the internal name');
    ready = true;
    assert.equal(name('Warthog_Common'), 'Common Warthog');

    let fail = true;
    const name2 = createSpeciesNames({
        has: () => true,
        translate: token => { if (fail) throw new Error('not loaded'); return table[token.slice(1, -1)]; },
    });
    assert.equal(name2('Warthog_Common'), 'Warthog Common', 'a throw: the internal name');
    fail = false;
    assert.equal(name2('Warthog_Common'), 'Common Warthog');
});

test('each species is looked up once', () => {
    const text = textOf({ Animal_Okapi: 'Okapi' });
    const name = createSpeciesNames(text);
    name('Okapi');
    name('[Animal_Okapi]');
    name('Animal_Okapi');
    assert.equal(text.asked, 1);
});

// UI list item 79: the Animal pane's timeline needs each species' stage ages, from the game's animals.fdb
// (Lifecycle_LongevityData, build 27123509)
test('a species\' life stages from the game\'s data, from any form of its name; none for one the table lacks', () => {
    const wolf = { youngAdult: 2, adult: 3, elderly: 7, min: 8, max: 12 };
    assert.deepEqual(lifeStagesOf('[Animal_Wolf_Grey]'), wolf);
    assert.deepEqual(lifeStagesOf('Animal_Wolf_Grey'), wolf);
    assert.deepEqual(lifeStagesOf('wolf_grey'), wolf, 'the game\'s ids ignore case');
    assert.deepEqual(lifeStagesOf('[Animal_Meerkat]'), { youngAdult: 3, adult: 5, elderly: 11, min: 12, max: 20 });
    assert.deepEqual(lifeStagesOf('Warthog_Common'), { youngAdult: 2, adult: 4, elderly: 10, min: 11, max: 21 });
    assert.equal(lifeStagesOf('[Animal_Okapi]'), null);
    assert.equal(lifeStagesOf(null), null);
});
