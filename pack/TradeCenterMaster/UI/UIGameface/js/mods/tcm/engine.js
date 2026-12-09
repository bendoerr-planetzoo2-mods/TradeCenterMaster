// Trade Center Master: the page side of the listing engine (spec 7; release 1 plan T4). Written new;
// PZ2QoL's lister (d9e56bf) is the reference for the game facts only (plan 3.9).
//
// The engine runs in Lua (tcm.engine.lua). In game Lua never sees the storage selection, so while the engine
// watches a row (TCM_EngineWatch id, key) this page reports, every 100 ms, the selection, what the game allows
// for it and the price limits (TCM_EngineSeen id, text). Starting and stopping a run, and its state, go through
// the same events: TCM_EngineHello -> TCM_EngineCaps, TCM_EngineStart -> TCM_EngineState, TCM_EngineStop.
// No game imports at the top: the game's DataStore is loaded only in the game, so Node tests this.

export const EVENTS = Object.freeze({
    hello: 'TCM_EngineHello', caps: 'TCM_EngineCaps', start: 'TCM_EngineStart', stop: 'TCM_EngineStop',
    state: 'TCM_EngineState', watch: 'TCM_EngineWatch', seen: 'TCM_EngineSeen',
});
export const WATCH_MS = 100;        // how often a watched row is reported
export const WATCH_LIMIT_MS = 60000; // a watch Lua doesn't renew stops after this
export const ANSWER_MS = 2500;       // a hello Lua doesn't answer gives null

const STORAGE = ['hubAnimalsData', 'animalStorageData'];
const ACTIONS = ['hubAnimalsData', 'animalStorageData', 'actions'];
const LISTING = ['animalTradeListingData'];
const NETWORK = ['hubAnimalsData', 'network'];
const GENES = ['size', 'longevity', 'fertility', 'immunity'];
const rowPath = key => ['hubAnimalsData', 'animalStorageData', 'list', key];
const MARKET = ['hubAnimalsData', 'animalMarketData'];
const MARKET_ACTIONS = ['hubAnimalsData', 'animalMarketData', 'actions'];
const CURRENCY = ['currency'];
const marketPath = key => ['hubAnimalsData', 'animalMarketData', 'list', key];
// a watch on a Market row (Buy, tcm.engine.lua) names its key with this
export const MARKET_WATCH = 'market:';

// a row's or field's value as text, as Lua writes it: whole numbers without a decimal point
function text(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
    if (v === undefined || v === null) return '';
    return String(v);
}

const flag = v => (v === true ? '1' : v === false ? '0' : '-');
const num = v => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '-');
const enc = v => encodeURIComponent(text(v));

// The fingerprint's separator: byte 31, the unit separator. Player names carry "|" ("[STRING_LITERAL:Value=|Zeinab|]",
// S26a 4.2), which split such a name into more fields. A byte 31 in a field becomes a space, as in Lua
// (tcm.engine.lua PRINT_SEP).
export const PRINT_SEP = '\x1f';
const printField = v => text(v).replace(/\x1f/g, ' ');

// The row's fingerprint, as the engine checks it (tcm.engine.lua rowPrint): species, name, sex, maturity,
// medal, colour morph, the four genes x 10,000. read(path, field) is the game's DataStore; path: the list's row
// path, storage's when left out.
export function fingerprint(read, key, path = rowPath) {
    const r = path(key);
    const parts = ['species', 'name', 'gender', 'maturity', 'ratings', 'colormorphLabel'].map(f => printField(read(r, f)));
    for (const g of GENES) {
        const v = read([...r, 'genetics', g], 'value');
        parts.push(typeof v === 'number' && Number.isFinite(v) ? String(Math.floor(v * 10000 + 0.5)) : '');
    }
    return parts.join(PRINT_SEP);
}

// The same print from a row's values as BEAST's data layer read them (a field by its name, a gene as
// "genetics/<id>/value"): the animal the desk showed and the player ticked, not whoever the game has put in its slot
// since. A desk job takes its print from the row, so a slot handed to another animal fails the engine's check, or the
// engine finds the animal again by its print (Kitten on #25)
export function printOfValues(values) {
    const v = values || {};
    const base = rowPath('').length;
    return fingerprint((path, field) => v[[...path.slice(base), field].join('/')], '');
}

