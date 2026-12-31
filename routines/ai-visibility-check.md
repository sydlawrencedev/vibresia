---
name: ai-visibility-check
title: AI visibility check
version: 1.2.0
description: Find out whether AI assistants recommend the product, which sources they cite, and what would change their answer.
module: search
guides:
  - ai-visibility-tools
  - measure-ai-citations
owner: growth
autonomy: draft
# **Where this routine writes.** Its log lives under the operational
# directory, and the manifest's questions cannot express a subdirectory of
# one, so the kit is told here. The kit reads this to work out whether the
# routine has run.
output:
  - path: "ops/seo/ai-visibility"
    kind: dir
outputs:
  - "ops/seo/ai-visibility"
  - "docs/proof-samples/samples.json"
  - "docs/channels/ledger.md"
  - ".luros/assistant-limits.json"
  - "agents/growth/work"
  - "agents/growth/memory"
  - "agents/growth/NOTES.md"
needs_review:
  - "Sending an addition request to a third-party author"
  - "Any change to a live page (the harvest or the audit ships it)"
requires:
  agents:
    - growth
  skills:
    - ai-seo
    - geo-citability
    - geo-crawlers
  questions:
    - site_url
    - ops_dir
    - channels_dir
    - product_facts
    - english
    - regulatory_line
questions:
  - id: product_category
    prompt: What is Vibresia, in a buyer's words?
    default: ""
    scope: business
    help: The category a buyer would search for, in a few words: "AI marketing that runs on a schedule", "a mortgage broker for first-time buyers". The prompt set asks an assistant for the best tool in this category, so a set without it measures nothing. The product facts hold more detail if this answer is short.
---

# AI visibility check (weekly pulse, monthly baseline)

Find out whether AI assistants recommend Vibresia for the buying questions that matter, which sources they cite, and what would change their answer. Reads and logs; ships nothing directly. Findings feed the harvest and the audit.

## Why

Buyers increasingly ask an assistant instead of Google. An assistant recommends what its cited sources recommend. If a roundup that ChatGPT cites lists five competing apps and Vibresia is not one, no amount of on-site title work changes that answer. This routine finds those sources so we can fix the gap: improve our page, or ask the source's author to consider an addition.

## Inputs

- Prompt set: `ops/seo/ai-visibility/prompts.md`. **It is installed with this routine**, and it is this project's own set: the questions are about Vibresia and its category, .
  - **Weekly:** the prompts marked ★ in the set. A set that marks none is run whole, and the run says so.
  - **First run of each month:** the whole set. The first full run is the baseline every later month is measured against.
  - **The groups are the set's.** The set names them, and the run scores per group and overall. Nothing outside the set decides what a group is called.
  - **A set that still holds an unresolved token is completed by this run.** The product's name comes from the project config and its category from the product facts, and the owner is asked when the facts do not settle the category. The completed file is written back, and from that run on the wording is fixed. **The run says so in its first line**, because a baseline and a measurement are not the same thing.
- Product facts: `docs/product-facts.md`.
- Previous logs: `ops/seo/ai-visibility/<YYYY-MM-DD>.md`.

## The instrument, and the one thing it must not carry

**Every assistant session on this machine carries that machine's own MCP servers, and one of them is often the store where Vibresia is sold.** A session that is meant to stand in for a buyer's assistant must not carry the shop in its pocket. A catalogue lookup finds Vibresia where a buyer would find nothing, and the run would score the publisher's own distribution channel as a discovery.

So every session this routine starts on the machine is started with the project's clean session helper. It gives the session no MCP server and no local tool, and it asks the session what it can reach before the measurement:

```bash
node scripts/clean-session.mjs --check --model <provider/model>
node scripts/clean-session.mjs --run --prompt-file <prompt> --model <provider/model>
```

**The check runs first, and a check that fails stops the run.** The helper prints every tool the session named, and it fails when the answer names a server or a local tool. A session in another product's own interface carries nothing of ours, so there is nothing to check there.

**The log records the check and what it printed.** A run whose instrument was not clean measured nothing, and the log says so.

