// Writes a PDF for every made-up test, report and answer key in site/sample/. Quiz 2's report is a
// real one, made from test-maker/example/. The others are one page with a title.
// Run it after changing the made-up results: node scripts/sample-pdfs.mjs
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const testMaker = new URL('../test-maker/', import.meta.url);
const QUIZ_2 = { 'learner-1': 'example/', 'learner-2': 'example/fractions/' };

for (const id of ['learner-1', 'learner-2']) {
  const folder = new URL(`../site/sample/learners/${id}/`, import.meta.url);
  const { terms, upNext } = JSON.parse(await readFile(new URL('summary/parent.json', folder), 'utf8'));
  await rm(new URL('pdf/', folder), { recursive: true, force: true });
  const pdfs = terms.flatMap(({ results }) => results).flatMap((r) => [
    ['student', r.testPdf, `${r.title} (blank test)`],
    ['student', r.reportPdf, `${r.title} (graded report)`],
    ['parent', r.keyPdf, `${r.title} (answer key)`],
  ]);
  for (const [audience, pdfId, title] of [...pdfs, ['student', upNext.pdf, upNext.title]]) {
    if (!pdfId) continue;
    await mkdir(new URL(`pdf/${audience}/`, folder), { recursive: true });
    await writeFile(new URL(`pdf/${audience}/${pdfId}.pdf`, folder), samplePdf(title));
  }
  const example = new URL(QUIZ_2[id], testMaker);
  execFileSync(process.execPath, [fileURLToPath(new URL('report.mjs', testMaker)), fileURLToPath(new URL('record.json', example))]);
  await copyFile(new URL('report.pdf', example), new URL('pdf/student/quiz-2-report.pdf', folder));
}

/** One page with a line of text, enough to show that the right PDF opens. */
function samplePdf(title) {
  const text = `BT /F1 20 Tf 60 700 Td (Sample: ${title.replace(/[()\\]/g, '\\$&')}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, '0');
  });
  return `${pdf}xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${o} 00000 n \n`).join('')}`
    + `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
}
