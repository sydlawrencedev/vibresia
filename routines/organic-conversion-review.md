---
name: organic-conversion-review
title: Organic conversion review
version: 1.0.0
description: Put search and conversion side by side per page type, so a search change is judged on the people who downloaded, not only the clicks.
requires:
  agents:
    - growth
    - content-brand
  skills:
    - analytics-tracking
    - page-cro
    - seo-analysis
  questions:
    - ops_dir
    - analytics_host
    - analytics_project
    - english
    - regulatory_line
questions:
  - id: cro_log
    prompt: Where should the weekly CRO log be written?
    default: docs/cro-log.md
  - id: baseline_doc
    prompt: Where does the project record its conversion definitions?
    default: docs/organic-acquisition-baseline.md
---

# Organic conversion review (weekly)

**Status:** it runs as a second step of the weekly `conversion-rate-optimisation` routine, so it needs no runner of its own. It is live once that routine's runner calls it and the first report has passed the dry-run check at the bottom.

## What it adds

The existing routines measure search (impressions, position, CTR) and, separately, conversion. This one puts the two side by side per page type, so an SEO change is judged on whether it brought people who downloaded the app, not only on clicks. It reads data and proposes changes. **It never deploys.**

## Vibresia's funnel is a download

There is no signup and no onboarding. The conversion is a download of the
app, and the events that make it up are `download_clicked` (the browser),
`install_command_copied` (the browser), and `download_requested` (the
Worker). The search pages under `/blog/` and `/comparison/` are the pages
that bring people who download; `/` is where they land.

## Inputs (reuse; do not build a second exporter)

1. Search data: the project's own GSC export. Record the latest complete date in the export and the row cap. CTR in that JSON is 0–100.
2. Conversions: analytics project 673583 at https://us.i.posthog.com. Count both the browser and the Worker-side download events, deduplicated by person. Definitions, the query and its known limits are in `docs/organic-acquisition-baseline.md`.
3. First value: the first download, by the same people, within 28 days of the visit.
4. Locks and freezes: the project's lock script. Experiment freezes outrank the 7-day lock.

## Each run (weekly, straight after the CRO check)

1. **Data health first.** Is the GSC export complete to its stated date? Did a download event fire in the last 7 days? What share has `landing_page` and `landing_referrer`? If any check fails, the report says so at the top and the queue is empty.
2. **Baseline table, by page type** (the project's own page types): search clicks and impressions, organic-referrer downloads, all downloads, attribution coverage. Keep the search numbers and the analytics numbers in separate columns; never divide one by the other as if they were a cohort.
3. **Signal gate.** A page type needs **10 organic downloads** in the 28-day window, and a single page needs **5**, before the report draws any conclusion about it. Below that it says "insufficient signal". Every conclusion prints its raw counts beside it, because at these volumes one person moves a rate by 10 points or more. Expect some calls to reverse; say so when one does.
4. **Review queue**, at most 3 candidates. Each one has: page and query evidence, download evidence or "unknown", the proposed change, primary metric, guardrail, review window, and a keep, revert or inconclusive rule. Skip anything locked or frozen. Order: existing ranking pages with a snippet or conversion-path gap; then untargeted query clusters on existing pages; then a new page, only when the live SERP and the coverage check justify it.
5. **Copy.** Every user-facing word in a proposed change (titles, meta, headings, body, FAQ, anchor text) comes from the content-brand subagent, with `agents/content-brand/AGENTS.md` (any credentials redacted), `SOUL.md` and `PRE_MERGE_CHECKLIST.md` in its prompt, the same as the daily harvest. The routine does code, schema and links.
6. **Applying a change.** Changes land on main the same way as the harvest's. Nothing goes live until the owner runs the project's deploy check, checks it and deploys by hand. A merge is not a deploy. Record the deploy date and SHA before starting any review window.
7. **Report.** Append an `## Organic acquisition` section to `docs/cro-log.md`, the same file the CRO check writes. Include no user identifiers, emails or personal data.

## Rules

- none. No provider or product recommendations.
- No keyword stuffing, URL changes made only to match a query, cosmetic date bumps, or traffic forecasts.
- A zero-download page with little traffic has not failed; it is under the gate.

## Decisions

| # | Decision | Answer |
|---|---|---|
| 1 | Approval and deploy | The owner runs the deploy check, verifies, and deploys manually. The routine never deploys; main is not production. |
| 2 | Cadence and runner | Weekly, as a step of the CRO routine's run. |
| 3 | Report destination | The weekly CRO file, `docs/cro-log.md`. |
| 4 | Signal gates | 10 organic downloads per page type, 5 per page, over 28 days, with raw counts always shown. |
| 5 | Copy ownership | The content-brand subagent. |
| 6 | First-value event | The project's first download. |

**Dry-run check before relying on it:** the first report must respect any experiment freeze, show the data-health block, and be allowed to say "no action".
