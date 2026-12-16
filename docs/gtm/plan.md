# Go-to-market plan: Vibresia, two quarters

Written 16 December 2026 for 1 January to 30 June 2027. Figures come from
`docs/measurement/baseline.md` (28 days to 16 December 2026). A person commits any budget or
hiring; this plan only proposes. The founder has not set a marketing budget, so none is
assumed.

## 1. The objective

One: more people download the app. The measure is people who click a download link
(`download_clicked`, counted in sessions) with `download_requested` read alongside it as the
check (`docs/conversion-model.md`).

Baseline, 19 November to 16 December 2026: 161 clicks from 142 sessions, on 3,107 page views
from 2,225 people. **Target, confirmed by the founder on 16 December 2026: 200 sessions with a
download click in the 28 days to 30 June 2027** (about 40 per cent more). There is no earlier clean window to say whether it is realistic, so it is reviewed monthly.

## 2. Where the project actually is

What is true today (source: Search Console and PostHog, 16 December 2026):

- Search: 64 clicks and 2,198 impressions in 28 days. 26 of 29 query-level clicks were for
  the brand name. Non-branded: 3 clicks from 343 impressions.
- First-touch people by referrer: direct 1,868; synthtopia.com 171; Google 110; DuckDuckGo
  18; LinkedIn 11; Bing 10; GitHub 4; ChatGPT 4.
- First pages people saw: `/` 540; `/vibescapes` 112; `/blog/best-music-visualizer-for-mac-2026` 45;
  `/share/liquid` 34; `/comparison/resolume-vs-madmapper` 31.
- 112 people installed the app in the window (`Application Installed`).

What was tried, from the repository: 34 comparison files and 17 blog files in `site/`, written from
`content/url-plan.csv`; MCP directory listings (`docs/mcp-directories.md`, most pending review);
a Windows beta page.

What is working: the home page and the share and gallery pages are where most people start.
One third-party site (synthtopia.com) sent more people than Google did.

The constraint: one founder's time, no stated budget, and a very small organic base, so one
good week of work can move the numbers and one bad month is hard to read.

## 3. Who it is for

This half-year: people who want something beautiful on a screen while music plays, who find
Vibresia from a share link, a gallery card or a blog page. Not VJs and not Windows users who
need Mac-only features (`docs/positioning/context.md`).

## 4. The channels, and the order

| Channel | Reaches | Pays back | Cost | Already has |
|---|---|---|---|---|
| Share links and gallery (`/s/{id}`, `/vibescapes`) | People who already saw a vibescape | Weeks | Founder time | Pages, share cards, 24 `share_video_exported` events in 28 days |
| Search: the pages that already rank | People searching the category | 2 to 3 months | Founder time | 52 URLs in `content/url-plan.csv`, Search Console connected |
| Music and creative-coding blogs and newsletters | The segment, directly | Weeks | Outreach time | One referral source that already works (synthtopia.com) |
| MCP and assistant directories | Creative coders using assistants | Months | Mostly done | Listings tracked in `docs/mcp-directories.md`, most awaiting review |
| Product Hunt or Hacker News launch | A spike | Days | Preparation time | No launch plan in the repository |
| Paid media | Anyone | Immediate | Cash | Nothing, and no budget |

Order, by dependency:

1. **Measurement first** (done in this setup): a baseline and a conversion model.
2. **Conversion before traffic.** The home page is 540 of 2,225 first visits, so a change there
   is the largest lever. `/download` is the conversion path.
3. **Pages that already rank.** `/blog/apple-music-visualizer` has 234 impressions and no
   clicks at position 20; fix titles and content before writing new pages.
4. **Outreach to the sites that already send people.** synthtopia.com first.
5. **A launch**, once 1 to 4 have moved the conversion rate, so the spike lands on a page that
   converts. **Decided 16 December 2026: yes, a Show HN, in a window in February 2027**, after the January year-page refresh and 28 days of data on the home page change. The date is the founder's to approve (`docs/launches/draft-vibresia-assistant-scenes/plan.md`).

Not doing this half-year, and why: paid media (no budget and no measured value per download),
location or mass-generated pages (the playbook's own evidence says they do not work), a
Windows-specific campaign (the build is a community beta).

## 5. The budget

**Budget, decided by the founder on 16 December 2026: £0, time only.** The plan is written for £0 of spend and the founder's time. If a
budget is given: most to what is known to work (search pages that already have impressions, the
home page), a minority to one named test, and a small amount to keep a launch option open.
Value per download is not known, so no cash channel is justified yet.

## 6. The team

The founder, plus the agents installed with Luros (growth, content-brand, gtm-owner and the
rest, listed in `docs/department/`). Capacity is one part-time person, so the plan is two
channels properly (search pages and conversion), with outreach as a monthly task, not five.

## 7. The assumptions and the review

| The assumption | How it would show itself to be wrong | Checked |
|---|---|---|
| People who arrive by share link are the best audience | Their `download_clicked` rate is no higher than home page visitors | Monthly, from PostHog by first page |
| A better home page lifts downloads | `download_clicked` sessions flat for two 28-day windows after a change | After each change, one at a time |
| Non-branded search can grow from the pages that already rank | Non-branded clicks stay under 10 in the 28 days to 31 March 2027 | End of Q1 |
| One blog that sends people can be repeated | Outreach to three similar sites returns no referral | End of Q1 |

Review: monthly, on the first Monday, answering what the time bought and what changes.

## 8. What the plan is not

Not a forecast, not a list of tactics (those are the other playbooks), and not permanent: it is
rewritten after the first quarter.

## Decided by the founder, 16 December 2026

1. Objective and target: more downloads, 200 sessions with a download click by the 28 days to 30 June 2027.
2. Budget: £0, time only.
3. Launch: yes, a Show HN in February 2027, date to be approved. Product Hunt is not planned.
