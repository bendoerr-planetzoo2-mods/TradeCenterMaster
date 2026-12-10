// TCM's stylesheet (css/mods/tcm.css) writes nothing Gameface doesn't support: no var() fallback, and no variable
// inside a shorthand such as border-color or border (Coherent's supported-features tables; the game writes neither
// form once in its 724 stylesheets; BEAST DESIGN.md, Layout)
// Run from the repo root:  node --test "tests/**/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../pack/TradeCenterMaster/UI/UIGameface/css/mods/tcm.css', import.meta.url), 'utf8');
const declarations = css.replace(/\/\*[\s\S]*?\*\//g, '').split(/[;{}]/).map(d => d.trim()).filter(d => d.includes(':'));

test('no var() fallback', () => {
    assert.deepEqual(declarations.filter(d => /var\(\s*--[\w-]+\s*,/.test(d)), []);
});

test('no variable inside a shorthand', () => {
    const shorthand = /^(border|border-color|border-(top|right|bottom|left)|background|font|margin|padding|outline)\s*:/;
    assert.deepEqual(declarations.filter(d => shorthand.test(d) && d.includes('var(')), []);
});