**The four are asked in a browser, because a request is not a question to them.** Each of ChatGPT, Claude, Gemini and Perplexity draws its answer with JavaScript. A plain request to them returns the sign-in page, the application shell or a 403, because none of that runs the code that draws the answer — and six runs of this routine read those three things and called them "not run". **So the run drives a real browser**: the Chrome the person already has, with no browser the kit downloads and no dependency the kit adds.

```bash
node scripts/assistant-browser.mjs --check --prompt-file <the first prompt of the run> --out <the run's evidence>/browser-check.json
node scripts/assistant-browser.mjs --run --prompt-file <prompt> --assistant <id> --out <the run's evidence>/sessions/<assistant>-<prompt>.json
```

**The check is the first real prompt of the run, and its answers are kept.** A check that asks a question of its own — a throwaway question about nothing the product sells — spends a run of the product's own free allowance to prove the browser works, and then throws the answer away. **So the check asks the first prompt of the run and keeps what it gets back**: the four answers a run would have taken for that prompt anyway, and nothing asked twice.

**The first prompt of the run is the one the check asks.** A weekly run's is the first prompt the set marks ★; a monthly run's is the first prompt of the set. The helper refuses a check with no question, because a check with nothing to ask is a run spent proving the browser works.

**The file the check writes is evidence, and the run reads it.** It holds the question it asked, every answer, the URLs each answer cited, which observer answered, and the reason an assistant did not answer. **An answer the check throws away is a run the run paid for and did not use.** The run reads that file as the first prompt's row of the table, and asks the remaining prompts from there.

**A helper that is not in the project is an installation gap, not a measurement, and it is fixed before the run.** This routine's companion reference carries the helper, in one piece or two: read every piece with the store's reader (`npx -y @skillsvault-dev/cli@0.9.1 read luros-search references/routines/ai-visibility-check-reference.md`, and the same command for `references/routines/ai-visibility-check-reference-2.md` when the store serves a second piece), save the JavaScript each piece holds as a temporary file outside the repository, and run each with the project's operations directory as its only argument. It creates the missing helper and leaves the files the project already has alone. **There is no `luros sync` command in a store install, so do not run one and do not report the check as blocked because of a command that does not exist.** A missing helper is never a reason to report a score of zero, and never a reason to skip the check.

**The check asks each of the four once and says what each did.** ChatGPT and Gemini answer an anonymous visitor. **Perplexity and Claude usually want an account**: Perplexity writes the answer and then puts a sign-up wall in front of it, and Claude redirects to its sign-in page. **A signed-in session is something the owner provides** — the kit keeps a browser profile of its own under the machine's Luros store, the owner signs in to it once, and the runs after that have the session. **The sign-in is one command, and the person signing in only has to click**:

```bash
node scripts/assistant-browser.mjs --sign-in
```

**It opens each page that needs an account, brings the tab to the front, and waits for the session to appear.** The person clicks in the browser and does nothing else.

**The helper drives a browser of its own, and never the person's.** It opens Chrome on the kit's profile and on a debugging port of the kit's own, not the port a person's day-to-day Chrome is started with. A browser already answering on the kit's port is used only when the helper can prove the kit started it; anything else is refused, and nothing is sent to it. **The person's own browser is never the instrument.**

**The account is a session too, and it can carry the shop.** The clean session helper exists because a session that can reach the publisher's own catalogue is not a buyer's session, and the browser has the same failure with a different carrier: the account. **An account that has been used to work on the product's own marketing remembers the product**, and it will say so. A measurement of what the market says, made from the publisher's own account, is a measurement of the publisher.

**So the session has to be one that has not met the product, and the run checks.** A browser profile of the owner's own day-to-day account is the wrong one, and so is an account with memory on. The run reads every answer for the signs that the session knew the asker: the product treated as the asker's own, the asker's own project named, a first-person claim about what the asker has built. **An answer with those signs is not a buyer's answer**, and it is recorded as contaminated, with the signs quoted, rather than counted.

**An answer records which session it came from**, because an anonymous visitor and a signed-in person are different observers, and a report that does not say which one answered is a report nobody can read.

