// The listing engine's page side (spec 7; release 1 plan T4): node --test tests/engine.test.mjs
// The row's fingerprint, the job and the report as tcm.engine.lua reads them; the watch; hello; the state.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    EVENTS, WATCH_MS, WATCH_LIMIT_MS, ANSWER_MS, PRINT_SEP, fingerprint, printOfValues, encodeJob, reportText, createEngine,
    MARKET_WATCH, marketPrint, marketReportText,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/engine.js';

// the game's DataStore as a flat map: path parts and field joined by "/"
function store(values) {
    return (path, field) => values[[...path, field].join('/')];
}

const ROW = 'hubAnimalsData/animalStorageData/list/animal_7';
function animal(over = {}) {
    return {
        [`${ROW}/species`]: 'Warthog_Common', [`${ROW}/name`]: 'Fola Baingana', [`${ROW}/gender`]: 1,
        [`${ROW}/maturity`]: 2, [`${ROW}/ratings`]: 'Silver', [`${ROW}/colormorphLabel`]: 'Normal',
        [`${ROW}/genetics/size/value`]: 0.33, [`${ROW}/genetics/longevity/value`]: 0.5,
        [`${ROW}/genetics/fertility/value`]: 1, [`${ROW}/genetics/immunity/value`]: 0.12345,
        ...over,
    };
}

test('the fingerprint: six fields, then the genes x 10,000 rounded; a missing gene is empty', () => {
    assert.equal(fingerprint(store(animal()), 'animal_7'), ['Warthog_Common', 'Fola Baingana', '1', '2', 'Silver', 'Normal', '3300', '5000', '10000', '1235'].join(PRINT_SEP));
    assert.equal(fingerprint(store(animal({ [`${ROW}/genetics/size/value`]: undefined, [`${ROW}/ratings`]: undefined })), 'animal_7'),
        ['Warthog_Common', 'Fola Baingana', '1', '2', '', 'Normal', '', '5000', '10000', '1235'].join(PRINT_SEP));
    assert.equal(fingerprint(store({}), 'animal_7'), PRINT_SEP.repeat(9), 'a row that is not there: ten empty fields');
});

test('the fingerprint keeps a player name\'s "|" inside its field, and turns a byte 31 into a space (S26a 4.2)', () => {
    assert.equal(PRINT_SEP, '\x1f');
    const named = fingerprint(store(animal({ [`${ROW}/name`]: '[STRING_LITERAL:Value=|Zeinab|]' })), 'animal_7');
    assert.deepEqual(named.split(PRINT_SEP), ['Warthog_Common', '[STRING_LITERAL:Value=|Zeinab|]', '1', '2', 'Silver', 'Normal', '3300', '5000', '10000', '1235']);
    const odd = fingerprint(store(animal({ [`${ROW}/name`]: 'a\x1fb' })), 'animal_7');
    assert.equal(odd.split(PRINT_SEP)[1], 'a b');
    assert.equal(odd.split(PRINT_SEP).length, 10);
});

test('the job: a line per animal; no price, 0 or under is "-"; hours max, default or a number', () => {
    const job = encodeJob('list', [
        { key: 'animal_1', print: 'W|Fola Baingana|1', price: 1234.4, hours: 'max' },
        { key: 'animal_2', print: 'p', price: 0, hours: 'default' },
        { key: 'animal_3', print: 'p', hours: 6 },
        { key: 'animal_4', print: 'p', price: -5 },
    ]);
    assert.equal(job.text, 'tcm1 list\nanimal_1 W%7CFola%20Baingana%7C1 1234 max\nanimal_2 p - default\nanimal_3 p - 6\nanimal_4 p - max');
    assert.deepEqual(job.skipped, []);
});

test('If refused: a list job carries onrefused=quicktrade or release; no other job, no other value', () => {
    const item = { key: 'animal_1', print: 'p', price: 500 };
    assert.equal(encodeJob('list', [item], { onRefused: 'quicktrade' }).text, 'tcm1 list onrefused=quicktrade\nanimal_1 p 500 max');
    assert.equal(encodeJob('list', [item], { onRefused: 'release' }).text.split('\n')[0], 'tcm1 list onrefused=release');
    assert.equal(encodeJob('list', [item], { onRefused: 'rehome' }).text.split('\n')[0], 'tcm1 list');
    assert.equal(encodeJob('check', [item], { onRefused: 'quicktrade' }).text.split('\n')[0], 'tcm1 check');
    assert.equal(encodeJob('quicktrade', [{ key: 'animal_1', print: 'p' }]).text, 'tcm1 quicktrade\nanimal_1 p - max');
    assert.equal(encodeJob('unlist', [{ key: 'animal_1', print: 'p' }]).text, 'tcm1 unlist\nanimal_1 p - max');
});

