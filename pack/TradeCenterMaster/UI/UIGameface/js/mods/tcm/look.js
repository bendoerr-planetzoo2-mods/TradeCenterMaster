// Trade Center Master: the look its tables share (UI pass step 3; BEAST DESIGN.md, the Keeper's Ledger). Column
// headings and cells as the game's trade centre draws the same facts: its checkbox (Tick.css), the sex badge
// (IconBadge.css genderColors), the age dial, the medal icon, each gene's icon in the heading and its value in the
// game's traffic light, BEAST's Ledger text weights. deskrows.js cells() gives the values and the look; this file
// turns them into elements. Also the game's info panel pieces (UI list items 78, 79): a panel with its heading, the
// information row, the gene pill, the life-stage Timeline, the row that opens (items 91, 92). No game imports, so Node
// tests it.
import { Maturity } from './animal.js';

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
// a CC amount: the game's CC leaf before it (AnimalStorageInfoPanel.js listItemInfoIcon)
export const CC_ICON = 'img/icons/Icon_ConservationCredits.svg';
// the game's square for a Timeline mark (AnimalLifeTime.css timelineNodeIcon)
export const TIMELINE_MARK = 'img/icons/Timeline_Square.svg';
// the Timeline row's icon (GameTypes.js getAnimalAgeData: the same for every stage)
export const TIMELINE_ICON = 'img/icons/IconJuvenile.svg';

// The game's four life stages in its order, each with its colour (GameTypes.js getAgeColourModifier) and the word its
// Timeline row says (getAnimalAgeData: a young adult reads Adult, as the game writes it)
export const LIFE = Object.freeze([
    Object.freeze({ id: 'juvenile', colour: 'land', words: 'Juvenile' }),
    Object.freeze({ id: 'youngAdult', colour: 'green', words: 'Adult' }),
    Object.freeze({ id: 'adult', colour: 'greenDark', words: 'Adult' }),
    Object.freeze({ id: 'elderly', colour: 'greyDark', words: 'Elderly' }),
]);
const LIFE_OF_MATURITY = Object.freeze({
    [Maturity.infant]: 0, [Maturity.youngAdult]: 1, [Maturity.youngAdultInfertile]: 1, [Maturity.adult]: 2,
    [Maturity.adultInfertile]: 2, [Maturity.elderly]: 3, [Maturity.elderlyInfertile]: 3,
});
const share = v => Math.max(0, Math.min(1, v));
const years = v => String(Math.round(v * 10) / 10);

// The Timeline (UI list item 79), as the game's AnimalLifeTime draws it without its children: the stages' parts, the
// fill up to the animal's place, an arrow there, a mark at each stage's start and one at the end. maturity: the row's
// (its stage, as the game says it); age: years, or null; stages: the species' (species.js lifeStagesOf), or null.
// With the species' stage ages the bar is in years, from 0 to the species' longest life: the game's own bar ends at
// the animal's own life, which TCM can't read, so its place here is never further on than the game's. Without them,
// the four stages in equal parts, filled to the start of the animal's stage, no arrow: no place is claimed. Shares of
// the bar from 0 to 1: { stage, words, scaled, parts, fill, arrow, marks, tip }
export function timelineOf(maturity, age, stages) {
    const now = LIFE_OF_MATURITY[maturity];
    const stage = now == null ? null : LIFE[now];
    const y = typeof age === 'number' && Number.isFinite(age) && age >= 0 ? age : null;
    // the game's row: "Elderly, 7.4 years old", the years rounded down to a tenth (AnimalLife.js)
    const old = y == null ? null : `${(Math.floor(y * 10) / 10).toFixed(1)} years old`;
    const words = stage ? (old ? `${stage.words}, ${old}` : stage.words) : (old || '–');
    const scaled = !!(stages && stages.max > 0);
    const starts = scaled ? [0, stages.youngAdult, stages.adult, stages.elderly].map(v => share(v / stages.max)) : [0, 0.25, 0.5, 0.75];
    const parts = LIFE.map((s, i) => ({ stage: s.id, colour: s.colour, from: starts[i], to: i < LIFE.length - 1 ? starts[i + 1] : 1 }));
    let at = null;
    if (scaled && y != null) at = share(y / stages.max);
    else if (now != null) at = starts[now];
    const fill = at == null ? [] : parts.filter(p => at > p.from).map(p => ({ ...p, to: Math.min(p.to, at), whole: at >= p.to }));
    // the game hides its bar's end under 2% and at the end (AnimalLifeTime.js barEnd)
    const arrow = scaled && y != null && stage && at >= 0.02 && at < 1 ? { at, colour: stage.colour } : null;
    const marks = parts.map((p, i) => ({ at: p.from, colour: p.colour, passed: now != null && i <= now }));
    marks.push({ at: 1, colour: LIFE[LIFE.length - 1].colour, passed: at === 1 && scaled, last: true });
    const tip = scaled ? `Young adult at ${years(stages.youngAdult)} · Adult at ${years(stages.adult)} · Elderly at ${years(stages.elderly)} · Lives ${years(stages.min)} to ${years(stages.max)} years` : null;
    return { stage: stage ? stage.id : null, words, scaled, parts, fill, arrow, marks, tip };
}