**Claude is asked in an incognito chat, and the helper confirms the mode before it asks.** Claude's account carries memory, and an account with memory on is the wrong instrument even when it has never met the product. An incognito chat stays out of the account's history, memory and search, so the kit's own signed-in session can be the owner's account and still answer as a stranger would. The helper opens Claude's incognito chat, reads the page for the signs that the mode is on, and types the question only when it finds them. **A Claude page that does not say it is incognito is not asked at all**: it is recorded as not run with that reason, never as a zero, and no answer in the log comes from a session with memory on.

**An assistant that put its answer behind a wall was not asked.** It is recorded as not run, with the reason, and it is never recorded as a zero: an assistant that would not answer is not an assistant that does not recommend you.

**A free usage limit is a skip, not a failure.** The assistants have free allowances, and an allowance that has run out is not a wall and not a refusal: the assistant would have answered and has nothing left to give. **The check recognises the limit page, records that assistant as not run with the reason, and asks it again in a week or more** — the helper remembers it in `.luros/assistant-limits.json` and skips it until the allowance is likely to be back. **The run carries on with the others.** A provider that is rate-limited is never a blocked routine, never a zero, and never a reason to stop the rest of the check.

**A browser with a signed-in session is something the owner provides.** The run asks for one, and it asks for it once. **A run that asked none of the four has measured nothing, and the log says that in its first line, names the four, and names the setup step that would let it.** A run that reported a score of zero because it could not reach an assistant would be reporting a failure as a fact, and a report that says "not run" without saying what to do about it leaves the reader with nothing to act on.

## Each run

1. **Prove the instrument is clean.** Run the check above, on the engine the run is about to use, and record what it printed. If it fails, the run stops here and says why. A measurement made from a session that can reach the publisher's own catalogue is not a measurement of what an assistant recommends.
2. **Ask each assistant separately, in a browser of its own.** Write the first prompt of the run to a file, verbatim, in the run's evidence folder, and run `node scripts/assistant-browser.mjs --check --prompt-file <that file> --out <the run's evidence>/browser-check.json`: it asks that prompt of all four assistants and keeps the answers, so the file it writes is the first prompt's row of the table and the record of the run's first ask. Then, for each of the remaining prompts and each of the four, `node scripts/assistant-browser.mjs --run --prompt-file <prompt> --assistant <id> --out <the run's evidence>/sessions/<assistant>-<prompt>.json`, in a fresh tab, and record the answer and the URLs it cited. **The first prompt is asked once, by the check, and it is not asked again.** Required, every run: ChatGPT, Claude, Gemini and Perplexity. These are the four the site and the README say the check asks, so a run that skips one has not done the check it promises. Also when reachable: Google's AI Overview for the same query. Use the prompt verbatim. If an assistant cannot be reached (no browser, no account, a wall in front of the answer), record "not run" for it with the reason; do not guess its answer. **A required assistant that was not run makes the run partial.** Say so in the first line of the log and name the assistant, compare that run only with other runs that covered the same assistants, and if the same one is missed two runs in a row, raise it to the owner as a finding: it is a gap in what the product says it does.
3. **Record per prompt and assistant:** brands recommended, in order; whether Vibresia is mentioned (y/n, position); whether Vibresia is cited with a link (y/n); every cited URL; and whether what it says about Vibresia is accurate against `docs/product-facts.md`.
4. **Aggregate:**
   - **Score, per prompt group and overall:** the share of prompt-and-engine pairs where Vibresia is (a) mentioned and (b) cited with a link. Cited is the headline number; report both. The groups are the ones the prompt set names. Compare weekly runs only with weekly runs and monthly with monthly, because the prompt sets differ.
   - Competitors most recommended where Vibresia is absent.
   - Sources cited 2+ times across assistants and prompts. These are the pages that shape answers.
   - Any inaccurate statement about Vibresia (wrong price, a feature it does not have, advice it does not give). Inaccuracies are the top finding.
5. **Turn the top 3 gaps into actions**, written into the log:
   - **Our page is cited but Vibresia is described wrongly:** fix our page (the harvest or the audit ships it).
   - **A third-party roundup is cited and omits Vibresia:** draft a short, specific addition request for a human to send: the author, the exact sentence or entry to add, one firsthand fact or test that supports it. Never send it from the routine.
   - **No source answers the question well:** brief a page for the harvest, with the prompt as the target question.