test('the job leaves out a key the engine cannot take, and names it', () => {
    const job = encodeJob('check', [{ key: 'animal 1', print: 'p' }, { key: 'animal|2', print: 'p' }, { key: 'animal_3' }, null, { key: 'ok_4', print: 'p' }]);
    assert.equal(job.text, 'tcm1 check\nok_4 p - max');
    assert.deepEqual(job.skipped, ['animal 1', 'animal|2', 'animal_3', null]);
});

const SEL = 'hubAnimalsData/animalStorageData/selectedAnimalIDs';
const ACT = 'hubAnimalsData/animalStorageData/actions';
const LST = 'animalTradeListingData';
const NET = 'hubAnimalsData/network';

test('the report: the 17 fields tcm.engine.lua parseSeen reads', () => {
    const read = store({
        [SEL]: ['animal_7'], [`${ACT}/tradeAllowed`]: false, [`${ACT}/tradeDisallowedReason`]: '[AnimalList_Problem_NoBirthZoo]',
        [`${LST}/tradePriceMin`]: 100, [`${LST}/tradePriceMax`]: 5000, [`${LST}/tradePriceDefault`]: 900,
        [`${LST}/tradeDurationMin`]: 1, [`${LST}/tradeDurationMax`]: 12, [`${LST}/tradeDurationDefault`]: 6,
        [`${ACT}/quickTradeAllowed`]: true, [`${ACT}/quickTradeValue`]: '1,200 $',
        [`${ACT}/quickReleaseAllowed`]: true, [`${ACT}/quickReleaseValue`]: '10 CC', [`${ACT}/rehomeAllowed`]: false,
        [`${LST}/quickTradePrice`]: 1200, [`${LST}/quickReleasePrice`]: 10,
        [`${NET}/connectingAction`]: false, [`${NET}/loadingItems`]: true,
    });
    const t = reportText(read, 'animal_7', 'p1', 43).split('|');
    assert.equal(t.length, 17);
    assert.deepEqual(t, [
        'tcm1', 'animal_7', 'animal_7', '0', '100,5000,900,1,12,6', '%5BAnimalList_Problem_NoBirthZoo%5D',
        '1', '', '1%2C200%20%24', '1', '', '10%20CC', '0', '1200,10', '0,1', 'p1', '43',
    ]);
});

test('the report: an unreadable selection is "?", unknowns are "-", separators never leak', () => {
    const t = reportText(store({ [SEL]: ['a|1', 'b,2'] }), 'k|e,y', 'p|1').split('|');
    assert.equal(t.length, 17);
    assert.equal(t[1], 'key');
    assert.equal(t[2], 'a1,b2');
    assert.equal(t[3], '-');
    assert.equal(t[4], '-,-,-,-,-,-');
    assert.equal(t[15], 'p1');
    assert.equal(t[16], '-');
    assert.equal(reportText(store({ [SEL]: 'x' }), 'k', 'p').split('|')[2], '?');
});

// a fake page: the engine's events, timers on a clock the test moves
function page(values = {}) {
    let t = 0;
    let nextId = 1;
    const timers = new Map();
    const handlers = new Map();
    const sent = [];
    let inHandler = false;
    const env = {
        engine: {
            on: (name, fn) => handlers.set(name, fn),
            trigger: (name, ...args) => sent.push({ name, args, inHandler }),
        },
        read: store(values),
        now: () => t,
        setInterval: (fn, n) => { const id = nextId++; timers.set(id, { fn, n, at: t + n, every: true }); return id; },
        clearInterval: id => timers.delete(id),
        setTimeout: (fn, n) => { const id = nextId++; timers.set(id, { fn, n, at: t + n, every: false }); return id; },
        clearTimeout: id => timers.delete(id),
        pageId: 'pg',
    };
    return {
        env, sent,
        // Lua sends an event to the page
        lua(name, ...args) {
            inHandler = true;
            try {
                handlers.get(name)(...args);
            } finally {
                inHandler = false;
            }
        },
        advance(ms) {
            const end = t + ms;
            for (;;) {
                let due = null;
                for (const [id, x] of timers) if (x.at <= end && (due === null || x.at < due[1].at)) due = [id, x];
                if (due === null) break;
                t = due[1].at;
                if (due[1].every) due[1].at += due[1].n; else timers.delete(due[0]);
                due[1].fn();
            }
            t = end;
        },
        seen: () => sent.filter(s => s.name === EVENTS.seen),
    };
}