// a gene's pill as the game's Compare Mates draws it (ParentDisplay.js NeedsBarListItem; NeedsBar.css): its colour the
// traffic light's (deskrows.js geneLevel), a white bar for the value in a dark track, the value with %. pct: 0 to 100,
// or null; level: 'good', 'warn', 'bad' or null
export function pillOf(pct, level) {
    const known = typeof pct === 'number' && Number.isFinite(pct);
    return { cls: `TradeCenterMaster_pill_${known && level ? level : 'none'}`, width: known ? `${Math.max(0, Math.min(100, pct))}%` : '0%', text: known ? `${pct}%` : '–' };
}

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

    // the game's on/off toggle (ToggleButton.js, ToggleButton.css): its label, then the switch, the game's frame at 20%
    // brown and the thumb, brown at the left, pink at the right when on. The caller adds the click
    function toggleSwitch(label, on) {
        const t = el('div', `TradeCenterMaster_switch${on ? ' TradeCenterMaster_on' : ''}`);
        t.appendChild(el('div', 'TradeCenterMaster_switchLabel BEAST_text', label));
        const toggler = el('div', 'TradeCenterMaster_switchToggler');
        toggler.appendChild(el('div', 'TradeCenterMaster_switchFrame'));
        toggler.appendChild(el('div', 'TradeCenterMaster_switchThumb'));
        t.appendChild(toggler);
        return t;
    }

    // ----- the game's info panel pieces (UI list items 78, 79)
    // a panel as the game's InnerPanel: paper shade 20, rounded, its heading bold at the title size; colHeads: the
    // headings of the columns at its right, in order ("In line", { text: '× Release', cls: 'TradeCenterMaster_colTimes' })
    function panel(title, ...colHeads) {
        const p = el('div', 'TradeCenterMaster_panel');
        if (title) {
            const h = el('div', 'TradeCenterMaster_panelHead');
            h.appendChild(el('div', 'TradeCenterMaster_panelTitle BEAST_title', title));
            const heads = colHeads.filter(Boolean).map(c => (typeof c === 'string' ? { text: c } : c));
            heads.forEach((c, i) => {
                // a heading before the last has no margin of its own, so each stands over its column
                const cls = `${c.cls ? ` ${c.cls}` : ''}${i < heads.length - 1 ? ' TradeCenterMaster_colInner' : ''}`;
                h.appendChild(el('div', `TradeCenterMaster_colHead BEAST_text BEAST_strong BEAST_soft${cls}`, c.text));
            });
            p.appendChild(h);
        }
        return p;
    }

    // an information row as the game's ListItem: cream, rounded, no outline (an outlined pill means "click me" in the
    // game); its icon, its label taking the room left, its value bold at the right, a CC amount after the game's CC leaf;
    // place: the column at its right ("4 of 7"), '' for an empty one, undefined for none; times: the column after it
    // ("48×", UI list item 88), the same. valueCls: the value's colour
    function infoRow({ icon: src, label, value, cc, place, times, valueCls, cls }) {
        const row = el('div', `TradeCenterMaster_infoRow${cls ? ` ${cls}` : ''}`);
        if (src) row.appendChild(icon(src, 'TradeCenterMaster_infoIcon'));
        row.appendChild(el('div', 'TradeCenterMaster_infoLabel BEAST_text', label == null ? '' : String(label)));
        if (value != null) {
            const v = el('div', 'TradeCenterMaster_infoValue BEAST_text BEAST_strong');
            if (cc) v.appendChild(icon(CC_ICON, 'TradeCenterMaster_ccIcon'));
            v.appendChild(el('div', `TradeCenterMaster_infoText${valueCls ? ` ${valueCls}` : ''}`, String(value)));
            row.appendChild(v);
        }
        if (place !== undefined) row.appendChild(el('div', 'TradeCenterMaster_infoPlace BEAST_text BEAST_strong BEAST_soft', place == null ? '' : String(place)));
        if (times !== undefined) row.appendChild(el('div', 'TradeCenterMaster_infoTimes BEAST_text BEAST_strong BEAST_soft', times == null ? '' : String(times)));
        return row;
    }

    // a gene's row as the game's Compare Mates: its icon and name, then its pill (pillOf)
    function geneRow(src, label, pct, level) {
        const row = infoRow({ icon: src, label, cls: 'TradeCenterMaster_gene' });
        const p = pillOf(pct, level);
        const pill = el('div', `TradeCenterMaster_pill ${p.cls}`);
        const track = el('div', 'TradeCenterMaster_pillTrack');
        const bar = el('div', 'TradeCenterMaster_pillFill');
        bar.style.width = p.width;
        track.appendChild(bar);
        pill.appendChild(track);
        pill.appendChild(el('div', 'TradeCenterMaster_pillValue BEAST_text BEAST_strong', p.text));
        row.appendChild(pill);
        return row;
    }

    // the Timeline's two pieces (AnimalLife.js): the row with the game's icon in its green circle and the words, and the
    // card with the bar (t: timelineOf). The caller adds the card's tooltip
    function timeline(t) {
        const row = infoRow({ label: '', value: t.words, cls: 'TradeCenterMaster_tlRow' });
        const badge = el('div', 'TradeCenterMaster_tlIcon');
        badge.appendChild(icon(TIMELINE_ICON));
        row.insertBefore(badge, row.firstChild);
        const card = el('div', 'TradeCenterMaster_tl');
        const bar = el('div', 'TradeCenterMaster_tlBar');
        const at = (e, from, to) => {
            e.style.left = `${(from * 100).toFixed(2)}%`;
            if (to != null) e.style.width = `${((to - from) * 100).toFixed(2)}%`;
            return e;
        };
        // the track, each stage a part with a gap after it but the last; then the fill over it, a gap after each stage
        // passed whole
        t.parts.forEach((p, i) => bar.appendChild(at(el('div', `TradeCenterMaster_tlSeg${i === t.parts.length - 1 ? ' TradeCenterMaster_tlLast' : ''}`), p.from, p.to)));
        for (const f of t.fill) {
            bar.appendChild(at(el('div', `TradeCenterMaster_tlFill TradeCenterMaster_tl_${f.colour}${f.whole && f.to < 1 ? '' : ' TradeCenterMaster_tlLast'}`), f.from, f.to));
        }
        if (t.arrow) bar.appendChild(at(el('div', `TradeCenterMaster_tlArrow TradeCenterMaster_tl_${t.arrow.colour}`), t.arrow.at));
        for (const m of t.marks) {
            bar.appendChild(at(icon(TIMELINE_MARK, `TradeCenterMaster_tlMark${m.passed ? ` TradeCenterMaster_tl_${m.colour}` : ''}`), m.at));
        }
        card.appendChild(bar);
        return { row, card };
    }

    // a row that opens (UI list items 91, 92), as the game's ListItem with expanded (ListItem.js; the Market filter's
    // Genetics row, SpeciesHabitatFilterModal.js): a cream pill with the list item's outline, the outline that says
    // "click me" (ButtonOutline.css listItem), Rose Pink at its edge on hover; inside it the caret (ArrowComponent:
    // shapes_caretfill.svg, down while closed, up while open) before the icon, the label, the value bold at the right.
    // value: text, or elements to put there. Open, the rows under it go in body, indented as the filter's sub-rows. The
    // caller keeps the state and redraws on the click (onToggle). { el, row, body }: body null while closed
    function fold({ icon: src, label, value, open, onToggle }) {
        const root = el('div', `TradeCenterMaster_fold${open ? ' TradeCenterMaster_open' : ''}`);
        const row = el('div', 'TradeCenterMaster_foldRow');
        row.appendChild(el('div', 'TradeCenterMaster_foldOutline'));
        const fill = el('div', 'TradeCenterMaster_foldFill');
        fill.appendChild(el('div', `TradeCenterMaster_foldCaret${open ? ' TradeCenterMaster_up' : ''}`));
        if (src) fill.appendChild(icon(src, 'TradeCenterMaster_foldIcon'));
        fill.appendChild(el('div', 'TradeCenterMaster_foldLabel BEAST_text', label == null ? '' : String(label)));
        if (value != null) {
            const v = el('div', 'TradeCenterMaster_foldValue BEAST_text BEAST_strong');
            if (Array.isArray(value)) value.forEach(n => v.appendChild(n));
            else v.appendChild(el('div', 'TradeCenterMaster_foldText', String(value)));
            fill.appendChild(v);
        }
        row.appendChild(fill);
        row.addEventListener('click', () => {
            if (typeof onToggle === 'function') onToggle();
        });
        root.appendChild(row);
        const body = open ? el('div', 'TradeCenterMaster_foldBody') : null;
        if (body) root.appendChild(body);
        return { el: root, row, body };
    }

    return { el, icon, headCell, tickBox, bodyCell, toggleSwitch, panel, infoRow, geneRow, timeline, fold };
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

