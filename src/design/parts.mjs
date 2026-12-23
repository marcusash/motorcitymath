// Shared page parts, as HTML strings for the server. The pages run no scripts and
// use no inline styles. Themes never add code: they supply theme.css, words.json and SVG files.

export const LOW = 80; // below this is the low-score zone
export const TOP = 93; // from here up is the A range

export const escape = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Status always follows the number people see, so round first.
const shown = (percent) => Math.round(percent * 10) / 10;
const isLow = (percent) => shown(percent) < LOW;

const shortDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const DOC = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M11.5 2H5a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 5 18h10a1.5 1.5 0 0 0 1.5-1.5V7zM11.5 2v5h5M7 11h6M7 14h4"/></svg>';
const SAVE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M10 2.5V12.5M5.5 8.5L10 13l4.5-4.5M3 14v2A1.5 1.5 0 0 0 4.5 17.5h11A1.5 1.5 0 0 0 17 16v-2"/></svg>';
const MARK = {
  teacher: '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 1.5L12.5 7 7 12.5 1.5 7z"/></svg>',
  practice: '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="7" cy="7" r="4.9"/></svg>',
};
const KIND = { teacher: 'Teacher test', practice: 'Practice' };

const kindLabel = (kind, plural = false) =>
  `<span class="kind">${MARK[kind]}${KIND[kind]}${plural && kind === 'teacher' ? 's' : ''}</span>`;
const bigPercent = (percent) => `${shown(percent)}<span class="pc">%</span>`;
const points = (n) => Math.round(n * 100) / 100;

function status(percent, words) {
  if (shown(percent) >= TOP) return ['a', 'A range'];
  return isLow(percent) ? ['w', words.lowZone] : ['b', 'B range'];
}

function total(kind, sum) {
  const some = sum && sum.count > 0;
  return `<div><div class="n disp">${some ? bigPercent(sum.percent) : '&ndash;'}</div>
    <div class="k">${kindLabel(kind, true)}</div>
    <div class="p">${some ? `${points(sum.earned)}/${points(sum.possible)} <span>points earned</span>` : 'None yet'}</div></div>`;
}

/**
 * The two choices every PDF gets: open it, or download it. main is the large size with words.
 * about says which test it belongs to, for screen readers. Download is the same address with ?download, which the server sends as a file to save.
 */
export function pdfPair(text, about, href, main = false) {
  return `<div class="pdf${main ? ' pdf-main' : ''}">
    <a class="open" href="${escape(href)}" aria-label="${escape(`${text}, ${about}`)}">${DOC}${escape(text)}</a>
    <a class="save" href="${escape(href)}?download" aria-label="${escape(`Download ${main ? 'the PDF' : text}, ${about}`)}">${SAVE}${main ? 'Download' : ''}</a></div>`;
}

function resultCard(result, words, pdfHref) {
  const [tone, label] = status(result.percent, words);
  const date = `${result.dateKind === 'reviewed' ? 'Reviewed ' : ''}${shortDate(result.date)}`;
  const pdfs = [['Report', result.reportPdf], ['Test', result.testPdf], ['Answer key', result.keyPdf]]
    .filter(([, id]) => id).map(([text, id]) => pdfPair(text, result.title, pdfHref(id)));
  return `<li class="card res ${isLow(result.percent) ? 'low' : ''}">
    <div class="plate"><div class="n disp">${bigPercent(result.percent)}</div><div class="p">${points(result.earned)}/${points(result.possible)}</div></div>
    <div class="body"><h3>${escape(result.title)}</h3><div class="facts">${kindLabel(result.kind)}<span>${date}</span></div>
    <div class="st ${tone}">${escape(label)}</div></div>
    <div class="pdfs">${pdfs.join('') || '<span class="none">No PDFs yet</span>'}</div></li>`;
}

/**
 * The theme's round badge with the learner's name in it, and a number under the name if the theme has one.
 * Without a badge picture it is just the name.
 */
