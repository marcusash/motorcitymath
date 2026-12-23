import { hmac, randomToken, sha256 } from './crypto.mjs';
import * as pages from './pages.mjs';
import { pdfName, readPdf, readSummary } from './records.mjs';
import { loadTheme, THEMES } from './themes.mjs';

export { Gate } from './gate.mjs';

const SESSION = '__Host-session';
const DEVICE = '__Host-device';
const PUBLIC_FILES = /^\/(styles|themes\/neutral)\/[\w./-]+$/;
const THEME_FILE = /^\/themes\/([a-z]+)\/[\w./-]+$/;
const LEARNER_PATH = /^\/family\/(learner-\d+)(?:\/(pin|sign-out|pdf)(?:\/([^/]+))?)?$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
      url.protocol = 'https:';
      return Response.redirect(url.href, 301);
    }
    if (url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.href, 301);
    }
    try {
      return secure(await route(request, env, url));
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      return secure(page(pages.message(await loadTheme(env, 'neutral'), error.message), error.status));
    }
  },
};

class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function route(request, env, url) {
  const { pathname } = url;
  const isPost = request.method === 'POST';
  if (!isPost && request.method !== 'GET' && request.method !== 'HEAD') throw new Problem(405, 'That is not possible here.');
  if (isPost && request.headers.get('Origin') !== url.origin) throw new Problem(403, 'Please go back and try again.');

  const gate = env.GATE.get(env.GATE.idFromName('gate'));
  const cookies = readCookies(request);

  if (!isPost && PUBLIC_FILES.test(pathname)) return file(request, env, 'public, max-age=300');
  if (isPost && pathname === '/sign-in') return signIn(request, env, gate, cookies, 'student');
  if (isPost && pathname === '/parent') return signIn(request, env, gate, cookies, 'parent');

  const user = cookies[SESSION] ? await gate.whoIs(await sha256(cookies[SESSION])) : null;
  if (isPost && pathname === '/sign-out') {
    if (cookies[SESSION]) await gate.signOut(await sha256(cookies[SESSION]));
    return redirect('/', [cookie(SESSION, '', 0)]);
  }
  if (!isPost && pathname === '/parent') {
    return user?.role === 'parent' ? redirect('/family') : page(pages.parentSignIn(await loadTheme(env, 'neutral')));
  }
  if (!user) {
    // Every other address gives the same answer, so a stranger cannot tell what exists.
    const answer = page(pages.publicPage(await loadTheme(env, 'neutral')), pathname === '/' ? 200 : 401);
    // Only the front page is meant to be found by search engines.
    if (pathname === '/') answer.headers.set('X-Robots-Tag', 'all');
    return answer;
  }
  return user.role === 'parent'
    ? parentRoute(request, env, gate, url, isPost)
    : studentRoute(request, env, user.learner, url, isPost);
}

async function signIn(request, env, gate, cookies, role) {
  if (!(env.PARENT_PASSWORD?.length >= 12)) {
    throw new Problem(503, 'Sign-in is not set up yet.');
  }
  const form = await readForm(request);
  const pinKey = await gate.pinKey();
  const session = randomToken();
  const device = randomToken();
  const shared = {
    device: cookies[DEVICE] ? await sha256(cookies[DEVICE]) : null,
    newSession: await sha256(session),
    newDevice: await sha256(device),
  };
  const { status } = role === 'student'
    ? await gate.signInStudent({ ...shared, pin: await hmac(pinKey, form.get('pin') ?? '') })
    : await gate.signInParent({
      ...shared,
      password: await hmac(pinKey, form.get('password') ?? ''),
      expected: await hmac(pinKey, env.PARENT_PASSWORD),
    });

  if (status === 'ok') {
    return redirect(role === 'student' ? '/' : '/family', [
      cookie(SESSION, session, role === 'student' ? 30 * 86400 : 12 * 3600),
      cookie(DEVICE, device, 365 * 86400),
    ]);
  }
  const neutral = await loadTheme(env, 'neutral');
  const view = role === 'student' ? pages.publicPage : pages.parentSignIn;
  return page(view(neutral, status), status === 'locked' ? 429 : 401);
}

async function studentRoute(request, env, learner, url, isPost) {
  const { pathname } = url;
  if (isPost) throw new Problem(404, 'There is nothing here.');
  if (pathname === '/') {
    const [theme, summary] = await Promise.all([loadTheme(env, learner.theme), readSummary(env, learner.id, 'student')]);
    return page(pages.home(theme, learner, summary, url.searchParams.get('term')));
  }
  // A child can load only their own theme, so the address cannot reveal a sibling's.
  if (pathname.match(THEME_FILE)?.[1] === learner.theme) return file(request, env, 'private, no-cache');
  const pdfId = pathname.match(/^\/pdf\/([^/]+)$/)?.[1];
  if (pdfId) return pdf(env, url, learner.id, pdfId, 'student');
  throw new Problem(404, 'There is nothing here.');
}

