// A table's columns sized to their text at each draw (deskparts.js layoutColumns; S36d): a word column holds its
// widest text and heading, whatever the words or the counts; the name columns share what is left, cut with "…".
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellRem, layoutColumns } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js';

const names = (species, animals) => [
    { key: 'species', head: 'Species', texts: species, weight: 'regular', name: true, min: 3 },
    { key: 'animal', head: 'Name', texts: animals, weight: 'bold', name: true, min: 4 },
];
const sum = w => Object.values(w).reduce((s, x) => s + x, 0);

test('a word column holds its widest text and its heading; the names share the rest, all of the room', () => {
    const words = [
        { key: 'line', head: 'In line', texts: ['1 of 1', '120 of 480'], weight: 'regular' },
        { key: 'stale', head: 'Staleness', texts: ['No data', '85 Underpriced', '100 Underpriced'], weight: 'regular' },
        { key: 'market', head: 'On market', texts: ['1h 50m · 10h 10m'], weight: 'regular' },
    ];
    const w = layoutColumns([...names(['Cheetah', 'Thomson\'s Gazelle'], ['7568 Aanisah 9999']), ...words], 37.5);
    assert.ok(w.line >= cellRem('120 of 480', 'regular') - 1e-9, 'In line holds "120 of 480"');
    assert.ok(w.stale >= cellRem('100 Underpriced', 'regular') - 1e-9, 'Staleness holds "100 Underpriced"');
    assert.ok(w.stale >= cellRem('Staleness', 'bold') - 1e-9, 'and its heading');
    assert.ok(Math.abs(sum(w) - 37.5) < 1e-9, 'the columns fill the room exactly');
    assert.ok(w.species >= cellRem('Thomson\'s Gazelle', 'regular') - 1e-9 || w.animal >= 4, 'the names share what is left');
});

test('the names take what is left: each up to its widest, any more to the last', () => {
    const w = layoutColumns([...names(['Cheetah'], ['Thema']), { key: 'asking', head: 'Asking', texts: ['1,920'], weight: 'bold' }], 20);
    assert.ok(Math.abs(w.species - Math.max(3, cellRem('Cheetah', 'regular'), cellRem('Species', 'bold'))) < 1e-9, 'Species its widest');
    assert.ok(Math.abs(w.animal - (20 - w.species - w.asking)) < 1e-9, 'Name the rest');
});

test('too little room: the names keep their least, the words give back toward their headings', () => {
    const long = Array.from({ length: 3 }, (_, i) => ({ key: `w${i}`, head: 'Head', texts: ['a very long piece of text that fills a column'], weight: 'regular' }));
    const w = layoutColumns([...names(['Thomson\'s Gazelle'], ['7568 Aanisah 9999']), ...long], 20);
    assert.ok(Math.abs(w.species - 3) < 1e-9, 'Species its least');
    assert.ok(Math.abs(w.animal - 4) < 1e-9, 'Name its least');
    assert.ok(Math.abs(sum(w) - 20) < 1e-9, 'still the room');
    for (const c of long) assert.ok(w[c.key] >= cellRem('Head', 'bold') - 1e-9, 'never under its heading');
});

// S36e: in the game every column's widest cell was cut ("Cheet…", "43 of…", "18 Healt…"): the room given back for a
// text sized to fit came out a hair under it in floating point. A column sized to a text keeps that text whole
test('a cell sized to its text keeps it whole, whatever the rounding (S36e)', async () => {
    const { fitCell } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js');
    const { node } = await import('./dom.mjs');
    const texts = ['Cheetah', 'Warthog', 'Thomson\'s Gazelle', '9288 Panya 9983', '3m · 5h 56m', '1h 50m · 10h 10m', '−3%', '3,700'];
    for (let a = 1; a <= 120; a += 1) texts.push(`${a} of 120`, `${a} of 480`, `${a} Healthy`, `${a} Underpriced`, `${a} Stale`);
    let cut = [];
    for (const weight of ['regular', 'bold']) {
        for (const t of texts) {
            const cell = node();
            cell.textContent = t;
            fitCell(cell, cellRem(t, weight), weight, () => {});
            if (cell.textContent !== t) cut.push(`${t} (${weight})`);
        }
    }
    assert.deepEqual(cut, [], 'every text whole in a column sized to it');
});
