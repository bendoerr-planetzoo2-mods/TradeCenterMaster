// The look the pages share (look.js): the game's scrollbar (UI list item 75), its arithmetic and its element on a small
// fake DOM.
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLook, createScrollBar, pillOf, scrollPane, THUMB_MIN, thumbOf, timelineOf, wheelRows } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/look.js';
import { Maturity } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/animal.js';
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

// UI list item 79: the Animal pane's Timeline, as the game's AnimalLifeTime without its children
const WOLF = { youngAdult: 2, adult: 3, elderly: 7, min: 8, max: 12 };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} against ${b}`);

test('the Timeline: the stage in the game\'s words, the years rounded down; stage marks at the species\' stage ages; the arrow at the age', () => {
    const t = timelineOf(Maturity.elderly, 7.46, WOLF);
    assert.equal(t.stage, 'elderly');
    assert.equal(t.words, 'Elderly, 7.4 years old', 'the game\'s row, a tenth rounded down');
    assert.equal(t.scaled, true);
    assert.deepEqual(t.parts.map(p => p.stage), ['juvenile', 'youngAdult', 'adult', 'elderly']);
    assert.deepEqual(t.parts.map(p => p.colour), ['land', 'green', 'greenDark', 'greyDark'], 'the game\'s stage colours');
    [0, 2 / 12, 3 / 12, 7 / 12].forEach((v, i) => near(t.parts[i].from, v, `stage ${i} starts`));
    near(t.parts[3].to, 1, 'the bar ends at the species\' longest life');
    near(t.arrow.at, 7.46 / 12, 'the arrow at the age');
    assert.equal(t.arrow.colour, 'greyDark', 'in its stage\'s colour');
    assert.deepEqual(t.fill.map(f => [f.stage, f.whole]), [['juvenile', true], ['youngAdult', true], ['adult', true], ['elderly', false]]);
    near(t.fill[3].to, 7.46 / 12, 'filled to the age');
    assert.deepEqual(t.marks.map(m => m.passed), [true, true, true, true, false], 'each stage reached lit; the end not');
    assert.equal(t.marks[4].last, true);
    near(t.marks[4].at, 1, 'the last mark at the end');
    assert.equal(t.tip, 'Young adult at 2 · Adult at 3 · Elderly at 7 · Lives 8 to 12 years');
    const kenji = timelineOf(Maturity.adult, 4.1, WOLF);
    assert.equal(kenji.words, 'Adult, 4.1 years old');
    near(kenji.arrow.at, 4.1 / 12, 'an adult at 4.1');
    assert.equal(kenji.arrow.colour, 'greenDark');
    assert.deepEqual(kenji.marks.map(m => m.passed), [true, true, true, false, false]);
    assert.deepEqual(kenji.fill.map(f => f.stage), ['juvenile', 'youngAdult', 'adult']);
    assert.equal(timelineOf(Maturity.youngAdultInfertile, 2.5, WOLF).words, 'Adult, 2.5 years old', 'a young adult reads Adult, as in the game');
    assert.equal(timelineOf(Maturity.youngAdult, 2.5, WOLF).arrow.colour, 'green');
    assert.equal(timelineOf(Maturity.elderlyInfertile, 9, WOLF).stage, 'elderly');
});

test('the Timeline: no arrow under 2% or at the end; past the longest life the bar full and the end lit', () => {
    const born = timelineOf(Maturity.infant, 0.1, WOLF);
    assert.equal(born.words, 'Juvenile, 0.1 years old');
    assert.equal(born.arrow, null, 'under 2% of the bar, as the game hides its bar\'s end');
    assert.deepEqual(born.marks.map(m => m.passed), [true, false, false, false, false]);
    assert.equal(timelineOf(Maturity.infant, 0.5, WOLF).arrow.colour, 'land');
    const old = timelineOf(Maturity.elderly, 12.5, WOLF);
    assert.equal(old.arrow, null);
    assert.equal(old.marks[4].passed, true);
    assert.ok(old.fill.every(f => f.whole));
});

test('the Timeline without the species\' stage ages: the four stages in equal parts, filled to its stage, no arrow, no tooltip', () => {
    const t = timelineOf(Maturity.adult, 4.1, null);
    assert.equal(t.scaled, false);
    assert.equal(t.words, 'Adult, 4.1 years old');
    assert.deepEqual(t.parts.map(p => p.from), [0, 0.25, 0.5, 0.75]);
    assert.equal(t.arrow, null, 'no place claimed');
    assert.deepEqual(t.fill.map(f => [f.stage, f.to]), [['juvenile', 0.25], ['youngAdult', 0.5]]);
    assert.deepEqual(t.marks.map(m => m.passed), [true, true, true, false, false]);
    assert.equal(t.tip, null);
    const noAge = timelineOf(Maturity.elderly, null, WOLF);
    assert.equal(noAge.words, 'Elderly', 'no age: the stage alone');
    assert.equal(noAge.arrow, null);
    near(noAge.fill.at(-1).to, 7 / 12, 'filled to its stage\'s start');
    assert.equal(timelineOf(undefined, 3, WOLF).words, '3.0 years old');
    assert.equal(timelineOf(undefined, null, null).words, '–');
});

test('a gene\'s pill: the traffic light\'s colour, the bar\'s width and the value with %', () => {
    assert.deepEqual(pillOf(100, 'good'), { cls: 'TradeCenterMaster_pill_good', width: '100%', text: '100%' });
    assert.deepEqual(pillOf(50, 'warn'), { cls: 'TradeCenterMaster_pill_warn', width: '50%', text: '50%' });
    assert.deepEqual(pillOf(0, 'bad'), { cls: 'TradeCenterMaster_pill_bad', width: '0%', text: '0%' });
    assert.deepEqual(pillOf(null, null), { cls: 'TradeCenterMaster_pill_none', width: '0%', text: '–' }, 'not known');
});

test('the Timeline\'s elements: the row\'s icon and words; the track, the fill to the age with a gap after each stage passed, the arrow, the marks', () => {
    const look = createLook({ createElement: () => node() });
    const { row, card } = look.timeline(timelineOf(Maturity.elderly, 7.4, WOLF));
    assert.ok(row.children[0].classList.contains('TradeCenterMaster_tlIcon'), 'the game\'s icon in its green circle first');
    assert.equal(row.all('.TradeCenterMaster_infoText')[0].textContent, 'Elderly, 7.4 years old');
    const bar = card.all('.TradeCenterMaster_tlBar')[0];
    const of = cls => bar.children.filter(c => c.classList.contains(cls));
    assert.deepEqual(of('TradeCenterMaster_tlSeg').map(c => [c.style.left, c.style.width]),
        [['0.00%', '16.67%'], ['16.67%', '8.33%'], ['25.00%', '33.33%'], ['58.33%', '41.67%']]);
    assert.deepEqual(of('TradeCenterMaster_tlSeg').map(c => c.classList.contains('TradeCenterMaster_tlLast')), [false, false, false, true], 'a gap after each part but the last');
    const fill = of('TradeCenterMaster_tlFill');
    assert.deepEqual(fill.map(c => c.className.match(/TradeCenterMaster_tl_(\w+)/)[1]), ['land', 'green', 'greenDark', 'greyDark']);
    assert.deepEqual(fill.map(c => c.classList.contains('TradeCenterMaster_tlLast')), [false, false, false, true], 'the stage it is in: no gap, it ends at the arrow');
    assert.equal(fill[3].style.width, '3.33%');
    const [arrow] = of('TradeCenterMaster_tlArrow');
    assert.equal(arrow.style.left, '61.67%');
    assert.ok(arrow.classList.contains('TradeCenterMaster_tl_greyDark'));
    const marks = of('TradeCenterMaster_tlMark');
    assert.deepEqual(marks.map(m => m.style.left), ['0.00%', '16.67%', '25.00%', '58.33%', '100.00%']);
    assert.deepEqual(marks.map(m => m.style.backgroundImage), Array(5).fill('url(/img/icons/Timeline_Square.svg)'));
    assert.equal(marks.filter(m => /TradeCenterMaster_tl_/.test(m.className)).length, 4, 'four lit, the end brown');
});

// UI list items 91, 92: a row that opens, as the game's ListItem with expanded: the outline, the caret before the icon,
// down while closed and up while open, the label, the value; open, a body for the rows under it; a click asks the caller
test('a row that opens: the outline, the caret before the icon, the label and value; a body only while open; a click asks the caller (UI list items 91, 92)', () => {
    const look = createLook({ createElement: () => node() });
    let asked = 0;
    const closed = look.fold({ icon: 'img/icons/IconGenetics.svg', label: 'Average genetics', value: '75%', open: false, onToggle: () => { asked += 1; } });
    assert.ok(closed.el.classList.contains('TradeCenterMaster_fold') && !closed.el.classList.contains('TradeCenterMaster_open'));
    assert.equal(closed.body, null);
    assert.deepEqual(closed.el.children, [closed.row], 'the row only');
    const [outline, fill] = closed.row.children;
    assert.ok(outline.classList.contains('TradeCenterMaster_foldOutline'), 'the list item\'s outline: a row to click');
    assert.deepEqual(fill.children.map(c => c.className), ['TradeCenterMaster_foldCaret', 'BEAST_icon TradeCenterMaster_foldIcon',
        'TradeCenterMaster_foldLabel BEAST_text', 'TradeCenterMaster_foldValue BEAST_text BEAST_strong']);
    assert.equal(fill.children[1].style.backgroundImage, 'url(/img/icons/IconGenetics.svg)');
    assert.equal(fill.children[2].textContent, 'Average genetics');
    assert.equal(fill.children[3].all('.TradeCenterMaster_foldText')[0].textContent, '75%');
    closed.row.fire('click');
    assert.equal(asked, 1, 'the caller keeps the state');
    const open = look.fold({ label: 'Prices by group', value: [node(), node()], open: true });
    assert.ok(open.el.classList.contains('TradeCenterMaster_open'));
    assert.ok(open.row.all('.TradeCenterMaster_foldCaret')[0].classList.contains('TradeCenterMaster_up'), 'the caret up');
    assert.ok(open.body && open.body.classList.contains('TradeCenterMaster_foldBody'));
    assert.deepEqual(open.el.children, [open.row, open.body]);
    assert.equal(open.row.all('.TradeCenterMaster_foldValue')[0].children.length, 2, 'elements as the value');
    assert.equal(open.row.all('.BEAST_icon').length, 0, 'no icon without one');
});

// UI list item 94: the desks' wheel takes down a tooltip shown, as its element moves away under it
test('the wheel: whole rows at a time, the place kept; a tooltip shown taken down (UI list item 94)', () => {
    const vp = node();
    const row = node();
    row.getBoundingClientRect = () => ({ height: 20 });
    const content = node();
    content.appendChild(row);
    vp.appendChild(content);
    vp.getBoundingClientRect = () => ({ height: 100 });
    vp.scrollHeight = 400;
    const kept = [];
    let hidden = 0;
    wheelRows(vp, 3, top => kept.push(top), { hide: () => { hidden += 1; } });
    vp.fire('wheel', { deltaY: 1 });
    assert.deepEqual(kept, [60], 'three rows of 20px');
    assert.equal(hidden, 1);
    const bare = node();
    wheelRows(bare, 3, () => {});
    assert.doesNotThrow(() => bare.fire('wheel', { deltaY: 1 }), 'no tooltips to hide');
});
