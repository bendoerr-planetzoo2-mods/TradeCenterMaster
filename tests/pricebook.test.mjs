// The price book (spec 6.8, 11.1 bb): node --test tests/pricebook.test.mjs
// With PZ2QOL set to a PZ2QoL fork checkout at d9e56bf, the key is compared with PZ2QoL's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPriceBook, isFrontierZoo, isOwnListing, listingKey, OWN_PLAYER, readListing } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/pricebook.js';
import { readAnimal } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
import { row, genesOf } from './rows.mjs';
import { parity } from './parity.mjs';

const PLAYER = ['hubAnimalsData', 'marketListPlayers', 3];

// a market row from a player, CC, with overrides
function listing(over = {}) {
    return {
        id: 'animal_1', name: 'Baingana', species: 'Warthog_Common', gender: 0, maturity: 2,
        ratings: 'Silver', colormorphLabel: ' Normal ', auctionPrice: 1200, auctionIsConservationCredits: true,
        auctionSource: 'Halcyon Kalahari Cradle', auctionSourcePlayerContext: PLAYER,
        ...genesOf(0.5, 0.6, 0.7, 0.8),
        ...over,
    };
}

test('the key: the row\'s species, name, sex, maturity, shoal, exhibit, genes × 10,000, price and CC', () => {
    assert.equal(listingKey(readAnimal(row(listing()))), 'Warthog_Common|Baingana|0|2|0|0|5000|6000|7000|8000|1200|1');
    assert.equal(listingKey(readAnimal(row(listing({ 'genetics/size/value': undefined })))), 'Warthog_Common|Baingana|0|2|0|0||6000|7000|8000|1200|1');
    assert.notEqual(listingKey(readAnimal(row(listing()))), listingKey(readAnimal(row(listing({ auctionPrice: 1100 })))), 'a new price is a new key');
    assert.equal(listingKey(readAnimal(row(listing({ species: undefined })))), undefined);
    assert.equal(listingKey(readAnimal(row(listing({ auctionPrice: 0 })))), undefined);
});

test('Frontier Zoo\'s own listing: the source names it and no player is attached', () => {
    assert.equal(isFrontierZoo(row(listing({ auctionSource: 'Frontier Zoo', auctionSourcePlayerContext: undefined }))), true);
    assert.equal(isFrontierZoo(row(listing({ auctionSource: '[AnimalExchange_Source_Description:Value=|Frontier Zoo|]', auctionSourcePlayerContext: [] }))), true);
    assert.equal(isFrontierZoo(row(listing({ auctionSource: 'Frontier Zoo' }))), false, 'a player is attached');
    assert.equal(isFrontierZoo(row(listing({ auctionSource: 'Frontier Zoo', auctionSourcePlayerContext: '' }))), true, 'an empty value is no player, as the game reads it');
    assert.equal(isFrontierZoo(row(listing({ auctionSource: 'Frontier Zoo', auctionSourcePlayerContext: null }))), true);
    assert.equal(isFrontierZoo(row(listing())), false);
});

