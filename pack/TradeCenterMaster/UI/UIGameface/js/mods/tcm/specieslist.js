// The species list (UI list item 99; on the Sales Desk and the Trades Desk too since S35d): the game's Zoopedia list
// (AnimalListButton): for each species a white pill, its small portrait at the pill's left end, its name bold, a line
// under it, a count at the right; Rose Pink when chosen. Market Insights lists every species the game lists; the desks
// list theirs under an All species row. The rows' look is tcm.css's TradeCenterMaster_sp* block.

import { boldEm, fitNameEm } from './marketstats.js';
import { scrollWell } from './look.js';

// the Zoopedia's species, as the game's SpeciesDataUtil reads them (ContextUtil ZOOPEDIA_ANIMALS_CONTEXT): each with
// id "Animal_<species>" (the game looks one up as `Animal_${id}`, in any case) and smallIcon, the picture its list shows:
// the adult in the usual coat, where a storage row or a listing shows its own animal, a juvenile or a colour morph. The
// game fills smallIcon only once the Zoopedia has been opened (S36: before that every species read none)
export const ZOOPEDIA_LIST = Object.freeze(['Zoopedia', 'Animals']);
// until then the Zoopedia's picture by the game's naming: the adult male in the usual coat, thumbnail_<species>_m_normal
// (S36: the Zoopedia's Lion has his mane, its Red Deer antlers, its Asian Elephant tusks), and for the exhibit animals
// thumbnail_<species>_u_normal: the game's database names all 46 so (c0exhibits.fdb ExhibitAnimalUIData.SpeciesIcon)
export const EXHIBIT_SPECIES = Object.freeze(new Set([
    'Anemonefish_Clown', 'Bannerfish_Schooling', 'Beetle_Goliath', 'Beetle_SacredScarab', 'Butterfly_CloudlessSulphur',
    'Butterfly_EuropeanPeacock', 'Butterfly_MalabarRose', 'Butterfly_MenelausBlueMorpho', 'Butterfly_Monarch',
    'Butterfly_OldWorldSwallowtail', 'Carp_Koi', 'Centipede_AmazonianGiant', 'Cichlid_Blunthead', 'Constrictor_Boa',
    'Constrictor_YellowAnaconda', 'Damselfish_Threespot', 'Frog_AmericanBull', 'Frog_Goliath', 'Fusilier_BlueAndGold',
    'Gourami_Giant', 'Insect_GiantMalaysianLeaf', 'Jelly_Moon', 'Lizard_EasternBlueTongued', 'Lizard_GilaMonster',
    'Loach_Clown', 'Rainbowfish_Boesemans', 'Rudd_Common', 'Salamander_Axolotl', 'Salamander_DanubeCrestedNewt',
    'Salamander_Fire', 'Scorpion_GiantForest', 'Sergeant_IndoPacific', 'Snail_GiantTigerLand', 'Surgeonfish_Palette',
    'Tang_Yellow', 'Tarantula_MexicanRedknee', 'Tigerfish_African', 'TreeFrog_GoldenPoison', 'TreeFrog_LehmannsPoison',
    'TreeFrog_RedEyed', 'Trout_Brown', 'Turtle_DiamondbackTerrapin', 'Unicornfish_Bluespine', 'Viper_DesertHorned',
    'Viper_EasternBrown', 'Viper_WesternDiamondback',
].map(id => id.toLowerCase())));
// the All species row's portrait: the game's animals icon in the sticker, where a species has its picture
export const ALL_ICON = 'img/icons/IconAnimals.svg';
// the name and the count share a row's text room, in ems of the bold font (S35b, measured in the game at 15rem: the
// name at 14.7px, its room 9.5em beside "888", less 0.2em to spare). A name keeps 9.3em at most, whatever its count, so
// it doesn't change when its count arrives; a longer count ("12 · 3", the Sales Desk's) takes its room from the name
export const NAME_EM = 9.3;
export const ROW_EM = 11.016;
export const nameRoom = count => Math.min(NAME_EM, ROW_EM - boldEm(count));

// a picture's file name from the Zoopedia's smallIcon: any path and ".png" dropped, as the game's
// addPathAndExtensionToIcon takes either
export function iconName(v) {
    if (typeof v !== 'string' || !v) return undefined;
    const base = v.split('/').pop().replace(/\.png$/i, '');
    return /^[\w-]+$/.test(base) ? base : undefined;
}