test('start listens for the watch, the state and the caps', () => {
    const p = page();
    createEngine(p.env).start();
    p.lua(EVENTS.watch, '', '');
    p.lua(EVENTS.state, '{}');
    p.lua(EVENTS.caps, 'x', '{}');
    assert.equal(p.sent.length, 0);
});

test('the watch: a report every 100 ms with its id, never sent from inside Lua\'s event', () => {
    const p = page({ [SEL]: ['animal_7'] });
    const e = createEngine(p.env);
    e.start();
    p.lua(EVENTS.watch, 'w1_1', 'animal_7');
    assert.equal(p.seen().length, 0, 'nothing sent inside the handler');
    p.advance(0);
    assert.equal(p.seen().length, 1);
    p.advance(WATCH_MS * 3);
    assert.equal(p.seen().length, 4);
    assert.ok(p.seen().every(s => !s.inHandler && s.args[0] === 'w1_1' && s.args[1].startsWith('tcm1|animal_7|animal_7|')));
    assert.deepEqual(e.watching(), { id: 'w1_1', key: 'animal_7' });
    p.lua(EVENTS.watch, 'w1_2', 'animal_8');
    p.advance(WATCH_MS);
    assert.equal(p.seen().at(-1).args[0], 'w1_2', 'a new watch replaces the last');
    assert.equal(p.seen().at(-1).args[1].split('|')[1], 'animal_8');
});

test('the watch stops on an empty id, a state that is not running, and after a minute without Lua', () => {
    const p = page();
    const e = createEngine(p.env);
    e.start();
    p.lua(EVENTS.watch, 'w1_1', 'k');
    p.advance(WATCH_MS);
    p.lua(EVENTS.watch, '', '');
    const n = p.seen().length;
    p.advance(WATCH_MS * 5);
    assert.equal(p.seen().length, n);
    assert.equal(e.watching(), null);

    p.lua(EVENTS.watch, 'w1_3', 'k');
    p.lua(EVENTS.state, JSON.stringify({ phase: 'running' }));
    assert.ok(e.watching());
    p.lua(EVENTS.state, JSON.stringify({ phase: 'done' }));
    assert.equal(e.watching(), null);

    p.lua(EVENTS.watch, 'w1_4', 'k');
    p.advance(WATCH_LIMIT_MS + WATCH_MS);
    assert.equal(e.watching(), null);
    const m = p.seen().length;
    p.advance(WATCH_MS * 5);
    assert.equal(p.seen().length, m);
});

test('a refused second Start leaves the running run\'s watch going (Kitten on #12)', () => {
    const p = page();
    const e = createEngine(p.env);
    e.start();
    p.lua(EVENTS.state, JSON.stringify({ phase: 'running' }));
    p.lua(EVENTS.watch, 'w1_1', 'k');
    p.lua(EVENTS.state, JSON.stringify({ phase: 'done', refused: true, message: 'a run is going' }));
    assert.deepEqual(e.watching(), { id: 'w1_1', key: 'k' });
    const n = p.seen().length;
    p.advance(WATCH_MS * 2);
    assert.ok(p.seen().length > n, 'still reporting');
    assert.equal(e.state().phase, 'running');
});

test('hello: Lua\'s caps for its own request, or null when Lua does not answer', async () => {
    const p = page();
    const e = createEngine(p.env);
    e.start();
    const a = e.hello();
    const req = p.sent.at(-1).args[0];
    assert.equal(p.sent.at(-1).name, EVENTS.hello);
    p.lua(EVENTS.caps, 'someone else', JSON.stringify({ ok: false }));
    p.lua(EVENTS.caps, req, JSON.stringify({ ok: true, storage: true }));
    assert.deepEqual(await a, { ok: true, storage: true });
    const b = e.hello();
    p.advance(ANSWER_MS);
    assert.equal(await b, null);
});

