#!/usr/bin/env node
/**
 * Run one repair and record what happened (#532).
 *
 * **A repair that says nothing is a repair nobody can trust.** The HUD
 * started its repairs with their output thrown away, so a command that
 * refused in under a second left the page saying "3 started" and the setup
 * panel saying "3 to fix" for ever. The reader had no way to tell a
 * working repair from a dead one.
 *
 * **This is the command the bridge starts.** The bridge still starts
 * nothing but the kit's commands, and the repair's own command is the
 * kit's command too: the page names no command, and the gap decides.
 *
 * **The record is in the project, so it survives.** It is written before
 * the command starts, so the panel can say a repair is running, and it is
 * written again when the command ends. A browser refresh reads the same
 * record, because it is a file and not a memory.
 *
 *   node scripts/run-repair.mjs --project <folder> --id <gap> --label <text> -- <command> <args...>
 */
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync, unlinkSync } from 'node:fs';
import { readSeries } from '../analytics/sources/ai-visibility.mjs';
import { readRecordedAnswers } from './project-answers.mjs';
import { join } from 'node:path';
import { dirname } from 'node:path';

import { repairLogPath, writeRepair } from './hud-fix.mjs';

/** How much of the log is kept as the reason. */
const MESSAGE_CHARS = 400;

/**
 * The reason a command gave, from its log.
 *
 * **The last thing it said is the reason.** A command that refuses says
 * why on its last line, and the reader needs that sentence rather than an
 * exit code they cannot act on.
 *
 * @param {string} file the log
 * @returns {string} the reason, or '' when the log says nothing
 */
/**
 * Extracts a human-readable message from a line of log output.
 *
 * **Served routines print a JSON run record on stdout.** Showing raw JSON
 * in the Setup drawer is unreadable; pull out `error`, `blockers`, `reason`,
 * or `message` when the line is a JSON object.
 */
function summariseLine(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        const blockerText = Array.isArray(parsed.blockers)
          ? parsed.blockers.filter((item) => typeof item === 'string' && item.trim() !== '').join('; ')
          : '';
        const text = [parsed.error, blockerText, parsed.reason, parsed.message]
          .find((value) => typeof value === 'string' && value.trim() !== '');
        if (text) return text.replace(/\s+/g, ' ').trim();
        if (typeof parsed.status === 'string' && parsed.status.trim() !== '') {
          return `The run ended with status "${parsed.status.trim()}".`;
        }
      }
    } catch {
      // Not valid JSON; fall back to the raw line.
    }
  }
  return trimmed;
}

export function reasonFrom(file) {
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return '';
  }
  const lines = text.split('\n').map((line) => line.trimEnd()).filter((line) => line.trim() !== '');
  const failure = lines.find((line) => /^sync: (Invalid|kept [1-9]|orphaned [1-9]|the kit has)/.test(line) || /^gsc-export: the export failed:/.test(line));
  const last = summariseLine(failure ?? lines.at(-1) ?? '');
  return last.length <= MESSAGE_CHARS ? last : `${last.slice(0, MESSAGE_CHARS - 1)}…`;
}

/** A successful process can still be a deferred routine or a partial update. */
export function repairOutcome({ projectRoot, id, log, code }) {
  let receipt = null;
  let text = '';
  try { text = readFileSync(log, 'utf8'); } catch {}
  for (const line of text.trim().split('\n').reverse()) {
    try { const parsed = JSON.parse(line); if (parsed && typeof parsed === 'object' && parsed.status) { receipt = parsed; break; } } catch {}
  }
  if (!receipt) { try { const parsed = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1)); if (parsed && typeof parsed === 'object') receipt = parsed; } catch {} }
  if (id === 'ai_accounts') {
    const rows = receipt?.signedIn;
    return Array.isArray(rows) && rows.length > 0 && rows.every(row => row.signedIn === true)
      ? { state: 'done', detail: 'Claude and Perplexity are signed in. You can run the visibility check.' }
      : { state: 'needs_input', detail: 'Complete sign-in to Claude and Perplexity in the browser, then try again.' };
  }
  const detail = reasonFrom(log);
  const reportId = receipt?.run_id && ['ai_visibility', 'audits'].includes(id)
    ? `routine-${id === 'audits' ? 'seo-audit' : 'ai-visibility-check'}-${receipt.run_id}` : null;
  const base = reportId ? { run_id: reportId } : {};
  if (receipt && ['deferred', 'skipped', 'awaiting-review'].includes(receipt.status)) {
    return { ...base, state: receipt.status === 'awaiting-review' ? 'needs_review' : 'needs_input', detail: detail || 'The routine needs more information before it can finish.' };
  }
  if (code !== 0 || receipt?.status === 'blocked') {
    if (id === 'update' && /sync: refreshed \d+ file/.test(text) && !/sync: nothing was written/.test(text)) {
      const lines = text.split('\n');
      const kept = lines.findIndex(line => /^sync: kept [1-9]/.test(line));
      const paths = kept < 0 ? [] : lines.slice(kept + 1).filter(line => /^sync:   /.test(line)).slice(0, 12).map(line => line.replace(/^sync:   /, ''));
      return { state: 'needs_review', detail: `Managed files were refreshed. Local edits and removed kit files were preserved. ${detail}${paths.length ? ` Review: ${paths.join(', ')}` : ''}` };
    }
    return { ...base, state: 'failed', detail: detail || `It exited with code ${code}.` };
  }
  if (id === 'ai_visibility') {
    const ops = readRecordedAnswers(projectRoot).ops_dir || 'ops';
    const measured = readSeries(join(projectRoot, ops, 'seo', 'ai-visibility'));
    if (!measured.available || !measured.series.some(run => run.measured && (!receipt?.started_at || statSync(run.file).mtimeMs >= Date.parse(receipt.started_at)))) {
      return { ...base, state: 'needs_input', detail: 'The check ran but recorded no measured answers. Read the report for the missing inputs; no visibility score has been recorded.' };
    }
  }
  return { ...base, state: 'done', detail: 'It finished.' };
}

