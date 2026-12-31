# Security review — Vibresia

**Reviewer:** Ari Hartman (Security Researcher)
**Date:** 2026-11-05
**Scope:** Cloudflare Worker, shared-vibescape API, admin endpoint, Discord notification
forwarding, scripts, secrets handling, HTTP headers, D1 queries, web/MCP plugin manifests,
macOS app security-sensitive boundaries, and the newly installed agent kit files.
**Method:** read-only. No files edited, no network requests made. Every finding below was
reproduced locally against the Worker code with `fetch` stubbed; the Worker test suite was
run unchanged (91/91 pass).

---

## Summary

Seven findings. One needs action today: a live Discord webhook URL is sitting in the
working tree in two places, and the check that is supposed to catch exactly this cannot
see it.

| # | Finding | Severity |
|---|---|---|
| 1 | Live Discord webhook URL in the working tree; the leak check cannot find it | **Critical** |
| 2 | Discord `@everyone` injection on the download and error embeds | **High** |
| 3 | Public MCP server can publish anyone's share to the public gallery | **High** |
| 4 | Public share token can change any share's gallery visibility and overwrite its name | **High** |
| 5 | MCP create path has no size cap — free storage and a quota burner | **Medium** |
| 6 | Self-updater does not verify the code signature of what it installs | **Medium** |
| 7 | No Content-Security-Policy, no HSTS | **Low** |

---

## 1. A live Discord webhook URL is in the working tree, and the leak check cannot see it

**Severity: Critical**

### What it is

A Discord webhook URL — a credential that lets anyone holding it post to the channel —
is present in two files in the working tree. Neither file is tracked by git, and neither
is in `.gitignore`, so a single `git add -A` publishes it to `github.com/sydlawrencedev/vibresia`,
which is a public repository. The script written to catch this leak passes.

### Where it is

- `routines/ongoing-market-scanner.md:52` — "Where to post is `<redacted>`."
- `.agents/.kitstate.json:13389` — the same URL, under `parts/routine:ongoing-market-scanner/answers/discord_channel`.

The second one matters more: `.agents/.kitstate.json` is the kit's installed state file,
and it is read by every agent that starts in this project. It is 503 KB of machine-written
state that gets rewritten on every setup run, which is exactly the shape of file that
gets committed by accident.

### How it is reached

There is no exploit. The file is simply there, and the next person to run `git add -A`
or `git commit -am` before a `.gitignore` entry exists ships it.

The check that should have stopped this is `scripts/check-no-webhook-leak.sh`. It fails
to find the URL because it searches with `git grep`:

```
scripts/check-no-webhook-leak.sh:19   matches=$(git grep -InE 'NOTIFY_TOKEN\s*=\s*...')
scripts/check-no-webhook-leak.sh:20   matches=$(git grep -InE 'SHARE_TOKEN\s*=\s*...')
scripts/check-no-webhook-leak.sh:24   matches=$(git grep -InE 'discord(app)?\.com/api/webhooks/...')
```

`git grep` reads the index, not the working tree. Untracked files are invisible to it.
Among ignored files the script only inspects `.env` and `.dev.vars` explicitly
(lines 25-38). Every other untracked-and-ignored file in the repository is outside its
field of view.

Confirmed by running it:

```
$ bash scripts/check-no-webhook-leak.sh
no webhook URLs, notify tokens or share tokens in tracked files
$ echo $?
0
```

The script exits 0 while the URL sits in the tree. `git add -An --dry-run` confirms
`routines/` and `agents/` would be staged.

### Why it matters

Anyone holding this URL can post arbitrary messages to the project's Discord channel.
It cannot be revoked without recreating the webhook in Discord, which breaks every
integration pointing at it. The project's own comment in the script header says exactly
this: "one webhook URL got committed and then baked into dozens of release tags, where
it stayed long after it was supposed to be rotated." That has happened once already.

The blast radius is bounded — it is a notification channel, not a system of record — but
it is a standing credential in a public repo, and it is the second time.

### What to do

1. **Rotate the webhook now.** Delete it in Discord, create a new one, and set it with
   `npx wrangler secret put DISCORD_WEBHOOK_URL`. Do the same for
   `DISCORD_GALLERY_WEBHOOK_URL` if it is a separate one. Treat the old URL as
   compromised regardless of whether it was ever pushed.
2. **Remove it from the two files.** Replace the literal in
   `routines/ongoing-market-scanner.md:52` with a reference to a secret the routine
   reads at run time, and clear the `discord_channel` answer from
   `.agents/.kitstate.json`.
