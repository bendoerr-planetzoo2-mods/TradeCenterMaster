// Trade Center Master: an animal as TCM sees it, read from a row of the game's storage or market
// list. No game imports.
//
// row: BEAST's row (BEAST spec 4.7): row.get(field) and row.getAt(path, field).
import { GENE_IDS, geneScore, readGenes, toNumber } from './genes.js';

// The game's values for a row's `gender` and `maturity`.
export const Sex = Object.freeze({ male: 0, female: 1, unisex: 2 });
export const Maturity = Object.freeze({
    infant: 0, youngAdult: 1, adult: 2, elderly: 3,
    youngAdultInfertile: 4, adultInfertile: 5, elderlyInfertile: 6,
});

// The age groups prices are compared in: an infant is juvenile, an elderly animal elderly, any
// other adult. An infertile elderly animal (elderlyInfertile) counts as adult, as in the reference
// (PZ2QoL's lifeStage), on purpose: the market refuses it anyway (isInfertileElderly), so it only
// decides the group such an animal would compare in.
export const Stage = Object.freeze({ juvenile: 'juvenile', adult: 'adult', elderly: 'elderly' });

export function stageOf(maturity) {
    if (maturity === Maturity.infant) {
        return Stage.juvenile;
    }
    if (maturity === Maturity.elderly) {
        return Stage.elderly;
    }
    return Stage.adult;
}

// The genetics medal of the Rating column, lower case: 'none', 'bronze', 'silver' or 'gold'.
// Undefined for a shoal, which has none, and for anything the row doesn't give as one of those.
export const MEDALS = Object.freeze(['none', 'bronze', 'silver', 'gold']);

export function medalOf(animal) {
    if (animal.isShoal || typeof animal.medal !== 'string') {
        return undefined;
    }
    const m = animal.medal.trim().toLowerCase();
    return MEDALS.includes(m) ? m : undefined;
}

// An elderly animal past breeding: the Franchise market doesn't take it.
export function isInfertileElderly(animal) {
    return animal.maturity === Maturity.elderlyInfertile;
}

// The row fields readAnimal reads, for BEAST's data layer to read with the row (BEAST spec 4.7).
export const ANIMAL_FIELDS = Object.freeze([
    'id', 'name', 'species', 'gender', 'maturity', 'isShoal', 'isExhibit', 'isPregnant',
    'ratings', 'colormorphLabel', 'auctionPrice', 'auctionIsConservationCredits',
    ...GENE_IDS.map(id => `genetics/${id}/value`),
]);

// The animal of a row. medal: the Rating column's 'none', 'bronze', 'silver' or 'gold'.
// colourMorph: what the info panel shows under Colour morph. price: the listing's asking price,
// in CC when isCC.
export function readAnimal(row) {
    const animal = {
        id: row.get('id'),
        name: row.get('name'),
        species: row.get('species'),
        sex: row.get('gender'),
        maturity: row.get('maturity'),
        isShoal: !!row.get('isShoal'),
        isExhibit: !!row.get('isExhibit'),
        isPregnant: !!row.get('isPregnant'),
        medal: row.get('ratings'),
        colourMorph: row.get('colormorphLabel'),
        price: toNumber(row.get('auctionPrice')),
        isCC: !!row.get('auctionIsConservationCredits'),
        genes: readGenes(row),
    };
    animal.stage = stageOf(animal.maturity);
    animal.score = geneScore(animal);
    return animal;
}
