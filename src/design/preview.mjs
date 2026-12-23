// Writes sample pages with made-up data into preview/ (not committed).
// Run: node src/design/preview.mjs, then serve the repository folder and open /preview/.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { renderPage } from './parts.mjs';

const root = new URL('../../', import.meta.url);
const document = (id, title, body) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'"><title>${title}</title>
<link rel="stylesheet" href="../site/styles/base.css"><link rel="stylesheet" href="../site/themes/${id}/theme.css"></head>
<body>${body}</body></html>\n`;
await mkdir(new URL('preview/', root), { recursive: true });

const rows = [
  ['Quiz 1', 'Sample Quiz A', 'teacher', 41, 50, '2026-09-18'],
  ['Prac 1', 'Angles Practice', 'practice', 45, 50, '2026-10-02'],
  ['Prac 2', 'Triangles Practice', 'practice', 52, 60, '2026-10-14'],
  ['Test 1', 'Test 1: Sample Unit One', 'teacher', 43, 58, '2026-10-23'],
  ['Quiz 2', 'Sample Quiz B', 'teacher', 29, 48, '2026-11-05'],
  ['Prac 3', 'Circles and Arcs Longer Title Practice', 'practice', 39.5, 46, '2026-11-13'],
  ['Prac 4', 'Area and Volume Full Practice', 'practice', 64, 69, '2026-12-02'],
  ['Test 2', 'Test 2: Sample Unit Two', 'teacher', 61, 64, '2026-12-11'],
];
const results = rows.map(([shortLabel, title, kind, earned, possible, date], i) => ({
  id: `r${i}`, shortLabel, title, kind, earned, possible, date,
  dateKind: i === 1 ? 'reviewed' : 'taken', percent: (earned / possible) * 100, reportPdf: i === 0 ? null : `pdf-${i}`, testPdf: `test-${i}`,
}));
const totalOf = (kind) => {
  const mine = results.filter((r) => r.kind === kind);
  const earned = mine.reduce((s, r) => s + r.earned, 0), possible = mine.reduce((s, r) => s + r.possible, 0);
  return { count: mine.length, earned, possible, percent: possible ? (earned / possible) * 100 : null };
};
const learners = { hoops: ['Alex', 'Geometry'], lightning: ['Riley', 'Pre-Algebra'], neutral: ['Learner 1', 'Parent view'] };

for (const [id, [name, course]] of Object.entries(learners)) {
  const words = JSON.parse(await readFile(new URL(`site/themes/${id}/words.json`, root)));
  const body = renderPage({
    words, learner: { name, course }, themePath: `../site/themes/${id}`,
    term: { results, totals: { teacher: totalOf('teacher'), practice: totalOf('practice') } },
    next: { title: 'Practice 5 is ready', detail: '14 questions', pdf: 'next' }, pdfHref: (pdf) => `#${pdf}`,
    tools: '<button class="plain" type="button">Sign out</button>',
  });
  await writeFile(new URL(`preview/${id}.html`, root), document(id, words.site, body));
}

const signIn = `<div class="site">
  <header class="top"><div class="topin"><img class="emb" src="../site/themes/neutral/emblem.svg" alt=""><div><div class="brand disp">Motor City Math</div><div class="tag">Private math practice</div></div></div></header>
  <main class="in"><div class="welcome">
    <section class="card panel"><h1 class="disp">Math practice, one test at a time</h1><p class="lead">Practice tests, graded results and progress, kept private for one family.</p></section>
    <form class="card panel" method="post"><h2 class="disp">Sign in</h2>
      <p class="message" role="alert">That PIN didn't match. Try again.</p>
      <label class="field"><span>PIN</span><input class="pin" name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="6" required aria-invalid="true"></label>
      <button class="btn" type="submit">Sign in</button></form>
    <form class="card panel" method="post"><h2 class="disp">Parent sign-in</h2>
      <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn" type="submit">Sign in</button></form>
  </div><div class="foot">Private family site</div></main></div>`;
await writeFile(new URL('preview/sign-in.html', root), document('neutral', 'Motor City Math', signIn));
