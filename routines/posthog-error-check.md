---
name: posthog-error-check
title: Daily error check
version: 1.0.0
description: "Read the day's errors, resolve what can be resolved, file what must be fixed, and write the report."
requires:
  agents:
    - devops
    - frontend-engineer
  skills:
    - analytics-tracking
    - debugging-and-error-recovery
    - shipping-artifacts
  questions:
    - repo_path
    - ops_dir
    - site_url
    - analytics_host
    - analytics_project
questions:
  - id: report_dir
    prompt: Where should the daily error report be written?
    default: docs/error-reports
  - id: internal_email_pattern
    prompt: Which email addresses are internal accounts?
    default: ""
    help: A regular expression. Events from these addresses are ignored.
---

# PostHog daily error check

Runs from the machine the project is on, with the checkout at
`/Users/sydlawrence/minithlabs/visualiser`. Uses the analytics personal API key already in
`VisualiserMac/.env`. Project `673583` at
`https://us.i.posthog.com`.

Vibresia is three things, and a bug in any of them is this project's:

- the macOS app — `VisualiserMac/Sources/VisualiserMac/`, Swift and SwiftUI;
- the Worker — `worker/index.js` and `worker/mcp.js`, deployed by `wrangler.toml`;
- the site — `site/`, static HTML and CSS served through the Worker.

There is no separate server, no `client/`, and no `ops/` directory. A stack trace that
mentions a path outside those three is not from this project.

## 0. Every run, do these in order

1. Query §1 (active errors) and §2 (reports). Sort by users affected.
2. For each, decide: fix / resolve-in-PostHog / leave / bot (see §1 decision rules + §1a).
3. For each "resolve in PostHog" case, PATCH the issue now. Do not defer. Do not write the report first and promise to do it later.
4. For each "fix" case, file the issue, branch off `origin/main` via the project's ship helper, ship, and put the SHA in the report.
5. Run §3 (Replay Vision) and §4 (rageclicks). For every "verdict yes" or "rageclick on a critical surface", look at the session's own events in PostHog before acting. The scanner paraphrases.
6. Pull §6 (health) and §8 (volumes) for the report's "no new health issues" line.
7. Write the report at `docs/error-reports/<YYYY-MM-DD>.md` with the resolve/fix outcomes called out for each finding, not just the open ones.

Skipping step 3 is the most common drift. The next routine then spends its first 5 minutes re-deriving what was already known.

## 0a. Event names in HogQL need `concat`, not a quoted literal

Every query below writes `WHERE event = concat('$', '<name>')`. **Do not "simplify" it back to `event="$exception"`.** HogQL parses `$exception` inside a string literal as a *field reference*, so the comparison form returns HTTP 400 `Unable to resolve field: $exception` rather than an empty result.

It presents as a **slow query, not an error**, and that is what costs the time. A rejected response carries no `cache_key`, so the poll loop builds the URL `query/undefined/`, gets 404 every time, and returns `null`. A 1-hour `count()` returns inline in ~1s while a 24-hour one "never resolves", which looks exactly like a query that is merely expensive. Two rules:

- **Check the HTTP status and the presence of `cache_key` before polling.** A 400 arrives immediately; a queued query has `cache_key`.
- When a poll yields nothing, print the poll response once. A "Query undefined not found" response is the fingerprint of this bug.

Verified 21 Oct 2026 against `us.i.posthog.com` and `us.posthog.com` (both reject the literal form), with `concat` returning rows.

## 1. Active errors that need fixing

Pull every active error tracking issue, including ones from the last 24h that may be still affecting users. Rank by users affected, then by occurrence count.

```bash
cd /Users/sydlawrence/minithlabs/visualiser
set -a && source .env && set +a
```

```bash
# Active issues, last 50 by most recent (PostHog ignores ?status= in this endpoint, so count client-side)
curl -sS "https://us.i.posthog.com/api/projects/673583/error_tracking/issues/?limit=50&order_by=-last_seen" \
  -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);for(const r of d.results||[]){console.log([r.id,r.status,r.name,(r.description||"").slice(0,160),r.first_seen,r.last_seen].join(" | "))}})'
```