// The same print of a row of the Market's list on show (Buy)
export const marketPrint = (read, key) => fingerprint(read, key, marketPath);

// The job: "tcm1 <mode>[ onrefused=quicktrade|release]", then "<key> <fingerprint%> <price|-> <hours>" per
// animal. mode: list, check, quicktrade, release, rehome, unlist. items: [{ key, print, price, hours }]; price
// 0 or none is "-" (spec 3.8: the engine never lists without a price). opts.onRefused (a list only, spec 5.2
// If refused): 'quicktrade' or 'release'. A key the engine can't take is left out and named in skipped; items are the
// ones sent, in the job's order: the run's results come back in that order (tcm.engine.lua stateJson), each under the
// slot the engine found the animal at, which may not be the slot sent (locate; Old Man on #26).
export const ON_REFUSED = Object.freeze(['quicktrade', 'release']);
export function encodeJob(mode, items, opts = {}) {
    const onRefused = mode === 'list' && ON_REFUSED.includes(opts.onRefused) ? ` onrefused=${opts.onRefused}` : '';
    const lines = [`tcm1 ${mode}${onRefused}`];
    const skipped = [];
    const sent = [];
    const seen = new Set();
    for (const it of items) {
        // a slot the job already holds is left out here, as the engine would drop it without a word (tcm.engine.lua
        // parseJob): items must be the job's lines exactly, or results matched by place shift (Old Man on #26)
        if (!it || typeof it.key !== 'string' || !/^[A-Za-z0-9_]+$/.test(it.key) || typeof it.print !== 'string' || seen.has(it.key)) {
            skipped.push(it && it.key);
            continue;
        }
        seen.add(it.key);
        sent.push(it);
        const price = it.price > 0 ? String(Math.round(it.price)) : '-';
        const hours = it.hours === 'default' || typeof it.hours === 'number' ? String(it.hours) : 'max';
        lines.push(`${it.key} ${encodeURIComponent(it.print)} ${price} ${hours}`);
    }
    return { text: lines.join('\n'), skipped, items: sent };
}

// The report on a watched row (tcm.engine.lua parseSeen: 17 fields).
export function reportText(read, key, pageId, rows) {
    const sel = read(STORAGE, 'selectedAnimalIDs');
    const selText = Array.isArray(sel) ? sel.map(s => text(s).replace(/[|,\s]/g, '')).join(',') : '?';
    const limits = ['tradePriceMin', 'tradePriceMax', 'tradePriceDefault', 'tradeDurationMin', 'tradeDurationMax', 'tradeDurationDefault']
        .map(f => num(read(LISTING, f))).join(',');
    const a = f => read(ACTIONS, f);
    return [
        'tcm1', text(key).replace(/[|,\s]/g, ''), selText,
        flag(a('tradeAllowed')), limits, enc(a('tradeDisallowedReason')),
        flag(a('quickTradeAllowed')), enc(a('quickTradeDisallowedReason')), enc(a('quickTradeValue')),
        flag(a('quickReleaseAllowed')), enc(a('quickReleaseDisallowedReason')), enc(a('quickReleaseValue')),
        flag(a('rehomeAllowed')),
        `${num(read(LISTING, 'quickTradePrice'))},${num(read(LISTING, 'quickReleasePrice'))}`,
        `${flag(read(NETWORK, 'connectingAction'))},${flag(read(NETWORK, 'loadingItems'))}`,
        text(pageId).replace(/[|,\s]/g, ''), typeof rows === 'number' ? String(rows) : '-',
    ].join('|');
}

