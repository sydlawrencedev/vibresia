# PostHog error check: lessons and API pitfalls

The companion of `routines/posthog-error-check.md`. The routine reads it **only** before it changes anything in PostHog (a PATCH, or any resolve), and when a call fails, a query is slow, or a result looks wrong. It is not read on a run that has nothing to change, which is most of them.

Things that bit this routine in the past and will bite it again:

- **Signal reports CAN be resolved through the PostHog MCP connector** (verified 29 Oct 2026). `inbox-reports-set-state` with `{"id": "<uuid>", "state": "resolved", "dismissal_reason": "fixed_outside_posthog", "dismissal_note": "<fix sha, live in <build sha>>"}` returns `status: resolved`. Only the REST `PATCH` described below silently drops the status. Prefer the connector; fall back to "left open" only when it is unavailable.
- **A negative is the answer most likely to be stale, wrong, or cached.** PostHog serves a cached HogQL answer without saying so, and a rolling window (`now() - INTERVAL n HOUR`) is the same query text every run, so it hits the cache every run. Read every window with absolute timestamps before it goes in a report.

- **No `.env` (cloud sessions): use the PostHog MCP connector for every step.** `execute-sql` takes the same HogQL; `query-error-tracking-issues-list`, `inbox-reports-list` and `health-issues-list` replace the REST calls. Results come back inline, so the polling helpers are not needed.
- **A shallow clone hides fix commits.** Cloud sessions clone ~50 commits, so `git merge-base --is-ancestor <fix> <prod-sha>` fails with "Not a valid object name" for older fixes. Run `git fetch --deepen=400 origin main` before the deployed-or-not check.

- **You cannot resolve a signal report. §1a's PATCH is stale — do not spend the run rediscovering that.** Measured 21 Oct 2026, every variation:

  | Attempt | Result |
  |---|---|
  | `PATCH {"status":"resolved"}` | 400 `Provide at least one of 'title' or 'summary' to update.` |
  | `PATCH {"title": <existing>, "status":"resolved"}` | **HTTP 200, `status` unchanged** |
  | `... "already_addressed": true` | HTTP 200, unchanged |
  | `... "work_state": "done"` | HTTP 200, unchanged |
  | `... "dismissal_reason": "resolved"` | HTTP 200, unchanged |
  | `POST .../{id}/resolve/` `/dismiss/` `/status/` `/review/` `/mark-resolved/` | 404, all five |
  | `PATCH /signals/reports/` (list route) | 405 |

  The endpoint validates that you are editing content and **silently discards the state field**. That is the same failure class as the policy-field caveat in the project's own notes: a wrong key is silently stripped, not rejected. **Try it once. If HTTP 200 and the field is unchanged, stop** and write it in the report as unresolved. Do not enumerate field-name variants. The **error-tracking** issue PATCH in §1a *does* work and is unaffected; only signal reports are stuck. Left open: `01a15871`, `01a15675`, `01a1452e` (all had their fix confirmed on `origin/main`).
- **`last` is a reserved HogQL keyword.** `max(timestamp) last` fails with `trailing tokens after expression: 'last'`. Use `last_seen`.
- **`toLower()` does not exist.** HogQL spells it `lower()`.
- **`event="$name"` never works.** See §0a — `concat` is required for a reserved name, and the failure masquerades as slowness.
- **`concat('$', ...)` on a project's own event is a confident zero.** Measured 2026-12-04 on `us.i.posthog.com`, project 715415, over a written-out 28-day window:

  | Query | Rows |
  |---|---|
  | `event = concat('$','waitlist_joined')` | **0** |
  | `event = 'waitlist_joined'` | **24** |
  | `event = concat('$','exception')` | 4 |
  | `event = '$exception'` | 4 |

  The `concat` form is for PostHog's reserved names only, and a project's own names carry no `$`. **The two forms are not interchangeable on the reserved names either**: the 21 October 2026 note below says the literal form answers HTTP 400 on a reserved event, and on this host on 2026-12-04 it answered 4 and did not error. The `concat` form is kept because it is the form that works on every host, and a change in a parser is not a thing to depend on.
