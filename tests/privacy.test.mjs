import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startSite } from './site.mjs';

let site;
let alex;
let riley;
before(async () => {
  site = await startSite();
  alex = await site.signedIn('402817');
  riley = await site.signedIn('739164');
});
after(() => site.close());

const PRIVATE = [
  '/pdf/test-1-report', '/pdf/test-1-key', '/pdf/no-such-file', '/family', '/family/learner-1',
  '/family/learner-1/pdf/test-1-key', '/family/learner-9', '/themes/hoops/theme.css',
  '/themes/lightning/words.json', '/themes/hoops/badge.svg', '/sample/learners/learner-1/summary/student.json', '/wrangler.jsonc', '/anything',
  '/themes/neutral/../hoops/theme.css', '/themes/neutral/%2e%2e/hoops/theme.css', '/themes/neutral/..%2fhoops/theme.css',
];

test('a stranger gets the same answer from every private address', async () => {
  const stranger = site.newBrowser();
  const front = await stranger.get('/');
  for (const path of PRIVATE) {
    const answer = await stranger.get(path);
    assert.equal(answer.status, 401, path);
    assert.equal(answer.body, front.body, path);
  }
});

test('nothing public hints at who uses the site', async () => {
  const stranger = site.newBrowser();
  for (const path of ['/', '/parent', '/styles/base.css', '/themes/neutral/theme.css', '/themes/neutral/words.json', '/styles/front.css']) {
    const answer = await stranger.get(path);
    assert.equal(answer.status, 200, path);
    assert.doesNotMatch(answer.body, /Alex|Riley|learner-|hoops|lightning|comeback|foul/i, path);
  }
});

test('each child sees only their own page and PDFs', async () => {
  assert.match((await alex.get('/')).body, /Alex/);
  assert.doesNotMatch((await alex.get('/')).body, /Riley|lightning/i);
  assert.equal((await alex.get('/pdf/test-1-report')).body, '%PDF report of learner-1');
  assert.equal((await riley.get('/pdf/test-1-report')).body, '%PDF report of learner-2');
  assert.equal((await riley.get('/pdf/only-learner-2')).status, 200);
  assert.equal((await alex.get('/pdf/only-learner-2')).status, 404);
});

test('a child cannot reach a sibling, an answer key or the parent view', async () => {
  for (const path of [
    '/family', '/family/learner-1', '/family/learner-2', '/family/learner-2/pdf/test-1-report', '/pdf/test-1-key',
    '/pdf/..%2F..%2F..%2Flearner-2%2Fpdf%2Fstudent%2Fonly-learner-2', '/pdf/../parent/test-1-key',
    '/themes/lightning/theme.css', '/themes/lightning/words.json',
  ]) {
    assert.equal((await alex.get(path)).status, 404, path);
  }
  for (const path of ['/family', '/family/learner-1', '/family/learner-1/pin', '/family/learner-2/sign-out']) {
    assert.equal((await alex.post(path, { pin: '918273' })).status, 404, path);
  }
  assert.equal((await alex.get('/themes/hoops/theme.css')).status, 200);
  assert.equal((await alex.get('/themes/hoops/badge.svg')).status, 200);
  assert.equal((await riley.get('/themes/hoops/badge.svg')).status, 404);
});

test('the parent sees every child, with answer keys', async () => {
  const family = (await site.parent.get('/family')).body;
  assert.match(family, /Alex/);
  assert.match(family, /Riley/);
  const page = (await site.parent.get('/family/learner-2')).body;
  assert.match(page, /\/family\/learner-2\/pdf\/test-1-key/);
  assert.equal((await site.parent.get('/family/learner-2/pdf/test-1-key')).body, '%PDF key of learner-2');
  assert.doesNotMatch((await alex.get('/')).body, /-key/);
});

test('another website cannot act as the signed-in parent', async () => {
  for (const origin of ['https://evil.test', 'null']) {
    const answer = await site.parent.post('/family/learner-1/pin', { pin: '918273' }, { Origin: origin });
    assert.equal(answer.status, 403);
  }
});

