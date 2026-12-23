import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { PASSWORD, startSite } from './site.mjs';

const MINUTES = 60_000;
let site;
beforeEach(async () => { site = await startSite(); });
afterEach(() => site.close());

async function guess(browser, times, path = '/sign-in', fields = { pin: '555001' }) {
  let last;
  for (let i = 0; i < times; i++) last = await browser.post(path, fields);
  return last;
}

test('a child signs in, stays signed in and signs out', async () => {
  const child = site.newBrowser();
  const answer = await child.post('/sign-in', { pin: '402817' });
  assert.equal(answer.status, 303);
  for (const line of answer.headers.getSetCookie()) {
    assert.match(line, /^__Host-.*Path=\/;.*Secure; HttpOnly; SameSite=Lax$/);
  }
  assert.match((await child.get('/')).body, /Alex/);
  const copied = new Map(child.cookies);
  await child.post('/sign-out');
  assert.doesNotMatch((await child.get('/')).body, /Alex/);
  // The old session is gone on the server, not only from the browser.
  for (const [name, value] of copied) child.cookies.set(name, value);
  assert.doesNotMatch((await child.get('/')).body, /Alex/);
});

test('sessions end after 30 days for a child and 12 hours for the parent', async () => {
  const child = await site.signedIn('402817');
  await site.passTime(13 * 60 * MINUTES);
  assert.equal((await site.parent.get('/family')).status, 401);
  assert.match((await child.get('/')).body, /Alex/);
  await site.passTime(30 * 24 * 60 * MINUTES);
  assert.doesNotMatch((await child.get('/')).body, /Alex/);
});

test('five wrong tries pause sign-in for 15 minutes, even with the right PIN', async () => {
  const stranger = site.newBrowser();
  assert.equal((await guess(stranger, 4)).status, 401);
  assert.equal((await guess(stranger, 1)).status, 429);
  assert.equal((await site.newBrowser().post('/sign-in', { pin: '402817' })).status, 429);
  await site.passTime(16 * MINUTES);
  assert.equal((await stranger.post('/sign-in', { pin: '402817' })).status, 303);
});

test('twenty wrong tries pause sign-in for the day', async () => {
  const stranger = site.newBrowser();
  for (let round = 0; round < 4; round++) {
    await guess(stranger, 5);
    await site.passTime(16 * MINUTES);
  }
  assert.equal((await stranger.post('/sign-in', { pin: '402817' })).status, 429);
  await site.passTime(24 * 60 * MINUTES);
  assert.equal((await stranger.post('/sign-in', { pin: '402817' })).status, 303);
});

test('guesses sent at the same moment do not get past the limit', async () => {
  const answers = await Promise.all(Array.from({ length: 30 }, (_, i) =>
    site.newBrowser().post('/sign-in', { pin: String(600000 + i) })));
  assert.equal(answers.filter(({ status }) => status === 401).length, 4);
  assert.equal((await site.rows('SELECT COUNT(*) AS n FROM wrong_tries'))[0].n, 5);
});

test('a stranger cannot lock out a device that has signed in before', async () => {
  const child = await site.signedIn('402817');
  await child.post('/sign-out');
  await guess(site.newBrowser(), 5);
  assert.equal((await child.post('/sign-in', { pin: '402817' })).status, 303);
});

test('a child cannot get extra guesses by signing in again', async () => {
  for (let i = 0; i < 5; i++) await guess(await site.signedIn('402817'), 1);
  assert.equal((await guess(await site.signedIn('402817'), 1)).status, 429);
});

test('the parent password has its own limit and a PIN does not work there', async () => {
  const stranger = site.newBrowser();
  assert.equal((await guess(stranger, 5, '/parent', { password: '402817' })).status, 429);
  assert.equal((await stranger.post('/parent', { password: PASSWORD })).status, 429);
  assert.equal((await stranger.post('/sign-in', { pin: '402817' })).status, 303);
});

test('PINs are never stored as written', async () => {
  const rows = JSON.stringify(await site.rows('SELECT * FROM learners'));
  assert.doesNotMatch(rows, /402817|739164/);
});

test('changing a PIN signs that child out everywhere and leaves the other alone', async () => {
  const [alex, riley] = [await site.signedIn('402817'), await site.signedIn('739164')];
  await site.parent.post('/family/learner-1/pin', { pin: '281946' });
  assert.doesNotMatch((await alex.get('/')).body, /Alex/);
  assert.match((await riley.get('/')).body, /Riley/);
  assert.equal((await alex.post('/sign-in', { pin: '402817' })).status, 401);
  assert.equal((await alex.post('/sign-in', { pin: '281946' })).status, 303);
});

test('weak, malformed and already used PINs are refused', async () => {
  for (const pin of ['111111', '123456', '987654', '12345', '1234567', 'abcdef', '739164']) {
    assert.equal((await site.parent.post('/family/learner-1/pin', { pin })).status, 422, pin);
  }
  assert.equal((await site.newBrowser().post('/sign-in', { pin: '402817' })).status, 303);
});
