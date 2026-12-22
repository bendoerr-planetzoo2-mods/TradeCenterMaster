// Trade Center Master: the Sales Desk's rows, species counts, filters and columns (spec 3.3-3.5, 3.10; release 1
// plan T8). Written new; PZ2QoL's market desk (d9e56bf) is the reference for the game facts only (plan 3.9):
//  - a storage row is on the market while its auctionTimerSeconds is over 0;
//  - its age is the text "[AnimalExchange_Animal_Age:Years=(4.8)]" (or a number of years);
//  - the market takes no pregnant, moving, juvenile or infertile elderly animal (the game's sell flow);
//  - Check storage's verdict says what the game allows for an animal: Trade (the market), Quick trade, Quick
//    release, Rehome. No Trade with a quick action is Quick trade only; no Trade with Rehome, Rehome only; neither,
//    the game won't trade it;
// No game imports, so Node tests it.
import { ANIMAL_FIELDS, Maturity, MEDALS, Sex, medalOf, readAnimal } from './animal.js';
import { GENE_IDS, countedGenes } from './genes.js';

// the storage row's fields the desk reads, besides the animal's (BEAST's data layer reads them with the row)
export const DESK_FIELDS = Object.freeze([...ANIMAL_FIELDS, 'age', 'isMoving', 'storageTag', 'auctionTimerSeconds']);

export const AGES = Object.freeze(['juvenile', 'young', 'adult', 'elderly']);
const AGE_OF = Object.freeze({
    [Maturity.infant]: 'juvenile',
    [Maturity.youngAdult]: 'young', [Maturity.youngAdultInfertile]: 'young',
    [Maturity.adult]: 'adult', [Maturity.adultInfertile]: 'adult',
    [Maturity.elderly]: 'elderly', [Maturity.elderlyInfertile]: 'elderly',
});
const FERTILE = new Set([Maturity.youngAdult, Maturity.adult, Maturity.elderly]);

// what a row's State column says, and why it isn't sellable
export const STATE_WORDS = Object.freeze({
    listed: 'On the market',
    moving: 'Being moved',
    pregnant: 'Pregnant',
    juvenile: 'Juvenile',
    elderly: 'Elderly, infertile',
    quick: 'Quick trade only',
    rehome: 'Rehome only',
    untradeable: "The game won't trade it",
});

export const SHOW = Object.freeze({ all: 'All', sellable: 'Sellable', quick: 'Quick trade', rehome: 'Rehome', listed: 'On the market', blocked: 'Blocked' });
// Show's choices that need saying: Blocked is every block the others leave out (STATE_WORDS)
export const SHOW_TIPS = Object.freeze({ blocked: 'Being moved, pregnant, juvenile, elderly and infertile, or refused everything by the game' });

export const FILTERS = Object.freeze({
    species: null,      // the left column's species id, or null for all
    sex: 'any',         // 'any' | 'male' | 'female'
    ages: Object.freeze([]),    // AGES picked; none = any
    fertile: 'any',     // 'any' | 'yes' | 'no'
    medals: Object.freeze([]),  // MEDALS picked; none = any
    geneMin: 0,
    geneMax: 100,
    show: 'all',        // SHOW
    // More filters
    vMin: 0, vMax: 100, lMin: 0, lMax: 100, fMin: 0, fMax: 100, iMin: 0, iMax: 100,
    geneJoin: 'and',    // the gene ranges set (Genes, V, L, F, I): 'and' all of them, 'or' any one
    pregnant: 'any',    // 'any' | 'hide' | 'only'
    morph: 'any',       // colour morphs (isColourMorph): 'any' | 'hide' | 'only'
    tags: Object.freeze([]),    // the game's storage tags picked (0 no tag ... 4 keep); none = any
    notTags: Object.freeze([]), // the storage tags left out; none = none left out
    keepBest: 0,        // over 0: only what is left after the best N of each species and sex
    priceMin: 0,        // Recommended, CC; 0: no bound
    priceMax: 0,
    text: '',           // the name contains (any case)
});
const GENE_LETTERS = Object.freeze({ v: 'size', l: 'longevity', f: 'fertility', i: 'immunity' });
const MAIN = ['sex', 'ages', 'fertile', 'medals', 'gene', 'show'];
const MORE = ['v', 'l', 'f', 'i', 'pregnant', 'morph', 'tags', 'notTags', 'keepBest', 'price', 'text'];