```bash
# Raw $exception events from the last 36h, grouped, with stack frames and a flag for bots
node -e '
const HOST="https://us.i.posthog.com",PROJECT="673583",KEY=process.env.POSTHOG_PERSONAL_API_KEY;
async function hog(q){
  // Grouped queries queue rather than answering inline, so this must poll.
  // Returning d.results here (the old body) yields undefined for exactly the
  // queries this routine exists to run.
  return hogPoll(q);
}

// Grouped $exception / $rageclick / $recording_observed queries can take 5+ minutes
// to compute. PostHog returns a cache_key immediately and you have to poll
// /api/projects/<p>/query/<cache_key>/ until status === "served" or "error".
// Use the polling helper below for any query that groups, joins, or scans >1M events.
async function poll(d, max=60) {
  if (d.results !== undefined) return d.results;
  // A rejected query comes back with neither results nor a cache_key. Polling
  // `query/undefined/` then 404s for the full 2 minutes and returns null, which
  // is indistinguishable from a slow query. Fail fast and say why.
  if (!d.cache_key) { console.log("query rejected: no results and no cache_key"); return null; }
  for (let i = 0; i < max; i++) {
    const r = await fetch(`${HOST}/api/projects/${PROJECT}/query/${d.cache_key}/`, {headers: {Authorization: `Bearer ${KEY}`}});
    const t = await r.text();
    let j; try { j = JSON.parse(t); } catch { return null; }
    if (j.status === "served" || j.results !== undefined) return j.results;
    if (j.status === "error" || j.error) return null;
    await new Promise(r => setTimeout(r, 2000));
  }
  return null;
}
async function hogPoll(q) {
  const r = await fetch(`${HOST}/api/projects/${PROJECT}/query/`, {method: "POST", headers: {Authorization: `Bearer ${KEY}`, "Content-Type": "application/json"}, body: JSON.stringify({query: {kind: "HogQLQuery", query: q}})});
  const d = await r.json();
  if (d.error) return null;
  return await poll(d);
}
;(async()=>{
  // 1) groups: one row per (types, vals), with users + sessions
  const groups=await hog(`
    SELECT toString(properties.$exception_types) AS types,
           substring(toString(properties.$exception_values),1,240) AS vals,
           count() AS n, uniq(person_id) AS users, uniq(properties.$session_id) AS sessions,
           min(timestamp) AS first_seen, max(timestamp) AS last_seen,
           any(toString(properties.$current_url)) AS url, any(toString(properties.$lib)) AS lib
    FROM events
    WHERE event=concat('$','exception') AND timestamp >= now() - INTERVAL 36 HOUR
    GROUP BY types, vals
    ORDER BY users DESC, n DESC LIMIT 40`);
  console.log("GROUPS\n"+JSON.stringify(groups,null,2));

  // 2) full $exception rows, so we can read the stack trace and look up the person
  const rows=await hog(`
    SELECT timestamp, distinct_id, toString(properties.$session_id) AS sid,
           toString(properties.$current_url) AS url, toString(properties.$browser) AS browser,
           toString(properties.$exception_message) AS msg,
           substring(toString(properties.$exception_list),1,1800) AS list,
           toString(properties.email) AS email, toString(properties.$virt_is_bot) AS bot
    FROM events WHERE event=concat('$','exception') AND timestamp >= now() - INTERVAL 36 HOUR
    ORDER BY timestamp LIMIT 40`);
  console.log("ROWS\n"+JSON.stringify(rows,null,2).slice(0,8000));
})()'
```

Decide for each finding:

- **New active in 24h, or spiking, or reopened** -> fix it
- **Older active, no new events in 24h but still affecting users** -> check if the fix is already on `origin/main`; if yes, mark `done` in PostHog (see step 1a)
- **Single event, no user, body or URL is scanner-style** (e.g. `/.env`, `/wp-admin`, malformed JSON) -> bot, mark `resolved` in PostHog (see step 1a)
- **Stack trace resolves into our code at a known handled error** (404, 401, ECONNREFUSED to localhost) -> suppress in `site/analytics.js` `before_send` (the site) or `VisualiserMac/Sources/VisualiserMac/Analytics/Analytics.swift` (the app), mark `resolved`

