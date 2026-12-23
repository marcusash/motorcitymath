import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const skill = await read('.agents/skills/math-tests/SKILL.md');

// Codex reads .agents/skills and Claude Code reads .claude/skills. A link between them can break on Windows.
test('both copies of the math-tests skill are the same', async () => {
  assert.equal(await read('.claude/skills/math-tests/SKILL.md'), skill, 'copy .agents/skills/math-tests/SKILL.md over the one in .claude/skills');
});

test('the skill has the name and description every assistant needs, and its files exist', async () => {
  const [, head] = skill.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  assert.match(head, /^name: math-tests\r?$/m);
  assert.ok(head.match(/^description: (.+)$/m)[1].length <= 1024);
  for (const [path] of skill.matchAll(/test-maker\/[\w./-]*\w/g)) await access(new URL(path, root));
});
