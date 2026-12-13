// Trade Center Master: the Market Insights page (spec 6.1-6.4, 6.6; release 1 plan T11). A BEAST page (E1) opened from a
// the third of TCM's buttons in the Storage and Trading tabs' headers (toolbar.js), or from Quick List's magnifier for
// the selected animal.
// BEAST draws the frame: the icon and title "TCM Market Insights", the gear and the X; Esc closes the page.
//
// One species at a time. On the left the species in the price book with their listings known (the median price and how
// long ago they were checked in its tooltip), then the species in storage the book hasn't seen. On top the Market pane
// (freshness, your listings' count and Refresh prices, the chart, Prices by group, What lists for more) and the Animal
// pane (the animal, its genetics, the price steps, every price with its place in line, the confidence); below, the
// animal list: Storage, My listings, Market.
// - Prices by group and the Animal pane's genetics fold into one row each, as the game's Market filter's Genetics row
//   (UI list items 91, 92); closed at first, each keeps its state while the page is open, nothing saved.
// - The book holds CC listings from players only, the player's own never among them (6.2), and only what Refresh prices
//   read (6.8): a species not refreshed shows no market.
// - The chart (chart.js) in a tan "Market prices" panel as the Animal pane's, the axis choice and Bargains in its heading
//   row (UI list item 81).
// - Bargains (6.5): a listing at least bargainPct% under its own Recommended, at Medium or High confidence; the game's
//   on/off toggle in the chart's heading and a chip in the Market tab show only them. The Market tab has each listing's margin (what it would list at under the
//   default price, less its asking price) and sorts by it, and leaves out the player's own (T12).
// - Buy (6.5): the Animal pane's button for a market listing (buy.js; plan deviation 30), one click for the player
//   (spec 6.5; agent notes: no second-click confirms); disabled while a run or a refresh goes and from the click until
//   the game answers; the live price once the game has selected the listing.
// - A storage animal chosen (in the list, or the selected one the page opens on) is checked, as a tick on the Sales Desk
//   checks it: the engine's check job selects it in the game's list and reads what Quick trade and Quick release pay;
//   "checking…" meanwhile (UI list item 76).
// - The Animal pane as the game's animal panel (UI list items 78, 79): its header band, the life-stage Timeline, the
//   info cards, the gene pills, the price panels (look.js).
// - Your past sales from the game's trade history wait for a check of its rows in the game (plan deviation 29).
// - No explanations (spec 1.3): labels, numbers and tooltips.
// No game imports at the top, so Node tests it.
import { cells, deskRow, geneOf, GENE_ICONS, MATURITY_ICONS, MEDAL_ICONS, SEX_LOOK } from './deskrows.js';
import { byPlace, moneyText } from './deskactions.js';
import { ago, ruleOf } from './quicklist.js';
import { createTips, deskVerdict, printOfRow } from './salesdesk.js';
import { KINDS, MARKET_ROOT, STORAGE_ROOT, toolbarOf } from './toolbar.js';
import { CC_ICON, COLUMN_LOOK, CONFIDENCE_BARS, createLook, MORPH_ICON, scrollPane, timelineOf } from './look.js';
import { CONFIDENCE_LEVELS } from './deskrows.js';
import { isListing } from './reprice.js';
import { lifeStagesOf, speciesId } from './species.js';
import { countedGenes } from './genes.js';
import { Maturity } from './animal.js';
import { buildChart } from './chart.js';
import { recommend, comparables } from './pricing.js';
import { buyListing } from './buy.js';
import { createDeskParts, createPriceRefresh } from './deskparts.js';
import {
    AXES, axisValue, BARGAIN_PCT, bargainOf, cc, CHART_GROUPS, confidenceDrivers, everyPrice, fitName, fitNameEm, inGroup,
    listsForMore, morphShort, paneTips, placeTip, priceGroups, priceLine, priceSteps, ruleText, speciesList, speciesRows,
    STAT_TIPS, timesOf,
} from './marketstats.js';

export const PAGE = 'MarketInsights';
export const TABS = Object.freeze({ storage: 'Storage', mine: 'My listings', market: 'Market' });
const WHEEL_PX = 90;
const CONFIDENCE_WORDS = { high: 'High', medium: 'Medium', low: 'Low', none: 'None' };
const OWN_WEIGHT = Object.freeze({ price: 'BEAST_strong', quick: 'BEAST_strong', asking: 'BEAST_strong', vs: 'BEAST_soft', margin: 'BEAST_strong' });
const pctText = f => (f == null ? '–' : `${f > 0 ? '+' : f < 0 ? '−' : '±'}${Math.abs(Math.round(f * 100))}%`);
// the list's columns per tab: the animal's in the shared look (look.js), the tab's own as words (UI pass step 4)
export const COLUMNS = {
    storage: [['animal', 'Animal'], ['sex', 'Sex'], ['age', 'Age'], ['rating', 'Rating'], ['genes', 'Genes'], ['v', 'V'], ['l', 'L'], ['f', 'F'],
        ['i', 'I'], ['morph', 'Colour morph'], ['price', 'Recommended'], ['confidence', 'Confidence'], ['quick', 'Quick trade']],
    mine: [['animal', 'Animal'], ['sex', 'Sex'], ['age', 'Age'], ['rating', 'Rating'], ['genes', 'Genes'], ['v', 'V'], ['l', 'L'], ['f', 'F'],
        ['i', 'I'], ['morph', 'Colour morph'], ['asking', 'Asking'], ['vs', 'vs Recommended']],
    market: [['animal', 'Animal'], ['sex', 'Sex'], ['age', 'Age'], ['rating', 'Rating'], ['genes', 'Genes'], ['v', 'V'], ['l', 'L'], ['f', 'F'],
        ['i', 'I'], ['morph', 'Colour morph'], ['asking', 'Asking'], ['vs', 'vs curve'], ['margin', 'Margin']],
};
// "+450 · +35%", "−120 · −8%", "–"
const marginText = b => (b.margin == null ? '–'
    : `${b.margin > 0 ? '+' : b.margin < 0 ? '−' : '±'}${b.margin ? cc(Math.abs(b.margin)) : '0'} · ${pctText(b.marginPct)}`);
// a buy's end on its button (spec 1.3: words, no sentences); the game's reasons come as its own text. A timeout comes
// only after the Adopt, which may have gone through: it reads as unconfirmed (Old Man on #29)
const BUY_WORDS = Object.freeze({ bought: 'Bought', notfound: 'Not found', noanswer: 'No answer', timeout: 'Check the trade centre',
    refused: 'Refused', unconfirmed: 'Check the trade centre', stopped: 'Stopped', failed: 'Failed' });
// the ends after which the CC may be spent: the button stays off for that listing
const SPENT = Object.freeze(['bought', 'timeout', 'unconfirmed']);
const SKIP_WORDS = Object.freeze({ adopted: 'Adopted', notallowed: 'Not allowed', noanswer: 'No answer', changed: 'Not found',
    gone: 'Not found', busy: 'Busy', unselectable: 'No answer' });
// the Animal pane's icons, the game's own: Average genetics' (the Market filter's Genetics row, AnimalOverviewCard.js);
// Buy's, as the game's Adopt (AnimalMarketInfoPanel.js: IconTrade, the CC cutout before the price); Quick trade's and
// Quick release's, the icons the game's trade options show for each (AnimalStorageInfoPanel.js tradeCompleteIcon)
const GENETICS_ICON = 'img/icons/IconGenetics.svg';
const BUY_ICON = 'img/icons/IconTrade.svg';
const CC_CUTOUT = 'img/icons/Icon_ConservationCutout.svg';
const QUICK_ICONS = Object.freeze({ trade: 'img/icons/IconTrade.svg', release: 'img/icons/IconReleaseToWild.svg' });
// the gene rows in the list's order, V L F I, as the approved mock-up (the game's Compare Mates puts Longevity first)
const GENE_ROWS = Object.freeze([['size', 'Vitality', 'v'], ['longevity', 'Longevity', 'l'], ['fertility', 'Fertility', 'f'], ['immunity', 'Immunity', 'i']]);
// the price steps that are CC amounts: the game's CC leaf before them
const CC_STEPS = Object.freeze(['median', 'fitted', 'range', 'limits']);