> **Env-var fallback first.** When an event quotes a deterministic error string, do not assume the code has a bug. Search for a fallback that returns a dev default when a variable is missing. In this project the ones that matter are read at build time by `VisualiserMac/build-app.sh` — `POSTHOG_KEY`, `REPORT_TOKEN` and `SHARE_TOKEN` — and in the Worker by `wrangler.toml` and its secrets: `DISCORD_WEBHOOK_URL`, `NOTIFY_TOKEN`, `SHARE_TOKEN`, `ADMIN_TOKEN`. A missing `REPORT_TOKEN` means the app reports nothing and says so; a missing `SHARE_TOKEN` means sharing is refused with a 401. Both are visible in the app's own logs, but neither is an exception, so a report that says "the site refused it" may really be "the key was never baked in".

> **The HogQL queries below are written as a single inline IIFE that runs them sequentially.** Wall time per run is ~3 min because each polled query takes up to 30s. Run them in parallel via `Promise.all([hogPollOne('groups', ...), hogPollOne('rows', ...), hogPollOne('observed', ...), hogPollOne('rage_by_path', ...), hogPollOne('rage_detail', ...)])` and the same routine finishes in ~30s. The two REST queries and four fast HogQL counts should also run in parallel.

For each new code bug, find the root cause in `VisualiserMac/Sources/`, `worker/` or `site/`, reproduce from the stack, and fix. Block the app failing to start, the renderer failing to draw, and sharing failing first, then by users affected. Six fixes per run max.

### 1a. Resolve PostHog issues in the same run

This step is not optional. Every routine that finds an active issue with a fix already on `origin/main` should mark it `resolved` in PostHog before writing the report. Don't leave PostHog showing bugs the code no longer has, and don't make the next routine redo the work of finding the on-main commit.

> **"Fix is on `origin/main`" is not the same as "the fix is live in production".** Production lags `origin/main` by 30-100 commits routinely. Before resolving, verify the fix is also at the running build SHA:
> ```bash
> PROD_SHA=$(gh release view --json tagName -R sydlawrencedev/vibresia | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{console.log(JSON.parse(s).tagName.replace(/^v/,""))})')
> git merge-base --is-ancestor <fix-sha> origin/main && echo "on main" || echo "NOT on main"
> git merge-base --is-ancestor <fix-sha> "v$PROD_SHA" && echo "live in prod" || echo "fix is on main but NOT deployed"
> ```
> If the fix is on `origin/main` but the second check returns `NOT deployed` and the issue has had zero events since the fix commit, you can resolve (the fix is on its way out, no user will hit it again). If events are still arriving, leave active and note "fix on main, not yet deployed; check after next deploy" in the report.
>
> The released version is the tag: `VisualiserMac/VERSION` is written by `version.sh` at release time and the tag carries the same number. There is no build-commit endpoint to read — `git tag` is the record.

To resolve:

```bash
curl -sS -X PATCH "https://us.i.posthog.com/api/projects/673583/error_tracking/issues/<ISSUE_ID>/" \
  -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"status": "resolved"}'
```

The response is the updated issue object with `status: "resolved"`. Verify with the GET in step 1 (`?order_by=-last_seen`) that the issue is no longer in the active list.

When to resolve vs. leave active:

- The fix is on `origin/main` AND live in production (verified against `/health` build SHA, see the blockquote above) AND the issue has had no events since before the fix landed -> resolve
- The fix is on `origin/main` but the issue has had events since -> leave active and note "fix is on main, events still arriving; check after next deploy" in the report
- The fix is on `origin/main` but NOT yet deployed (verified `/health` build SHA) AND zero events since the fix commit -> resolve, note "fix on main, awaiting deploy" in the report
- The fix is not on `origin/main` and the issue is still firing -> don't resolve, fix it
- The issue is a bot/scanner/known-handled error -> resolve, with a one-line note in the report

Same for self-driving reports (step 2): if the report describes something already fixed on `origin/main` and no new behaviour is firing, PATCH `/api/projects/673583/signals/reports/<id>/` with `{"status": "resolved"}` and note it in the report.

## 2. Active new reports that need fixing

The self-driving inbox lives at `/signals/reports/`. Statuses are `potential` (raw signal, not yet grouped), `ready` (in inbox, awaiting action), `resolved` (fixed). "Active" = `status === 'ready'`.

```bash
curl -sS "https://us.i.posthog.com/api/projects/673583/signals/reports/?status=ready&limit=15" \
  -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);console.log("count:",d.count);for(const r of d.results||[])console.log([r.id,r.status,r.title,r.created_at].join(" | "))})'
```

