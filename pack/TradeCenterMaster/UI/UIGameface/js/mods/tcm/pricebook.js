// Trade Center Master: the price book (spec 6.8). Each species' listings as its last Refresh
// prices read them: CC listings from players only. Filled only by refreshes (11.1 bb), each one
// replacing its species; nothing is recorded from browsing. Kept in memory only (11.1 x): empty
// after a restart. No game imports: the refresh reads the rows and hands them over.
import { medalOf, readAnimal } from './animal.js';
import { ageYears } from './deskrows.js';
import { speciesId } from './species.js';

// The row fields readListing reads besides the animal's (BEAST spec 4.7).
export const LISTING_FIELDS = Object.freeze(['age', 'auctionSource', 'auctionSourcePlayerContext']);

// A listing's key: what the row shows, so a listing read twice in one refresh is one entry. Its
// fields are the reference's (spec 6.8): species, name, sex, maturity, shoal, exhibit, the four
// genes × 10,000, price, CC. Undefined without a species or a price above 0.
export function listingKey(animal) {
    if (!animal.species || !(animal.price > 0)) {
        return undefined;
    }
    const genes = animal.genes || {};
    const gene = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10000) : '');
    return [
        animal.species,
        animal.name == null ? '' : String(animal.name),
        animal.sex,
        animal.maturity,
        animal.isShoal ? 1 : 0,
        animal.isExhibit ? 1 : 0,
        gene(genes.size), gene(genes.longevity), gene(genes.fertility), gene(genes.immunity),
        animal.price,
        animal.isCC ? 1 : 0,
    ].join('|');
}

// Frontier Zoo's own listing (its starter animals): the source names Frontier Zoo and no seller
// player is attached. The exact source text is a first-session check (spec 11.4).
export function isFrontierZoo(row) {
    const player = row.get('auctionSourcePlayerContext');
    const hasPlayer = !!player && player.length > 0;   // the game's own test (AnimalMarketInfoPanel.js:158)
    const source = row.get('auctionSource');
    return !hasPlayer && typeof source === 'string' && /frontier\s*zoo/i.test(source);
}

// The player's own profile in the game's DataStore (the game's PLAYER_CONTEXT, ContextUtil.js:28): its
// name is the player's display name (StartScreenHUD sets it).
export const OWN_PLAYER = Object.freeze(['player']);

// a display name as compared: trimmed, without the game's literal wrapper ("[STRING_LITERAL:Value=|Glyph#36311|]"), so
// a wrapper on one side only can't hide a match (Old Man on #15); case and the #discriminator kept
const LITERAL = /^\[STRING_LITERAL:Value=\|(.*)\|\]$/;
const nameText = v => {
    if (typeof v !== 'string') return '';
    const s = v.trim();
    const m = LITERAL.exec(s);
    return (m ? m[1] : s).trim();
};

// Whether the player is the listing's seller. The seller's profile, a DataStore path the row names
// (auctionSourcePlayerContext), says isOwnProfile (the game's AnimalMarketInfoPanel.js:162); in game it
// read null on other players' profiles (S26a 4.3). Without it, the seller's name against the player's own
// (OWN_PLAYER): the same name is the player's, another name another player's. read(path, field) reads the
// game's DataStore; true or false, or undefined when neither can be read. Undefined counts as another
// player's (pricing.js leaves out only isOwn === true), and a refresh counts it (ownUnknown).
export function isOwnListing(row, read) {
    const player = row.get('auctionSourcePlayerContext');
    if (!player || !(player.length > 0)) {
        return false;
    }
    if (typeof read !== 'function') {
        return undefined;
    }
    const path = Array.isArray(player) ? player : [player];
    try {
        const own = read(path, 'isOwnProfile');
        if (typeof own === 'boolean') {
            return own;
        }
        const seller = nameText(read(path, 'name'));
        const me = nameText(read(OWN_PLAYER, 'name'));
        return seller && me ? seller === me : undefined;
    }
    catch (_) {
        return undefined;
    }
}

// a row's portrait file name, or undefined (MarketAnimalListItem.js reads animalIconSource)
const iconOf = row => {
    const v = row.get('animalIconSource');
    return typeof v === 'string' && /^[\w-]+$/.test(v) ? v : undefined;
};

// The book's entry for a market row, or null when the book doesn't keep it: a cash listing,
// Frontier Zoo's own, or a row without a species or a price above 0 (spec 6.2, 6.8). opts.read, the
// game's DataStore read, gives isOwn: the player's own live listing (spec 3.8 leaves those out).
// No listing ID: the page has none. A Market row's `id` is its place on its page, 0 to 11 on every
// page (S26e), so the book keeps none (release 1 plan deviation 25).
export function readListing(row, opts = {}) {
    const animal = readAnimal(row);
    const key = listingKey(animal);
    if (key === undefined || !animal.isCC || isFrontierZoo(row)) {
        return null;
    }
    const morph = typeof animal.colourMorph === 'string' ? animal.colourMorph.trim() : '';
    return {
        key,
        species: animal.species,
        name: animal.name,
        sex: animal.sex,
        maturity: animal.maturity,
        stage: animal.stage,
        // its age in years when the refresh read it (the Animal pane's timeline, UI list item 79), or null
        age: ageYears(row.get('age')),
        isShoal: animal.isShoal,
        isExhibit: animal.isExhibit,
        medal: medalOf(animal),
        colourMorph: morph || undefined,
        genes: { ...animal.genes },
        score: animal.score,
        price: animal.price,
        isOwn: isOwnListing(row, opts.read),
        // the portrait's file name (img/AnimalThumbnails/Textures/<it>.png), as the Market's own row draws it, for Market
        // Insights' species list (UI list item 99); not in the key
        icon: iconOf(row),
    };
}

// A book. now(): the clock, in ms.
export function createPriceBook({ now = () => Date.now() } = {}) {
    const bySpecies = new Map();      // species id -> { at, listings }
    const listeners = new Set();

    function tell(species) {
        for (const fn of listeners) {
            try {
                fn(species);
            }
            catch (_) {
                // one listener never stops another
            }
        }
    }

    return {
        // A refresh that read every page: the species' listings become what it read (entries from
        // readListing; nulls are skipped). Call it only for a complete refresh: one that stopped
        // early changes nothing (spec 6.8). An entry of another species is dropped and counted,
        // so a stray row can't be priced as this species. Returns { kept, dropped }.
        replace(species, entries) {
            const id = speciesId(species);
            const byKey = new Map();
            let dropped = 0;
            for (const e of entries) {
                if (!e || e.key === undefined) {
                    continue;
                }
                if (speciesId(e.species) !== id) {
                    dropped += 1;
                    continue;
                }
                byKey.set(e.key, e);
            }
            bySpecies.set(id, { at: now(), listings: [...byKey.values()] });
            tell(id);
            return { kept: byKey.size, dropped };
        },
        // The species' listings from its last refresh; empty if it hasn't been refreshed.
        forSpecies: species => (bySpecies.get(speciesId(species)) || { listings: [] }).listings.slice(),
        // Every species' listings.
        listings: () => [...bySpecies.values()].flatMap(s => s.listings),
        // When the species was last refreshed (ms), or undefined.
        refreshedAt: species => (bySpecies.get(speciesId(species)) || {}).at,
        species: () => [...bySpecies.keys()],
        clear() {
            bySpecies.clear();
            tell(null);
        },
        // fn(species id, or null for all) after each change. Returns the unsubscribe.
        onChange(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },
    };
}