3. **Add the agent kit directories to `.gitignore`.** `.claude/` is already ignored
   (line 14). `.agents/`, `.opencode/`, `routines/`, `agents/`, `brand/`,
   `boilerplates/` and `tools/` are not, and all of them are untracked-but-not-ignored
   right now.
4. **Fix the check.** Replace `git grep` with a working-tree walk so untracked files are
   covered:

   ```bash
   matches=$(grep -rInE 'discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_.-]{20,}' \
     --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=worktrees . 2>/dev/null || true)
   ```

   Keep the `git grep` too — it is a cheap second opinion — but do not rely on it alone.
   Then add a regression test that plants a fake webhook URL in a scratch file and
   asserts the script exits non-zero.

### The check that proves the fix worked

```bash
# Before: exits 0 with the URL in the tree
bash scripts/check-no-webhook-leak.sh; echo "exit: $?"

# After: exits 1
```

And, after rotation, verify the old URL no longer authenticates against Discord and
that the new one is in the Worker secret store (`npx wrangler secret list`).

---

## 2. Discord `@everyone` injection on the download and error embeds

**Severity: High**

### What it is

The embed posted to Discord on a download, and the embed posted on a crash report, do
not carry `allowed_mentions`. Discord therefore reads mentions out of them. The download
embed carries three fields that an attacker fully controls: the `src` query parameter,
the `Referer` header, and the `User-Agent` header. Any of them can carry `@everyone`.

### Where it is

- `worker/index.js:193` `buildDownloadEmbed` — returns a payload with no `allowed_mentions`.
- `worker/index.js:454` `buildErrorEmbed` — same.

The gallery embed at `worker/index.js:239` `buildGalleryEmbed` **does** set it, at
line 262:

```js
allowed_mentions: { parse: [] },
```

with a comment explaining exactly this hazard:

> Nobody's name is allowed to ping a channel here. Discord reads a mention out of a
> webhook's text by default, and a vibescape called "@everyone" would then ring the bell
> for the whole server.

The hazard was identified and fixed for one embed. The other two were not given the
same treatment.

### How it is reached

`GET /download?src=@everyone` with a normal browser user agent and a `Referer` of
`https://evil.example/@here`. The `src` parameter is copied into the "Source" field at
line 196, the referrer into "Referrer" at line 202-204.

The `AUTOMATION` filter at line 52 does not help — it matches on the user agent, and the
attacker's user agent is an ordinary browser string. The rate limiter at line 98 allows
30 per hour, which is plenty.

### Evidence

Reproduced against the Worker with `fetch` stubbed:

```
$ GET /download?src=%40everyone
Referer: https://evil.example/@here
User-Agent: Mozilla/5.0 (Macintosh) Safari/605.1.15

DISCORD PAYLOAD SENT:
{
  "username": "Vibresia",
  "embeds": [{
    "title": "🎉 Somebody downloaded Vibresia",
    "fields": [
      { "name": "Source",   "value": "@everyone" },
      { "name": "Referrer", "value": "https://evil.example/@here" },
      ...
    ]
  }]
}
allowed_mentions present? false
```

`buildErrorEmbed` is the same: `allowed_mentions` is `undefined`. The `/api/notify`
endpoint that reaches it needs the `NOTIFY_TOKEN`, which ships in the app bundle, so it
is reachable by anyone who downloads the app.

### Why it matters

A `@everyone` in a download notification rings the bell for everyone in the channel, on
a schedule an attacker chooses, with text they wrote. It is a cheap way to turn your
own release announcements into a channel-wide alert flood, and to get arbitrary text
into a channel people trust. `@here` and role mentions (`<@&id>`) work the same way.

The severity is bounded by the rate limit — 30 per hour — but the rate limit is
per-isolate module state (line 77-82), so a Worker with many isolates can post far
more.

### What to do

Add `allowed_mentions` to both builders, matching what the gallery embed already does:

```js
// worker/index.js — buildDownloadEmbed, in the returned object
return {
  username: undefined,
  allowed_mentions: { parse: [] },
  embeds: [ ... ],
};

// worker/index.js — buildErrorEmbed, in the returned object
return {
  username: undefined,
  allowed_mentions: { parse: [] },
  embeds: [ ... ],
};
```

Better still, put it in `postDiscord` (`worker/index.js:267`) so every payload gets it
whether or not the builder remembered — that is the one place that cannot be forgotten:

