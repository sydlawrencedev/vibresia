# Notes for `content-brand`

Project-local overrides for the Content Brand agent. **These beat anything
written in `AGENTS.md` for this project.** They do not touch the autonomy of a
routine, its review list, the brand layer or the project's permissions.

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
- A run that changed nothing still reports `SHIP=none`.
- The run is still recorded with `node scripts/analytics.mjs record`.

## The routine this agent owns

`fact-routing`: find every page still stating an old, retired or overdue claim,
and change it to what the sources say now. It is the routine that owns the
competitor records in `content/data/competitors.json` and the app records in
`content/data/music-apps.json`.

## Learned

Entries are applied before every run of the owner's routines. `kept` is settled;
`trial` is being tried and is judged two runs later.

### kept, 2026-12-16: a quote is a fingerprint, so it must be copied exactly

A quote in a record proves the source still says the thing. Two of the TikTok
quotes carried a serial comma the page does not have ("dissolving, and more"
against "dissolving and more"), which is a different string and made two
correct facts look wrong. Copy the sentence as the page writes it, including
the punctuation, and re-read a page that is rendered by script in a browser
before quoting it: `scripts/check-sources.mjs` cannot see the words, and it now
reports such a page as unconfirmed rather than failing.

### kept, 2026-12-16: a claim the source no longer makes is dropped, not softened

SideFX restructured its Houdini page into a comparison table. The facts still
held, so the quotes were taken from the table. One claim did not: that digital
assets created in Apprentice cannot be used with Houdini Engine, which the page
no longer says in any form. It was dropped rather than kept with a weaker
quote. A claim without a source on the page is not a claim.
