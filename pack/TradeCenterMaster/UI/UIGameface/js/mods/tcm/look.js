// Trade Center Master: the look its tables share (UI pass step 3; BEAST DESIGN.md, the Keeper's Ledger). Column
// headings and cells as the game's trade centre draws the same facts: its checkbox (Tick.css), the sex badge
// (IconBadge.css genderColors), the age dial, the medal icon, each gene's icon in the heading and its value in the
// game's traffic light, BEAST's Ledger text weights. deskrows.js cells() gives the values and the look; this file
// turns them into elements. No game imports, so Node tests it.

// a column: its heading (the game's icon, else its word), its width class, the weight of its text
// (strong: the facts a desk is read by; soft: supporting facts)
export const COLUMN_LOOK = Object.freeze({
    animal: Object.freeze({ head: 'Name', weight: 'BEAST_strong' }),
    species: Object.freeze({ head: 'Species', weight: 'BEAST_soft' }),
    // the Storage tab's own headings (AnimalMarketStorage.js getStorageColumns): sex and medal by icon, Maturity by word
    sex: Object.freeze({ headIcon: 'img/icons/IconGender.svg', tip: 'Sex' }),
    age: Object.freeze({ head: 'Maturity' }),
    rating: Object.freeze({ headIcon: 'img/icons/IconMedalStandard.svg', tip: 'Genetic Ratings' }),
    genes: Object.freeze({ head: 'Genes', weight: 'BEAST_strong' }),
    v: Object.freeze({ headIcon: 'img/icons/IconSize.svg', tip: 'Vitality' }),
    l: Object.freeze({ headIcon: 'img/icons/IconLongevity.svg', tip: 'Longevity' }),
    f: Object.freeze({ headIcon: 'img/icons/IconFertility.svg', tip: 'Fertility' }),
    i: Object.freeze({ headIcon: 'img/icons/IconImmunity.svg', tip: 'Immunity' }),
    // the colour morph as the game's icon for it (the Trading filter's Colour morph, AppealFilterModal.js:34; the info
    // panel's, HabitatAndExhibitInfo.js:41), its name in a tooltip; the species' common colouring faint (UI list
    // items 16, 22)
    morph: Object.freeze({ headIcon: 'img/icons/Icon_ColourVariant.svg', tip: 'Colour morph' }),
    price: Object.freeze({ head: 'Price', weight: 'BEAST_strong' }),
    confidence: Object.freeze({ head: 'Confidence' }),
    state: Object.freeze({ head: 'State', weight: 'BEAST_soft' }),
});
const LEVEL_CLASS = Object.freeze({ good: 'BEAST_good', warn: 'BEAST_warn', bad: 'BEAST_bad' });
export const CONFIDENCE_BARS = Object.freeze({ high: 3, medium: 2, low: 1, none: 0 });
export const CONFIDENCE_WORDS = Object.freeze({ high: 'High', medium: 'Medium', low: 'Low', none: 'None' });
export const MORPH_ICON = 'img/icons/Icon_ColourVariant.svg';
// a price held to the game's cap: the game's lock before it (UI list item 51)
export const CAP_ICON = 'img/icons/IconLock.svg';

