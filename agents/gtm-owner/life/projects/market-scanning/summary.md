# Market scanning

The ongoing-market-scanner routine, run daily, writing to `docs/market-scan/YYYY-MM-DD.md`.

## What the routine has to produce

Seven things, in this order. The file is not done without all of them.

1. A new competitor check against the bar in `docs/competitors.md`, with the search demand
   check recorded either way.
2. Review counts by complaint theme, with links, written as a quote with the count beside it.
   A theme repeating three or more times in 30 days becomes a page brief in the same file.
3. A coverage check on every story before it is flagged. A story already covered is not a
   finding.
4. Page briefs, with every Vibresia fact from `content/product-truth.md` and nothing marked
   CONFIRM.
5. A search demand table for every brand touched.
6. An honest record of what could not be read.
7. A Discord paste-and-send block of at most five lines, when the webhook is not reachable.

## What the routine has never been able to read

Established over the 11 and 12 November 2026 runs, both of which hit the same walls.

- **Trustpilot.** HTTP 403 with a 991-byte bot challenge on every route: `www` and `uk`
  review pages, the `?stars=1` filter, the web fetch tool, and
  `api.trustpilot.com/v1/business-units/find`. No Trustpilot count can be reported as real
  from this environment.
- **The App Store review RSS feed.** `itunes.apple.com/us/rss/customerreviews/...` returns
  HTTP 200 with zero entries for every app. Apple's customer-reviews API returns HTTP 401
  without a bearer token.
- **What does work** is the App Store web review page, fetched with a browser user agent,
  and the review blocks parsed out of the HTML (`datetime` attribute for the date,
  `truncate-text` for the body, and the product-level `ratingCounts` array for the star
  split). The limit: it serves Apple's "most helpful" set per app, not the complete dated
  list, and the plain URL and the `&platform=mac` variant serve different reviews.
- **Google Play** listing pages work but serve three highlighted reviews each, not the
  sorted-by-recent set.
- **Reddit** returns 403 on both the page and the `.json` endpoint.

## The rule that gets bent

"Count, don't just flag" only means something if the count is of reviews inside the
30-day window. A theme can have seven complaints across all time and one inside the window,
and that is one, not seven. On 12 November 2026 the paywall theme had exactly one in-window
review, so no page brief was written from it. The rule applied honestly is worth more than a
theme count that flatters the scan.

## Related

- `ops/seo/ai-visibility/YYYY-MM-DD.md` runs the same day and covers competitor pages that
  omit Vibresia. Do not repeat that work in the market scan. The market scan counts
  reviews, applies the new-competitor bar and writes briefs. The AI-visibility log
  measures whether answer engines cite us.