// a book entry as the desk rows' cells read an animal
export function listingRow(l) {
    return {
        key: l.key, species: l.species, age: typeof l.age === 'number' ? l.age : null, medal: l.medal, price: l.price, confidence: 'none', block: null,
        animal: { name: l.name, species: l.species, sex: l.sex, maturity: l.maturity, isShoal: l.isShoal, isExhibit: l.isExhibit,
            medal: l.medal, colourMorph: l.colourMorph, genes: l.genes || {}, score: l.score, price: l.price, isCC: true },
    };
}

// env: { document, page, data() -> BEAST's storage rows, book() -> the price book, names: { animal, species, morph, problem },
//        market (tcmMarket: refresh, busy), setting(key), verdictOf(rowKey), selectedSlot() -> the storage panel's
//        selected slot, limits() -> the game's limits for it { min, max, def }, buy(listing, onUpdate) -> a buy's end
//        (buy.js buyListing), running() -> an engine run goes, engine (tcmEngine: run), printOf(row) -> the print of the
//        row's animal, addTip, hideTip, report, now(), setTimeout, iconOf(context) -> a storage row's portrait
//        file name }
// when a scrolling box measures itself again after a draw, ms (S33f: its bar showed only after the first wheel)
export const LAYOUT_RECHECK_MS = Object.freeze([0, 60, 250, 800]);