Also check the newest reports regardless of status, to spot anything that auto-resolved but still needs a follow-up:

```bash
curl -sS "https://us.i.posthog.com/api/projects/673583/signals/reports/?limit=15&order_by=-created_at" \
  -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY"
```

Anything new since yesterday that is `ready` or `potential` and points at a code bug -> create an issue in the relevant team's queue. Anything that needs a product decision (not a code fix) -> "Needs Syd" section, do not file.

## 3. Replay Vision findings

`$recording_observed` carries the scanner output in `scanner_output_*` properties. The observed session is `properties.session_id`. Use it to confirm the problem is real and repeatable.

```bash
node -e '
const HOST="https://us.i.posthog.com",PROJECT="673583",KEY=process.env.POSTHOG_PERSONAL_API_KEY;
async function hog(q){
  const r=await fetch(`${HOST}/api/projects/${PROJECT}/query/`,{method:"POST",headers:{Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:JSON.stringify({query:{kind:"HogQLQuery",query:q}})});
  const d=await r.json();
  if(d.error){console.error("HogQL error:",d.error,(d.detail||"").slice(0,200));return null}
  if(d.results!==undefined) return d.results;          // cheap query, answered inline
  if(!d.cache_key){console.error("no cache_key and no results - rejected query");return null}
  for(let i=0;i<120;i++){                                // queued query, ~5 min ceiling
    await new Promise(res=>setTimeout(res,2500));
    const pr=await fetch(`${HOST}/api/projects/${PROJECT}/query/${d.cache_key}/`,{headers:{Authorization:`Bearer ${KEY}`}});
    const j=await pr.json().catch(()=>null);
    if(!j) continue;
    if(j.error){console.error("HogQL poll error:",j.error);return null}
    if(j.results!==undefined) return j.results;
  }
  console.error("HogQL poll timed out");
  return null;
}
;(async()=>{
  // List available $recording_observed keys once, so we know what to query
  const keys=await hog(`SELECT arrayJoin(JSONExtractKeys(properties)) k, count() n FROM events WHERE event=concat('$','recording_observed') AND timestamp >= now() - INTERVAL 7 DAY GROUP BY k ORDER BY n DESC LIMIT 80`);
  console.log("KEYS\n"+JSON.stringify(keys));

  // Detail for the last 36h: verdict + notability + reasoning + subject email
  const obs=await hog(`
    SELECT timestamp,
           toString(properties.session_id) AS sid,
           toString(properties.recording_subject_email) AS email,
           toString(properties.scanner_output_verdict) AS verdict,
           toString(properties.scanner_output_notability) AS notability,
           toString(properties.scanner_output_confidence) AS confidence,
           toString(properties.scanner_output_key_moment_ms) AS key_ms,
           substring(toString(properties.scanner_output_reasoning),1,2500) AS reasoning,
           substring(toString(properties.scanner_output_notability_reason),1,600) AS why
    FROM events WHERE event=concat('$','recording_observed') AND timestamp >= now() - INTERVAL 36 HOUR
    ORDER BY timestamp DESC LIMIT 40`);
  console.log("OBS\n"+JSON.stringify(obs,null,2));
})()'
```

For each `verdict=yes` finding, look at the session's own events in PostHog to confirm the scanner's read before acting. The scanner paraphrases UI text and gets it wrong surprisingly often. A finding worth acting on:

- shows a clear failure in the session events (exception, failed request, rageclick pattern)
- or is on a critical surface (signup, onboarding, paywall, checkout)
- or has high notability (>= 0.6) and matches a known class (e.g. a 401 that signs the user out, a button that does nothing)

If the scanner's read is wrong, ignore. If the session events support it, file an issue and assign to yourself. Do not file based on the scanner's text alone.

## 4. Rage clicks

Group `$rageclick` events by `properties.$pathname` and `properties.$el_text`. Ignore one-off single-session noise unless on signup, onboarding, paywall or checkout.

