/**
 * The tools, other than the kit's own scheduler, that run a project's
 * routines on a schedule (#431).
 *
 * **Every harness has its own scheduler now, and most keep the schedule
 * where the kit cannot read it**: Claude Code's and Codex's live in the
 * app or the cloud, Cursor's Automations in the cloud. A reader for each
 * would cover two of them. So the general answer is a declaration the
 * project carries, which a person or the harness's own task writes once:
 *
 *   .luros/runners.json
 *   {
 *     "schema": "luros.runners/1",
 *     "runners": [
 *       { "name": "Claude Code", "task": "Daily routines", "cron": "0 9 * * 1-5" }
 *     ]
 *   }
 *
 * **T3 Code is read from its own store as well**, so a T3 user writes
 * nothing (`scripts/hud-t3-schedule.mjs`).
 *
 * **A declaration is data, and is read as data.** A name is clipped, a
 * cron that is not a cron is dropped, a file that is not JSON is ignored,
 * and nothing in it is ever run.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cronFields, cronMatches, fieldValues } from './install-schedules.mjs';
import { t3StatePath, t3TasksFor } from './hud-t3-schedule.mjs';

/** The shape a `.luros/runners.json` carries. */
export const RUNNERS_SCHEMA = 'luros.runners/1';

/** The name the T3 reader's tasks are filed under. */
export const T3_RUNNER = 'T3 Code';

/** The longest runner name and task title sent. */
const MAX_NAME = 40;
const MAX_TASK = 80;

/** How far ahead a declared cron's next run is looked for. */
const LOOKAHEAD_DAYS = 366;

const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** Where a project declares the tools that run its routines. */
export function runnersPath(projectRoot) {
  return join(projectRoot, '.luros', 'runners.json');
}

/** Whether one cron field holds only values the field can have. */
function fieldOk(field, low, high) {
  const values = fieldValues(field, low, high);
  return values.length > 0 && values.every((value) => Number.isInteger(value) && value >= low && value <= high);
}

/**
 * Whether a string is a five-field cron expression with every field in
 * range.
 *
 * @param {unknown} value the expression
 * @returns {boolean} true when it is a cron
 */
export function isCron(value) {
  if (typeof value !== 'string') return false;
  const fields = value.trim().split(/\s+/);
  if (fields.length !== 5) return false;
  const ranges = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
  return fields.every((field, index) => /^[\d*/,\-]+$/.test(field) && fieldOk(field, ...ranges[index]));
}

/**
 * A cron expression in a few words: `09:00 MON-FRI`, `01:00 MON WED FRI`,
 * `02:00 DAILY`. An expression the HUD cannot say that way is shown as
 * itself, and one that is not a cron is null.
 *
 * @param {unknown} cron the expression
 * @returns {string|null} the schedule, in words
 */
export function describeCron(cron) {
  if (!isCron(cron)) return null;
  const text = cron.trim();
  const [minute, hour, , , dow] = cronFields(text);
  if (!/^\d+$/.test(minute) || !/^\d+$/.test(hour)) return `CRON ${text}`;
  const time = `${String(Number(hour)).padStart(2, '0')}:${String(Number(minute)).padStart(2, '0')}`;
  if (dow === '*') return `${time} DAILY`;
  if (dow === '1-5') return `${time} MON-FRI`;
  const days = dow.split(',').map(Number);
  if (days.length > 0 && days.every((day) => Number.isInteger(day) && day >= 0 && day <= 7)) {
    // **Sunday is both 0 and 7**, and it is still one day.
    const names = [...new Set(days.map((day) => DAY_NAMES[day % 7]))];
    return `${time} ${names.join(' ')}`;
  }
  return `CRON ${text}`;
}

