---
name: original-statistics
title: Original statistics
version: 1.2.0
description: Publish one statistic only this product can produce, from anonymised aggregate data, with its method, so it can be cited.
module: search
owner: content-brand
autonomy: act-with-review
outputs:
  - "docs/stats"
  - "app"
  - "content"
  - "agents/content-brand/work"
  - "agents/content-brand/memory"
  - "agents/content-brand/NOTES.md"
  - "agents/icp/work"
  - "agents/icp/memory"
  - "agents/icp/NOTES.md"
needs_review:
  - "Publishing or saving changes to live CMS content"
  - "The first publication of a new statistic (the owner signs the draft)"
  - "A change to the method of a published statistic"
  - "Sending the journalist note or an addition request"
requires:
  agents:
    - content-brand
    - icp
  skills:
    - content-writer
    - qwoted-seo-backlinks
    - schema-markup
  questions:
    - website_platform
    - website_content_access
    - product_facts
    - ops_dir
    - english
    - regulatory_line
questions:
  - id: data_source
    prompt: Where does the project keep its own user data?
    default: ""
    help: The read-only database or export the aggregate query runs against, if there is one. Leave this empty if you do not know: the kit must read the source before a plan counts it as available, and the old Supabase placeholder was an assumption about a product nobody had confirmed.
  - id: stats_dir
    prompt: Where should the statistics work be written?
    default: docs/stats
    help: The index, the quarterly plan and the per-statistic method files all live here.
  - id: stats_url_prefix
    prompt: What URL prefix do the statistics pages live under?
    default: /stats/data
---

## Website content: choose the delivery path first

**Website platform: repository. Content access:
Local change proposals only; no CMS write access configured.** These answers govern every website
change below, including instructions that say to ship, merge or edit files.
These paths do not expand autonomy: draft-only jobs still only propose.
For a repository, use the branch and review workflow below. For WordPress,
prepare a local proposal or, with configured access, a separate unpublished
draft. Never update the published original or change its status to draft.
For Squarespace, prepare an editor handoff with the page URL, block or field,
current value and proposed value; do not assume its Commerce API edits pages.
For Webflow with its MCP server connected, save CMS item changes as staged
drafts; never call its live-update or publish tools. For Wix with the Wix MCP
connected, save blog changes as draft posts; collection items and pages built
in its editor get the handoff. For Shopify with an Admin API connection,
create new pages and products hidden; a live product or page has no draft, so
apply a change to it only after the owner approves it, and never edit a live
theme. For another CMS, use its connected API or MCP in the same draft-only
way. In a session the owner is watching, the agent may save a draft in a CMS
the owner already has open in a browser it can drive; it never signs in or
types a password. Without a connection, use the same handoff.

CMS sites still use this local project for reports, evidence and proposals;
local route or content folders are not the live site's source. Read the live
page and available CMS content, preserve blocks and shortcodes, and name
unsupported fields or unavailable reads. Do not run Git shipping helpers,
source-file searches or repository lock scripts against CMS pages. Track CMS
locks and experiment freezes by canonical URL and content ID in the local
run records; unknown lock state parks the page. Reuse pending proposals.
Publishing, saving a live editor change and editing a published item all
need the owner's approval. A draft or handoff is not live: start measurement
only after publication is confirmed and the live page has been checked.

# Original statistics (monthly, with a quarterly plan)

Publish one statistic only Vibresia can produce, from anonymised aggregate user data, with its method, so writers, journalists and AI answers can cite it. Citable original data is how a small site earns links and AI citations without buying them.

**Status:** live. The privacy gate below is approved. The first publication still needs the owner's sign-off on the draft (gate rule 6): the first run drafts and stops.

**Two rhythms, one routine.** The statistic is monthly: one published finding a month, on the same gates as before. The plan is quarterly: ten researched ideas, written down once a quarter, so the monthly run takes its subject from a shortlist instead of from whatever the data happens to suggest that day. The plan is a step inside this routine. It is not a second routine, it has no schedule of its own, and it does not replace the monthly publication.