export function createInsights(env) {
    const doc = env.document;
    let species = null;             // the species id shown
    let axis = 'score';
    let tab = 'storage';
    let focus = null;               // { kind: 'storage', rowKey } | { kind: 'market', listing }
    let bargainsOnly = false;       // the Bargains filter, on the chart and in the Market tab
    let group = 'all';              // the chart's group (marketstats.js CHART_GROUPS): its dots, typical price and the stats
    // the rows that fold (UI list items 91, 92): open or not while the page is open; closed again each time it opens
    const folds = { genetics: false, prices: false };
    let buying = null;             // the buy going: { key, price } (price: the live one, once the game selected it)
    const outcomes = new Map();     // listing key -> its last buy's end (buy.js)
    let rowsSig = '';              // what the page shows of storage, at the last redraw
    const scrolls = { market: 0, animal: 0, list: 0, species: 0 };
    let speciesSearch = '';         // Species Search's text (UI list item 99)
    let plotRatio = 0;              // the chart's plot, its height over its width as last measured (chart.js fit)
    // a storage animal chosen is checked, as ticking one on the Sales Desk checks it (UI list item 76): the engine selects
    // it in the game's list and reads what the game allows and pays. Its verdict kept here by the row's key, beside the
    // Sales Desk's
    const verdicts = new Map();     // row key -> the engine's verdict, from this page's checks
    const tried = new Set();        // row keys checked or refused since last chosen: not again until chosen again
    let wanted = null;              // the row key waiting for its check (a run or a refresh going)
    let check = null;               // the check going: { req, rowKey }

    function el(tag, cls, text) {
        const e = doc.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }
    const div = (cls, text) => el('div', cls, text);
    const look = createLook(doc);
    // the desks' parts: Refresh prices' button below, Species Search (UI list item 99)
    const parts = createDeskParts({ doc, env, look });
    // Refresh prices as the desks' (deskparts.js; UI list item 68): the game's Refresh List button with its icon and
    // words, its tooltip how old the species' prices are, faded while a refresh pages the Market; here it refreshes the
    // one species shown. The page has no panel for its progress: the button says it is refreshing
    const refresher = createPriceRefresh({
        env, parts, look, who: 'Market Insights',
        idle: () => !check,
        render: () => render(),
        renderPanel: () => {},
        typing: () => false,
        // a check that waited for the Market
        ended: () => startCheck(),
        done: () => render(),
    });
    const refreshing = () => refresher.going();

    // a choice: an option of the game's segmented toggle, Rose Pink when chosen (as the desks')
    function chip(label, on, fn) {
        const c = div(`BEAST_option TradeCenterMaster_pick${on ? ' BEAST_on TradeCenterMaster_on' : ''}`, label);
        c.addEventListener('click', fn);
        return c;
    }
    function toggle(items, cls = '') {
        const t = div(`BEAST_toggle TradeCenterMaster_toggle${cls ? ` ${cls}` : ''}`);
        for (const i of items) t.appendChild(i);
        return t;
    }

    // a box whose content scrolls by the wheel (Gameface scrolls an overflow: hidden box by scrollTop), with the game's
    // scrollbar at its right edge while its content is taller than it (look.js; UI list item 75). root takes the box's
    // place in the pane. A tooltip shown goes when the box scrolls: its element moves away under it and never gets its
    // mouseleave, so the colour morph's stayed while the Animal pane scrolled to Prices (UI list item 94)
    function scroller(cls, which) {
        const vp = div(`TradeCenterMaster_viewport ${cls}`);
        const content = div('TradeCenterMaster_content');
        vp.appendChild(content);
        const { root, bar } = scrollPane(doc, vp);
        vp.addEventListener('wheel', e => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof env.hideTip === 'function') env.hideTip();
            const r = vp.getBoundingClientRect ? vp.getBoundingClientRect() : { height: 0 };
            const max = Math.max(0, (vp.scrollHeight || 0) - r.height);
            vp.scrollTop = Math.max(0, Math.min(max, (vp.scrollTop || 0) + (e.deltaY > 0 ? WHEEL_PX : -WHEEL_PX)));
            scrolls[which] = vp.scrollTop;
            bar.update();
        });
        // measured again as the game lays the page out: drawn at once the box can read 0 high, and the bar stayed
        // hidden until the first wheel (S33f)
        for (const ms of LAYOUT_RECHECK_MS) {
            env.setTimeout(() => {
                vp.scrollTop = scrolls[which];
                bar.update();
            }, ms);
        }
        return { root, vp, content, bar };
    }

    const book = () => env.book();
    const listings = () => {
        const b = book();
        return b && species ? b.forSpecies(species) : [];
    };
    const deskRows = () => {
        const out = [];
        for (const d of env.data()) {
            const r = deskRow(d, {});
            if (r) {
                r.displayName = env.names.animal(r.animal.name);
                out.push(r);
            }
        }
        return out;
    };
    const ofSpecies = rows => rows.filter(r => speciesId(r.species) === species);
    const rawSpecies = () => {
        const l = listings()[0];
        if (l) return l.species;
        const r = deskRows().find(x => speciesId(x.species) === species);
        if (r) return r.species;
        // a species with no listing and no animal: its name in the game's species list (UI list item 99)
        const g = allSpecies().find(x => x.id === species);
        return g ? g.raw : species;
    };
    // every species the game lists (market.js speciesAll), or none before the Market's module has started
    const allSpecies = () => (env.market && typeof env.market.speciesAll === 'function' ? env.market.speciesAll() : []);
    const rule = () => (typeof env.setting === 'function' ? ruleOf(env.setting) : { kind: 'recommended', pct: -3 });
    // the game's limits for a storage row, when it is the storage panel's selected animal (the only one the game gives them
    // for); so the ring, the list and the steps agree on its Recommended (Old Man on #28)
    const limitsFor = r => (r && env.selectedSlot() === r.context[r.context.length - 1] ? env.limits() || {} : {});
    const focusRow = () => (focus && focus.kind === 'storage' ? ofSpecies(deskRows()).find(x => x.key === focus.rowKey) : null);
    const bargainPct = () => {
        const v = typeof env.setting === 'function' ? env.setting('bargainPct') : undefined;
        return typeof v === 'number' && Number.isFinite(v) ? v : BARGAIN_PCT;
    };
    // the Market tab's listings, the player's own left out (6.5), each with its bargain and margin, best margin first.
    // Worked out again only when the species' refresh, the default rule or the Bargains setting changes: two Recommended
    // prices a listing on every redraw made one 108 ms frame on 88 listings (S28)
    let bargainCache = { key: null, rows: [] };
    function marketRows(list) {
        const r = rule();
        const pct = bargainPct();
        const b = book();
        const key = JSON.stringify([species, b && species ? b.refreshedAt(species) : null, list.length, r, pct]);
        if (bargainCache.key !== key) {
            bargainCache = {
                key,
                rows: list.filter(l => l.isOwn !== true).map(l => ({ l, b: bargainOf(l, list, r, pct) }))
                    .sort((x, y) => (y.b.margin ?? -Infinity) - (x.b.margin ?? -Infinity)),
            };
        }
        return bargainCache.rows;
    }
    const flipBargains = () => { bargainsOnly = !bargainsOnly; render(); };
    const flipFold = k => { folds[k] = !folds[k]; render(); };
    const bargainsChip = () => chip('Bargains', bargainsOnly, flipBargains);

    // ----- checks (UI list item 76)
    const verdictFor = r => (r ? verdicts.get(r.key) || env.verdictOf(r.key) : undefined);
    // what a check can read: not on the market, not moving (the Sales Desk's check skips the same)
    const checkable = r => !!r && !isListing(r) && r.block !== 'listed' && r.block !== 'moving';
    const checking = r => !!r && !verdictFor(r) && ((check && check.rowKey === r.key) || wanted === r.key);
    // the animal in the Animal pane, checked once: queued behind a run or a refresh going. Not the game's selected animal
    // while the game gives its quick prices: the pane shows the game's own (S28a)
    function ensureChecked(r) {
        if (!env.engine || !checkable(r) || verdictFor(r) || tried.has(r.key)) return;
        const lim = limitsFor(r);
        if (typeof lim.quickTrade === 'number' && typeof lim.quickRelease === 'number') return;
        wanted = r.key;
        startCheck();
    }
    // only while the page shows: a check selects the animal in the game's list
    function startCheck() {
        if (check || !wanted || !env.engine || !env.page.isShown()) return;
        if ((typeof env.running === 'function' && env.running()) || refreshing() || (env.market && env.market.busy())) return;
        const r = deskRows().find(x => x.key === wanted);
        wanted = null;
        if (!checkable(r) || verdictFor(r)) return;
        tried.add(r.key);
        const print = typeof env.printOf === 'function' ? env.printOf(r) : '';
        if (typeof print !== 'string' || !print) return;
        const started = env.engine.run('check', [{ rowKey: r.key, key: r.context[r.context.length - 1], print }]);
        if (!started || !Array.isArray(started.items) || !started.items.length) return;
        check = { req: started.req, rowKey: r.key };
        env.report('info', `Market Insights: checking ${r.displayName}`);
    }
    // the engine's state: this page's check's verdict, and its end; another's run ended lets a waiting check go
    function onState(s) {
        if (!s) return;
        if (check && s.req === check.req) {
            if (!s.refused) {
                for (const [rowKey, res] of byPlace([check.rowKey], s.results)) {
                    if (rowKey && res && res.verdict && typeof res.verdict === 'object') verdicts.set(rowKey, res.verdict);
                }
                if (s.phase === 'running') return;
            }
            check = null;
            startCheck();
            render();
            return;
        }
        if (wanted && !s.refused && s.phase !== 'running') {
            startCheck();
            render();
        }
    }
    // a storage animal chosen again may be checked again
    function choose(f) {
        focus = f;
        if (f && f.kind === 'storage') tried.delete(f.rowKey);
    }

    // ----- the left column: every species, as the game's Zoopedia lists them (UI list item 99): Species Search over a
    // well of rows, the species in Animal Storage first ("In storage"), then "All species", each group A to Z. A row is
    // the Zoopedia's (AnimalListButton): the species' small portrait over the pill's left end, its name bold, cut with
    // "…" to its width (fitNameEm; the game draws none), how many are in storage under it, and at the right its listings
    // known ("–" until refreshed; the median and the age in the tooltip, UI list item 62). The search redraws only the
    // list, so the box keeps its caret
    // the name's room in ems of its bold font, beside a three-figure count (S35b, measured in the game: the name at
    // 14.7px, its room 152px beside "–", 17.8px less beside "888", 5.4px more for the row's 0.5556rem right inset: 9.5em),
    // less 0.2em to spare; the same room whatever the count, so a name doesn't change when its count arrives
    const SPECIES_NAME_EM = 9.3;
    function speciesColumn() {
        const col = div('TradeCenterMaster_species TradeCenterMaster_spList');
        col.appendChild(parts.searchField(() => speciesSearch, v => {
            speciesSearch = v;
            scrolls.species = 0;
            drawSpecies();
        }, 'Species Search'));
        const well = scroller('TradeCenterMaster_spWell', 'species');
        col.appendChild(well.root);
        speciesBox = well;
        drawSpecies();
        return col;
    }
    let speciesBox = null;          // the list's scroller, so the search redraws only it
    function drawSpecies() {
        if (!speciesBox) return;
        const { content, vp, bar } = speciesBox;
        while (content.firstChild) content.removeChild(content.firstChild);
        const b = book();
        const stored = new Map();
        for (const r of deskRows()) {
            const id = speciesId(r.species);
            const st = stored.get(id) || { raw: r.species, count: 0, icon: undefined };
            st.count += 1;
            if (!st.icon && typeof env.iconOf === 'function') st.icon = env.iconOf(r.context);
            stored.set(id, st);
        }
        const groups = speciesList(allSpecies(), stored, b ? speciesRows(b) : [], raw => env.names.species(raw));
        const q = speciesSearch.trim().toLowerCase();
        const match = r => !q || r.name.toLowerCase().includes(q);
        let shown = 0;
        for (const [title, rows] of [['In storage', groups.stored], ['All species', groups.rest]]) {
            const list = rows.filter(match);
            if (!list.length) continue;
            content.appendChild(div('TradeCenterMaster_groupHead BEAST_label BEAST_soft TradeCenterMaster_spHead', title));
            for (const s of list) content.appendChild(speciesRow(s));
            shown += list.length;
        }
        if (!shown) content.appendChild(div('TradeCenterMaster_spNone BEAST_text BEAST_soft', 'No species match'));
        vp.scrollTop = scrolls.species;
        bar.update();
    }
    function speciesRow(s) {
        const line = div(`TradeCenterMaster_spRow${species === s.species ? ' TradeCenterMaster_on' : ''}`);
        line.appendChild(div('TradeCenterMaster_spPill'));
        // the portrait: the game's sticker (white disc, the inner shape in the land green) and the species' picture;
        // a species no row has shown gets its female picture's name, the game's usual one (thumbnail_<id>_f_normal)
        const portrait = div('TradeCenterMaster_spPortrait');
        const sticker = div('TradeCenterMaster_spSticker');
        sticker.appendChild(div('TradeCenterMaster_spShape'));
        portrait.appendChild(sticker);
        const art = div('TradeCenterMaster_spArt');
        const file = s.icon || `thumbnail_${s.species}_f_normal`;
        art.style.backgroundImage = `url(/img/AnimalThumbnails/Textures/${file}.png)`;
        portrait.appendChild(art);
        line.appendChild(portrait);
        const inner = div('TradeCenterMaster_spInner');
        const text = div('TradeCenterMaster_spText');
        const shown = fitNameEm(s.name, SPECIES_NAME_EM);
        const name = div('TradeCenterMaster_spName BEAST_text', shown);
        if (shown !== s.name) env.addTip(name, s.name);
        text.appendChild(name);
        if (s.stored > 0) text.appendChild(div('TradeCenterMaster_spSub BEAST_text', `${s.stored} in storage`));
        inner.appendChild(text);
        const known = s.at != null;
        const count = div(`TradeCenterMaster_speciesCount BEAST_text${known ? '' : ' TradeCenterMaster_spNever'}`, known ? String(s.count) : '–');
        env.addTip(count, known ? `${s.count} listings, median ${cc(s.median)} CC, ${ago(env.now() - s.at)}` : 'Not refreshed');
        inner.appendChild(count);
        line.appendChild(inner);
        line.addEventListener('click', () => {
            species = s.species;
            focus = null;
            Object.keys(scrolls).forEach(k => { if (k !== 'species') scrolls[k] = 0; });
            render();
        });
        return line;
    }

    // ----- the Market pane
    function focusAnimal() {
        if (!focus) return null;
        if (focus.kind === 'market') return { ...focus.listing, isCC: true };
        const r = ofSpecies(deskRows()).find(x => x.key === focus.rowKey);
        return r ? r.animal : null;
    }

    // a group's row's icon, the game's own (UI list items 92, 93): the sex badge; the medal coin in its colours, none the
    // game's dash in ink; the colour morph's icon, the usual coat the dash; the age dial; Yours the trade icon; All none
    function groupIcon(r) {
        const slot = div('TradeCenterMaster_groupIcon');
        if (r.sex != null && SEX_LOOK[r.sex]) {
            const badge = div(`TradeCenterMaster_sex TradeCenterMaster_${SEX_LOOK[r.sex].cls}`);
            badge.appendChild(look.icon(SEX_LOOK[r.sex].icon));
            slot.appendChild(badge);
        } else if (r.medal) {
            slot.appendChild(look.icon(MEDAL_ICONS[r.medal], `TradeCenterMaster_groupMedal${r.medal === 'none' ? '' : ' TradeCenterMaster_ownColours'}`));
        } else if (r.morph != null) {
            slot.appendChild(look.icon(r.morph ? MORPH_ICON : MEDAL_ICONS.none, r.morph ? 'TradeCenterMaster_groupMorph' : 'TradeCenterMaster_groupMedal'));
        } else if (r.stage) {
            slot.appendChild(look.icon(MATURITY_ICONS[r.stage === 'juvenile' ? Maturity.infant : Maturity.adult], 'TradeCenterMaster_dial'));
        } else if (r.key === 'yours') {
            slot.appendChild(look.icon(BUY_ICON));
        }
        return slot;
    }
    // a group's row's name: a colour morph's short name, its whole name in a tooltip (UI list item 92), cut with "…" to
    // its column's characters (fitName; S33i: the game draws no "…" itself). Prices by group's name column is wider
    const NAME_FIT = { TradeCenterMaster_gtName: 40, TradeCenterMaster_moreName: 27 };
    function groupName(r, cls) {
        const full = r.morph ? env.names.morph(r.morph) : r.label;
        const name = div(`${cls} BEAST_text`, fitName(r.morph ? morphShort(full) : full, NAME_FIT[cls]));
        if (r.morph) env.addTip(name, full);
        return name;
    }

    // Prices by group (UI list item 92), open: the headings over fixed columns, each with its words in a tooltip (item
    // 89), Median the one in full ink, Genes the game's Genetics icon; then the rows on cream in their groups (All and
    // Yours, Sex and age, Medal, Colour morph), each group's heading over it. Every value column a fixed width and the
    // name the rest, cut if it must be, so each column's values stand in one line (item 71). Only Median bold; the names
    // in full ink; Yours faint while you list none
    const STAT_HEADS = ['Count', 'Min', 'P25', 'Median', 'Average', 'P75', 'Max', 'Genes'];
    function groupTable(groups) {
        const t = div('TradeCenterMaster_groupTable');
        const head = div('TradeCenterMaster_gtHead');
        head.appendChild(div('TradeCenterMaster_gtLabel'));
        STAT_HEADS.forEach((h, i) => {
            const c = div(`TradeCenterMaster_gtCell BEAST_label${h === 'Median' ? '' : ' BEAST_soft'}`, h === 'Genes' ? null : h);
            if (h === 'Genes') c.appendChild(look.icon(GENETICS_ICON, 'TradeCenterMaster_gtHeadIcon'));
            env.addTip(c, STAT_TIPS[i]);
            head.appendChild(c);
        });
        t.appendChild(head);
        for (const g of groups) {
            if (g.title) t.appendChild(div('TradeCenterMaster_groupHead BEAST_label BEAST_soft', g.title));
            for (const r of g.rows) {
                const none = !r.count;
                const row = div(`TradeCenterMaster_gtRow${r.key === 'all' ? ' TradeCenterMaster_gtAll' : ''}${none ? ' TradeCenterMaster_dim' : ''}`);
                const label = div('TradeCenterMaster_gtLabel');
                label.appendChild(groupIcon(r));
                label.appendChild(groupName(r, 'TradeCenterMaster_gtName'));
                row.appendChild(label);
                const values = [String(r.count || 0), cc(r.min), cc(r.p25), cc(r.median), cc(r.avg), cc(r.p75), cc(r.max),
                    r.score == null ? '–' : String(Math.round(r.score))];
                values.forEach((v, i) => row.appendChild(div(`TradeCenterMaster_gtCell BEAST_text${STAT_HEADS[i] === 'Median' ? ' BEAST_strong TradeCenterMaster_gtMedian' : ''}`, v)));
                t.appendChild(row);
            }
        }
        return t;
    }

    // What lists for more (UI list item 93): each group's rows against its base row, the base last with a fainter bar:
    // the icon, the name, how many are listed, a bar for the median (every bar on one scale), the median after the CC
    // leaf, then the multiple of the base's median ("4.7× No medal"), "–" when either side has too few listings to say
    function listsPanel(groups) {
        const p = look.panel('What lists for more');
        p.classList.add('TradeCenterMaster_more');
        for (const g of groups) {
            p.appendChild(div('TradeCenterMaster_groupHead BEAST_label BEAST_soft', g.title));
            const box = div('TradeCenterMaster_moreGroup');
            const base = g.rows.find(r => r.base);
            for (const r of g.rows) {
                const row = div(`TradeCenterMaster_moreRow${r.base ? ' TradeCenterMaster_moreBase' : ''}`);
                row.appendChild(groupIcon(r));
                row.appendChild(groupName(r, 'TradeCenterMaster_moreName'));
                row.appendChild(div('TradeCenterMaster_moreCount BEAST_text', `${r.count} listed`));
                const track = div('TradeCenterMaster_moreTrack');
                const bar = div('TradeCenterMaster_moreBar');
                bar.style.width = `${(r.share * 100).toFixed(1)}%`;
                track.appendChild(bar);
                row.appendChild(track);
                const median = div('TradeCenterMaster_moreMedian BEAST_text BEAST_strong');
                if (r.median > 0) median.appendChild(look.icon(CC_ICON, 'TradeCenterMaster_ccIcon'));
                median.appendChild(div('TradeCenterMaster_valueText', cc(r.median)));
                row.appendChild(median);
                const times = div('TradeCenterMaster_moreTimes BEAST_text');
                if (!r.base) {
                    const name = r.morph ? morphShort(env.names.morph(r.morph)) : r.label;
                    times.appendChild(div('TradeCenterMaster_moreFigure BEAST_strong', r.times ? `${r.times}×` : '–'));
                    times.appendChild(div('TradeCenterMaster_moreOf', base.label));
                    env.addTip(times, r.times ? `${name}: ${cc(r.median)} CC, ${r.times} times ${base.label}'s ${cc(base.median)} CC.`
                        : `Too few listings of ${name} or ${base.label} to compare.`);
                }
                row.appendChild(times);
                box.appendChild(row);
            }
            p.appendChild(box);
        }
        return p;
    }

    function marketPane() {
        const pane = div('TradeCenterMaster_pane TradeCenterMaster_marketPane');
        const list = listings();
        const b = book();
        const at = b && species ? b.refreshedAt(species) : undefined;
        // your live listings of the species (6.2): their count in the pane's head, their prices as Prices by group's Yours
        const mine = ofSpecies(deskRows()).filter(isListing).map(r => r.animal);
        const yours = mine.length ? `${mine.length} yours` : 'none yours';
        const head = div('TradeCenterMaster_paneHead');
        head.appendChild(div('TradeCenterMaster_paneTitle BEAST_title', species ? env.names.species(rawSpecies()) : ''));
        head.appendChild(div('TradeCenterMaster_paneNote BEAST_text BEAST_soft', at != null ? `${list.length} listings · ${yours} · ${ago(env.now() - at)}` : `Not refreshed · ${yours}`));
        head.appendChild(div('TradeCenterMaster_grow'));
        head.appendChild(refresher.button(() => (species ? [rawSpecies()] : [])));
        pane.appendChild(head);
        const { root, content } = scroller('TradeCenterMaster_paneBody', 'market');
        if (list.length) {
            // the chart in a tan panel as the Animal pane's, "Market prices" and its controls in the heading row: the axis
            // choice, then Bargains as the game's on/off toggle (UI list item 81)
            const panel = look.panel('Market prices');
            const head = panel.firstChild;
            head.classList.add('TradeCenterMaster_chartHead');
            head.appendChild(toggle(Object.entries(AXES).map(([k, label]) => chip(label, axis === k, () => { axis = k; render(); }))));
            const bargains = look.toggleSwitch('Bargains', bargainsOnly);
            bargains.addEventListener('click', flipBargains);
            head.appendChild(bargains);
            // the group shown (UI list item 90): All, Female adult, Male adult, Elderly, as the game's toggle chips in a row
            // under the heading; it filters the dots, the typical price and Prices by group together
            const groups = div('TradeCenterMaster_chartGroups');
            groups.appendChild(toggle(Object.entries(CHART_GROUPS).map(([k, label]) => chip(label, group === k, () => { group = k; render(); }))));
            panel.appendChild(groups);
            const shown = list.filter(l => inGroup(l, group));
            const animal = focusAnimal();
            const comps = animal ? comparables(animal, list).list : [];
            const ringY = animal ? (focus.kind === 'market' ? animal.price : recommend(animal, list, limitsFor(focusRow())).price) : 0;
            // the ring across as the dots are placed (on the gene score the medal score), so a listing's ring is on its dot
            const ringX = animal ? axisValue(animal, axis) : null;
            const chart = buildChart(doc, {
                listings: shown, axis,
                ring: animal && Number.isFinite(ringX) ? { x: ringX, y: ringY, name: env.names.animal(animal.name) } : null,
                // its own price line, from Recommended's comparables (UI list item 90)
                own: animal && Number.isFinite(ringX) ? priceLine(animal, list, axis) : null,
                highlight: new Set(comps.map(c => c.key)),
                only: bargainsOnly ? new Set(marketRows(list).filter(x => x.b.bargain).map(x => x.l.key)) : null,
                onPick: l => { focus = { kind: 'market', listing: l }; render(); },
                addTip: env.addTip, priceText: cc, ratio: plotRatio,
            });
            panel.appendChild(chart.el);
            content.appendChild(panel);
            // the lines turned to the plot's shape once the game has laid the page out, as the scrolling boxes
            // measure their bars; the shape kept, so the next redraw starts right
            for (const ms of LAYOUT_RECHECK_MS) {
                env.setTimeout(() => {
                    const r = chart.fit();
                    if (r) plotRatio = r;
                }, ms);
            }
            // Prices by group (UI list item 92): one row, as the Animal pane's genetics, the median of the listings shown
            // at its right; open, the table. It follows the chart's group, as the dots do (item 90)
            const byGroup = priceGroups(shown, mine.filter(a => inGroup(a, group)));
            const all = byGroup[0].rows[0];
            const tablePanel = look.panel();
            const value = [div('TradeCenterMaster_foldNote BEAST_soft', 'Median')];
            if (all.median > 0) value.push(look.icon(CC_ICON, 'TradeCenterMaster_ccIcon'));
            value.push(div('TradeCenterMaster_foldText', cc(all.median)));
            const f = look.fold({ icon: CC_ICON, label: 'Prices by group', value, open: folds.prices, onToggle: () => flipFold('prices') });
            if (f.body) f.body.appendChild(groupTable(byGroup));
            tablePanel.appendChild(f.el);
            content.appendChild(tablePanel);
            // What lists for more (UI list item 93), from all the species' listings
            const more = listsForMore(list);
            if (more.length) content.appendChild(listsPanel(more));
        }
        pane.appendChild(root);
        return pane;
    }

    // ----- the Animal pane (UI list items 78, 79), as the game's animal panel: its header band (the name, the species in
    // italics, the sex badge), then in its scrolling body the game's panels: the Timeline (the life stage, the age and
    // the animal's place on the stages' bar), its genetics folded into one row (Average genetics with the medal; open,
    // the genes as Compare Mates shows them and the colour morph; UI list item 91). Then, for a storage animal, Price
    // steps, Prices with their place in line, Quick actions and Confidence, each figure once: Recommended and the default
    // in Prices, the comparables and their group in Price steps. For a market listing, the Listing panel and Buy as the
    // game's Adopt. No portrait: the list's row names the animal
    function animalPane() {
        const pane = div('TradeCenterMaster_pane TradeCenterMaster_animalPane');
        const animal = focusAnimal();
        const r = !animal ? null : focus.kind === 'storage' ? focusRow() : listingRow(focus.listing);
        const c = r ? cells(r, env.names) : null;
        if (r) pane.appendChild(animalHead(c));
        const { root, content } = scroller('TradeCenterMaster_paneBody TradeCenterMaster_animalBody', 'animal');
        if (r) {
            const list = listings();
            content.appendChild(lifePanel(r));
            content.appendChild(genesPanel(r, c));
            if (focus.kind === 'market') {
                content.appendChild(listingPanel(focus.listing, list));
                content.appendChild(buyButton(focus.listing));
            } else {
                for (const p of storagePanels(r, animal, list)) content.appendChild(p);
            }
        }
        pane.appendChild(root);
        return pane;
    }

    // the header band (InfoPanelContainer.css InfoPanelTopBar): the name, the species in the game's italics, the sex badge
    function animalHead(c) {
        const head = div('TradeCenterMaster_animalHead');
        const name = div('TradeCenterMaster_animalName', c.animal);
        env.addTip(name, c.animal);
        head.appendChild(name);
        const sub = div('TradeCenterMaster_animalSub');
        const species = div('TradeCenterMaster_animalSpecies');
        species.appendChild(div('TradeCenterMaster_animalSpeciesText BEAST_text', c.species));
        sub.appendChild(species);
        if (c.look.sex) {
            const badge = div(`TradeCenterMaster_sex TradeCenterMaster_${c.look.sex.cls}`);
            badge.appendChild(look.icon(c.look.sex.icon));
            sub.appendChild(badge);
        }
        head.appendChild(sub);
        return head;
    }

    // the Timeline (UI list item 79; look.js timelineOf): the species' stage ages from the game's data (species.js); a
    // shoal has no bar, as in the game. Its tooltip gives the stage ages and the species' lifespan
    function lifePanel(r) {
        const p = look.panel();
        const t = timelineOf(r.animal.maturity, r.age, lifeStagesOf(r.species));
        const { row, card } = look.timeline(t);
        p.appendChild(row);
        if (!r.animal.isShoal) {
            if (t.tip) env.addTip(card, t.tip);
            p.appendChild(card);
        }
        return p;
    }

    // the genetics, one row as the game's Market filter's Genetics row (UI list item 91): the caret, the game's Genetics
    // icon, "Average genetics", then at the right the medal in its own colours (none the game's dash in ink; "Genetic
    // Rating: Gold" in its tooltip) and the gene score in %. Open, the genes the game shows for the animal (none for a
    // shoal; Longevity and Fertility for an exhibit animal), each as a pill in the traffic light's colour, then the colour
    // morph as the game's morph row
    function genesPanel(r, c) {
        const p = look.panel();
        const value = [];
        if (c.look.medal) {
            const medal = look.icon(c.look.medal, `TradeCenterMaster_foldMedal${r.medal && r.medal !== 'none' ? ' TradeCenterMaster_ownColours' : ''}`);
            env.addTip(medal, `Genetic Rating: ${c.rating}`);
            value.push(medal);
        }
        value.push(div('TradeCenterMaster_foldText', c.genes === '–' ? '–' : `${c.genes}%`));
        const f = look.fold({ icon: GENETICS_ICON, label: 'Average genetics', value, open: folds.genetics, onToggle: () => flipFold('genetics') });
        if (f.body) {
            const counted = countedGenes(r.animal);
            for (const [id, label, k] of GENE_ROWS) {
                if (counted.includes(id)) f.body.appendChild(look.geneRow(GENE_ICONS[id], label, geneOf(r.animal, id), c.look[k]));
            }
            if (c.morph) {
                const morph = look.infoRow({ icon: MORPH_ICON, label: c.morph, cls: 'TradeCenterMaster_dim' });
                env.addTip(morph, c.morph);
                f.body.appendChild(morph);
            }
        }
        p.appendChild(f.el);
        return p;
    }

    // a storage animal's prices: Price steps, Prices with their place in line, Quick actions, Confidence
    function storagePanels(r, animal, list) {
        // the game's limits, price and quick prices only for the animal selected in its own list (UI list item 69)
        const slot = r.context[r.context.length - 1];
        const lim = (env.selectedSlot() === slot ? env.limits() : null) || {};
        const name = env.names.animal(animal.name);
        const undercutPct = env.setting ? env.setting('undercutPct') : 0;
        // each row's tooltip, one sentence about this animal with its own numbers (UI list item 89): on its label, and on
        // its value where the value is a word (Scaled, Level, Guessed step)
        const tips = paneTips(animal, list, { rule: rule(), limits: lim, undercutPct, name, species: env.names.species(animal.species) });
        const tipped = (row, text, value = false) => {
            if (!text) return row;
            env.addTip(row.querySelector('.TradeCenterMaster_infoLabel'), text);
            if (value) env.addTip(row.querySelector('.TradeCenterMaster_infoValue'), text);
            return row;
        };
        const steps = look.panel('Price steps');
        for (const s of priceSteps(animal, list, rule(), lim)) {
            if (s.key === 'recommended' || s.key === 'default') continue;
            const money = CC_STEPS.includes(s.key);
            const text = typeof s.value === 'number' ? (money ? cc(s.value) : String(s.value)) : String(s.value);
            steps.appendChild(tipped(look.infoRow({ label: s.label, value: text, cc: money && text !== '–' }), tips[s.key], s.key === 'scaled'));
        }
        // what the quick actions pay: a check's verdict (this page's, else the Sales Desk's), else the game's own for the
        // selected animal (S28a); "checking…" while this page checks it (UI list item 76)
        const v = verdictFor(r) || (lim.quickTrade != null || lim.quickRelease != null
            ? { quickTradePrice: lim.quickTrade, quickReleasePrice: lim.quickRelease } : null);
        const quick = v ? { tradeCash: typeof v.quickTradePrice === 'number' ? v.quickTradePrice / 100 : null,
            releaseCC: typeof v.quickReleasePrice === 'number' ? v.quickReleasePrice : null } : {};
        const all = everyPrice(animal, list, { rule: rule(), undercutPct, limits: lim, quick });
        // each price's place among the comparables (UI list item 87), then as a multiple of what Quick release pays, "–"
        // until that is known (item 88); each heading and value with its tooltip in words
        const release = quick.releaseCC > 0 ? quick.releaseCC : null;
        const comps = all.find(p => p.of > 0);
        const prices = look.panel('Prices', 'In line', { text: '× Release', cls: 'TradeCenterMaster_colTimes' });
        env.addTip(prices.querySelector('.TradeCenterMaster_colHead'), comps
            ? `Where each price would sit among the ${comps.of - 1} listings it's priced from, cheapest first.`
            : 'Where each price would sit among the listings it\'s priced from, cheapest first.');
        env.addTip(prices.querySelector('.TradeCenterMaster_colTimes'), release
            ? `Each price as a multiple of what Quick release pays for ${name} (${cc(release)} CC).`
            : `Each price as a multiple of what Quick release pays for ${name}, once that is known.`);
        const priceRow = (label, price, place, of, tip) => {
            const text = cc(price);
            const times = timesOf(price, release);
            const row = look.infoRow({ label, value: text, cc: text !== '–', place: place ? `${place} of ${of}` : '', times: times ? `${times}×` : '–' });
            if (place) env.addTip(row.querySelector('.TradeCenterMaster_infoPlace'), placeTip(place, of));
            if (times) env.addTip(row.querySelector('.TradeCenterMaster_infoTimes'), `${text} CC is ${times} times what Quick release pays (${cc(release)} CC).`);
            prices.appendChild(tipped(row, tip));
        };
        for (const p of all.filter(x => !x.quick)) priceRow(p.key === 'default' ? `Default (${ruleText(rule())})` : p.label, p.price, p.place, p.of, tips[p.key]);
        if (lim.def > 0) priceRow("Game's price", lim.def, null, null);
        const actions = look.panel('Quick actions');
        for (const p of all.filter(x => x.quick)) {
            const wait = p.price == null && checking(r);
            const text = wait ? 'checking…' : p.cash ? moneyText(p.price != null ? { amount: p.price, cash: true } : null) : cc(p.price);
            actions.appendChild(tipped(look.infoRow({ icon: QUICK_ICONS[p.quick], label: p.label, value: text, cc: !p.cash && !wait && text !== '–' }), tips[p.key]));
        }
        const d = confidenceDrivers(animal, list);
        const conf = look.panel('Confidence');
        const levelRow = look.infoRow({ label: 'Level', value: CONFIDENCE_WORDS[d.level] || 'None' });
        const meter = div(`TradeCenterMaster_meter TradeCenterMaster_infoMeter${CONFIDENCE_LEVELS[d.level] ? ` TradeCenterMaster_${CONFIDENCE_LEVELS[d.level]}` : ''}`);
        for (let n = 1; n <= 3; n += 1) meter.appendChild(div(`TradeCenterMaster_bar${n <= (CONFIDENCE_BARS[d.level] || 0) ? ' TradeCenterMaster_on' : ''}`));
        levelRow.insertBefore(meter, levelRow.firstChild);
        conf.appendChild(tipped(levelRow, tips.level, true));
        if (d.count) {
            conf.appendChild(tipped(look.infoRow({ label: 'Scaled', value: d.scaled ? 'Yes' : 'No' }), tips.confScaled, true));
            conf.appendChild(tipped(look.infoRow({ label: 'Guessed step', value: d.guessed ? 'Yes' : 'No' }), tips.guessed, true));
        }
        return [steps, prices, actions, conf];
    }

    // a market listing against the curve (6.4, 6.5): its asking price, against its own Recommended, the default price, the
    // margin, whether a bargain; a good reading in the game's positive colour
    function listingPanel(listing, list) {
        const b = bargainOf(listing, list, rule(), bargainPct());
        const p = look.panel('Listing');
        const good = on => (on ? 'BEAST_good' : '');
        p.appendChild(look.infoRow({ label: 'Asking', value: cc(listing.price), cc: listing.price > 0 }));
        p.appendChild(look.infoRow({ label: 'vs curve', value: pctText(b.vs), valueCls: good(b.vs != null && b.vs < 0) }));
        p.appendChild(look.infoRow({ label: 'Recommended', value: cc(b.recommended), cc: b.recommended > 0 }));
        p.appendChild(look.infoRow({ label: `Default (${ruleText(rule())})`, value: cc(b.price), cc: b.price > 0 }));
        p.appendChild(look.infoRow({ label: 'Margin', value: marginText(b), cc: b.margin != null, valueCls: good(b.margin > 0) }));
        p.appendChild(look.infoRow({ label: 'Bargain', value: b.bargain ? 'Yes' : 'No', valueCls: good(b.bargain) }));
        return p;
    }

    // ----- Buy (6.5), as the game's Adopt (AnimalMarketInfoPanel.js: rust for a CC listing, its trade icon, the price at
    // its right): the live price once the game has told it, never the book's; the end of a buy in its words
    function buyButton(listing) {
        const out = outcomes.get(listing.key);
        const mine = buying && buying.key === listing.key;
        const busy = !!buying || (typeof env.running === 'function' && env.running()) || refreshing() || !!(env.market && env.market.busy());
        const done = !!out && SPENT.includes(out.status);
        let label = 'Buy';
        let price = null;
        if (mine) {
            if (buying.price > 0) price = buying.price;
            else label = 'Buy …';
        } else if (out) {
            const why = out.status === 'skipped' ? (SKIP_WORDS[out.kind] || (out.detail ? env.names.animal(out.detail) : 'Skipped')) : BUY_WORDS[out.status];
            label = why || out.status;
            if (out.status === 'bought' && out.price > 0) price = out.price;
        }
        const b = div(`BEAST_button TradeCenterMaster_go TradeCenterMaster_buy TradeCenterMaster_adopt${busy || done || !env.buy ? ' BEAST_disabled TradeCenterMaster_disabled' : ''}`);
        b.appendChild(look.icon(BUY_ICON, 'TradeCenterMaster_goIcon'));
        b.appendChild(div('TradeCenterMaster_buttonLabel', label));
        if (price) {
            const value = div('TradeCenterMaster_buyValue');
            value.appendChild(look.icon(CC_CUTOUT, 'TradeCenterMaster_valueIcon'));
            value.appendChild(div('TradeCenterMaster_valueText', cc(price)));
            b.appendChild(value);
        }
        if (out && out.detail) env.addTip(b, String(out.detail));
        b.addEventListener('click', () => {
            if (busy || done || !env.buy) return;
            buy(listing);
        });
        return b;
    }

    async function buy(listing) {
        buying = { key: listing.key, price: null };
        outcomes.delete(listing.key);
        render();
        let out;
        try {
            out = await env.buy(listing, s => {
                const r = (s && Array.isArray(s.results) ? s.results : [])[0];
                if (buying && r && r.price > 0) buying.price = r.price;
                render();
            });
        } catch (e) {
            out = { status: 'failed', detail: String((e && e.message) || e) };
        }
        outcomes.set(listing.key, out);
        buying = null;
        env.report('info', `Market Insights: Buy ${listing.species} at ${cc(listing.price)}: ${out.status}${out.kind ? ` (${out.kind})` : ''}${out.detail ? `: ${out.detail}` : ''}`);
        render();
    }

    // ----- the animal list
    function listRows() {
        const list = listings();
        if (tab === 'market') {
            return marketRows(list).filter(x => !bargainsOnly || x.b.bargain).map(({ l, b }) => {
                const r = listingRow(l);
                return { r, focus: { kind: 'market', listing: l }, extra: { asking: cc(l.price), vs: pctText(b.vs), margin: marginText(b) } };
            });
        }
        const rows = ofSpecies(deskRows()).filter(r => (tab === 'mine' ? isListing(r) : !isListing(r)));
        return rows.map(r => {
            const rec = recommend(r.animal, list, limitsFor(r));
            const v = verdictFor(r);
            const extra = tab === 'mine'
                ? { asking: cc(r.animal.price), vs: rec.price > 0 && r.animal.price > 0 ? pctText(r.animal.price / rec.price - 1) : '–' }
                : { price: cc(rec.price), confidence: rec.confidence, confidenceLevel: CONFIDENCE_LEVELS[rec.confidence] ?? null,
                    quick: !v && checking(r) ? 'checking…'
                        : moneyText(v && typeof v.quickTradePrice === 'number' ? { amount: v.quickTradePrice / 100, cash: true } : null) };
            return { r, focus: { kind: 'storage', rowKey: r.key }, extra };
        });
    }

    // the list under the panes: the tabs as the game's toggle, the table in the shared look; the chosen row Rose Pink
    function animalList() {
        const box = div('TradeCenterMaster_insBottom');
        const tabs = div('TradeCenterMaster_sideLine TradeCenterMaster_paneTools');
        tabs.appendChild(toggle(Object.entries(TABS).map(([k, label]) => chip(label, tab === k, () => { tab = k; scrolls.list = 0; render(); }))));
        if (tab === 'market') tabs.appendChild(toggle([bargainsChip()]));
        box.appendChild(tabs);
        const t = div('TradeCenterMaster_table');
        // the headings in a line with the rows' well's side padding, as the desks', so each sits over its column when the
        // tab's own columns share the width left (UI list item 65)
        const headLine = div('TradeCenterMaster_line TradeCenterMaster_headLine');
        const head = div('BEAST_tableHead TradeCenterMaster_head');
        for (const [k, label] of COLUMNS[tab]) {
            if (COLUMN_LOOK[k]) {
                const made = look.headCell(k);
                if (made.tip) env.addTip(made.cell, made.tip);
                head.appendChild(made.cell);
            } else head.appendChild(div(`TradeCenterMaster_cell TradeCenterMaster_c_${k} BEAST_label`, label));
        }
        headLine.appendChild(head);
        t.appendChild(headLine);
        const { root, content } = scroller('', 'list');
        for (const x of listRows()) {
            const base = cells(x.r, env.names);
            const c = { ...base, ...x.extra };
            if (x.extra.confidence) c.look = { ...base.look, confidence: x.extra.confidenceLevel ?? null };
            const on = focus && ((focus.kind === 'storage' && x.focus.kind === 'storage' && focus.rowKey === x.focus.rowKey)
                || (focus.kind === 'market' && x.focus.kind === 'market' && focus.listing.key === x.focus.listing.key));
            const line = div(`BEAST_row TradeCenterMaster_row${on ? ' BEAST_on TradeCenterMaster_ticked' : ''}`);
            for (const [k] of COLUMNS[tab]) {
                if (COLUMN_LOOK[k]) {
                    const cell = look.bodyCell(k, c);
                    if (k === 'morph' && c.morph && c.morph !== '–') env.addTip(cell, c.morph);
                    line.appendChild(cell);
                } else line.appendChild(div(`TradeCenterMaster_cell TradeCenterMaster_c_${k} BEAST_text ${OWN_WEIGHT[k] || ''}`, c[k] == null ? '' : String(c[k])));
            }
            line.addEventListener('click', () => {
                choose(x.focus);
                render();
            });
            content.appendChild(line);
        }
        t.appendChild(root);
        box.appendChild(t);
        return box;
    }

    // what the page shows of storage: the species in the left column, and each of the chosen species' animals, on the
    // market or not, and its asking price. A listing's countdown isn't shown, so its 10 s re-read redraws nothing (Kitten
    // on #28). The species too, by id: a page opened before Storage's rows came (from the Trading tab right after a
    // start, with an empty book) has none, and their arrival must draw them (S30b); ids, not a count, so one species
    // leaving as another comes redraws too (Lilith, Kitten on #37)
    const storageSig = () => {
        const all = deskRows();
        return `${[...new Set(all.map(r => speciesId(r.species)))].sort().join(',')}#`
            + ofSpecies(all).map(r => `${r.key}:${isListing(r) ? 1 : 0}:${r.animal.price || 0}`).sort().join('|');
    };

    function render() {
        if (!env.page.isShown()) return;
        // a tooltip up on an element this redraw takes away never gets its mouseleave (Old Man on #28)
        if (typeof env.hideTip === 'function') env.hideTip();
        rowsSig = storageSig();
        // the animal in the Animal pane checked; one waiting that left the pane isn't
        if (wanted && !(focus && focus.kind === 'storage' && focus.rowKey === wanted)) wanted = null;
        ensureChecked(focusRow());
        const body = env.page.body;
        while (body.firstChild) body.removeChild(body.firstChild);
        const wrap = div('TradeCenterMaster_desk TradeCenterMaster_insights TradeCenterMaster_ledger');
        wrap.appendChild(speciesColumn());
        const right = div('TradeCenterMaster_insRight');
        const top = div('TradeCenterMaster_insTop');
        top.appendChild(marketPane());
        top.appendChild(animalPane());
        right.appendChild(top);
        right.appendChild(animalList());
        wrap.appendChild(right);
        body.appendChild(wrap);
    }

    // the species shown, as its button does (deskparts.js createPriceRefresh); a click while one goes does nothing
    async function refreshPrices() {
        if (species) await refresher.start([rawSpecies()]);
    }

    // no species chosen: the book's first, else the first of Storage's rows, else none yet
    function chooseSpecies() {
        const b = book();
        const first = b ? speciesRows(b)[0] : null;
        const anyRow = deskRows()[0];
        species = first ? first.species : anyRow ? speciesId(anyRow.species) : null;
    }

    // what the page opens on: target { slot } (Quick List's magnifier: the animal at the storage slot), or nothing (the
    // toolbar: the storage panel's selected animal, else the species shown last, else the book's first)
    function open(target = {}) {
        if (typeof env.hideTip === 'function') env.hideTip();
        // the folded rows closed again, as the game's filter pop-up opens (UI list items 91, 92)
        Object.keys(folds).forEach(k => { folds[k] = false; });
        const slot = target.slot || env.selectedSlot();
        const row = slot ? deskRows().find(r => r.context[r.context.length - 1] === slot) : null;
        if (row) {
            species = speciesId(row.species);
            choose({ kind: 'storage', rowKey: row.key });
            tab = isListing(row) ? 'mine' : 'storage';
        } else if (!species) chooseSpecies();
        Object.keys(scrolls).forEach(k => { scrolls[k] = 0; });
        render();
    }

    return {
        open,
        render,
        // storage's rows changed: a redraw only when what the page shows of them did
        onRows() {
            if (!env.page.isShown() || storageSig() === rowsSig) return;
            if (!species) chooseSpecies();
            render();
        },
        // the price book changed (a refresh): a listing in the Animal pane the refresh no longer has goes (Old Man on #28)
        onBook() {
            if (focus && focus.kind === 'market' && !listings().some(l => l.key === focus.listing.key)) focus = null;
            if (env.page.isShown()) render();
        },
        refreshPrices,
        state: () => ({ species, axis, group, tab, focus, folds: { ...folds }, refreshing: refreshing(), bargainsOnly, buying, outcomes, check, wanted, verdicts: new Map(verdicts) }),
        setAxis(a) {
            if (AXES[a]) {
                axis = a;
                render();
            }
        },
        setTab(t) {
            if (TABS[t]) {
                tab = t;
                render();
            }
        },
        pick(f) {
            choose(f);
            render();
        },
        onState,
    };
}

