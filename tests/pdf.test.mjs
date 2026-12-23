import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startSite } from './site.mjs';

let site;
let alex;
before(async () => {
  site = await startSite();
  alex = await site.signedIn('402817');
});
after(() => site.close());

const disposition = (answer) => answer.headers.get('Content-Disposition');

test('a PDF can be opened or downloaded, with the same content', async () => {
  const open = await alex.get('/pdf/test-1-report');
  const download = await alex.get('/pdf/test-1-report?download');
  assert.match(disposition(open), /^inline; filename="Test 1 Angles and Triangles - Report\.pdf"/);
  assert.match(disposition(download), /^attachment; filename="Test 1 Angles and Triangles - Report\.pdf"/);
  assert.equal(download.headers.get('Content-Type'), 'application/pdf');
  assert.equal(download.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(download.body, open.body);
});

test('the parent can download an answer key', async () => {
  const answer = await site.parent.get('/family/learner-1/pdf/test-1-key?download');
  assert.match(disposition(answer), /^attachment; filename="Test 1 Angles and Triangles - Answer key\.pdf"/);
});

test('a download is refused to the same people as opening', async () => {
  const stranger = site.newBrowser();
  for (const path of ['/pdf/test-1-report?download', '/family/learner-1/pdf/test-1-key?download']) {
    const answer = await stranger.get(path);
    assert.equal(answer.status, 401, path);
    assert.equal(disposition(answer), null, path);
  }
  for (const path of ['/pdf/test-1-key?download', '/pdf/only-learner-2?download', '/family/learner-2/pdf/test-1-report?download']) {
    const answer = await alex.get(path);
    assert.equal(answer.status, 404, path);
    assert.equal(disposition(answer), null, path);
  }
});

test('file names are readable for a new practice and safe for odd titles', async () => {
  await site.records.put('learners/learner-1/pdf/student/practice-5-test.pdf', '%PDF next');
  assert.match(disposition(await alex.get('/pdf/practice-5-test?download')), /filename="Practice 5 test\.pdf"/);

  const riley = await site.signedIn('739164');
  const file = await site.records.get('learners/learner-2/summary/student.json');
  const summary = JSON.parse(await file.text());
  summary.terms[0].results.find((r) => r.reportPdf === 'test-1-report').title = 'π "quoted"\r\nX-Bad: 1/2 (it\'s)';
  await site.records.put('learners/learner-2/summary/student.json', JSON.stringify(summary));
  const answer = await riley.get('/pdf/test-1-report?download');
  assert.equal(disposition(answer),
    "attachment; filename=\"_ quoted X-Bad 1 2 (it's) - Report.pdf\"; filename*=UTF-8''%CF%80%20quoted%20X-Bad%201%202%20%28it%27s%29%20-%20Report.pdf");
  assert.equal(answer.headers.get('X-Bad'), null);
});
