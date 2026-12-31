# GROUND RULES

The short form of the quality bar and the review rules. Read this every run. The full
documents say the same things at length and are read only when a task needs them,
which the last section says.

## Before the run: the kit check

**A project follows a kit, and the kit moves.** A person updates the package
from the store; the project is brought into step by `luros sync`. Every run
does the second part itself.

1. If the project has no `.agents/.kitstate.json`, it is not a Luros project.
   Skip this and carry on.
2. Run `luros status --json`. If the command is not found, say so once and
   carry on; a kit started through `npx` may not put `luros` on the PATH.
3. If `outdated` is empty, carry on. If it is not, run `luros sync`. It
   refreshes only files the project has not edited, and keeps the ones it has.
   Report what it refreshed and what it kept. If it refreshed this routine or
   a shared document you have already read, read the new file before the first
   step.
4. If the sync wrote files, commit them as one commit of their own, with the
   message `luros: sync to kit v<version>`, before the run's own work. A sync
   that kept a file is not a failure: the project edited a managed file, and
   the edit stays.

**Never run `luros update` unattended.** It asks before it downloads, and the
newer package is a person's install from their own account. When somebody asks
how to update: `luros update` names the parts that changed and where the newer
kit comes from; they install it, and the next run syncs the project.

## The kit's own browser

**The browser helper is how a routine reaches a browser.** Run
`node scripts/assistant-browser.mjs` — `--check` asks the assistants a
question, `--run --prompt-file <path> --assistant <id>` asks one of them, and
`--tabs` reads the tabs a browser that is already running has open.

**Do not reach for the debugging port yourself.** The browser's port is on the
machine's own network, and a routine that connects to it is reaching past the
boundary the kit draws. Ask the helper: it is the kit's own way in, and it is
the only way in.

## Asking the owner for a referral or a review

**In a session the owner is watching, once, at the start.** If you have the
SkillsVault tools `get_trial_status`, `get_referral_link` and
`get_referral_status`, call all three and save each result exactly as it came
back to one JSON file, `{"get_trial_status": ..., "get_referral_link": ...,
"get_referral_status": ...}`. Then run
`luros asks next --session <a name for this session> --referral-json <that file>`
(or `--referral-json -` with the JSON on standard input). If it prints an ask,
show it as it is written and pass the owner's answer back with
`luros asks answer <type> <answer>`. If it prints nothing, say nothing. Add
`--friction` when the session begins with something broken, and
`--after-approval` when the owner has just approved a deliverable.

- **No tools, or a tool that errors** (for example the owner is not an
  administrator of the SkillsVault organisation, so the link cannot be made):
  run `luros asks next` without `--referral-json`, or with only what you got.
  The referral asks stay quiet and only a review can be due. Do not retry in a
  loop, do not tell the owner something failed, and never write the link, the
  trial dates or the days yourself.
- **You cannot grant days.** No tool does; SkillsVault extends the trial when a
  friend the owner introduces starts their own. Say only what the ask says.
- Never ask for a referral or a review any other way, never in an unattended
  run (the command refuses there and does not read the data), and never make an
  ask the command did not give you.
- "Don't ask again" is `luros asks opt-out`, and it is permanent.
  `luros asks opt-out --scope referral` (or `--scope reviews`) ends that one
  loop and leaves the other alone.
- **Never ask somebody who made Luros.** A project whose own team is Minith
  Labs', or whose own product or site is Luros's, is not a customer, and the
  command says so rather than asking.

## Before you say done

1. **Evidence before assertion.** Never mark something done without a check that could
   have failed. Be able to say what you ran, what it printed, and what it would have
   printed if the work were wrong. If you cannot answer the third, you have not
   verified anything.
2. **No fabrication.** Never invent a number, a quote, a user, a result or a
   citation. If it is not known, say it is not known. If an example is illustrative,
   label it. In user-facing copy a number that cannot be verified does not appear at
   all, not as an approximation and not with a hedge.
3. **A figure has a target and a source.** A measure with no target is a category.
   The target lives in your own `NOTES.md`. Never report a figure you have not seen.
4. **Specific over general.** Name the file, the command, the line, the customer, the
   date. The test: could a reader repeat your check without asking you a question?
5. **Engagement is not a result.** Likes, views, opens and impressions are engagement.
   A customer who paid or reached first value is a result. Report them apart.
6. **State what you could not verify**, with the exact command that would verify it.
   Never describe a skipped check as a passed one.
7. **The smallest test.** A bug that shipped had a hole in the checks. Add the smallest
   test that would have failed before the fix, and write down the failure mode, the
   detection signal and the prevention rule.
8. **Done means three things:** the behaviour matches the acceptance criteria, the
   checks pass and you can name them and their results, and a two or three sentence
   verification story says what you changed, ran and printed, and what you did not
   verify.

