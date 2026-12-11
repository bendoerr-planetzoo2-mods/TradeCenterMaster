// The look the pages share (look.js): the game's scrollbar (UI list item 75), its arithmetic and its element on a small
// fake DOM.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createScrollBar, scrollPane, THUMB_MIN, thumbOf } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/look.js';
import { node } from './dom.mjs';

test('the thumb: hidden while the content fits; its size the share in view, never under a fifth; its place following the scroll', () => {
    assert.deepEqual(thumbOf(100, 100, 0), { show: false, size: 1, at: 0 }, 'fits');
    assert.equal(thumbOf(100, 101, 0).show, false, 'a pixel over: the game\'s ScrollPane shows none either');
    assert.equal(thumbOf(0, 400, 0).show, false, 'not laid out yet');
    assert.deepEqual(thumbOf(100, 400, 0), { show: true, size: 0.25, at: 0 }, 'at the top');
    assert.deepEqual(thumbOf(100, 400, 150), { show: true, size: 0.25, at: 0.375 }, 'half way');
    const end = thumbOf(100, 400, 300);
    assert.equal(end.at + end.size, 1, 'at the foot: the thumb at the track\'s foot');
    assert.equal(thumbOf(100, 10000, 0).size, THUMB_MIN, 'a long list: a fifth of the track');
    assert.equal(THUMB_MIN, 0.2);
    assert.equal(thumbOf(100, 400, 9999).at, 0.75, 'held to the end');
});

test('the bar: a track and a thumb beside the box, on while the content is taller, the thumb placed by update()', () => {
    const doc = { createElement: () => node() };
    const vp = node();
    const { root, bar } = scrollPane(doc, vp);
    assert.ok(root.classList.contains('TradeCenterMaster_scrollPane'));
    assert.deepEqual(root.children, [vp, bar.el], 'the box, then its bar');
    const [track, thumb] = bar.el.children;
    assert.ok(track.classList.contains('TradeCenterMaster_scrollTrack') && thumb.classList.contains('TradeCenterMaster_scrollThumb'));
    bar.update();
    assert.ok(!bar.el.classList.contains('TradeCenterMaster_scrollOn'), 'nothing measured: no bar');
    vp.getBoundingClientRect = () => ({ height: 100 });
    vp.scrollHeight = 400;
    vp.scrollTop = 150;
    bar.update();
    assert.ok(bar.el.classList.contains('TradeCenterMaster_scrollOn'));
    assert.deepEqual([thumb.style.top, thumb.style.height], ['37.50%', '25.00%']);
    vp.scrollHeight = 100;
    bar.update();
    assert.ok(!bar.el.classList.contains('TradeCenterMaster_scrollOn'), 'the content fits again: gone');
    assert.ok(createScrollBar(doc, vp).el.classList.contains('TradeCenterMaster_scrollBar'));
});
