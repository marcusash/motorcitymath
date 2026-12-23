import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { score, validate } from '../test-maker/record.mjs';

const folder = new URL('../test-maker/', import.meta.url);
const read = (file) => readFile(new URL(file, folder), 'utf8');

/** Runs the real command on a changed copy of the example, up to where it refuses. */
async function refusal(change) {
  const work = await mkdtemp(path.join(tmpdir(), 'test-maker-'));
  try {
    const file = path.join(work, 'test.md');
    await writeFile(file, change(await read('example/test.md')));
    const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('make.mjs', folder)), 'final', file], { encoding: 'utf8' });
    assert.equal(status, 1);
    return stderr;
  } finally {
    await rm(work, { recursive: true });
  }
}

test('a test is not made until its questions are approved', async () => {
  const answer = await refusal((text) => text);
  assert.match(answer, /approved: YYYY-MM-DD [0-9a-f]{6}/);
  assert.equal(answer.trim().split('\n').length, 2, 'the example has no other problem');
});

test('changing a question cancels the approval', async () => {
  const code = (await refusal((text) => text)).match(/DD ([0-9a-f]{6})/)[1];
  const approved = (text) => text.replace('---\n', `---\napproved: 2026-11-10 ${code}\n`);
  assert.match(await refusal((text) => approved(text).replace('6 and 8', '9 and 12')), /changed after they were approved/);
});

test('mistakes in the file stop the build', async () => {
  assert.match(await refusal((text) => text.replace('points: 46', 'points: 45')), /Points add to 46, file says 45/);
  assert.match(await refusal((text) => text.replace('The legs are 6 and 8.', 'The legs are x^2 and 8.')), /math typed as plain text/);
  assert.match(await refusal((text) => text.replace('| scale-factor |', '| nope |')), /not in skills\.json/);
});

test('a graded record must explain every lost point', async () => {
  const [record, skills] = [JSON.parse(await read('example/record.json')), JSON.parse(await read('skills.json'))];
  assert.deepEqual(validate(record, skills), []);
  assert.equal(score(record).earned, 29);
  record.questions[1].lost = [];
  record.date = '2026-02-30';
  assert.match(validate(record, skills).join('\n'), /real date[\s\S]*0, but 4 were lost/);
});