// years from the row's age: a number, or the game's text "[AnimalExchange_Animal_Age:Years=(4.8)]"; or null
export function ageYears(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    const m = /Years=\(?(-?[\d.]+)/.exec(String(raw == null ? '' : raw));
    const n = m ? Number(m[1]) : NaN;
    return Number.isFinite(n) ? n : null;
}

export const ageOf = animal => AGE_OF[animal.maturity] || null;
export const isFertile = animal => FERTILE.has(animal.maturity);

// a row of BEAST's data layer ({ key, context, values }) as readAnimal reads one
export function rowReader(values) {
    const v = values || {};
    return {
        get: f => v[f],
        getAt: (path, f) => v[[...path, f].join('/')],
    };
}

// why the market won't take it now, from the row alone; null when it would
export function blockOf(animal, extra) {
    if (extra.timer > 0) return 'listed';
    if (extra.moving) return 'moving';
    if (animal.isPregnant) return 'pregnant';
    if (animal.maturity === Maturity.infant) return 'juvenile';
    if (animal.maturity === Maturity.elderlyInfertile) return 'elderly';
    return null;
}

// a verdict (the engine's check result) as the State column reads it: null (the market takes it, or not checked),
// 'quick', 'rehome' or 'untradeable'
export function verdictBlock(v) {
    if (!v || typeof v !== 'object' || typeof v.trade !== 'boolean' || v.trade) return null;
    if (v.rehome === true) return 'rehome';
    if (v.quickTrade === true || v.quickRelease === true) return 'quick';
    return 'untradeable';
}


// the game's own reason a checked animal is refused everything: the first problem it names, as '[symbol]'
// (AnimalList_Problem_SeriouslyInjured for an injured animal, S31, BEAST#91 2.12), or null
export function problemOf(v) {
    if (!v || typeof v !== 'object') return null;
    for (const why of [v.tradeWhy, v.quickTradeWhy, v.quickReleaseWhy]) {
        const m = typeof why === 'string' ? why.match(/\[(AnimalList_Problem_[A-Za-z0-9_]+)\]/) : null;
        if (m) return `[${m[1]}]`;
    }
    return null;
}

// the State column's words: an animal the game refuses everything shows the game's words for why ("Animal is
// injured"; its list strings start "- "), else the desk's own word for the block
function stateText(r, translate) {
    if (!r.block) return '';
    const symbol = r.block === 'untradeable' ? problemOf(r.verdict) : null;
    if (symbol && typeof translate === 'function') {
        const t = String(translate(symbol) || '').replace(/^\s*-\s*/, '').trim();
        if (t && !t.startsWith('[')) return t;
    }
    return STATE_WORDS[r.block];
}
// the game's cap on an animal's listing price, from its check (the verdict's price limits), or null (UI list item 51)
export function capOf(v) {
    const max = v && typeof v === 'object' ? Number(v.priceMax) : NaN;
    return Number.isFinite(max) && max > 0 ? max : null;
}
// the game's least listing price, from its check, or null
export function floorOf(v) {
    const min = v && typeof v === 'object' ? Number(v.priceMin) : NaN;
    return Number.isFinite(min) && min > 0 ? min : null;
}
// a price held to the game's limits as the engine's priceFor holds the price it sends: rounded, raised to the least
// (rounded up), lowered to the cap (rounded down); none stays none (Lilith on #50)
export function heldToCap(price, cap, floor = null) {
    if (!(price > 0)) return price;
    let n = Math.floor(price + 0.5);
    if (floor != null && n < Math.ceil(floor)) n = Math.ceil(floor);
    if (cap != null && n > Math.floor(cap)) n = Math.floor(cap);
    return n;
}

// The desk's row. data: BEAST's row { key, context, values }. ctx: { verdicts: Map(key -> verdict), price(animal) ->
// { price, confidence, count } }. Shoals aren't sold from the desk; null for one.
export function deskRow(data, ctx = {}) {
    const animal = readAnimal(rowReader(data.values));
    if (animal.isShoal) return null;
    const v = data.values || {};
    const extra = { timer: Number(v.auctionTimerSeconds) || 0, moving: !!v.isMoving };
    const verdict = ctx.verdicts ? ctx.verdicts.get(data.key) || null : null;
    const block = blockOf(animal, extra) || verdictBlock(verdict);
    const advice = typeof ctx.price === 'function' ? ctx.price(animal) : { price: 0, confidence: 'none', count: 0 };
    return {
        key: data.key,
        context: data.context,
        values: v,
        animal,
        species: animal.species,
        age: ageYears(v.age),
        medal: medalOf(animal),
        tag: Number(v.storageTag) || 0,
        timer: extra.timer,
        block,
        verdict,
        cap: capOf(verdict),
        floor: floorOf(verdict),
        price: advice.price || 0,
        confidence: advice.confidence || 'none',
        count: advice.count || 0,
    };
}

// a gene 0 to 100 as the game shows it, or null where it doesn't count (exhibit animals' size and immunity)
export function geneOf(animal, id) {
    if (!countedGenes(animal).includes(id)) return null;
    const g = (animal.genes || {})[id];
    return typeof g === 'number' && Number.isFinite(g) ? Math.round(g * 100) : null;
}

// the left column: each species with its counts, most sellable first. sellable: the market takes it now; quick:
// Quick trade only
export function speciesCounts(rows) {
    const m = new Map();
    for (const r of rows) {
        const sp = r.species;
        let c = m.get(sp);
        if (!c) m.set(sp, c = { species: sp, total: 0, sellable: 0, quick: 0 });
        c.total += 1;
        if (!r.block) c.sellable += 1;
        if (r.block === 'quick') c.quick += 1;
    }
    return [...m.values()].sort((x, y) => y.sellable - x.sellable || y.total - x.total || String(x.species).localeCompare(String(y.species)));
}

const clampPct = v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const oneOf = (v, list, def) => (list.includes(v) ? v : def);
const listOf = (v, list) => (Array.isArray(v) ? [...new Set(v.filter(x => list.includes(x)))] : []);

// any filter object, complete and valid
export function normalize(f) {
    const o = { ...FILTERS, ages: [], medals: [], tags: [], notTags: [] };
    if (!f || typeof f !== 'object') return o;
    o.species = typeof f.species === 'string' && f.species ? f.species : null;
    o.sex = oneOf(f.sex, ['any', 'male', 'female'], 'any');
    o.ages = listOf(f.ages, AGES);
    o.fertile = oneOf(f.fertile, ['any', 'yes', 'no'], 'any');
    o.medals = listOf(f.medals, MEDALS);
    for (const k of ['gene', 'v', 'l', 'f', 'i']) {
        const lo = f[`${k}Min`] == null ? 0 : clampPct(f[`${k}Min`]);
        const hi = f[`${k}Max`] == null ? 100 : clampPct(f[`${k}Max`]);
        o[`${k}Min`] = Math.min(lo, hi);
        o[`${k}Max`] = Math.max(lo, hi);
    }
    o.geneJoin = oneOf(f.geneJoin, ['and', 'or'], 'and');
    o.show = oneOf(f.show, Object.keys(SHOW), 'all');
    o.pregnant = oneOf(f.pregnant, ['any', 'hide', 'only'], 'any');
    o.morph = oneOf(f.morph, ['any', 'hide', 'only'], 'any');
    o.tags = listOf((Array.isArray(f.tags) ? f.tags : []).map(Number), [0, 1, 2, 3, 4]);
    o.notTags = listOf((Array.isArray(f.notTags) ? f.notTags : []).map(Number), [0, 1, 2, 3, 4]);
    o.keepBest = Math.max(0, Math.min(99, Math.round(Number(f.keepBest) || 0)));
    o.priceMin = Math.max(0, Math.round(Number(f.priceMin) || 0));
    o.priceMax = Math.max(0, Math.round(Number(f.priceMax) || 0));
    if (o.priceMax && o.priceMin > o.priceMax) o.priceMax = o.priceMin;
    o.text = typeof f.text === 'string' ? f.text.slice(0, 40) : '';
    return o;
}

function isSet(f, k) {
    if (['gene', 'v', 'l', 'f', 'i'].includes(k)) return f[`${k}Min`] > 0 || f[`${k}Max`] < 100;
    if (k === 'price') return f.priceMin > 0 || f.priceMax > 0;
    if (k === 'text') return f.text.trim() !== '';
    const d = FILTERS[k];
    return Array.isArray(d) ? f[k].length > 0 : f[k] !== d;
}

// how many filters are set: on the main bar, under More filters, in all
export function activeCount(filters) {
    const f = normalize(filters);
    const main = MAIN.filter(k => isSet(f, k)).length;
    const more = MORE.filter(k => isSet(f, k)).length;
    return { main, more, total: main + more };
}

// Reset: every filter back, the species kept
export function reset(filters) {
    return { ...normalize(null), species: normalize(filters).species };
}

// the keys past the best `keep` of each species and sex, by gene score (unknown last), then name. Only sellable
// animals take a kept place, so the best adult is never the one sold
export function beyondBest(rows, keep) {
    const out = new Set();
    if (!(keep > 0)) return out;
    const groups = new Map();
    for (const r of rows) {
        if (r.block) continue;
        const k = `${r.species}|${r.animal.sex}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
    }
    for (const g of groups.values()) {
        g.sort((x, y) => ((y.animal.score ?? -1) - (x.animal.score ?? -1)) || nameOf(x).localeCompare(nameOf(y)) || String(x.key).localeCompare(String(y.key)));
        for (const r of g.slice(keep)) out.add(r.key);
    }
    return out;
}

const nameOf = r => String(r.displayName ?? r.animal.name ?? '');

// the search's match, on both desks: a row whose name (its displayName, the game's text, when set) holds the text, any
// case; every row for no text
export function nameMatch(text) {
    const t = String(text ?? '').trim().toLowerCase();
    return r => !t || nameOf(r).toLowerCase().includes(t);
}

// the rows the filters show. A row's displayName (the game's text) is what the name filter matches, when set
export function filterRows(rows, filters) {
    const f = normalize(filters);
    const beyond = f.keepBest > 0 ? beyondBest(rows, f.keepBest) : null;
    const named = nameMatch(f.text);
    return rows.filter(r => {
        const a = r.animal;
        if (f.species && r.species !== f.species) return false;
        if (f.sex === 'male' && a.sex !== Sex.male) return false;
        if (f.sex === 'female' && a.sex !== Sex.female) return false;
        if (f.ages.length && !f.ages.includes(ageOf(a))) return false;
        if (f.fertile === 'yes' && !isFertile(a)) return false;
        if (f.fertile === 'no' && isFertile(a)) return false;
        if (f.medals.length && !(r.medal !== undefined && f.medals.includes(r.medal))) return false;
        // the gene ranges moved off 0-100, each held or not; an unknown value holds none
        const held = [];
        for (const [k, value] of [['gene', () => a.score], ...Object.entries(GENE_LETTERS).map(([letter, id]) => [letter, () => geneOf(a, id)])]) {
            const lo = f[`${k}Min`];
            const hi = f[`${k}Max`];
            if (lo === 0 && hi === 100) continue;
            const g = value();
            held.push(g != null && g >= lo && g <= hi);
        }
        if (held.length && !(f.geneJoin === 'or' ? held.some(Boolean) : held.every(Boolean))) return false;
        if (f.show === 'sellable' && r.block) return false;
        if (f.show === 'quick' && r.block !== 'quick') return false;
        if (f.show === 'rehome' && r.block !== 'rehome') return false;
        if (f.show === 'listed' && r.block !== 'listed') return false;
        if (f.show === 'blocked' && (!r.block || r.block === 'listed' || r.block === 'quick' || r.block === 'rehome')) return false;
        if (f.pregnant === 'hide' && a.isPregnant) return false;
        if (f.pregnant === 'only' && !a.isPregnant) return false;
        if (f.morph !== 'any' && isColourMorph(a.colourMorph) !== (f.morph === 'only')) return false;
        if (f.tags.length && !f.tags.includes(r.tag)) return false;
        if (f.notTags.includes(r.tag)) return false;
        if (beyond && !beyond.has(r.key)) return false;
        if (f.priceMin > 0 && r.price < f.priceMin) return false;
        if (f.priceMax > 0 && !(r.price > 0 && r.price <= f.priceMax)) return false;
        if (!named(r)) return false;
        return true;
    });
}

// the desk's order: sellable first, then the best genes, then the name
export function sortRows(rows) {
    return rows.slice().sort((x, y) => (!!x.block - !!y.block)
        || ((y.animal.score ?? -1) - (x.animal.score ?? -1))
        || nameOf(x).localeCompare(nameOf(y)));
}

// what Tick all shown takes: sellable now, and not tagged Keep in storage unless the player filtered to Keep
export const TAG_KEEP = 4;
export function tickable(r, filters) {
    if (r.block) return false;
    return !(r.tag === TAG_KEEP && !normalize(filters).tags.includes(TAG_KEEP));
}

const pctText = v => (v == null ? '–' : String(v));

// The game's look for a row's facts (BEAST DESIGN.md: the game's icons, the game's traffic light), as the trade
// centre's list draws them (MarketAnimalListItem.js, AnimalStatusIcons.js; build 27123509)
const icon = name => `img/icons/${name}.svg`;
// sex: the game's icon on a badge, blue for male and pink for female (IconBadge.css genderColors; GameTypes.js)
export const SEX_LOOK = Object.freeze({
    [Sex.male]: Object.freeze({ icon: icon('IconMale'), cls: 'male' }),
    [Sex.female]: Object.freeze({ icon: icon('IconFemale'), cls: 'female' }),
    [Sex.unisex]: Object.freeze({ icon: icon('IconUnisex'), cls: 'unisex' }),
});
// maturity: the game's age dial, by its maturity value (ManagementDataTypes.js getMaturityIconFromEnum)
export const MATURITY_ICONS = Object.freeze({
    [Maturity.infant]: icon('Icon_AgeDial_Child'),
    [Maturity.youngAdult]: icon('Icon_AgeDial_YoungAdult'),
    [Maturity.adult]: icon('Icon_AgeDial_Adult'),
    [Maturity.elderly]: icon('Icon_AgeDial_Elderly'),
    [Maturity.youngAdultInfertile]: icon('Icon_AgeDial_YoungAdultInfertile'),
    [Maturity.adultInfertile]: icon('Icon_AgeDial_AdultInfertile'),
    [Maturity.elderlyInfertile]: icon('Icon_AgeDial_ElderlyInfertile'),
});
// the genetics medal: the game's medal icon; none is its neutral dash (GameTypes.js getAppealIconAndMod)
export const MEDAL_ICONS = Object.freeze({
    gold: icon('Icon_Genetics_Gold'), silver: icon('Icon_Genetics_Silver'), bronze: icon('Icon_Genetics_Bronze'),
    none: icon('Icon_Trend_Neutral'),
});
// each gene's icon (editors.park.animaldatabasetab.lua: IconSize, IconLongevity, IconFertility, IconImmunity)
export const GENE_ICONS = Object.freeze({
    size: icon('IconSize'), longevity: icon('IconLongevity'), fertility: icon('IconFertility'), immunity: icon('IconImmunity'),
});
// the game's traffic light for a gene: under 0.33 negative, from 0.66 positive, warning between
// (editors.park.animaldatabasetab.lua:1036-1049; NeedsBar.js getNeedsBarColourMod)
export const GENE_BAD = 0.33;
export const GENE_GOOD = 0.66;
export function geneLevel(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return value < GENE_BAD ? 'bad' : value >= GENE_GOOD ? 'good' : 'warn';
}
// a colour morph, by its label: the game names each <species>_variation_colourmorphN, with a shade (_value333) or a sex
// after it in some species (animals.fdb Visual_ColourVariationData gives a habitat species' morphs their type). Every other
// <species>_variation_ label is the species' usual coat: _default, its shades (_default_value000, 333, 666), _male,
// _female. A label in no such form is neither
export const isColourMorph = raw => /_variation_colou?rmorph\d/i.test(String(raw == null ? '' : raw));
export const isCommonMorph = raw => /_variation_/i.test(String(raw == null ? '' : raw)) && !isColourMorph(raw);
// confidence on the same three colours (UI list item 10)
export const CONFIDENCE_LEVELS = Object.freeze({ high: 'good', medium: 'warn', low: 'bad', none: null });

// the table's cells (spec 3.5): Animal, Species, Age, Rating, Genes, V, L, F, I, Colour morph, Price, Confidence,
// State. names: { animal(raw), species(raw), morph(raw), problem(symbol) }, the game's text. look: the icons and traffic-light levels
// the game would show for them
export function cells(r, names = {}) {
    const a = r.animal;
    const t = (fn, raw) => (typeof fn === 'function' ? fn(raw) : String(raw == null ? '' : raw));
    const level = id => (geneOf(a, id) == null ? null : geneLevel((a.genes || {})[id]));
    const capped = r.cap != null && r.price > r.cap;
    return {
        look: {
            sex: SEX_LOOK[a.sex] || null,
            age: MATURITY_ICONS[a.maturity] || null,
            medal: r.medal === undefined ? null : MEDAL_ICONS[r.medal],
            v: level('size'), l: level('longevity'), f: level('fertility'), i: level('immunity'),
            // a price held to the game's cap shows its confidence in red (UI list item 55)
            confidence: capped ? 'bad' : CONFIDENCE_LEVELS[r.confidence] ?? null,
            capped,
            commonMorph: isCommonMorph(a.colourMorph),
        },
        animal: t(names.animal, a.name),
        species: t(names.species, a.species),
        age: r.age == null ? '–' : (Math.floor(r.age * 10) / 10).toFixed(1),
        rating: r.medal === undefined ? '–' : r.medal[0].toUpperCase() + r.medal.slice(1),
        genes: pctText(a.score),
        v: pctText(geneOf(a, 'size')),
        l: pctText(geneOf(a, 'longevity')),
        f: pctText(geneOf(a, 'fertility')),
        i: pctText(geneOf(a, 'immunity')),
        morph: a.colourMorph ? t(names.morph, a.colourMorph) : '',
        // the price the market would take: held to the game's cap once a check knows it (UI list item 51)
        price: r.price > 0 ? String(Math.round(heldToCap(r.price, r.cap, r.floor))).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : '–',
        // a price held to the cap: one bar, in red (UI list items 55, 60)
        confidence: capped ? 'low' : r.confidence,
        state: stateText(r, names.problem),
    };
}

export { GENE_IDS };
