# Review fixes implementation plan

**Goal:** Fix every confirmed defect from the 2026-11-05 project review: the leaked Discord webhook, the broken secret-leak check, the Discord mention injection, the gallery-visibility capability gaps, the missing share revision, the uncapped MCP writes, the missing CI and release gates, and the mis-installed agent kit.

**Architecture:** Every behavioural change follows TDD — a failing test first, then the smallest fix. GitNexus impact analysis was run before each edit (`setPublic` and `editKeyMatches` are the only HIGH-risk symbols; both are confined to `worker/index.js` with two direct callers each). No production behaviour is changed without a test that proves the old behaviour was wrong.

**Tech Stack:** Node 20+ (`node:test`), Cloudflare Worker (ESM), Swift 5.9 / SwiftPM, Bash, Python 3, GitHub Actions.

---

## Task 1: Scrub the leaked Discord webhook and fix the leak check

**Files:**
- Modify: `routines/ongoing-market-scanner.md:52`
- Modify: `.agents/.kitstate.json` (the `discord_channel` answer only)
- Modify: `scripts/check-no-webhook-leak.sh`
- Modify: `.gitignore`
- Create: `scripts/check-no-webhook-leak.test.sh`

- [ ] **Step 1: Write the failing test**

Create `scripts/check-no-webhook-leak.test.sh`. The fixtures are built from parts at runtime, so the test file does not itself contain a secret for the sweep to find:

```bash
#!/bin/bash
# Proves the leak check sees the working tree, not only the tracked files.
#
# Each case plants one of the three secret shapes in a scratch file and
# asserts the check fails. The untracked case is the one that matters: a
# webhook URL reached the tree in an untracked file, and `git grep` reads
# the index, so it could not see it.
set -uo pipefail
CHECK="$ROOT/scripts/check-no-webhook-leak.sh"
SCRATCH="$(mktemp -d)"
trap 'rm -rf "$SCRATCH"' EXIT

fails=0

webhook_url() {
  printf 'https://discord.com/api/webhooks/%s/%s' \
    '123456789012345678' 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ'
}
notify_token() { printf 'NOTIFY_TOKEN=%s' 'zyxwvutsrqponmlkjihgfedcba987654'; }
share_token()  { printf 'SHARE_TOKEN=%s' 'zyxwvutsrqponmlkjihgfedcba987654'; }

expect_fail() {
  local label="$1" file="$2" contents="$3"
  printf '%s' "$contents" > "$SCRATCH/$file"
  if (cd "$SCRATCH" && bash "$CHECK" >/dev/null 2>&1); then
    echo "FAIL: $label — the check passed when it should not have"
    fails=$((fails + 1))
  else
    echo "ok: $label"
  fi
  rm -f "$SCRATCH/$file"
}

expect_fail "a webhook URL in an untracked file" leak.txt "$(webhook_url)"
expect_fail "a NOTIFY_TOKEN in an untracked file" leak.txt "$(notify_token)"
expect_fail "a SHARE_TOKEN in an untracked file" leak.txt "$(share_token)"

if [ "$fails" -ne 0 ]; then
  echo "$fails case(s) did not fail as they should"
  exit 1
fi
echo "the leak check sees the working tree"
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `bash scripts/check-no-webhook-leak.test.sh`
Expected: FAIL — the check passes when it should not, because `git grep` only reads the index.

- [ ] **Step 3: Fix the check to sweep the working tree**

Rewrite `scripts/check-no-webhook-leak.sh` so that:

- every match is **appended** (`matches+=`) rather than overwritten — the three assignments at lines 19, 20 and 24 currently clobber each other, so a leaked `SHARE_TOKEN` passes;
- the sweep walks the working tree with `grep -r` (excluding `.git`, `node_modules`, `.worktrees`, `.build`, `dist`) rather than relying on `git grep`;
- the `git grep` pass is kept as a second opinion but is no longer the only source of truth;
- ignored files (`.env`, `.dev.vars`, `VisualiserMac/.env`) are still included.

- [ ] **Step 4: Run the test to verify it passes**

Run: `bash scripts/check-no-webhook-leak.test.sh`
Expected: `the leak check sees the working tree`, exit 0.

- [ ] **Step 5: Remove the literal from the two files it is in**

In `routines/ongoing-market-scanner.md:52`, replace the literal URL with a reference to the Worker secret. In `.agents/.kitstate.json`, replace the `discord_channel` answer with the same reference. Both must keep the same key names so the kit still parses.

- [ ] **Step 6: Ignore the kit's machine-local state**

Add to `.gitignore`:

```
# Agent kit state (regenerated on every install/sync)
.agents/.kitstate.json
```

- [ ] **Step 7: Commit**

```bash
git add scripts/check-no-webhook-leak.sh scripts/check-no-webhook-leak.test.sh \
        routines/ongoing-market-scanner.md .gitignore
