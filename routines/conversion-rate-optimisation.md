---
name: conversion-rate-optimisation
title: Conversion rate optimisation
version: 1.0.0
description: Compare page types on their visit-to-download rate, find the worst quartile, and ship a copy or layout fix for it.
requires:
  agents:
    - growth
    - content-brand
  skills:
    - analytics-tracking
    - page-cro
  questions:
    - repo_path
    - ops_dir
    - analytics_host
    - analytics_project
    - english
    - regulatory_line
questions:
  - id: conversion_model
    prompt: Where does the project record its conversion events and page types?
    default: docs/conversion-model.md
    help: A file naming each conversion funnel and the page types in the site. The routine reads it rather than assuming.
  - id: cro_log
    prompt: Where should the weekly CRO log be written?
    default: docs/cro-log.md
---

# Conversion rate optimisation weekly check

Runs from the machine the project is on, with the checkout at
`/Users/sydlawrence/minithlabs/visualiser`. Uses the analytics personal API key from
`VisualiserMac/.env`. Analytics project `673583` at
`https://us.i.posthog.com`.

Goal: compare page types on their visit-to-download rate, find the bottom
quartile, and ship a copy or layout fix for those pages.

## Vibresia's funnel is a download

There is no signup, no account, no onboarding and no checkout. A visitor lands
on a page, and the conversion is a download of the app:

| Step | Event | Where it fires |
|---|---|---|
| Visit | `$pageview` | `site/analytics.js` |
| Download clicked | `download_clicked` | `site/analytics.js`, on the link |
| Install command copied | `install_command_copied` | `site/analytics.js`, on the copy button |
| Download started | `download_requested` | `worker/index.js`, in the Worker |
| Vibescape card seen | `vibescape_card_viewed` | `site/analytics.js`, when a card scrolls into view |

The install-command copy is the closest thing to a mid-funnel event: somebody
who copies `curl -fsSL https://vibresia.com/install.sh | bash` has decided to
install. Compare a page's downloads with its command copies — a page that
gets copies but not downloads is losing people between the two, and that is
usually the install instruction, not the pitch.

**Everything project-specific comes from one file.** The conversion model at
`docs/conversion-model.md` names each funnel — the events that make it
up — and each page type — the URL pattern, the job the page does, and who
reads it. Read it first. If it is missing, write it before doing anything
else, because the rest of this routine is arithmetic on top of it.

## 1. Pull page performance

```bash
cd /Users/sydlawrence/minithlabs/visualiser
set -a && source VisualiserMac/.env && set +a
```

```bash
node -e '
const HOST="https://us.i.posthog.com",PROJECT="673583",KEY=process.env.POSTHOG_PERSONAL_API_KEY;
async function hog(q){
  const r=await fetch(`${HOST}/api/projects/${PROJECT}/query/`,{method:"POST",headers:{Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:JSON.stringify({query:{kind:"HogQLQuery",query:q}})});
  const d=await r.json(); if(d.error){console.log(d.error,d.detail);return null} return d.results
}
(async()=>{
  const rows=await hog(`SELECT properties.$current_url AS url, count() AS views, countIf(event='"'"'download_clicked'"'"') AS clicks, countIf(event='"'"'install_command_copied'"'"') AS copies FROM events WHERE timestamp >= now() - INTERVAL 7 DAY GROUP BY 1 ORDER BY views DESC LIMIT 200`);
  console.log("ROWS\n"+JSON.stringify(rows,null,2).slice(0,8000));
})()'
```

**Watch the capture gap.** The browser's events reach PostHog through the
site's own `/ingest` proxy, and the Worker's `download_requested` reaches it
directly. If the browser events stop — an ad blocker, a proxy failure — the
clicks fall and the downloads do not. Report both counts, and say when they
disagree.

Pick the funnel that matches the page type. Don't average across all
conversions: a comparison page's job is to be read by somebody comparing
apps, and a guide's job is to be found by somebody searching.

## 2. Classify page types

Group the candidate pages before interpreting them. The same copy change
lands very differently on a blog page than on a comparison page. The taxonomy
is in the conversion model.

| Type | URL pattern | Job | Audience |
|------|-------------|-----|----------|
| Home | `/` | Say what it is and get the download | Cold visitor, one minute |
| Comparison | `/comparison/*` | Show why it beats X | Reader in active evaluation |
| Blog | `/blog/*` | Build trust and search presence | Researcher, often mobile |
| Question | `/questions/*` | Answer a search-shaped question | Search traffic |
| Vibescape | `/share/*`, `/vibescapes` | Show the worlds, let somebody try one | Somebody already interested |
| Agents | `/agents` | Show how an AI assistant can write one | Developer, arriving from a link |

If a page is misclassified, fix the classification in your head and pick the
right benchmark (best-in-class comparison, not best-in-class blog).

## 3. Find the bottom quartile

For each type, identify the worst-converting pages that have enough traffic
to be a real signal (>200 visits/7d, or whatever threshold makes sense for
the site). Rank them.

Sample output (illustrative):

```
home:       /                 4200 visits   310 downloads   7.38%
comparison: /comparison/vibresia-vs-touchdesigner
                              1800 visits    22 downloads   1.22%
blog:       /blog/milkdrop-alternatives-mac-2026
                              1200 visits    30 downloads   2.50%
```

A page with low traffic is not a finding. A page with low traffic and a low
rate is not a finding either — the rate is noise until the sample is big
enough to mean something. Say "insufficient signal" rather than picking the
smallest number.

## 4. Explain the cause, then fix it

Work from the evidence, not from a template. For each candidate, look at:

- what the page says above the fold, and whether the download is visible
  without scrolling;
- whether the install command is on the page at all, and whether it is
  copyable on a phone;
- whether the page has one download or several, and whether the primary one
  is obvious;
- what the comparison page's other side says — a page that argues against
  itself reads as unconfident;
- whether the page loads a 19 MB demo video before the button.

Then ship one change. The smallest change that would plausibly move the
number, not three at once. Record the before and after numbers.

**For a copy change**, the content-brand subagent writes it. Give it the
page, its audience from the conversion model, and the one number it is
trying to move. It returns the replacement words and nothing else.

**For a layout change**, it is a screenshot and a diff.

Do not change the price, the promise or the product. The app is free and
the download is the whole funnel.

## 5. Ship it

```bash
git checkout -b cro/<topic>
# make the change
npm test
git push -u origin cro/<topic>
```

The owner reviews and merges. **A merge is not a deploy:** the site ships
when the Worker is deployed (`npx wrangler deploy`) and the app ships when a
release is cut (`VisualiserMac/release.sh`). Record the deploy date and the
SHA before the review window starts.

## 6. Report

Append to `docs/cro-log.md`:

- the data-health block: events seen, capture gaps, anything that would
  make the numbers wrong;
- the table by page type, with raw counts beside every rate;
- the queue, at most three candidates, each with page, evidence, proposed
  change, primary metric, guardrail, review window, and a keep/revert rule;
- what was shipped, with the SHA and the deploy date;
- what was not, and why.

No user identifiers, no email addresses, no personal data.

## Rules

- No A/B test without a stated hypothesis, a sample size and a run length.
- No change that hides the download to make a page look cleaner.
- No keyword stuffing, URL changes, cosmetic date bumps, or traffic forecasts.
- A page with little traffic has not failed; it is under the gate.
