// Trade Center Master: species names as the game shows them, in the player's language (spec 8.3).
// No setting: always the game's own name, or the internal one when the game has none. No game
// imports: the game's text lookup is passed in, so Node tests it.
//
// A row's species comes as "[Animal_Warthog_Common]", "Animal_Warthog_Common" or
// "Warthog_Common". The game's species list adds text after the brackets ("[Animal_Cheetah]n",
// S26a 4.1): the key is what the first brackets hold, whatever follows. The game's name for it is
// the row's own symbol when it sends one in brackets, else the text symbol Animal_<id>.
const BRACKETED = /^\[([^\]]*)\]/;

// "Warthog_Common" from any of the three forms.
export function speciesId(raw) {
    let s = raw == null ? '' : String(raw).trim();
    const own = BRACKETED.exec(s);
    if (own) {
        s = own[1];
    }
    return s.startsWith('Animal_') ? s.slice('Animal_'.length) : s;
}

// The internal name, readable: "Warthog Common".
export function internalName(raw) {
    return speciesId(raw).split('_').filter(Boolean).join(' ') || 'Unknown species';
}

// The game's text, or null when it gave none: an empty string, the symbol back ("[Animal_X]"),
// or its missing-text marker ("!Animal_X!").
function gameText(t, symbol) {
    if (typeof t !== 'string') {
        return null;
    }
    const s = t.trim();
    return s && s !== `[${symbol}]` && !/^!.*!$/.test(s) ? s : null;
}

// text: { has(symbol) -> bool, translate('[symbol]') -> string }, the game's text lookup.
// onFail(error): told once, the first time the lookup throws; the internal name is shown instead.
// Returns name(raw). Only the game's own names are kept: a name asked for before the game's text
// is ready is asked again next time, not stuck as the internal one.
export function createSpeciesNames(text, onFail = () => {}) {
    const found = new Map();
    let reported = false;
    return function name(raw) {
        const id = speciesId(raw);
        if (found.has(id)) {
            return found.get(id);
        }
        try {
            // the row's own symbol first ("[X]"), then Animal_<id>
            const own = BRACKETED.exec(raw == null ? '' : String(raw).trim());
            const symbols = own && own[1] ? [own[1], `Animal_${id}`] : [`Animal_${id}`];
            for (const symbol of new Set(symbols)) {
                if (id && text.has(symbol)) {
                    const t = gameText(text.translate(`[${symbol}]`), symbol);
                    if (t) {
                        found.set(id, t);
                        return t;
                    }
                }
            }
        }
        catch (e) {
            if (!reported) {
                reported = true;
                try {
                    onFail(e);
                }
                catch (_) {
                    // a failing handler never breaks a name
                }
            }
        }
        return internalName(raw);
    };
}

