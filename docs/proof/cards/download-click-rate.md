---
id: download-click-rate
kind: number
claim: In the 28 days to 16 December 2026, 161 download clicks were recorded against 3,107 page views, 5.2 per cent.
value: 5.2
unit: percent
measured_on: 2026-12-16
method: PostHog project 673583, HogQL counts of download_clicked and $pageview events between 19 November and 16 December 2026. Page views include crawlers, so this is a floor for the human rate. Browser events reach PostHog through the site's own proxy, so an ad blocker lowers the click count.
source: docs/measurement/baseline.md
consent: not needed
review_by: 2027-01-16
status: live
appears_as:
  - "161 download clicks"
  - "5.2 per cent"
history: []
---

**Raw numbers.** 161 `download_clicked` events from 142 sessions; 3,107 `$pageview`
events from 2,225 people; 1,878 `download_requested` events, which the Worker sends
under one distinct id and which are not a count of people.

**When it does not hold.** Never quote it as a conversion rate of people. It is events on
events. If `download_clicked` and `download_requested` disagree widely, the cause is
capture loss before it is page performance (`docs/conversion-model.md`).

**The sentence to reuse.** In the 28 days to 16 December 2026, visitors clicked a
download link 161 times across 3,107 page views.