test('names are shown as text, never as code', async () => {
  await site.parent.post('/family/learner-2', { name: '<b>"R"</b>', course: '', theme: 'lightning' });
  const page = (await riley.get('/')).body;
  assert.match(page, /&#60;b&#62;&#34;R&#34;/);
  assert.doesNotMatch(page, /<b>/);
  await site.parent.post('/family/learner-2', { name: 'Riley', course: 'Pre-Algebra', theme: 'lightning' });
});

test('plain http is sent to https', async () => {
  // The local test server rewrites the Location header, so only the status is checked.
  assert.equal((await site.newBrowser().get('/', 'http://math.test')).status, 301);
});

test('an older term can be opened, and an unknown one shows the latest', async () => {
  const summary = JSON.parse(await (await site.records.get('learners/learner-1/summary/student.json')).text());
  const older = { ...summary.terms[0], id: '2026-spring', label: 'Spring 2026', results: [{ ...summary.terms[0].results[0], title: 'An old quiz' }] };
  await site.records.put('learners/learner-1/summary/student.json', JSON.stringify({ ...summary, terms: [...summary.terms, older] }));
  assert.doesNotMatch((await alex.get('/')).body, /An old quiz/);
  assert.match((await alex.get('/?term=2026-spring')).body, /An old quiz/);
  assert.doesNotMatch((await alex.get('/?term=2026-spring')).body, /is ready/);
  assert.match((await alex.get('/?term=nope')).body, /Practice 5 is ready/);
});

test('every answer tells browsers not to store or run anything, and only the front page can be found by search', async () => {
  for (const [browser, path] of [[alex, '/'], [alex, '/pdf/test-1-report'], [site.newBrowser(), '/'], [site.newBrowser(), '/family'], [alex, '/nothing']]) {
    const { headers } = await browser.get(path);
    assert.equal(headers.get('Cache-Control'), 'private, no-store', path);
    assert.match(headers.get('X-Robots-Tag'), browser !== alex && path === '/' ? /^all$/ : /noindex/);
    assert.match(headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  }
  assert.match((await alex.get('/')).headers.get('Content-Security-Policy'), /default-src 'none'/);
  assert.doesNotMatch((await alex.get('/')).body, /<script| style=/);
});

test('a child with no records yet still gets a page', async () => {
  await site.parent.post('/family', { name: 'Sam', course: '', theme: 'hoops' });
  await site.parent.post('/family/learner-3/pin', { pin: '604938' });
  const sam = await site.signedIn('604938');
  assert.match((await sam.get('/')).body, /No results yet/);
});

test('part of a public file can be asked for, which iPhones need for video', async () => {
  const stranger = site.newBrowser();
  const ask = (range) => stranger.get('/styles/front.css', undefined, { Range: range });
  const whole = (await stranger.get('/styles/front.css')).body;
  const size = whole.length;
  for (const [range, start, end] of [['bytes=0-1', 0, 1], ['bytes=10-', 10, size - 1], ['bytes=-5', size - 5, size - 1], ['bytes=5-999999', 5, size - 1]]) {
    const answer = await ask(range);
    assert.equal(answer.status, 206, range);
    assert.equal(answer.headers.get('Content-Range'), `bytes ${start}-${end}/${size}`);
    assert.equal(answer.body, whole.slice(start, end + 1));
  }
  assert.equal((await ask('bytes=999999-')).status, 416);
  assert.equal((await ask('nonsense')).body, whole);
});

test('at launch the site shows made-up records, and only through the signed-in pages', async () => {
  const launch = await startSite({ ownRecords: false });
  try {
    const child = await launch.signedIn('402817');
    assert.match((await child.get('/')).body, /Circles Full Practice/);
    assert.match((await child.get('/pdf/test-1-report')).body, /^%PDF/);
    assert.equal((await child.get('/pdf/practice-1-key')).status, 404);
    assert.equal((await launch.parent.get('/family/learner-1/pdf/practice-1-key')).status, 200);
    for (const path of ['summary/parent.json', 'pdf/parent/practice-1-key.pdf']) {
      assert.equal((await child.get(`/sample/learners/learner-1/${path}`)).status, 404, path);
      assert.equal((await launch.newBrowser().get(`/sample/learners/learner-1/${path}`)).status, 401, path);
    }
  } finally {
    await launch.close();
  }
});