- **A `node -e '...'` program cannot hold a single quote.** The shell's single-quoted word ends at the first quote, so `node -e '...concat('$','pageview')...'` hands node `concat(,pageview)` and PostHog rejects the query. Measured 2026-12-04: all four of section 8's queries answered `no cache_key and no results - rejected query`, and the report would have said every volume was zero. **A heredoc with a quoted delimiter hands the program over as written**: `node <<'EOF'` on the first line and `EOF` on its own at the end. The other way is the `'\''` escape, which `routines/conversion-rate-optimisation.md` uses.
- **HogQL is not case-insensitive about this**: `event='pageview'` returns a confident `0`, because the real event name is `$pageview`. A zero here means "wrong filter", not "no traffic". **The same trap is open on this project for its own events**: the site sends `page_viewed`, `waitlist_joined`, `form_start`, `share_click` and `submit_error`, and a query for `$pageview`, `user_signed_up` or `landing_page` returns zero every time rather than an error. The names come from `worker/src/page-view.js` and `worker/src/waitlist.js`.
- **The events endpoint needs an explicit date window, and it under-reports.** `GET /api/projects/<id>/events/?event=<name>` with no `after` and no `before` returns a recent slice only, and the slice can be empty. Measured 2026-12-04 on this project: `?event=waitlist_joined` returned 0 rows, and the same query with `after=2026-11-06&before=2026-12-04` returned 24. **The body is `{"next": ..., "results": [...]}` and not an array**, so a reader that treats it as an array gets an empty set and no error. `next` is a URL to follow, and the cursor walks backwards from `before`. **And following every page is still not the whole set**: the same window read through the endpoint gave 12,781 `page_viewed` rows over 128 pages, and the same window read with HogQL gave 30,481. **So the events endpoint is for reading events and HogQL is the authority for a count.** A count taken from the endpoint is a floor, and a report that quotes it as a total is wrong.
- **A `0` click count at positions 11-20 is not a CTR problem.** Page 2 earns almost nothing regardless of snippet quality. Judge those on position, not CTR.
- **`Δpos` is `current − previous` position, so NEGATIVE IS BETTER.** See `gsc-keyword-harvesting.md` — it reads as a regression next to a `pos=` figure and has been misread that way.

- **A rolling window reads a cached answer, and the cached answer is wrong.** Measured 18 Nov 2026. A query with `timestamp >= now() - INTERVAL 60 DAY` answered with five event names, and the same query with a fixed start and end answered with nine: the four it was missing were events sent minutes earlier. PostHog caches a HogQL result for a target age and serves the cached answer without saying so, and a query whose window is written as a rolling one is the same query text every time, so it hits the cache every time.

  | | |
  |---|---|
  | **Suspect** | a query with `now() - INTERVAL n HOUR` that returns a number which has not moved since the last run |
  | **Check** | read the same window with absolute timestamps: `timestamp >= '2026-11-18 20:50:00' AND timestamp <= '2026-11-18 22:10:00'` |
  | **Believe** | the absolute-window answer, always |

  **This nearly cost the run its headline finding.** The first queries of the 18 Nov run said `waitlist_form_start` had never fired, and the report was going to say the site's form telemetry was dead. The events had fired, minutes earlier, and the cached answer had not seen them. **A negative is the answer most likely to be stale, wrong, or cached.** Every figure in a report is read with absolute timestamps, and the window's boundaries are written out rather than rolled.

- **An exception event is refused unless the frame says what it is.** Measured 18 Nov 2026, on a live site. The analytics is strict about an exception event: a stack frame that does not carry `platform: "custom"`, `lang: "javascript"` and a `function` is refused, and the stacktrace must say `type: "raw"`. The refusal does not throw and does not lose the event: the event is stored with a `$cymbal_errors` property naming the fault, and it never becomes an issue.

  | | |
  |---|---|
  | **Symptom** | `GET /error_tracking/issues/` returns `count: 0` while `$exception` events are plainly in the events table |
  | **Where the answer is** | `properties.$cymbal_errors` on the event: `serde error: missing field 'platform'` |
  | **The fix** | the frame carries `platform: "custom"`, `lang: "javascript"`, `function`, and the stacktrace carries `type: "raw"` |

  **A `$exception` event in the data is not an error the check can see.** The issue list is the only surface §1 reads, and the events table is not a substitute. **When §1 is empty, read one `$exception` event's raw properties before concluding there were no errors.**

