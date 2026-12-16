/**
 * The scheduled tasks T3 Code keeps for a project, read from T3's own store.
 *
 * **Why the HUD reads it.** A project whose routines are run by a T3
 * scheduled task has no kit schedule on disk, and a HUD that knew only the
 * kit's schedule would say its routines were not scheduled at all. The
 * task is the schedule.
 *
 * **Read-only, and only the schedule.** The store is opened read-only and
 * the query names its columns: a task's title, its schedule, its next and
 * last run, and the folder of the project it belongs to. A task's prompt is
 * never read, and nothing is written.
 *
 * **A store that is not there, or is not the shape expected, is not an
 * error.** Every failure gives null, and the HUD says what it said before.
 */

import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** Where T3 Code keeps its state on this computer. */
export function t3StatePath(home = homedir()) {
  return join(home, '.t3', 'userdata', 'statev2.sqlite');
}

/** The columns the HUD may see. A task's prompt is not one of them. */
const SELECT = `
  SELECT t.title AS title, t.schedule_json AS schedule, t.next_run_at AS next_run_at,
         t.last_run_at AS last_run_at, t.last_run_status AS last_run_status, t.run_count AS run_count,
         p.workspace_root AS root
  FROM scheduled_tasks t
  JOIN projection_projects p ON p.project_id = t.project_id
  WHERE t.enabled = 1
  ORDER BY t.next_run_at IS NULL, t.next_run_at`;

/** The longest task title sent. */
const MAX_TITLE = 80;

const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * A task's schedule in a few words: `01:00 MON-FRI`, `EVERY 30 DAYS`,
 * `CRON 0 9 * * 1-5`. Null when it is not a schedule the HUD can say.
 *
 * @param {string|object|null} raw the task's schedule
 * @returns {string|null} the schedule, in words
 */
export function describeSchedule(raw) {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (value === null || typeof value !== 'object') return null;
  if (value.type === 'fixed_time' && typeof value.timeOfDay === 'string' && /^\d{1,2}:\d{2}$/.test(value.timeOfDay)) {
    const days = Array.isArray(value.weekdays)
      ? [...new Set(value.weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 7))]
      : [];
    if (days.length === 0 || days.length === 7) return `${value.timeOfDay} DAILY`;
    if (days.length === 5 && [1, 2, 3, 4, 5].every((day) => days.includes(day))) return `${value.timeOfDay} MON-FRI`;
    return `${value.timeOfDay} ${days.map((day) => DAY_NAMES[day % 7]).join(' ')}`;
  }
  if (value.type === 'interval' && Number.isFinite(value.everyMs) && value.everyMs > 0) {
    return `EVERY ${every(value.everyMs)}`;
  }
  if (value.type === 'cron' && typeof value.cron === 'string' && /^[\d*/,\- ]+$/.test(value.cron)) {
    return `CRON ${value.cron}`;
  }
  if (value.type === 'every' && typeof value.every === 'string' && value.every.length <= 40) {
    return `EVERY ${value.every.toUpperCase()}`;
  }
  if (value.type === 'at' && typeof value.at === 'string' && value.at.length <= 40) {
    return `ONCE ${value.at}`;
  }
  return null;
}

/** An interval in the largest whole unit it fills. */
function every(ms) {
  const days = ms / 86400000;
  if (Number.isInteger(days) && days >= 1) return `${days} DAY${days === 1 ? '' : 'S'}`;
  const hours = ms / 3600000;
  if (Number.isInteger(hours) && hours >= 1) return `${hours} HOUR${hours === 1 ? '' : 'S'}`;
  const minutes = Math.max(1, Math.round(ms / 60000));
  return `${minutes} MIN${minutes === 1 ? '' : 'S'}`;
}

/** A time as the page prints it, or null when it is not a time. */
function isoOrNull(value) {
  const at = Date.parse(value);
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
}

/** Whether two paths name the same folder, through any link. */
function sameFolder(a, b) {
  try {
    return realpathSync(resolve(String(a))) === realpathSync(resolve(String(b)));
  } catch {
    return false;
  }
}

/**
 * The scheduled tasks T3 has for one project, soonest first, or null when
 * they cannot be read.
 *
 * @param {string} projectRoot the project
 * @param {{path?: string|null}} [options] the store to read; null reads none
 * @returns {Array<{title: string, when: string|null, next_run_at: string|null, last_run_at: string|null, last_run_status: string|null, run_count: number}>|null} the tasks
 */
export function t3TasksFor(projectRoot, { path = t3StatePath() } = {}) {
  if (typeof path !== 'string' || !existsSync(path)) return null;
  let DatabaseSync;
  try {
    ({ DatabaseSync } = createRequire(import.meta.url)('node:sqlite'));
  } catch {
    return null;
  }
  let db = null;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    return db.prepare(SELECT).all()
      .filter((row) => sameFolder(row.root, projectRoot))
      .map((row) => ({
        title: String(row.title ?? '').slice(0, MAX_TITLE),
        when: describeSchedule(row.schedule),
        next_run_at: isoOrNull(row.next_run_at),
        last_run_at: isoOrNull(row.last_run_at),
        last_run_status: row.last_run_status === 'succeeded' || row.last_run_status === 'failed' ? row.last_run_status : null,
        run_count: Number.isInteger(row.run_count) ? row.run_count : 0,
      }));
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {
      // Already closed.
    }
  }
}
