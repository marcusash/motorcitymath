import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { charts, honors, renderPage } from '../src/design/parts.mjs';

const themes = ['neutral', 'hoops', 'lightning'];
const read = (path) => readFile(new URL(`../site/${path}`, import.meta.url), 'utf8');
const result = (percent, more = {}) => ({
  id: 'r', shortLabel: 'Test 1', title: 'Test 1', date: '2026-10-01', dateKind: 'taken', kind: 'teacher',
  earned: percent, possible: 100, percent, reportPdf: 'x', ...more,
});
const none = { count: 0, earned: 0, possible: 0, percent: null };
const page = async (results, learner = { name: 'Alex', course: 'Math' }, next = null) => renderPage({
  words: JSON.parse(await read('themes/hoops/words.json')), learner, term: { results, totals: { teacher: none, practice: none } },
  next, themePath: '/themes/hoops', pdfHref: (id) => `/reports/${id}`,
});

test('every theme sets every token the shared styles use', async () => {
  const used = new Set([...(await read('styles/base.css')).matchAll(/var\(--([\w-]+)\)/g)].map((m) => m[1]));
  const [light, dark] = (await read('styles/base.css')).match(/:root\{[^}]+\}/g).map((block) => new Set([...block.matchAll(/--([\w-]+):/g)].map((m) => m[1])));
  assert.deepEqual(dark, light, 'light and dark set the same base tokens');
  const base = light;
  for (const theme of themes) {
    const css = await read(`themes/${theme}/theme.css`);
    assert.deepEqual([...used].filter((t) => !base.has(t) && !css.includes(`--${t}:`)), [], theme);
    assert.deepEqual([...base].filter((t) => css.includes(`--${t}:`)), [], `${theme} must not change the base`);
  }
});

test('every file a theme names exists, and no picture holds a script or outside link', async () => {
  for (const theme of themes) {
    for (const [, file] of (await read(`themes/${theme}/theme.css`)).matchAll(/url\(([^)]+)\)/g)) await read(`themes/${theme}/${file}`);
    for (const file of await readdir(new URL(`../site/themes/${theme}/`, import.meta.url))) {
      if (!file.endsWith('.svg')) continue;
      const svg = (await read(`themes/${theme}/${file}`)).replaceAll('http://www.w3.org/2000/svg', '');
      assert.doesNotMatch(svg, /<script|\son\w+=|https?:|javascript:/i, `${theme}/${file}`);
    }
  }
});

test('public styles do not name the private themes', async () => {
  for (const path of ['styles/base.css', 'themes/neutral/theme.css', 'themes/neutral/words.json']) {
    assert.doesNotMatch(await read(path), /hoops|lightning|comeback|foul/i, path);
  }
});

test('status follows the rounded number that is shown', async () => {
  assert.match(await page([result(92.96)]), /A range/);
  assert.match(await page([result(92.94)]), /B range/);
  assert.match(await page([result(79.96)]), /B range/);
  assert.match(await page([result(79.9)]), /<div class="st w">Foul trouble/);
});

test('missing reports, reviewed dates and empty terms are handled', async () => {
  const html = await page([result(85, { reportPdf: null, dateKind: 'reviewed' })]);
  assert.match(html, /No PDFs yet/);
  assert.match(html, /Reviewed Oct 1/);
  assert.match(html, /date reviewed, not date taken/);
  assert.doesNotMatch(html, /NaN|undefined|null/);
  assert.match(await page([]), /No results yet/);
});

test('every PDF can be opened and downloaded, and each choice says which PDF it is', async () => {
  const html = await page([result(85, { title: 'Quiz 1', testPdf: 'y', keyPdf: 'z' })], undefined, { title: 'Practice 5', pdf: 'n' });
  for (const [id, name] of [['n', 'the PDF, Practice 5'], ['x', 'Report, Quiz 1'], ['y', 'Test, Quiz 1'], ['z', 'Answer key, Quiz 1']]) {
    assert.match(html, new RegExp(`href="/reports/${id}" aria-label="(Open )?${name}"`));
    assert.match(html, new RegExp(`href="/reports/${id}\\?download" aria-label="Download ${name}"`));
  }
});

test('honors show only what was earned', () => {
  assert.equal(honors([]), '');
  assert.doesNotMatch(honors([result(85), result(90)]), /Streak|Comeback/);
  const all = honors([result(60), result(88, { kind: 'practice' }), result(85), result(95.3)]);
  assert.match(all, /95\.3%/);
  assert.match(all, /3 in a row/);
  assert.match(all, /\+35\.3/);
  assert.doesNotMatch(honors([result(85), result(85), result(85), result(70)]), /Streak/);
});

test('the badge holds the name, and a theme can leave the badge off', async () => {
  assert.match(await page([]), /badge\.svg[\s\S]*?<text[^>]*>Alex</);
  const words = JSON.parse(await read('themes/neutral/words.json'));
  const plain = renderPage({
    words, learner: { name: 'Alex', course: 'Math' }, term: { results: [], totals: { teacher: none, practice: none } },
    next: null, themePath: '/t', pdfHref: String,
  });
  assert.doesNotMatch(plain, /badge\.svg/);
  assert.match(plain, /class="hero no-badge"/);
  assert.match(plain, /<h1 aria-label="Alex">/);
});

test('names and titles are escaped, and markup has no scripts or inline styles', async () => {
  const html = await page([result(85, { title: '<b>x</b>', shortLabel: '"><i>' })], { name: '<script>', course: 'Math' });
  assert.doesNotMatch(html, /<script|<b>|<i>|\sstyle=/);
});

test('each chart size shows only the newest results it has room for', () => {
  const html = charts(Array.from({ length: 12 }, () => result(85)), 'Below a B');
  assert.deepEqual(html.split('<svg').slice(1).map((s) => s.match(/class="mark/g).length), [6, 8, 10]);
});