// when a scrolling box measures itself again after a draw, ms (S33f: its bar showed only after the first wheel)
export const LAYOUT_RECHECK_MS = Object.freeze([0, 60, 250, 800]);
export const WELL_WHEEL_PX = 90;

// a box whose content scrolls by the wheel (Gameface scrolls an overflow: hidden box by scrollTop), with the game's
// scrollbar at its right edge while its content is taller than it (UI list item 75): Market Insights' panes and the
// species list on every page. root takes the box's place in the pane; keep: { get(), set(top) }, the place kept for
// the next draw. A tooltip shown goes when the box scrolls: its element moves away under it and never gets its
// mouseleave (UI list item 94). env: { setTimeout, hideTip? }
export function scrollWell(doc, env, cls, keep) {
    const vp = doc.createElement('div');
    vp.className = `TradeCenterMaster_viewport ${cls}`;
    const content = doc.createElement('div');
    content.className = 'TradeCenterMaster_content';
    vp.appendChild(content);
    const { root, bar } = scrollPane(doc, vp);
    vp.addEventListener('wheel', e => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof env.hideTip === 'function') env.hideTip();
        const r = vp.getBoundingClientRect ? vp.getBoundingClientRect() : { height: 0 };
        const max = Math.max(0, (vp.scrollHeight || 0) - r.height);
        vp.scrollTop = Math.max(0, Math.min(max, (vp.scrollTop || 0) + (e.deltaY > 0 ? WELL_WHEEL_PX : -WELL_WHEEL_PX)));
        keep.set(vp.scrollTop);
        bar.update();
    });
    // measured again as the game lays the page out: drawn at once the box can read 0 high, and the bar stayed hidden
    // until the first wheel (S33f)
    const recheck = () => {
        vp.scrollTop = keep.get();
        bar.update();
    };
    recheck.layoutRecheck = true;   // told apart from a page's own timers (the desks' tests)
    for (const ms of LAYOUT_RECHECK_MS) env.setTimeout(recheck, ms);
    return { root, vp, content, bar };
}

// a viewport's wheel: whole rows at a time, measured from a row (rem-sized, so its pixels follow the player's screen
// and UI scale), as the game's ScrollPane scrolls by script. onScroll(top) keeps the place for the next redraw; hide()
// takes down a tooltip shown, as its element moves away under it and never gets its mouseleave (UI list item 94)
export function wheelRows(vp, rows, onScroll, { fallbackPx = 30, hide } = {}) {
    vp.addEventListener('wheel', e => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof hide === 'function') hide();
        const first = vp.firstChild && vp.firstChild.firstChild;
        const h = first && first.getBoundingClientRect ? first.getBoundingClientRect().height : 0;
        const step = (e.deltaY > 0 ? 1 : -1) * rows * (h > 0 ? h : fallbackPx);
        const box = vp.getBoundingClientRect ? vp.getBoundingClientRect() : { height: 0 };
        const max = Math.max(0, (vp.scrollHeight || 0) - box.height);
        vp.scrollTop = Math.max(0, Math.min(max, (vp.scrollTop || 0) + step));
        onScroll(vp.scrollTop);
    });
}
