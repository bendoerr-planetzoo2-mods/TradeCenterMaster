// Trade Center Master: a min-max range slider (UI list items 17, 18): a track, the chosen span filled, two handles,
// the values beside it. Dragging a handle moves it at once; letting go commits the range. No game imports, so Node
// tests it.

// a handle being dragged, on any range: a page holds its redraws meanwhile, as it does while a box is typed in, since a
// redraw takes the dragged range off the page and its track would measure nothing (Kitten on #33)
let drags = 0;
export const dragging = () => drags > 0;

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
    const onUp = () => {
        if (!dragging) return;
        dragging = null;
        drags = Math.max(0, drags - 1);
        doc.removeEventListener('mousemove', onMove);
        doc.removeEventListener('mouseup', onUp);
        opts.commit(lo, hi);
    };
    track.addEventListener('mousedown', e => {
        const r = rect();
        if (!dragging) drags += 1;
        dragging = nearer(valueAt(e.clientX, r.left, r.width, min, max), lo, hi);
        moveTo(e.clientX);
        doc.addEventListener('mousemove', onMove);
        doc.addEventListener('mouseup', onUp);
    });
    draw();
    return root;
}
