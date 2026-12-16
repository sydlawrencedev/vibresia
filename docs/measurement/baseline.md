# Measurement baseline

Captured 16 December 2026 for https://vibresia.com. The window is the closed 28 days
19 November to 16 December 2026. The previous window is 22 October to 18 November.

## Sources and what was verified

| Source | Access | Verified |
|---|---|---|
| Search Console, `sc-domain:vibresia.com` | Connect Google key in the machine's Luros store, read-only | Read 154 query and page rows on 16 December 2026 |
| PostHog, project 673583 at `us.i.posthog.com` | Personal API key in the main checkout's gitignored `VisualiserMac/.env` | HogQL read on 16 December 2026 |
| GA4 | Not used. The site sends to PostHog | Recorded as a gap, not a zero |
| AI assistants | Needs a one-time browser sign-in (`node scripts/assistant-browser.mjs --sign-in`) | Not done yet. See `.luros/setup-progress.json` |

## Search Console

| Window | Clicks | Impressions |
|---|---|---|
| 19 Nov to 16 Dec 2026 | 64 | 2,198 |
| 22 Oct to 18 Nov 2026 (query rows only) | 5 | 135 |

The previous window is built from query and page rows, which Search Console anonymises
below a floor, so it understates the true total. Read the comparison as direction, not a
rate of growth. The current window's page totals are 65 clicks and 2,405 impressions.

Branded queries (`vibresia`) account for 26 of the 29 query-level clicks in the
current window. Non-branded: 3 clicks from 343 impressions. That is the figure the
90-day target should be agreed against.

Top pages by impressions: `/blog/apple-music-visualizer` (234 impressions, 0 clicks,
position 20.5), `/comparison/resolume-vs-millumin` (135), `/` (120 impressions, 34
clicks), `/comparison/propresenter-vs-resolume` (103), `/comparison/touchdesigner-vs-after-effects` (102).

## PostHog, same window

| Measure | Value |
|---|---|
| `$pageview` | 3,107 views, 2,225 people |
| `download_clicked` | 161 events, 142 sessions |
| `download_requested` (Worker) | 1,878 events. The Worker reports under one distinct id (see `docs/conversion-model.md`), so this is events, not people |
| `install_command_copied` | 10 |
| `Application Installed` | 112 people |
| `demo_played` | about 1,146 over the 28 days to 15 December |

First-touch source, read from the person (`$initial_referring_domain`), because
`$set_once` is applied to the person and is absent from the stored event. People who
viewed a page in the window, by first referrer: direct 1,868; synthtopia.com 171;
google.com 110; duckduckgo.com 18; linkedin.com 11; bing.com 10; github.com 4;
chatgpt.com 4. Google search is therefore about 5 per cent of people, and the largest
referral is a single music blog.

First page seen, people: `/` 540; `/vibescapes` 112; `/blog/best-music-visualizer-for-mac-2026` 45;
`/share/liquid` 34; `/comparison/resolume-vs-madmapper` 31.

## Conversion

A conversion is a download starting: `download_requested` at the Worker, with
`download_clicked` as the site-side click. The installer answers also list the paths
`/download` and `/download/windows`. A page view is not a conversion.

Download click rate is 161 clicks on 3,107 views, 5.2 per cent. It is a click rate on
all views, including crawlers, so it is a floor for the human rate.

## Guarantee target

The founder confirmed the goal (more downloads) and a 200-session target on 16 December 2026 (`docs/gtm/plan.md`). The Search Console 90-day outcome is still proposed, for the founder to confirm: non-branded organic
clicks to the comparison and blog pages over days 63 to 90 against 3 clicks in this
baseline window. Nothing here changes it without the founder's OK.

## Gaps

- No GA4 property. PostHog is the analytics source.
- The `$pageview` event carries no referrer; the first-touch source is read from the person.
- `download_requested` is not a count of people.
- Search Console's previous window is a floor, not a total.
