// The Sales Desk's actions (deskactions.js; spec 3.6, 3.8, 3.11, 3.12; release 1 plan T9).
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    eligible, listJob, moneyText, quickJob, quickSheet, quickValue, resultText, RULES,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskactions.js';

const r = (key, block = null, verdict = null, extra = {}) => ({ key, block, verdict, context: ['l', `animal_${key}`], animal: { name: key }, ...extra });

test('which rows each tab takes', () => {
    const sellable = r('a');
    const listed = r('b', 'listed');
    const juvenile = r('c', 'juvenile');
    const quickOnly = r('d', 'quick', { trade: false, quickTrade: true, quickRelease: false });
    const rehomeOnly = r('e', 'rehome', { trade: false, rehome: true });
    assert.deepEqual([sellable, listed, juvenile, quickOnly, rehomeOnly].map(x => eligible(x, 'list')), [true, false, false, false, false]);
    assert.deepEqual([sellable, listed, juvenile, quickOnly, rehomeOnly].map(x => eligible(x, 'quicktrade')), [true, false, true, true, false],
        'not checked yet: the run checks it; on the market: never');
    assert.deepEqual([quickOnly, rehomeOnly].map(x => eligible(x, 'release')), [false, false]);
    assert.deepEqual([sellable, quickOnly, rehomeOnly].map(x => eligible(x, 'rehome')), [true, false, true]);
    assert.equal(eligible(r('f', 'moving'), 'rehome'), false);
});

test('what the game pays: Quick trade cash in hundredths, Quick release whole CC, Rehome none', () => {
    const v = { trade: true, quickTrade: true, quickRelease: true, quickTradePrice: 356305, quickReleasePrice: 185 };
    assert.deepEqual(quickValue(r('a', null, v), 'quicktrade'), { amount: 3563.05, cash: true });
    assert.deepEqual(quickValue(r('a', null, v), 'release'), { amount: 185, cash: false });
    assert.equal(quickValue(r('a', null, v), 'rehome'), null);
    assert.equal(quickValue(r('a'), 'quicktrade'), null, 'not checked: unknown');
    assert.equal(moneyText({ amount: 3563.05, cash: true }), '$3,563.05');
    assert.equal(moneyText({ amount: 1234567, cash: false }), '1,234,567 CC');
    assert.equal(moneyText(null), '–');
});

test('the quick preview: a line per animal the tab takes, the total of the known prices', () => {
    const rows = [
        r('a', null, { trade: true, quickTrade: true, quickTradePrice: 10000 }),
        r('b', null, { trade: true, quickTrade: true, quickTradePrice: 2550 }),
        r('c'),
        r('d', 'listed'),
    ];
    const sheet = quickSheet(rows, 'quicktrade', x => x.animal.name);
    assert.deepEqual(sheet.lines.map(l => l.name), ['a', 'b', 'c']);
    assert.deepEqual(sheet.total, { amount: 125.5, cash: true });
    assert.equal(sheet.unknown, 1);
    assert.equal(quickSheet([r('c')], 'release', x => x.key).total, null);
});

test('List N: each sellable animal at its rule\'s price, by its slot and print now; a 0 left out', () => {
    const rows = [r('a'), r('b'), r('c', 'pregnant')];
    const job = listJob(rows, x => (x.key === 'a' ? 4100 : 0), 'max', x => x.context[1], x => `print-${x.key}`);
    assert.deepEqual(job.items, [{ key: 'animal_a', print: 'print-a', price: 4100, hours: 'max', rowKey: 'a' }]);
    assert.equal(job.left, 1);
    assert.equal(job.total, 4100);
    const q = quickJob(rows, 'release', x => x.context[1], x => `p-${x.key}`);
    assert.deepEqual(q.items.map(i => i.key), ['animal_a', 'animal_b', 'animal_c']);
    assert.deepEqual(q.items.map(i => i.print), ['p-a', 'p-b', 'p-c'], 'the print of the row, not of its slot (Kitten on #25)');
    assert.equal(resultText([{ status: 'listed' }, { status: 'refused' }, { status: 'listed' }]), '2 listed, 1 refused');
    assert.deepEqual(RULES.map(x => x.kind), ['recommended', 'suggested', 'cheapest', 'undercut', 'fixed', 'place', 'release'], 'no Cut mine on the Sales Desk');
});

// the desks' stepper holds a rule's % to what its setting allows (deskparts.js PCT_RANGE): the two can't drift apart
// (Lilith on #62)
test('each % rule\'s range on the desks is its setting\'s range', async () => {
    const { readFileSync } = await import('node:fs');
    const { PCT_RANGE } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js');
    const lua = readFileSync(new URL('../pack/TradeCenterMaster/Main/database.tradecentermasterluadatabase.lua', import.meta.url), 'utf8');
    const range = key => { const m = new RegExp(`key = "${key}",[^}]*min = (-?\\d+), max = (-?\\d+)`).exec(lua); return m ? [Number(m[1]), Number(m[2])] : null; };
    const { TIMES_RANGE } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js');
    assert.deepEqual([PCT_RANGE.recommended, PCT_RANGE.undercut, PCT_RANGE.place, TIMES_RANGE], [range('recommendedPct'), range('undercutPct'), range('placePct'), range('releaseTimes')]);
});
