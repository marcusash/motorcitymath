/**
 * Reads one learner's files from private storage. The caller passes the learner id
 * from the session, or a parent's choice from the known learners. It never comes
 * straight from an address a child can edit.
 */
const PDF_ID = /^[a-z0-9-]{1,80}$/;

/** RECORDS is the private records Worker. Until it is connected, made-up records are used. */
async function read(env, path) {
  const file = env.RECORDS
    ? await env.RECORDS.fetch(`https://records/${path}`)
    : await env.ASSETS.fetch(`https://assets/sample/${path}`);
  return file.status === 200 ? file : null;
}

export async function readSummary(env, learnerId, audience) {
  const file = await read(env, `learners/${learnerId}/summary/${audience}.json`);
  return file ? file.json() : null;
}

/** Only the parent can open files from the parent folder, such as answer keys. */
export async function readPdf(env, learnerId, pdfId, audience) {
  if (!PDF_ID.test(pdfId)) return null;
  for (const folder of audience === 'parent' ? ['student', 'parent'] : ['student']) {
    const file = await read(env, `learners/${learnerId}/pdf/${folder}/${pdfId}.pdf`);
    if (file) return file;
  }
  return null;
}

/** A readable file name, such as "Factoring Quiz - Report.pdf". */
export function pdfName(summary, pdfId) {
  for (const result of (summary?.terms ?? []).flatMap((term) => term.results)) {
    const kind = { [result.reportPdf]: 'Report', [result.testPdf]: 'Test', [result.keyPdf]: 'Answer key' }[pdfId];
    // Computers do not allow these characters in file names.
    if (kind) return `${result.title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/ +/g, ' ').trim()} - ${kind}.pdf`;
  }
  // Not a result yet, such as the next practice: "practice-5-test" becomes "Practice 5 test".
  const words = pdfId.replaceAll('-', ' ').trim();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}.pdf`;
}
