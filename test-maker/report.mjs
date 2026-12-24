#!/usr/bin/env node
// Makes the graded report for one test from its record.json:
//   node test-maker/report.mjs <record.json>
// Writes report.pdf beside it. Each mistake sits beside a picture of the answer. The last page is for parents.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { LOST, score, validate } from './record.mjs';

const require = createRequire(import.meta.url);
const katex = require('katex');
const { chromium } = require('playwright');
const KIND = { teacher: 'Teacher-graded', practice: 'Practice', 'study-guide': 'Study guide' };
const CSS = `
@page{size:Letter;margin:.75in;@bottom-center{content:"Page " counter(page);font:9.5pt KaTeX_Main}}
body{font:10.5pt/1.4 KaTeX_Main,serif;margin:0}
.katex{font-size:1.04em}.math{white-space:nowrap}.katex .katex-base{padding:2pt 0}
h1{font-size:16pt;margin:0}h2{font-size:12.5pt;margin:16pt 0 6pt;break-after:avoid}h3{font-size:10.5pt;margin:0 0 2pt}
small{font-weight:400;font-size:10pt}h3 small{margin-left:8pt}p{margin:0 0 4pt}
.score{border:.7pt solid;padding:5pt 7pt;margin:9pt 0 12pt}.score b{font-size:13pt}
table{border-collapse:collapse;width:100%}td,th{border-bottom:.5pt solid #999;padding:3pt 6pt 3pt 0;text-align:left}
thead{display:table-header-group;break-after:avoid}tr,.miss{break-inside:avoid}
.long td{padding:2.2pt 6pt 2.2pt 0}.r{text-align:right;white-space:nowrap}
.fix{border-top:.5pt solid #999;margin-bottom:4pt}.fix td,.fix th{border:0;padding:0}.fix th{padding-top:7pt}
.miss{margin:2pt 0 9pt}.pic{display:grid;grid-template-columns:3.1in 1fr;gap:.2in;align-items:start}
.work img{display:block;max-width:100%;border:.5pt solid #999}
.pic .work{width:3.1in}.pic .work img{max-height:2.3in}.wide .work{width:4.8in;margin-bottom:5pt}
.parents{break-before:page}.parents h3{margin-top:10pt}`;

const number = (value) => String(Math.round(value * 100) / 100);
const escape = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Turns `$x^2$` into math, `\$5` into a price and plain quotes into curly ones. Punctuation after math stays on its line. */
function text(value) {
  const DOLLAR = '\u0001';
  return value.replace(/(^|[\s(])"/g, '$1“').replaceAll('"', '”').replaceAll('\\$', DOLLAR).split(/(\$[^$]+\$[.,;:?!)]*)/).map((part) => {
    const [, tex, after] = part.match(/^\$([^$]+)\$(.*)$/) ?? [];
    if (!tex) return escape(part);
    return `<span class="math">${katex.renderToString(tex.replaceAll(DOLLAR, '\\$'), { throwOnError: true, strict: 'ignore' })}${after}</span>`;
  }).join('').replaceAll(DOLLAR, '$');
}

function goalLine(goal, { earned, possible }) {
  if (!goal) return '';
  const line = `<br>Your goal: ${escape(goal.grade)}.`;
  if (!goal.percent) return line;
  const need = Math.ceil(goal.percent * possible - 1e-6) / 100;
  return `${line} That takes ${number(goal.percent)}%, or ${number(need)} points on this test. ${earned >= need ? 'You got there.' : `You were ${number(need - earned)} away.`}`;
}

function mistake({ reason, points, note, fix, work }, folder) {
  const picture = () => {
    const type = /png$/i.test(work.image) ? 'png' : 'jpeg';
    const data = readFileSync(path.join(folder, work.image)).toString('base64');
    return `<div class="work"><img alt="The answer on the test" data-box="${work.box.join()}" data-src="data:image/${type};base64,${data}"></div>`;
  };
  const layout = !work ? '' : work.box[2] - work.box[0] > 0.7 ? ' wide' : ' pic';
  return `<div class="miss${layout}">${work ? picture() : ''}<div><p><b>${LOST[reason]}</b> <small>(${number(points)} ${points === 1 ? 'point' : 'points'})</small></p>
<p>${text(note)}</p><p><b>Next time:</b> ${text(fix)}</p></div></div>`;
}