// The report on a watched Market row (tcm.engine.lua parseMarketSeen: 13 fields): the game's selected id, its market
// actions, the row's researched, adopted, time left, asking price and currency, whether the player can afford it as the
// game's Adopt button works it out (AnimalMarketInfoPanel.js:197-202; SimulationDataModel.js canAffordCash,
// canAffordConservationCredits), the rank it needs, the network.
export function marketReportText(read, key, pageId) {
    const r = marketPath(key);
    const price = read(r, 'auctionPrice');
    const p = typeof price === 'number' && Number.isFinite(price) ? price : 0;
    const isCC = read(r, 'auctionIsConservationCredits');
    const credits = read(CURRENCY, 'conservationCredits');
    const cash = read(CURRENCY, 'cash');
    const afford = isCC === true ? typeof credits === 'number' && credits >= p
        : isCC === false ? read(CURRENCY, 'hasUnlimitedCash') === true || (typeof cash === 'number' && cash >= p) : undefined;
    return [
        'tcm1m', text(key).replace(/[|,\s]/g, ''), enc(read(MARKET, 'selectedAnimalID')), flag(read(MARKET_ACTIONS, 'adoptAllowed')),
        flag(read(r, 'isResearched')), flag(read(r, 'isAdopted')), num(read(r, 'auctionTimerSeconds')), num(price), flag(isCC),
        flag(afford), num(read(r, 'accreditationRankRequired')),
        `${flag(read(NETWORK, 'connectingAction'))},${flag(read(NETWORK, 'loadingItems'))}`,
        text(pageId).replace(/[|,\s]/g, ''),
    ].join('|');
}