```bash
node -e '
const HOST="https://us.i.posthog.com",PROJECT="673583",KEY=process.env.POSTHOG_PERSONAL_API_KEY;
async function hog(q){
  const r=await fetch(`${HOST}/api/projects/${PROJECT}/query/`,{method:"POST",headers:{Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:JSON.stringify({query:{kind:"HogQLQuery",query:q}})});
  const d=await r.json();
  if(d.error){console.error("HogQL error:",d.error,(d.detail||"").slice(0,200));return null}
  if(d.results!==undefined) return d.results;          // cheap query, answered inline
  if(!d.cache_key){console.error("no cache_key and no results - rejected query");return null}
  for(let i=0;i<120;i++){                                // queued query, ~5 min ceiling
    await new Promise(res=>setTimeout(res,2500));
    const pr=await fetch(`${HOST}/api/projects/${PROJECT}/query/${d.cache_key}/`,{headers:{Authorization:`Bearer ${KEY}`}});
    const j=await pr.json().catch(()=>null);
    if(!j) continue;
    if(j.error){console.error("HogQL poll error:",j.error);return null}
    if(j.results!==undefined) return j.results;
  }
  console.error("HogQL poll timed out");
  return null;
}
;(async()=>{
  const byPath=await hog(`
    SELECT toString(properties.$pathname) path,
           substring(toString(properties.$el_text),1,80) el,
           count() n, uniq(person_id) users, uniq(properties.$session_id) sessions, max(timestamp) last_seen
    FROM events WHERE event=concat('$','rageclick') AND timestamp >= now() - INTERVAL 24 HOUR
    GROUP BY path, el ORDER BY users DESC, n DESC LIMIT 30`);
  console.log("BY PATH\n"+JSON.stringify(byPath,null,2));

  // Detail for the top page, so we can read the click chains
  const detail=await hog(`
    SELECT timestamp, distinct_id, toString(properties.$session_id) sid,
           toString(properties.$pathname) path, toString(properties.$el_text) el,
           substring(toString(properties.$elements_chain),1,400) chain, toString(properties.$browser) browser
    FROM events WHERE event=concat('$','rageclick') AND timestamp >= now() - INTERVAL 24 HOUR
    ORDER BY timestamp LIMIT 50`);
  console.log("DETAIL\n"+JSON.stringify(detail,null,2).slice(0,5000));
})()'
```

For a rageclick to be a real bug, the same element should be clicked 3+ times in <1s AND the click should not produce a change event. If the change event fires, the click worked and the user is just impatient. The chart legend and toggle pattern (e.g. `Include State Pension` checkbox) shows up here regularly as a one-off and is not a bug.

## 5. Excluding bots and internal users

