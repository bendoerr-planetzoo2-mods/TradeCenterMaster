// Trade Center Master: species names as the game shows them, in the player's language (spec 8.3).
// No setting: always the game's own name, or the internal one when the game has none. No game
// imports: the game's text lookup is passed in, so Node tests it.
//
// A row's species comes as "[Animal_Warthog_Common]", "Animal_Warthog_Common" or
// "Warthog_Common". The game's name for it is the text symbol Animal_<id>.

// "Warthog_Common" from any of the three forms.
export function speciesId(raw) {
    let s = raw == null ? '' : String(raw).trim();
    if (s.startsWith('[') && s.endsWith(']')) {
        s = s.slice(1, -1);
    }
    return s.startsWith('Animal_') ? s.slice('Animal_'.length) : s;
}

// The internal name, readable: "Warthog Common".
export function internalName(raw) {
    return speciesId(raw).split('_').filter(Boolean).join(' ') || 'Unknown species';
}

// text: { has(symbol) -> bool, translate('[symbol]') -> string }, the game's text lookup.
// onFail(error): told when the lookup throws; the internal name is shown instead.
// Returns name(raw), which keeps what it found.
export function createSpeciesNames(text, onFail = () => {}) {
    const found = new Map();
    return function name(raw) {
        const id = speciesId(raw);
        if (found.has(id)) {
            return found.get(id);
        }
        let shown = internalName(raw);
        try {
            const symbol = `Animal_${id}`;
            if (id && text.has(symbol)) {
                const t = text.translate(`[${symbol}]`);
                if (typeof t === 'string' && t.trim() && t !== `[${symbol}]`) {
                    shown = t.trim();
                }
            }
        }
        catch (e) {
            onFail(e);
        }
        found.set(id, shown);
        return shown;
    };
}