- **PostHog `error_tracking/issues/?status=active` ignores the `status` filter.** The list endpoint always returns the most recent. Count `active` client-side by checking `r.status === "active"`. See the project's own notes on the endpoint.
- **The same is true for `signals/reports` field naming.** Statuses are `potential` (raw, not in inbox), `ready` (in inbox, awaiting action), `resolved` (fixed). "Active" means `ready`, not "not resolved".
- **Slow HogQL queries return a `cache_key`, not `results`.** The first response is `200` with `cache_key`, `cache_target_age`, `clickhouse`, and no `results`. Grouped queries over `$exception` / `$rageclick` / `$recording_observed` hit this regularly. Poll `/api/projects/<p>/query/<cache_key>/` with a 2s sleep until `status === "served"`, or for at most ~2 minutes. Use `hogPoll`, not `hog`, for any grouped query. Don't fall back to "I'll just look at the issue list"; you lose the 24h signal.
- **`error_tracking/issues/<id>/events/` does not exist.** PostHog returns `404 not_found`. To get events for an issue, you need either the issues list (limited fields) or the `$exception` events query (slow). Don't waste time on the events endpoint.
- **`persons` table in HogQL uses `properties.email`, not `email` and not `distinct_id`.** `distinct_id` is an events field; the persons table exposes it through the `id` column. A query that asks for `persons.distinct_id` returns a "Unable to resolve field" error.
- **Bot and internal-user exclusion matters.** `/.env`, `/wp-admin`, malformed JSON, unknown paths are scanners. `$virt_is_bot=true` is set on the scanner's event, not the observed session in Replay Vision. Email matches against `sydlawrence@gmail.com` are internal. Don't file on these.
- **A resolved PostHog issue is not the same as a fix in the code.** After a deploy, wait for the next poll before resolving. A fix on `origin/main` that is **not yet deployed** is resolved only when the issue has had **no events at all** since the fix commit — the fix is on its way out and nobody is going to hit it again — and the report says "fix is on main, awaiting deploy". If events are still arriving, leave it active and note "fix on main, not yet deployed; check after next deploy". The routine §1a list is the short form of this rule.
- **The user did not say "fix the bug".** This routine is read-and-resolve. Production deploys are still manual. Don't push to main unless the brief said "ship it" or the finding is on a critical surface.
- **`/health` reports `process.env.BUILD_SHA`, which `git pull` does not refresh.** After pulling, the running process will still show the old commit. See the `conversion-rate-optimisation` routine and the project's own notes on the build-info file. One `pm2 delete all && pm2 start ecosystem.config.js` after the first pull is required to load the new reader.
- **Env-var fallback to a dev-default is a silent production defect.** Handlers that read `process.env.X || '<dev-default>'` (e.g. `server/routes/twoFactor.js:14` returning `rpID = 'localhost'`, `WEBAUTHN_ORIGIN` returning `http://localhost:3000`) produce deterministic, repeatable client errors but no server-side log noise. The defect is invisible until a user hits the surface. When a Replay Vision scanner quotes a deterministic error string the user can copy ("RP ID 'X' is not valid for this domain", "Origins mismatch: ...", "Invalid host") and the matching server handler has a fallback, treat it as a deployment-config bug, not a JS bug, until the project's server-environment baseline and the production `/health` env say otherwise.
- **The issue list endpoint does not return `last_seen`, `users`, or `occurrences`.** `GET /error_tracking/issues/?order_by=-last_seen` returns the issue with `id`, `status`, `name`, `description`, `first_seen`, but `last_seen`, `users`, and `occurrences` are silently `undefined`. The detail endpoint `/error_tracking/issues/<id>/` is even sparser (id, status, severity, name, description, first_seen, assignee, external_issues, cohort). Do not decide resolve-vs-leave from the issue endpoint alone; query `$exception` events grouped by `properties.$exception_issue_id` for true counts. The current routine's step 1 print loop already prints blanks for those fields - rewrite it to come from the HogQL groups query, not the REST list.
- **"Subscription checkout breakage" is a recurring Replay Vision paraphrase, not a signal class.** The same scanner returned verdict=no on `01a13b99` (yesterday) and verdict=yes / notability 0.9 on `01a14366` (today) for an identical UI pattern: user on `/subscription`, no `el_text="Upgrade ..."` autocapture event, no `checkout_started`, no `pricing_plan_selected`. Same UI screen, same recorder, same paraphrase. When the recorder quotes a button the session events do not corroborate (empty `el_text`, no matched `checkout_started`, no failed request), do not file based on the scanner text. The post-step-3 check ("shows a clear failure in the session events") already covers this; reinforced as a lesson because this signature has now appeared twice in three days.

