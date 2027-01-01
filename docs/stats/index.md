# Original statistics

The published statistics, one row each. The `original-statistics` routine adds
a row when it publishes a new metric and updates the "last refreshed" date
when it re-runs the same one.

A number is only publishable when it clears the privacy gate in
`routines/original-statistics.md`: aggregates only, a cohort of at least 50
people, no sensitive categories, and a method file recording the cohort, the
date and the exact query.

A URL never changes. When the numbers update, add a dated update section to
the page rather than republishing under a new path.

## Published

| Metric | URL | Published | Last refreshed | Cohort |
|---|---|---|---|---|
| What people look for when they look for a Mac music visualiser | https://vibresia.com/stats/data/what-mac-music-visualiser-visitors-look-for | 2026-11-12 | 2026-11-12 | 660 people |

## In progress

| Metric | Question it answers | Status |
|---|---|---|
| Which built-in scene people use | Of people who changed scene, which vibescape did they use? | Draft 2027-01-01, not published. Needs the owner's sign-off. `drafts/2027-01-which-scene.md`. Cohort 214 people, 2026-10-01 to 2027-01-01. |

## Sign-off

The first publication went live on 2026-11-12 while its method file still said "awaiting the owner's written sign-off". The owner confirmed it, as drafted, on 2026-12-16 (in the Luros setup session). The sign-off therefore came after publication, and that is recorded here rather than hidden. Later runs on the same metric need none unless the method changes.

## Plans

- [2026-Q4 shortlist](plans/2026-Q4-shortlist.md), written 2026-12-16.

## Notes

- The first publication needs the owner's written sign-off on the draft.
  Later runs on the same metric need none unless the method changes.
- `/stats/*` pages that restate published government or industry figures are
  not original statistics. They are excluded from this index.
- The data source is PostHog, project `673583`, not Supabase. The routine's
  `data_source` question defaults to `supabase` and that default is wrong for
  this project. The Mac app reports into the same project but its cohort is 16
  installs, below the privacy gate's floor of 50, so nothing app-side is
  publishable. The website surface is the only source that clears the gate.
- The privacy policy now covers aggregate publication. `site/privacy.html` has
  a section, "Aggregate figures we publish", saying that aggregate counts are
  published under `/stats/data`, that every published number stands for a group
  of at least fifty people, that nothing identifying a visitor goes into them,
  that each page carries its method and its machine-readable numbers, and that
  a reader can ask for their visits to be taken out of the count. The first
  publication's privacy gate rule 4 is closed.
- The figures are published under **CC BY 4.0**
  (`https://creativecommons.org/licenses/by/4.0/`), chosen by the owner on
  2026-11-12. The code stays MIT licensed; the figures are a separate work with
  their own licence.
