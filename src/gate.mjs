import { DurableObject } from 'cloudflare:workers';
import { randomToken } from './crypto.mjs';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const LIMITS = {
  short: { tries: 5, window: 15 * MINUTE },
  long: { tries: 20, window: DAY },
};
const SESSION_LENGTH = { student: 30 * DAY, parent: 12 * 60 * MINUTE };
const DEVICE_LENGTH = 365 * DAY;
const PARENT = 'parent';

/**
 * Holds everything about signing in: profiles, PINs, sessions and wrong tries.
 * There is one instance, and its methods run without awaiting, so two guesses
 * can never slip past the limit at the same moment.
 */
export class Gate extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS learners (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, course TEXT NOT NULL,
        theme TEXT NOT NULL, pin TEXT UNIQUE, last_sign_in INTEGER
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY, profile TEXT NOT NULL, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS devices (
        token TEXT PRIMARY KEY, profile TEXT NOT NULL, expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS wrong_tries (scope TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS keys (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS wrong_tries_by_scope ON wrong_tries (scope, at);
    `);
    this.sql.exec("INSERT OR IGNORE INTO keys VALUES ('pin', ?)", randomToken());
  }

  /** Made once and kept here, so there is one less secret to set up by hand. */
  pinKey() {
    return this.sql.exec("SELECT value FROM keys WHERE name = 'pin'").one().value;
  }

  /**
   * Checks a PIN. All values are already hashed by the caller.
   * Returns { status: 'ok' | 'wrong' | 'locked', role? }.
   */
  signInStudent({ pin, device, newSession, newDevice }) {
    return this.#signIn('student', device, newSession, newDevice, () =>
      this.sql.exec('SELECT id FROM learners WHERE pin = ?', pin).toArray()[0]?.id);
  }

  signInParent({ password, expected, device, newSession, newDevice }) {
    return this.#signIn('parent', device, newSession, newDevice, () =>
      (password === expected ? PARENT : undefined));
  }

  #signIn(role, device, newSession, newDevice, findProfile) {
    const now = Date.now();
    this.#clearExpired(now);

    // A stranger who uses up the public tries must not lock the family out, so a
    // device that has signed in before has its own count. The count belongs to
    // the profile, not the device: otherwise a child could get fresh guesses at a
    // sibling's PIN just by signing in again.
    const known = device && this.sql.exec('SELECT profile FROM devices WHERE token = ?', device).toArray()[0];
    const scope = `${role}:${known ? known.profile : 'public'}`;
    if (this.#isLocked(scope, now)) return { status: 'locked' };

    const profile = findProfile();
    if (!profile) {
      this.sql.exec('INSERT INTO wrong_tries (scope, at) VALUES (?, ?)', scope, now);
      return { status: this.#isLocked(scope, now) ? 'locked' : 'wrong' };
    }

    // Wrong tries are not cleared by a correct PIN, for the same reason.
    this.sql.exec('INSERT INTO sessions VALUES (?, ?, ?)', newSession, profile, now + SESSION_LENGTH[role]);
    if (device) this.sql.exec('DELETE FROM devices WHERE token = ?', device);
    this.sql.exec('INSERT INTO devices VALUES (?, ?, ?)', newDevice, profile, now + DEVICE_LENGTH);
    this.sql.exec('UPDATE learners SET last_sign_in = ? WHERE id = ?', now, profile);
    return { status: 'ok' };
  }

  #isLocked(scope, now) {
    return Object.values(LIMITS).some(({ tries, window }) =>
      this.sql.exec('SELECT COUNT(*) AS n FROM wrong_tries WHERE scope = ? AND at > ?', scope, now - window).one().n >= tries);
  }

  #clearExpired(now) {
    this.sql.exec('DELETE FROM sessions WHERE expires <= ?', now);
    this.sql.exec('DELETE FROM devices WHERE expires <= ?', now);
    this.sql.exec('DELETE FROM wrong_tries WHERE at <= ?', now - 7 * DAY);
  }

  /** Who a session belongs to: { role: 'parent' }, { role: 'student', learner } or null. */
  whoIs(token) {
    const session = this.sql.exec(
      'SELECT profile FROM sessions WHERE token = ? AND expires > ?', token, Date.now()).toArray()[0];
    if (!session) return null;
    if (session.profile === PARENT) return { role: 'parent' };
    const learner = this.learner(session.profile);
    return learner && { role: 'student', learner };
  }

  signOut(token) {
    this.sql.exec('DELETE FROM sessions WHERE token = ?', token);
  }

  learner(id) {
    return this.#learners('WHERE id = ?', id)[0] ?? null;
  }

  learners() {
    return this.#learners('ORDER BY CAST(substr(id, 9) AS INTEGER)');
  }

  // The stored PIN itself never leaves this class.
  #learners(clause, ...values) {
    return this.sql.exec(
      `SELECT id, name, course, theme, pin IS NOT NULL AS hasPin, last_sign_in AS lastSignIn FROM learners ${clause}`,
      ...values).toArray().map((row) => ({ ...row, hasPin: Boolean(row.hasPin) }));
  }

  wrongTriesThisWeek() {
    return this.sql.exec("SELECT COUNT(*) AS n FROM wrong_tries WHERE at > ?", Date.now() - 7 * DAY).one().n;
  }

  /** Adds the next learner. Ids match the folders in the records storage. */
  addLearner({ name, course, theme }) {
    const last = this.learners().at(-1);
    const id = `learner-${last ? Number(last.id.slice(8)) + 1 : 1}`;
    this.sql.exec('INSERT INTO learners (id, name, course, theme) VALUES (?, ?, ?, ?)', id, name, course, theme);
    return id;
  }

  updateLearner(id, { name, course, theme }) {
    this.sql.exec('UPDATE learners SET name = ?, course = ?, theme = ? WHERE id = ?', name, course, theme, id);
  }

  /** Returns false if another learner already has this PIN. */
  setPin(id, pin) {
    if (this.sql.exec('SELECT id FROM learners WHERE pin = ? AND id != ?', pin, id).toArray().length) return false;
    this.sql.exec('UPDATE learners SET pin = ? WHERE id = ?', pin, id);
    this.signOutEverywhere(id);
    return true;
  }

  signOutEverywhere(id) {
    this.sql.exec('DELETE FROM sessions WHERE profile = ?', id);
    this.sql.exec('DELETE FROM devices WHERE profile = ?', id);
  }
}