async function parentRoute(request, env, gate, url, isPost) {
  const { pathname } = url;
  if (!isPost && pathname === '/') return redirect('/family');
  if (pathname === '/family') {
    if (isPost) return redirect(`/family/${await gate.addLearner(readProfile(await readForm(request)))}`);
    const [theme, learners, wrongTries] = await Promise.all([
      loadTheme(env, 'neutral'), gate.learners(), gate.wrongTriesThisWeek()]);
    return page(pages.family(theme, learners, wrongTries));
  }

  const [, id, action, pdfId] = pathname.match(LEARNER_PATH) ?? [];
  const learner = id && await gate.learner(id);
  if (!learner) throw new Problem(404, 'There is nothing here.');

  if (!isPost && action === 'pdf' && pdfId) return pdf(env, url, id, pdfId, 'parent');
  if (!isPost && !action) return learnerPage(env, gate, learner, { termId: url.searchParams.get('term') });
  if (isPost && !action) {
    await gate.updateLearner(id, readProfile(await readForm(request)));
    return redirect(`/family/${id}`);
  }
  if (isPost && action === 'sign-out' && !pdfId) {
    await gate.signOutEverywhere(id);
    return redirect(`/family/${id}`);
  }
  if (isPost && action === 'pin' && !pdfId) {
    const pin = (await readForm(request)).get('pin') ?? '';
    if (!/^\d{6}$/.test(pin)) return learnerPage(env, gate, learner, { problem: 'A PIN is exactly 6 digits.' });
    if (isEasyPin(pin)) return learnerPage(env, gate, learner, { problem: 'That PIN is too easy to guess. Please pick another.' });
    if (!await gate.setPin(id, await hmac(await gate.pinKey(), pin))) {
      return learnerPage(env, gate, learner, { problem: 'Please pick a different PIN.' });
    }
    return redirect(`/family/${id}`);
  }
  throw new Problem(404, 'There is nothing here.');
}

async function learnerPage(env, gate, learner, { termId, problem } = {}) {
  // parent.json is student.json plus what only the parent sees, such as answer keys.
  const [theme, learners, summary] = await Promise.all([
    loadTheme(env, 'neutral'), gate.learners(), readSummary(env, learner.id, 'parent')]);
  return page(pages.learner(theme, learner, learners, summary, termId, problem), problem ? 422 : 200);
}

function readProfile(form) {
  const text = (name) => (form.get(name) ?? '').trim();
  const profile = { name: text('name'), course: text('course'), theme: text('theme') };
  if (!profile.name || profile.name.length > 30 || profile.course.length > 60 || !Object.hasOwn(THEMES, profile.theme)) {
    throw new Problem(422, 'Please go back and check the name, course and theme.');
  }
  return profile;
}

/** All one digit, or a straight run such as 123456 or 987654. */
function isEasyPin(pin) {
  const steps = new Set([...pin].slice(1).map((digit, i) => Number(digit) - Number(pin[i])));
  return steps.size === 1 && [0, 1, -1].includes([...steps][0]);
}

async function readForm(request) {
  const body = await request.text();
  if (body.length > 2000) throw new Problem(413, 'That was too long.');
  return new URLSearchParams(body);
}

function readCookies(request) {
  const pairs = (request.headers.get('Cookie') ?? '').split('; ').map((pair) => pair.split('='));
  return Object.fromEntries(pairs.filter(([, value]) => /^[0-9a-f]{64}$/.test(value)));
}

const cookie = (name, value, maxAge) =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;

function redirect(location, cookies = []) {
  const response = new Response(null, { status: 303, headers: { Location: location } });
  for (const value of cookies) response.headers.append('Set-Cookie', value);
  return response;
}

function page(content, status = 200) {
  return new Response(String(content), { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function file(request, env, cacheControl) {
  const found = await env.ASSETS.fetch(request);
  if (!found.ok && found.status !== 304) throw new Problem(404, 'There is nothing here.');
  const response = new Response(found.body, found);
  response.headers.set('Cache-Control', cacheControl);
  return found.status === 200 ? part(request, response) : response;
}

/** Sends only the bytes asked for. iPhones will not play a video without this. */
async function part(request, response) {
  response.headers.set('Accept-Ranges', 'bytes');
  const [, from, to] = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (request.method !== 'GET' || (!from && !to)) return response;
  const bytes = await response.arrayBuffer();
  const size = bytes.byteLength;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  const { headers } = response;
  if (start > end) {
    headers.delete('Content-Length');
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}

/** Opens a PDF in the browser, or saves it when the address ends in ?download. */
async function pdf(env, url, learnerId, pdfId, audience) {
  const [object, summary] = await Promise.all([
    readPdf(env, learnerId, pdfId, audience), readSummary(env, learnerId, audience)]);
  if (!object) throw new Problem(404, 'That PDF is not here.');
  const name = pdfName(summary, pdfId);
  // Older browsers read the plain name. Others read the second one, which keeps accents and symbols.
  const plain = name.replace(/[^ -~]/g, '_');
  const full = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(object.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition':
        `${url.searchParams.has('download') ? 'attachment' : 'inline'}; filename="${plain}"; filename*=UTF-8''${full}`,
    },
  });
}

/** Added to every answer. Pages run no scripts, so the browser is told to refuse any. */
function secure(original) {
  const response = new Response(original.body, original);
  const { headers } = response;
  const isPdf = headers.get('Content-Type') === 'application/pdf';
  headers.set('Content-Security-Policy', isPdf
    ? "frame-ancestors 'none'"
    : "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; media-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  headers.set('X-Content-Type-Options', 'nosniff');
  if (!headers.has('X-Robots-Tag')) headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Referrer-Policy', 'same-origin');
  headers.set('Strict-Transport-Security', 'max-age=31536000');
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'private, no-store');
  return response;
}