git commit -m "Scrub the leaked webhook and make the leak check see the working tree"
```

> The operator must rotate the Discord webhook separately: delete it in Discord, recreate it, and run `npx wrangler secret put DISCORD_WEBHOOK_URL`. That cannot be done from here.

---

## Task 2: Stop Discord notifications from pinging the channel

**Files:**
- Modify: `worker/index.js:267` (`postDiscord`)
- Modify: `worker/index.test.js`

- [ ] **Step 1: Write the failing test**

Add to `worker/index.test.js`:

```js
test("a download cannot ping the channel", async () => {
  const { posts } = await run("https://vibresia.com/download?src=" + encodeURIComponent("@everyone"), {
    headers: { "user-agent": BROWSER_UA, referer: "https://evil.example/@here" },
  });
  assert.deepEqual(posts[0].body.allowed_mentions, { parse: [] });
});

test("an error report cannot ping the channel", () => {
  const payload = buildErrorEmbed({ title: "@everyone", message: "crash" });
  assert.deepEqual(payload.allowed_mentions, { parse: [] });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test worker/index.test.js`
Expected: FAIL — `allowed_mentions` is `undefined` on the download payload.

- [ ] **Step 3: Fix it in the one place that cannot be forgotten**

In `postDiscord` (`worker/index.js:267`), set the guard on the wire, so every payload gets it whether or not the builder remembered:

```js
async function postDiscord(env, payload, webhookUrl) {
  // Nobody's name is allowed to ping a channel here. Discord reads a
  // mention out of a webhook's text by default, and a download's `src` or
  // referrer is whatever the caller typed. Set it here, on the wire, so
  // every payload gets it rather than only the ones whose builder
  // remembered.
  const body = JSON.stringify({ ...payload, allowed_mentions: { parse: [] } });
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test worker/index.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/index.js worker/index.test.js
git commit -m "Stop download and error notifications from pinging the Discord channel"
```

---

## Task 3: Return the share revision on every create response

**Files:**
- Modify: `worker/index.js:1000` and `worker/index.js:1062`
- Modify: `worker/share.test.js`

- [ ] **Step 1: Write the failing test**

Add to `worker/share.test.js`, after "the same vibescape shared twice gets the same link":

```js
test("an existing share comes back with the revision it is at", async () => {
  const { env } = makeEnv();
  const first = await run("https://vibresia.com/api/share", {
    env,
    ...shareRequest({ payload: PAYLOAD, name: "My World", author: "Stephen", key: "abc123",
                      editKey: "the-capability" }),
  });
  const { id } = await first.json();

  // A new version is published, so the share is at revision 2.
  resetRateLimiter();
  const updated = await run(`https://vibresia.com/api/share/${id}`, {
    env,
    method: "POST",
    headers: { "x-av-token": SHARE_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ payload: PAYLOAD, name: "My World", author: "Stephen",
                           editKey: "the-capability" }),
  });
  assert.equal((await updated.json()).revision, 2);

  // Sharing the same vibescape again finds the share that is already there.
  // It must say which revision that is, or the app records revision 1 and
  // then thinks it is behind forever.
  resetRateLimiter();
  const second = await run("https://vibresia.com/api/share", {
    env,
    ...shareRequest({ payload: PAYLOAD, name: "My World", author: "Stephen", key: "abc123",
                      editKey: "the-capability" }),
  });
  const secondBody = await second.json();
  assert.equal(secondBody.existing, true);
  assert.equal(secondBody.revision, 2);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test worker/share.test.js`
Expected: FAIL — `secondBody.revision` is `undefined`.

- [ ] **Step 3: Fix it**

In the `existing` branch of `handleShareCreate` (`worker/index.js:1000`), add:

```js
      revision: await shareRevision(env, existing.id),
```

and the same in the race-winner branch at `worker/index.js:1062`:

```js
      revision: await shareRevision(env, raced.id),
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test worker/share.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/index.js worker/share.test.js
git commit -m "Return the share revision on the existing-share path"
```

---

## Task 4: Require the capability to change a share's gallery visibility

**Files:**
- Modify: `worker/index.js:869` (`handleSharePatch`), `worker/index.js:981` (`handleShareCreate` existing branch)
- Modify: `worker/share.test.js`
- Modify: `VisualiserMac/Sources/VisualiserMac/Share/ShareLinkStore.swift:233` (`setGallery`)
- Modify: `VisualiserMac/Sources/VisualiserMac/UI/ShareVibescapeView.swift` (the caller of `setGallery`)
- Modify: `VisualiserMac/Sources/VisualiserMac/UI/CustomVibescapeView.swift` (if it calls `setGallery`)

- [ ] **Step 1: Write the failing test**

Add to `worker/share.test.js`:

```js
test("the share token alone cannot list somebody else's share", async () => {
  const { env } = makeEnv();
  resetRateLimiter();
  const created = await run("https://vibresia.com/api/share", {
    env,
    ...shareRequest({ payload: PAYLOAD, name: "Private", author: "Stephen", key: "private1",
                      public: false, editKey: "the-capability" }),
  });
  const { id } = await created.json();

  // The token ships in the app bundle, so it is not proof of anything about
  // this particular share.
  const patched = await run(`https://vibresia.com/api/share/${id}`, {
    env,
    method: "PATCH",
    headers: { "x-av-token": SHARE_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ public: true }),
  });
  assert.equal(patched.status, 403);

  const details = await (await run(`https://vibresia.com/api/share/${id}`, { env })).json();
  assert.equal(details.public, false, "the share was listed anyway");
});

test("the maker can still list their own share", async () => {
  const { env } = makeEnv();
  resetRateLimiter();
  const created = await run("https://vibresia.com/api/share", {
    env,
    ...shareRequest({ payload: PAYLOAD, name: "Mine", author: "Stephen", key: "mine1",
                      public: false, editKey: "the-capability" }),
  });
  const { id } = await created.json();

  const patched = await run(`https://vibresia.com/api/share/${id}`, {
    env,
    method: "PATCH",
    headers: { "x-av-token": SHARE_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ public: true, editKey: "the-capability" }),
  });
  assert.equal(patched.status, 200);
  const details = await (await run(`https://vibresia.com/api/share/${id}`, { env })).json();
  assert.equal(details.public, true);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test worker/share.test.js`
Expected: FAIL — the first test gets `200`, not `403`.

- [ ] **Step 3: Fix the Worker**

In `handleSharePatch` (`worker/index.js:869`), after the token check and the body parse, require the capability:

```js
  const editKey = typeof body?.editKey === "string" ? body.editKey : "";
  if (!(await editKeyMatches(env, id, editKey))) {
    return Response.json({ ok: false, error: "not yours to change" }, { status: 403 });
  }
```

In `handleShareCreate`'s `existing` branch (`worker/index.js:981`), only set the gallery flag when the caller proved it owns the share. The `replaced` block already computes `editKeyMatches`; reuse it:

```js
  const existing = await findExistingShare(env, { key, payloadHash, payload });
  if (existing) {
    await ensureImage(env, existing, image);
    // The gallery flag belongs to the maker of the share. The app's token is
    // in the bundle, so it proves nothing about this particular share: only
    // the capability does. Without one, the share's flag is left alone.
    const ownsExisting = await editKeyMatches(env, existing.id, editKey);
    const wasInGallery = await isInGallery(env, existing.id);
    if (ownsExisting) await setPublic(env, existing.id, isPublic);
    const inGallery = ownsExisting ? isPublic : wasInGallery;
    if (inGallery && !wasInGallery) {
      await announceGalleryShare(env, ctx, {
        id: existing.id,
        name,
        author,
        hasImage: !!image || !!existing.image,
      });
    }
    return Response.json({
      ok: true,
      id: existing.id,
      url: `${CANONICAL_SITE}s/${existing.id}`,
      imageUrl: existing.image ? `${CANONICAL_SITE}og/${existing.id}.jpg` : null,
      public: inGallery,
      existing: true,
      revision: await shareRevision(env, existing.id),
    });
  }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test worker/share.test.js`
Expected: PASS.

- [ ] **Step 5: Make the app send the capability**

In `VisualiserMac/Sources/VisualiserMac/Share/ShareLinkStore.swift`, change `setGallery` to take the capability:

```swift
    func setGallery(shareID: String, editKey: String, inGallery: Bool) async -> Bool {
        guard !shareID.isEmpty, !editKey.isEmpty, !ShareLinkStore.token.isEmpty else { return false }
        guard let url = URL(string: "\(ShareLinkStore.site)/api/share/\(shareID)") else { return false }

        var request = URLRequest(url: url)
        request.httpMethod = "PATCH"
        request.setValue(ShareLinkStore.token, forHTTPHeaderField: "x-av-token")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: [
            "public": inGallery,
            "editKey": editKey,
        ])
```

Update every caller to pass the share's `shareEditKey`. Where the capability is not held (a share that arrived from somebody else), the tickbox must be disabled rather than sent without it.

- [ ] **Step 6: Build and test the app**

Run: `cd VisualiserMac && swift build && swift test`
Expected: build succeeds, 15 tests pass.

- [ ] **Step 7: Commit**

```bash
git add worker/index.js worker/share.test.js \
        VisualiserMac/Sources/VisualiserMac/Share/ShareLinkStore.swift \
        VisualiserMac/Sources/VisualiserMac/UI/ShareVibescapeView.swift \
        VisualiserMac/Sources/VisualiserMac/UI/CustomVibescapeView.swift
git commit -m "Require the share capability to change gallery visibility"
```

---

## Task 5: Stop the public MCP server publishing other people's shares

**Files:**
- Modify: `worker/mcp.js:462` (`share_vibescape`), `worker/mcp.js:96` (tool schema), `worker/mcp.js:18-25` (the no-authentication note)
- Modify: `worker/mcp.test.js`
- Modify: `site/agents.html` (the tool description, if it is quoted there)

- [ ] **Step 1: Write the failing test**

Add to `worker/mcp.test.js`:

```js
test("the MCP server cannot list somebody else's vibescape", async () => {
  const { env, shares } = makeEnv();
  // A share somebody else made, with a capability of their own.
  shares.rows.set("abc234", {
    id: "abc234", payload: PAYLOAD, name: "Private", author: "Somebody",
    is_public: 0, created_at: 1, edit_key: "the-capability",
  });

  const result = await callTool(env, "share_vibescape", { id: "abc234" });
  assert.equal(isError(result), true);
  assert.equal(shares.rows.get("abc234").is_public, 0, "it was listed anyway");
});

test("the maker can list their own vibescape with its capability", async () => {
  const { env, shares } = makeEnv();
  shares.rows.set("abc234", {
    id: "abc234", payload: PAYLOAD, name: "Mine", author: "Me",
    is_public: 0, created_at: 1, edit_key: "the-capability",
  });

  const result = await callTool(env, "share_vibescape", { id: "abc234", editKey: "the-capability" });
  assert.equal(isError(result), false);
  assert.equal(shares.rows.get("abc234").is_public, 1);
});
```

The D1 fake must also honour the `edit_key` lookup, so add to its `first()` handler:

```js
                            if (sql.includes("SELECT id, edit_key")) {
                              const row = rows.get(args[0]);
                              return row ? { ...row } : null;
                            }
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test worker/mcp.test.js`
Expected: FAIL — the first test finds the share listed.

- [ ] **Step 3: Fix it**

In `worker/mcp.js`, add the capability to the tool schema:

```js
                editKey: {
                    type: "string",
                    description: "The capability that came with the vibescape, if it has one. A vibescape made by an agent has none and cannot be listed from here — say so rather than pretending.",
                },
```

and change the `share_vibescape` case to check it:

```js
        case "share_vibescape": {
            const id = typeof args.id === "string" ? args.id.trim() : "";
            if (!SHARE_ID_PATTERN.test(id)) {
                return textResult("That is not a share id. It is the last six characters of the link.", true);
            }
            if (rateLimited(shareLogs, clientAddress(request), 1, SHARE_MAX_PER_HOUR)) {
                return textResult("That is a lot of shares in a short time. Try again in a moment.", true);
            }
            const row = await env.SHARES.prepare("SELECT id, edit_key FROM shares WHERE id = ?")
              .bind(id).first();
            if (!row) return textResult("There is no vibescape with that id.", true);
            // The gallery is a public index of names and authors, so listing
            // one is the maker's decision, not anybody's. The capability is
            // what says this is the maker.
            const supplied = typeof args.editKey === "string" ? args.editKey : "";
            if (!supplied || !row.edit_key
                || (await hashEditKey(supplied)) !== row.edit_key) {
                return textResult("That is not yours to list. Open it in the app and share it from there.", true);
            }
            await env.SHARES.prepare("UPDATE shares SET is_public = 1 WHERE id = ?").bind(id).run();
            return textResult(
                `Listed: https://vibresia.com/s/${id}\n\nIt is in the public gallery now, at https://vibresia.com/vibescapes, where anybody can find it.`);
        }
```

`hashEditKey` is currently private to `worker/index.js`. Export it and import it in `worker/mcp.js`:

```js
// worker/index.js
export async function hashEditKey(editKey) {
```

```js
// worker/mcp.js
import { hashEditKey } from "./index.js";
```

> Careful: `worker/index.js` imports `handleMcp` from `worker/mcp.js`. Importing back creates a cycle. Put the helper in a new file `worker/share-capability.js` instead, and have both import it:

```js
// worker/share-capability.js
/// The hash of a capability, and whether it matches a share's stored hash.
export async function hashEditKey(editKey) {
  if (!editKey) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(editKey));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function editKeyMatches(env, id, editKey) {
  if (!editKey) return false;
  const row = await env.SHARES.prepare("SELECT edit_key FROM shares WHERE id = ?")
    .bind(id).first();
  if (!row || !row.edit_key) return false;
  return row.edit_key === await hashEditKey(editKey);
}
```

Then `worker/index.js` imports both and drops its local copies; `worker/mcp.js` imports `hashEditKey`.

- [ ] **Step 4: Update the tool description**

In `worker/mcp.js:98`, say what the capability is for:

```
"Use this when a vibescape should be listed in the public gallery, where anybody can find it at vibresia.com/vibescapes. A vibescape is created unlisted; this is the separate act of putting it in front of people. The name and the author go with it, so make sure they are right before calling this. Only the vibescape's own capability can list it; one created here has none, so a person has to share it from the app."
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --test worker/mcp.test.js worker/index.test.js worker/share.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add worker/mcp.js worker/index.js worker/share-capability.js \
        worker/mcp.test.js worker/share.test.js site/agents.html
git commit -m "Require the capability before the public MCP server lists a vibescape"
```

---

## Task 6: Cap what the public MCP server will store

**Files:**
- Create: `worker/share-limits.js`
- Modify: `worker/index.js` (import the caps instead of defining them)
- Modify: `worker/mcp.js` (apply the caps)
- Modify: `worker/mcp.test.js`

- [ ] **Step 1: Write the failing test**

Add to `worker/mcp.test.js`:

```js
test("the MCP server refuses a vibescape that is too big", async () => {
  const { env } = makeEnv();
  const result = await callTool(env, "create_vibescape", {
    name: "Big", code: "x".repeat(200_000),
  });
  assert.equal(isError(result), true);
});

test("the MCP server refuses a name that is too long", async () => {
  const { env } = makeEnv();
  const result = await callTool(env, "create_vibescape", {
    name: "x".repeat(200), code: "vec3 render(vec2 p, float t) { return vec3(0.0); }",
  });
  assert.equal(isError(result), true);
});

test("the MCP server refuses an author that is too long", async () => {
  const { env } = makeEnv();
  const result = await callTool(env, "create_vibescape", {
    name: "Fine", author: "x".repeat(200),
    code: "vec3 render(vec2 p, float t) { return vec3(0.0); }",
  });
  assert.equal(isError(result), true);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test worker/mcp.test.js`
Expected: FAIL — the big one is stored.

- [ ] **Step 3: Put the caps in one place**

Create `worker/share-limits.js`:

```js
// The caps on what one share can be.
//
// The HTTP share API and the public MCP server write to the same table, so
// the caps live here and both import them. Two definitions of "too big" is
// how the MCP server ends up with a quota burner of its own.

export const MAX_PAYLOAD_CHARS = 16384;
export const MAX_NAME_CHARS = 120;
export const MAX_AUTHOR_CHARS = 120;
export const MAX_IMAGE_BYTES = 400 * 1024;
export const MAX_KEY_CHARS = 128;
```

In `worker/index.js`, replace the four local constants with an import:

```js
import { MAX_PAYLOAD_CHARS, MAX_NAME_CHARS, MAX_AUTHOR_CHARS, MAX_IMAGE_BYTES, MAX_KEY_CHARS }
  from "./share-limits.js";
```

- [ ] **Step 4: Apply the caps in the MCP server**

In `worker/mcp.js`, import the caps and check them in `create_vibescape`:

```js
import { MAX_PAYLOAD_CHARS, MAX_NAME_CHARS, MAX_AUTHOR_CHARS } from "./share-limits.js";
```

```js
        case "create_vibescape": {
            const code = typeof args.code === "string" ? args.code : "";
            const name = typeof args.name === "string" ? args.name.trim() : "";
            const author = typeof args.author === "string" ? args.author.trim() : "";
            if (code.trim() === "") return textResult("Give it some code to draw with.", true);
            if (name === "") return textResult("Give it a name.", true);
            if (name.length > MAX_NAME_CHARS) {
                return textResult(`That name is too long — ${MAX_NAME_CHARS} characters is the most.`, true);
            }
            if (author.length > MAX_AUTHOR_CHARS) {
                return textResult(`That author is too long — ${MAX_AUTHOR_CHARS} characters is the most.`, true);
            }
            if (rateLimited(createLogs, clientAddress(request), CREATE_SECONDS_BETWEEN, CREATE_MAX_PER_HOUR)) {
                return textResult("That is a lot of vibescapes in a short time. Try again in a moment.", true);
            }
            const payload = await encodePayload({ name, author, url: null, shader: code });
            // The encoded size is what the row costs, and compression makes
            // the relationship between the source and the stored size
            // unpredictable in both directions. So the encoded size is what
            // is checked.
            if (payload.length > MAX_PAYLOAD_CHARS) {
                return textResult("That vibescape is too big to publish.", true);
            }
```

and use `author` (the trimmed one) in the INSERT rather than recomputing it.

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --test worker/mcp.test.js worker/index.test.js worker/share.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add worker/share-limits.js worker/index.js worker/mcp.js worker/mcp.test.js
git commit -m "Cap what the public MCP server will store"
```

---

## Task 7: Stop the MCP rate limiter trusting a forged address

**Files:**
- Modify: `worker/mcp.js:304` (`clientAddress`)
- Modify: `worker/mcp.test.js`

- [ ] **Step 1: Write the failing test**

Add to `worker/mcp.test.js`:

```js
test("a forged x-forwarded-for does not buy more vibescapes", async () => {
  const { env } = makeEnv();
  const args = { code: "vec3 render(vec2 p, float t) { return vec3(uBass); }", name: "Quick" };
  // No CF-Connecting-IP: the address falls back to x-forwarded-for, which a
  // caller can write. The limiter must still notice a burst.
  for (let i = 0; i < 3; i += 1) {
    const result = await callTool(env, "create_vibescape", args, `203.0.113.${i}`);
    assert.equal(isError(result), i > 0, `attempt ${i + 1} was not limited`);
  }
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test worker/mcp.test.js`
Expected: FAIL — each forged address gets its own budget.

- [ ] **Step 3: Fix it**

In `worker/mcp.js`:

```js
/// The address the request came from, for the rate limit.
///
/// Only Cloudflare's own header counts. `x-forwarded-for` is appended to by
/// the edge rather than replaced, so anything a caller wrote is in it — and
/// a caller who can write it can mint a fresh budget per request. The
/// header is read only when the edge did not set its own, and then only its
/// last entry, which is the one the edge appended.
function clientAddress(request) {
  const edge = request.headers.get("cf-connecting-ip");
  if (edge) return edge.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const last = forwarded.split(",").pop().trim();
    if (last) return last;
  }
  return "unknown";
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test worker/mcp.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add worker/mcp.js worker/mcp.test.js
git commit -m "Stop the MCP rate limiter trusting a forwarded address"
```

---

## Task 8: Run the Worker tests at release time

**Files:**
- Modify: `VisualiserMac/release.sh:31`

- [ ] **Step 1: Add the gate**

In `VisualiserMac/release.sh`, after `swift test`, add:

```bash
# The Worker owns the share API, the gallery, the MCP server and the admin
# surface. Its tests are the release gate for all of that, so they run
# before the app is built, not when somebody remembers.
(cd .. && npm test)
```

- [ ] **Step 2: Verify the gate runs**

Run: `cd VisualiserMac && bash -n release.sh`
Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add VisualiserMac/release.sh
git commit -m "Run the Worker tests before a release is built"
```

---

## Task 9: Add CI so nothing depends on a human remembering

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Write the workflow**

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  worker:
    name: Worker and site checks
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - run: npm test
      - run: bash scripts/check-no-webhook-leak.sh
      - run: bash scripts/check-no-webhook-leak.test.sh
      - run: bash scripts/check-vibescapes.sh
      - run: node scripts/check-admin-page.mjs
      - run: node scripts/check-competitors.mjs
      - run: node scripts/generate-seo-pages.mjs --check
      - run: node scripts/check-links.mjs
      - run: node scripts/check-schema.mjs
      - run: python3 scripts/check-mcp-reference.py
      - run: python3 scripts/check-plugin-manifests.py "$PWD"
      - run: python3 scripts/inject-chrome.py --check "$PWD"

  app:
    name: macOS app
    runs-on: macos-14
    steps:
      - uses: actions/checkout@v4
      - name: Swift tests
        working-directory: VisualiserMac
        run: swift test
      - name: Share codec round trip
        working-directory: VisualiserMac
        run: swift ../scripts/verify-share-codec.swift
      - name: Genre detector fixtures
        working-directory: VisualiserMac
        run: python3 Tests/test_detector.py
```

- [ ] **Step 2: Verify the workflow is valid YAML**

Run: `python3 -c "import yaml,sys; yaml.safe_load(open('.github/workflows/ci.yml'))"`
Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "Run the test suite on every push and pull request"
```

---

## Task 10: Fix the agent installation

**Files:**
- Modify: `.agents/project.config.json` (`brand_profile`)
- Create: `opencode.json`
- Modify: `routines/dogfood-testing.md` (the duplicate `questions:` key)
- Modify: `routines/ongoing-market-scanner.md` (the stale kit paths)
- Modify: `routines/posthog-error-check.md` (the transplanted Next.js/Node assumptions)
- Modify: `routines/conversion-rate-optimisation.md`, `routines/organic-conversion-review.md` (the `.env` path and the signup skills)
- Modify: `agents/ceo/AGENTS.md` (the "Music lovers's" possessive)

- [ ] **Step 1: Turn the foreign brand profile off**

In `.agents/project.config.json`:

```json
  "brand_profile": "none",
```

The profile in use is `brand/profiles/uk-personal-finance.md` — UK pensions, ISAs and mortgages — with the product name substituted in. It poisons every content-producing agent. The core voice in `brand/VOICE.md`, `brand/DESIGN.md` and `brand/CONTENT.md` is already product-appropriate.

- [ ] **Step 2: Register the GitNexus MCP for OpenCode**

Create `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "gitnexus": {
      "type": "local",
      "command": ["npx", "-y", "gitnexus@1.6.12", "mcp"],
      "enabled": true
    }
  }
}
```

`.mcp.json` is Claude Code's format; OpenCode reads `opencode.json`. The tooling said so at `tools/gitnexus.md:52` and it was never done.

- [ ] **Step 3: Fix the duplicate YAML key**

In `routines/dogfood-testing.md`, delete the empty `questions:` at line 12, leaving the real one.

- [ ] **Step 4: Fix the routines that describe another codebase**

`routines/posthog-error-check.md` refers to `client/src/`, `server/`, `server/routes/twoFactor.js`, `ops/devops/`, `.github/workflows/production-deployment.yml`, `npm run build`, `server/build-info.json` and `/health` returning a build commit. None of that exists here. Rewrite it against the real stack:

- the Worker: `worker/index.js`, deployed by `wrangler.toml`;
- the app: `VisualiserMac/`, configured by `VisualiserMac/.env`;
- the analytics checks that already exist: `scripts/check-posthog.sh`, `scripts/check-posthog-batch.py`, `scripts/check-posthog-live.py`.

`routines/conversion-rate-optimisation.md` and `routines/organic-conversion-review.md` read a root `.env` (this project has `VisualiserMac/.env`), require `docs/conversion-model.md` (absent), and list `signup-flow-cro`/`form-cro` (there is no signup — the conversion is a download). Point them at `VisualiserMac/.env`, drop the absent prerequisite, and drop the signup skills.

- [ ] **Step 5: Fix the possessive**

In `agents/ceo/AGENTS.md:29`, change "Prioritise Music lovers's trust and clarity over feature count." to "Prioritise the trust of Music lovers over feature count."

- [ ] **Step 6: Commit**

```bash
git add .agents/project.config.json opencode.json routines agents/ceo/AGENTS.md
git commit -m "Point the agent kit at Vibresia instead of another codebase"
```

> The agent kit's own files are kit-managed and regenerated on sync. Edit them in the kit, not here, where the kit's copy is the source of truth. If the kit is not available, leave the kit-managed files alone and note it.

---

## Task 11: Verify the whole thing

**Files:** none

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: 325+ tests, all pass.

- [ ] **Step 2: Run the Swift tests**

Run: `cd VisualiserMac && swift test`
Expected: 15 tests pass.

- [ ] **Step 3: Run the release checks**

Run: `bash scripts/check-no-webhook-leak.sh && bash scripts/check-no-webhook-leak.test.sh`
Expected: the leak check reports clean and the test passes.

Run: `bash scripts/check-vibescapes.sh && python3 scripts/check-plugin-manifests.py`
Expected: both exit 0.

- [ ] **Step 4: Analyse the graph changes**

Run: `node .gitnexus/run.cjs detect-changes --scope all --repo .`
Expected: no HIGH or CRITICAL risk from an unintended change set. `partial: true` or `truncated: true` means re-run — a zero is not a clean check.

- [ ] **Step 5: Confirm the working tree is what you think**

Run: `git status --short && git diff --stat`
Expected: only the intended files.
