# Channel ledger

Newest first. Source: PostHog project 673583, first-touch referrer read from the person
(`$initial_referring_domain`). Money and time are not recorded anywhere, so cost per customer is
"n/a" for every channel. A "customer" here is a person who clicked a download link
(`download_clicked`), because the product is free and has no account.

## November 2026 (run 2026-12-16)

### Data health

- `$pageview` fired on 29 of 30 days. `download_clicked` on 25 of 30. `Application Installed` on 25 of 30.
  A day without a download click is not proof of a fault on a small base.
- 1,632 people viewed a page. The "how did you hear about us" question does not exist: the product
  has no sign-up. **This is the first finding.** The only attribution is the click, and the first-touch
  referrer, which is `$direct` for 1,347 of 1,632 (83 per cent). Direct includes untagged links, apps,
  messaging and anything that strips the referrer, so most of the audience cannot be attributed.
- `Application Installed` comes from the app, under a different person id from the web visit, so web
  channels cannot be joined to installs. 48 installs sit under "(none)". That is a measurement gap, not
  zero installs from the other channels.

### Table

| Channel (first referrer) | Reach (people viewing a page) | Download clicks (people) | Click rate | Signups (said) | Money | Time | Cost per customer |
|---|---|---|---|---|---|---|---|
| Direct, unattributed | 1,347 | 37 | 2.7% | not asked | none recorded | not recorded | n/a |
| Google search | 61 | 16 | 26.2% | not asked | none | not recorded | n/a |
| LinkedIn (web) | 54 | 2 | 3.7% | not asked | none | not recorded | n/a |
| LinkedIn (Android app) | 4 | 0 | 0 | not asked | none | not recorded | n/a |
| GitHub | 4 | 3 | 75% (of 4) | not asked | none | not recorded | n/a |
| DuckDuckGo | 3 | 1 | n/a | not asked | none | not recorded | n/a |
| Ecosia | 2 | 1 | n/a | not asked | none | not recorded | n/a |
| minithlabs.com | 5 | 0 | 0 | not asked | none | not recorded | n/a |
| App (person has no web referrer) | 137 | 1 | n/a | not asked | none | not recorded | n/a |

Engagement (kept apart, not added to results): not collected for any channel here.
Still there at 30 and 90 days: not measured; there is no account, so retention would have to be
`app_launched` per person, which cannot be joined to the web person.

### Findings (at most three; below 10 customers a channel is "too few to call")

1. **Google search sends few people but they act.** 16 of 61 people (26 per cent) clicked a download
   link, against 37 of 1,347 (2.7 per cent) of direct visitors. Sixteen is "too few to call" as a rate,
   but the gap is large enough to put the effort into the pages that already rank (see `docs/gtm/plan.md`).
2. **Most of the audience is unattributed.** 83 per cent arrive as direct. Add a `utm_source` to every link
   the founder posts, so the next run can separate them.
3. **Installs cannot be tied to a channel.** Decide with the founder whether to pass a first-touch property
   from the site to the app. The `product-manager` draft below needs approval; nobody adds it unasked.

### Draft for the product-manager (not added)

There is no sign-up, so the "how did you hear" question belongs on the post-install welcome or the
site download page: one optional question with the channels on the map, "a friend", "an AI assistant"
and "other (tell us)". Where it is stored: a `how_heard` property on `download_clicked`. Needs the owner's
approval, and the privacy page would have to mention it.
