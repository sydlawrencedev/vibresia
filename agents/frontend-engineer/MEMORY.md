# Tacit knowledge

How I work in this repository, and the things that have cost me time.

## Staging

**`git add site/` picks up whatever is untracked under `site/`.** A pre-existing
stash had left `site/media/modes/albumWall.jpg` in the working tree, and a
broad `git add site/` put it into a commit about platform detection. It had to
come back out, which meant rewriting two commits.

Stage the paths, not the directory. Then read `git diff --cached --name-only`
before committing, every time.

This repository carries a lot of unrelated untracked files (the agent
directories, `.opencode/`, the app's work-in-progress sources). They are
nobody else's to touch, and the fix for a stray one is much harder than
staging narrowly in the first place.

## The browser is the truth

The unit tests pass and the page is still wrong in ways only a browser sees.
The tests here that caught real bugs:

- The iPhone user agent says "like Mac OS X", so the platform check called a
  phone a Mac. The unit test caught it; the browser would have shown a phone
  handed a Mac package.
- `innerText` gives the rendered text, so a CSS `text-transform: uppercase`
  turns "On Windows" into "ON WINDOWS". A case-sensitive check against the
  markup passes and against the page fails.

Drive the page at the widths it will be seen at. Check the console, and
check for horizontal overflow at 320px: a long URL in the install steps
pushes the whole document sideways.

## Check whether a failure is yours before fixing it

When something does not work, the first question is whether it worked before
you touched it. The site/analytics.js delegated click handler does not fire
for any `[data-track]` link in a headless Chromium against a local static
server, and it does not fire for the original homepage either — the same
tracked buttons, the same behaviour. That took a long afternoon to pin down,
and the answer was "it was never working here, and not because of the
change".

To answer it in a minute rather than an afternoon: check out the previous
commit's tree into a temp directory, serve that on a second port, and run
the same script against both. If both behave the same, the change is not the
cause.

The other thing worth knowing about that handler: a click on a download link
navigates, so the event leaves through the `pagehide` flush and a
`sendBeacon`, not through the 2.5-second timer. A test that waits for the
timer and finds nothing has proved nothing.

To see a tracked click's event at all, set the link's `href` to `#` first so
the page stays put, then wait for the timer flush. That is how the platform
property was verified on the chooser links.

## A stub that is missing takes the whole test with it

`VisualiserMac/scripts/test-release-notarization.sh` runs the real
`release.sh` in a sandbox, and every site check the script reaches for is
stubbed. A check that is not stubbed is not a failure in the check's logic:
the script dies on a missing file and every scenario fails before it reaches
the thing under test.

That happened when the Windows release check was added: eight of nine
assertions failed and the ninth passed by accident. When a release gate
grows, the sandbox's stub list grows with it — a Python script goes in the
Python stub loop, a shell script in the shell one.

## GitNexus

It indexes the JavaScript, not the HTML. A diff that touches only `.html`
files reports "no indexed symbols overlap those hunks, not a clean tree". That
is the answer, not a failure to analyse.

A module-scope `const` read from another function produces no edge, so its
impact comes back `UNKNOWN`. That is unresolved, not safe: confirm it with a
text search before changing it.

## The plan is a guide, not the spec

The written plan and the approved design are the contract. Where the code
turns out to need more than the plan says, the plan's own reasoning says so
("Detection is an accelerator, never a gate"), and that is the thing to
follow. Where the plan and the design disagree, the design wins.

The plan's Task 4 (publish the Windows prerelease) was out of scope for the
session that did Tasks 1 to 3, and the site went live pointing at an asset
that does not exist yet. That was the right call, because the release is a
separate act with its own verification, but it is a real state and it has to
be written down rather than discovered later.
