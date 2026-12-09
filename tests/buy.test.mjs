// Buy, the page side (buy.js; spec 6.5; release 1 plan T12, deviation 30): the listing found on the Market's pages, then
// the engine's buy job on the row found, its states passed on, its end read. A fake market (find) and a fake engine.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { buyListing, QUIET_MS } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/buy.js';
import { PRINT_SEP } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/engine.js';

const ROW = ['hubAnimalsData', 'animalMarketData', 'list', 'animal_3'];
const LISTING = { key: 'GreyWolf|k', species: 'GreyWolf', price: 1200 };
const VALUES = {
    species: 'GreyWolf', name: 'Ash', gender: 0, maturity: 2, ratings: 'gold', colormorphLabel: '',
    'genetics/size/value': 0.8, 'genetics/longevity/value': 0.7, 'genetics/fertility/value': 0.6, 'genetics/immunity/value': 0.5,
};
const read = (path, field) => {
    if (path.slice(0, 4).join('/') !== ROW.join('/')) return undefined;
    return VALUES[[...path.slice(4), field].join('/')];
};

// a fake engine: run() records the job and answers with the states given, each a tick later
function setup(states, opts = {}) {
    const timers = [];
    const fns = new Set();
    const jobs = [];
    const engine = {
        run(mode, items) {
            const req = `Rpg_${jobs.length + 1}`;
            jobs.push({ mode, items, req });
            for (const s of states) timers.push(() => { for (const fn of [...fns]) fn({ req, ...s }); });
            return { req, items };
        },
        onState(fn) {
            fns.add(fn);
            return () => fns.delete(fn);
        },
    };
    let acts = 0;
    const market = {
        find: async (species, key, act) => {
            if (opts.notFound) return { found: false, reason: 'gone' };
            acts += 1;
            const p = act(ROW);
            // a state from another run, then this one's
            for (const fn of [...fns]) fn({ req: 'Rother_1', phase: 'done', results: [{ status: 'bought' }] });
            while (timers.length) timers.shift()();
            if (opts.quiet) quietTimer();
            return { found: true, page: 0, result: await p };
        },
    };
    let quietTimer = () => {};
    const env = {
        market, engine, read,
        setTimeout: (fn, ms) => {
            if (ms === QUIET_MS) quietTimer = fn;
            return 1;
        },
        clearTimeout: () => {},
    };
    return { env, jobs, acts: () => acts };
}

test('the engine\'s buy on the row found: its key, its print from the row, the listing\'s price; the end read', async () => {
    const updates = [];
    const s = setup([
        { phase: 'running', results: [{ status: 'working' }] },
        { phase: 'running', results: [{ status: 'working', price: 1200 }] },
        { phase: 'done', results: [{ status: 'bought', price: 1200 }] },
    ]);
    const out = await buyListing(s.env, LISTING, st => updates.push(st));
    assert.equal(s.jobs.length, 1);
    assert.equal(s.jobs[0].mode, 'buy');
    assert.deepEqual(s.jobs[0].items, [{ key: 'animal_3', print: ['GreyWolf', 'Ash', '0', '2', 'gold', '', '8000', '7000', '6000', '5000'].join(PRINT_SEP), price: 1200, hours: 'max' }]);
    assert.deepEqual(out, { status: 'bought', kind: undefined, detail: undefined, price: 1200 });
    assert.equal(updates.length, 3, 'only this run\'s states');
    assert.equal(updates[1].results[0].price, 1200, 'the live price as the engine tells it');
});

test('the game\'s gate, the engine refusing, a listing not found, no answer', async () => {
    let s = setup([{ phase: 'done', results: [{ status: 'skipped', kind: 'cannotafford', detail: '[AnimalExchange_CannotAfford]' }] }]);
    assert.deepEqual(await buyListing(s.env, LISTING), { status: 'skipped', kind: 'cannotafford', detail: '[AnimalExchange_CannotAfford]', price: undefined });
    s = setup([{ phase: 'done', refused: true, message: 'a run is going' }]);
    assert.deepEqual(await buyListing(s.env, LISTING), { status: 'refused', detail: 'a run is going' });
    s = setup([], { notFound: true });
    assert.deepEqual(await buyListing(s.env, LISTING), { status: 'notfound', detail: 'gone' });
    assert.equal(s.jobs.length, 0, 'nothing sent');
    s = setup([{ phase: 'running', results: [{ status: 'working' }] }], { quiet: true });
    assert.deepEqual(await buyListing(s.env, LISTING), { status: 'unconfirmed', detail: 'check the trade centre' },
        'quiet after a state: the Adopt may have gone (Old Man on #29)');
    s = setup([], { quiet: true });
    assert.deepEqual(await buyListing(s.env, LISTING), { status: 'noanswer' }, 'no state at all: the run never started');
});