// the page's Market Insights, once BEAST has started the mod: Quick List's magnifier opens it for an animal
let current = null;
let currentPage = null;
export function openInsights(target) {
    if (!current || !currentPage) return false;
    currentPage.show();
    current.open(target);
    return true;
}

// BEAST calls it once the script has imported (beast.js)
export async function start(mod) {
    if (!mod.pages) throw new Error('no pages on the handle (BEAST 0.1 with mod pages needed)');
    const page = mod.pages.get(PAGE);
    if (!page) throw new Error(`page ${PAGE} not declared`);
    const [{ addComponentHook }, data, { report }, DS, Loc, speciesMod, marketMod, quick, engineMod] = await Promise.all([
        import('/js/beast/hooks.js'), import('/js/beast/data.js'), import('/js/beast/beast.js'),
        import('/js/common/core/DataStore.js'), import('/js/common/core/Localisation.js'), import('/js/mods/tcm/species.js'),
        import('/js/mods/tcm/market.js'), import('/js/mods/tcm/quicklist.js'), import('/js/mods/tcm/engine.js'),
    ]);
    const { DESK_FIELDS } = await import('/js/mods/tcm/deskrows.js');
    const doc = globalThis.document;
    const addTip = createTips(doc);
    const read = (path, field) => {
        try {
            return DS.getValue(path, field);
        } catch (e) {
            return undefined;
        }
    };
    const gameText = raw => {
        const s = raw == null ? '' : String(raw);
        if (!s.startsWith('[')) return s;
        try {
            const t = Loc.translate(s);
            return typeof t === 'string' && t ? t : s;
        } catch (e) {
            return s;
        }
    };
    const speciesName = speciesMod.createSpeciesNames({ has: id => Loc.doesTextSymbolExist(id), translate: s => Loc.translate(s) },
        e => report('TradeCenterMaster', 'warn', `species names: ${(e && e.message) || e}`));
    const insights = createInsights({
        document: doc,
        page,
        data: () => data.rows('storage').rows || [],
        book: () => marketMod.priceBook(),
        names: { animal: gameText, species: speciesName, morph: gameText, problem: gameText },
        // a storage row's portrait file name, as the game's own row draws it (MarketAnimalListItem.js; UI list item 99)
        iconOf: ctx => {
            const v = Array.isArray(ctx) ? read(ctx, 'animalIconSource') : undefined;
            return typeof v === 'string' && /^[\w-]+$/.test(v) ? v : undefined;
        },
        market: marketMod.tcmMarket(),
        setting: key => (mod.settings ? mod.settings.get(key) : undefined),
        verdictOf: rowKey => deskVerdict(rowKey),
        selectedSlot: () => quick.selectedKey(read),
        limits: () => {
            const l = quick.limitsOf(read);
            const num = f => {
                const v = read(['animalTradeListingData'], f);
                return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
            };
            // the game's default listing price, and what its quick actions pay (Quick trade in hundredths, S26e)
            return { ...l, def: num('tradePriceDefault'), quickTrade: num('quickTradePrice'), quickRelease: num('quickReleasePrice') };
        },
        buy: (listing, onUpdate) => buyListing({
            market: marketMod.tcmMarket(), engine: engineMod.tcmEngine(), read,
            setTimeout: (fn, n) => globalThis.setTimeout(fn, n), clearTimeout: id => globalThis.clearTimeout(id),
        }, listing, onUpdate),
        engine: engineMod.tcmEngine(),
        printOf: printOfRow,
        running: () => {
            const e = engineMod.tcmEngine();
            const st = e ? e.state() : null;
            return !!(st && st.phase === 'running');
        },
        report: (level, text) => report('TradeCenterMaster', level, text),
        addTip,
        hideTip: addTip.hide,
        now: () => Date.now(),
        setTimeout: (fn, n) => globalThis.setTimeout(fn, n),
    });
    current = insights;
    currentPage = page;
    const eng = engineMod.tcmEngine();
    if (eng) eng.onState(s => insights.onState(s));
    data.subscribe('storage', DESK_FIELDS, ({ complete }) => {
        if (complete) insights.onRows();
    }, 'TradeCenterMaster');
    const book = marketMod.priceBook();
    if (book && typeof book.onChange === 'function') book.onChange(() => insights.onBook());
    // the page opens through its own open(), so the Animal pane starts on the selected animal
    const toolbar = toolbarOf(doc, (fn, n) => globalThis.setTimeout(fn, n));
    page.onShow(() => toolbar.shown());
    page.onHide(why => toolbar.back(why));
    for (const [root, id] of [[STORAGE_ROOT, 'insights'], [MARKET_ROOT, 'insights_market']]) {
        addComponentHook({ mod: 'TradeCenterMaster', id, root, order: 3,
            after: el => toolbar.keep(el, KINDS.insights, () => openInsights({})) });
    }
    return insights;
}