/**
 * The next time a cron runs after a moment, looking a year ahead.
 *
 * **Days first, then the minutes of a day that matches.** The kit's own
 * `nextRun` walks every minute for two years, which is right for a
 * schedule the kit wrote and slow for one a person did: an expression
 * that never matches (the thirtieth of February) would cost over a
 * million steps on every page refresh.
 *
 * @param {string} cron the expression
 * @param {Date} [from] the moment to count from
 * @returns {Date|null} the next run, or null when there is none in a year
 */
export function nextRunWithin(cron, from = new Date()) {
  if (!isCron(cron)) return null;
  const [minute, hour] = cronFields(cron);
  const firstMinute = fieldValues(minute, 0, 59)[0];
  const firstHour = fieldValues(hour, 0, 23)[0];
  if (firstMinute === undefined || firstHour === undefined) return null;
  const start = new Date(from.getTime());
  start.setSeconds(0, 0);
  start.setMinutes(start.getMinutes() + 1);
  const day = new Date(start.getTime());
  day.setHours(0, 0, 0, 0);
  for (let offset = 0; offset <= LOOKAHEAD_DAYS; offset += 1) {
    if (offset > 0) day.setDate(day.getDate() + 1);
    // **A day matches when its first scheduled moment matches.** The day,
    // month and weekday fields are the same at every minute of the day.
    const probe = new Date(day.getTime());
    probe.setHours(firstHour, firstMinute, 0, 0);
    if (!cronMatches(cron, probe)) continue;
    const end = new Date(day.getTime());
    end.setDate(end.getDate() + 1);
    for (let moment = new Date(probe); moment < end; moment = new Date(moment.getTime() + 60000)) {
      if (moment >= start && cronMatches(cron, moment)) return moment;
    }
  }
  return null;
}

/**
 * The runners a project declares in `.luros/runners.json`.
 *
 * @param {string} projectRoot the project
 * @param {{now?: Date}} [options] the moment the next runs are counted from
 * @returns {Array<{name: string, tasks: Array<object>}>} the runners, in the order they were declared
 */
export function declaredRunners(projectRoot, { now = new Date() } = {}) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(runnersPath(projectRoot), 'utf8'));
  } catch {
    return [];
  }
  const byName = new Map();
  for (const entry of Array.isArray(raw?.runners) ? raw.runners : []) {
    if (entry === null || typeof entry !== 'object') continue;
    const name = typeof entry.name === 'string' ? entry.name.trim().slice(0, MAX_NAME) : '';
    if (name === '') continue;
    const cron = isCron(entry.cron) ? entry.cron.trim() : null;
    const next = cron === null ? null : nextRunWithin(cron, now);
    const task = {
      title: typeof entry.task === 'string' && entry.task.trim() !== '' ? entry.task.trim().slice(0, MAX_TASK) : 'routines',
      when: cron === null ? null : describeCron(cron),
      next_run_at: next === null ? null : next.toISOString(),
      last_run_at: null,
      last_run_status: null,
      run_count: 0,
    };
    if (!byName.has(name)) byName.set(name, { name, tasks: [] });
    byName.get(name).tasks.push(task);
  }
  return [...byName.values()];
}

/**
 * Every tool, other than the kit's own scheduler, that runs a project's
 * routines: what the project declares, and what T3 Code has for it.
 *
 * @param {string} projectRoot the project
 * @param {{now?: Date, t3?: string|null}} [options] the moment, and T3's store (`null` reads none)
 * @returns {Array<{name: string, tasks: Array<object>}>} the runners
 */
export function readRunners(projectRoot, { now = new Date(), t3 = t3StatePath() } = {}) {
  const runners = declaredRunners(projectRoot, { now });
  const tasks = t3 === null ? null : t3TasksFor(projectRoot, { path: t3 });
  if (!Array.isArray(tasks) || tasks.length === 0) return runners;
  const declared = runners.find((runner) => runner.name === T3_RUNNER);
  if (declared) declared.tasks.push(...tasks);
  else runners.push({ name: T3_RUNNER, tasks });
  return runners;
}