/**
 * Runs one repair and records it.
 *
 * @param {object} options
 * @param {string} options.projectRoot the project
 * @param {string} options.id the gap
 * @param {string} options.label what the repair is called
 * @param {string[]} options.command the command and its arguments
 * @param {Function} [options.spawnImpl] the spawner, for a test
 * @param {() => number} [options.repairClock] the clock
 * @returns {Promise<object>} the record that was written
 */
export async function runRepair(options) {
  const { projectRoot, id, label } = options;
  const lock = join(projectRoot, '.luros', 'repair-execution.lock');
  mkdirSync(dirname(lock), { recursive: true });
  writeRepair(projectRoot, { id, label, state: 'running', pid: process.pid, detail: 'Waiting for earlier repairs in this project.', at: new Date().toISOString() });
  const deadline = Date.now() + 3 * 60 * 60 * 1000;
  for (;;) {
    try {
      const fd = openSync(lock, 'wx', 0o600);
      writeFileSync(fd, String(process.pid)); closeSync(fd);
      break;
    } catch (error) {
      if (error.code !== 'EEXIST' || Date.now() >= deadline) throw error;
      try {
        const pid = Number(readFileSync(lock, 'utf8'));
        if (Number.isInteger(pid) && pid > 0) {
          try { process.kill(pid, 0); } catch (probe) { if (probe.code === 'ESRCH') { unlinkSync(lock); continue; } }
        }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
  try { return await executeRepair(options); }
  catch (error) {
    const record = { id, label, state: 'failed', detail: `It could not be started: ${error.message}`, at: new Date().toISOString() };
    writeRepair(projectRoot, record); return record;
  }
  finally { unlinkSync(lock); }
}

async function executeRepair({ projectRoot, id, label, command, spawnImpl = spawn, repairClock = () => Date.now() }) {
  const log = repairLogPath(projectRoot, id);
  mkdirSync(dirname(log), { recursive: true });
  // **The record is written before the command starts.** A reader who
  // looks at the panel while the repair is running sees that it is
  // running, rather than a gap that looks exactly as it did before.
  writeRepair(projectRoot, { id, label, state: 'running', detail: 'It is running.', pid: process.pid, at: new Date(repairClock()).toISOString() });
  const out = openSync(log, 'w');
  const [bin, ...args] = command;
  // **The command is a script, and it runs under node.** The kit's
  // commands are node scripts, and a file the operating system cannot
  // execute is a repair that never starts.
  const child = spawnImpl(process.execPath, [bin, ...args], { cwd: projectRoot, stdio: ['ignore', out, out] });
  return new Promise((resolvePromise) => {
    let closed = false;
    child.on('error', (error) => {
      if (closed) return;
      closed = true;
      closeSync(out);
      const record = { id, label, state: 'failed', detail: `It could not be started: ${error.message}`, at: new Date(repairClock()).toISOString() };
      writeRepair(projectRoot, record);
      resolvePromise(record);
    });
    child.on('close', (code) => {
      if (closed) return;
      closed = true;
      closeSync(out);
      const outcome = repairOutcome({ projectRoot, id, log, code });
      const record = { id, label, ...outcome, code, at: new Date(repairClock()).toISOString() };
      writeRepair(projectRoot, record);
      resolvePromise(record);
    });
  });
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--');
  const value = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? null : args[index + 1];
  };
  const project = value('--project');
  const id = value('--id');
  const label = value('--label') ?? id ?? 'repair';
  const command = at === -1 ? [] : args.slice(at + 1);
  if (!project || !id || command.length === 0) {
    process.stderr.write('run-repair: --project, --id and the command after -- are needed\n');
    process.exitCode = 2;
  } else {
    await runRepair({ projectRoot: project, id, label, command });
  }
}
