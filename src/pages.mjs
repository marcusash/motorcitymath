import { renderPage, renderShell } from './design/parts.mjs';
import { html, trusted } from './html.mjs';
import { THEMES } from './themes.mjs';

const LOCKED = 'Too many wrong tries. Please wait 15 minutes, then try again.';
const NO_RESULTS = { results: [], totals: {} };
const SIGN_OUT = html`<form method="post" action="/sign-out"><button class="plain">Sign out</button></form>`;

const page = (theme, body, head) => html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${theme.words.site}</title>
<link rel="stylesheet" href="/styles/base.css"><link rel="stylesheet" href="${theme.path}/theme.css">${head}</head>
<body>${trusted(body)}</body></html>`;

const plainPage = (theme, content, { tagline = 'Private math practice', footer = theme.words.footer, tools = '', head } = {}) => page(theme, renderShell({
  words: { ...theme.words, tagline, footer }, themePath: theme.path, tools: String(tools), content: String(content),
}), head);

const problemNote = (text) => text && html`<p class="message" role="alert">${text}</p>`;

// The link shows once this holds the address of a public repository.
const CODE_URL = null;
// Set to true once site/styles/front/ holds tour.mp4, tour.webp and tour.vtt.
const HAS_VIDEO = false;
const ABOUT = 'Practice tests, graded work and progress in one place, made by a dad for his kids.';

/** Anyone can see this page, so it never names a child, a school or a real score. */
export function publicPage(theme, status) {
  return plainPage(theme, html`<div class="front">
<div class="intro"><h1 class="disp">Math practice, made with love by Dad</h1><p class="lead">${ABOUT}</p></div>
<form class="card panel" method="post" action="/sign-in"><h2 class="disp">Sign in</h2>
${problemNote({ wrong: 'That PIN didn’t match. Try again.', locked: LOCKED }[status])}
<label class="field"><span>PIN</span><input class="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" title="6 digits" maxlength="6" autocomplete="off" required ${status === 'wrong' && 'aria-invalid=true'}></label>
<button class="btn">Sign in</button>
<p class="small">PINs are only for my kids. <a class="plain" href="/parent">Parent sign-in</a></p></form></div>

<section class="story">
<p>One of my kids wanted help studying for math. I love math, and I love my kids, so I built this. I believe that success in math, or anything, is about getting reps.</p>
${HAS_VIDEO && html`<video controls playsinline preload="none" width="1920" height="1080" poster="/styles/front/tour.webp" aria-label="A short tour of the site and its code">
<source src="/styles/front/tour.mp4" type="video/mp4"><track kind="captions" src="/styles/front/tour.vtt" srclang="en" label="English" default></video>`}
${CODE_URL && html`<p><a class="btn" href="${CODE_URL}">Get the code on GitHub</a></p>`}</section>`,
  { tagline: 'For my kids, and maybe yours', footer: 'Made with love by Dad', head: html`<link rel="stylesheet" href="/styles/front.css"><meta name="description" content="${ABOUT}">
<meta property="og:title" content="Motor City Math"><meta property="og:description" content="${ABOUT}">` });
}

export function parentSignIn(theme, status) {
  return plainPage(theme, html`<form class="card panel" method="post" action="/parent"><h1 class="disp">Parent sign-in</h1>
${problemNote({ wrong: 'That password didn’t match. Try again.', locked: LOCKED }[status])}
<label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required ${status === 'wrong' && 'aria-invalid=true'}></label>
<button class="btn">Sign in</button></form>
<p class="links"><a class="plain" href="/">Back</a></p>`);
}

export function message(theme, text) {
  return plainPage(theme, html`<section class="card panel"><h1 class="disp">${text}</h1>
<p class="links"><a class="plain" href="/">Go to the front page</a></p></section>`);
}

export function home(theme, learner, summary, termId) {
  return page(theme, results(theme, learner, summary, termId, '/', '/pdf', { tools: String(SIGN_OUT) }));
}

/** The page a child sees. The parent sees the same one, with more around it. */
function results(theme, learner, summary, termId, here, pdfBase, around) {
  const terms = summary?.terms ?? [];
  const term = terms.find(({ id }) => id === termId) ?? terms[0] ?? NO_RESULTS;
  const isLatest = term === (terms[0] ?? NO_RESULTS);
  const termLinks = terms.length > 1 && html`<nav class="links" aria-label="Terms">${terms.map(({ id, label }) =>
    html`<a class="plain" href="${here}?term=${encodeURIComponent(id)}" ${id === term.id && 'aria-current=page'}>${label}</a>`)}</nav>`;
  return renderPage({
    words: theme.words, themePath: theme.path, term,
    learner: { name: learner.name, course: term.course || learner.course },
    next: isLatest ? summary?.upNext : null,
    pdfHref: (id) => `${pdfBase}/${id}`,
    ...around, before: String(html`${around.before && trusted(around.before)}${termLinks}`),
  });
}

export function family(theme, learners, wrongTries) {
  return plainPage(theme, html`<h1 class="disp">Family</h1>
<div class="panels">${learners.map((learner) => html`<section class="card panel"><h2 class="disp">${learner.name}</h2>
<p>${learner.course}</p><p>${learner.hasPin ? `Last sign-in: ${lastSignIn(learner)}` : 'No PIN yet'}</p>
<a class="btn" href="/family/${learner.id}">Open</a></section>`)}
<form class="card panel" method="post" action="/family"><h2 class="disp">Add a child</h2>${profileFields()}<button class="btn">Add</button></form></div>
<p>Wrong sign-in tries in the last 7 days: ${wrongTries}</p>`, { tagline: 'Parent view', tools: SIGN_OUT });
}

export function learner(theme, person, learners, summary, termId, problem) {
  const here = `/family/${person.id}`;
  const before = html`<nav class="links" aria-label="Children"><a class="plain" href="/family">Family</a>
${learners.map((one) => html`<a class="plain" href="/family/${one.id}" ${one.id === person.id && 'aria-current=page'}>${one.name}</a>`)}</nav>
${problemNote(problem)}`;
  const after = html`<div class="sh"><h2 class="disp">Settings</h2></div>
<div class="panels"><section class="card panel"><form method="post" action="${here}/pin">
<label class="field"><span>${person.hasPin ? 'New PIN' : 'PIN'}, 6 digits</span><input class="pin" name="pin" inputmode="numeric" pattern="[0-9]{6}" title="6 digits" maxlength="6" autocomplete="off" required></label>
<button class="btn">${person.hasPin ? 'Change the PIN' : 'Set the PIN'}</button></form>
<p>Changing the PIN also signs out every device.</p>
<form method="post" action="${here}/sign-out"><button class="plain">Sign out every device</button></form></section>
<form class="card panel" method="post" action="${here}">${profileFields(person)}<button class="btn">Save</button>
<p>Records folder: ${person.id}</p></form></div>`;
  return page(theme, results(theme, person, summary, termId, here, `${here}/pdf`,
    { tools: String(SIGN_OUT), before: String(before), after: String(after) }));
}

const profileFields = (person) => html`
<label class="field"><span>Name</span><input name="name" maxlength="30" value="${person?.name}" autocomplete="off" required></label>
<label class="field"><span>Course</span><input name="course" maxlength="60" value="${person?.course}" autocomplete="off"></label>
<label class="field"><span>Theme</span><select name="theme">${Object.entries(THEMES).map(([id, name]) =>
    html`<option value="${id}" ${person?.theme === id && 'selected'}>${name}</option>`)}</select></label>`;

const lastSignIn = ({ lastSignIn: at }) => (at
  ? new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  : 'never');
