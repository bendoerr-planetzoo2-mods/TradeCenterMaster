// A table cell's text against its column (deskparts.js cellRem, fitCell): a column as wide as a text keeps it whole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellRem } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js';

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
