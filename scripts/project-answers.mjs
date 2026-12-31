/** Project answers shared by the HUD and routine runner. */
import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter } from './frontmatter.mjs';

export function readRecordedAnswers(root) {
  const answers = {};
  const take = (source) => {
    for (const [key, value] of Object.entries(source ?? {})) {
      if (typeof value !== 'string' || value.trim() === '') continue;
      if (answers[key] === undefined) answers[key] = value.trim();
    }
  };
  // **The kit's own checklist.** Its `answers` are the ones the kit asked for.
  try {
    const parsed = JSON.parse(readFileSync(join(root, '.luros', 'onboarding.json'), 'utf8'));
    if (parsed?.answers && typeof parsed.answers === 'object') take(parsed.answers);
  } catch { /* no checklist, or one that cannot be read */ }
  // **The store's file.** The installer wrote the person's answers here, and
  // it is the file a person edits when the answer was wrong.
  try {
    const parsed = JSON.parse(readFileSync(join(root, '.skillsvault', 'onboarding.json'), 'utf8'));
    if (parsed && typeof parsed === 'object') {
      take(parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : parsed);
    }
  } catch { /* no store answers, or ones that cannot be read */ }
  // **The project's own settings.** The kit renders the answers into it, so
  // it carries the same facts under their own names.
  try {
    const parsed = JSON.parse(readFileSync(join(root, '.agents', 'project.config.json'), 'utf8'));
    if (parsed && typeof parsed === 'object') take(parsed);
  } catch { /* no project settings, or ones that cannot be read */ }
  // **The kit's state file.** It carries the answers it was given.
  try {
    const { data } = parseFrontmatter(readFileSync(join(root, '.luros.md'), 'utf8'));
    if (data?.answers && typeof data.answers === 'object') take(data.answers);
  } catch { /* no state file, or one that cannot be read */ }
  return answers;
}


/** Save only the public setup fields accepted by the local HUD. */
export function saveProjectAnswers(root, answers) {
  const folder = join(root, '.luros');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'onboarding.json');
  let prior = {};
  try { prior = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const next = { ...prior, answers: { ...prior.answers, ...answers } };
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, file);
}

export function projectSite(root) {
  const answers = readRecordedAnswers(root);
  const raw = answers.site_url || answers.product_url || answers.website || '';
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href.replace(/\/+$/, '');
  } catch { return null; }
}
