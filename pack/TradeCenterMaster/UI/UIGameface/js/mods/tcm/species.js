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