test('run and stop: the job goes to Lua with a request id; state listeners hear each state', () => {
    const p = page();
    const e = createEngine(p.env);
    e.start();
    const heard = [];
    const off = e.onState(s => heard.push(s.phase));
    e.onState(() => { throw new Error('one listener'); });
    const r = e.run('list', [{ key: 'animal_1', print: 'p', price: 500 }, { key: 'bad key', print: 'p' }]);
    assert.deepEqual(r.skipped, ['bad key']);
    assert.equal(p.sent.at(-1).name, EVENTS.start);
    assert.deepEqual(p.sent.at(-1).args, [r.req, 'tcm1 list\nanimal_1 p 500 max']);
    assert.match(r.req, /^Rpg_\d+$/, 'the req names the page (Lua ties quick and unlist runs to it)');
    const q = e.run('list', [{ key: 'animal_1', print: 'p', price: 500 }], { onRefused: 'release' });
    assert.equal(p.sent.at(-1).args[1].split('\n')[0], 'tcm1 list onrefused=release');
    assert.notEqual(q.req, r.req);
    p.lua(EVENTS.state, JSON.stringify({ phase: 'running', req: r.req }));
    p.lua(EVENTS.state, JSON.stringify({ phase: 'running', refused: true, message: 'a run is going' }));
    assert.equal(e.state().phase, 'running');
    assert.equal(e.state().refused, undefined, 'a refusal never replaces the run\'s state');
    off();
    p.lua(EVENTS.state, 'not json');
    p.lua(EVENTS.state, JSON.stringify({ phase: 'done' }));
    assert.deepEqual(heard, ['running', 'running']);
    assert.equal(e.state().phase, 'done');
    e.stop();
    assert.equal(p.sent.at(-1).name, EVENTS.stop);
});

test("printOfValues: a row's values as BEAST's data layer reads them give the DataStore's fingerprint (Kitten on #25)", () => {
    const flat = animal();
    const values = {};
    for (const [k, v] of Object.entries(flat)) values[k.slice(ROW.length + 1)] = v;
    assert.equal(printOfValues(values), fingerprint(store(flat), 'animal_7'));
    assert.equal(printOfValues({ ...values, name: 'Other' }).split(PRINT_SEP)[1], 'Other');
    assert.equal(printOfValues(null), fingerprint(store({}), 'x'), 'no values: every field empty');
});

test("encodeJob: a slot the job already holds is left out and named, so the items sent are the job's lines (Old Man on #26)", () => {
    const job = encodeJob('unlist', [{ key: 'animal_1', print: 'a' }, { key: 'animal_1', print: 'b' }, { key: 'animal_2', print: 'c' }]);
    assert.deepEqual(job.items.map(i => i.print), ['a', 'c']);
    assert.deepEqual(job.skipped, ['animal_1']);
    assert.equal(job.text.split('\n').length - 1, job.items.length);
});

test('listedHours: the length of each listing a list run of this page made, by its print, matched by place (BEAST S27 a)', () => {
    const p = page();
    const e = createEngine(p.env);
    e.start();
    const { req } = e.run('list', [{ key: 'animal_2', print: 'pB', price: 800, hours: 'max' }, { key: 'animal_1', print: 'pA', price: 900, hours: 'default' }]);
    // pB refused, with hours named; the engine found pA at another slot
    p.lua(EVENTS.state, JSON.stringify({ req, phase: 'running', results: [{ key: 'animal_2', status: 'working' }, { key: 'animal_9', status: 'listed', hours: 6 }] }));
    assert.equal(e.listedHours('pA'), undefined, 'kept only at the run\'s end');
    p.lua(EVENTS.state, JSON.stringify({ req, phase: 'done', results: [{ key: 'animal_2', status: 'refused', hours: 12 }, { key: 'animal_9', status: 'listed', hours: 6 }] }));
    assert.equal(e.listedHours('pA'), 6, 'by place: the second item (Lilith on #27)');
    assert.equal(e.listedHours('pB'), undefined, 'listed only (Lilith on #27)');
    const other = e.run('unlist', [{ key: 'animal_3', print: 'pC' }]);
    p.lua(EVENTS.state, JSON.stringify({ req: other.req, phase: 'done', results: [{ key: 'animal_3', status: 'unlisted', hours: 12 }] }));
    assert.equal(e.listedHours('pC'), undefined, 'only list runs record');
    const failed = e.run('unlist', [{ key: 'animal_9', print: 'pA' }]);
    p.lua(EVENTS.state, JSON.stringify({ req: failed.req, phase: 'done', results: [{ key: 'animal_9', status: 'timeout' }] }));
    assert.equal(e.listedHours('pA'), 6, 'an unlist that failed keeps it (Lilith on #27)');
    const off = e.run('unlist', [{ key: 'animal_9', print: 'pA' }]);
    p.lua(EVENTS.state, JSON.stringify({ req: off.req, phase: 'done', results: [{ key: 'animal_9', status: 'unlisted' }] }));
    assert.equal(e.listedHours('pA'), undefined, 'an unlist drops it (Old Man on #27)');
    const seenByListener = [];
    e.onState(() => seenByListener.push(e.listedHours('pD')));
    const last = e.run('list', [{ key: 'animal_4', print: 'pD', price: 700, hours: 'max' }]);
    p.lua(EVENTS.state, JSON.stringify({ req: last.req, phase: 'done', results: [{ key: 'animal_4', status: 'listed', hours: 12 }] }));
    assert.deepEqual(seenByListener, [12], 'recorded before the listeners hear the state');
});

