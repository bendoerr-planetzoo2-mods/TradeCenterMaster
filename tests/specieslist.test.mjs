// The species list (specieslist.js): Market Insights' and, since S35d, the desks'. The Zoopedia's pictures (UI list
// item 100: the adult in the usual coat, not a juvenile or a colour morph from storage), the name's room beside its
// count, the All species row, a desk's column.
import test from 'node:test';
import assert from 'node:assert/strict';
import { node } from './dom.mjs';
import {
    ALL_ICON, deskSpeciesColumn, EXHIBIT_SPECIES, iconName, NAME_EM, nameRoom, portraitOf, speciesRow, ZOOPEDIA_LIST, zoopediaIcons,
} from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/specieslist.js';
import { boldEm } from '../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/marketstats.js';

const doc = { createElement: t => node(t) };
const tips = new Map();
const env = { addTip: (el, t) => tips.set(el, t), setTimeout: () => {} };
const all = (el, cls) => [...(el.classList.contains(cls) ? [el] : []), ...el.children.flatMap(c => all(c, cls))];

test('the Zoopedia\'s picture names: path and extension dropped, nothing that isn\'t a file name', () => {
    assert.equal(iconName('img/AnimalThumbnails/Textures/thumbnail_Aardvark_m_normal.png'), 'thumbnail_Aardvark_m_normal');
    assert.equal(iconName('thumbnail_Aardvark_m_normal'), 'thumbnail_Aardvark_m_normal');
    assert.equal(iconName(''), undefined);
    assert.equal(iconName(undefined), undefined);
    assert.equal(iconName('a b.png'), undefined);
});

test('zoopediaIcons: the game\'s Zoopedia list, "Animal_<species>" to its smallIcon, the species in lower case (UI list item 100)', () => {
    const data = {
        'Zoopedia/Animals/0': { id: 'Animal_Aardvark', smallIcon: 'img/AnimalThumbnails/Textures/thumbnail_Aardvark_m_normal.png' },
        'Zoopedia/Animals/1': { id: 'Animal_Warthog_Common', smallIcon: 'thumbnail_Warthog_Common_f_normal' },
        'Zoopedia/Animals/2': { id: 'Animal_Okapi', smallIcon: '' },
    };
    const asked = [];
    const children = p => { asked.push(p.join('/')); return Object.keys(data).map(k => k.split('/')); };
    const read = (ctx, f) => data[ctx.join('/')][f];
    const icons = zoopediaIcons(children, read);
    assert.deepEqual(asked, [ZOOPEDIA_LIST.join('/')]);
    assert.deepEqual([...icons], [['aardvark', 'thumbnail_Aardvark_m_normal'], ['warthog_common', 'thumbnail_Warthog_Common_f_normal']],
        'a species with no picture yet left out');
    assert.equal(zoopediaIcons(() => { throw new Error('no data'); }, read).size, 0, 'no Zoopedia: none');
});

test('a species\' picture: the one the game filled in, else by the Zoopedia\'s naming: the adult male in the usual coat, an exhibit animal\'s "u" (UI list item 100)', () => {
    const icons = new Map([['cheetah', 'thumbnail_Cheetah_f_normal']]);
    assert.equal(portraitOf('Cheetah', icons), 'thumbnail_Cheetah_f_normal', 'the game\'s own');
    assert.equal(portraitOf('Lion', icons), 'thumbnail_Lion_m_normal', 'none filled in (the Zoopedia not opened yet)');
    assert.equal(portraitOf('Okapi', null), 'thumbnail_Okapi_m_normal');
    assert.equal(portraitOf('Centipede_AmazonianGiant', null), 'thumbnail_Centipede_AmazonianGiant_u_normal', 'an exhibit animal');
    assert.equal(portraitOf('centipede_amazoniangiant', null), 'thumbnail_centipede_amazoniangiant_u_normal', 'in any case');
    assert.equal(EXHIBIT_SPECIES.size, 46, 'the 46 the game\'s database names "u"');
});

test('a name keeps 9.3em beside any count up to three figures; a longer count takes its room from the name', () => {
    for (const c of ['–', '7', '13', '150', '888']) assert.equal(nameRoom(c), NAME_EM, c);
    assert.ok(nameRoom('12 · 3') < NAME_EM);
    assert.ok(Math.abs(nameRoom('12 · 3') + boldEm('12 · 3') - (NAME_EM + boldEm('888'))) < 1e-9, 'name and count share the same room');
});

