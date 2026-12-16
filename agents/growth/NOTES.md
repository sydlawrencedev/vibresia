# Project-local notes

Anything here overrides the defaults in the agent's definition for this project only.
It never overrides the brand layer.

## How this project ships

**A routine's work is merged into `main` and deployed. It is not left in a pull
request.** The kit's routines open a pull request and stop there, so that a
person merges it. The owner decided on 16 December 2026 that this project's runs
go the whole way: the work is committed on a branch, merged into `main`, pushed
and deployed with `npx wrangler deploy`, and the deploy date is written in
`SEO_CHANGELOG.md` and in the run's report.

Why: this is a one-person project, the owner asked for the change to be live,
and the owner reads the site rather than a pull request. The review does not
disappear, it moves: the report says what the run did and what it parked, and
the owner reads that before and after the deploy.

What this does not change:

- Anything on the routine's own `needs_review` list (publishing to live CMS
  content, a template-level change across many pages) is still proposed, not
  shipped.
- The 7-day lock still parks a finding before anything is written for it.
- A run that changed nothing still reports `SHIP=none`, and says so in the
  report rather than in a pull request nobody opened.
- The run is still recorded with `node scripts/analytics.mjs record`.

## Targets

The growth targets live here. Set by the owner.

**None set yet.** The first CRO run (11 November 2026) could not judge any
change against a target, because there is no download target to judge it
against, only the measured baseline. The baselines that were measured, to
judge the next run against:

| Measure | Baseline, 28 days to 2026-11-11 | Source |
|---|---|---|
| Downloads, whole site | 236 | Worker `download_requested`, `properties.$lib = 'vibresia-web'` |
| Downloads, home page | 64 (27.0% of 237 visits) | Worker, `src` in `hero`, `after_gallery` |
| Downloads, share pages | 87 | Worker, `src` like `share_%` |
| Downloads, blog | 18 (30.5% of 59 visits) | Worker, `src` like `seo-...` for a blog slug |
| Downloads, comparison | 10 (13.2% of 76 visits) | Worker, `src` like `seo-...` for a comparison slug |
| Browser download clicks | 30 | `download_clicked` |
| Install command copies | 8 | `install_command_copied` |

The share page figure is a download count, not a rate. See the run note in
`agents/growth/memory/2026-11-11.md` for why a rate cannot be calculated
there until the share CTA carries a browser event.

## Things the next run must not forget

- Filter every query on `properties.$lib = 'vibresia-web'`. The PostHog
  project also carries `audiovane-web`.
- Use `$pageview` for visits. `page_view` is a legacy event that stopped on
  2026-11-04.
- Attribute downloads by the `src` parameter on the link. The `Referer`
  header is missing on 53% of downloads.
- The question-shaped pages are published under `/blog/` and are counted in
  the Blog type. Use `sitemaps/questions.xml` as the authority on a page's
  intended type.
- The PostHog query API on this project answers inline in the POST body.
  Polling `/api/projects/673583/query/{cache_key}/` returns 404.

## Learned

Entries are applied before every run of the owner's routines. `kept` is settled;
`trial` is being tried and is judged two runs later.

### kept, 2026-12-16: the T3 task runs the routines here, not the kit's runner

The kit's unattended Claude runner cannot run this project's routines: it
allows a Claude run only `node scripts/*`, and the routines use `curl`, `bash`
and `node ops/...`. Three attempts on 16 December 2026 were blocked on exactly
that. Recurring runs stay with the T3 task "Vibresia Daily Routines", which
the owner chose on 16 December 2026 instead of launchd. Do not try to make the
unattended runner work; record the run from the T3 task.

### kept, 2026-12-16: record every run with the one command

`node scripts/analytics.mjs record --kind routine --name <routine> --status
<completed|failed> --started <ISO> --ended <ISO>` writes the project's own
ledger and the kit's ledger the HUD reads, from one command. Until 16 December
2026 it wrote only the project's own, so the T3 task's runs never reached the
HUD and the page showed nothing but the blocked attempts.

### trial, 2026-12-16: read the SERP before recommending copy

The 8:46 run parked the SERP read because no `content/intent/<slug>.md` record
existed, and it could not tell whether a page had a ranking problem or a
click-through problem. The 13:02 run read the SERP for the two queries in the
band and could: `/blog/best-music-visualizer-for-mac-2026` is the first result
for its target query while its page row reads 22.8, so the page row is
impression weighted over a tail of queries, not the query that matters. Try
reading the SERP for the top three queries in the band every run, and judge the
opportunity from the query, not the page row. Judge it two runs later.