test('the player\'s own listing: the seller profile\'s flag, else its name against the player\'s own (S26a 4.3)', () => {
    // the game's DataStore as path/field -> value
    const reader = values => (path, field) => values[`${path.join('/')}/${field}`];
    const seller = PLAYER.join('/');
    assert.deepEqual(OWN_PLAYER, ['player']);
    const own = over => isOwnListing(row(listing()), reader({ 'player/name': 'Glyph#36311', ...over }));
    assert.equal(own({ [`${seller}/isOwnProfile`]: true, [`${seller}/name`]: 'Other#1' }), true, 'the flag first');
    assert.equal(own({ [`${seller}/isOwnProfile`]: false, [`${seller}/name`]: 'Glyph#36311' }), false, 'the flag first');
    assert.equal(own({ [`${seller}/isOwnProfile`]: null, [`${seller}/name`]: 'Glyph#36311' }), true, 'null, as in game: the same name');
    assert.equal(own({ [`${seller}/name`]: ' Glyph#36311 ' }), true, 'names compared trimmed');
    assert.equal(own({ [`${seller}/name`]: 'Mira#20417' }), false, 'another name');
    assert.equal(own({ [`${seller}/name`]: 'glyph#36311' }), false, 'names compared exactly');
    assert.equal(own({ [`${seller}/name`]: 'Glyph' }), false, 'the discriminator kept');
    assert.equal(own({ [`${seller}/name`]: '[STRING_LITERAL:Value=|Glyph#36311|]' }), true, 'the game\'s literal wrapper on one side (Old Man on #15)');
    assert.equal(own({ [`${seller}/name`]: '[STRING_LITERAL:Value=|Glyph#36311|]', 'player/name': '[STRING_LITERAL:Value=|Glyph#36311|]' }), true, 'on both');
    assert.equal(own({ [`${seller}/name`]: '[STRING_LITERAL:Value=|Mira#20417|]' }), false, 'a wrapped other name');
    assert.equal(own({ [`${seller}/name`]: '[STRING_LITERAL:Value=||]' }), undefined, 'a wrapped empty name: unknown');
    assert.equal(own({ [`${seller}/name`]: '' }), undefined, 'no seller name: unknown');
    assert.equal(own({ [`${seller}/name`]: 'Mira#20417', 'player/name': undefined }), undefined, 'no own name: unknown');
    assert.equal(own({ [`${seller}/name`]: 'Mira#20417', 'player/name': '  ' }), undefined, 'a blank own name: unknown');
    assert.equal(isOwnListing(row(listing()), () => { throw new Error('no store'); }), undefined, 'a read that throws: unknown');
    assert.equal(isOwnListing(row(listing())), undefined, 'no read: unknown');
    assert.equal(isOwnListing(row(listing({ auctionSourcePlayerContext: [] })), reader({})), false, 'no seller: not the player\'s');
});

test('readListing keeps CC listings from players, with the fields the book needs', () => {
    const l = readListing(row(listing()));
    assert.ok(!('listingId' in l), 'no listing ID: a Market row has none, its id is its place on its page (S26e)');
    assert.equal(l.species, 'Warthog_Common');
    assert.equal(l.medal, 'silver');
    assert.equal(l.colourMorph, 'Normal');
    assert.deepEqual(l.genes, { size: 0.5, longevity: 0.6, fertility: 0.7, immunity: 0.8 });
    assert.equal(l.score, 65);
    assert.equal(l.price, 1200);
    assert.equal(l.stage, 'adult');
    assert.equal(l.age, null, 'no age on the row: none');
    assert.equal(readListing(row(listing({ age: '[AnimalExchange_Animal_Age:Years=(4.1)]' }))).age, 4.1, 'its age in years, as the Market row gives it (UI list item 79)');
});

test('readListing leaves out cash listings, Frontier Zoo\'s, and rows without a species or price', () => {
    assert.equal(readListing(row(listing({ auctionIsConservationCredits: false }))), null);
    assert.equal(readListing(row(listing({ auctionSource: 'Frontier Zoo', auctionSourcePlayerContext: undefined }))), null);
    assert.equal(readListing(row(listing({ species: '' }))), null);
    assert.equal(readListing(row(listing({ auctionPrice: -5 }))), null);
});

test('a refresh replaces its species\' listings and no other species\'', () => {
    let t = 1000;
    const book = createPriceBook({ now: () => t });
    book.replace('Warthog_Common', [readListing(row(listing())), readListing(row(listing({ id: 'animal_2', name: 'Fola', auctionPrice: 900 })))]);
    book.replace('[Animal_Meerkat]', [readListing(row(listing({ species: 'Meerkat', id: 'animal_3' })))]);
    assert.equal(book.forSpecies('Warthog_Common').length, 2);
    assert.equal(book.refreshedAt('Warthog_Common'), 1000);
    t = 5000;
    book.replace('[Animal_Warthog_Common]', [readListing(row(listing({ id: 'animal_4', name: 'Abeo', auctionPrice: 1500 })))]);
    assert.deepEqual(book.forSpecies('Warthog_Common').map(l => l.name), ['Abeo'], 'what the earlier refresh saw is gone');
    assert.equal(book.refreshedAt('Animal_Warthog_Common'), 5000);
    assert.equal(book.forSpecies('Meerkat').length, 1, 'another species keeps its own');
    assert.equal(book.refreshedAt('Meerkat'), 1000);
    assert.equal(book.listings().length, 2);
});

test('a species never refreshed has no listings and no time', () => {
    const book = createPriceBook();
    assert.deepEqual(book.forSpecies('Okapi'), []);
    assert.equal(book.refreshedAt('Okapi'), undefined);
});