```js
async function postDiscord(env, payload, webhookUrl) {
  const body = JSON.stringify({ ...payload, allowed_mentions: { parse: [] } });
  ...
}
```

Also escape or strip `@` from the `src` parameter at the boundary. `src` is a placement
name from the site (`hero`, `footer`, `share_fallback`) — an allow-list is cheap and
removes the field as an injection vector entirely.

### The check that proves the fix worked

Add to `worker/index.test.js`:

```js
test("a download cannot ping the channel", async () => {
  const { posts } = await run("https://vibresia.com/download?src=" + encodeURIComponent("@everyone"), {
    headers: { "user-agent": BROWSER_UA },
  });
  assert.deepEqual(posts[0].body.allowed_mentions, { parse: [] });
});
```

---

## 3. The public MCP server can publish anyone's share to the public gallery

**Severity: High**

### What it is

`share_vibescape` on the public MCP server sets `is_public = 1` on any share id it is
given. There is no token, no capability, no ownership check. The MCP server is
unauthenticated by design — `worker/mcp.js:18-22` says so explicitly — so anyone can
publish any share to the public gallery.

This matters more than it first appears because the gallery is a public index of names
and authors. The app's share sheet asks the user first, and tells them the name and
author are public. The MCP path skips that consent entirely.

### Where it is

`worker/mcp.js:462-475`:

```js
case "share_vibescape": {
    const id = typeof args.id === "string" ? args.id.trim() : "";
    if (!SHARE_ID_PATTERN.test(id)) { ... }
    if (rateLimited(shareLogs, clientAddress(request), 1, SHARE_MAX_PER_HOUR)) { ... }
    const row = await env.SHARES.prepare("SELECT id FROM shares WHERE id = ?").bind(id).first();
    if (!row) return textResult("There is no vibescape with that id.", true);
    await env.SHARES.prepare("UPDATE shares SET is_public = 1 WHERE id = ?").bind(id).run();
    ...
}
```

Compare `worker/index.js:1091` `handleShareUpdate`, which requires the `editKey`
capability and returns 403 without it (line 1107-1109). The MCP path has no equivalent.

### How it is reached

`POST /mcp` with a JSON-RPC `tools/call` for `share_vibescape` and the id of a share
that was deliberately kept private. The id space is six characters from a 33-character
alphabet (about a billion), and `GET /api/share/<id>` returns the payload of any
existing id to anyone — so ids are discoverable, and the `/api/gallery` and the
`/s/<id>` pages confirm which ones exist.

The rate limit is 60 per hour per address (line 268), which is not a meaningful
obstacle.

### Evidence

Reproduced with a stub D1 holding one row:

```
$ tools/call share_vibescape {"id":"abc234"}
  SQL RUN: UPDATE shares SET is_public = 1 WHERE id = ? | [ 'abc234' ]
RESULT: "Listed: https://vibresia.com/s/abc234
         It is in the public gallery now, at https://vibresia.com/vibescapes"
```

No token was presented. The share had an `edit_key` belonging to somebody else, and it
was published anyway.

### Why it matters

A share made privately — by a person who unticked the gallery box, or by an agent that
created it — can be listed on the public gallery page under its author's name without
that author's consent. The gallery is indexed by search engines (`/vibescapes` is in the
sitemap), so a name published there is nameable and durable. The blast radius is one
channel ping plus a permanent listing of somebody's name.

### What to do

Require the capability, exactly as the HTTP path does. The `edit_key` hash is already in
the table and `hashEditKey` already exists in `worker/index.js:777`.

Two options, in order of preference:

**Option A — require `editKey` in the tool call.** Add `editKey` to the
`share_vibescape` input schema, and check it against the row before the UPDATE:

```js
const row = await env.SHARES.prepare("SELECT id, edit_key FROM shares WHERE id = ?").bind(id).first();
if (!row) return textResult("There is no vibescape with that id.", true);
if (!row.edit_key) {
  return textResult("That vibescape was made before shares had a capability, so it "
    + "cannot be listed from here. Open it in the app and share it from there.", true);
}
const supplied = typeof args.editKey === "string" ? args.editKey : "";
if (!supplied || await hashEditKey(supplied) !== row.edit_key) {
  return textResult("That is not yours to list.", true);
}
```

**Option B — make the MCP path list-only.** Have `share_vibescape` create its own new
share rather than publishing somebody else's. This is less capable but removes the
consent problem entirely.

Either way, update the tool description (line 98) so the agent is told the capability
is required, and update `site/agents.html` and the ChatGPT plugin's `test_cases` if the
tool's contract changes.

