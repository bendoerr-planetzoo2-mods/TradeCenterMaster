// The min-max range slider (js/mods/tcm/slider.js; UI list items 17, 18): the value under a point, the handle a press
// takes, a drag that moves at once and commits on release, never crossing.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRange, dragging, letGo, nearer, valueAt } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/slider.js';
import { node } from './dom.mjs';

test('the value at a point: whole steps, kept to the track', () => {
    assert.equal(valueAt(150, 100, 200), 25);
    assert.equal(valueAt(99, 100, 200), 0);
    assert.equal(valueAt(400, 100, 200), 100);
    assert.equal(valueAt(151, 100, 200), 26, 'rounded to the nearest point');
    assert.equal(valueAt(150, 100, 0), 0, 'no width yet: the minimum');
});

test('a press takes the nearer handle; on a tie, the one the press is past', () => {
    assert.equal(nearer(10, 20, 80), 'lo');
    assert.equal(nearer(70, 20, 80), 'hi');
    assert.equal(nearer(50, 20, 80), 'lo');
    assert.equal(nearer(60, 50, 50), 'hi');
    assert.equal(nearer(40, 50, 50), 'lo');
});

test('a drag moves the handle at once and commits on release; the handles never cross', () => {
    const docListeners = {};
    const doc = {
        createElement: () => node(),
        addEventListener: (ev, fn) => { docListeners[ev] = fn; },
        removeEventListener: ev => { delete docListeners[ev]; },
    };
    const commits = [];
    const r = createRange({ doc, label: 'Genes', lo: 20, hi: 80, commit: (lo, hi) => commits.push([lo, hi]) });
    const [label, loText, track, hiText] = r.children;
    assert.equal(label.textContent, 'Genes');
    assert.deepEqual([loText.textContent, hiText.textContent], ['20', '80']);
    assert.ok(r.classList.contains('BEAST_on'), 'a narrowed range shows as set');
    track.getBoundingClientRect = () => ({ left: 0, width: 100 });
    assert.equal(dragging(), false);
    track.fire('mousedown', { clientX: 70 });
    assert.equal(dragging(), true, 'a page holds its redraws while a handle is dragged (Kitten on #33)');
    assert.equal(hiText.textContent, '70', 'the nearer handle jumps to the press');
    docListeners.mousemove({ clientX: 10 });
    assert.equal(hiText.textContent, '20', 'dragged past the other handle, it stops there');
    assert.deepEqual(commits, [], 'nothing committed while dragging');
    docListeners.mouseup();
    assert.deepEqual(commits, [[20, 20]]);
    assert.equal(dragging(), false, 'released before the commit, so the commit\'s redraw goes ahead');
    assert.equal(docListeners.mousemove, undefined, 'the drag ends with the release');
    const full = createRange({ doc, commit: () => {} });
    assert.ok(!full.classList.contains('BEAST_on'), 'the whole range: not set');
});

test('a drag let go outside the window ends when its page hides: nothing committed, redraws go ahead', () => {
    const docListeners = {};
    const doc = {
        createElement: () => node(),
        addEventListener: (ev, fn) => { docListeners[ev] = fn; },
        removeEventListener: ev => { delete docListeners[ev]; },
    };
    const commits = [];
    const r = createRange({ doc, lo: 20, hi: 80, commit: (lo, hi) => commits.push([lo, hi]) });
    const track = r.children[1];
    track.getBoundingClientRect = () => ({ left: 0, width: 100 });
    track.fire('mousedown', { clientX: 70 });
    assert.equal(dragging(), true);
    letGo();
    assert.equal(dragging(), false, 'every TCM page redraws again');
    assert.deepEqual(commits, [], 'the hidden page\'s range isn\'t committed');
    assert.deepEqual(Object.keys(docListeners), [], 'its listeners are gone');
    letGo();
    track.fire('mousedown', { clientX: 30 });
    docListeners.mouseup();
    assert.deepEqual(commits, [[30, 70]], 'a later drag works as before');
    assert.equal(dragging(), false);
});