function reportPage(record, skills, folder) {
  const total = score(record);
  const date = new Date(`${record.date}T00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
  const points = (q) => `${number(q.earned)} / ${number(q.possible)}`;
  const rows = record.questions.map((q) => `<tr><td>${escape(q.number)}</td><td>${text(q.title)}</td><td>${escape(skills[q.skill])}</td><td class="r">${points(q)}</td></tr>`);
  // Each is a table, so the question's name repeats when its mistakes run onto a second page.
  const missed = record.questions.filter((q) => q.lost.length).map((q) => `<table class="fix"><thead><tr><th><h3>${escape(q.number)}. ${text(q.title)} <small>${points(q)}</small></h3></th></tr></thead>
<tbody>${q.lost.map((l) => `<tr><td>${mistake(l, folder)}</td></tr>`).join('')}</tbody></table>`);
  const { summary, help } = record.parents;

  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(record.title)}</title>
<link rel="stylesheet" href="${pathToFileURL(require.resolve('katex/dist/katex.min.css'))}"><style>${CSS}</style>
<body><h1>${escape(record.title)}</h1><div>${escape(record.course)}. ${KIND[record.kind]}. ${record.dateKind === 'taken' ? 'Taken' : 'Reviewed'} ${date}.</div>
<div class="score"><b>${number(total.earned)} / ${number(total.possible)}</b> points, ${Math.round(total.percent)}%${goalLine(record.goal, total)}</div>
<p>${text(record.opening)}</p>
<table${rows.length > 22 ? ' class="long"' : ''}><thead><tr><th>No.</th><th>Question</th><th>Skill</th><th class="r">Points</th></tr></thead><tbody>${rows.join('')}</tbody></table>
${missed.length ? `<h2>What to fix</h2>${missed.join('')}` : ''}
<div class="parents"><h1>For parents</h1><p>${text(summary)}</p><h2>How to help</h2><p>You do not need to remember the math. The answers are here.</p>
${help.map((h) => `<h3>${text(h.title)}</h3><p>${text(h.text)}</p>`).join('')}</div></body></html>`;
}

/** Runs in the browser. Cuts out each answer, so the PDF never holds the rest of the page. */
async function cutPictures() {
  await document.fonts.ready;
  for (const shown of document.querySelectorAll('.work img')) {
    const page = new Image();
    page.src = shown.dataset.src;
    await page.decode();
    const [left, top, right, bottom] = shown.dataset.box.split(',').map(Number);
    const [width, height] = [(right - left) * page.width, (bottom - top) * page.height];
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    canvas.getContext('2d').drawImage(page, left * page.width, top * page.height, width, height, 0, 0, canvas.width, canvas.height);
    if (width < height * 1.35) {
      Object.assign(shown.style, { width: 'auto', height: '2.3in' });
      shown.closest('.miss').classList.replace('wide', 'pic');
    } else {
      shown.style.width = '100%';
    }
    delete shown.dataset.src;
    shown.src = canvas.toDataURL('image/jpeg', 0.9);
    await shown.decode();
  }
}

async function makeReport(file) {
  const folder = path.dirname(file);
  const record = JSON.parse(readFileSync(file, 'utf8'));
  const skills = JSON.parse(readFileSync(new URL('skills.json', import.meta.url), 'utf8'));
  const problems = validate(record, skills, folder);
  if (problems.length) throw new Error(`Fix the record first:\n- ${problems.join('\n- ')}`);

  const work = mkdtempSync(path.join(tmpdir(), 'report-'));
  const browser = await chromium.launch();
  try {
    const html = path.join(work, 'report.html');
    writeFileSync(html, reportPage(record, skills, folder));
    const page = await browser.newPage();
    await page.goto(pathToFileURL(html).href);
    await page.evaluate(cutPictures);
    await page.pdf({ path: path.join(folder, 'report.pdf'), preferCSSPageSize: true });
  } finally {
    await browser.close();
    rmSync(work, { recursive: true });
  }
  if (!record.goal) console.log('No goal is set, so the report leaves it out. Ask the parent. Never guess one.');
  console.log('Made report.pdf');
}

try {
  await makeReport(path.resolve(process.argv[2] ?? 'record.json'));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
