// Trade Center Master: a min-max range slider (UI list items 17, 18): a track, the chosen span filled, two handles,
// the values beside it. Dragging a handle moves it at once; letting go commits the range. No game imports, so Node
// tests it.

// a handle being dragged, on any range: a page holds its redraws meanwhile, as it does while a box is typed in, since a
// redraw takes the dragged range off the page and its track would measure nothing (Kitten on #33). A drag ends when
// the mouse is let go; one let go outside the game's window ends when its page hides (letGo), else every TCM page
// would hold its redraws until the next mouseup (Kitten on #34)
const held = new Set();     // each drag in progress: its end
export const dragging = () => held.size > 0;
export function letGo() {
    for (const end of Array.from(held)) end(false);
}

// the value at a point on the track: x in pixels, the track's left and width, rounded to whole steps and kept in range
export function valueAt(x, left, width, min = 0, max = 100) {
    if (!(width > 0)) return min;
    const t = Math.max(0, Math.min(1, (x - left) / width));
    return Math.round(min + t * (max - min));
}

// the handle a press moves: the nearer one; on a tie (both at the same value) the one the press is past
export function nearer(v, lo, hi) {
    if (lo === hi) return v > hi ? 'hi' : 'lo';
    return Math.abs(v - lo) <= Math.abs(v - hi) ? 'lo' : 'hi';
}

// opts: { doc, lo, hi, min, max, label, commit(lo, hi) }; returns the element
export function createRange(opts) {
    const { doc } = opts;
    const min = opts.min ?? 0;
    const max = opts.max ?? 100;
    let lo = opts.lo ?? min;
    let hi = opts.hi ?? max;
    const el = (cls, text) => {
        const e = doc.createElement('div');
        e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    const root = el('TradeCenterMaster_range');
    if (opts.label) root.appendChild(el('TradeCenterMaster_rangeLabel BEAST_label BEAST_soft', opts.label));
    const loText = el('TradeCenterMaster_rangeValue BEAST_text BEAST_strong');
    const track = el('TradeCenterMaster_rangeTrack');
    const fill = el('TradeCenterMaster_rangeFill');
    // a handle as the game's (Slider.css): a cream wonky-circle ring round a brown one
    const handle = cls => {
        const h = el(`TradeCenterMaster_rangeHandle ${cls}`);
        h.appendChild(el('TradeCenterMaster_rangeRing'));
        h.appendChild(el('TradeCenterMaster_rangeDot'));
        return h;
    };
    const loHandle = handle('TradeCenterMaster_rangeLo');
    const hiHandle = handle('TradeCenterMaster_rangeHi');
    const hiText = el('TradeCenterMaster_rangeValue BEAST_text BEAST_strong');
    track.appendChild(fill);
    track.appendChild(loHandle);
    track.appendChild(hiHandle);
    root.appendChild(loText);
    root.appendChild(track);
    root.appendChild(hiText);

    const pct = v => `${((v - min) / (max - min)) * 100}%`;
    function draw() {
        loText.textContent = String(lo);
        hiText.textContent = String(hi);
        if (fill.style) {
            fill.style.left = pct(lo);
            fill.style.width = `${((hi - lo) / (max - min)) * 100}%`;
        }
        if (loHandle.style) loHandle.style.left = pct(lo);
        if (hiHandle.style) hiHandle.style.left = pct(hi);
        if (root.classList) root.classList[lo > min || hi < max ? 'add' : 'remove']('BEAST_on');
    }

    // a press on the track or a handle takes the nearer handle; moves follow the mouse until it is let go
    let dragging = null;
    const rect = () => (track.getBoundingClientRect ? track.getBoundingClientRect() : { left: 0, width: 0 });
    function moveTo(x) {
        const r = rect();
        const v = valueAt(x, r.left, r.width, min, max);
        if (dragging === 'lo') lo = Math.min(v, hi);
        else hi = Math.max(v, lo);
        draw();
    }
    const onMove = e => {
        if (dragging) moveTo(e.clientX);
    };
    // the drag's end: let go commits the range; letGo() drops it
    let onUp = null;
    const end = commit => {
        if (!dragging) return;
        dragging = null;
        held.delete(end);
        doc.removeEventListener('mousemove', onMove);
        doc.removeEventListener('mouseup', onUp);
        if (commit) opts.commit(lo, hi);
    };
    onUp = () => end(true);
    track.addEventListener('mousedown', e => {
        const r = rect();
        held.add(end);
        dragging = nearer(valueAt(e.clientX, r.left, r.width, min, max), lo, hi);
        moveTo(e.clientX);
        doc.addEventListener('mousemove', onMove);
        doc.addEventListener('mouseup', onUp);
    });
    draw();
    return root;
}
