import { readFile } from 'node:fs/promises';
import { createTestHarness } from 'wrangler';

export const PASSWORD = 'made-up-parent-password';
const ORIGIN = 'http://localhost';

/**
 * Starts the real site on this computer, with made-up children and records.
 * ownRecords: false leaves the records Worker out, as at launch.
 */
export async function startSite({ ownRecords = true } = {}) {
  const harness = createTestHarness({
    root: new URL('..', import.meta.url).pathname,
    workers: [{
      configPath: './wrangler.jsonc',
      secrets: { PARENT_PASSWORD: PASSWORD },
      ...(ownRecords && { bindingOverrides: { RECORDS: 'test-records' } }),
    }, ...(ownRecords ? [{
      config: {
        name: 'test-records', main: './tests/records-worker.mjs', compatibility_date: '2026-12-01',
        r2_buckets: [{ binding: 'FILES', bucket_name: 'test-records' }],
      },
    }] : [])],
  });
  await harness.listen();
  const worker = harness.getWorker();
  const RECORDS = ownRecords && (await harness.getWorker('test-records').getEnv()).FILES;
  for (const id of ownRecords ? ['learner-1', 'learner-2'] : []) {
    for (const name of ['student', 'parent']) {
      await RECORDS.put(`learners/${id}/summary/${name}.json`, await readFile(new URL(`../site/sample/learners/${id}/summary/${name}.json`, import.meta.url)));
    }
    await RECORDS.put(`learners/${id}/pdf/student/test-1-report.pdf`, `%PDF report of ${id}`);
    await RECORDS.put(`learners/${id}/pdf/parent/test-1-key.pdf`, `%PDF key of ${id}`);
  }
  if (ownRecords) await RECORDS.put('learners/learner-2/pdf/student/only-learner-2.pdf', '%PDF private to learner-2');

  const parent = browser(harness);
  await parent.post('/parent', { password: PASSWORD });
  await parent.post('/family', { name: 'Alex', course: 'Geometry', theme: 'hoops' });
  await parent.post('/family', { name: 'Riley', course: 'Pre-Algebra', theme: 'lightning' });
  await parent.post('/family/learner-1/pin', { pin: '402817' });
  await parent.post('/family/learner-2/pin', { pin: '739164' });

  return {
    parent,
    records: RECORDS,
    newBrowser: () => browser(harness),
    async signedIn(pin) {
      const child = browser(harness);
      await child.post('/sign-in', { pin });
      return child;
    },
    /** Moves every recorded wrong try, session and device into the past. */
    async passTime(ms) {
      const sql = await worker.getDurableObjectStorage('GATE', { name: 'gate' });
      await sql.exec('UPDATE wrong_tries SET at = at - ?', ms);
      await sql.exec('UPDATE sessions SET expires = expires - ?', ms);
      await sql.exec('UPDATE devices SET expires = expires - ?', ms);
    },
    async rows(query) {
      return (await worker.getDurableObjectStorage('GATE', { name: 'gate' })).exec(query);
    },
    close: () => harness.close(),
  };
}

/** Behaves like one browser: it keeps cookies and does not follow redirects. */
function browser(harness) {
  const cookies = new Map();
  async function send(path, init = {}, origin = ORIGIN) {
    const response = await harness.fetch(origin + path, {
      redirect: 'manual', ...init,
      headers: { Cookie: [...cookies].map((pair) => pair.join('=')).join('; '), ...init.headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const [, name, value] = line.match(/^([^=]+)=([^;]*)/);
      if (value) cookies.set(name, value); else cookies.delete(name);
    }
    return { status: response.status, headers: response.headers, body: await response.text() };
  }
  return {
    cookies,
    get: (path, origin, headers) => send(path, { headers }, origin),
    post: (path, fields = {}, headers = {}) => send(path, {
      method: 'POST', body: new URLSearchParams(fields).toString(),
      headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    }),
  };
}