// Buy (T12): a Market row's print and report, as tcm.engine.lua's buy job reads them
const MROW = 'hubAnimalsData/animalMarketData/list/animal_3';
function offer(over = {}) {
    return {
        [`${MROW}/species`]: 'GreyWolf', [`${MROW}/name`]: '[STRING_LITERAL:Value=|Ash|]', [`${MROW}/gender`]: 0,
        [`${MROW}/maturity`]: 2, [`${MROW}/ratings`]: 'gold', [`${MROW}/colormorphLabel`]: '',
        [`${MROW}/genetics/size/value`]: 0.81, [`${MROW}/genetics/longevity/value`]: 0.7,
        [`${MROW}/genetics/fertility/value`]: 0.6, [`${MROW}/genetics/immunity/value`]: 0.5,
        [`${MROW}/auctionPrice`]: 1200, [`${MROW}/auctionTimerSeconds`]: 20000, [`${MROW}/auctionIsConservationCredits`]: true,
        [`${MROW}/isResearched`]: true, [`${MROW}/isAdopted`]: false, [`${MROW}/accreditationRankRequired`]: 2,
        'hubAnimalsData/animalMarketData/selectedAnimalID': 'animal_3', 'hubAnimalsData/animalMarketData/actions/adoptAllowed': true,
        'currency/conservationCredits': 1200, 'currency/cash': 50, 'hubAnimalsData/network/connectingAction': false,
        'hubAnimalsData/network/loadingItems': false,
        ...over,
    };
}

test("Buy: a Market row's print is the storage print's, from the Market's list", () => {
    assert.equal(marketPrint(store(offer()), 'animal_3'),
        ['GreyWolf', '[STRING_LITERAL:Value=|Ash|]', '0', '2', 'gold', '', '8100', '7000', '6000', '5000'].join(PRINT_SEP));
});

test('Buy: the Market report, 13 fields; affordable as the game works it out (AnimalMarketInfoPanel.js)', () => {
    const f = marketReportText(store(offer()), 'animal_3', 'pg1').split('|');
    assert.deepEqual(f, ['tcm1m', 'animal_3', 'animal_3', '1', '1', '0', '20000', '1200', '1', '1', '2', '0,0', 'pg1']);
    assert.equal(marketReportText(store(offer({ 'currency/conservationCredits': 1199 })), 'animal_3', 'p').split('|')[9], '0', 'one CC short');
    const cash = { [`${MROW}/auctionIsConservationCredits`]: false };
    assert.equal(marketReportText(store(offer(cash)), 'animal_3', 'p').split('|')[9], '0', 'cash: 50 for 1,200');
    assert.equal(marketReportText(store(offer({ ...cash, 'currency/hasUnlimitedCash': true })), 'animal_3', 'p').split('|')[9], '1', 'unlimited cash');
    const none = marketReportText(store({}), 'animal_3', 'p').split('|');
    assert.deepEqual(none.slice(2, 12), ['', '-', '-', '-', '-', '-', '-', '-', '-', '-,-'], 'nothing known: unknowns, not guesses');
});

test('Buy: a watch on "market:<key>" reports the Market row; any other key, the storage row', () => {
    const p = page(offer());
    createEngine(p.env).start();
    p.lua(EVENTS.watch, 'w9_1', `${MARKET_WATCH}animal_3`);
    p.advance(0);
    assert.ok(p.seen().at(-1).args[1].startsWith('tcm1m|animal_3|animal_3|1|'));
    p.lua(EVENTS.watch, 'w9_2', 'animal_7');
    p.advance(WATCH_MS);
    assert.ok(p.seen().at(-1).args[1].startsWith('tcm1|animal_7|'));
});

test('Buy: the job is one line, the row key, the print and the price', () => {
    const job = encodeJob('buy', [{ key: 'animal_3', print: 'p', price: 1200, hours: 'max' }]);
    assert.equal(job.text, ['tcm1 buy', 'animal_3 p 1200 max'].join(String.fromCharCode(10)));
});