test('a row: pill, sticker and picture; the name cut to its width with the whole name in its tooltip; the line under it; the count, "–" soft', () => {
    const r = speciesRow(doc, env, { species: 'Hippo', icon: 'thumbnail_Hippo_f_normal', name: 'Common Hippopotamus', sub: '1 in storage', on: true });
    assert.ok(r.classList.contains('TradeCenterMaster_spRow') && r.classList.contains('TradeCenterMaster_on'));
    assert.equal(all(r, 'TradeCenterMaster_spArt')[0].style.backgroundImage, 'url(/img/AnimalThumbnails/Textures/thumbnail_Hippo_f_normal.png)');
    const name = all(r, 'TradeCenterMaster_spName')[0];
    assert.equal(name.textContent, 'Common Hippop…');
    assert.equal(tips.get(name), 'Common Hippopotamus');
    assert.equal(all(r, 'TradeCenterMaster_spSub')[0].textContent, '1 in storage');
    const count = all(r, 'TradeCenterMaster_speciesCount')[0];
    assert.equal(count.textContent, '–');
    assert.ok(count.classList.contains('TradeCenterMaster_spNever'));
    const plain = speciesRow(doc, env, { species: 'Okapi', icon: 'x', name: 'Okapi', count: 0 });
    assert.equal(all(plain, 'TradeCenterMaster_spSub').length, 0, 'no line under the name without one');
    assert.equal(all(plain, 'TradeCenterMaster_speciesCount')[0].textContent, '0', 'a count of 0 is a count');
    assert.ok(!all(plain, 'TradeCenterMaster_speciesCount')[0].classList.contains('TradeCenterMaster_spNever'));
});

test('a desk\'s column: the well, All species with the animals icon, then the desk\'s species with the Zoopedia\'s pictures; a click picks', () => {
    const picked = [];
    let kept = 40;
    const col = deskSpeciesColumn(doc, env, {
        all: { count: 3 },
        items: [{ species: '[Animal_Cheetah]', count: '1 · 1', countTip: '1 sellable, 1 Quick trade only' }, { species: '[Animal_Okapi]', count: 1 }],
        chosen: '[Animal_Okapi]',
        pick: sp => picked.push(sp),
        names: raw => raw.slice(8, -1),
        id: raw => raw.slice(8, -1),
        icons: new Map([['cheetah', 'thumbnail_Cheetah_u_normal']]),
        keep: { get: () => kept, set: v => { kept = v; } },
    });
    assert.ok(col.classList.contains('TradeCenterMaster_species') && col.classList.contains('TradeCenterMaster_spList'));
    assert.equal(all(col, 'TradeCenterMaster_spWell').length, 1, 'the rows in the list\'s well');
    const rows = all(col, 'TradeCenterMaster_spRow');
    assert.deepEqual(rows.map(r => all(r, 'TradeCenterMaster_spName')[0].textContent), ['All species', 'Cheetah', 'Okapi']);
    assert.deepEqual(rows.map(r => all(r, 'TradeCenterMaster_speciesCount')[0].textContent), ['3', '1 · 1', '1']);
    assert.ok(rows[0].classList.contains('TradeCenterMaster_spAll'));
    assert.equal(all(rows[0], 'TradeCenterMaster_spIcon')[0].style.backgroundImage, `url(/${ALL_ICON})`);
    assert.equal(all(rows[0], 'TradeCenterMaster_spArt').length, 0, 'no picture for All species');
    assert.equal(all(rows[1], 'TradeCenterMaster_spArt')[0].style.backgroundImage, 'url(/img/AnimalThumbnails/Textures/thumbnail_Cheetah_u_normal.png)');
    assert.equal(all(rows[2], 'TradeCenterMaster_spArt')[0].style.backgroundImage, 'url(/img/AnimalThumbnails/Textures/thumbnail_Okapi_m_normal.png)');
    assert.deepEqual(rows.map(r => r.classList.contains('TradeCenterMaster_on')), [false, false, true], 'the chosen species pink');
    assert.equal(tips.get(all(rows[1], 'TradeCenterMaster_speciesCount')[0]), '1 sellable, 1 Quick trade only');
    rows[1].fire('click');
    rows[0].fire('click');
    assert.deepEqual(picked, ['[Animal_Cheetah]', null]);
});

// S36b: the desks' tables cut a name to its column with "…" (Gameface draws none), the whole name in the tooltip
test('a table\'s name cell cut to its column\'s width, the whole name in its tooltip; one that fits untouched (S36b)', async () => {
    const { fitCell } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/deskparts.js');
    const { textEm } = await import('../pack/TradeCenterMaster/UI/UIGameface/js/mods/tcm/marketstats.js');
    const cellTips = new Map();
    const cell = node();
    cell.textContent = 'Thomson\'s Gazelle';
    fitCell(cell, 5.5, 'regular', (el, t) => cellTips.set(el, t));
    assert.ok(cell.textContent.endsWith('…') && cell.textContent !== 'Thomson\'s Gazelle', cell.textContent);
    assert.ok(textEm(cell.textContent, 'regular') <= (5.5 - 0.7) * 1.311 - 0.2, 'within the column\'s room');
    assert.equal(cellTips.get(cell), 'Thomson\'s Gazelle');
    const short = node();
    short.textContent = 'Cheetah';
    fitCell(short, 4, 'regular', (el, t) => cellTips.set(el, t));
    assert.equal(short.textContent, 'Cheetah');
    assert.ok(!cellTips.has(short), 'no tooltip for a name that fits');
    assert.ok(textEm('Mmm', 'bold') > textEm('Mmm', 'regular'), 'the bold font is the wider');
});
