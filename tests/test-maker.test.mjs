import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

const example = async () => [JSON.parse(await read('example/record.json')), JSON.parse(await read('skills.json')), fileURLToPath(new URL('example/', folder))];

test('a graded record must explain every lost point', async () => {
  const [record, skills, pictures] = await example();
  assert.deepEqual(validate(record, skills, pictures), []);
  assert.equal(score(record).earned, 29);
  record.questions[1].lost = [];
  record.date = '2026-02-30';
  assert.match(validate(record, skills, pictures).join('\n'), /real date[\s\S]*0, but 4 were lost/);
});

test('a report needs words for the child and parents, in plain language, and pictures of the answers', async () => {
  const [record, skills, pictures] = await example();
  const [, second, third, fourth, fifth] = record.questions.map((q) => q.lost[0]);
  delete record.opening;
  record.parents.help = [];
  second.note = 'Two points were deducted.';
  third.fix = 'word '.repeat(56);
  delete fourth.work;
  fifth.work.image = '../page-2.png';
  assert.deepEqual(validate(record, skills, pictures), [
    'opening is missing',
    'parents.help needs one to three things to do',
    'question 2: note says "deducted". Use a word a child would use',
    'question 3: fix is 56 words. Keep it to 55',
    'question 4: add work, the picture of this answer, or null if no picture shows it',
    'question 5: work needs an image beside the record, and a box of [left, top, right, bottom] from 0 to 1',
  ]);
});

test('every example makes a report', async () => {
  for (const name of ['', 'fractions/', 'rational-expressions/']) {
    const work = await mkdtemp(path.join(tmpdir(), 'report-test-'));
    try {
      await cp(new URL(`example/${name}`, folder), work, { recursive: true });
      const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('report.mjs', folder)), path.join(work, 'record.json')], { encoding: 'utf8' });
      assert.equal(status, 0, stderr);
      assert.match(await readFile(path.join(work, 'report.pdf'), 'latin1'), /^%PDF/);
    } finally {
      await rm(work, { recursive: true });
    }
  }
});