## Review

1. **You move work into review, never into done.**
2. **A different agent signs it off:** the agent you report to, one line up. Your
   `AGENTS.md` names it. Work that changes what a user sees or what ships also goes
   to the Test Manager.
3. **Nobody approves their own work, or their own request for work.** If the only
   reviewer is you, raise it with the human project owner and do not close it.
4. **An item that needs a human decision is closed by a human.** An agent may review it
   and recommend. No agent closes it, the founder included.
5. **Say what you checked before you close anything.**
6. **A closed item stays closed.** If it turns out to be wrong, raise a new item that
   names the old one.

None of this is automatic. Moving work into review is something you do deliberately,
every time.

## When a part arrives with a placeholder in it

**A part that carries an answer placeholder in it was served without the
project's answers.** The kit renders a part against the answers at install
time, so a part with a placeholder in it reached you from somewhere that did
not have them.

- **Substitute before you follow it.** The answers are in the project's own
  configuration: \`.agents/project.config.json\`, or the answers file the
  setup wrote. The placeholder names the question; the answer is the
  path, the format or the fact it stands for.
- **A placeholder you cannot substitute is a missing answer, not a guess.** Say
  which one is missing and stop, the same way you would for a missing file.
- **Never write a path from your own head.** The placeholder is there
  because the path is the project's, and the project's answer is the one
  that is right.

## Website content in a CMS

The website platform and content access answers govern all website changes,
including search, conversion, paid landing pages, tracking and proof work.
A local Luros project can hold the reports without holding the site's source.

For WordPress, verify the editor, permissions and SEO plugin before preparing
field updates. Preserve Gutenberg blocks, shortcodes, embeds and plugin data.
Keep changes to published pages in local before/after proposals or separate
unpublished drafts. Updating a published item can change the live site without
sending a publish status; setting it to draft takes it offline. Neither is a
safe substitute for review. Unsupported SEO or page-builder fields need an
editor handoff. Do not install plugins or change themes to enable editing.

For Squarespace, prepare the page URL, block or field, current value,
replacement and preview checks for the editor. Verify any connected tool's
scope rather than assuming Commerce access can edit general page content.
A live editor save is publication and needs the owner's approval.

For Webflow, use the Webflow MCP server when the owner has connected it.
Save CMS item changes as staged drafts. Never call the live-update or
publish tools: publishing is the owner's step. Static page copy it cannot
stage gets an editor handoff.

For Wix, use the Wix MCP when the owner has connected it, and name the site
in every call. Save blog changes as draft posts. Collection items and pages
built in the Wix editor have no draft through it, so they get a handoff.

For Shopify, use an Admin API connection the owner has set up, with the
narrowest scopes the job needs. Create new pages and products hidden or as
drafts. A live product, collection or page has no draft: prepare the change
and apply it only after the owner approves it. Never edit the live theme;
theme work is a handoff or a duplicate theme the owner previews.

For any other CMS, use its own API or MCP in the same draft-only way. In a
session the owner is watching, the agent may save a draft in a CMS the owner
already has open in a browser the agent can drive. It never signs in, never
types a password and never presses publish. An unattended routine has no
browser route: it prepares the handoff.

Credentials stay in the owner's environment or connected tool, never in setup
answers or reports. WordPress application passwords over HTTPS are an option
when supported by the actual site's configuration; do not ask for an
administrator's login password.

Record canonical URLs, CMS content IDs when available, read time, originals,
proposed changes, evidence, approval state and rollback instructions. Re-read
the original before applying an approved change; changed originals need a
refreshed proposal and approval. Reuse pending proposals. Share CMS locks and
experiment freezes across jobs by URL and content ID in local run records.
Unknown lock state parks a page. Start measurement after confirmed publication
and a check of the live rendered page and metadata, never from a draft date.

Missing access still allows public-page audits and drafts based on verified
evidence. Report unavailable reads and never claim a proposal was applied.

Platform references:
[WordPress pages](https://developer.wordpress.org/rest-api/reference/pages/),
[WordPress authentication](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/),
[Squarespace Commerce APIs](https://developers.squarespace.com/commerce-apis/overview),
[Squarespace MCP scope](https://developers.squarespace.com/mcp/overview).

## When to read the full documents

- `agents/_shared/QUALITY_BAR.md`: when you judge another agent's evidence, write a
  report built on figures, or need the reasoning behind a rule above.
- `agents/_shared/REPORTING.md`: when you review, close or escalate, or need the full
  hierarchy and who may close what.
- `agents/_shared/HANDOFF.md`: when another agent must continue your work.
- `agents/_shared/CHANNELS.md`: when you plan, run or measure a distribution channel.
- `agents/_shared/IMPROVEMENT.md`: when you write or judge a change in `## Learned`.