test('a listing read twice in one refresh is one entry; skipped rows are dropped', () => {
    const book = createPriceBook();
    const same = readListing(row(listing()));
    assert.deepEqual(book.replace('Warthog_Common', [same, null, readListing(row(listing({ id: 'animal_9' })))]), { kept: 1, dropped: 0 });
    assert.equal(book.forSpecies('Warthog_Common').length, 1);
});

test('an entry of another species is dropped and counted, not priced as this one', () => {
    const book = createPriceBook();
    const r = book.replace('Warthog_Common', [readListing(row(listing())), readListing(row(listing({ species: 'Meerkat', id: 'animal_5' })))]);
    assert.deepEqual(r, { kept: 1, dropped: 1 });
    assert.deepEqual(book.forSpecies('Warthog_Common').map(l => l.species), ['Warthog_Common']);
    assert.deepEqual(book.forSpecies('Meerkat'), []);
});

test('an empty complete refresh empties the species', () => {
    const book = createPriceBook();
    book.replace('Warthog_Common', [readListing(row(listing()))]);
    book.replace('Warthog_Common', []);
    assert.deepEqual(book.forSpecies('Warthog_Common'), []);
    assert.notEqual(book.refreshedAt('Warthog_Common'), undefined, 'refreshed, with no listings');
});

test('listeners hear each change; one failing listener doesn\'t stop the next', () => {
    const book = createPriceBook();
    const heard = [];
    book.onChange(() => { throw new Error('bad listener'); });
    const off = book.onChange(s => heard.push(s));
    book.replace('[Animal_Okapi]', []);
    book.clear();
    off();
    book.replace('Okapi', []);
    assert.deepEqual(heard, ['Okapi', null]);
});

test('clear empties the book', () => {
    const book = createPriceBook();
    book.replace('Okapi', [readListing(row(listing({ species: 'Okapi' })))]);
    book.clear();
    assert.deepEqual(book.listings(), []);
    assert.deepEqual(book.species(), []);
});

test('the book is kept in memory only: it never touches localStorage', () => {
    const touched = [];
    const saved = globalThis.localStorage;
    globalThis.localStorage = { getItem: k => touched.push(k), setItem: k => touched.push(k), removeItem: k => touched.push(k) };
    try {
        const book = createPriceBook();
        book.replace('Okapi', [readListing(row(listing({ species: 'Okapi' })))]);
        book.forSpecies('Okapi');
        book.clear();
    }
    finally {
        globalThis.localStorage = saved;
    }
    assert.deepEqual(touched, []);
});

// PZ2QoL's listingKey on the same animals (spec 6.8: the key stays PZ2QoL's).
const KEYED = [
    listing(),
    listing({ name: undefined, gender: 1, maturity: 0, auctionPrice: 75 }),
    listing({ isShoal: true, ...genesOf(undefined, undefined, undefined, undefined) }),
    listing({ isExhibit: true, ...genesOf(0.123456, 0.5, 0.33333, 1) }),
    listing({ auctionIsConservationCredits: false }),
];
const REF = parity('PZ2QOL', 'mods/PZ2QoL/UI/UIGameface/js/mods/pz2qol', 'd9e56bf', KEYED.length);
test('parity: the key matches PZ2QoL\'s listingKey at d9e56bf', { skip: REF.skip }, async t => {
    const head = REF.check(assert);
    const pricing = await REF.load('pricing.js');
    for (const values of KEYED) {
        const a = readAnimal(row(values));
        const theirs = pricing.listingKey({
            species: a.species, name: a.name, gender: a.sex, maturity: a.maturity,
            isShoal: a.isShoal, isExhibit: a.isExhibit, genes: a.genes, price: a.price, isCC: a.isCC,
        });
        assert.equal(listingKey(a), theirs, JSON.stringify(values));
    }
    t.diagnostic(`parity: ${KEYED.length} of ${KEYED.length} compared against PZ2QoL ${head}`);
});

// UI list item 99: a listing keeps its portrait's file name, as the Market's own row draws it, for the species list
test('readListing keeps the row\'s portrait file name; anything that isn\'t a plain file name is left out (UI list item 99)', () => {
    assert.equal(readListing(row(listing({ animalIconSource: 'thumbnail_Wolf_Grey_f_normal' }))).icon, 'thumbnail_Wolf_Grey_f_normal');
    assert.equal(readListing(row(listing({ animalIconSource: '../x.png' }))).icon, undefined);
    assert.equal(readListing(row(listing())).icon, undefined, 'none given');
});