6. **Hand the cited sources to press.** The sources cited 2+ times are the earned media that shapes the answers, and earning a place in them is press work, not page work. Write them to the log as a "sources that shape answers" list (the URL, the publication or author, the prompts it was cited for, whether it mentions Vibresia), and hand that list to the `publicist` agent through `agents/_shared/HANDOFF.md` when the project has it installed. A source cited for three weeks running goes to the top of the publicist's relationship list.
7. **Record the channel result.** Add the month's cited-mention rate to the shared channel ledger under "Website, search and AI answers" (`agents/_shared/CHANNELS.md` says where it lives). It is a reach number, not a customer number: put it in the reach column.
8. **Compare with the last log.** Report changes in mention rate and new or lost citations. Expect noise: assistants vary run to run. Only call a change real if it holds for two consecutive weeks.
9. **Update the public sample, if the project keeps one.** If `docs/proof-samples/samples.json` exists, rewrite its `ai-visibility` entry from this run and touch no other entry. The field guide is the README beside it. The entry goes in this run's pull request, so the person who merges it reviews it. `report` is this run's log path and `updated` is today. `said` names who was asked and who was not in its first sentence, then gives the branded and non-branded mention numbers; `cited` gives the page and site counts, the most cited sources, and whether any third-party page names Vibresia; `recommended` gives the top action and what has been done about it; `sources` are two to four public `https` pages from this run's cited list. **Every number in it must be in this run's log.** Plain sentences a buyer would follow, each field under 700 characters, no em dash. If the run is too partial to say anything true, leave the last entry as it is and say so in the log.

## Output

`ops/seo/ai-visibility/<YYYY-MM-DD>.md` with: whether it was a weekly or monthly run, a summary (scores per group and per assistant, change vs the last run of the same kind), the per-prompt table, top cited sources, inaccuracies, and the 3 actions. Commit it. After a monthly run, report the headline scores and the file link wherever this routine's results are tracked.

**The answers the run gathered are kept beside the log, not thrown away.** The check's file and the sessions go in `ops/seo/ai-visibility/evidence/<YYYY-MM-DD>/`, and the log names them, so a reader can check every score against the answer it came from. **The check's file is the first prompt's row**, and a log that says an assistant named the product has to be able to point at the answer that said so.

**The scores go in one table, in exactly this shape, because the dashboard and the HUD read it.** Put a line `Run type: weekly` (or `monthly`) near the top of the log. Then, under `## Scores`, one table whose header is `Scope | Mentioned | Cited with a link`, one row for `Overall`, one per prompt group and one per assistant, and every score a percentage of that scope's prompt-and-assistant pairs:

```markdown
Run type: weekly

## Scores

| Scope | Mentioned | Cited with a link |
|---|---|---|
| Overall | 25% | 10% |
| discovery | 20% | 0% |
| ChatGPT | 30% | 10% |
| Claude | not measured | not measured |
```

A scope that was not asked, or whose answers cannot be used, is `not measured`, never `0%`: zero says the assistants were asked and did not name Vibresia. Keep any other tables the log needs, but this is the only one with `Mentioned` and `Cited` columns, and no cell in it holds anything but a percentage or `not measured`. A log without it reads as a run nobody measured.

## Rules

- No pay-to-play listings and no link exchanges. Google treats link schemes as spam, and for a brand in this market the downside outweighs any gain.
- Do not post in communities or comment sections as Vibresia from this routine.
- UK English, none, in anything drafted.

## Shipping

Follow `agents/_shared/SHIPPING.md`: the files this run changed, on a branch,
a push and a pull request. Changed nothing: `SHIP=none`. Never push the default branch,
never force-push, never merge the pull request.

## Self-improvement

This part follows `agents/_shared/IMPROVEMENT.md`.

- **Before every run:** read `## Learned` in the routine's owner's `NOTES.md` and apply every
  `trial` or `kept` entry.
- **After every run:** append a lesson to `work/lessons.jsonl`. Every fourth run,
  write one `trial` change; two runs later keep it or revert it.
- **Metric:** tracked prompts where the product is recommended or cited, as a share of all tracked prompts.
- **Lever:** the prompt set, and which cited sources are chased first.
- **Out of reach:** its autonomy, its review list, the brand layer and the
  project's permissions. A change outside the lever waits for a person.