- **Every GitHub Actions run on this repository fails on billing, not on missing secrets.** Measured 23 Nov 2026. Every run of every workflow — the routine schedule, the publish workflow, the desktop build — fails in two to three seconds with the same annotation:

  > The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings

  The 18 November report put this down to "the repository has no Actions secrets". That was the wrong cause, and the difference matters: a missing secret is a repository setting, and billing is an account setting that also stops the routine schedule from running at all. **Read the annotation before diagnosing a workflow.** `gh run view <run-id> | grep -A2 ANNOTATIONS` prints it. The last successful publish was `v1.50.2` on 18 November 2026; everything on `origin/main` after it — including release `1.51.0` — was never published or deployed.

- **The deployed build is the version the site serves, and this site is a Worker.** Measured 23 Nov 2026: `GET https://luros.app/health` answers `{"ok":true,"service":"luros"}`, so `JSON.parse(s).build.commit` throws `TypeError: Cannot read properties of undefined (reading 'commit')`. **A Worker has no build SHA and never will: there is no process to write one.** The deployed build is the kit version in `/manifest.json`, and the release commit that carries it is titled `release: <version>, <what it carried>`, so `git rev-list -n 1 --extended-regexp --grep="^release: ${VER}(,|$)" origin/main` names it exactly, and `git show <sha>:manifest.json` confirms the version. **The ancestry point to test a fix against is that release commit, not the head of `origin/main`.** On 23 Nov the site served `1.50.2` (`b650079`) while `origin/main` carried `1.51.0` (`a0b0de4`), so "on main" and "live in production" were 14 commits apart.

- **Do not read the deployed build out of `process.env.BUILD_SHA` in a debug shell.** `/health` on a Node server reads `server/build-info.json`, written at `npm run build` time, and reflects the deployed bundle; an environment variable in the shell is the build of the machine the shell is on. On this project the version in `/manifest.json` is the deployed one, and the release commit it names is the ancestry point.

- **`OPTIONS /event` answers 404, and that is not a bug.** The page reports with `navigator.sendBeacon('/event', new Blob([body], {type: 'application/json'}))`, and a `Blob` of type `application/json` is not a CORS-safelisted content type, so it looks like it must trigger a preflight — and `OPTIONS /event` answers 404. It does not need one: the beacon's URL is relative, so the request is same-origin, and a same-origin request is never preflighted. **Do not file the 404 as a broken funnel.** The CSP on the page is `frame-ancestors 'none'; base-uri 'none'; form-action 'self'` with no `default-src` and no `connect-src`, so it does not block the beacon either.

- **A script that returns early reports nothing.** The landing page's tracker opens with `var form = document.getElementById('waitlist-form'); if (!form) return;`. A missing element stops the tracker silently, and the error reporter cannot see it, because nothing threw. So **"no events from the browser" can mean "the script gave up", not "no reader did the thing"** — read the script's early returns before a zero is called a measurement. Measured 23 Nov 2026: the form element sits at byte 123895 of the served HTML and the tracker script at 148180, so the element is there and the tracker runs; the reporter's script block at 23061 comes first, so a throw in the tracker would have been reported. There were no `$exception` events between 18 and 23 November, so nothing threw. **The funnel's first step still has not been seen from a browser, and that needs a browser.**