// Each species' life stages, in years, from the game's own data: animals.fdb, table Lifecycle_LongevityData (game build
// 27123509), [SexualMaturityAge, AdultPrimeAge, ElderlyAge, Min, Max]: the ages a young adult, an adult and an elderly
// animal start at, and the shortest and longest life. The game's Timeline puts its stage marks at the first three (a
// meerkat's, measured on the game's own: 3, 5 and 11 years of a 14.8-year bar) and ends its bar at the animal's own
// life, which lies between Min and Max. Market Insights' Animal pane draws its timeline from these (UI list item 79). A
// species added by a game update is missing until the table is read again
const LIFE_STAGES = Object.freeze({
    Aardvark: [2, 5, 16, 18, 28], Antelope_Nyala: [1.5, 5, 14, 15, 23], Antelope_Sable: [1.5, 5, 15, 16, 22],
    Antelope_Springbok: [1, 2, 6, 7, 14], Babirusa_NorthSulawesi: [2, 4, 11, 12, 24],
    Bear_EurasianBrown: [4, 8, 25, 22, 26], Bear_Grizzly: [5, 8, 25, 22, 26], Bear_Sun: [4, 8, 23, 25, 30],
    Beaver_Eurasian: [2, 4, 9, 10, 24], Binturong: [2.5, 5, 15, 15, 25], Bison_European: [3, 5, 20, 14, 28],
    Bittern_Eurasian: [1, 3, 8, 9, 11], Boar_Wild: [1, 3, 12, 13, 27], Buffalo_Cape: [4, 5, 16, 11, 32],
    Camel_Bactrian: [6, 11, 35, 30, 45], Cheetah: [2, 4, 15, 12, 20], Chimpanzee_Western: [14, 18, 50, 36, 60],
    Crocodile_Saltwater: [14, 25, 64, 70, 114], Deer_Red: [4, 7, 18, 20, 27], Dog_AfricanWild: [1.5, 4, 10, 12, 17],
    Dolphinfish: [1, 1, 2, 2, 5], Eagle_Golden: [5, 7, 16, 17, 40], Eagle_WhiteTailedSea: [5, 10, 28, 30, 40],
    Elephant_AfricanSavannah: [10, 20, 60, 60, 86], Elephant_Indian: [11, 20, 51, 55, 70],
    Flamingo_Greater: [3, 8, 27, 30, 50], Gazelle_Thomsons: [2, 4, 9, 10, 20], Gharial: [16, 19, 50, 30, 65],
    Gibbon_Siamang: [8, 12, 40, 30, 50], Giraffe_Masai: [4, 8, 32, 25, 37], Giraffe_Reticulated: [4, 7, 32, 20, 35],
    Gorilla_WesternLowland: [10, 15, 44, 35, 60], Grouper_Giant: [6, 11, 28, 30, 50], Hare_Mountain: [1, 2, 4, 4, 10],
    Hippopotamus_Common: [7, 14, 40, 40, 55], Hornbill_Great: [5, 11, 32, 35, 60],
    Horse_Przewalskis: [2, 7, 23, 25, 36], Hyena_Spotted: [3, 5, 12, 12, 20],
    Kangaroo_GoodfellowsTree: [3, 4, 9, 10, 20], Lemur_RingTailed: [3, 6, 16, 16, 27],
    Leopard_African: [2.5, 4, 15, 12, 20], Leopard_Snow: [3, 5, 20, 15, 25], Lion_African: [3, 5, 15, 12, 20],
    Lionfish_Red: [1, 3, 9, 10, 20], Lizard_KomodoDragon: [8, 11, 23, 25, 30], Lizard_NileMonitor: [4, 5, 9, 10, 20],
    Lynx_Eurasian: [3, 5, 14, 12, 24], Magpie_JavanGreen: [2, 3, 7, 8, 15], Manatee_WestIndian: [7, 12, 40, 30, 50],
    Meerkat: [3, 5, 11, 12, 20], Monkey_GoldenLionTamarin: [3, 4, 9, 10, 20], Orangutan_Sumatran: [10, 17, 41, 44, 58],
    Oryx_Gemsbok: [2, 5, 16, 18, 23], Ostrich_Common: [3, 10, 36, 40, 50], Otter_AsianSmallClawed: [2, 4, 10, 11, 16],
    Owl_LongEared: [1, 3, 9, 10, 13], Panda_Giant: [6, 8, 20, 15, 30], Panda_Red: [1.5, 3, 7, 8, 15],
    Pangolin_Sunda: [2, 3, 6, 7, 20], Parakeet_LongTailed: [2, 3, 5, 5, 12], Penguin_African: [5, 6, 14, 10, 30],
    Puffer_Blackspotted: [2, 3, 7, 8, 10], Ray_JavaneseCownose: [5, 7, 14, 15, 20],
    Ray_SpottedEagle: [5, 8, 18, 20, 30], Rhinoceros_Black: [7, 12, 28, 30, 45], Secretarybird: [3, 5, 14, 15, 20],
    Shark_BlacktipReef: [6.5, 7, 10, 10, 15], Shark_GreatHammerhead: [15, 19, 32, 34, 44],
    Shark_IndoPacificLeopard: [8, 10, 19, 20, 30], Shark_SandTiger: [6, 8, 14, 15, 30], Shoebill: [4, 8, 23, 25, 37],
    Snapper_Sailfin: [4, 6, 15, 16, 20], Sunfish_Ocean: [6, 7, 10, 10, 20], Tapir_Malayan: [3, 7, 23, 25, 36],
    Tiger_Sumatran: [4, 5, 9, 10, 20], Tortoise_GalapagosGiant: [25, 40, 92, 100, 170], Toucan_Toco: [4, 7, 18, 20, 25],
    Triggerfish_Clown: [4, 5, 8, 8, 20], Turtle_Hawksbill: [25, 26, 30, 30, 50],
    Vulture_WhiteBacked: [6, 9, 18, 19, 25], Warthog_Common: [2, 4, 10, 11, 21], Wildebeest_Black: [2, 5, 14, 15, 22],
    Wildebeest_Blue: [2, 5, 15, 16, 21], Wolf_Grey: [2, 3, 7, 8, 12], Wrasse_Humphead: [6, 11, 28, 30, 50],
    Zebra_Plains: [4, 7, 18, 20, 40],
});
const STAGES_BY_ID = new Map(Object.entries(LIFE_STAGES).map(([id, v]) => [id.toLowerCase(), v]));

// a species' life stages from any form of its name: { youngAdult, adult, elderly, min, max } in years, or null for a
// species the table doesn't hold (the game's ids ignore case)
export function lifeStagesOf(raw) {
    const v = STAGES_BY_ID.get(speciesId(raw).toLowerCase());
    return v ? { youngAdult: v[0], adult: v[1], elderly: v[2], min: v[3], max: v[4] } : null;
}