## Why this, not more pages

The existing `/stats/*` pages restate published government and industry figures, which every competitor can also cite. A number from our own users ("of the 1,200 people who started a trial in March, 38% had not come back in April") is information nobody else has. That is what gets quoted.

## Privacy gate (every run, no exceptions)

1. **Aggregates only.** Never publish, log or paste a row-level record, an email, a user ID or a value traceable to one person.
2. **Minimum cohort of 50 people** behind every published number and every cell of any breakdown. Merge or drop smaller groups. Report the cohort size beside the number.
3. **No sensitive categories** (health, religion, ethnicity, sexual orientation) and no figure that could embarrass an identifiable group of users.
4. **Check the privacy policy covers aggregate publication.** If it does not, stop and put "privacy policy does not cover this" in the draft for the owner. **The owner's decision of 30 November 2026 says how this rule is read: a figure that aggregates no personal data at all is covered by the rules above it, and a figure that counts people is not.** A run that measures what an assistant said is not stopped by this rule; a run that measures a share of the waitlist, a return rate or a conversion rate is, and it says so in the draft. The decision is in `.luros/docs/decisions/0248-the-privacy-policy-and-aggregate-publication.md`, and the draft names the cohort and what it is a cohort of, so a reader can tell the two apart.
5. **Exclude test and internal accounts** (the project's own test-account flag and email patterns).
6. **First publication needs the owner's written sign-off** on the draft. Later runs on the same metric need none unless the method changes.

**The gate applies to the plan as well as to the published number.** An idea that cannot pass the gate is `blocked` or `rejected` in the plan, with the reason beside it, and it is never quietly dropped and never written up as if it were going to be published.

## The quarterly plan

**Ten ideas, worked out once a quarter, from this project's own evidence.** The plan is a backlog of research that could produce a statistic somebody in this industry would want to quote. It is not a list of published statistics, and it is not approval to do any of them.

### When it happens

- **The first run of a calendar quarter writes the plan.** The quarter comes from the run date in the project's own calendar: January to March is Q1, April to June is Q2, July to September is Q3, October to December is Q4.
- **Every later run in that quarter reuses it.** The monthly run opens the plan, updates the status of the ideas it touches, and adds to the shortlist only what the new evidence supports.
- **A person can ask for it.** When the owner asks for the plan, or for it to be rewritten, the routine produces it in the same file with the same fields. Asking for the plan is not asking for the statistics.
- **A new quarter starts a new plan.** The plan for a new quarter is a new file. An idea that was not published and is still worth doing is carried over with the id it already has and a note saying which quarter it came from. An idea that was published, completed or rejected stays in its own quarter's plan, where the record of it is.

### Where it lives

`docs/stats/plans/<YYYY>-Q<n>-shortlist.md`, one file per quarter, linked from `docs/stats/index.md`. The name carries the quarter, so the plan for a quarter is found by the quarter and not from memory. The monthly run's own records stay where they are: `docs/stats/<YYYY-MM>-<slug>/method.md` for the method, and `docs/stats/index.md` for the log of what was published.

### What it has to say

The header of the file carries these ten lines, in this order and under these names:

1. **Quarter.** The quarter the plan is for, as `YYYY-Q<n>`.
2. **Planned.** The date the plan was written.
3. **Updated.** The date it was last updated.
4. **Industry.** The industry it is about.
5. **Industry source.** Where the industry came from.
6. **Assumptions.** The assumptions the plan rests on.
7. **Shortlist.** How many of the ten ideas are ready, and how many are not.
8. **Shortfall.** What the evidence does not carry.
9. **Recommended next.** The one idea the next run takes.
10. **Why this one.** Why that one.

**The names are the contract.** The plan is read by the next run and by a person, and a line called "Shortlist" that means something else in one quarter and something else in the next is a plan nobody can rely on.

Then each idea, under a stable id (`OS-<YYYY>Q<n>-<nn>`, the quarter it was first planned in), carries these fields, in this order and under these names:

1. **Question.** The specific question the research would answer.
2. **Why it matters.** Why this audience would care about the answer, in their words.
3. **Who would quote it.** A kind of reader rather than a name: a trade writer, a practitioner newsletter, a benchmark report, a conference audience. Say why the result would be worth citing. **This is not a backlink promise.** Nobody has agreed to quote anything, and the plan must not say or imply that they have.
4. **Data source.** The exact source and dataset, and the fields or the aggregate the query needs.
5. **Access verified.** What access has actually been verified: the read that was tried, the command it ran and what it printed. A source the project has never read is a source the project does not have.
6. **Possible headline stat (hypothetical).** The shape of the number the research would produce, written as a template: "X% of [eligible cohort] did [defined behaviour] during [period]". **It is hypothetical until the analysis exists**, and no number from a planned idea appears anywhere as a finding.
7. **Cohort.** Who is counted, and how many of them.
8. **Window.** The dates the analysis covers.
9. **Minimum sample.** The sample behind every published number and every cell of a breakdown.
10. **Exclusions.** Test accounts, internal accounts, and anything else left out.
11. **Privacy and consent.** Whether the privacy policy covers aggregate publication, and what the consent position is.
12. **Selection bias.** Who is in the cohort that the population is not in, and how that would read wrongly.
13. **Hands-on effort.** The hours of work the idea needs from the routine.
14. **Elapsed time.** The calendar time it takes, and what it waits on: a permission, a sign-off, a collection window.
15. **Feasibility.** One of `ready`, `needs-validation`, `needs-new-data`, `blocked` or `rejected`, with the reason. `ready` means the data is there, the access is verified and the cohort clears the gate today. `needs-validation` means the cohort or the access has to be counted before anybody knows. `needs-new-data` means the project has to collect something it does not hold. `blocked` means something outside the routine's control stops it now, and the reason says what would unblock it. `rejected` means the privacy gate will never let it be published, so it is not carried forward.
16. **Progress.** Where the idea is: `planned`, `selected`, `drafted`, `published`, `completed` or `dropped`. An idea keeps its id and its progress line for good, so a rejected idea stays visible as rejected, and a published one stays linked to the statistic it produced.
17. **Carried from.** Which quarter the idea was first planned in, when it was carried over from an earlier quarter's plan. An idea planned in this quarter does not have this line, and an idea carried into it says so here so that the next reader can see it is not a new idea.

### The industry

The plan is about this project's industry and this project's audience, so both are resolved at run time and written into the file.

- **The industry** comes from the confirmed product facts (`docs/product-facts.md`, the lines marked CONFIRMED) and from the audience definition the `icp` agent owns. A line marked **CONFIRM** is not a fact and does not name the industry. Where the confirmed facts do not name an industry, the plan says so, uses the audience's own words from the `icp` definition, and labels the industry as inferred from the audience rather than stated by the facts.
- **A brief that says `[INDUSTRY]` is a template, and the template is not the answer.** The placeholder is resolved from this project at run time. No example industry ships with this routine, because a hard-coded example is the fastest way to a plan about somebody else's market.

### Where the ideas come from

Ideas come from the evidence the project already holds:

1. **The configured data.** `supabase` and the other datasets the project holds, each with the read that proves it is there. **An empty answer is not a connection**: a project that has never read its source has no source, and the plan says so rather than planning on it.
2. **The reusable assets.** The method files and queries the earlier runs wrote (`docs/stats/<YYYY-MM>-<slug>/method.md`), which are the cheapest starting point there is: the cohort is defined and the query already exists.
3. **Demand.** The search queries for the `/stats/*` cluster, the AI visibility prompt set (`ops/seo/ai-visibility/prompts.md`, where the project has installed the AI visibility routine), and the recurring support and review questions. These say a question is being asked. They do not say that this project's users do it.
4. **Search Console, where it is connected.** It can say which questions people ask and how much demand sits behind each one. It holds queries, not people, so it can inform the questions and the ranking and it cannot answer a question about what customers do. A plan never implies otherwise.

**A new collection is a last resort, and it is marked as one.** A public dataset or a new survey may be proposed when it would add something nobody else has, and then the plan names the source, the rights, how the access would be obtained, the time it takes and the approval it needs. **Restating a number somebody else published is not original research**, and a plan that proposes one is not proposing research.

### When the evidence will not carry ten ideas

Ten is the target, not a quota. Where the project's own evidence supports four ideas that could be published and six that need data nobody has, the plan says so in its `Shortfall.` line, writes the four, and labels the rest as speculative or blocked. **A plan of ten invented ideas is worse than a plan of four honest ones**, because the reader cannot tell which is which.

### The ranking, and the recommendation

Every idea is ranked on five things, and the ranking is written into the file.

| Axis | What it asks |
|---|---|
| Usefulness and citability | Would somebody in this industry quote the result, and would the number survive being quoted out of context? |
| Originality | Could another site produce this number from data it already has? |
| Data readiness | Is the data there, is the access verified and is the cohort large enough? |
| Privacy risk | How close is it to a sensitive category, an identifiable group, or a category the privacy policy does not cover? |
| Effort | The hands-on hours, with the elapsed time beside them. |

The plan ends with **one recommendation**: the idea to take next, and the reason in two sentences. Where nothing in the plan is `ready`, the recommendation is the idea worth unblocking first, and the reason says that it is not ready. The other ideas stay in the file with their ids, their feasibility and their progress line.

**The shortlist is not approval to run all ten, and it is not a publication queue.** It is the shortest honest list of what could be done, with the evidence beside it. One idea is taken at a time, through the monthly run below.

## The instrument, when the run measures an answer engine

**The engines a run asks are the four the product names: ChatGPT, Claude,
Gemini and Perplexity.** The site's home page and the README both say the
check asks those four, so a run that measures three free models is
measuring something the product does not sell. **A free engine on this
machine is not a stand-in for one of them.** The owner's decision of 30
November 2026 is in `.luros/docs/decisions/0246-only-the-four-named-assistants.md`:
the ten free engines are out of quota and are not measured, and the quota
is not bought.

**A run that cannot reach one of the four records "not run" for it, and
the statistic says which engines it ran on in its first paragraph.** A
figure that describes three free models is a figure about three free
models, and the reader meets that sentence before the number.

**Some of this routine's ideas take their data from an assistant rather than from the project's own tables, and a session that stands in for a buyer's assistant must not carry the publisher's shop.** Every assistant session on this machine carries that machine's own MCP servers, and one of them is often the store where Vibresia is sold. A catalogue lookup finds Vibresia where a buyer would find nothing, and the run would score the publisher's own distribution channel as a discovery.

So an assistant session is started with the project's clean session helper. It gives the session no MCP server and no local tool, and it asks the session what it can reach before the measurement:

```bash
node scripts/clean-session.mjs --check --model <provider/model>
node scripts/clean-session.mjs --run --prompt-file <prompt> --model <provider/model>
```

**The check runs before the measurement, and a check that fails stops the run.** The helper prints every tool the session named, and it fails when the answer names a server or a local tool.

**A session that says it looked something up in a catalogue is recorded as a catalogue lookup, and it is reported separately from the count of discoveries.** The flag is in the scoring rule, so the number and the flag are read off the same run of the same script.

## Each run

The run is monthly and it publishes one statistic. The plan says which idea the run takes; the run does the work.

1. **Open with the plan.** Read `docs/stats/plans/<YYYY>-Q<n>-shortlist.md` for the current quarter. If the file is not there, this is the first run of the quarter: write the plan first, then carry on with the idea it recommends. If the file is there, take the recommended idea, or the next one that is `ready` and still `planned`. **Set that idea's `Progress` to `selected` before anything else**, so two runs cannot take the same idea, and a question already on the plan is never written a second time.
2. **Pick one buyer question** our data can answer that people actually search or ask. Sources: the search queries for the `/stats/*` cluster, the AI visibility prompt set (`ops/seo/ai-visibility/prompts.md`, where the project has installed the AI visibility routine), and recurring support or review questions. Write the question first; the number answers it. The plan's question is the starting point and not the last word: the run may narrow it, and when it does, the plan's entry says what changed and why.
3. **Query the data** (`supabase`, read-only role) for that question. Save the exact SQL, the run date, the cohort definition and the cohort size in `docs/stats/<YYYY-MM>-<slug>/method.md`. **A read the project is not permitted to make is not made.** Where the access is not there, the run stops, the plan's entry moves to `blocked` with the reason, and nothing is published. **When the source is an assistant session, the instrument section above applies:** the check has passed before the first prompt, and every session is started with the clean helper.
4. **Sanity-check** against a public benchmark where one exists. If ours differs a lot, explain why (our users are not the population: they chose this product). State that bias on the page.
5. **Write each finding as one complete, quotable sentence** with the number, the group, the cohort size and the date. Copy through the content-brand subagent; facts from `docs/product-facts.md`. **The hypothetical headline in the plan is not the finding.** The published number is the one the query returned, read back from the result and not from the plan or from memory, and the plan's entry is updated with it.
6. **Publish on a stable URL** under `/stats/data/<slug>` with: the finding sentences, a method section (who is counted, when, how, cohort size, known biases), a "how to cite" line, `Dataset` structured data matching the visible numbers, and a link to the relevant tool. Never change the URL when the numbers update: add a dated update section instead.
7. **Log** the metric, URL and next refresh date in `docs/stats/index.md`, and link the quarter's plan from the same index.
8. **Update the plan.** The idea's `Progress` becomes `published`, or `completed` when the refresh has run. The run is recorded in the plan's **runs table** — a table under a `## The runs` heading, with one row per idea that has been run and the columns `Idea`, `Run`, `Method`, `Publication` and `Citations at 90 days` — and the citation result is filled in when the 90 days are up. **The method file itself stays where the run wrote it**, at `docs/stats/<YYYY-MM>-<slug>/method.md`; the plan holds the path to it and not a second copy of it. The other ideas keep their ids and their progress lines, so the next run can see what was selected, what was rejected, what is blocked and what is still waiting.

## What the plan never does

The plan is a piece of thinking. On its own it triggers nothing.

- **No new data collection.** Planning a survey does not start a survey. A collection exercise needs the owner's approval, and it runs under the same privacy gate as a published statistic.
- **No publication.** An idea in the plan is not a finding. Nothing from a plan reaches the site without the monthly run, the privacy gate and the owner's written sign-off.
- **No outreach.** No journalist, writer or publication is contacted about a planned idea. The journalist notes are drafted from published statistics, and a person sends them.
- **No spending.** No dataset, tool, panel or survey is bought on the strength of a plan.
- **No loosening of the gate.** A striking headline in the plan does not move the 50-person minimum, the sensitive-category rule, the privacy-policy check or the sign-off. The plan is scored against the gate, and the gate is not scored against the plan.

## Distribution (drafted here, sent by a human)

- A 3-line note for journalists covering this market, leading with the finding sentence and the method link.
- An addition request for any page the AI visibility check found being cited for this question.

Both are written from a published statistic, never from a planned idea. A person sends them.

## Rules

- none: describe what users have, never what readers should do.
- UK English, no em dashes.
- One statistic done properly beats five thin ones, and ten ideas on paper are not ten statistics.
- The plan is a plan. It is not a promise, not a pipeline, and not a second publication schedule.
- **The lever reaches the plan.** The topics are chosen in the quarterly plan, so a subject that earned citations is carried into the next quarter's ranking and a subject that earned none is not.
- **The metric is a signal, not a cause.** A statistic may have been cited because of its subject rather than of its form, and a citation is not proof that a change to the lever caused it. The metric says which topics to try, and it does not promise that a citation will follow.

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
- **Metric:** citations and backlinks earned per published statistic, 90 days on.
- **Lever:** the topics chosen and the form a statistic is published in.
- **Out of reach:** its autonomy, its review list, the brand layer and the
  project's permissions. A change outside the lever waits for a person.