function badge({ words, themePath, name, number }) {
  const CAP = 0.78; // height of a capital letter, as a share of the font size
  const GAP = 100; // between the name and the number
  const size = Math.max(130, Math.min(number ? 290 : 430, (number ? 1350 : 1560) / Math.max(1, name.length)));
  const lines = number ? [[name, size], [number, 250]] : [[name, size]];
  let y = 640 - (lines.reduce((sum, [, each]) => sum + each * CAP, 0) + (lines.length - 1) * GAP) / 2;
  const text = lines.map(([value, each]) => {
    const line = `<text x="640" y="${y + each * CAP}" font-size="${each}">${escape(value)}</text>`;
    y += each * CAP + GAP;
    return line;
  }).join('');
  return `<div class="badge">${words.badge ? `<img src="${escape(themePath)}/badge.svg" alt="">` : ''}
    <svg viewBox="0 0 1280 1280" aria-hidden="true">${text}</svg></div>`;
}

/** The top panel: name in the center badge, one total in each score block. On a phone, a theme without a badge puts its blocks side by side. */
function namePanel({ words, learner, totals, themePath }) {
  const { name, course } = learner;
  return `<div class="hero${words.badge ? '' : ' no-badge'}"><div class="half">${total('teacher', totals.teacher)}</div>
    <div class="center"><h1 aria-label="${escape(name)}">${badge({ words, themePath, name, number: words.number })}</h1>
      <div class="course">${escape(course)}</div></div>
    <div class="half">${total('practice', totals.practice)}</div></div>`;
}

/**
 * Up to three things to be proud of. The rules are the same in every theme, and each shows only once earned:
 * best teacher test, 3 or more newest results in a row at a B or better, and the biggest rise from a low
 * teacher test to a later one. results is oldest first. A theme turns the row on in words.json.
 */
export function honors(results) {
  const tests = results.filter((r) => r.kind === 'teacher').map((r) => ({ label: r.shortLabel, score: shown(r.percent) }));
  const earned = [];
  const best = tests.reduce((top, t) => (!top || t.score >= top.score ? t : top), null);
  if (best) earned.push(['Best test', `${best.score}%`, best.label]);
  const streak = results.length - 1 - results.findLastIndex((r) => isLow(r.percent));
  if (streak >= 3) earned.push(['Streak', `${streak} in a row`, 'B or better']);
  const rises = tests.flatMap((from, i) => (from.score < LOW ? tests.slice(i + 1).map((to) => ({ from, to, rise: shown(to.score - from.score) })) : []));
  const comeback = rises.reduce((top, r) => (r.rise > (top?.rise ?? 0) ? r : top), null);
  if (comeback) earned.push(['Comeback', `+${comeback.rise}`, `${comeback.from.label} to ${comeback.to.label}`]);
  return earned.length ? `<div class="card honors">${earned.map(([title, value, detail]) =>
    `<div><span>${title}</span><strong>${escape(value)}</strong><span>${escape(detail)}</span></div>`).join('')}</div>` : '';
}

/**
 * Header, content and footer, shared by every page.
 * name is the signed-in learner's, for themes that show the badge in the header.
 * tools and content are trusted HTML: escape anything you put in them.
 */
export function renderShell({ words, themePath, name = '', tools = '', content }) {
  return `<div class="site">
  <header class="top"><div class="topin">${words.headerBadge && name
    ? `<div class="emb emb-badge" aria-hidden="true">${badge({ words, themePath, name })}</div>` : `<img class="emb" src="${escape(themePath)}/emblem.svg" alt="">`}<div><div class="brand disp">${escape(words.site)}</div>${words.tagline ? `<div class="tag">${escape(words.tagline)}</div>` : ''}</div><div class="bar">${tools}</div></div></header>
  <main class="in">${content}
  ${words.footer ? `<div class="foot">${escape(words.footer)}</div>` : ''}</main></div>`;
}

/**
 * The signed-in page body.
 * learner: { name, course }   term: one entry of student.json terms[]
 * next: { title, detail, pdf } or null; detail and pdf may be missing
 * themePath: folder URL of the theme   pdfHref: turns a PDF id into a URL
 * tools, before, after: trusted HTML for the header and around the page content
 */
