/**
 * The scoreboard: how the module is doing, on the numbers that matter, and
 * whether they are getting better.
 *
 * **A founder who is new to the subject asks five things.** How am I doing
 * on the metrics that matter, where are the gaps, what closes them, what is
 * the platform doing for me and what does it need, and is it getting better
 * over time. The brief, the scoreboard and "done this week" answer the first,
 * second, fourth and fifth at a glance; the asks answer the third.
 *
 * **Every metric judges itself, and says when it cannot.** A value carries a
 * verdict (good, watch, bad) from its own direction over time, never from an
 * invented benchmark. A metric with no source says so and says how to
 * connect one.
 *
 * **Pure.** It reads the parts of the model that were already built.
 */

/** How many points a trend keeps. */
const MAX_POINTS = 12;

/**
 * The smallest number of readings before two readings may be called a trend.
 *
 * **A change is not a trend.** One reading is a fact, two are a change, and
 * three are the beginning of a direction. A page that says "going down"
 * after two readings is telling the reader more than the project knows.
 */
const MIN_READINGS = 3;

/**
 * The smallest sample a rate may be judged on.
 *
 * **A rate resting on a handful of things is a number, not a direction.**
 * Six answers, three licences or six conversions are real, and they do not
 * say where the number is going.
 */
const MIN_SAMPLE = 20;

