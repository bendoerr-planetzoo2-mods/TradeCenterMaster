// A small fake DOM for the desks' page tests: elements with classes, children, listeners and a class query.
export function node(tag = 'div') {
    const classes = new Set();
    const listeners = {};
    const n = {
        tag, children: [], textContent: '', value: '', type: '', style: {}, scrollTop: 0,
        get className() { return [...classes].join(' '); },
        set className(v) { classes.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c); },
        classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c) },
        get firstChild() { return n.children[0] || null; },
        appendChild(c) { n.children.push(c); c.parentNode = n; return c; },
        insertBefore(c, ref) { n.children.splice(n.children.indexOf(ref), 0, c); c.parentNode = n; return c; },
        removeChild(c) { n.children.splice(n.children.indexOf(c), 1); return c; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        fire(ev, extra = {}) { for (const fn of listeners[ev] || []) fn({ preventDefault() {}, stopPropagation() {}, ...extra }); },
        querySelector(sel) { return n.all(sel)[0] || null; },
        all(sel) {
            const cls = sel.replace(/^\./, '');
            const out = [];
            for (const c of n.children) {
                if (c.classList.contains(cls)) out.push(c);
                out.push(...c.all(sel));
            }
            return out;
        },
    };
    return n;
}