export function renderPage({ words, learner, term, next, themePath, pdfHref, tools = '', before = '', after = '' }) {
  const results = [...term.results].sort((a, b) => a.date.localeCompare(b.date));
  const content = `${before}
  ${namePanel({ words, learner, totals: term.totals, themePath })}
  ${next ? `<div class="card next"><div><h2>${escape(next.title)}</h2><p>${escape(next.detail)}</p></div>${next.pdf ? pdfPair('Open the PDF', next.title, pdfHref(next.pdf), true) : ''}</div>` : ''}
  ${words.honors ? honors(results) : ''}
  <div class="sh"><h2 class="disp">${escape(words.trendTitle)}</h2></div>
  ${results.length ? `<div class="card chartbox"><div class="legend">${kindLabel('teacher')}${kindLabel('practice')}</div>
    ${charts(results, words.lowZone)}</div>` : '<p class="card empty">Your chart starts with your first result.</p>'}
  <div class="sh"><h2 class="disp">${escape(words.resultsTitle)}</h2>${results.length ? `<span>${results.length} ${results.length === 1 ? 'result' : 'results'}, newest first</span>` : ''}</div>
  ${results.length ? `<ul class="list">${results.map((r) => resultCard(r, words, pdfHref)).reverse().join('')}</ul>` : '<p class="card empty">No results yet.</p>'}
  ${after}`;
  return renderShell({ words, themePath, name: learner.name, tools, content });
}

const SIZES = [
  { name: 'narrow', width: 310, limit: 6 },
  { name: 'medium', width: 436, limit: 8 },
  { name: 'wide', width: 640, limit: 10 },
];

/** Every size of the chart. base.css shows the one that fits. */
export function charts(all, zoneName) {
  return SIZES.map(({ name, width, limit }) => {
    const results = all.slice(-limit);
    const note = [
      all.length > limit ? `Last ${limit} of ${all.length} results` : '',
      results.some((r) => r.dateKind === 'reviewed') ? '* date reviewed, not date taken' : '',
    ].filter(Boolean).join('. ');
    return `<div class="plot plot-${name}">${chart(results, zoneName, width)}</div>${note ? `<p class="note note-${name}">${note}</p>` : ''}`;
  }).join('');
}

function chart(results, zoneName, width) {
  const left = 22, zoneTop = 138, zoneBottom = 214, count = results.length;
  const x = (i) => (count === 1 ? (left + width) / 2 : left + 26 + (i * (width - left - 52)) / (count - 1));
  // Above the zone the scale is even. Inside it, scores are squeezed to fit.
  const y = (p) => (p >= LOW ? 18 + ((100 - Math.min(100, p)) / (100 - LOW)) * 120 : zoneTop + 13 + Math.min(1, (LOW - p) / (LOW - 30)) * 24);
  const values = results.map((r) => shown(r.percent));
  const low = (p) => (p < LOW ? ' low' : '');
  const lines = values.slice(1).map((p, i) => {
    const [x1, y1, x2, y2] = [x(i), y(values[i]), x(i + 1), y(p)], mid = (x1 + x2) / 2;
    return `<path class="line${low(p)}" d="M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}"/>`;
  });
  const marks = results.map((r, i) => {
    const p = values[i], cx = x(i), cy = y(p);
    const shape = r.kind === 'teacher'
      ? `<rect class="mark${low(p)}" x="${cx - 5}" y="${cy - 5}" width="10" height="10" transform="rotate(45 ${cx} ${cy})"/>`
      : `<circle class="mark${low(p)}" cx="${cx}" cy="${cy}" r="5.5"/>`;
    return `${shape}<text class="value${low(p)}" x="${cx}" y="${p < LOW ? cy + 21 : cy - 12}">${p}%</text>
      <text x="${cx}" y="235">${escape(r.shortLabel)}</text>
      <text class="when" x="${cx}" y="253">${shortDate(r.date)}${r.dateKind === 'reviewed' ? '*' : ''}</text>`;
  });
  const spoken = results.map((r, i) => `${r.shortLabel} ${values[i]}%`).join(', ');
  return `<div class="low-zone"></div><svg class="chart" viewBox="0 0 ${width} 262" role="img" aria-label="${escape(`Scores, oldest first: ${spoken}. Scores below ${LOW}% are in ${zoneName}.`)}">
    <text class="zone-name" x="${left + 10}" y="${zoneBottom - 8}">${escape(zoneName)}</text>
    <path class="grid" d="M${left} ${y(TOP)}H${width}"/><text class="letter" x="2" y="${y(TOP) + 5}">A</text>
    <path class="grid" d="M${left} ${y(LOW)}H${width}"/><text class="letter" x="2" y="${y(LOW) + 5}">B</text>
    ${lines.join('')}${marks.join('')}</svg>`;
}