// env: { engine: { on, trigger }, read(path, field), rows() (storage rows, optional), now(), setInterval,
//        clearInterval, setTimeout, clearTimeout, pageId }
export function createEngine(env) {
    let watchTimer = null;
    let watchId = '';
    let watchKey = '';
    let watchUntil = 0;
    let nReq = 0;
    let state = null;
    const stateFns = new Set();
    const asks = new Map(); // req -> resolve
    // the length of each listing this page's list runs made, by its animal's print: the Trades Desk's time up. The
    // game's default listing is 6 h, its longest 12 h (BEAST S27, S26a); a listing TCM didn't make is taken as 12 h.
    // In memory, for this run of the game; an unlist this page made drops the animal's entry (Old Man on #27), as does
    // the Trades Desk seeing the animal back in storage, so an expired listing listed again by the game's own Trade
    // doesn't inherit it (Lilith on #27)
    const sentLists = new Map(); // req -> { mode, items } of a list or unlist run
    const lengths = new Map();   // print -> hours

    function stopWatch() {
        if (watchTimer !== null) env.clearInterval(watchTimer);
        watchTimer = null;
        watchId = '';
        watchKey = '';
    }

    function report() {
        if (!watchId) return;
        if (env.now() > watchUntil) {
            stopWatch();
            return;
        }
        let rows;
        try {
            rows = typeof env.rows === 'function' ? env.rows() : undefined;
        } catch (e) {
            rows = undefined;
        }
        try {
            const text = watchKey.startsWith(MARKET_WATCH)
                ? marketReportText(env.read, watchKey.slice(MARKET_WATCH.length), env.pageId)
                : reportText(env.read, watchKey, env.pageId, rows);
            env.engine.trigger(EVENTS.seen, watchId, text);
        } catch (e) {
            // the next report tries again
        }
    }

    function onWatch(id, key) {
        if (!id) {
            stopWatch();
            return;
        }
        watchId = String(id);
        watchKey = String(key || '');
        watchUntil = env.now() + WATCH_LIMIT_MS;
        if (watchTimer === null) watchTimer = env.setInterval(report, WATCH_MS);
        // not from inside the handler: Gameface loses a trigger started there (BEAST beast.js)
        env.setTimeout(report, 0);
    }

    function parse(arg) {
        if (typeof arg !== 'string') return arg && typeof arg === 'object' ? arg : null;
        try {
            return JSON.parse(arg);
        } catch (e) {
            return null;
        }
    }

    function onState(arg) {
        const s = parse(arg);
        if (!s) return;
        // a refused Start (a run already going) says nothing about the run: its watch goes on
        if (!s.refused) {
            state = s;
            if (s.phase !== 'running') stopWatch();
            const sent = s.phase !== 'running' ? sentLists.get(s.req) : undefined;
            if (sent) {
                sentLists.delete(s.req);
                // results by their place in the job (encodeJob); before the listeners, so a desk redrawn on this state
                // already has them
                (Array.isArray(s.results) ? s.results : []).forEach((r, i) => {
                    const it = sent.items[i];
                    if (!r || !it) return;
                    if (sent.mode === 'list' && r.status === 'listed' && r.hours > 0) lengths.set(it.print, r.hours);
                    if (sent.mode === 'unlist' && r.status === 'unlisted') lengths.delete(it.print);
                });
            }
        }
        for (const fn of [...stateFns]) {
            try {
                fn(s);
            } catch (e) {
                // one listener never stops another
            }
        }
    }

    function onCaps(req, arg) {
        const resolve = asks.get(req);
        if (resolve) {
            asks.delete(req);
            resolve(parse(arg));
        }
    }

    function nextReq(prefix) {
        nReq += 1;
        return `${prefix}${env.pageId}_${nReq}`;
    }

    return {
        start() {
            env.engine.on(EVENTS.watch, onWatch);
            env.engine.on(EVENTS.state, onState);
            env.engine.on(EVENTS.caps, onCaps);
        },
        // what the engine can do now: { ok, missing, storage, online, running, version }, or null
        hello() {
            const req = nextReq('L');
            return new Promise(resolve => {
                asks.set(req, resolve);
                env.setTimeout(() => {
                    if (asks.has(req)) {
                        asks.delete(req);
                        resolve(null);
                    }
                }, ANSWER_MS);
                env.engine.trigger(EVENTS.hello, req);
            });
        },
        // a run: mode list, check, quicktrade, release, rehome, unlist or buy; items [{ key, print, price, hours }];
        // opts.onRefused for a list. The req (it names this page: quick and unlist runs take only its reports),
        // the keys left out, and the items sent, in the order the results come back
        run(mode, items, opts) {
            const job = encodeJob(mode, items, opts);
            const req = nextReq('R');
            if (mode === 'list' || mode === 'unlist') sentLists.set(req, { mode, items: job.items });
            env.engine.trigger(EVENTS.start, req, job.text);
            return { req, skipped: job.skipped, items: job.items };
        },
        stop() {
            env.engine.trigger(EVENTS.stop);
        },
        // fn(state) on each state Lua sends; returns its remover
        onState(fn) {
            stateFns.add(fn);
            return () => stateFns.delete(fn);
        },
        state: () => state,
        // the hours a listing of this animal was made for by this page, or undefined
        listedHours: print => lengths.get(print),
        forgetListed: print => lengths.delete(print),
        watching: () => (watchId ? { id: watchId, key: watchKey } : null),
    };
}

// the page's engine, once BEAST has started the mod
let current = null;
export function tcmEngine() {
    return current;
}

// BEAST calls it once the script has imported (beast.js): a rejection fails the mod, reported
export async function start(mod) {
    const DS = await import('/js/common/core/DataStore.js');
    // the storage list's rows as this page sees them: the quick calls wait for its count to settle
    // (Lua's read of the list during the game's rebuild crashed the game; PZ2QoL's listerlua.js)
    const { DataStoreCollection } = await import('/js/common/data/DataStoreCollection.js');
    const storage = new DataStoreCollection(['hubAnimalsData', 'animalStorageData', 'list']);
    const read = (path, field) => {
        try {
            return DS.getValue(path, field);
        } catch (e) {
            return undefined;
        }
    };
    current = createEngine({
        engine: globalThis.engine, read, now: () => Date.now(),
        setInterval: (fn, n) => globalThis.setInterval(fn, n), clearInterval: id => globalThis.clearInterval(id),
        setTimeout: (fn, n) => globalThis.setTimeout(fn, n), clearTimeout: id => globalThis.clearTimeout(id),
        pageId: Math.random().toString(36).slice(2, 7),
        rows: () => storage.length,
    });
    current.start();
    return current;
}
