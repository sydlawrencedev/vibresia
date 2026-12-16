# Organic acquisition baseline

The 28 days to 16 December 2026. Source of truth for the figures and their limits:
`docs/measurement/baseline.md`. The conversion definitions and their known limits are in
`docs/conversion-model.md`.

- Search Console, `sc-domain:vibresia.com`: 64 clicks, 2,198 impressions. Non-branded: 3 clicks from 343 impressions.
- People whose first referrer was a search engine, by first page, and how many of them clicked download:
  home 36 of 65, blog 5 of 31, comparison 1 of 38, share 0 of 10 (PostHog, same window).
- The conversion is `download_requested` (Worker) with `download_clicked` as the browser-side lower bound.
- `landing_page` and `landing_referrer` do not exist as properties. Use `$initial_pathname` and `$initial_referring_domain` on the person.
