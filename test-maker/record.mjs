// Checks the record of a graded test before its report is made.
export const KINDS = ['teacher', 'practice', 'study-guide'];
export const LOST = {
  concept: 'Idea to review', slip: 'Small mistake', incomplete: 'Part of the answer missing',
  blank: 'No readable answer', unknown: 'Reason not known',
};
const round = (n) => Math.round(n * 1000) / 1000;
const sum = (list, value) => round(list.reduce((total, item) => total + value(item), 0));
const text = (value) => typeof value === 'string' && value.trim() !== '';
const realDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;

/** Returns a list of problems, which is empty when the record is good. */
export function validate(record, skills) {
  const bad = [];
  const need = (ok, problem) => { if (!ok) bad.push(problem); };
  for (const field of ['title', 'course']) need(text(record[field]), `${field} is missing`);
  need(KINDS.includes(record.kind), `kind must be one of ${KINDS.join(', ')}`);
  need(realDate(record.date), 'date must be a real date, YYYY-MM-DD');
  need(['taken', 'reviewed'].includes(record.dateKind), 'dateKind must be taken or reviewed');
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
      need(Object.hasOwn(LOST, l.reason) && l.points > 0 && text(l.note), `${at}each lost entry needs a reason (${Object.keys(LOST).join(', ')}), points and a note`);
      need(l.fix === undefined || text(l.fix), `${at}fix must be a sentence`);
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