- The `/.env` SyntaxError, `wp-admin` probes, malformed JSON bodies, unknown paths -> scanner/bot
- `$virt_is_bot === true` on the event -> bot (in Replay Vision, this describes the scanner, not the visitor - check the observed session's own events)
- Any distinct_id whose `persons.email` matches the internal-account pattern -> internal, ignore

Persons-table email lookups in HogQL need `properties.email` (the field name is `email`, not `distinct_id`):

```bash
node -e '
const HOST="https://us.i.posthog.com",PROJECT="673583",KEY=process.env.POSTHOG_PERSONAL_API_KEY;
fetch(`${HOST}/api/projects/${PROJECT}/query/`,{method:"POST",headers:{Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:JSON.stringify({query:{kind:"HogQLQuery",query:`SELECT properties.email FROM persons WHERE id = "<PERSON_ID>" LIMIT 1`}})}).then(r=>r.json()).then(d=>console.log(d.results))'
```

## 6. Health snapshot (for the report's "no new health issues" line)

```bash
curl -sS "https://us.i.posthog.com/api/projects/673583/health_issues/?limit=30" \
  -H "Authorization: Bearer $POSTHOG_PERSONAL_API_KEY" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);const a=(d.results||[]).filter(r=>r.status!=="resolved"&&!r.dismissed);for(const r of a)console.log([r.kind,r.severity,r.created_at,r.updated_at].join(" | "))})'
```

`no_live_events` is a false positive if you've seen $pageview events in the window; the `scroll_depth` and `reverse_proxy` warnings are config not bugs; `external_data_failure` is almost always the Stripe warehouse key. Don't act on those without a code change to suggest.

## 7. Filing issues

When something is a real code bug, add it as an issue in the relevant team's queue and assign to yourself. Use the convention from the most recent report at `docs/error-reports/<YYYY-MM-DD>.md` - source, analytics link, users affected, repro, root cause, fix idea. Don't file:

- bots (scanner requests to `/.env`, etc.)
- one-off session noise (single user, not on a critical surface)
- reports that match already-fixed-on-main behavior (resolve in PostHog instead)
- product decisions (escalate to the owner instead)

> **Config-only fixes still get filed, with a tag.** When the only thing standing between production and a working flow is a missing env var, a missing `wrangler.toml` setting, or a missing Worker secret, file the issue, but the body must say "config-only fix, no code diff, deploy required" and list the exact variable or secret that needs setting. Without that callout, future-Syd will look for a PR that does not exist. The Worker secrets are set with `npx wrangler secret put <NAME>`; the app's build-time variables are set in `VisualiserMac/.env` and baked in by `build-app.sh`.

## 8. Volumes and sanity check

```bash
node -e '
const HOST="https://us.i.posthog.com",PROJECT="673583",KEY=process.env.POSTHOG_PERSONAL_API_KEY;
async function hog(q){
  const r=await fetch(`${HOST}/api/projects/${PROJECT}/query/`,{method:"POST",headers:{Authorization:`Bearer ${KEY}`,"Content-Type":"application/json"},body:JSON.stringify({query:{kind:"HogQLQuery",query:q}})});
  const d=await r.json();
  if(d.error){console.error("HogQL error:",d.error,(d.detail||"").slice(0,200));return null}
  if(d.results!==undefined) return d.results;          // cheap query, answered inline
  if(!d.cache_key){console.error("no cache_key and no results - rejected query");return null}
  for(let i=0;i<120;i++){                                // queued query, ~5 min ceiling
    await new Promise(res=>setTimeout(res,2500));
    const pr=await fetch(`${HOST}/api/projects/${PROJECT}/query/${d.cache_key}/`,{headers:{Authorization:`Bearer ${KEY}`}});
    const j=await pr.json().catch(()=>null);
    if(!j) continue;
    if(j.error){console.error("HogQL poll error:",j.error);return null}
    if(j.results!==undefined) return j.results;
  }
  console.error("HogQL poll timed out");
  return null;
}
;(async()=>{
  const v=await hog(`SELECT count() views, uniq(person_id) people FROM events WHERE event=concat('$','pageview') AND timestamp >= now() - INTERVAL 24 HOUR`);
  console.log("24h pageviews, people:",JSON.stringify(v));
  const e=await hog(`SELECT count() n, uniq(person_id) users FROM events WHERE event=concat('$','exception') AND timestamp >= now() - INTERVAL 24 HOUR`);
  console.log("24h exceptions:",JSON.stringify(e));
  const r=await hog(`SELECT count() n, uniq(person_id) users FROM events WHERE event=concat('$','rageclick') AND timestamp >= now() - INTERVAL 24 HOUR`);
  console.log("24h rageclicks:",JSON.stringify(r));
  const o=await hog(`SELECT count() n FROM events WHERE event=concat('$','recording_observed') AND timestamp >= now() - INTERVAL 24 HOUR`);
  console.log("24h observed:",JSON.stringify(o));
})()'
```

## 9. Report

Write to `docs/error-reports/<YYYY-MM-DD>.md` (in the main working tree, uncommitted):

- Window covered
- Findings: source, PostHog link, users affected, root cause, fix + commit, or why not fixed
- For each finding that was "resolve in PostHog", record the issue id and the new status. The next routine should be able to skip the lookup.
- "Needs Syd" only for things that genuinely need a product decision or missing credentials
- 5-line summary at the end

Use the format from the most recent report in that directory as the template.

## 10. Lessons and API pitfalls

Things that bit this routine in the past and will bite it again:

- **Signal reports CAN be resolved through the PostHog MCP connector** (verified 29 Oct 2026). `inbox-reports-set-state` with `{"id": "<uuid>", "state": "resolved", "dismissal_reason": "fixed_outside_posthog", "dismissal_note": "<fix sha, live in <build sha>>"}` returns `status: resolved`. Only the REST `PATCH` described below silently drops the status. Prefer the connector; fall back to "left open" only when it is unavailable.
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
- **`event="$name"` never works.** See §0a — `concat` is required, and the failure masquerades as slowness.
- **HogQL is not case-insensitive about this**: `event='pageview'` returns a confident `0`, because the real event name is `$pageview`. A zero here means "wrong filter", not "no traffic".
- **A `0` click count at positions 11-20 is not a CTR problem.** Page 2 earns almost nothing regardless of snippet quality. Judge those on position, not CTR.
- **`Δpos` is `current − previous` position, so NEGATIVE IS BETTER.** See `gsc-keyword-harvesting.md` — it reads as a regression next to a `pos=` figure and has been misread that way.

- **PostHog `error_tracking/issues/?status=active` ignores the `status` filter.** The list endpoint always returns the most recent. Count `active` client-side by checking `r.status === "active"`. See the project's own notes on the endpoint.
- **The same is true for `signals/reports` field naming.** Statuses are `potential` (raw, not in inbox), `ready` (in inbox, awaiting action), `resolved` (fixed). "Active" means `ready`, not "not resolved".
- **Slow HogQL queries return a `cache_key`, not `results`.** The first response is `200` with `cache_key`, `cache_target_age`, `clickhouse`, and no `results`. Grouped queries over `$exception` / `$rageclick` / `$recording_observed` hit this regularly. Poll `/api/projects/<p>/query/<cache_key>/` with a 2s sleep until `status === "served"`, or for at most ~2 minutes. Use `hogPoll`, not `hog`, for any grouped query. Don't fall back to "I'll just look at the issue list"; you lose the 24h signal.
- **`error_tracking/issues/<id>/events/` does not exist.** PostHog returns `404 not_found`. To get events for an issue, you need either the issues list (limited fields) or the `$exception` events query (slow). Don't waste time on the events endpoint.
- **`persons` table in HogQL uses `properties.email`, not `email` and not `distinct_id`.** `distinct_id` is an events field; the persons table exposes it through the `id` column. A query that asks for `persons.distinct_id` returns a "Unable to resolve field" error.
- **Bot and internal-user exclusion matters.** `/.env`, `/wp-admin`, malformed JSON, unknown paths are scanners. `$virt_is_bot=true` is set on the scanner's event, not the observed session in Replay Vision. Email matches against `sydlawrence@gmail.com` are internal. Don't file on these.
- **A resolved PostHog issue is not the same as a fix in the code.** After a deploy, wait for the next poll before resolving. After a fix is on `origin/main` but not yet deployed, leave the issue active but note "fix is on main, awaiting deploy" in the report.
- **The user did not say "fix the bug".** This routine is read-and-resolve. Production deploys are still manual. Don't push to main unless the brief said "ship it" or the finding is on a critical surface.
- **The Worker has no process to restart.** It is deployed with `npx wrangler deploy`, and the running version is the one in the edge until the next deploy. `git pull` changes nothing about what is serving. `gh release view --json tagName` says what was last released, and `/api/health` says whether the Discord and notify secrets are configured — it does not say which commit is running.
- **Env-var fallback to a dev-default is a silent production defect.** A handler that reads an environment variable and quietly carries on without it produces a deterministic, repeatable error but no log noise. The defect is invisible until a user hits the surface. In this project the pattern is `Bundle.main.object(forInfoDictionaryKey:)` in Swift and `env.SOMETHING || ""` in the Worker — the app's `ShareLinkStore.token` is empty when the build had no `SHARE_TOKEN`, and `ShareLinkStore.makeLink` refuses with "the link was empty" rather than crashing. Treat a deterministic error and a missing key as one finding, not two.
- **The issue list endpoint does not return `last_seen`, `users`, or `occurrences`.** `GET /error_tracking/issues/?order_by=-last_seen` returns the issue with `id`, `status`, `name`, `description`, `first_seen`, but `last_seen`, `users`, and `occurrences` are silently `undefined`. The detail endpoint `/error_tracking/issues/<id>/` is even sparser (id, status, severity, name, description, first_seen, assignee, external_issues, cohort). Do not decide resolve-vs-leave from the issue endpoint alone; query `$exception` events grouped by `properties.$exception_issue_id` for true counts. The current routine's step 1 print loop already prints blanks for those fields - rewrite it to come from the HogQL groups query, not the REST list.
- **"Subscription checkout breakage" is a recurring Replay Vision paraphrase, not a signal class.** The scanner quotes a button the session events do not corroborate — an empty `el_text`, no matched event, no failed request — and the paraphrase is the same shape whatever the product. Vibresia has no subscription and no checkout: the conversion is a download, tracked as `download_clicked` on the site and `download_requested` in the Worker. When the scanner quotes something this project does not have, do not file based on the scanner text.

