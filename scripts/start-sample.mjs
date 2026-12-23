// Runs the site on this computer with two made-up children. Run: npm start
import { spawn } from 'node:child_process';
import { access, copyFile, readFile, rm } from 'node:fs/promises';

const ORIGIN = 'http://localhost:8787';
const CHILDREN = [
  { name: 'Alex', course: 'Geometry', theme: 'hoops', pin: '402817' },
  { name: 'Riley', course: 'Pre-Algebra', theme: 'lightning', pin: '739164' },
];
let cookie = '';

process.chdir(new URL('..', import.meta.url).pathname);
await access('.dev.vars').catch(() => copyFile('.dev.vars.example', '.dev.vars'));
const password = (await readFile('.dev.vars', 'utf8')).match(/^PARENT_PASSWORD=(.+)$/m)[1];

// Start from nothing each time, so the sample is always the same.
await rm('.wrangler/state', { recursive: true, force: true });

const server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', '8787', '--host', 'localhost:8787'], { stdio: ['ignore', 'ignore', 'inherit'] });
server.on('exit', (code) => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
while (!await fetch(ORIGIN).then((r) => r.ok, () => false)) await new Promise((done) => setTimeout(done, 300));

const signedIn = await post('/parent', { password });
cookie = signedIn.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ');
for (const [i, { pin, ...profile }] of CHILDREN.entries()) {
  await post('/family', profile);
  await post(`/family/learner-${i + 1}/pin`, { pin });
}
console.log(`\nOpen ${ORIGIN}\n`);
for (const { name, pin } of CHILDREN) console.log(`${name}'s PIN: ${pin}`);
console.log(`Parent password: ${password}\n\nPress Ctrl+C to stop.`);

async function post(path, fields) {
  const response = await fetch(ORIGIN + path, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
    headers: { Origin: ORIGIN, Cookie: cookie },
  });
  if (response.status !== 303) throw new Error(`${path} answered ${response.status}`);
  return response;
}
