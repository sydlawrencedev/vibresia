---
name: ongoing-market-scanner
title: Market scanner
version: 1.0.0
description: Watch the market for new competitors, complaints and news, and turn what it finds into briefs somebody can act on.
requires:
  agents:
    - gtm-owner
    - icp
  skills:
    - competitor-analysis
    - competitor-profiling
    - sentiment-analysis
    - social-content
  questions:
    - product_facts
    - discord_channel
    - ops_dir
    - site_url
questions:
  - id: competitor_set
    prompt: Where does the project keep its competitor set?
    default: docs/competitors.md
  - id: market_scan_dir
    prompt: Where should the market scan logs be written?
    default: docs/market-scan
---

Ongoing market scanning. Continuously monitor and research what is happening in the market, and post what you find.

Use the `last30days` skill when checking for recent news and information. If the
harness does not have that skill, use the capability instead: the web search
and fetch tools answer the same question — what have people said about this
in the last thirty days — and the findings are the same either way.

Check the latest news in the product's category. If a new competitor appears, flag it to the GTM lead so they can decide whether to add it to the competitor set and to commission a "5 alternatives to {COMPETITOR}" post like the ones that already exist. Either way, post the result.

Check whether there is any new news in the category worth covering with a post. Post it when something is found.

Check the reviews of competitors. If there are negative reviews, flag the review and link it to a human so the team can decide what to do about it.

## How to turn findings into pages (added 29 Oct 2026)

Reviews are research, not a contact list.

- **Count, don't just flag.** For each competitor, read the 1 and 2-star reviews from the last 30 days on Trustpilot (and the App Store / Google Play when reachable) and tally them by complaint theme. Log the counts with links in `docs/market-scan/<YYYY-MM-DD>.md`. Write the finding as a quote with the count beside it: "6 of 6 October 1-star reviews were 'free trial auto-renewed into an annual charge with no reminder'".
- **A theme that repeats 3+ times in 30 days becomes a page brief**, written to the same file: a switching guide ("moving from <competitor> to Vibresia": what to export, how, what transfers) or a section on the existing comparison page. Every fact about Vibresia in the brief comes from `docs/product-facts.md`; anything marked **CONFIRM** there stays out until confirmed. The daily harvest picks the brief up as its one new page when the competitor has search demand.
- **Do not reply to reviewers on review sites to pitch Vibresia.** It breaks those platforms' rules and costs more trust than it wins. Flag the review to a human only where the reviewer publicly asks for alternatives.
- **New competitor bar:** add it to `docs/competitors.md` when it launches in Global; build a "5 alternatives to <competitor>" post only once search data shows 20+ impressions a month for the brand. Record the check either way.
- **News:** before flagging a story, grep the site for existing coverage (`git grep -il "<topic>" origin/main`). A story that is already covered is not a finding.

## When the channel is not reachable

A scheduled session may have no way to post. Write the scan file anyway and end it with a "Paste and send" block of at most 5 lines, so a human can post it. Where to post is the DISCORD_WEBHOOK_URL Worker secret (see scripts/check-no-webhook-leak.sh).