- **The project id and host live in `docs/analytics/config.json` when install answers are empty.** If `673583` or `https://us.i.posthog.com` was left blank at install time, raw curl URLs expand to `/api/projects//error_tracking/issues/` and `/api/projects//health_issues/`. Always read `sources.analytics_host` and `sources.analytics_project` from `docs/analytics/config.json` as the fallback (as §1's setup block and every `node <<'EOF'` script in the routine now do), and fail loudly rather than calling an empty project path.

## The failures the site caught itself

A form that refused an answer, and a server that could not write a submission, are
normal events on a normal stream. They are neither error-tracking issues nor
`$exception` events, so the two queries in §1 of the routine cannot see them, and
the error list stays empty through every lost submission.

**Read the project's own declared form events from `docs/analytics/config.json`,
never hardcoded event names.** `sources.form_start_event` names the form-start
event and `sources.form_error_event` names the failure event (alongside any
declared `sources.conversion_events`). When both form keys are unset or `null`,
or the served site has no `<form>`, print `unavailable` with the reason — never
publish a bare zero for events the site cannot emit.

```bash
node <<'EOF'
const fs=require("node:fs");
const cfg=(()=>{try{return JSON.parse(fs.readFileSync("docs/analytics/config.json","utf8")).sources||{};}catch{return {};}})();
const HOST="https://us.i.posthog.com"||process.env.ANALYTICS_HOST||cfg.analytics_host||"";
const PROJECT="673583"||process.env.ANALYTICS_PROJECT||String(cfg.analytics_project||"");
const KEY=process.env.POSTHOG_PERSONAL_API_KEY;
if(!HOST||!PROJECT){console.log("form failures: unavailable (analytics_host or analytics_project missing in docs/analytics/config.json)");process.exit(0);}
const formEvents=[cfg.form_error_event,cfg.form_start_event,...(Array.isArray(cfg.conversion_events)?cfg.conversion_events:[])]
  .filter(e=>typeof e==="string"&&e.trim()!=="");
if(!cfg.form_error_event&&!cfg.form_start_event){
  console.log("form failures: unavailable (no sources.form_start_event or sources.form_error_event configured in docs/analytics/config.json — project has no tracked form)");
  process.exit(0);
}
const fmt=d=>d.toISOString().slice(0,19).replace("T"," ");
const now=new Date(),FROM=process.env.WINDOW_START||fmt(new Date(now.getTime()-24*3600*1000)),TO=process.env.WINDOW_END||fmt(now);
async function hog(q){
  const r=await fetch(`${HOST}/api/projects/${PROJECT}/query/`,{method:"POST",headers:{Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:JSON.stringify({query:{kind:"HogQLQuery",query:q}})});
  const d=await r.json();
  if(d.error){console.error("HogQL error:",d.error);return null;}
  if(d.results!==undefined) return d.results;
  if(!d.cache_key){console.error("query rejected: no cache_key");return null;}
  for(let i=0;i<120;i++){
    await new Promise(res=>setTimeout(res,2500));
    const pr=await fetch(`${HOST}/api/projects/${PROJECT}/query/${d.cache_key}/`,{headers:{Authorization:`Bearer ${KEY}`}});
    const j=await pr.json().catch(()=>null);
    if(!j) continue;
    if(j.error){console.error("HogQL poll error:",j.error);return null;}
    if(j.results!==undefined) return j.results;
  }
  console.error("HogQL poll timed out");return null;
}
;(async()=>{
  // **Absolute timestamps, not a rolling window.** A rolling window is the
  // same query text on every run, and PostHog serves its cached answer
  // without saying so.
  const quoted=formEvents.map(e=>`'${e.replaceAll("'","\\'")}'`).join(",");
  const rows=await hog(`
    SELECT event, toString(properties.reason) AS reason,
           toString(properties.status) AS status, toString(properties.message) AS message,
           count() AS n, uniq(person_id) AS users,
           min(timestamp) AS first_seen, max(timestamp) AS last_seen
    FROM events
    WHERE event IN (${quoted})
      AND timestamp >= '${FROM}' AND timestamp <= '${TO}'
    GROUP BY event, reason, status, message
    ORDER BY n DESC LIMIT 200`);
  console.log("Window:",FROM,"->",TO,"UTC");
  console.log(JSON.stringify(rows,null,2));
})();
EOF
```

**The event still cannot say whether a row is a visitor or the owner testing the
form.** It carries no address, no user agent and no response body beyond the
message, and a burst of three or four failures seconds apart has the shape of a
script. Say that in the report rather than guessing.