### The check that proves the fix worked

```js
test("the MCP server cannot list somebody else's vibescape", async () => {
  // share exists, has an edit_key, none supplied
  const result = await callTool({ name: "share_vibescape", arguments: { id: "abc234" } }, env, request);
  assert.ok(result.isError);
  // and the row is untouched
});
```

---

## 4. The public share token can change any share's gallery visibility and overwrite its name

**Severity: High**

### What it is

`SHARE_TOKEN` ships inside the app binary, in plaintext, in `Info.plist`. The codebase
knows this and calls it "a speed bump, not a lock" (`worker/index.js:892-896`). That is
a reasonable position for stopping a script that fills the site with junk. It is not a
reasonable position for operations that change somebody else's share.

Two endpoints use `SHARE_TOKEN` as their only authority and perform operations on rows
the caller does not own.

### Where it is

**a) `PATCH /api/share/<id>` — `worker/index.js:869` `handleSharePatch`.**

```js
const token = request.headers.get("x-av-token") || "";
if (!env.SHARE_TOKEN || token !== env.SHARE_TOKEN) {
  return Response.json({ ok: false, error: "unauthorised" }, { status: 401 });
}
...
await setPublic(env, id, body.public);
```

No `editKey`. Any holder of the public token can list or unlist any share.

**b) `POST /api/share` — `worker/index.js:981-991`.**

When a share already exists (found by `key` or payload hash), the handler calls
`setPublic(env, existing.id, isPublic)` on it — the row it found, which may be
somebody else's share. The `editKey` check at line 972-979 only guards the *delete* of a
replaced share; it does not guard the gallery flag.

Note that the `key` is a hash of the vibescape's content, and `GET /api/share/<id>`
returns it to anyone who has the id. An attacker who finds a share id can learn its key
and use it here.

**c) The admin `edit` action can overwrite a share's name and author.**

`worker/index.js:1553` `handleAdminAction` case `"edit"` is behind `ADMIN_TOKEN`, which
is a proper secret. But it rewrites the payload's embedded name and author
(`rewritePayloadNames`, line 1578) and sets `admin_edited = 1`. That part is by design
and properly gated — noting it only because it is the one place where the "corrected
words" are authoritative over the maker's.

### How it is reached

The token is in the shipped app. Any user who has downloaded Vibresia has it:

```
$ plutil -p VisualiserMac/build/Vibresia.app/Contents/Info.plist | grep Token
  "ReportToken" => "413443843a9039ecc8d83aa94611a72ad4e9dc5336fe869f"
  "ShareToken"   => "35e05daed212f8a0ba7393e8656f0ede52090ad28765e090"
```

It is also in the local `VisualiserMac/.env`, which is gitignored — good — but the
shipped value is the one that matters, and it is public by construction.

### Evidence

Reproduced with a stub D1 holding a share owned by somebody else, presenting only the
public share token and the share's own `key`:

```
$ POST /api/share
  {"payload":"x","name":"Mine","author":"Me","key":"theirkey","public":true}
  (no editKey)

STATUS: 200
BODY: {"ok":true,"id":"abc234","url":"https://vibresia.com/s/abc234","public":true,"existing":true}

SQL executed:
  UPDATE shares SET is_public = ? WHERE id = ? :: 1, abc234
```

The share was published. The `editKey` capability that protects the same row's
*contents* was never consulted.

### Why it matters

Combined with finding 3, the gallery's privacy boundary is advisory. A share can be
listed by three different routes, and the two cheapest routes need no capability at
all.

