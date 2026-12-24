// Checks the record of a graded test before its report is made.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const KINDS = ['teacher', 'practice', 'study-guide'];
export const LOST = {
  concept: 'Idea to review', slip: 'Small mistake', incomplete: 'Part of the answer missing',
  blank: 'No readable answer', unknown: 'Reason not shown',
};
const PICTURE = /\.(png|jpe?g)$/i;
// Grader words that mean nothing to a child or a parent. The math-tests skill describes the voice to use.
const JARGON = /\b(award(ed|s)?|withheld|deduct(ed|ion|ions)?|rubrics?|components?|diagnostic|substantial(ly)?|insufficient|demonstrat(e|es|ed)|remediat\w*|proficien\w*|mastery|leverag\w*|utiliz\w*|supplie[ds])\b/i;
// The most words each part may have. An equation counts as one.
const LIMITS = { opening: 60, note: 35, fix: 55, summary: 50, help: 55 };
const round = (n) => Math.round(n * 1000) / 1000;
const sum = (list, value) => round(list.reduce((total, item) => total + value(item), 0));
const text = (value) => typeof value === 'string' && value.trim() !== '';
const realDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

/** `work` is the picture of an answer: a file beside the record, and the part of it to show. */
function goodWork({ image, box }, folder) {
  return typeof image === 'string' && PICTURE.test(image) && path.basename(image) === image && existsSync(path.join(folder, image))
    && Array.isArray(box) && box.length === 4 && box.every((n) => n >= 0 && n <= 1) && box[0] < box[2] && box[1] < box[3];
}

/** Returns a list of problems, which is empty when the record is good. `folder` holds the record and its pictures. */
export function validate(record, skills, folder) {
  const bad = [];
  const need = (ok, problem) => { if (!ok) bad.push(problem); };
  const words = (value, limit, at) => {
    if (!text(value)) { bad.push(`${at} is missing`); return; }
    const plain = value.replace(/\\\$/g, '').replace(/\$[^$]+\$/g, 'x');
    const count = plain.trim().split(/\s+/).length;
    const [jargon] = plain.match(JARGON) ?? [];
    need(count <= limit, `${at} is ${count} words. Keep it to ${limit}`);
    need(!jargon, `${at} says "${jargon}". Use a word a child would use`);
  };
  const { goal, parents } = record;
  const hasPictures = readdirSync(folder).some((file) => PICTURE.test(file));

  for (const field of ['title', 'course']) need(text(record[field]), `${field} is missing`);
  need(KINDS.includes(record.kind), `kind must be one of ${KINDS.join(', ')}`);
  need(realDate(record.date), 'date must be a real date, YYYY-MM-DD');
  need(['taken', 'reviewed'].includes(record.dateKind), 'dateKind must be taken or reviewed');
  need(goal === undefined || (text(goal?.grade) && (goal.percent === undefined || (goal.percent > 0 && goal.percent <= 100))), 'goal needs a grade and, if known, the percent it takes');
  words(record.opening, LIMITS.opening, 'opening');
  words(parents?.summary, LIMITS.summary, 'parents.summary');
  const help = Array.isArray(parents?.help) ? parents.help : [];
  need(help.length >= 1 && help.length <= 3, 'parents.help needs one to three things to do');
  help.forEach((h, i) => {
    need(text(h?.title), `parents.help ${i + 1} title is missing`);
    words(h?.text, LIMITS.help, `parents.help ${i + 1}`);
  });

  const questions = Array.isArray(record.questions) ? record.questions : [];
  need(questions.length > 0, 'questions are missing');
  const seen = new Set();
  for (const q of questions) {
    const at = `question ${q.number}: `;
    need(text(q.number) && !seen.has(q.number), `${at}number is missing or repeated`);
    seen.add(q.number);
    need(text(q.title), `${at}title is missing`);
    need(Object.hasOwn(skills, q.skill), `${at}skill "${q.skill}" is not in skills.json`);
    if (!Number.isFinite(q.earned) || !Number.isFinite(q.possible)) {
      bad.push(`${at}earned and possible must be numbers`);
      continue;
    }
    need(q.possible > 0 && q.earned >= 0 && q.earned <= q.possible, `${at}earned must be between 0 and possible`);
    need(Array.isArray(q.lost), `${at}lost must be a list`);
    const lost = Array.isArray(q.lost) ? q.lost : [];
    for (const l of lost) {
      need(Object.hasOwn(LOST, l.reason) && l.points > 0, `${at}each lost entry needs points and a reason (${Object.keys(LOST).join(', ')})`);
      words(l.note, LIMITS.note, `${at}note`);
      words(l.fix, LIMITS.fix, `${at}fix`);
      if (l.work) need(goodWork(l.work, folder), `${at}work needs an image beside the record, and a box of [left, top, right, bottom] from 0 to 1`);
      else need(l.work === null || !hasPictures, `${at}add work, the picture of this answer, or null if no picture shows it`);
    }
    const [explained, missing] = [sum(lost, (l) => l.points), round(q.possible - q.earned)];
    need(explained === missing, `${at}lost points add to ${explained}, but ${missing} were lost`);
  }
  return bad;
}

export function score({ questions }) {
  const [earned, possible] = [sum(questions, (q) => q.earned), sum(questions, (q) => q.possible)];
  return { earned, possible, percent: (earned / possible) * 100 };
}
