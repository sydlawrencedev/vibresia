/** Explicit module output readers. No browser-supplied paths or inferred performance metrics. */
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { parseFrontmatter } from './frontmatter.mjs';
import { readState } from './state-file.mjs';

export function moduleArtifacts(root, module, { now = new Date() } = {}) {
  const base = realpathSync(root);
  function safe(path) {
    if (typeof path !== 'string' || resolve(path) === path) throw new Error('Invalid path');
    const file = resolve(base, path);
    const rel = relative(base, file);
    if (!rel || rel === '..' || rel.startsWith(`..${sep}`)) throw new Error('Outside project');
    let current = base;
    for (const part of rel.split(sep)) {
      current = resolve(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new Error('Symlink');
    }
    return file;
  }
  function read(path) {
    try {
      const file = safe(path), stat = lstatSync(file);
      if (!stat.isFile() || stat.size > 512000) return null;
      return readFileSync(file, 'utf8');
    } catch { return null; }
  }
  let answers = {};
  // State is read only after passing the same project-local boundary as the reports.
  const stateText = read('.luros.md');
  if (stateText !== null) {
    try { answers = { ...parseFrontmatter(stateText).data?.answers, ...readState(root)?.answers }; } catch { /* use declared output defaults */ }
  }
  const answer = (key, fallback) => typeof answers[key] === 'string' && answers[key].trim() ? answers[key] : fallback;
  function latest(dir) {
    try { const name = readdirSync(safe(dir)).filter(n => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).sort().at(-1); return name ? `${dir}/${name}` : `${dir}/review.md`; }
    catch { return `${dir}/review.md`; }
  }
  const ads = answer('ads_dir', 'docs/paid-media');
  const journey = answer('journey_dir', 'docs/journey');
  const referrals = answer('referrals_dir', 'docs/referrals');
  const cro = answer('cro_log', 'docs/cro-log.md');
  const surfaces = answer('surface_log_dir', 'docs/agent-surfaces');
  const prospects = answer('prospect_log_dir', 'docs/partners/prospecting');
  const newsletter = answer('newsletter_dir', 'docs/newsletter');
  const sms = answer('sms_dir', 'docs/sms');
  const definitions = {
    ads: [
      ['ads-chart', 'CAMPAIGN REVIEW // DATA HEALTH', [['Paid-media review', `${ads}/review.md`]]],
      ['ads-creative', 'CREATIVE QUEUE // CONCEPTS & VERDICTS', [['Creative queue', `${ads}/creative-queue.md`]]],
      ['ads-sankey', 'MEDIA PLAN // TARGETS & CONSTRAINTS', [['Media plan', `${ads}/plan.md`]]],
      ['ads-breaker', 'DECISIONS & APPROVALS // NO AUTO-SPEND', [['Review decisions', `${ads}/review.md`, 'actions'], ['Creative blockers', `${ads}/creative-queue.md`, 'actions']]],
    ],
    conversion: [
      ['conversion-funnel', 'CONVERSION MODEL // EVENTS & PAGE TYPES', [['Conversion definitions', answer('conversion_model', 'docs/conversion-model.md')], ['Acquisition baseline', answer('baseline_doc', 'docs/organic-acquisition-baseline.md')]]],
      ['conversion-ab', 'LATEST CRO // FINDINGS & EXPERIMENTS', [['CRO and organic acquisition', cro, 'recent']]],
      ['conversion-routes', 'PAGE FIXES // DECISIONS & DATA GAPS', [['CRO actions', cro, 'actions']]],
    ],
    lifecycle: [
      ['lifecycle-orbit', 'CUSTOMER JOURNEY // STAGES & FRICTION', [['Customer journey', `${journey}/review.md`]]],
      // **Reviews and referrals are one panel**: both are what a happy
      // customer says about the product, and to whom.
      ['lifecycle-reviews', 'REVIEWS & REFERRALS // WHAT CUSTOMERS SAY', [['Review presence', latest(answer('presence_log_dir', 'docs/review-presence'))], ['Referral review', `${referrals}/review.md`], ['Listings', answer('listings', 'docs/listings.md')], ['Programme rules', `${referrals}/rules.md`]]],
      // **Retention, read week by week.** `scripts/retention.mjs` writes the
      // table beside the journey review, from the source the project chose.
      ['lifecycle-heatmap', 'RETENTION // WEEKLY COHORTS', [['Retention', `${journey}/retention.md`]]],
      // **The list and the phone are lifecycle, not content.** They are
      // written to people who already know the product.
      ['lifecycle-queue', 'MESSAGES // EMAIL · SMS · NEWSLETTER', [['Newsletter review', latest(newsletter)], ['SMS review', latest(sms)]]],
    ],
    distribution: [
      ['distribution-constellation', 'PARTNER PIPELINE // FIT, STATUS & DRAFTS', [['Partner list', answer('partner_list', 'docs/partners.md')], ['Latest prospecting', latest(prospects)]]],
      ['distribution-protocol', 'AGENT SURFACES // TESTS & DELIVERY GAPS', [['Surface inventory', answer('agent_surfaces', 'docs/agent-surfaces.md')], ['Latest surface tests', latest(surfaces)]]],
      ['distribution-partners', 'DISTRIBUTION DECISIONS // HUMAN HANDOFF', [['Surface actions', latest(surfaces), 'actions'], ['Partner actions', latest(prospects), 'actions']]],
    ],
  };
  function document([label, path, mode]) {
    let text = read(path);
    if (text === null) return { label, path, unavailable: 'No readable report recorded at this output path. Run the module routine to produce it.' };
    const chunks = text.split(/(?=^## )/m);
    const dated = chunks.filter(s => /^## .*\d{4}/.test(s));
    // CRO appends runs; review files generally put newest first. Compare dates, not file order.
    if (dated.length > 1) {
      const dates = dated.map(s => headerDate('', s));
      if (dates.every(Boolean)) {
        const newest = [...new Set(dates)].sort().at(-1);
        text = chunks[0] + '\n' + dated.filter((s, i) => dates[i] === newest).join('\n');
      }
    }
    const date = reportDate(path, text, now);
    const sections = text.split(/(?=^#{1,3} )/m).map(s => {
      const heading = /^(#{1,3}) (.+)\n/.exec(s);
      return { title: heading?.[2] ?? 'Report notes', text: (heading ? s.slice(heading[0].length) : s).trim() };
    }).filter(s => s.text);
    const selected = mode === 'actions' ? sections.filter(s => /decision|action|finding|block|missing|gap|human|person|handoff|hand.off|next|fix|recommend|condition|could not|cannot|unavailable/i.test(s.title)) : sections;
    const shown = selected.slice(0, 40).map(s => ({ title: s.title, text: s.text.slice(0, 6000), truncated: s.text.length > 6000 }));
    return { label, path, date, stale: date ? now - new Date(date) > 14 * 86400000 : null,
      summary: (sections.find(s => /outcome|queue, in one line|short version|headline|standing decision/i.test(s.title))?.text || '').slice(0, 1000),
      sections: shown, truncated: selected.length > 40,
      unavailable: shown.length ? null : 'No separate action section recorded. Read the full review in the evidence panel.' };
  }
  const panels = (definitions[module] || []).map(([id, title, sources]) => ({ id, title, documents: sources.map(document) }));
  if (module === 'conversion') {
    // **The funnel ends where the project says it does.** A step can be the
    // licences a source counts, which the retention reader writes beside the
    // journey review.
    const text = read(`${journey}/retention.json`);
    let retention = null;
    try { retention = text === null ? null : cleanRetention(JSON.parse(text)); } catch { retention = null; }
    const steps = answer('conversion_funnel', '');
    return { panels, retention, funnel_steps: steps, funnel_history: funnelHistory(read(cro), { funnel_steps: steps, retention }) };
  }
  if (module === 'distribution') {
    // **Where each partner is, and how often an AI agent can use the site**,
    // read from the partner list and from every dated surface check.
    let checks = [];
    try { checks = readdirSync(safe(surfaces)).filter((name) => /^\d{4}-\d{2}-\d{2}\.md$/.test(name)).sort(); } catch { checks = []; }
    const history = checks.map((name) => {
      const text = read(`${surfaces}/${name}`) ?? '';
      const match = /(\d+) task-instances? run, (\d+) answered, (\d+) finished/i.exec(text);
      return match ? { date: name.slice(0, 10), run: Number(match[1]), finished: Number(match[3]) } : null;
    }).filter((point) => point && point.run > 0);
    return { panels, pipeline: partnerPipeline(read(answer('partner_list', 'docs/partners.md'))), surface_history: history };
  }
  if (module !== 'lifecycle') return { panels };
  // **Retention, as scripts/retention.mjs wrote it.** Only counts cross:
  // the file holds no person, and the page is sent nothing else.
  const source = answer('retention_source', '').trim().toLowerCase();
  const text = read(`${journey}/retention.json`);
  let retention;
  if (text === null) {
    retention = { source: source || null, unavailable: source && source !== 'none' ? 'Retention has not been read yet. The customer journey review reads it on its next run.' : 'No retention source is chosen for this project.' };
  } else {
    try { retention = cleanRetention(JSON.parse(text), source); } catch { retention = { source: source || null, unavailable: 'The retention file could not be read.' }; }
  }
  return { panels, retention };
}

/** A retention file, cut down to the counts the page draws. */
export function cleanRetention(raw, chosen = '') {
  const source = typeof raw?.source === 'string' ? raw.source.slice(0, 40) : (chosen || null);
  if (raw?.schema !== 'luros.retention/1') return { source, unavailable: 'The retention file is not one this HUD reads.' };
  const read_at = typeof raw.read_at === 'string' ? raw.read_at.slice(0, 40) : null;
  if (typeof raw.unavailable === 'string') return { source, read_at, unavailable: raw.unavailable.slice(0, 300) };
  const count = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
  const cohorts = (Array.isArray(raw.cohorts) ? raw.cohorts : []).slice(-12)
    .filter((cohort) => /^\d{4}-\d{2}-\d{2}$/.test(String(cohort?.week)) && count(cohort.size) !== null)
    .map((cohort) => ({ week: cohort.week, size: cohort.size, retained: (Array.isArray(cohort.retained) ? cohort.retained : []).slice(0, 12).map(count) }));
  const started = raw.started && typeof raw.started === 'object' ? { 7: count(raw.started[7]), 28: count(raw.started[28]) } : null;
  return {
    source,
    read_at,
    subject: typeof raw.subject === 'string' ? raw.subject.slice(0, 30) : 'customers',
    total: count(raw.total),
    started,
    weeks: Math.min(12, count(raw.weeks) ?? 8),
    cohorts,
  };
}

function reportDate(path, text, now = null) {
  const named = /\d{4}-\d{2}-\d{2}/.exec(path)?.[0];
  if (named) return named;
  // **A file that is rewritten in place is as new as its newest dated
  // heading.** A review that keeps its first run's date in its title and
  // adds "Week of 16 December" under it was written on the 16th, and a
  // page that dated it by the title would call a current report old.
  const headings = now === null ? [] : [...text.matchAll(/^#{1,3} .*$/gm)].map((line) => headingDate(line[0]))
    .filter((value) => value !== null && Date.parse(value) <= now.getTime());
  const newest = headings.sort().at(-1) ?? null;
  const first = headerDate(path, text);
  if (newest !== null && (first === null || newest > first)) return newest;
  return first;
}

/** The date a heading names, or null. */
function headingDate(line) {
  const iso = /\b20\d\d-\d{2}-\d{2}\b/.exec(line)?.[0];
  if (iso) return iso;
  const prose = /\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (20\d\d)\b/.exec(line);
  return prose ? new Date(`${prose[1]} ${prose[2]} ${prose[3]} UTC`).toISOString().slice(0, 10) : null;
}

function headerDate(path, text) {
  // Prefer the report header and latest dated run over dates inside historical evidence.
  const header = text.slice(0, 1800);
  const iso = /\b20\d\d-\d{2}-\d{2}\b/.exec(header)?.[0];
  const prose = /\b\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d\b/.exec(header)?.[0];
  const date = iso ?? (prose ? new Date(`${prose} UTC`).toISOString().slice(0, 10) : null);
  return date;
}

/** The words of a table cell. */
function cellText(cell) {
  return String(cell ?? '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
}

/** The first number in a cell, or null. */
function cellNumber(cell) {
  const match = /(\d[\d,]*(?:\.\d+)?)/.exec(cellText(cell));
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

/** The rows of the first table in some markdown, header first. */
function firstTable(text) {
  const rows = [];
  for (const line of String(text ?? '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) { if (rows.length) break; continue; }
    if (/^\|[\s:|-]+\|$/.test(trimmed)) continue;
    rows.push(trimmed.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim()));
  }
  return rows;
}

/**
 * The conversion funnel the reports already hold, as stages with counts.
 *
 * **A measured read is preferred to a definition.** The CRO log's "The
 * funnel, read on <date>" table carries the counts for each window; the
 * conversion model's numbered stages are the fallback, so the panel is
 * never empty while a report that defines the funnel exists. Crawler
 * traffic and refusals are not stages.
 *
 * @param {{panels: Array<object>}} artifacts the conversion module's panels
 * @returns {object|null}
 */
export function conversionFunnel(artifacts) {
  const sections = [];
  for (const panel of artifacts?.panels ?? []) {
    for (const doc of panel.documents ?? []) for (const section of doc.sections ?? []) sections.push({ ...section, doc });
  }
  const measured = sections.find((section) => /^the funnel\b/i.test(section.title) && firstTable(section.text).length > 1);
  if (measured) {
    const [header, ...rows] = firstTable(measured.text);
    const windows = header.slice(1).map((cell) => cellText(cell));
    const all = rows.map((cells) => ({ name: cellText(cells[0]).replace(/\s*\([^)]*\)\s*$/, ''), values: cells.slice(1).map(cellNumber) }));
    const stages = funnelSteps(artifacts, all, windows) ?? all
      .filter((stage) => stage.name && !/crawler|error|fail|refus/i.test(stage.name))
      .slice(0, 6);
    if (stages.length > 0) {
      const date = /\b(\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d)\b/.exec(measured.title)?.[1];
      return {
        kind: 'measured',
        title: cellText(measured.title),
        date: date ? new Date(`${date} UTC`).toISOString().slice(0, 10) : measured.doc.date ?? null,
        source: measured.doc.label,
        windows,
        stages,
        caveats: funnelCaveats(rows.filter((cells) => {
          // **Only the steps on the funnel carry their caveats.**
          const named = stages.map((stage) => (stage.row ?? stage.name).toLowerCase());
          return named.includes(cellText(cells[0]).replace(/\s*\([^)]*\)\s*$/, '').toLowerCase());
        }), sections, stages),
        by_page: pageRates(sections),
        finding: funnelFinding(sections),
      };
    }
  }
  for (const section of sections) {
    if (!/funnel/i.test(section.title)) continue;
    const rows = firstTable(section.text).slice(1).filter((cells) => /^\d+\./.test(cellText(cells[0])));
    if (rows.length === 0) continue;
    return {
      kind: 'defined',
      title: cellText(section.title),
      date: section.doc.date ?? null,
      source: section.doc.label,
      windows: [cellText(firstTable(section.text)[0].at(-1))],
      stages: rows.slice(0, 6).map((cells) => ({ name: cellText(cells[0]).replace(/^\d+\.\s*/, ''), values: [cellNumber(cells.at(-1))] })),
    };
  }
  return null;
}

/** A sentence of a report, plain. */
function plainSentence(text, limit = 260) {
  const value = String(text ?? '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

/**
 * What the reader should know before trusting the funnel's numbers.
 *
 * **A count that says what is wrong with it says so here.** A table cell
 * that carries words as well as its number ("2, and both are the owner's
 * own testing"), and the sentence in a data-health or denominator section
 * that says whose traffic it is.
 */
function funnelCaveats(rows, sections, stages = []) {
  const caveats = [];
  const counted = stages.find((stage) => stage.source === 'SkillsVault');
  if (counted) caveats.push(`${counted.name} are counted from SkillsVault, without your own and the store's test accounts. A licence can start straight from the store, without a prompt copy first.`);
  for (const cells of rows) {
    const name = cellText(cells[0]).replace(/\s*\([^)]*\)\s*$/, '');
    for (const cell of cells.slice(1)) {
      const text = cellText(cell);
      if (/\b(?:own|testing|test|not a person|crawler)\b/i.test(text) && /[a-z]{4}/i.test(text.replace(/^\d[\d,]*\.?\s*/, ''))) {
        caveats.push(`${name}: ${plainSentence(text, 160)}`);
        break;
      }
    }
  }
  const denominator = sections.find((section) => /denominator|whose traffic/i.test(section.title));
  if (denominator) {
    const bold = [...String(denominator.text).matchAll(/\*\*([^*]+)\*\*/g)].map((match) => match[1])
      .find((sentence) => /\b(?:own|itself|repository|routines)\b/i.test(sentence));
    if (bold) caveats.unshift(plainSentence(bold, 220));
  }
  return [...new Set(caveats)].slice(0, 3);
}

/** The conversion rate of each page type, from the report's own table. */
function pageRates(sections) {
  const section = sections.find((part) => /page types?.*convert/i.test(part.title));
  if (!section) return [];
  const [header, ...rows] = firstTable(section.text);
  if (!header) return [];
  const col = (pattern) => header.findIndex((cell) => pattern.test(cellText(cell)));
  const views = col(/views.*28|28.*views/i) >= 0 ? col(/views.*28|28.*views/i) : col(/views/i);
  const conversions = col(/conversions?/i);
  if (views < 0 || conversions < 0) return [];
  return rows.map((cells) => {
    const seen = cellNumber(cells[views]);
    const converted = cellNumber(cells[conversions]);
    return { type: cellText(cells[0]).replace(/_/g, ' '), views: seen, conversions: converted, rate: seen ? (converted ?? 0) / seen : null };
  }).filter((row) => row.type && row.views !== null).slice(0, 14);
}

/** The report's own finding about where the funnel leaks, in a sentence or two. */
function funnelFinding(sections) {
  const section = sections.find((part) => /the gap|what causes it|the cause/i.test(part.title));
  if (!section) return null;
  const gap = String(section.text).split(/\n\s*\n/)[0].replace(/^\*\*The gap\.?\*\*\s*/i, '');
  const cause = /\*\*The cause:?\s*([^*]+)\*\*/i.exec(section.text)?.[1];
  return plainSentence(cause ? `${gap} The cause: ${cause}` : gap, 360);
}

/**
 * The funnel's steps as the project named them, or null when it named none.
 *
 * `Website visitors=Reader page views > Prompt copies > SkillsVault
 * licences=skillsvault`: each step is a row of the measured table, found by
 * the start of its name and optionally renamed, or `skillsvault`, the
 * licences started in each window as the retention reader counted them.
 */
export function funnelSteps(artifacts, rows, windows) {
  const answer = String(artifacts?.funnel_steps ?? '').trim();
  if (answer === '') return null;
  const steps = [];
  for (const part of answer.split('>').map((step) => step.trim()).filter(Boolean)) {
    const [label, source] = part.includes('=') ? part.split('=').map((value) => value.trim()) : [part, part];
    if (/^skillsvault$/i.test(source)) {
      const started = artifacts?.retention?.started ?? null;
      const days = windows.map((window) => Number(/^(\d+)/.exec(window)?.[1] ?? NaN));
      steps.push({ name: label, values: days.map((day) => (started && Number.isFinite(day) ? started[day] ?? null : null)), source: 'SkillsVault' });
      continue;
    }
    const row = rows.find((candidate) => candidate.name.toLowerCase().startsWith(source.toLowerCase()));
    if (row) steps.push({ name: label, values: row.values, row: row.name });
  }
  return steps.length ? steps : null;
}

/** Every funnel the CRO log has read, oldest first, as the rates between its steps. */
export function funnelHistory(text, artifacts = {}) {
  if (typeof text !== 'string') return [];
  const reads = [];
  for (const part of text.split(/^#{2,4} /m)) {
    const heading = /^The funnel, read on (\d{1,2} \w+ 20\d\d)/i.exec(part);
    if (!heading) continue;
    const [header, ...rows] = firstTable(part);
    if (!header || rows.length < 2) continue;
    const windows = header.slice(1).map((cell) => cellText(cell));
    const all = rows.map((cells) => ({ name: cellText(cells[0]).replace(/\s*\([^)]*\)\s*$/, ''), values: cells.slice(1).map(cellNumber) }));
    // The licences step reads today's count, so only the steps in the log
    // itself are compared over time.
    const steps = (funnelSteps(artifacts, all, windows) ?? all).filter((step) => step.source !== 'SkillsVault');
    const column = windows.length - 1;
    const rates = steps.slice(1).map((step, index) => (steps[index].values[column] ? (step.values[column] ?? 0) / steps[index].values[column] : null));
    const date = new Date(`${heading[1]} UTC`);
    if (!Number.isNaN(date.getTime())) reads.push({ date: date.toISOString().slice(0, 10), rates });
  }
  return reads.sort((a, b) => a.date.localeCompare(b.date));
}

/** How many partners sit at each stage of the list: listed, drafted, sent, replied, live. */
export function partnerPipeline(text) {
  if (typeof text !== 'string') return null;
  const table = firstTable(text.split(/^## The list\s*$/m)[1] ?? text);
  const [header, ...rows] = table;
  if (!header) return null;
  const status = header.findIndex((cell) => /status/i.test(cellText(cell)));
  if (status < 0) return null;
  const pipeline = { listed: 0, drafted: 0, sent: 0, replied: 0, live: 0 };
  for (const cells of rows) {
    const text2 = cellText(cells[status]).toLowerCase();
    if (/\blive\b|signed|running/.test(text2)) pipeline.live += 1;
    else if (/repl|answered|responded/.test(text2)) pipeline.replied += 1;
    else if (/\bsent\b|contacted/.test(text2) && !/not sent/.test(text2)) pipeline.sent += 1;
    else if (/draft/.test(text2)) pipeline.drafted += 1;
    else pipeline.listed += 1;
  }
  return pipeline;
}