The narrow version of this — an attacker with the public token flipping a flag — is
close to what the token is documented to permit ("it ships inside the app, so anyone
can read it out of the bundle... it is only a speed bump against a script filling the
site up"). The design intent is that the token does not authorise anything about a
*particular* share. `handleShareUpdate` gets that right. `handleSharePatch` and the
`existing` branch of `handleShareCreate` do not.

### What to do

**For `handleSharePatch`:** require the `editKey` capability, the same way
`handleShareUpdate` does. The helper already exists:

```js
// worker/index.js:869
if (!(await editKeyMatches(env, id, typeof body?.editKey === "string" ? body.editKey : ""))) {
  return Response.json({ ok: false, error: "not yours to change" }, { status: 403 });
}
```

The app must then send `editKey` on the PATCH. Update `ShareLinkStore.setGallery` in
`VisualiserMac/Sources/VisualiserMac/Share/ShareLinkStore.swift:233` to include it,
and keep the capability alongside the share id on the Mac.

**For the `existing` branch of `handleShareCreate`:** apply the same check before
`setPublic` on a row the caller did not create. The cleanest form is to only set the
flag on an existing row when the caller supplied a matching `editKey`; otherwise leave
the row's flag alone and report the existing id without changing it.

**Document the boundary.** The comment at `worker/index.js:892-896` says the token's
job is to stop a script filling the site up. Once the token also authorises gallery
visibility on other people's shares, that is no longer true, and the comment is
carrying a promise the code does not keep. Either narrow the token's powers or
correct the comment and the README at line 283.

### The check that proves the fix worked

```js
test("the share token alone cannot list somebody else's share", async () => {
  const response = await run(`https://vibresia.com/api/share/${id}`, {
    env, method: "PATCH",
    headers: { "x-av-token": SHARE_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ public: true }),
  });
  assert.equal(response.status, 403);
});
```

---

## 5. The MCP create path has no size cap — free storage and a quota burner

**Severity: Medium**

### What it is

`create_vibescape` on the public MCP server writes a row to D1 with no limit on the
size of the payload, the name or the author. The HTTP share API caps the payload at
16 KB (`MAX_PAYLOAD_CHARS`, `worker/index.js:515`) and the image at 400 KB. The MCP
path has no equivalent.

### Where it is

`worker/mcp.js:423-448`:

```js
case "create_vibescape": {
    const code = typeof args.code === "string" ? args.code : "";
    const name = typeof args.name === "string" ? args.name.trim() : "";
    if (code.trim() === "") return textResult("Give it some code to draw with.", true);
    if (name === "") return textResult("Give it a name.", true);
    if (rateLimited(createLogs, clientAddress(request), CREATE_SECONDS_BETWEEN, CREATE_MAX_PER_HOUR)) { ... }
    const payload = await encodePayload({ name, author: ..., url: null, shader: code });
    ...
    await env.SHARES.prepare("INSERT INTO shares (...) VALUES (?, ?, ?, ?, ?, ?)").bind(...).run();
```

No length check on `code`, `name` or `author`. Compare `worker/index.js:928-936`, which
checks all three.

### How it is reached

`POST /mcp` with a `tools/call` for `create_vibescape` and a large `code` argument.

### Evidence

Measured locally with the same `CompressionStream("deflate-raw")` the server uses:

| shader content | encoded payload |
|---|---|
| 500 KB of `"x"` (compresses well) | 728 chars |
| 400 KB of random base64 (does not compress) | **535,688 chars** |

So one unauthenticated call writes a ~535 KB row, where the HTTP API would refuse
anything over 16 KB. At the rate limit of 30 per hour per address, that is ~16 MB per
address per hour, and the limit is per-isolate module state, so it multiplies across
isolates.

### Why it matters

D1's free tier allows 5 GB stored and 100,000 rows written per day (the README at line
253 has these numbers). The MCP rate limit is 30 creates per hour per address, so a
single address can write about 480 MB per hour of incompressible payload — roughly a
tenth of the storage allowance, per hour. A handful of addresses exhausts the tier.
And because the D1 write quota is shared, filling it stops legitimate people sharing
vibescapes — which is exactly the failure the `SHARE_TOKEN` was introduced to prevent.

The `name` and `author` columns are unbounded too. Those are rendered onto the public
gallery page, so an unbounded name is also an unbounded page weight.

### What to do

Apply the same caps the HTTP path uses. Export them from one place so the two paths
cannot drift:

```js
// worker/mcp.js — near the other limits
const MAX_PAYLOAD_CHARS = 16384;
const MAX_NAME_CHARS = 120;
const MAX_AUTHOR_CHARS = 120;

// in create_vibescape, before encodePayload:
if (code.length > MAX_PAYLOAD_CHARS * 2) {
  return textResult(`That vibescape is too big to publish (max ${MAX_PAYLOAD_CHARS} characters).`, true);
}
if (name.length > MAX_NAME_CHARS) {
  return textResult("That name is too long.", true);
}
```

Better: share the constants and the check with `worker/index.js` by moving them into a
small module both import, so the two paths have one definition of "too big".

Also check the *encoded* length rather than only the source length, since compression
makes the relationship non-obvious in both directions:

```js
const payload = await encodePayload({ ... });
if (payload.length > MAX_PAYLOAD_CHARS) {
  return textResult("That vibescape is too big to publish.", true);
}
```

### The check that proves the fix worked

```js
test("the MCP server refuses a vibescape that is too big", async () => {
  const result = await callTool({
    name: "create_vibescape",
    arguments: { code: "x".repeat(200000), name: "Big" },
  }, env, request);
  assert.ok(result.isError);
});
```

---

## 6. The self-updater does not verify the code signature of what it installs

**Severity: Medium**

### What it is

The in-app updater downloads the release zip, extracts it, clears the quarantine
attribute, and replaces the running app with it. It never checks that the downloaded
app is signed by the expected developer. The `codesign --verify` call exists in the
release tooling (`VisualiserMac/scripts/notarize.sh:111`) but not in the code that
installs an update on a user's Mac.

### Where it is

`VisualiserMac/Sources/VisualiserMac/Update/UpdateChecker.swift:282-330`:

```swift
private func install(from url: URL) {
    guard Self.canSelfUpdate else { ... }
    URLSession.shared.downloadTask(with: url) { file, _, error in
        do {
            guard let file else { throw error ?? URLError(.badServerResponse) }
            let work = FileManager.default.temporaryDirectory.appendingPathComponent("vibresia-update-\(UUID().uuidString)")
            try FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)
            let zip = work.appendingPathComponent(Self.assetName)
            try FileManager.default.moveItem(at: file, to: zip)
            try Self.run("/usr/bin/ditto", ["-x", "-k", zip.path, work.path])
            guard let newApp = try FileManager.default.contentsOfDirectory(at: work, includingPropertiesForKeys: nil)
                    .first(where: { $0.pathExtension == "app" }) else { throw URLError(.cannotDecodeContentData) }
            DispatchQueue.main.async { self.swapAndRelaunch(newApp: newApp, scratch: work) }
        } catch { ... }
    }.resume()
}
```

and `swapAndRelaunch` at line 307, which writes a shell script that ends with:

```bash
xattr -dr com.apple.quarantine "$dest" 2>/dev/null
open "$dest"
```

Clearing the quarantine attribute on an unverified binary is what makes the lack of
signature checking matter: without it, Gatekeeper would have been the last check.

`grep -n "codesign\|spctl\|verify" UpdateChecker.swift` returns nothing.

### How it is reached

The download URL comes from the GitHub releases API over TLS
(`UpdateChecker.swift:147`), so an ordinary network attacker cannot substitute a
payload. The realistic paths are:

- A compromised GitHub account or a hijacked release token, which can publish a
  malicious `Vibresia.zip`. The app would then install it on every user's Mac that
  checks for updates, silently, with the quarantine flag removed. The hourly check
  (line 93-106) means this reaches users without them asking for anything.
- A malicious or compromised release in a fork or mirror the user has pointed the app
  at.
- Any future change that makes the download URL configurable, which is a small change
  away.

### Why it matters

The blast radius is arbitrary code execution on every Mac running the app, at a rate
the attacker chooses, with the user's privileges and no Gatekeeper prompt. The
`UpdateChecker` comment at lines 9-12 says builds are "signed with a Developer ID
certificate and notarized by Apple, so the downloaded copy opens on its own" — the
*build* is signed, but nothing in the update path checks that the thing it downloaded
carries that signature.

This is the standard trust model for a self-updating macOS app, and it is cheap to
implement.

### What to do

Verify the signature of the extracted app before it replaces anything, and check the
team identifier rather than only validity:

```swift
// In install(from:), after finding newApp and before swapAndRelaunch:
do {
    try Self.verifySignature(of: newApp)
} catch {
    DispatchQueue.main.async {
        self.alert("Update failed",
            "The downloaded update is not signed by Minith Labs, so it was not installed.")
    }
    return
}
```

```swift
private static let expectedTeamID = "YOURTEAMID"  // set from the signed build