// the Zoopedia's pictures: species id in lower case -> file name. children(path) -> contexts, read(ctx, field)
export function zoopediaIcons(children, read) {
    const out = new Map();
    let list = [];
    try {
        list = children(ZOOPEDIA_LIST) || [];
    } catch (e) {
        list = [];
    }
    for (const ctx of list) {
        const id = read(ctx, 'id');
        const icon = iconName(read(ctx, 'smallIcon'));
        if (typeof id !== 'string' || !icon) continue;
        out.set(id.replace(/^Animal_/i, '').toLowerCase(), icon);
    }
    return out;
}

// a species' picture, the Zoopedia's (UI list item 100: never a storage animal's or a listing's, a juvenile or a colour
// morph): the one the game filled in, else by the game's naming. icons: zoopediaIcons' map
export function portraitOf(id, icons) {
    const key = String(id).toLowerCase();
    const z = icons && id ? icons.get(key) : undefined;
    return z || `thumbnail_${id}_${EXHIBIT_SPECIES.has(key) ? 'u' : 'm'}_normal`;
}

// one row. o: { species (its id), icon (portraitOf's file name), name, sub (the line under the name,
// or none), count (a number or text; none: "–" in the soft ink), countTip, all (the All species row), on, onClick }.
// env: { addTip }
export function speciesRow(doc, env, o) {
    const div = (cls, text) => {
        const e = doc.createElement('div');
        e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    const line = div(`TradeCenterMaster_spRow${o.all ? ' TradeCenterMaster_spAll' : ''}${o.on ? ' TradeCenterMaster_on' : ''}`);
    line.appendChild(div('TradeCenterMaster_spPill'));
    // the portrait: the game's sticker (white disc, the inner shape in the land green) and the species' picture over it;
    // the All species row the animals icon in the circle
    const portrait = div('TradeCenterMaster_spPortrait');
    const sticker = div('TradeCenterMaster_spSticker');
    sticker.appendChild(div('TradeCenterMaster_spShape'));
    portrait.appendChild(sticker);
    if (o.all) {
        const icon = div('TradeCenterMaster_spIcon');
        icon.style.backgroundImage = `url(/${ALL_ICON})`;
        portrait.appendChild(icon);
    } else {
        const art = div('TradeCenterMaster_spArt');
        art.style.backgroundImage = `url(/img/AnimalThumbnails/Textures/${o.icon}.png)`;
        portrait.appendChild(art);
    }
    line.appendChild(portrait);
    const inner = div('TradeCenterMaster_spInner');
    const text = div('TradeCenterMaster_spText');
    const count = o.count == null ? '–' : String(o.count);
    const shown = fitNameEm(o.name, nameRoom(count));
    const name = div('TradeCenterMaster_spName BEAST_text', shown);
    if (shown !== o.name) env.addTip(name, o.name);
    text.appendChild(name);
    if (o.sub) {
        const sub = div(`TradeCenterMaster_spSub BEAST_text${o.subNever ? ' TradeCenterMaster_spNever' : ''}`, o.sub);
        if (o.subTip) env.addTip(sub, o.subTip);
        text.appendChild(sub);
    }
    inner.appendChild(text);
    const c = div(`TradeCenterMaster_speciesCount BEAST_text${o.count == null ? ' TradeCenterMaster_spNever' : ''}`, count);
    if (o.countTip) env.addTip(c, o.countTip);
    inner.appendChild(c);
    line.appendChild(inner);
    if (typeof o.onClick === 'function') line.addEventListener('click', o.onClick);
    return line;
}

// a desk's column: the list's well with the game's scrollbar, an All species row on top, then the desk's species.
// o: { all: { count, countTip }, items: [{ species (raw), count, countTip, sub, subTip, subNever }], chosen (raw or null), pick(raw | null),
// names (raw -> name), id (raw -> species id), icons (zoopediaIcons' map), keep: { get(), set(top) } }.
// env: { addTip, setTimeout, hideTip? }
export function deskSpeciesColumn(doc, env, o) {
    const col = doc.createElement('div');
    col.className = 'TradeCenterMaster_species TradeCenterMaster_spList';
    const well = scrollWell(doc, env, 'TradeCenterMaster_spWell', o.keep);
    col.appendChild(well.root);
    well.content.appendChild(speciesRow(doc, env, {
        all: true, name: 'All species', count: o.all.count, countTip: o.all.countTip, on: !o.chosen, onClick: () => o.pick(null),
    }));
    for (const c of o.items) {
        const id = o.id(c.species);
        well.content.appendChild(speciesRow(doc, env, {
            species: id, icon: portraitOf(id, o.icons), name: o.names(c.species), count: c.count, countTip: c.countTip,
            sub: c.sub, subTip: c.subTip, subNever: c.subNever, on: o.chosen === c.species, onClick: () => o.pick(c.species),
        }));
    }
    return col;
}
