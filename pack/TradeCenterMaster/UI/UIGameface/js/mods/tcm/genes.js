// Trade Center Master: an animal's genes and its gene score (spec 8.3).
//
// The score is the one Gene Lens Master's badges show, so a price fitted to it agrees with
// the badge the player sees: the same read rule and the same formula. No game imports.

// The four genes as the game names them in a row. The game shows `size` as Vitality (spec 6.8).
export const GENE_IDS = Object.freeze(['size', 'longevity', 'fertility', 'immunity']);

// A number from a row. The game may send display text ("1,250"), so text is read for its digits.
export function toNumber(raw) {
    if (typeof raw === 'number') {
        return Number.isFinite(raw) ? raw : undefined;
    }
    if (typeof raw === 'string') {
        const n = parseFloat(raw.replace(/[^\d.-]/g, ''));
        return Number.isFinite(n) ? n : undefined;
    }
    return undefined;
}

// A gene as the game sends it, 0 to 1. Anything outside that isn't a gene value, so it counts as
// unknown: a 0-to-100 guess would read a 1% gene as 100% (Gene Lens Master, GeneLens#1).
export function geneValue(raw) {
    const n = toNumber(raw);
    return n !== undefined && n >= 0 && n <= 1 ? n : undefined;
}

// The four genes of a row: { size, longevity, fertility, immunity }, each 0 to 1 or undefined.
// row: BEAST's row (BEAST spec 4.7), row.getAt(path, field).
export function readGenes(row) {
    const genes = {};
    for (const id of GENE_IDS) {
        genes[id] = geneValue(row.getAt(['genetics', id], 'value'));
    }
    return genes;
}

// The genes the game shows for this animal: none for a shoal, Longevity and Fertility for an
// exhibit animal, all four otherwise.
export function countedGenes(animal) {
    if (animal.isShoal) {
        return [];
    }
    if (animal.isExhibit) {
        return ['longevity', 'fertility'];
    }
    return GENE_IDS.slice();
}

// The gene score, 0 to 100: the mean of the counted genes it knows, × 100, rounded. Null when it
// knows none of them (a shoal always).
export function geneScore(animal) {
    const genes = animal.genes || {};
    let sum = 0;
    let count = 0;
    for (const id of countedGenes(animal)) {
        const v = genes[id];
        if (typeof v === 'number' && Number.isFinite(v)) {
            sum += v;
            count += 1;
        }
    }
    return count === 0 ? null : Math.round(sum / count * 100);
}