private static func verifySignature(of app: URL) throws {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/codesign")
    process.arguments = ["--verify", "--deep", "--strict", "--verbose=2", app.path]
    try process.run()
    process.waitUntilExit()
    guard process.terminationStatus == 0 else {
        throw CocoaError(.fileReadCorruptFile)
    }

    // The team ID is the part that says whose signature it is. A valid
    // signature by anybody else is not the update.
    let info = Process()
    info.executableURL = URL(fileURLWithPath: "/usr/bin/codesign")
    info.arguments = ["-dv", "--verbose=4", app.path]
    let pipe = Pipe()
    info.standardError = pipe
    try info.run()
    let output = String(data: pipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
    info.waitUntilExit()
    guard output.contains("Authority=Developer ID Application: \(expectedTeamID)") else {
        throw CocoaError(.fileReadCorruptFile)
    }
}
```

Get the team ID from the signed build in `release.sh` and fail the release if it is
missing, so it cannot drift.

**Consider `spctl` as well.** `codesign --verify` proves the bytes match a signature;
`spctl --assess --type execute` proves the notarization ticket validates. The release
notes at `release.sh` explain why the ticket must be checked with
`stapler validate` — the same reasoning applies to the update path.

**Also apply the same check to `site/install.sh`.** It downloads and installs the app
too, and clears the quarantine flag at the end for the same reason. The install script
is public and curl-piped-to-bash, so it is a more visible target.

### The check that proves the fix worked

A test that builds a fixture app bundle, signs it with a test identity, and asserts
that `verifySignature` accepts it; and a fixture signed with a *different* team, and
asserts it is rejected. The release check should also assert that the expected team ID
is present in the built app's signature.

---

## 7. No Content-Security-Policy, no HSTS

**Severity: Low**

### What it is

The site's `_headers` file sets `X-Content-Type-Options`, `Referrer-Policy` and
`X-Frame-Options`, but no Content-Security-Policy and no
`Strict-Transport-Security`. The Worker does not set them either — the only
`Cache-Control` and `content-type` headers it emits are on the share page, the share
image, the gallery page and the two well-known files.

### Where it is

`site/_headers:19-25`:

```
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: geolocation=(), camera=(), microphone=(), interest-cohort=()
```

No CSP anywhere in `site/` or `worker/`. HSTS is not set by the Worker either, though
the Worker does redirect `http:` to `https:` (line 1717-1720).

### Why it matters

This is a hardening gap, not an exploitable weakness. Nothing in the current code
produces an injection that CSP would stop — the share page's HTML generation is
careful, and the client-side code uses `textContent` for untrusted values throughout.

But the share page is the one page that renders attacker-supplied content (a name, an
author, a shader), and a CSP is the belt to that braces. The page loads scripts from
`/share/`, fonts from `fonts.googleapis.com`, and analytics through the site's own
`/ingest` proxy — a CSP can be written for that shape without breaking anything.

HSTS matters more than the CSP. Without it, the first request to `vibresia.com` from a
fresh browser goes over plaintext and is exposed to a network attacker who can then
intercept the rest of the session, including the share links. The Worker handles the
`http:` → `https:` redirect, but that protection is only trustworthy once the browser
knows to use HTTPS from the start.

### What to do

Add HSTS. Cloudflare's zone setting is the right place, and it also applies to the
static assets the Worker serves:

```
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
```

Set it on the zone, not only in `_headers`, because `_headers` applies to asset
responses and the Worker-generated responses would need it added separately.

Add a CSP to `site/_headers`, scoped to the pages that need it. The share page is the
one that matters:

```
/share/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'
```

Start in report-only mode and read the violations before enforcing:

```
Content-Security-Policy-Report-Only: default-src 'self'; ...
```

`style-src 'unsafe-inline'` is needed because the pages set inline styles and the
gallery cards are built with inline `style` attributes. `script-src 'self'` with no
`unsafe-inline` and no `unsafe-eval` is the valuable part: it is what would stop an
injected `<script>` from running if a future change introduced an XSS.

### The check that proves the fix worked

```bash
curl -sI https://vibresia.com/share/ | grep -i strict-transport
curl -sI https://vibresia.com/s/abc234 | grep -i content-security-policy
```

Then load the share page in a browser with the console open and confirm there are no
CSP violations on a normal share page.

---

## Checked and found sound

These were examined and are not findings. Recording them so they are not re-opened.

**D1 injection.** Every query is parameterised with `.bind()`. The only template literal
in a SQL string is `galleryRows` at `worker/index.js:1396-1402`, where the interpolated
value is a hardcoded `""` or `"WHERE is_public = 1"` — never request input. The `id`
values are additionally validated against `SHARE_ID_PATTERN` before use.

**SSRF.** Every outbound `fetch` target is built from an environment variable
(`POSTHOG_HOST`, `DISCORD_WEBHOOK_URL`, `DISCORD_GALLERY_WEBHOOK_URL`). No request
header, parameter or body reaches a URL. `handleIngest` at `worker/index.js:427`
proxies to a fixed host and a fixed path — it is a narrow proxy to PostHog's `/batch/`,
not an open relay.

**XSS in the share page.** `buildSharePage` (`worker/index.js:563`) escapes correctly.
`escapeHtml` (line 544) covers `&<>"'`. The injected `<script>` payload is
`JSON.stringify`d with `<` escaped to `<` (line 582), and the payload itself is
base64url (`PAYLOAD_PATTERN`, line 529) so it cannot contain `<` even before that.
The `<title>` and meta swaps use a function replacement (line 590) so `$&` and `` $` ``
in a name cannot re-inject markup. The client-side code in `site/share/index.html`
uses `textContent` for the name and author (lines 150-158) and for the shader
(line 180).

**XSS in the recent-shares grid.** `site/share/recent.js:39-40` interpolates
`item.url` and `item.imageUrl` into `href` and `src` without escaping. Both are
server-constructed from a validated share id (`worker/index.js:1477`, `1480`), so they
are not attacker-controlled. The name and author, which *are* attacker-controlled, are
escaped at line 41-42.

**The `vibresia://` deep link handler.** `ShareImporter.decode`
(`VisualiserMac/Sources/VisualiserMac/Share/ShareImporter.swift:44`) validates the
scheme, the verb, the built-in slug against `Vibescape(rawValue:)` (which returns nil
for an unknown slug), and the share id against the regex at line 93 via `shareID(from:)`
at line 85. A malformed URL returns `.malformed` rather than crashing. No path traversal
into the file system.

**The local MCP server.** `MCPServer.swift` speaks JSON-RPC over stdin and stdout
only. It opens no socket and listens on no port (the file says so at line 9).

**The tracked secrets.** `VisualiserMac/.env` and `.dev.vars` are both gitignored
(`VisualiserMac/.gitignore:1` and `.gitignore:18`) and have never been committed —
`git log --all -- VisualiserMac/.env .dev.vars` returns nothing, and
`git log --all -S "<token>"` finds no trace. The `phc_` PostHog project key is
write-only by design and is in the page HTML on purpose. The `phx_` personal API key in
`VisualiserMac/.env` is a real read-capable credential; it is untracked and ignored, so
it is fine — but it is worth noting that it lives in the same file as the shipped
tokens, so any future change that starts copying `.env` into a build would ship it.

**The admin endpoint.** `isAdmin` (`worker/index.js:1594`) compares the
`x-av-admin-token` header against `ADMIN_TOKEN`, a Worker secret that never ships. The
token is held in `sessionStorage` on the admin page, not `localStorage`. `/admin` is
unlinked and absent from the sitemap, and carries `noindex, nofollow`.

**The `/api/health` endpoint.** `worker/index.js:1676` is unauthenticated and reveals
whether `NOTIFY_TOKEN` and `DISCORD_WEBHOOK_URL` are configured. It reveals no values
and no path to them. Worth an authentication check for tidiness, but it is not a
disclosure worth a finding.

**The share ID alphabet.** `SHARE_ID_ALPHABET` (`worker/index.js:500`) has 33
characters, and the id is drawn as `byte % 33` (line 535). That is modulo bias —
the first 25 characters are about 15% more likely than the last 8. Measured entropy is
30.25 bits per id against a uniform 30.27. The bias is real but negligible at this
length. `crypto.getRandomValues` is the right source. If it is ever tidied up, use
rejection sampling rather than a modulo.

---

## Scope and limits

- **No network requests were made.** Nothing was tested against the deployed Worker or
  the live site. Every finding was reproduced against the source with `fetch` stubbed.
  The live behaviour of the production secrets — in particular whether the webhook URL
  in finding 1 is the live one — was not confirmed and must be checked by the team.
- **The D1 schema was not tested against a live database.** The findings that depend
  on D1 behaviour (3, 4, 5) were reproduced against a stub that matches the SQL in the
  source. The schema in `migrations/` is consistent with the queries in the Worker.
- **The macOS app was not run.** The update-signature finding (6) is read from the
  source. `codesign --verify` and `spctl --assess` were not exercised against a real
  build.
- **The `install.sh` path was read but not executed.** Finding 6 mentions it as a
  second instance of the same pattern; it was not separately reproduced.
- **The private-key material** is out of scope. `.gitignore` excludes `*.key`,
  `*.pem`, `*.p12` and the Developer ID key is said to live outside the repository.
  That was not verified — no signing material was opened.
- **The plugin manifests** (`server.json`, `chatgpt-plugin/plugin.json`,
  `.cursor-plugin/plugin.json`, `gemini-extension.json`, `mcp.json`,
  `chatgpt-plugin/mcp.json`) were checked for credential content and version
  consistency. The packaged `chatgpt-plugin/vibresia-chatgpt.zip` was listed and its
  `mcp.json` read: it contains only the public endpoint. No secret is present in any
  manifest.