export function createLook(doc) {
    function el(tag, cls, text) {
        const e = doc.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    }

    function icon(src, cls = '') {
        const i = el('div', `BEAST_icon${cls ? ` ${cls}` : ''}`);
        i.style.backgroundImage = `url(/${src})`;
        return i;
    }

    // a heading cell: the game's icon, else the word, in Label style
    function headCell(k, extra = '') {
        const look = COLUMN_LOOK[k] || { head: k };
        const cell = el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k} BEAST_label${extra ? ` ${extra}` : ''}`);
        if (look.headIcon) cell.appendChild(icon(look.headIcon, 'TradeCenterMaster_headIcon'));
        else cell.textContent = look.head;
        return { cell, tip: look.tip || null };
    }

    // the game's checkbox: its frame at 20% brown, filled pink when ticked (Tick.css, smallTick)
    function tickBox(on, cls = '') {
        const box = el('div', `TradeCenterMaster_cell TradeCenterMaster_tick${cls ? ` ${cls}` : ''}`);
        const t = el('div', 'TradeCenterMaster_tickBox');
        t.appendChild(el('div', 'TradeCenterMaster_tickFrame'));
        if (on) t.appendChild(el('div', 'TradeCenterMaster_tickFill'));
        box.appendChild(t);
        return box;
    }

    // a body cell for a shared column, from deskrows.js cells(): c[k] is its text, c.look its icons and levels. A
    // text cell carries its text and weight itself; an icon cell holds the icon (and the age its years)
    function bodyCell(k, c) {
        const cell = el('div', `TradeCenterMaster_cell TradeCenterMaster_c_${k}`);
        const text = (cls, value) => {
            cell.className = `${cell.className} BEAST_text${cls ? ` ${cls}` : ''}`;
            cell.textContent = value == null ? '' : String(value);
            return cell;
        };
        const look = COLUMN_LOOK[k] || {};
        const L = c.look || {};
        if (k === 'sex') {
            if (L.sex) {
                const badge = el('div', `TradeCenterMaster_sex TradeCenterMaster_${L.sex.cls}`);
                badge.appendChild(icon(L.sex.icon));
                cell.appendChild(badge);
            }
            return cell;
        }
        if (k === 'age') {
            if (L.age) cell.appendChild(icon(L.age, 'TradeCenterMaster_dial'));
            cell.appendChild(el('div', 'BEAST_text BEAST_strong', c.age));
            return cell;
        }
        if (k === 'rating') {
            // a medal in its own colours, none as the game's dash in ink (GameTypes.js getAppealIconAndMod: textFilter)
            if (L.medal) cell.appendChild(icon(L.medal, `TradeCenterMaster_medal${c.rating === 'None' ? '' : ' TradeCenterMaster_noFilter'}`));
            return cell;
        }
        // a gene's value bold in its traffic-light colour, as the game's (MiniGeneticStatItem.css: 1.1111em bold)
        if (k === 'v' || k === 'l' || k === 'f' || k === 'i') return text(`BEAST_strong ${L[k] ? LEVEL_CLASS[L[k]] : 'BEAST_faint'}`, c[k]);
        // the icon, its name for the table's tooltip (the desk adds it: this file has no tooltips); none without a name
        if (k === 'morph') {
            if (c.morph && c.morph !== '–') cell.appendChild(icon(MORPH_ICON, `TradeCenterMaster_morphIcon${L.commonMorph ? ' TradeCenterMaster_faintIcon' : ''}`));
            return cell;
        }
        if (k === 'confidence') {
            const level = c.confidence;
            const m = el('div', `TradeCenterMaster_meter${L.confidence ? ` TradeCenterMaster_${L.confidence}` : ''}`);
            for (let n = 1; n <= 3; n += 1) m.appendChild(el('div', `TradeCenterMaster_bar${n <= (CONFIDENCE_BARS[level] || 0) ? ' TradeCenterMaster_on' : ''}`));
            cell.appendChild(m);
            return cell;
        }
        if (k === 'price' && L.capped) {
            cell.className = `${cell.className} BEAST_text${look.weight ? ` ${look.weight}` : ''}`;
            cell.appendChild(icon(CAP_ICON, 'TradeCenterMaster_capIcon'));
            cell.appendChild(el('div', '', c.price));
            return cell;
        }
        return text(look.weight, c[k]);
    }

    return { el, icon, headCell, tickBox, bodyCell };
}

// The game's scrollbar (ScrollBar.js, ScrollPane.js; UI list item 75): a slim track and a thumb at a scrolling box's
// right edge, shown only while its content is taller than the box (the game's OnDemand); the thumb's size the share of
// the content in view, never under a fifth of the track (minScrollBarThumbProp 0.2), its place following the scroll.
// The look only: the wheel scrolls, the thumb shows where. thumbOf is the arithmetic: view and total in pixels (the
// box's height, its scrollHeight), top its scrollTop; { show, size, at } as shares of the track
export const THUMB_MIN = 0.2;
export function thumbOf(view, total, top) {
    if (!(view > 0) || !(total > view + 1)) return { show: false, size: 1, at: 0 };
    const size = Math.max(THUMB_MIN, Math.min(1, view / total));
    const at = Math.max(0, Math.min(1, (top || 0) / (total - view))) * (1 - size);
    return { show: true, size, at };
}

// the bar for a box that scrolls by scrollTop (vp: overflow hidden); update() after a draw and after each scroll
export function createScrollBar(doc, vp) {
    const el = cls => {
        const e = doc.createElement('div');
        e.className = cls;
        return e;
    };
    const bar = el('TradeCenterMaster_scrollBar');
    const thumb = el('TradeCenterMaster_scrollThumb');
    bar.appendChild(el('TradeCenterMaster_scrollTrack'));
    bar.appendChild(thumb);
    function update() {
        const view = vp.getBoundingClientRect ? vp.getBoundingClientRect().height : 0;
        const t = thumbOf(view, vp.scrollHeight || 0, vp.scrollTop || 0);
        bar.classList[t.show ? 'add' : 'remove']('TradeCenterMaster_scrollOn');
        thumb.style.top = `${(t.at * 100).toFixed(2)}%`;
        thumb.style.height = `${(t.size * 100).toFixed(2)}%`;
        return t;
    }
    return { el: bar, update };
}

// a scrolling box with its bar: root takes the box's place in the layout, the box filling it and the bar over the
// box's right padding (tcm.css), so the bar takes no width from the rows
export function scrollPane(doc, vp) {
    const root = doc.createElement('div');
    root.className = 'TradeCenterMaster_scrollPane';
    const bar = createScrollBar(doc, vp);
    root.appendChild(vp);
    root.appendChild(bar.el);
    return { root, bar };
}

// a viewport's wheel: whole rows at a time, measured from a row (rem-sized, so its pixels follow the player's screen
// and UI scale), as the game's ScrollPane scrolls by script. onScroll(top) keeps the place for the next redraw
export function wheelRows(vp, rows, onScroll, fallbackPx = 30) {
    vp.addEventListener('wheel', e => {
        e.preventDefault();
        e.stopPropagation();
        const first = vp.firstChild && vp.firstChild.firstChild;
        const h = first && first.getBoundingClientRect ? first.getBoundingClientRect().height : 0;
        const step = (e.deltaY > 0 ? 1 : -1) * rows * (h > 0 ? h : fallbackPx);
        const box = vp.getBoundingClientRect ? vp.getBoundingClientRect() : { height: 0 };
        const max = Math.max(0, (vp.scrollHeight || 0) - box.height);
        vp.scrollTop = Math.max(0, Math.min(max, (vp.scrollTop || 0) + step));
        onScroll(vp.scrollTop);
    });
}
