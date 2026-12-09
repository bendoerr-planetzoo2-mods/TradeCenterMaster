// Trade Center Master: Buy, the page side (spec 6.5; release 1 plan T12, deviation 30). No listing ID exists (plan
// deviation 25), so Buy finds the listing again: the Market shown as Refresh prices shows it, paged until a row reads as
// the listing (market.js find); then, with that page held, the engine's buy job on that row (tcm.engine.lua: select, the
// game's answer within 10 s, the game's own gate, the game's Adopt, confirmed when the row shows adopted).
// No game imports, so Node tests it.
import { marketPrint } from './engine.js';

export const QUIET_MS = 5000;   // the engine sends its state at least every second while it runs: this long without one
                                // and the page stops waiting

// One listing (a price book entry). env: { market (find), engine (run, onState), read(path, field), setTimeout,
// clearTimeout }; onUpdate(state) gets each engine state of the buy. Resolves { status, kind, detail, price }: the
// engine's result for the listing, or status 'notfound' (no row read as it), 'refused' (the engine didn't start: detail
// says why), 'noanswer' (no state at all: the run never started, nothing sent) or 'unconfirmed' (the engine went quiet
// mid-run: the Adopt may have gone, so it reads as one cut off after it; Old Man on #29)
export async function buyListing(env, listing, onUpdate = () => {}) {
    let heard = false;
    const found = await env.market.find(listing.species, listing.key, ctx => new Promise(resolve => {
        const key = ctx[ctx.length - 1];
        let req = null;
        let timer = null;
        let off = () => {};
        const end = s => {
            env.clearTimeout(timer);
            off();
            resolve(s);
        };
        const wait = () => {
            env.clearTimeout(timer);
            timer = env.setTimeout(() => end(null), QUIET_MS);
        };
        off = env.engine.onState(s => {
            if (!s || s.req !== req) return;
            heard = true;
            onUpdate(s);
            if (s.refused || s.phase !== 'running') end(s);
            else wait();
        });
        wait();
        req = env.engine.run('buy', [{ key, print: marketPrint(env.read, key), price: listing.price, hours: 'max' }]).req;
    }));
    if (!found.found) return { status: 'notfound', detail: found.reason };
    const s = found.result;
    if (!s) return heard ? { status: 'unconfirmed', detail: 'check the trade centre' } : { status: 'noanswer' };
    if (s.refused) return { status: 'refused', detail: s.message };
    const r = (Array.isArray(s.results) ? s.results : [])[0] || {};
    return { status: r.status || s.phase, kind: r.kind, detail: r.detail, price: r.price };
}
