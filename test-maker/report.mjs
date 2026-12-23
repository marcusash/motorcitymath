#!/usr/bin/env node
// Makes the graded report for one test from its record.json:
//   node test-maker/report.mjs <record.json>
// Writes report.pdf beside it.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import {createRequire} from 'node:module'; import {pathToFileURL} from 'node:url';
import {LOST, score, validate} from './record.mjs';
const require = createRequire(import.meta.url), katex = require('katex'), {chromium} = require('playwright');
const file = path.resolve(process.argv[2] || 'record.json'), folder = path.dirname(file);
try {
  const r = JSON.parse(fs.readFileSync(file, 'utf8')), skills = JSON.parse(fs.readFileSync(new URL('skills.json', import.meta.url), 'utf8')), bad = validate(r, skills);
  if (bad.length) throw Error('Fix the record first:\n- ' + bad.join('\n- '));
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), n = v => String(Math.round(v * 100) / 100);
  const text = s => s.split(/((?<!\\)\$(?:[^$\\]|\\[^$])+\$)/).map(p => /^\$.+\$$/.test(p) ? katex.renderToString(p.slice(1, -1), {throwOnError: true, strict: 'ignore'}) : esc(p.replaceAll('\\$', '$'))).join('');
  const total = score(r), date = new Date(r.date + 'T00:00Z').toLocaleDateString('en-US', {dateStyle: 'long', timeZone: 'UTC'});
  const rows = r.questions.map(q => `<tr><td>${esc(q.number)}</td><td>${text(q.title)}</td><td>${esc(skills[q.skill])}</td><td class="r">${n(q.earned)} / ${n(q.possible)}</td></tr>`).join('');
  const missed = r.questions.filter(q => q.lost.length).map(q => `<section><h3>${esc(q.number)}. ${text(q.title)} <small>${n(q.earned)} / ${n(q.possible)}</small></h3>${q.lost.map(l => `<p><b>${LOST[l.reason]} (${n(l.points)}).</b> ${text(l.note)}${l.fix ? `<br><b>Next time:</b> ${text(l.fix)}` : ''}</p>`).join('')}</section>`).join('');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(r.title)}</title><link rel="stylesheet" href="${pathToFileURL(require.resolve('katex/dist/katex.min.css'))}"><style>
@page{size:Letter;margin:.75in;@bottom-center{content:"Page " counter(page);font:9.5pt KaTeX_Main}}body{font:10.5pt/1.4 KaTeX_Main,serif;margin:0}.katex{font-size:1.04em}.katex .katex-base{padding:2pt 0}h1{font-size:16pt;margin:0}h2{font-size:12.5pt;margin:16pt 0 6pt;break-after:avoid}h3{font-size:10.5pt;margin:0 0 2pt}small{font-weight:400;font-size:10pt}
.score{border:.7pt solid;padding:5pt 7pt;margin:9pt 0 12pt}.score b{font-size:13pt}table{border-collapse:collapse;width:100%}td,th{border-bottom:.5pt solid #999;padding:3pt 6pt 3pt 0;text-align:left}thead{display:table-header-group}tr,section{break-inside:avoid}.r{text-align:right;white-space:nowrap}section{margin-bottom:9pt}p{margin:0 0 3pt}</style>
<body><h1>${esc(r.title)}</h1><div>${esc(r.course)}. ${r.kind === 'teacher' ? 'Teacher-graded' : r.kind === 'practice' ? 'Practice' : 'Study guide'}. ${r.dateKind === 'taken' ? 'Taken' : 'Reviewed'} ${date}.</div><div class="score"><b>${n(total.earned)} / ${n(total.possible)}</b> points, ${Math.round(total.percent)}%</div>
<table><thead><tr><th>No.</th><th>Question</th><th>Skill</th><th class="r">Points</th></tr></thead><tbody>${rows}</tbody></table>${missed ? `<h2>What to fix</h2>${missed}` : ''}</body></html>`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'report-')), page = path.join(tmp, 'r.html'); fs.writeFileSync(page, html);
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(pathToFileURL(page).href); await p.evaluate(() => document.fonts.ready); await p.pdf({path: path.join(folder, 'report.pdf'), preferCSSPageSize: true}); await b.close(); fs.rmSync(tmp, {recursive: true});
  console.log('Made report.pdf');
} catch (e) { console.error(e.message); process.exit(1) }
