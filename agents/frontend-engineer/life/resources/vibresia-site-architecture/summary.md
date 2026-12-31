# Vibresia site architecture

The parts of the site that are easy to get wrong because the rule is not
visible in any one file.

## The shared chrome

`site/_partials/nav.html` and `site/_partials/footer.html` own the navbar
and footer. `python3 scripts/inject-chrome.py` writes them into every page
that has a `chrome:nav` or `chrome:footer` region; `--check` fails the build
when a page has drifted. The generated pages (blog, comparison, share) are
changed by editing the partial and re-running the script.

**Edit the partial, then run the script.** A hand edit to a generated page is
the next page's problem.

## Script order in the footer

Deferred scripts run in document order, and this order is load-bearing:

```
downloads.js   →  mobile.js
```

`mobile.js` remembers each button's label so it can put it back when the
visitor is not on a phone, and it takes that label from the button as it
finds it. So `downloads.js` has to change the button first. The other way
round, `mobile.js` remembers "Download for Mac" and puts that back on a
Windows desktop.

`scripts/inject-chrome.py` enforces this: a page that is missing the script,
or that loads it after `mobile.js`, fails the check.

## The download button contract

Two attributes, and the difference between them is the whole design:

| Attribute | Means |
|---|---|
| `data-install` | A download button. Its **route** changes to match the visitor's platform. |
| `data-install-platform` | Its **text is a platform label** ("Download for Mac"), so the text may be rewritten too. |

A button with only `data-install` is an editorial CTA and keeps its words.
The search pages say "Try Vibresia free with Spotify": that sentence is the
page's editorial point, it is about the app rather than about the platform,
and it is still true on Windows. Rewriting it into "Download for Windows"
throws the page's own words away.

The mark lives on the generic "Download for Mac" buttons. The footer button
is in the shared partial, so the chrome injection puts it on every page.

## Release URLs live in the Worker

The site names its packages by its own routes (`/download`,
`/download/windows`) and never by a GitHub asset URL. The Worker holds the
one copy of a release asset URL, so a release republished under a new tag
changes one constant rather than the page and the Worker at once. A copy on
the page goes stale the day the release moves.

## The Worker's routes

`scripts/check-links.mjs` holds a `WORKER_ROUTES` list of the paths the
Worker answers rather than a file in `site/`. A new Worker route has to be
added to it.

## Testing a site script

There is no bundler and no DOM library. A script that needs unit testing
leaves its API on `globalThis`, and the Node test imports the file for its
side effect:

```js
import "./downloads.js";
const { detectPlatform } = globalThis.VibresiaDownloads;
```

The test's DOM fixture is a small object with `textContent`, `href` and
`dataset`. Assert on `getAttribute("href")`, not on the `href` property: in a
browser the property reads back as an absolute URL.
