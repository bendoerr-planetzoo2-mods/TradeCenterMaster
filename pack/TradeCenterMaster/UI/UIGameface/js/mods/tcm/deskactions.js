// Trade Center Master: the Sales Desk's actions (spec 3.6, 3.8, 3.11, 3.12; release 1 plan T9). The tabs, which
// rows each one takes, what the game pays for a quick action, and the jobs. Written new; PZ2QoL's market desk
// (d9e56bf) is the reference for the game facts only (plan 3.9):
//  - a quick action's price is known only for an animal the game has selected: Check storage's or an earlier run's
//    verdict carries it. Quick trade pays cash in hundredths (356305 is $3,563.05), Quick release whole CC (S26e);
//  - the game has no value for Rehome (spec 3.12);
//  - quick actions can't take an animal on the market or being moved; the engine checks each one again before it
//    goes, so an animal not checked yet can be ticked.
// No game imports, so Node tests it.

export const TABS = Object.freeze({ list: 'List on market', quicktrade: 'Quick trade', release: 'Quick release', rehome: 'Quick rehome' });
// the price rules the Sales Desk offers (spec 3.8; Cut mine by % is the Trades Desk's)
export const RULES = Object.freeze([
    Object.freeze({ kind: 'recommended', label: 'Recommended ±%', pct: true }),
    Object.freeze({ kind: 'suggested', label: 'Suggested' }),
    Object.freeze({ kind: 'cheapest', label: 'Match cheapest' }),
    Object.freeze({ kind: 'undercut', label: 'Undercut by %', pct: true }),
    Object.freeze({ kind: 'fixed', label: 'Fixed', price: true }),
]);
export const DURATIONS = Object.freeze({ max: 'Longest', default: 'Game default' });
export const REFUSED = Object.freeze({ leave: 'Leave it', quicktrade: 'Quick trade', release: 'Release' });
// what a run's button and progress say
export const RUN_WORDS = Object.freeze({
    check: 'Checking', list: 'Listing', quicktrade: 'Quick trading', release: 'Releasing', rehome: 'Rehoming',
});
const BUTTON_WORDS = Object.freeze({ list: 'List', quicktrade: 'Quick trade', release: 'Quick release', rehome: 'Rehome' });
export const CONFIRM_MS = 4000;    // a quick action's button asks for a second click within this

// a row a tab takes: List on market the sellable ones; a quick tab any not on the market or moving whose verdict
// allows its action, or that has none yet (the run checks it)
export function eligible(r, tab) {
    if (tab === 'list') return !r.block;
    if (r.block === 'listed' || r.block === 'moving') return false;
    const v = r.verdict;
    if (!v) return true;
    if (tab === 'quicktrade') return v.quickTrade === true;
    if (tab === 'release') return v.quickRelease === true;
    if (tab === 'rehome') return v.rehome === true;
    return false;
}

// what the game pays for the tab's quick action: { amount, cash } or null when not known
export function quickValue(r, tab) {
    const v = r.verdict;
    if (!v) return null;
    if (tab === 'quicktrade' && typeof v.quickTradePrice === 'number' && Number.isFinite(v.quickTradePrice)) {
        return { amount: v.quickTradePrice / 100, cash: true };
    }
    if (tab === 'release' && typeof v.quickReleasePrice === 'number' && Number.isFinite(v.quickReleasePrice)) {
        return { amount: v.quickReleasePrice, cash: false };
    }
    return null;
}

const groups = n => n.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// "$3,563.05", "185 CC", or "–"
export function moneyText(value) {
    if (!value) return '–';
    if (value.cash) {
        const [whole, cents] = value.amount.toFixed(2).split('.');
        return `$${groups(whole)}.${cents}`;
    }
    return `${groups(String(Math.round(value.amount)))} CC`;
}

// the quick tab's preview: one line per ticked row it takes, and the total of the known prices
export function quickSheet(rows, tab, nameOf) {
    const lines = rows.filter(r => eligible(r, tab)).map(r => ({ key: r.key, name: nameOf(r), value: quickValue(r, tab) }));
    const known = lines.filter(l => l.value);
    const total = known.length ? { amount: known.reduce((s, l) => s + l.value.amount, 0), cash: tab === 'quicktrade' } : null;
    return { lines, total, unknown: lines.length - known.length };
}

// List N's job: each ticked sellable row at its rule's price; a price of 0 is no price, so the row is left out
// (spec 3.8). priceOf(row) -> the rule's price; slotOf(row) -> the row's slot; printOf(row) -> the print of the animal
// the row shows (Kitten on #25)
export function listJob(rows, priceOf, hours, slotOf, printOf) {
    const items = [];
    const byKey = new Map();
    let left = 0;
    let total = 0;
    for (const r of rows.filter(x => eligible(x, 'list'))) {
        const price = priceOf(r);
        if (!(price > 0)) {
            left += 1;
            continue;
        }
        const key = slotOf(r);
        items.push({ key, print: printOf(r), price, hours });
        byKey.set(key, r.key);
        total += price;
    }
    return { items, byKey, left, total };
}

// a quick tab's job: each ticked row it takes, by its slot and the print of the animal it shows
export function quickJob(rows, tab, slotOf, printOf) {
    const items = [];
    const byKey = new Map();
    for (const r of rows.filter(x => eligible(x, tab))) {
        const key = slotOf(r);
        items.push({ key, print: printOf(r) });
        byKey.set(key, r.key);
    }
    return { items, byKey };
}

// the button's text: "List 3", "Quick trade 2"
export const buttonText = (tab, n) => `${BUTTON_WORDS[tab]} ${n}`;
// the armed button's text: what the second click does, "Confirm: Quick release 1" (Lilith on #25)
export const confirmText = (tab, n) => `Confirm: ${buttonText(tab, n)}`;

// a finished run's results counted by status, for the panel: "2 listed, 1 refused"
export function resultText(results) {
    const counts = new Map();
    for (const r of Array.isArray(results) ? results : []) {
        const s = r && typeof r.status === 'string' ? r.status : 'unknown';
        counts.set(s, (counts.get(s) || 0) + 1);
    }
    return [...counts].map(([s, n]) => `${n} ${s}`).join(', ');
}