/** A share as a percentage the page prints. */
function percent(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const pct = value * 100;
  return `${pct > 0 && pct < 2 ? pct.toFixed(2) : pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

/** A step's name inside a sentence: "Prompt copies" is "prompt copies", "SkillsVault" stays. */
function lower(name) {
  return /^[A-Z][a-z]+(?=\s|$)/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
}

/** The word a step is known by in a short label: "Website visitors" is "visitors". */
function abbr(name) {
  return String(name).trim().split(/\s+/).at(-1).toLowerCase();
}

/** A report that says it had nothing to do, in the words reports use. */
const NOTHING_TO_DO = /nothing to (?:do|report|change|fix)|no (?:findings|changes|issues) (?:to |were )?(?:found|needed)|nothing needed|no action needed|nothing was found/i;

/** A number the page prints. */
function count(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('en-GB') : '—';
}

/** A date the page prints, such as "10 Nov". */
function day(iso) {
  const date = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? String(iso) : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/**
 * Which way a series is moving: up, down or flat, comparing its last point
 * with its first. A move smaller than a twentieth of where it started is flat.
 */
export function direction(points) {
  const values = (points ?? []).map((point) => point.value).filter((value) => typeof value === 'number' && Number.isFinite(value));
  if (values.length < 2) return null;
  const first = values[0];
  const last = values.at(-1);
  const tolerance = Math.max(Math.abs(first) * 0.05, 1e-9);
  if (Math.abs(last - first) <= tolerance) return 'flat';
  return last > first ? 'up' : 'down';
}

/**
 * One metric.
 *
 * @param {object} spec
 * @param {Array<{at: string, value: number}>} [spec.points] oldest first
 * @param {'up'|'down'} [spec.better] which way is good
 * @param {'good'|'watch'|'bad'|'unknown'|null} [spec.verdict] overrides the trend's verdict
 * @param {{n: number, min?: number, label?: string}} [spec.sample] what the number rests on
 * @param {{title: string, prompt: string}} [spec.fix] what closes the gap
 */
export function metric({ id, label, short = null, value, sub = '', points = [], better = 'up', verdict = null, unit = '', action = null, note = null, sample = null, fix = null, word = null }) {
  const series = points.filter((point) => typeof point.value === 'number' && Number.isFinite(point.value)).slice(-MAX_POINTS);
  const moving = direction(series);
  const readings = series.length;
  // **How many things the number rests on.** A rate is only as steady as the
  // sample under it, and the sample is printed beside the number so the
  // reader can see it.
  const n = sample && typeof sample.n === 'number' ? sample.n : null;
  const min = sample && typeof sample.min === 'number' ? sample.min : MIN_SAMPLE;
  const sampleLabel = sample?.label ?? (n === null ? null : `${n}`);
  const tooSmall = n !== null && n < min;
  const tooFewReadings = readings >= 2 && readings < MIN_READINGS;
  const tooEarly = tooSmall || tooFewReadings;
  let judged = verdict;
  if (judged === null) {
    if (value === null || value === undefined || value === '—') judged = 'unknown';
    else if (moving === null || moving === 'flat' || tooEarly) judged = 'watch';
    else judged = moving === better ? 'good' : 'bad';
  }
  const zero = series.length > 1 && series.every((point) => point.value === 0);
  // **A number with nothing to compare it to says nothing about a
  // direction.** The tile shows the value and the verdict, and no word
  // about a trend that has not been read yet.
  const said = word ?? (zero ? 'Nothing yet'
    : tooEarly ? 'Too early to call'
    : moving === null
      ? (series.length === 1 ? 'First reading' : (judged === 'unknown' ? 'Not connected' : ''))
      : moving === 'flat' ? 'Holding steady' : moving === 'up' ? 'Going up' : 'Going down');
  return {
    id,
    label,
    short: short ?? label,
    value: value === null || value === undefined ? '—' : String(value),
    unit,
    sub,
    verdict: judged,
    trend: {
      points: series,
      direction: tooEarly ? null : moving,
      better,
      word: said,
      since: series.length ? day(series[0].at) : null,
      /** How many readings there are, and how many are needed to call a direction. */
      readings,
      /** The sample under the number, and the smallest one that may be judged. */
      sample: n,
      min,
      sample_label: sampleLabel,
      tooEarly,
      /** Why the direction is not being called, in words. */
      note: tooSmall
        ? `Luros needs ${min} before it can call this a direction.`
        : tooFewReadings
          ? `Only ${readings} reading${readings === 1 ? '' : 's'} so far. Luros needs ${MIN_READINGS} before it can call this a direction.`
          : null,
    },
    action,
    note,
    fix,
  };
}

/** The metric that says a source is not connected, and how to connect it. */
function unconnected(id, label, sub, prompt) {
  return metric({ id, label, value: null, sub, verdict: 'unknown', action: { title: `Connect ${label.toLowerCase()}`, prompt } });
}

/** Monday of a date's week, as YYYY-MM-DD. */
function weekOf(iso) {
  const at = Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(at)) return null;
  const date = new Date(at);
  return new Date(at - ((date.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
}

/** The last `n` Mondays up to `now`, oldest first. */
function lastWeeks(now, n) {
  const monday = weekOf(now.toISOString());
  return Array.from({ length: n }, (_, index) => new Date(Date.parse(`${monday}T00:00:00Z`) - (n - 1 - index) * 7 * 86400000).toISOString().slice(0, 10));
}

/** The SEO / GEO module's numbers. */
export function searchScoreboard(model) {
  const scopes = model.ai_visibility?.scopes ?? [];
  const overall = scopes.find((scope) => /^overall$/i.test(scope.scope)) ?? null;
  const assistants = scopes.filter((scope) => /chatgpt|gemini|claude|perplexity|copilot|google/i.test(scope.scope) && typeof scope.mentioned_pct === 'number');
  const citations = model.trend?.citations ?? [];
  const answers = overall?.answers ?? null;
  const small = typeof answers === 'number' && answers < 20 ? `Early signal: only ${answers} answers checked so far.` : null;
  const weeks = model.trend?.weeks ?? [];
  const history = model.sitemap?.history ?? [];
  const pages = model.sitemap?.pages ?? history.at(-1)?.pages ?? null;
  // **What closes the gap on a mention.** The AI visibility routine is what
  // moves it, so the page says so rather than stopping at the number.
  const visibilityFix = (what, value) => ({
    title: 'WHAT TO CHANGE',
    prompt: `My AI answers ${what} are at ${value}%. Look at the AI visibility report in this project and tell me the one change that would raise it. Make that change in a pull request for me to review, and tell me what you left alone.`,
  });
  return [
    metric({
      id: 'ai-named',
      label: 'AI answers that mention you',
      short: 'AI mentions you',
      value: overall && typeof overall.mentioned_pct === 'number' ? `${overall.mentioned_pct}%` : null,
      sub: assistants.length ? assistants.map((scope) => `${scope.scope} ${scope.mentioned_pct}%`).join(' · ') : 'When a buyer asks an AI assistant about your market.',
      points: citations.map((point) => ({ at: point.date, value: point.mentioned_pct })),
      note: small,
      sample: typeof answers === 'number' ? { n: answers, min: 20, label: `${answers} answers checked` } : null,
      fix: visibilityFix('that mention you', overall?.mentioned_pct ?? 0),
    }),
    metric({
      id: 'ai-linked',
      label: 'AI answers that link to your site',
      short: 'AI links to you',
      value: overall && typeof overall.cited_pct === 'number' ? `${overall.cited_pct}%` : null,
      sub: 'A link sends the buyer to you; a mention only names you.',
      points: citations.map((point) => ({ at: point.date, value: point.cited_pct })),
      note: small,
      sample: typeof answers === 'number' ? { n: answers, min: 20, label: `${answers} answers checked` } : null,
      fix: visibilityFix('that link to your site', overall?.cited_pct ?? 0),
    }),
    weeks.length
      ? metric({
        id: 'clicks',
        label: 'Clicks from Google, last week',
        short: 'Google clicks / week',
        value: count(weeks.at(-1).clicks),
        sub: `${count(weeks.at(-1).impressions)} times shown in search results`,
        points: weeks.map((week) => ({ at: week.week_start, value: week.clicks })),
        fix: {
          title: 'WHAT TO CHANGE',
          prompt: 'My Google clicks are not moving. Read the SEO report in this project and tell me the one page or topic to work on next, then make that change in a pull request for me to review.',
        },
      })
      : unconnected('clicks', 'Clicks from Google', 'Search Console is not connected, so Luros cannot see your Google clicks yet.', 'Help me connect Google Search Console to Luros for this project, step by step, so the HUD can show my clicks and impressions.'),
    metric({
      id: 'pages',
      label: 'Pages search engines can find',
      short: 'Pages findable',
      value: pages === null ? null : count(pages),
      sub: history.length > 1 ? `${count(history[0].pages)} on ${day(history[0].date)}` : 'Read from your sitemap each week.',
      points: history.map((point) => ({ at: point.date, value: point.pages })),
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: 'Read the SEO audit in this project and tell me which pages are not being found by search engines, and what to do about the three that matter most. Make the change in a pull request for me to review.',
      },
    }),
  ];
}

/** The social module's numbers. */
export function socialScoreboard(content, now) {
  const posts = Array.isArray(content?.posts) ? content.posts : [];
  const weeks = lastWeeks(now, 8);
  const since = Date.parse(`${weeks[4]}T00:00:00Z`);
  const published = posts.filter((post) => post.when === 'published' && Date.parse(`${post.date}T00:00:00Z`) >= since).length;
  const ready = posts.filter((post) => post.when === 'soon' || post.when === 'later');
  const overdue = posts.filter((post) => post.when === 'overdue').length;
  const perWeek = (test) => weeks.map((week) => ({ at: week, value: posts.filter((post) => post.date && weekOf(post.date) === week && test(post)).length }));
  return [
    metric({
      id: 'published',
      label: 'Posts published, last 4 weeks',
      short: 'Posted, 4 weeks',
      value: count(published),
      sub: published === 0 ? 'Nothing is marked as published. Luros drafts; you post.' : 'Marked as published in your calendar.',
      points: perWeek((post) => post.when === 'published'),
      // **Nothing published yet is a gap, not a fall.** It says "nothing
      // yet", and the overdue draft count below is what says it is late.
      verdict: published === 0 && posts.length ? 'watch' : null,
      sample: { n: published, min: 3, label: `${published} posts published` },
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: `The social module has ${ready.length} drafts ready and ${overdue} overdue. Read the social week report in this project and tell me what to publish first and what to drop. Update the calendar in a pull request for me to review.`,
      },
    }),
    metric({
      id: 'ready',
      label: 'Drafts ready to post',
      short: 'Drafts ready',
      value: count(ready.length),
      sub: ready[0] ? `Next: ${ready[0].channel}, ${day(ready[0].date)}` : 'The next social week writes more.',
      points: perWeek(() => true),
      verdict: ready.length ? 'good' : 'watch',
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: 'Read the social week report in this project and tell me which of the drafted posts are worth publishing this week, and which to drop. Update the calendar in a pull request for me to review.',
      },
    }),
    metric({
      id: 'overdue',
      label: 'Drafts past their date',
      short: 'Overdue drafts',
      value: count(overdue),
      sub: overdue ? 'Post them late, mark them posted, or drop them.' : 'Nothing has slipped.',
      better: 'down',
      verdict: overdue ? 'bad' : 'good',
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: `There are ${overdue} social drafts whose dates have passed and that are not marked published. Ask me, one at a time, whether each went out, should go out late, or should be dropped, then update the calendar in a pull request for me to review.`,
      },
    }),
    unconnected('reach', 'Reach and followers', 'Luros cannot read LinkedIn or X numbers yet.', 'Help me give Luros my LinkedIn and X numbers each week (impressions, followers, clicks) so the social HUD can show whether my posts are working. Tell me the simplest way, and do the parts you can.'),
  ];
}

/** The conversion module's numbers. */
export function conversionScoreboard(funnel, history, retention) {
  const metrics = [];
  if (!funnel || funnel.stages.length < 2) {
    return [unconnected('rate', 'Visitors who become customers', 'No funnel has been read yet.', 'Help me set up the Luros conversion funnel for this project: which steps a visitor takes to become a customer, and where each is counted.')];
  }
  const column = funnel.windows.length - 1;
  const [top, next, last] = funnel.stages;
  const window = funnel.windows[column].replace(/\s*\(.*$/, '');
  const rate = top.values[column] ? (next.values[column] ?? 0) / top.values[column] : null;
  metrics.push(metric({
    id: 'step-1',
    label: `${top.name} → ${lower(next.name)}`,
    short: `${abbr(top.name)} → ${abbr(next.name)}`,
    value: percent(rate),
    sub: `${count(next.values[column])} of ${count(top.values[column])} in ${window}`,
    points: (history ?? []).map((read) => ({ at: read.date, value: read.rates[0] })),
    note: funnel.caveats?.length ? 'Some visitors are your own routines, so the real rate is higher.' : null,
    sample: { n: next.values[column] ?? 0, min: 20, label: `${count(next.values[column])} ${lower(next.name)} from ${count(top.values[column])} ${lower(top.name)}` },
    fix: {
      title: 'WHAT TO CHANGE',
      prompt: `Only ${count(next.values[column])} of ${count(top.values[column])} ${lower(top.name)} turn into ${lower(next.name)} in ${window}. Read the conversion report in this project, tell me where on the page people stop, and change that one thing. Make the change in a pull request for me to review.`,
    },
  }));
  if (last) {
    const second = next.values[column] ? (last.values[column] ?? 0) / next.values[column] : null;
    metrics.push(metric({
      id: 'step-2',
      label: `${next.name} → ${lower(last.name)}`,
      short: `${abbr(next.name)} → ${abbr(last.name)}`,
      value: percent(second),
      sub: `${count(last.values[column])} of ${count(next.values[column])} in ${window}`,
      points: (history ?? []).map((read) => ({ at: read.date, value: read.rates[1] })).filter((point) => typeof point.value === 'number'),
      note: last.source === 'SkillsVault' ? 'A licence can start without a prompt copy, so this can read high.' : null,
      sample: { n: last.values[column] ?? 0, min: 10, label: `${count(last.values[column])} ${lower(last.name)} from ${count(next.values[column])} ${lower(next.name)}` },
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: `Only ${count(last.values[column])} of ${count(next.values[column])} ${lower(next.name)} become ${lower(last.name)}. Read the conversion report in this project and tell me what stops people at that step, and what to change. Make the change in a pull request for me to review.`,
      },
    }));
    metrics.push(metric({
      id: 'customers',
      label: `${last.name}, ${window}`,
      short: `${abbr(last.name)}, ${window}`,
      value: count(last.values[column]),
      sub: (retention?.cohorts ?? []).length ? `By week started: ${(retention.cohorts).map((cohort) => cohort.size).join(', ')}` : 'The end of your funnel.',
      points: (retention?.cohorts ?? []).map((cohort) => ({ at: cohort.week, value: cohort.size })),
    }));
  }
  const pages = (funnel.by_page ?? []).filter((row) => typeof row.rate === 'number' && (row.views ?? 0) >= 100);
  if (pages.length) {
    const best = [...pages].sort((a, b) => b.rate - a.rate)[0];
    const worst = [...pages].sort((a, b) => b.views - a.views).find((row) => row.rate === 0) ?? null;
    const converted = typeof best.conversions === 'number' ? best.conversions : Math.round((best.rate ?? 0) * (best.views ?? 0));
    metrics.push(metric({
      id: 'pages',
      label: 'Best page type',
      short: `Best: ${best.type} pages`,
      value: percent(best.rate),
      sub: worst ? `Gap: ${worst.type} pages, ${count(worst.views)} readers, no conversions` : 'Every page type converts.',
      verdict: worst ? 'watch' : 'good',
      sample: { n: converted, min: 20, label: `${count(converted)} of ${count(best.views)} readers` },
      fix: worst
        ? {
          title: 'WHAT TO CHANGE',
          prompt: `${worst.type} pages have ${count(worst.views)} readers and no conversions, while ${best.type} pages convert at ${percent(best.rate)}. Read the conversion report in this project and tell me the one change to make to ${worst.type} pages. Make that change in a pull request for me to review.`,
        }
        : null,
    }));
  }
  return metrics.slice(0, 4);
}

/** The lifecycle module's numbers. */
export function lifecycleScoreboard(retention, missing = []) {
  const metrics = [];
  const cohorts = retention?.cohorts ?? [];
  if (!retention || retention.unavailable || cohorts.length === 0) {
    metrics.push(unconnected('retention', 'Customers still using it', retention?.unavailable || 'Retention is not connected yet.', 'Set up retention for the Luros lifecycle module. Ask me where it should come from (SkillsVault, a file I export, or not yet), set it up, run node scripts/retention.mjs and show me the table.'));
  } else {
    const known = cohorts.filter((cohort) => typeof cohort.retained[1] === 'number');
    const kept = known.reduce((sum, cohort) => sum + cohort.retained[1], 0);
    const size = known.reduce((sum, cohort) => sum + cohort.size, 0);
    metrics.push(metric({
      id: 'week-1',
      label: 'Still using it a week later',
      short: 'Still using it, week 1',
      value: size ? percent(kept / size) : null,
      sub: size ? `${kept} of ${size} ${retention.subject}${kept / size < 0.25 ? '. Most stop within the first week' : ''}` : 'No cohort is a week old yet.',
      points: known.map((cohort) => ({ at: cohort.week, value: cohort.retained[1] / cohort.size })),
      // **Fewer than one in four still using it is a gap**, whichever way the
      // newest cohort moved.
      verdict: size && kept / size < 0.25 ? 'bad' : null,
      sample: { n: kept, min: 10, label: `${kept} of ${size} ${retention.subject}` },
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: `Only ${kept} of ${size} ${retention.subject} are still using it a week later. Read the customer journey review in this project and tell me why they stop, and the one change that would keep more of them. Make that change in a pull request for me to review.`,
      },
    }));
    metrics.push(metric({
      id: 'starts',
      label: `New ${retention.subject} per week`,
      value: count(cohorts.at(-1).size),
      sub: `${count(retention.total)} in all, from ${retention.source}`,
      points: cohorts.map((cohort) => ({ at: cohort.week, value: cohort.size })),
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: `New ${retention.subject} start at ${count(cohorts.at(-1).size)} a week. Read the customer journey review in this project and tell me where the people who could have become customers came from, and what to do about it.`,
      },
    }));
  }
  metrics.push(unconnected('rating', 'Review rating', 'Luros does not read your review scores yet.', 'Help me give Luros my review ratings (G2, Capterra, Trustpilot or wherever my customers review me) so the lifecycle HUD can show them over time.'));
  if (missing.includes('owned_list_url')) {
    metrics.push(metric({ id: 'list', label: 'Email list', value: 'None', sub: 'There is no list for a newsletter to go to.', verdict: 'bad', action: { title: 'Start a list', prompt: 'Help me decide whether Luros should start an email list for my product, and if so, set one up and record the address readers subscribe at.' } }));
  }
  return metrics.slice(0, 4);
}

/** How many drafts an ask says are ready to send, or null when it says none. */
export function readyToSend(asks = []) {
  const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  for (const ask of Array.isArray(asks) ? asks : []) {
    const text = `${ask?.title ?? ''} ${ask?.detail ?? ''}`;
    const found = /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,3})\b[^.]{0,24}?\b(drafts?|emails?|messages?)\b/i.exec(text);
    if (found === null) continue;
    const n = words[found[1].toLowerCase()] ?? Number(found[1]);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/** The distribution module's numbers. */
export function distributionScoreboard(pipeline, surfaces, { ready = null } = {}) {
  const metrics = [];
  if (pipeline) {
    const contacted = pipeline.sent + pipeline.replied + pipeline.live;
    // **"53 drafted" and "the two drafts" are different numbers.** One is
    // every partner with a draft on the list; the other is how many are
    // written and ready to send. The page says both, so the two never
    // contradict each other.
    const waiting = ready === null ? pipeline.drafted : Math.max(0, pipeline.drafted - ready);
    metrics.push(metric({
      id: 'contacted',
      label: 'Partners contacted',
      short: 'Partners contacted',
      value: count(contacted),
      sub: ready === null
        ? `${count(pipeline.drafted)} drafted and waiting · ${count(pipeline.replied)} replied`
        : `${count(ready)} ready to send, ${count(waiting)} waiting · ${count(pipeline.replied)} replied`,
      verdict: contacted === 0 && pipeline.drafted ? 'bad' : null,
      fix: pipeline.drafted
        ? {
          title: 'WHAT TO CHANGE',
          prompt: `There are ${pipeline.drafted} drafted partner emails waiting to be sent${ready === null ? '' : `, and ${ready} of them are ready to send now`}. Read the partner prospecting report in this project and tell me which of them are worth sending now and which to drop. Send the ones I agree to, in a pull request for me to review.`,
        }
        : null,
    }));
    metrics.push(metric({ id: 'live', label: 'Partners live', value: count(pipeline.live), sub: `${count(pipeline.listed + pipeline.drafted)} more on the list`, verdict: pipeline.live ? 'good' : 'watch' }));
  }
  if (surfaces?.length) {
    const latest = surfaces.at(-1);
    metrics.push(metric({
      id: 'agents',
      label: 'AI agent tasks completed',
      short: 'AI agent tasks done',
      value: percent(latest.finished / latest.run),
      sub: `${latest.finished} of ${latest.run} tasks an AI agent tried on your site`,
      points: surfaces.map((point) => ({ at: point.date, value: point.finished / point.run })),
      sample: { n: latest.finished, min: 10, label: `${latest.finished} of ${latest.run} agent tasks` },
      fix: {
        title: 'WHAT TO CHANGE',
        prompt: `AI agents completed ${latest.finished} of ${latest.run} tasks on my site. Read the agent surface report in this project and tell me what stopped the rest, and what to change so more of them finish. Make the change in a pull request for me to review.`,
      },
    }));
  }
  return metrics;
}

/** The paid media module's numbers. */
export function adsScoreboard() {
  return [
    metric({
      id: 'campaigns',
      label: 'Campaigns live',
      value: '0',
      sub: 'Expected: nothing runs until a media plan is agreed.',
      // **Nothing running is not a broken connection.** It says so in words,
      // so the tile does not point at something that is not there.
      verdict: 'watch',
      word: 'Nothing yet',
      note: 'Nothing is ever spent without your OK.',
    }),
    unconnected('spend', 'Ad spend and results', 'No ad account is connected. Nothing is ever spent without your OK.', 'Help me write a media plan for Luros paid media for this project: the objective, the budget and where to advertise. Ask me only what you cannot find in the project.'),
  ];
}

/**
 * How the module is doing, in a word and a sentence, from its own numbers.
 *
 * **The outcome leads; the platform's health follows.** A failing routine is
 * the platform's to fix, so it is the last thing the brief says, not the
 * first.
 */
export function scoreVerdict(metrics) {
  const known = metrics.filter((item) => item.verdict !== 'unknown');
  const bad = known.filter((item) => item.verdict === 'bad');
  const good = known.filter((item) => item.verdict === 'good');
  if (known.length === 0) return { tone: 'warn', headline: 'GETTING STARTED' };
  if (bad.length === 0 && good.length) return { tone: 'good', headline: 'ON TRACK' };
  if (bad.length > good.length) return { tone: 'bad', headline: 'NEEDS ATTENTION' };
  return { tone: 'warn', headline: 'MIXED' };
}

/** The first sentence worth reading in a report, for "done this week". */
export function reportSummary(text) {
  const body = String(text ?? '').replace(/\r\n/g, '\n');
  // **The report's own one-line answer, when it has one**, then its first
  // real paragraph: no headings, rules, tables, lists or "Key: value" lines.
  const preferred = /^#{1,4}\s*(?:\d+[.)]\s*)?(?:the )?(?:short version|outcome|headline|summary|in one line|.+, in one line)[^\n]*\n([\s\S]*?)(?=^#{1,4}\s|$(?![\s\S]))/im.exec(body)?.[1];
  const usable = (chunk) => chunk.split('\n').map((line) => line.trim())
    .filter((line) => line && !/^(?:#|---|\||[-*]\s|\d+[.)]\s|>)/.test(line) && !/^\*\*[^*]{1,40}:\*\*/.test(line) && !/^\*\*[^*]{1,40}:\*\*\s*\S/.test(line));
  // **Only a report's own short answer is quoted.** A sentence picked from
  // the middle of a report reads as noise.
  if (!preferred) return '';
  const paragraphs = preferred.split(/\n\s*\n/).map((chunk) => usable(chunk).join(' ')).filter((chunk) => chunk.length >= 30);
  const sentence = (paragraphs[0] ?? '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/)[0] ?? '';
  return sentence.length > 220 ? `${sentence.slice(0, 219)}…` : sentence;
}

/**
 * What Luros did for the reader this week, and what it does next.
 *
 * **Work, not only failures, and what it found, not what it is for.** Each
 * routine that ran in the last seven days is listed once, with the result
 * the run found — "found three pages to improve", "there was nothing to
 * do" — rather than a description of what the routine always does. A run
 * that failed is listed as failed, because a week that hides a failure
 * hides the one thing the reader has to know.
 *
 * @param {object} parts
 * @param {Array<object>} parts.records this module's runs, oldest first
 * @param {Array<object>} parts.routines the routines panel's items
 * @param {(runId: string) => string|null} parts.reportFor the text of a run's report
 * @param {Array<string>} [parts.extra] sentences of the module's own, such as drafts written
 */
export function workDone({ records = [], routines = [], reportFor = () => null, describe = () => null, extra = [], now = new Date() }) {
  const since = now.getTime() - 7 * 86400000;
  const titles = new Map((routines ?? []).map((item) => [item.name, item.title || item.name]));
  const failures = new Map((routines ?? []).map((item) => [item.name, item.failure ?? null]));
  const latest = new Map();
  for (const record of records ?? []) {
    if (record.status !== 'completed' && record.status !== 'failed') continue;
    if (Date.parse(record.started_at) < since) continue;
    const previous = latest.get(record.name);
    // **One row per routine, from its most recent run.** A routine that ran
    // three times this week is one thing done, and the run to report is the
    // last one.
    if (!previous || String(record.started_at) > String(previous.started_at)) latest.set(record.name, record);
  }
  const rows = [...latest.values()]
    .sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))
    .map((record) => {
      const failed = record.status === 'failed';
      const text = failed ? '' : (reportFor(String(record.id)) ?? '');
      const finding = failed ? '' : (reportSummary(text) || '');
      return {
        title: titles.get(record.name) ?? record.name,
        status: failed ? 'failed' : 'completed',
        // **What the run found, in one line.** The routine's own description
        // is what it always does, and it is not what happened this week.
        what: failed
          ? `It failed. ${failures.get(record.name)?.plain ?? 'The run did not finish.'}`
          : finding || (NOTHING_TO_DO.test(text) ? 'It ran, and there was nothing to do.' : (text ? 'It ran and wrote its report.' : 'It ran. It has nothing to report yet.')),
        finding: finding || null,
        about: describe(record.name) || null,
        at: String(record.ended_at ?? record.started_at),
        run_id: String(record.id),
      };
    });
  const completed = (records ?? []).filter((record) => record.status === 'completed' && Date.parse(record.started_at) >= since).length;
  const next = (routines ?? []).filter((item) => item.next_run_at && Date.parse(item.next_run_at) - now.getTime() < 8 * 86400000)
    .sort((a, b) => String(a.next_run_at).localeCompare(String(b.next_run_at)))
    .slice(0, 4).map((item) => ({ title: item.title || item.name, at: item.next_run_at }));
  return {
    /** How many runs finished in the last seven days. */
    completed,
    /** One row per routine that finished. */
    items: rows.filter((row) => row.status === 'completed').slice(0, 8),
    /** The runs that did not finish, shown as failed. */
    failed: rows.filter((row) => row.status === 'failed').slice(0, 4),
    extra: extra.filter(Boolean),
    next,
  };
}

/**
 * The brief: the outcome first, what Luros did, what needs the reader, and
 * the platform's own health last.
 *
 * **Every number here is the number the page shows elsewhere.** The brief
 * says how many things were done, and "done this week" lists exactly that
 * many; it says how many things need the reader, and the gate panel counts
 * exactly those.
 */
export function scoreBrief({ metrics, work, attention, routines = [], label = 'this module' }) {
  const verdict = scoreVerdict(metrics);
  const sentences = [];
  for (const item of metrics.filter((entry) => entry.verdict !== 'unknown').slice(0, 2)) {
    // **A metric with nothing to compare it to has no word to add.** The
    // sentence says the number and stops.
    const word = item.trend?.word ? ` (${item.trend.word.toLowerCase()})` : '';
    sentences.push(`${item.label}: ${item.value}${word}.`);
  }
  if (sentences.length === 0) sentences.push(`Nothing in ${label} is measured yet.`);
  const did = (work?.items?.length ?? 0) + (work?.extra?.length ?? 0);
  if (did) sentences.push(`Luros did ${did} thing${did === 1 ? '' : 's'} for you this week.`);
  const failedRuns = work?.failed?.length ?? 0;
  if (failedRuns) sentences.push(`${failedRuns} run${failedRuns === 1 ? '' : 's'} did not finish.`);
  const you = attention?.total ?? 0;
  sentences.push(you ? `${you} ${you === 1 ? 'thing needs' : 'things need'} you.` : 'Nothing needs you.');
  const items = Array.isArray(routines) ? routines : [];
  const runs = items.reduce((sum, item) => sum + (item.runs_30d || 0), 0);
  const failed = items.reduce((sum, item) => sum + (item.failed_30d || 0), 0);
  const failing = items.filter((item) => item.last_status === 'failed').length;
  return {
    tone: verdict.tone,
    headline: verdict.headline,
    text: sentences.join(' '),
    health: {
      runs,
      failed,
      ok: runs - failed,
      failing,
      // **A green chip means nothing failed.** A run that failed and a
      // routine that still needs fixing are different things, and the chip
      // says which.
      tone: failing === 0 && failed === 0 ? 'good' : (runs && (runs - failed) / runs < 0.5 ? 'bad' : 'warn'),
      text: runs
        ? `${runs - failed} of ${runs} runs worked in 30 days${failing ? ` · ${failing} routine${failing === 1 ? '' : 's'} to fix` : ''}`
        : 'No runs recorded in 30 days',
    },
  };
}
