---
name: linkedin-week-content
description: >-
  Produce a full week of LinkedIn posts for the brand using the
  v2 process: 20 slots across Monday to Friday, a dual-axis expert-panel loop
  that gates every post at 95+ on both scroll-stopper and objective, a
  pre-built validated-figures index, an arithmetic recomputation pass, and a
  deterministic audit before merge. Use when asked to "create a LinkedIn week",
  "create week content", "build next week's posts", "write the week's LinkedIn
  posts", "run the LinkedIn content process", or to produce a week of LinkedIn
  posts for the personal brand. This is the process for LinkedIn text posts
  only; it does not produce video, carousel, Twitter or blog content.
---

# Create a v2 LinkedIn Week

> Instruction file for an OpenCode orchestrator agent. Read top to bottom before doing anything.

## 1. Purpose

**Produces**

- 20 LinkedIn post `.md` files (one per v2 schedule slot)
- 1 week `README.md`
- Located in `content/linkedin/weeks/week-WW/`
- Each post meets the shipping bar on both the scroll-stopper and objective axes after a dual-axis expert-panel loop, and its score is recorded as measured (see §6, "The shipping bar")
- Every post shows the brand's personality and states a clear opinion, not merely neutral information
- Every UK figure is validated in-loop against `agents/advisor-researcher/` content
- After all files and audit pass, posts every slot to the agent-work Discord channel (§13) so the brand can copy-paste straight into LinkedIn

**Does NOT produce**

- Videos, carousels, captions, image assets, posting schedule, content calendar docs, advisor-researcher research notes, the brand issues, any other channel.

The orchestrator that runs this file does not draft posts itself. It dispatches 20 parallel subagents and verifies the result.

## 2. Inputs

| Input | Source | Required |
|---|---|---|
| `THEME` | From the user. Example: `hidden fees, entrance fees, transaction fees, exit fees, fund fees, platform fees, advisory fees, AUM fees` | yes |
| `WEEK_FOLDER` | ISO week number `WW`. Path: `content/linkedin/weeks/week-WW/` | auto-derived |
| `VOICE` | Hardcoded: `the brand` | — |
| `THEME_FRAME` | Proposed in pre-flight (§3) and written to the week README before drafting begins | derived |

If the user gives a topic list (not a frame), the orchestrator proposes the frame in pre-flight and writes it to the week README. Drafting does not begin until the frame is logged.

## 3. Pre-flight

Read in this order. Cannot proceed to §5 until every item is logged in the orchestrator's working notes.

1. `content/linkedin/schedule.md` — the 20-slot grid (day × time × post type).
2. `content/linkedin/post-types.md` — the post-type index.
3. `content/linkedin/post-types/<kebab-case-type>.md` — full rules for every one of the 17 post types used in the schedule (16 ICP types + `founder-mentor` for the founder audience). Some types repeat across slots; read each file once.
3b. `content/linkedin/post-types/_storytelling.md` — shared narrative craft for the story types (`customer-story`, `my-mistake`, `40s-mistake`, `side-door-icp`, `good-news-story`). Story posts span a 17x engagement range on the same voice, so this is not optional reading for those slots.
4. `content/linkedin/HOOK-WRITING-BRIEF.md` — routing vocabulary, hook mechanics, anti-patterns. Read before assigning per-slot angles.
5. `content/linkedin/LESSONS.md` — cross-week process lessons. Read before assigning angles so the new week does not re-make Week 01/02/30/31 mistakes.
6. `agents/content-brand/AGENTS.md` — brand voice, ICP (the a named persona, 40-60, two kids, mortgage, privately unsure), three uniques, five pillars.
7. `agents/content-brand/SOUL.md` — strategic posture, motion principles.
8. `agents/content-brand/LINKEDIN_ANALYTICS.md` — analytics brief, 8 May – 5 Aug 2026 cut. Read before assigning per-slot angles. Contains: the follower model, the three content engines (numbers, trust, solidarity), the sequencing rule and its regression evidence, audience breadth as the reach predictor, the conversion funnel, demographics and craft rules.
9. `agents/CONTENT_PHILOSOPHY.md` — pillars and life moments in full.
10. `agents/advisor-researcher/AGENTS.md` — validation workflow, primary sources (ONS, DWP, the regulator, ABI, HMRC, Bank of England), confidence threshold 0.8.
11. `agents/advisor-researcher/` (full directory listing) — note what research is on hand. No need to catalogue deeply here; the next step does that.

**Read the latest AggregateAnalytics export** before assigning angles. The most recent `AggregateAnalytics_the brand_*.xlsx` typically lives in `~/Downloads`. Extract and write into the week README under `Analytics baseline`:

- Trailing 28-day impressions
- **Median post reach** and **count of posts above 20k impressions**
- Trailing 28-day new followers
- **Trailing 28-day excess followers per 1,000 impressions** — followers minus a 4/day baseline, divided by impressions in thousands. This is the efficiency number and it is now co-equal with reach (see §3g)
- Trailing 28-day ER, recorded for the log only

**Do not gate anything on ER.** The Aug 2026 export settled this: feed-wide ER moves *inversely* to Engine 1 success, because a big maths month floods the denominator with low-ER impressions by design.

| Month | Impressions | ER | Followers | Reading |
|---|---|---|---|---|
| June | 183,270 | 0.37% | 269 | good reach month, "worst" ER |
| July | 117,364 | 0.59% | 268 | 36% less reach, better-looking ER, **identical followers** |
| August | 518,891 | 0.29% | 451 | 4.4x July's reach for 1.7x the followers |

The old rule ("tighten the Engine 1 gate to 96/96 when trailing ER < 0.40%") tightened the gate on the format precisely when that format had just worked. It is removed. The Engine 1 shipping bar is never moved by ER.

The August column is the important one. It is the largest reach month ever recorded on the channel and it bought followers at **0.87 per 1,000 impressions against July's 2.28**. June and July produced the same number of followers on a 56% difference in reach. Reach and followers are not the same axis and the 1 Jun – 29 Aug export is the first cut large enough to prove it. See §3g.

**Outlier count is still a health metric, but it is no longer the only one.** Over the 1 Jun – 29 Aug window, 3 posts carried 47% of all reach and 8 posts carried 74%. The median post reached 4,326. Marginal effort on the median post remains close to worthless. If the trailing 28 days contain **fewer than two posts above 20k impressions**, the week is under-performing and the orchestrator must say so in `Notes for the human` and reallocate per §3e.

**But a week that hits its outlier count and returns under 1.0 excess followers per 1,000 impressions has not succeeded**, it has bought traffic. Record both numbers. §3g governs what to do when they disagree.

**Build the validated figures index.** This is the most time-consuming pre-flight step and the key v1→v2 speedup. Read every `*.md` under `agents/advisor-researcher/work/` (deliverables), read `agents/advisor-researcher/work/DEL-923-uk-statistics-fact-check.md` in full, scan recent `market-scan-*.md` files for news-validated figures, and read the agency-specific primary sources already cited there (ONS, DWP, the regulator, ABI, HMRC, Bank of England).

Extract every figure into a structured table and write to `week-WW/validated-figures.md`:

```
# Validated Figures Index — Week {WW}

Built once in pre-flight. Subagents read this file instead of dispatching their own validator subagents.

| # | Claim | Source | Confidence | Validated by | Date |
|---|---|---|---|---|---|
| 1 | {claim} | {agency + doc name} | {0.0-1.0} | {advisor-researcher or note path} | {YYYY-MM-DD} |
| ... | ... | ... | ... | ... | ... |

## Figures unavailable this week
- {figure the orchestrator could not find in advisor-researcher} — subagents should NOT use this figure and should reword posts to drop it.
```

This index is what every subagent reads in lieu of dispatching its own validator. Building it once here replaces up to 60 validator dispatches across the 20 subagents (v1 cost). Faster, simpler, same outcome for figures that ARE already validated.

**Propose `THEME_FRAME`.** One sentence that turns `THEME` into a week's worth of distinct, non-overlapping post angles. Pattern: name the gap + promise a series. Example for the fee theme: *"The eight fees your fund never itemises. One fee in the morning, one in the afternoon, for five days."* The frame must thread through all 16 post types — every slot must have a credible angle from `THEME`.

### §3c Engine tagging (new in Week 32+)

Tag every slot in the README's slot grid with an engine, derived from `agents/content-brand/LINKEDIN_ANALYTICS.md` §"The Two Content Engines":

- **Engine 1 (numbers / maths / reach):** `lets-do-the-maths-on`, `nobody-told-me`, `listicle`, `finance-industry-doesnt-want-you-to-know` when the lead is a number, `commentary-on-current-news` when the lead is a stat.
- **Engine 2 (trust / story / conversion):** everything else, plus `customer-story`, `40s-mistake`, `my-mistake`, `introduce-the-theme`, life-content slots, `good-news-story`, `something-to-do-this-weekend`, `parenting-humour`, `countryside-living-humour`, `work-systems-solidarity`, `ai-work-humour`, `founder-mentor`.
- **Engine 3 (solidarity):** at most one slot per week, golden slot only, and only when it passes all four tests in §3c-0. Most weeks have none.

Add a `Engine` column to the slot grid.

### §3c-0 Engine 3: solidarity (new Aug 2026)

There is a third engine. It was found by re-reading the biggest post of the quarter and noticing it fits neither of the other two.

| Engine | Reach | ER | Converts | Judge it on |
|---|---|---|---|---|
| 1 — numbers | High (28k+) | 0.03–0.2% by design | Via reach | Reach only |
| 2 — trust | Low (1–5k) | 2–3.7% | Via priming the next reach post | The post it primes |
| **3 — solidarity** | **High (42,969)** | **0.70%** | **Directly: 68 profile views, 2 signups** | **All three** |

**The mechanism:** a shared structural grievance, where reacting in public is *flattering* to the reader. This is the exact inverse of an Engine 1 stigma post, where reacting is costly and people read in silence. Engine 3 gets the reach of Engine 1 *and* the reactions of Engine 2, because the subject is wide and the reaction is a good thing to be seen making.

The only instance so far is the school day post: 42,969 impressions, 299 engagements, 68 profile views, 2 signups, best follower day of the quarter. No finance content, no product mention.

**Qualifying test — all four must hold:**

1. Addresses **millions** (same §3e gate as Engine 1).
2. Names a **systemic grievance**, not a personal anecdote. "It's a design flaw" moves it from the brand's life to the reader's.
3. Reacting is **flattering** to the reader. If a reaction signals something they would rather not broadcast, it is Engine 1, not Engine 3.
4. **No finance content.** The financial pivot narrows the audience and raises the social cost of reacting. If it needs a pivot, it is `side-door-icp`.

**Where it goes: the golden slot, Tuesday 11:00, displacing the maths post that week.** Target roughly one week in four.

The reasoning, since this is a real trade:

- The one Engine 3 data point published on a Tuesday and peaked Wednesday. Same optimal placement as Engine 1.
- When genuine, its expected value beats a maths post: same reach ceiling, five times the ER, and confirmed signups.
- **It cannot be manufactured on demand.** Maths posts are systematisable — pick a broad tax subject and run the numbers. Solidarity needs a real grievance the brand actually feels that also happens to describe millions. Those do not arrive weekly.
- So it must **never** hold a standing weekly slot. A forced Engine 3 is a narrow parenting anecdote reaching 1,500, which is precisely the §3e failure this process now blocks. The median `parenting-humour` post reaches 3,900; only the solidarity variant reached 42,969.

When Engine 3 takes Tuesday 11:00, `lets-do-the-maths-on` moves to Wednesday 11:00 for that week. The Friday 11:00 trust anchor is unchanged — the sequencing multiplier is a property of the feed state, not of the post type, so Engine 3 still wants a primed feed.

`audit-week.py` enforces: at most one Engine 3 per week, only in the golden slot, only from `parenting-humour` / `work-systems-solidarity` / `side-door-icp`, and it must pass the millions gate.

**Status: one post is not a pattern.** The test is whether a second deliberate Engine 3 post clears 20k. The 18 Jul – 15 Oct export now contains a second: the "people are turning down 10k pay rises" work-systems post at 197,245 impressions and 198 engagements. Two for two, but on the same register (a mass-market system grievance where reacting is flattering). Treat the classification as still provisional — the school day and 10k pay rises posts are the only two data points and the only ones that ever will be if §3c-0 keeps them rare. The operational rule is unchanged: roughly one Engine 3 in four, golden slot only, all four tests, never forced.

**The two `work-systems-solidarity` slots and the rewritten `fri-13:30 parenting-humour` slot are an Engine 3 farm (added 15 Oct 2026).** They exist to feed the pipeline. As Engine 2, `work-systems-solidarity` measured 1,131-4,327 reach across 5 posts in the 18 Jul – 15 Oct export, average 1,523 — close to the format's structural floor. **If a week produces zero Engine 3 candidates, the slots revert to a working Engine 2 type (ai-work-humour, nobody-told-me, good-news-story are the next-best measured options) for that week.** They are not free life-content slots. Per-type data in §3i.

**The sequencing gate is hard, not advisory (upgraded Aug 2026, independently replicated 29 Aug 2026).** It was first derived from two hand-picked windows, then tested across all 90 days of the 8 May – 5 Aug export. It has now been re-run from scratch on the **non-overlapping** 1 Jun – 29 Aug export and it replicates almost exactly:

| Model | adj R² (8 May – 5 Aug) | adj R² (1 Jun – 29 Aug) |
|---|---|---|
| impressions + engagements | 0.462 | 0.765 |
| + trust-post-2-4-days-prior | 0.504 | 0.769 |
| + (impressions × trust-prior) interaction | **0.591** | **0.811** |

The interaction term is the story in both. Impressions convert to followers at **0.30 per 1,000 into a cold feed and 1.52 per 1,000 when a trust post landed 2–4 days earlier** — a 5.0× multiplier. The primed figure, 1.52, sits on top of the previous cut's independently derived 1.53.

It survives leave-one-window-out testing, which is the check that matters when three months are dominated by a handful of events:

| Window dropped | Cold | Primed | Multiplier |
|---|---|---|---|
| none (90 days) | 0.30 | 1.52 | 5.0× |
| 27–29 Jun (the project currency40k maths) | 0.30 | 2.46 | 8.1× |
| 4–12 Aug (Premium Bonds wave) | 0.43 | 1.39 | 3.3× |
| 24–28 Aug (AI/GTM window) | 0.36 | 1.63 | 4.5× |

No single event carries it. A plain non-parametric check agrees: the 15 primed days returned **2.01 excess followers per 1,000 impressions against 0.68 on the 75 cold days**, a 3.0× gap with no model at all.

**One honest confound.** Primed days averaged 3,617 impressions against 10,204 on cold days, and yield falls as daily reach rises (§3g). Some of the primed advantage is the small-day effect wearing a different hat. The regression controls for impressions linearly, which blunts this but does not eliminate it. Both effects push the same operational direction — prime the feed, do not chase raw scale — so the rule stands, but do not quote the 5.0× as if it were clean.

This is the highest-leverage rule in the system. It is worth more than any hook edit, any score point, and any figure. Treat it accordingly:

- Every Engine 1 slot MUST have an Engine 2 trust slot landing 2–4 days earlier. Same week or carried from the prior week's Thursday/Friday.
- **A trust anchor must be a credibility post, not merely an Engine 2 tag.** The multiplier was measured against posts at ER ≥ 1.5%: the the project currency100M milestone, the customer-advice post, the Bengen 4% post, the launch post. Every one establishes that the brand knows what he is talking about. A humour or life slot carries the Engine 2 tag but builds none of that, so it does not prime anything. **Valid anchors: `customer-story`, `good-news-story`, `introduce-the-theme`, `my-mistake` and `40s-mistake` when the lesson is expert rather than confessional.** Not valid: `work-systems-solidarity`, `countryside-living-humour`, `ai-work-humour`, `parenting-humour`, or a life-content `side-door-icp`. Week 33 anchored two Engine 1 slots on a kids shitpost and a life side-door post, which satisfied the letter of the gate and probably not the mechanism.
- A violation is a **blocking pre-flight failure**, not a `Theme angle gaps` note. Re-sequence the grid. Do not "accept the conversion penalty" — that phrasing is removed, because the penalty is roughly three quarters of the follower yield of your biggest post of the week.
- **The trust anchor must reach at least 5,000 impressions to count as priming (added 15 Oct 2026).** The mechanism above depends on the anchor reaching enough ICP followers to register. Measured trust-anchor posts in the 18 Jul – 15 Oct export: customer-story 1,539-3,620, introduce-the-theme 1,204, good-news-story 3,091-6,078, 40s-mistake 1,167-4,920. **Most sit below 5k.** A trust anchor that fails the 5k floor must be replaced with a stronger anchor type (ai-work-humour and good-news-story have been measured at 4-10k and are valid substitutes) or the reach slot is moved to a different week. Evidence and per-type data in §3i.
- If the theme genuinely cannot support a trust post before the reach post, move the reach post to the following week rather than firing it cold.

The `Notes for the human` block must name the week's Engine 1 reach driver, its trust anchor, and the gap in days between them.

### §3c-2 The golden slot (new Aug 2026)

**Tuesday 11:00 is the default golden slot, and the day-of-week case for it is now much weaker than this file used to claim.** See `schedule.md` for the revised derivation.

Two things the 1 Jun – 29 Aug export falsified outright:

- *"Tuesday and Wednesday are the only two days that have ever produced a post above 10k."* The single biggest post ever recorded on the channel, the NS&I Premium Bonds post at 126,417 impressions, published on a **Thursday**, alongside a second Thursday post at 28,240. Monday has since produced 40,933 and 17,463. Across all 50 top posts, Thursday's median reach (5,063) and Monday's (5,211) both beat Tuesday's (2,055).
- *"Posts peak on day+1 and are finished by day+3."* True for ordinary posts, false for the ones that matter. The NS&I post took **50% of its first-week feed impressions on day+1 but was still running at 22,384 on day+6**, and only died on day+7. A breakout post has a seven-day tail, not a three-day one.

Tuesday's low median is partly an artefact of the grid itself, which loads Tuesday with three protected life slots. The honest position is that **day of week is a weak effect and subject is a strong one.** Keep Tuesday 11:00 as the default because the day+1 peak still lands mid-week, but stop treating other days as dead.

- The golden slot is Engine 1 or Engine 3, and always addresses millions per §3e.
- Its trust anchor is **Friday 11:00 of the previous week** (customer story, 4-day gap, inside the 2–4 window). The orchestrator confirms the previous week's Friday 11:00 shipped before dispatching.
- **`commentary-on-current-news` is now permitted in this slot**, and is the preferred occupant whenever a qualifying news event is live (§3h). The old ban rested on news posts not surviving two days. The biggest post in the channel's history is a news post that survived seven.
- **Tuesday 13:30, Tuesday 16:30 and Wednesday 08:30 are no longer protected as life-only.** The cannibalisation this rule was built to prevent did not appear: on 4, 5 and 6 August three reach posts published on three consecutive days and returned 103,652, 111,214 and 126,417 respectively, each one larger than the last. Adjacent reach posts on the same subject compounded rather than competed. These slots may now carry a same-theme reach post under §3h. They stay life content in any week with no news wave running.
- If the theme cannot produce a millions-wide subject for Tuesday 11:00, that is a pre-flight failure. Record it in `Theme angle gaps` and use the best available rather than pretending the slot is fine.

**The week is judged on the golden slot clearing 20k impressions AND the week returning at least 1.0 excess followers per 1,000 impressions** (§3g). One number without the other is not a result.

### §3d Source-confidence floor (new in Week 32+)

Every figure cited in an Engine 1 post body must appear in `validated-figures.md` at confidence 0.85 or higher, with a URL or document path inside the source cell. Engine 2 trust posts keep the existing 0.80 floor. The Week 31 thu-16:30 RCA: a 0.65-confidence universal claim (the regulator Targeted Support restricted to own products) survived the subagent loop because it cleared the 0.80 floor. The Engine 1 floor is the fix. Subagents that try to cite a figure below the Engine 1 floor must either remove the figure or wait for the orchestrator to upgrade the index.

### §3d-2 Derived arithmetic must be checked (new Aug 2026)

The confidence floor validates *sourced figures*. It does not touch *arithmetic performed inside the post*, and that is where the worst live error to date got through.

The published the project currency30,000 redundancy maths post states: "At 40%, you get the project currency20,000 tax relief on a the project currency30,000 contribution." Relief at 40% on a the project currency30,000 gross contribution is **the project currency12,000** (the project currency6,000 at source, the project currency6,000 via self-assessment, net cost the project currency18,000). the project currency20,000 is unreachable at any UK marginal rate; even the 60% taper band between the project currency100,000 and the project currency125,140 only reaches the project currency18,000. The same post also treats 2% savings interest as "foregone" while describing money already sitting in a 2% account, and ignores that the first the project currency30,000 of a redundancy payment is tax-free in the first place — so the relief framing is applied to money that was never taxed. It shipped, and it has 36,423 impressions on it.

No check in the loop or in `audit-week.py` looks at arithmetic. For a format called "let's do the maths," that is the gap that matters most.

Rules:

- Every Engine 1 post must carry a **`## Arithmetic` block** (see §8) showing each calculation as an explicit expression with inputs, operation and result, so it can be recomputed without re-reading the prose.
- The subagent recomputes every number in that block from first principles before its final round. A number that cannot be reproduced is removed from the post.
- Any claim about **tax relief, allowances, thresholds or bands** additionally names the rate and the base it applies to. "40% relief on the project currency30,000 = the project currency12,000" passes. "You get the project currency20,000 back" does not.
- Compound growth claims state the rate, whether it is real or nominal, and the term. The the project currency200/month post does this correctly ("5% above inflation", 25 years, the project currency119,000) and recomputes exactly.
- Where the post's argument is a *gap* between two scenarios, the post must show the gap, not one side of it. The redundancy post priced 2% growth (the project currency6,570 over ten years) when its actual argument was 2% versus 5% (the project currency12,297) — it under-sold its own case by half while also being wrong.

An Engine 1 post with an unreproducible number is `NEEDS_MANUAL_REVIEW` regardless of its two axis scores. Reach multiplies errors: a wrong number at 36k impressions is a materially worse outcome for a financial clarity brand than a soft hook at 1.5k.

### §3e Audience breadth is the reach predictor (new Aug 2026)

The eight hook patterns in §3b are borrowed from general viral-LinkedIn advice and have never been validated against the brand's own numbers. When the 8 May – 5 Aug export is sorted by reach, the variable that separates a 40,000-impression post from a 1,500-impression post is not hook pattern, craft, engine, or score. It is **how many people the first line describes.**

| Reach | The first line addresses | Post |
|---|---|---|
| 42,969 | Every parent of a school-age child in the UK | School day 8:15 to 3:30 |
| 40,875 | Everyone earning around the project currency40k | Maths on the project currency40k a year |
| 36,423 | Everyone facing or fearing redundancy | Maths on the project currency30k redundancy |
| 36,337 | Everyone with a pension paying a platform fee | Maths on a 0.75% fee |
| 16,434 | Every UK taxpayer | Eight tax-free allowances |
| 3,083 | People who have been stuck in an illiquid fund | I sat in a fund for two years |
| 1,953 | People who have run a subscription audit | Subscription audit with a client |
| 1,515 | People who know who Bill Bengen is | The 4% rule |
| 1,447 | People with car finance | Maths on the project currency200 a month |
| 1,423 | the brand, on a Monday | Transcribing a 22-minute call |

The the project currency200/month post is better written and more accurate than the the project currency30k redundancy post and reached 25× fewer people, because "a fairly ordinary car finance payment" describes a fraction of the population that "a the project currency30,000 redundancy payment" does. Craft did not save it. Nothing saves a narrow subject.

This also explains the theme-level averages: maths series 28,771 average reach, kids-and-money 9,927, tax-and-policy 9,079, product 3,674, FIRE/retirement 2,016. The bottom two are narrow by construction.

**The gate.** Every slot's angle line must carry an `Audience` estimate: the population the first two lines describe, in plain words, plus a rough order of magnitude.

- Engine 1 reach slots MUST be **millions**. "Everyone with a workplace pension." "Every UK taxpayer earning over the project currency50,270." "Anyone who has ever been made redundant."
- Engine 2 trust slots may be narrow — that is their job, and their reach ceiling of 1–5k is expected, not a failure.
- **Engine 2 types that have been measured below 2,500 average reach (added 15 Oct 2026):** `side-door-icp` (1,414), `my-mistake` (1,303), `customer-story` (2,580), `40s-mistake` (2,573), `introduce-the-theme` (1,204), `work-systems-solidarity` as Engine 2 (1,523). These are working as designed. They are not Engine 1 candidates and the millions-gate explicitly does not apply. Per-type data in §3i. The failure mode is **assigning one of them to a role that requires mass-market reach** (e.g. `introduce-the-theme` as a trust anchor for a 100k+ reach post — see §3c).
- Any Engine 1 slot whose audience is **hundreds of thousands or fewer** is re-assigned at pre-flight. Do not send it to a subagent to be rescued with a better hook. The hook is not the constraint.

**Refinement added 29 Aug 2026: a named mass-market product beats an abstract demographic.** The top three posts of the quarter are all about **Premium Bonds**, a single product held by roughly 22 million people, and they returned 126,417, 111,214 and 103,652. The best abstract-demographic post, "everyone earning around the project currency40k", returned 40,933. Roughly 3x, on the same format and the same voice.

The reader does not have to work out whether they are in the audience. They either hold Premium Bonds or they do not, and 22 million of them do. "Everyone earning around the project currency40k" requires a self-classification step before the reader knows the post is for them, and some of them decline to take it.

So the §3e question sharpens from *how many people does the first line describe* to **what specific thing do millions of people already own, hold, pay or receive.** Rank Engine 1 subjects by named holder count: Premium Bonds (22m), the State Pension (13m), workplace pensions via auto-enrolment (11m), Child Benefit, ISAs, student loans, stamp duty, the personal allowance.

The same export also shows the format itself carries nothing. "I asked Anthropic's Claude" ran twice: on the Premium Bonds million-pound odds it returned 103,652, and on a different subject 5,204. A 20x spread on an identical device. Subject is the variable. Everything else is noise.

Good Engine 1 subjects on this test, aligned with the tech-worker ICP in `LINKEDIN_ANALYTICS.md`: the the project currency100k–the project currency125,140 60% tax trap, RSU taxation, salary sacrifice, the the project currency30,000 tax-free redundancy band, stamp duty, student loan thresholds, the state pension triple lock. Bad Engine 1 subjects: anything about a specific fund, FIRE mechanics, or the brand's own week.

### §3d-3 Unvalidated claims in prose (new Aug 2026)

The confidence floor governs **cited figures**. §3d-2 governs **derived arithmetic**. Neither catches the third and most common failure: **an empirical claim asserted in prose with no number attached.**

Week 33 shipped "most eligible parents have never claimed it" through five post bodies. No take-up statistic for Tax-Free Childcare could be sourced, the orchestrator knew this, and wrote it in the pre-flight notes. The `validated-figures.md` "Figures unavailable this week" section, which exists precisely to stop this, was left empty. The claim was never a figure, so no gate looked at it.

**A population claim is a claim whether or not it carries a number.** "Most parents do not know this", "take-up is low", "nobody claims it", "everyone gets this wrong" are all statistics in prose clothing.

Rules:

- The **"Figures unavailable this week" section is mandatory and must be populated**, not left as an empty heading. For each gap, name the claim, say it is unavailable, and spell out the prose variants that are therefore banned.
- Subagents may not assert what a population does without an index row supporting it.
- **the brand's own observation is always available and is the correct substitute.** "Most of the parents I speak to have never opened the account" is his experience and needs no source. "Most eligible parents have never opened the account" is a national statistic and needs one. The rewrite is nearly always this small.
- The same applies to claims about scheme rules. "Two conditions, and only two" is an assertion of completeness, and it is false unless every condition in the index appears in the post. Week 33's golden slot made this claim while omitting a Universal-Credit exclusion sitting in its own index at 0.95, which would have cost a reader on Universal Credit their childcare element. **If a post enumerates conditions, it enumerates all of them or it does not count them.**

### §3f Week READMEs cannot relax global gates (new Aug 2026)

Week 33's README stated "Engine 1 minimum: hundreds of thousands", rewriting the §3e millions floor to fit a slot that could not meet it.

A week README may:

- Record that a slot fails a gate, under `Theme angle gaps`
- Record an **accepted deviation**, with the reason and the cost, signed off in `Notes for the human`
- Relabel a slot to a different engine so the honest expectation applies (this is what Week 33 should have done, and now does, for wed-16:30)

A week README may **not** restate a global threshold at a different value. If a gate is wrong, change it here in `create-week.md` with the evidence, so every future week gets the change. A gate that can be locally overridden is not a gate.

### §3g Reach quality: not all impressions are worth the same (new 29 Aug 2026)

**This is the most important finding in the 1 Jun – 29 Aug export and it cuts against the direction this file has been pushing for two months.**

Follower yield per impression falls as daily reach rises. Five buckets, 90 days, no cherry-picking:

| Daily impressions | Days | Impressions | Followers | Followers per 1k | Excess per 1k |
|---|---|---|---|---|---|
| under 2,000 | 27 | 34,278 | 143 | 4.17 | 1.02 |
| 2,000 – 5,000 | 32 | 99,329 | 264 | 2.66 | **1.37** |
| 5,000 – 15,000 | 20 | 159,487 | 258 | 1.62 | **1.12** |
| 15,000 – 50,000 | 9 | 262,552 | 202 | 0.77 | 0.63 |
| over 50,000 | 2 | 263,879 | 121 | 0.46 | 0.43 |

Read the two right-hand columns differently. **Raw** yield falls monotonically and by 9x across the range, but small days flatter themselves because the ~4/day baseline is a large share of a 1,000-impression day. **Excess** yield, which nets that baseline off, is the honest one: it peaks in the **2,000 – 15,000 impressions per day** band and falls by roughly half above 15,000. Both tell the same story about the top of the range, which is the part being decided.

Two windows make the same point in the sharpest possible form:

| Window | Impressions | Excess followers | Excess per 1k |
|---|---|---|---|
| Premium Bonds wave, 4–12 Aug | 450,648 | 202 | **0.45** |
| AI/GTM post plus the the project currency200M milestone post, 24–26 Aug | 24,295 | 85 | **3.50** |

The second window produced **42% as many followers as the first on 5% of the impressions**. Per impression it was 7.8x more efficient. The Premium Bonds wave is the largest thing that has ever happened on this channel and, on the follower axis, three days of founder content in late August very nearly matched nine days of it.

**Trailing 28 days from the 18 Sep – 15 Oct 2026 export (added 15 Oct 2026):** 522,296 impressions, 276 new followers (~9.86/day), 164 excess followers against a 4/day baseline, **0.31 excess per 1k impressions**. The 1.0 floor fails by 3x. Six posts cleared 20k impressions (well above the §3e ≥2 outlier floor), but the conversion drag is back: the big news waves of late September and early October (Burnham, ISA, 10k pay rises, Hull house prices) bought reach at Premium-Bonds-wave prices again. Founder/business content is now being added at a higher rate (per the §3g rule below) but is still outnumbered by consumer-finance reach attempts in any given week. The honest reading: 1.0 excess per 1k is the floor of a healthy week, not the expected output of a wave week, and waves are now the majority of weeks. The window is short (28 days, dominated by two waves) and the next quarter's export is the right place to settle the trend.

**The mechanism, now confirmed rather than hypothesised.** This export is the first to carry a `CONTENT DEMOGRAPHICS` sheet, so for the first time we can see *who the content reached* rather than only who followed. They are not the same people:

| | Reached by the content | Actually follows |
|---|---|---|
| Financial Services | **23%** | 6% |
| Accounting, Insurance, Investment Management, Banking | 17% | low single digits |
| IT Services, Software Development, Tech | 10% | **34%** |
| Top employers | HSBC, EY, Lloyds, KPMG, Citi, Barclays, PwC, Goldman Sachs | Microsoft, Meta, Salesforce, Gartner |
| London | 37% | 26% |

About **40% of everyone reached works in the finance industry**, against 6% of the follower base. `HOOK-WRITING-BRIEF.md` predicted exactly this and could not prove it: finance vocabulary routes a post into finance feeds, finance professionals read it, and they do not follow because they already know the answer. The bigger a consumer-finance post gets, the further into that audience it travels, and the worse it converts. That is the whole shape of the bucket table above.

**Two limits on this table, both worth holding in mind.**

First, it is **impression-weighted across the whole quarter, and the quarter is not evenly weighted.** August was 63% of the period's impressions and the Premium Bonds wave alone was 45%. So this table is substantially a description of *who saw the Premium Bonds posts*, not a neutral portrait of the channel. That does not weaken the operational conclusion (mass-market consumer-finance content routes into finance feeds and converts badly) because the wave is exactly the thing being judged. It does mean you should not read "the channel reaches 40% finance professionals" as a standing fact about every post.

Second, there is **no baseline.** The 8 May – 5 Aug export had no `CONTENT DEMOGRAPHICS` sheet, so we cannot tell whether this mix is new, worsening, or has always been true. Pull the same table next quarter before treating any movement in it as a result.

**The gate.**

- Record **excess followers per 1,000 impressions** in the week README alongside impressions. A week under **1.0** is flagged in `Notes for the human` regardless of how much reach it got.
- Engine 1 subjects stay mass-market, but §3h governs how hard to push a wave once it is running. Reach beyond roughly 150,000 impressions on one subject is close to free traffic and should not be bought with more slots.
- **Raise the Engine 2 founder/business allocation.** The two highest-converting posts of the quarter (2.15% and 2.20% ER, 9,777 and 5,907 impressions, 91 followers across two days) were about running the business, not about consumer personal finance. They speak the language of the people who actually follow: founders, CXOs, senior tech. At least **two Engine 2 slots per week must be founder or business-operations content** rather than personal-finance trust content.
- This does not demote Engine 1. Reach is still what makes the funnel exist and the sequencing multiplier needs something to multiply. It demotes *marginal* reach on an already-winning subject.

**The measurement that would settle it.** We have profile-view and signup data for exactly one post (the school day post: 0.16% of impressions became profile views, 2.9% of those became signups). We have none for the Premium Bonds wave. Pull profile views and signups for 4–12 Aug and compare the per-impression rate against 24–26 Aug. If the wave converted at the same 21,000-impressions-per-signup rate it was worth roughly 21 signups; if it converted at half that because the audience was wrong, the case for chasing mega-reach mostly collapses. **This is the single highest-value number not currently being collected.**

### §3h News waves: saturate, do not ration (new 29 Aug 2026)

The Premium Bonds event is the largest thing in the dataset and the current grid would have forbidden most of it.

NS&I raised the Premium Bonds prize fund rate from 3.3% to 3.8%. the brand published **five posts on that one subject across three consecutive days**, 4 to 6 August:

| Published | Post | Impressions |
|---|---|---|
| Tue 4 Aug | I asked Anthropic's Claude for the realistic odds | 103,652 |
| Wed 5 Aug | Let's do the maths on the project currency50,000 in Premium Bonds | 111,214 |
| Thu 6 Aug | NS&I raised the Premium Bonds rate to 3.8% | **126,417** |
| Thu 6 Aug | Here's 5 things to know about Premium Bonds | 28,240 |
| Tue 4 Aug | Imagine two people holding Premium Bonds | 2,055 |

**371,578 impressions, 45% of the entire quarter, from one news event in three days.** And the reach *increased* with each post rather than decaying, which is the opposite of what the cannibalisation rule predicts.

Three standing rules were violated and all three were wrong:

1. "Nothing competes with the golden slot from Tuesday 11:00 to Wednesday 08:30." Three consecutive reach posts, each bigger than the last.
2. "The golden slot is never `commentary-on-current-news`." The news post was the biggest of the five.
3. "Thursday and Friday will not produce reach." Thursday produced the two biggest posts of the day-of-week table.

**The mechanism.** A post seeds an audience; the next post on the same subject inherits it while the interest graph still has the reader classified as interested. Consecutive same-subject posts compound. Different-subject posts on consecutive days do not, which is why the general staggering intuition felt right for so long. The rule was never about competition for feed slots. It was about relevance decay, and same-subject posts do not decay.

**The rule.**

> When a mass-market UK personal finance news event lands, clear the week and run it for three days.

- **Qualifying event:** a rate, threshold, allowance or rule change to a product **millions of people already hold** (§3e's holder-count test). NS&I rates, State Pension uprating, Budget changes to ISA or pension allowances, Child Benefit thresholds, stamp duty, student loan rates. Not a fund launch, not an industry announcement, not a market move.
- **Shape:** three to five posts across three consecutive days, each a **different angle on the same subject** — the news itself, the arithmetic, the odds or the edge case, the listicle, the contrarian read. Distinct angle rule still applies in full; five restatements of one argument is spam, not a wave.
- **Displaces the theme.** A qualifying event outranks `THEME` for that week. Record the displacement in the week README under `Notes for the human` and carry the theme forward.
- **The trust anchor still applies, and it is the part that was missed.** The wave fired into a feed primed only by a 3,615-impression customer story published the same day, which is a 0-day gap and outside the 2–4 window. It returned 0.45 excess followers per 1,000. Had it converted at the primed rate of 1.52 it would have returned roughly 685 followers instead of 202. **That single sequencing miss is plausibly the most expensive mistake in the dataset** and it is exactly what §3c exists to prevent. A wave without an anchor 2–4 days ahead of it is a traffic event, not a growth event.
- **Cap it at three days.** Post five ran to 2,055 and post four to 28,240 against the leader's 126,417. The subject was exhausted, and §3g says the marginal impression up there was worth about a third of a normal one anyway.

**Per-slot angle assignment.** For each of the 20 slots, write one line: slot ID → one fee from `THEME` → one concrete reader situation → `Audience:` estimate per §3e. Save to `week-WW/README.md` before any drafting.

**Distinct angle rule.** When a post type appears multiple times in the same week (e.g. side-door-icp appears 3 times, shitpost-based-on-kids appears 2 times, customer-story appears 2 times), each instance must have a distinct angle — different reader situation, different hook concept, different emotional beat. Two slots cannot share the same one-line angle even if the post type is the same. The post-type file's rules apply to both, but the *story* must not.

Validation checklist before dispatching subagents:

- [ ] Every post type with multiple slots has a distinct one-line angle per slot
- [ ] No two slots share the same hook concept, even if the post type differs
- [ ] Each angle names a specific reader situation (age, pot size, life moment) — not a generic framing

**Gate.** If any slot has no credible angle, flag it in the week README under "Theme angle gaps" and continue. Do not silently drop the slot.

### §3b Hook pattern guidance

The patterns below are derived from viral LinkedIn hooks that have proven to scroll-stop. Use them as a reference when assigning per-slot angles. They are patterns to adapt, not templates to copy. Each hook should be built on curiosity or tension. They should be specific and relatable.
Also act as a viral content editor. The first two lines of the hook should break the reader's autopilot

**The eight proven patterns:**

| Pattern | Mechanic | Why it works |
|---|---|---|
| **"I'll probably regret..."** | Confession + stakes | Opens tension gap; reader needs the reveal |
| **"Imagine two people..."** | Comparison frame | Reader inserts themselves into the contrast |
| **"We promoted her while..."** | Mystery + specificity | Shock + named person = scroll |
| **"I don't care when..."** | Radical permission | Reader feels seen; shares to validate their own choice |
| **"Yesterday, a team member..."** | Hyper-specific moment | Specificity reads as truth; reader recognises it |
| **"This is a hill I will die on..."** | Conviction statement | Binary belief; readers follow conviction |
| **"Everyone on my team is remote..."** | Norm-reveal + permission | Side door into a workplace truth |
| **"Leave early. Fine..."** | Permission list | Relatable, shareable, repeatable |

**The universal mechanic:** all eight end before the payoff lands. The reader has to scroll to resolve the tension. This is the scroll-stopper. No hook should fully resolve itself in the first two lines.

**Per-slot hook recommendations:**

| Post type | Recommended patterns | Why |
|---|---|---|
| `introduce-the-theme` | "This is a hill I will die on...", "I'll probably regret...", "Imagine two people..." | Sets the week's conviction; contrarian framing outperforms announcement framing |
| `side-door-icp` | "Yesterday...", "Everyone on my team...", "I don't care when..." | Specific moment or workplace scene → financial pivot; first 2 lines must not mention money |
| `countryside-living-humour` | "I don't care when...", "Leave early. Fine..." | Radical permission to live differently; match the anti-work tone |
| `ai-work-humour` | "I don't care when...", "Yesterday...", "This is a hill..." | Absurdity of flexibility/absurdity of AI failures |
| `my-mistake` | "I'll probably regret...", "Yesterday..." | Admission + stakes = shares |
| `40s-mistake` | "Imagine two people...", "This is a hill..." | Comparison frame for the mistake; specificity beats generality |
| `customer-story` | "We promoted her while...", "I'll probably regret...", "This is a hill..." | Situation reveal → lesson earned |
| `lets-do-the-maths-on` | "This is a hill...", "I'll probably regret..." | Contrarian framing of the number |
| `listicle` | "Imagine two people...", "I'll probably regret..." | Frame the list with a contrarian angle |
| `nobody-told-me` | "I don't care when...", "This is a hill..." | Revelation + permission |
| `finance-industry-doesnt-want-you-to-know` | "This is a hill...", "I'll probably regret..." | Conviction = industry exposé |
| `commentary-on-current-news` | "Yesterday...", "This is a hill..." | Specific news moment + reaction |
| `something-to-do-this-weekend` | "Leave early. Fine...", "I don't care when..." | Permission to do the thing |
| `parenting-humour` | "I don't care when...", "Yesterday..." | Permission to parent differently |
| `good-news-story` | "This is a hill...", "We promoted her while..." | Conviction makes good news land harder |
| `shitpost-based-on-kids` | Kid-quote IS the hook (see post-type file) | Kid logic is the shitpost itself |

**Lessons from Week 01 and Week 02:**

- **Week 01 (20/20 SHIP):** Strongest hooks were specific-things-happening. "The AI took a percent of my morning." "Let us do the maths on a 0.75 percent fund fee." "Your platform takes a percentage. Your adviser takes a percentage." Number-first and triplet-pattern hooks outperformed atmosphere and mood.
- **Week 02 (8/20 NEEDS_MANUAL_REVIEW):** mon-11:00 (introduce-the-theme, 93 scroll-stopper) led with the Bengen interview announcement rather than a contrarian claim — softer than Week 01's "Eight percent fees are quietly working on your money right now." thu-13:30 (side-door-icp, 84 scroll-stopper) hit the post-type's structural ceiling: the format requires no money in the first 2 lines, which caps the scroll-stopper axis. The angle was also more abstract (Saturday reading decision rules) than Week 01's specific reader situations. mon-08:30 (countryside, 84) opened with mood ("quiet Sunday morning") rather than event ("fox walked through the kitchen"). Mood doesn't scroll-stop. Something happening does.
- **Side-door-ICP ceiling:** This post type is structurally capped on scroll-stopper by its own rules (first 2 lines = life scene, no money). A 95+ scroll-stopper in this type requires a different lever: the *specificity of the reader situation*. Week 01's side-door-ICP slots scored 95+ because the angles named concrete reader moments (age + pot size + life event). Week 02's thu-13:30 scored 84 because the angle was abstract (reading a paper). Assign concrete reader situations to all side-door-ICP slots.
- **Introduce-the-theme:** The hook must create tension, not just announce. "I sat down with X" is warm but soft. "X is wrong and I am going to show you why" is hard. Aim for the second.

**Anti-patterns for hooks (never do these):**

- Announcement without contrarian: "I am launching a series on X this week" — reader has no reason to stop
- Atmosphere without event: "Sunday morning. Quiet." — mood does not scroll-stop
- Generic permission: "It is okay to take a break" — too broad, reader cannot place themselves
- List in the hook: "Three things you should know about X" — the list format invites the reader to skim rather than scroll
- **"This morning" as a hook device for an 8:30 slot (added 15 Oct 2026, per W43 finding).** The 8:30 countryside slot ships before the day has produced anything the reader recognises. "This morning" hooks in life-content posts are awkward because the morning is brand new at 8:30; the reader has not lived the morning yet, so the post's "this morning" is a thing they cannot place. Use scenes with time-depth (yesterday, last week, last month, the season) or present-tense scenes ("The post office is...") instead. The same rule applies to "just now" and "earlier" — anything that claims an event the reader has not yet shared. See `post-types/countryside-living-humour.md` for the full rule on rural-time anchoring.

**Tagging (added 15 Oct 2026, per W43 finding).** LinkedIn tagging an account in a post routes the post into the tagged account's network. Use this lever, not sparingly, when the hook references a real person, company or organisation with a verified account. Tag the person whose policy, product, or quote is named in the post. Tag in the body (after the first 2 lines, so the hook still scroll-stops), not in the sign-off. The full rule, including the tag-and-tell convention, lives in `HOOK-WRITING-BRIEF.md` §"Tagging as a distribution lever".

### §3c-3 The state pension in transition (added 15 Oct 2026, per W43 finding)

The state pension is a system in transition. As of 15 October 2026:

- **The current uprating rule is the triple lock:** highest of CPI inflation, average earnings growth, or 2.5% floor (DWP, standing rule, 0.95). The 2026/27 uplift was 4.1% CPI; the new State Pension is the project currency241.30/week = the project currency12,547.60/year (validated in W43 figures index, claim 1).
- **A confirmed reform takes effect from April 2030:** the triple lock is replaced by a **double lock** — highest of CPI or 2.5% (earnings component removed). The reform was announced by Andy Burnham (PM). It is not speculation; it is policy with a published effective date. The savings fund a National Care Service.
- **Until April 2030 the rule is triple lock.** Posts that name "the triple lock" without a date are accurate through April 2030 and inaccurate after. Posts that name "the triple lock" through April 2030 should also acknowledge the reform if the post is structural or long-form, because the reader's own State Pension forecast is materially affected.

### §3j Winner patterns: what the actual winners do (added 15 Oct 2026)

The 12 posts in `content/linkedin/winners/` were written by the brand and/or a non-orchestrator Claude session, not by the v2 process. They are the empirical ground truth — the only posts that have demonstrably delivered 20k+ impressions, made the channel top-50 multiple times, or carried disproportionate weight in the quarter. **The orchestrator's job is to make 20-slot weeks produce posts of this quality.** That requires reading the winners as data, not just as exemplars.

**Six findings, all evidence-based.**

#### Finding 1 — Seven of the eight §3b hook patterns are unused by winners

| §3b pattern | Wins used it? |
|---|---|
| "I'll probably regret..." | no |
| "Imagine two people..." | no |
| "We promoted her while..." | no |
| "I don't care when..." | no |
| "Yesterday, a team member..." | no |
| "This is a hill I will die on..." | 1 (10k-pay-rise, via "This is madness") |
| "Everyone on my team is remote..." | no |
| "Leave early. Fine..." | no |

The §3b patterns are general viral-LinkedIn advice borrowed from outside the brand's own data. They work as inspiration but the **actual winners are subject-led, not pattern-led.** The five hook patterns winners *do* use, in order of frequency:

1. **Maths scaffolding** — "Let's do the maths on X. Over Y period, it is the project currencyZ." (maths-pension-fees, maths-redundancy, moderate-retirement, premium-bonds)
2. **News + counter-read** — "@NS&I raised X to Y this month. That is where the good news stops." (premium-bonds-change)
3. **Two stark data points** — "Hull. the project currency135,000. London. the project currency595,000." (retirement-by-city)
4. **Tool + specific outcome** — "I asked Claude for the realistic odds of X." (claude-premium-bonds)
5. **Headline statistic + implication** — "UK ISAs are about to hit the project currency1 trillion. All ISA holders..." (isas-1t)
6. **Calendar + preview** — "One month away from Andy Burnham's first Budget." (one-month-pre-budget)
7. **Plain spec facts that contradict expectation** — "The school day runs 8:15 to 3:30." (school-day)
8. **System grievance + judgment** — "People are turning down the project currency10k pay rises because they think they'll be worse off. This is madness." (10k-pay-rise)
9. **Numbered list** — "Here's 5 things to know about X." (5-things-to-know-premium-bonds)

**Action.** §3b's existing pattern table is kept as inspiration, but the winner patterns above are the **primary vocabulary** for every subagent. Subagents that produce hooks from patterns 1–9 of this list are reading the house style. Subagents that produce hooks from the §3b list without anchoring in the winner patterns are likely writing generic viral content. The Hook empirics block of every post file (per §8) gets a new field: `Winner hook pattern:` with one of 1–9 above (or "n/a" for non-Engine-1 types).

#### Finding 2 — Winners are denser than process output

| Winner | Words | Body paragraphs | Numbers per 100 words |
|---|---|---|---|
| maths-pension-fees | 195 | 8 | 5.6 |
| premium-bonds | 270 | 12 | 3.7 |
| claude-premium-bonds | 145 | 7 | 4.1 |
| isas-1t | 250 | 9 | 2.0 |
| moderate-retirement | 180 | 7 | 3.9 |
| 5-things-to-know-premium-bonds | 280 | 14 (numbered 1–5) | 3.6 |
| 10k-pay-rise | 245 | 11 | 1.6 |
| premium-bonds-change | 230 | 10 | 3.9 |
| one-month-pre-budget | 380 | 18 | 5.5 |
| retirement-by-city | 220 | 9 | 5.0 |
| school-day | 285 | 16 | 0.7 (life content) |
| maths-redundancy | 175 | 8 | 5.7 |

**Winners average ~240 words at ~4 numbers per 100 words.** Process output (W43 sample) averages ~330 words at ~2.5 numbers per 100 words. The difference is connective tissue — process output has more "the rate moves every April, because of the triple lock" elaborations between key claims. Winners stack the beats and let the reader do the connecting.

**Action.** Every Engine 1 and Engine 3 post must hit the **stack-and-pivot** rhythm: 2–4 specific beats (each a number, a comparison, or a contrast), one line of pivot ("here is the answer" / "save this for the next time..." / "everyone else is paying for the daydream"), one punchy close. No elaborative connective paragraphs between beats. Numbers must be UK-precise (not "around the project currency100k", but "the project currency100,000" or "the project currency99,847" — exactness buys believability).

#### Finding 3 — Winners rarely carry reform paragraphs

The Premium-Bonds-changed-to-3.8% post and the one-month-pre-budget post are the only winners with a structural reform or systemic change at their core, and they carry it as the **whole argument**, not as a paragraph within a maths post. Most winners are quiet on what is currently the case — they open on the hook, not on a context paragraph.

The W43 tue-11:00 added a "From April 2030..." reform paragraph to a maths post. The post was at score 95/96 but read as looser than the maths winners. **A reform belongs in its own post, or as the second beat of a beat-stacked news post, never as a separate prose paragraph between maths beats.**

**Action.** Posts that introduce a reform, rule change, or policy shift use **one of three winner patterns only**: News + counter-read (premium-bonds-change), Calendar + preview (one-month-pre-budget), or they get a dedicated post entirely. Reform paragraphs embedded in maths posts are banned except for the parenthetical one-liner that names the rule change.

#### Finding 4 — Winners end on a directive or a verdict the reader can say back

| Post | Close |
|---|---|
| maths-pension-fees | "Save this for the next time you open a pension statement." |
| premium-bonds | "Save this for whichever savings decision lands on your desk next." |
| 5-things-to-know-premium-bonds | "Everyone else is paying a few hundred quid a year for the daydream." |
| 10k-pay-rise | "Because I'd bloody love someone to offer me an extra the project currency10k and tell me I could put the whole lot into my pension." |
| maths-redundancy | "It's actively losing value in real terms." |
| retirement-by-city | "Save this. Next time the comparison is Hull versus London, ask which line." |
| school-day | "We're not behind. We're carrying something that was never costed in." |
| moderate-retirement | "The smaller number is the true one, and it is the one nobody hands you." |

Winners close on either (a) a directive save-for-X (with the X named), (b) a verdict the reader can quote back, or (c) a punchline that names what's actually happening. **No winner closes on "It depends." No winner closes on a question.** No winner closes on "everything else is noise" or abstract wisdom.

**Action.** Every post's last line before the §11b sign-off must match one of:
- A **save-for-X** directive with a specific X named (a decision, a statement, a moment).
- A **verdict** the reader can quote back ("you are paying for active management that beats the market by enough to cover its own fee. Almost all do not.").
- A **punchline** that names the structural reality ("Rumours are free. Acting on them is the most expensive tax of the lot.").
- A **recognition** close that names the reader without sentimentality ("To the parents holding it together with a shared Google Sheet and three group chats: I see you.").

Banned closes: "It depends", "Consider this", "Have thoughts?", "This is just my view", abstract wisdom, mic-drop verdicts with no action attached, "Save this" on `introduce-the-theme` (existing rule, retained).

#### Finding 5 — Winners use UK-precise arithmetic; W43 uses some round numbers

The maths-pension-fees winner shows "the project currency338,635", "the project currency280,620", "the project currency58,015" — three different exactness levels, all derived from `100000 * 1.05^25` minus fees. The premium-bonds winner shows "the project currency1,900", "the project currency2,250", "the project currency350", "the project currency460", "the project currency150", "the project currency300" — every one a specific computed figure, none a "round number for illustration."

W43 output uses precise numbers but occasionally rounds ("the project currency250,952", "the project currency14,196.46", "the project currency15,339.61" — these are precise, which is good). Where W43 differs is **which scenarios it shows** — when the producer rounds to one scenario for brevity, that's the failure mode. The retainer: **show the specific number, not the round number.**

**Action.** `## Arithmetic` block rows must show the unrounded computed value. The body shows it rounded to a sensible reader-facing figure (the project currencyX not the project currencyX.XX where cents are noise; never "about the project currencyX"). The audit script's tolerance allows 1% deviation but the **subagent self-checks the row's stated result is the actual computed result, not an "about" placeholder.**

#### Finding 6 — Winners' vocabulary is the brand-precise, not generic

| Phrase used by winners | Phrase the process tends to write |
|---|---|
| "And the quiet bit nobody puts on LinkedIn:" | "...which is interesting because..." |
| "Rumours are free. Acting on them is the most expensive tax of the lot." | "It is important to consider..." |
| "The industry's business model depends on you treating the State Pension as the background one." | "It is worth noting that advisors often..." |
| "Save this for the next time you open a pension statement." | "For more information, please consult..." |
| "Everyone else is paying a few hundred quid a year for the daydream." | "Different circumstances may apply." |
| "Is the the project currency100k tax trap fair? Of course not." | "This is a complex issue..." |
| "I'd bloody love someone to offer me an extra the project currency10k" | "It would be welcome if employers..." |
| "Because nobody ever does the subtraction." | "An additional consideration is..." |

Winners sound like one specific person. Process output sometimes sounds like a generic "thoughtful finance voice". The voice rules in §11 catch the worst offenders (no hedging, no corporate uplift) but not the second-best offender: **verbose, formal, on-message-but-unmistakably-synthetic the brand.** A scorer who can tell the difference between a the brand post and a process post without looking at the byline catches this; the rubric's "express a clear opinion" axis catches some of it.

**Action.** Subagents reading this file are reminded: the per-post voice rules in §11 are necessary but not sufficient. A post that clears §11 and reads as "thoughtful brand voice" rather than "the brand at the kitchen table" is failing. The objective-score rubric's "shows the brand's personality" line is the load-bearing voice check — it must be applied to every post, not just generic-voice posts. Process leverage point: the prompt template in §5 already names "dry British. specific. direct. warm but not soft" — subagents are also told to read the `winners/` directory before drafting, not just the post-type file.

#### Synthesised action list

1. Subagents read `content/linkedin/winners/` before drafting any Engine 1 or Engine 3 post (added to §5 prompt template).
2. The post file's `## Hook empirics` block adds a `Winner hook pattern:` field (one of patterns 1–9 above, or "n/a").
3. The post file's `## Final scores` block adds a `Winner-pattern pass: {yes/no}` field — yes means the post reads as one of the 12 winners in shape, density, and close.
4. `audit-week.py` adds a winner-density check: Engine 1 and Engine 3 posts must be ≤350 words unless the post type is `commentary-on-current-news` (the news rundown uses 380). Posts above the cap fail with `WORD COUNT OVER WINNER CAP`.
5. `audit-week.py` adds a winner-stack check: every Engine 1 and Engine 3 post must contain at least one section of 2+ paragraphs where each paragraph opens with a number (the project currencyX, X%, Xm, etc.). If no such stack is found, the post fails with `NO STACK OF NUMBER-FIRST PARAGRAPHS` — winners stack the beats.
6. Subagents are explicitly told the §3b pattern table is general advice; the winner patterns 1–9 are the house style.

#### A warning on what this isn't

These six findings are derived from 12 posts. They are **load-bearing instruction**, not rigorous statistics. The winners were picked because they were winners; the non-winners have not been benchmarked against these patterns. If a future quarter shows these patterns *not* predicting reach, **update the list, do not enforce the list.** The lesson is descriptive ("winners do this"), not yet prescriptive ("must do this"), and the post-type benchmark data in §3i is the right place to graduate a pattern into law.

**Operating rule for future state-pension weeks.** When the week's theme is the State Pension and the post references the uprating mechanism:

1. Posts that name the triple lock without a date are accurate for the 2026/27 to 2029/30 cycle. After April 2030, the lock is the double lock.
2. Posts that want to be evergreen across the change should write "the lock" (no modifier) or "the uprating rule" — both correct in both periods.
3. Posts that explicitly want to land the reform should name the change, tag Andy Burnham, and frame the post around what the reform means for the reader's forecast.
4. The reform is a §3h news event for the post-Burnham weeks that ship after the announcement and before April 2030. Per §3h, a wave is a rate, threshold, allowance or rule change to a product millions of people already hold. The double-lock reform qualifies.

**Validated figure (added W43):** "Triple lock to be replaced by double lock (highest of CPI or 2.5%) from April 2030, per Andy Burnham announcement." Confidence 0.90. Source: PM announcement; advisor-researcher work/DEL-945, DEL-575, memory-2026-10-02.

### §3i Post-type performance evidence (added 15 Oct 2026)

The 18 Jul – 15 Oct 2026 export (`AggregateAnalytics_the brand_2026-07-18_2026-10-15.xlsx`, 90 days, 1,132,232 total impressions, 10,209 total followers on 15 Oct 2026) contains enough top-50 data to retire the assumption that all 16 post types carry the same reach potential. A post type's reach ceiling is a property of the format's rules plus the subject it ships with. **The format is not the constraint. The subject is. And several formats structurally narrow the subject.**

Top-50 post performance by type (n = 50 posts, lifetime impressions in window):

| Post type | Posts | Avg reach | Best | Worst | Status |
|---|---|---|---|---|---|
| work-systems-solidarity (Engine 3) | 2 | **122,541** | 197,245 | 48,515 | working big |
| commentary-on-current-news | 8 | 44,854 | 126,439 | 2,298 | working (subject matters) |
| parenting-humour (Engine 3) | 1 | 48,515 | 48,515 | 48,515 | working big |
| lets-do-the-maths-on | 7 | 36,103 | 111,242 | 1,497 | working (subject matters) |
| listicle | 3 | 12,784 | 28,252 | 1,676 | working (subject matters) |
| ai-work-humour | 3 | 5,266 | 10,027 | 1,250 | working (subject matters) |
| good-news-story | 2 | 4,585 | 6,078 | 3,091 | borderline |
| nobody-told-me | 1 | 3,137 | 3,137 | 3,137 | insufficient data |
| customer-story | 2 | 2,580 | 3,620 | 1,539 | borderline / failing |
| 40s-mistake | 3 | 2,573 | 4,920 | 1,167 | borderline / failing |
| work-systems-solidarity (Engine 2) | 5 | 1,523 | 4,327 | 1,131 | **failing as Engine 2** (only works as Engine 3) |
| countryside-living-humour | 1 | 1,505 | 1,505 | 1,505 | insufficient data |
| something-to-do-this-weekend | 1 | 1,390 | 1,390 | 1,390 | insufficient data |
| side-door-icp | 4 | 1,414 | 2,165 | 1,151 | **failing (structural ceiling)** |
| my-mistake | 1 | 1,303 | 1,303 | 1,303 | failing (slot re-assigned 15 Oct 2026 — see schedule.md) |
| introduce-the-theme | 1 | 1,204 | 1,204 | 1,204 | **failing (trust anchor too small)** |
| founder-mentor | 0 | — | — | — | **new type, 15 Oct 2026 (no data yet)** |

**Three rules derived from this table:**

1. **Slot retirement (added 15 Oct 2026).** Any post type with a measured average below 2,500 across ≥4 posts in this export is flagged for demotion in `schedule.md`. The next schedule revision reduces these to fewer slots or replaces them with working formats. `side-door-icp`, `work-systems-solidarity` (as Engine 2), `my-mistake`, and `introduce-the-theme` meet this threshold. `40s-mistake` and `customer-story` are borderline (under 3,000 across ≥2 posts) and are flagged for monitoring — a second quarter at this level triggers the same rule.

2. **Trust-anchor threshold (added 15 Oct 2026, also in §3c).** The §3c sequencing rule assumes a trust anchor can prime the feed. It cannot if the trust anchor post itself does not reach enough ICP followers. **A trust-anchor post must reach ≥5,000 impressions to count as priming.** Measured trust-anchor posts in this export: customer-story 1,539-3,620, introduce-the-theme 1,204, good-news-story 3,091-6,078, 40s-mistake 1,167-4,920. **Most sit below 5k.** A trust anchor that fails the 5k floor must be replaced with a stronger anchor type (ai-work-humour has been measured at 4-10k and is a valid substitute) or the reach slot is moved to a different week. Do not "accept the conversion penalty" — the §3c penalty is roughly three quarters of the follower yield.

3. **work-systems-solidarity is an Engine 3 format, not an Engine 2 format (added 15 Oct 2026, also in §3c-0).** 5 posts as Engine 2 averaged 1,523. 2 posts as Engine 3 averaged 122,541. The "Engine 3 farm" framing in `schedule.md` is honest about intent but the slots are mostly producing Engine 2. The two `work-systems-solidarity` slots and the rewritten `fri-13:30 parenting-humour` slot exist to feed the Engine 3 pipeline. **If a week produces zero Engine 3 candidates, the slots revert to a working Engine 2 type** (ai-work-humour, nobody-told-me, good-news-story are the next-best measured options) — they are not "free" life-content slots.

**What this does not change.** The §3c-0 Engine 3 tests, the §3h news-wave rules, the §3e audience-breadth gate, the §3d-2 arithmetic recomputation, the §3d-3 unvalidated-claims-in-prose rule, the §3f week-README gate, and the §3g reach-quality threshold all stand. This is a slot-level update, not a process rewrite.

**What was demoted in `schedule.md` as a result (effective next week):**

- `side-door-icp` demoted from 3 slots to 1 slot (retained at `mon-13:30` — its adjacency to the `mon-11:00` trust anchor is the only slot where its life-scene register earns the place).
- `wed-08:30` and `thu-13:30` (the other two `side-door-icp` slots) reassigned to `ai-work-humour` and `nobody-told-me` respectively, both measured at 3-5k and both formats with insufficient data to demote on this cut.

The remaining 16 post types are kept. `40s-mistake` and `customer-story` get a one-quarter watch: if the next export confirms sub-3k averages, they join the demotion list in `schedule.md`. `work-systems-solidarity` stays at 2 Engine 3 farm slots with the §3c-0 conditional that they revert to a different type when no candidate emerges.

### §3k English Rick Rubin voice (added 15 Oct 2026)

the brand's voice on this channel has been "dry British, specific, direct, warm but not soft" since the brand refit (§11). The 12 winners are 60% of the way to a quieter register. The next 40% is named in this section so the subagents can match it.

**Working definition.** An English Rick Rubin the brand does five things:

1. **Stated truth over persuasion.** The maths winner `maths-pension-fees` says "Save this for the next time you open a pension statement." A Rubin the brand says "Most of the money you've saved is in a thing that gives you a number on a screen. The state pension pays out until you die. The industry's quiet trick is making the second one feel like the background." Same maths, no instruction.

2. **Observation before instruction.** Look at the thing. Name it. Sit with it. The `retirement-by-city` winner does this: "Kingston upon Hull. Average house, the project currency135,000. London. Average house, the project currency595,000. Same country. Same State Pension." Pure observation. The reader does the connecting.

3. **White space as meaning.** Short paragraphs. The line break is the breath. Three beats at three lines each beats six beats at four lines each.

4. **Recognise before recommend.** "The state pension is the only one that pays until you die." Naming what's already there. Not telling the reader to switch.

5. **Trust the reader.** Don't spell out what to do. The reader sees the number, the reader acts. Or doesn't. Either way the post is complete.

**What this changes in §3j finding 4.** The close taxonomy stays — directive / verdict / punchline / recognition. The default shifts away from directive toward recognition and quiet verdict. The directive is still valid for saves-objective posts where the channel's growth model depends on the save pull. The subagent picks:

- **saves objective** (`lets-do-the-maths-on`, `listicle`, `nobody-told-me`): directive is fine, especially when the next-step names a specific tool or moment.
- **profile-views objective** (`work-systems-solidarity` as Engine 2, `customer-story`, `side-door-icp`): lean recognition, named truth, or quiet verdict.
- **comments objective** (`work-systems-solidarity` as Engine 3, `parenting-humour`): lean recognition. The close names the reader.

**The "of course not" register is already Rubin's.** "Is the the project currency100k tax trap fair? Of course not." Stated truth, no apology. Keep it.

**Voice warm-up.** Read three of the existing winners before drafting any post in this register: `school-day`, `retirement-by-city`, `moderate-retirement`. They are already mostly this register. The subagent's job is to extend that pattern across the other post types, not invent a new voice. State the truth. Sit with it. The next line is its own paragraph.

**The risk to flag (§3g conversion model).** Stripping the directive close will likely reduce save-rate. Maths and system-grievance posts will probably survive — Rubin's observational register is itself a shareable artefact. Listicle and customer-story will suffer most. The two-to-three-month test: if a Rubin-voiced maths post underperforms the same maths in directive close by 30%+ on saves, the channel trades a percentage of reach for a higher-class voice. Decide then whether the trade is worth it.

**Tested wins in the winners directory.** `school-day` (42,969 imps), `retirement-by-city`, `moderate-retirement`, and `premium-bonds` already read mostly in this register. They are the high-water mark. New posts that match the density and observation-then-verdict shape of these are writing in Rubin's voice. New posts that are denser, more connectives, more imperatives, are writing in the American-marketing register the channel is moving away from.

## 4. Goal

Set one OpenCode goal with this exact text:

> Produce 20 v2 LinkedIn posts for the THEME week, each meeting the shipping bar on both the scroll-stopper and objective axes, scores recorded as measured, max 10 rounds per post, all numbers validated in-loop.

**Set it with the goal tool, not by writing it into a file.** `set_goal` returns a goal ID and a `planRevision`; both are needed for every later call.

```
set_goal({ objective: "<the text above>" })
```

Then persist the phase/task plan, because the goal is only as good as its checkpoints:

```
update_goal_plan({
  goal_id: "<id from set_goal>",
  expected_revision: <planRevision from set_goal>,
  plan: {
    summary: "...",
    completionCriteria: [ ... ],
    phases: [
      { id: "preflight",  objective: "...", status: "in_progress", tasks: [ ... ] },
      { id: "drafting",  objective: "...", status: "pending",     tasks: [ ... ] },
      { id: "audit",     objective: "...", status: "pending",     tasks: [ ... ] },
      { id: "delivery",  objective: "...", status: "pending",     tasks: [ ... ] }
    ]
  }
})
```

`update_goal_plan` is optimistic-concurrency checked: `expected_revision` must be the `planRevision` you last saw, or the call is rejected. Read it back with `get_goal({ view: "summary" })` when you are unsure.

**Track checkpoints** by marking the matching task complete with `plan_ops` as the run progresses. Do not batch these to the end — the goal's checkpoint history is the audit trail of the run:

```
update_goal_plan({
  goal_id: "<id>",
  expected_revision: <current planRevision>,
  reason: "<why this checkpoint>",
  plan_ops: [{ op: "set_task", task_id: "<task id>", status: "completed", evidence: "<what was observed>" }]
})
```

The four checkpoints the plan must carry:

- pre-flight done (THEME_FRAME + slot grid in week README)
- 20 subagents dispatched
- all 20 posts meet the shipping bar OR flagged with best-version scores
- week README complete

**Close the goal only on evidence.** `update_goal({ status: "complete", evidence: "..." })` requires concrete evidence — the score table, the audit exit code, the week folder path. Use `status: "unmet"` with a blocker instead if the run genuinely cannot finish; do not close a goal you did not verify (a report may not name a durable artifact it did not produce).

## 5. Subagent dispatch

Dispatch 20 parallel subagents — one per slot — with the `subagent` tool, `agent: "general"`, `background: true`. Each subagent drafts, iterates, validates, and writes one file end-to-end. The orchestrator does not draft.

**Why `general` and not `explore`.** `explore` is the read-only codebase-survey agent. It cannot write the post file. `general` is the executing agent, and it takes the same tools the orchestrator has.

**Why `background: true`.** Twenty sequential foreground dispatches would serialise the whole week. Background dispatch returns immediately with a `sessionID` for each slot, and the orchestrator is notified as each finishes. This is the parallelism the process depends on.

```
for each slot in the week grid:
    subagent({
      agent: "general",
      description: "<slot_id> <post_type>",
      background: true,
      prompt: "<the prompt template below, with the slot's values substituted>"
    })
```

**Record every returned `sessionID`.** The correction rounds (§5 pre-merge pass) go back to the *same* subagent session, not to a fresh one. A fresh session has forgotten the draft, the rounds, and the panel feedback; the whole point of a correction round is that the agent that wrote the post fixes it. The `subagent` tool's `sessionID` parameter resumes a prior conversation.

```
subagent({
  agent: "general",
  description: "<slot_id> correction",
  sessionID: "<the sessionID from the original dispatch>",
  prompt: "<the failing finding, the exact failing sentence, and the required distinction>"
})
```

**Do not use the `execute` tool for dispatching.** `execute` is the code-mode runtime for composing tool calls — it cannot spawn a subagent session that outlives the call. `subagent` is the dispatcher. Use `execute` for the orchestrator's own batched calls (for example, running the audit and reading several week files in one pass).

**One dispatch per slot. Keep a dispatch ledger.** A slot dispatched twice has two agents writing the same file, and the second write silently overwrites the first. On the first live run of this process (W46, 5 Nov 2026) the `tue-08:30` slot was dispatched twice: the first agent was slow, not failed, and the orchestrator read "file not there yet" as "the agent died" and re-dispatched. Both agents finished, both wrote, and the second one's file won. The overwriting agent noticed, investigated the peer's file, decided its own version was better and overwrote it — a reasonable judgement, made without a mandate, on a file the score table had not yet consumed.

The failure is invisible in the output. Both agents report SHIP at 95/95. The file is valid. What is lost is the first agent's work and, more importantly, the orchestrator's ability to tell that two agents ever touched the slot.

The rules:

- **One dispatch per slot per run.** Keep a table of slot → sessionID as you dispatch. If a slot is missing its file, that is not evidence the agent failed.
- **Wait for the notification.** A background subagent reports when it finishes. Do not poll its output file to infer liveness, and do not re-dispatch because a file has not appeared yet.
- **Distinguish the two failure modes.** A subagent that returns `state: error` is dead and the slot needs a re-dispatch. A subagent that is still running is alive and the slot must be left alone. Rate-limit errors are the first; a slow agent is the second, and they look identical from the filesystem.
- **If a duplicate does happen, say so.** The overwriting agent should check whether the target file already existed, and if it did, either leave it alone or record the overwrite in the file. Silent replacement of a peer's work is the same defect class as the shared-copy write hazard: the loss is real and the log says nothing.

**Prompt template per subagent** (tight — subagents read create-week.md for the loop, and the figures index for validated data):

```
Draft one v2 LinkedIn post for the brand.

You are working in a git worktree. Write ONLY to post_output_path. Do not
commit, do not switch branches, do not touch any other file.

INPUTS:
- slot_id: {slot_id}
- post_type: {post_type}
- post_type_file: {absolute path}
- theme_angle: {angle}
- theme: {THEME}
- week_folder: {absolute path}
- post_output_path: {week_folder}/{slot_id}.md

READ FIRST:
- {post_type_file} — full rules for this post type
- {post_types_dir}/_storytelling.md — REQUIRED if this post type has a "Storytelling craft" section. Narrative craft: scene versus summary, naming the turn, cutting the setup, ending on the reader.
- {week_folder}/validated-figures.md — pre-built index of figures you can cite
- {week_folder}/README.md — week frame, slot grid, pre-flight notes
- {absolute path to create-week.md} — full instruction file (loop contract, validator lookup, output format, **§3j winner patterns**)
- IF slot is Engine 1 or Engine 3: read at least 3 of the 12 posts in `content/linkedin/winners/` to internalise the winner hook pattern, body rhythm, and close. Match that density.

VOICE (the brand):
- UK English always.
- No em dashes. No US spellings. No bullet lists. No "the brand" in body. No hedging.
- Kids are she / her / daughter — the brand has a daughter.
- No emoji as punctuation. Deliberate and sparing, or none.
- Dry British. Specific. Direct. Warm but not soft.
- Every post must show the brand's personality and take a clear, specific position. Neutral explainers, generic observations, and fact-only summaries fail the voice requirement.
- Life-content slots (countryside-living-humour, ai-work-humour, shitpost-based-on-kids, parenting-humour): NO finance figures. Write "No UK financial figures used." in the validated figures table.
- **Winner-density requirement (Engine 1 and Engine 3 only):** ≤350 words unless `commentary-on-current-news` (which can run to 380 for the rundown pattern). Stack 2–4 specific beats before any pivot, with each beat opening on a number or sharp contrast. No reform paragraphs between maths beats. Close on a directive, verdict, or recognition — never on "It depends", a question, or abstract wisdom.

VALIDATED FIGURES: read validated-figures.md. If a figure is in the index, use it (cite in post). If it is NOT in the index, REMOVE the figure from the post and re-loop. Do not dispatch your own validator.

THE SHIPPING BAR (read this before you start the loop):
The post ships when the panel finds NO REMAINING DEFECT worth fixing on either
axis. That is: the panel returns no fixes it would actually apply, or only
stylistic preferences rather than defects. The score at that point is whatever
it is, and you record it as-is.

Do NOT treat 95 as a target and do NOT keep rewriting until the number gets
there. The score is a MEASUREMENT, not a goal. If your rewrite makes the post
worse, the panel should say so and the score should fall. A post that ships at
88 because the bar was met at 88 is a genuine 88 and it is recorded as 88.

The old rule was "both axes >= 95", and it is why the channel's weekly scores
all landed on 95 or 96: the loop was climbing to a target, so the score stopped
discriminating between posts. The bar replaces it. See create-week.md section 6,
"The shipping bar".

ARITHMETIC BLOCK (Engine 1 and Engine 3 posts, and any post with derived numbers):
The `## Arithmetic` block's Expression cell contains ONLY digits and the operators
+ - x / ( ). No units, no percent signs, no words, no clock times, no x or /
characters, no notes. The audit recomputes these rows through a restricted AST
walker that accepts numeric literals and arithmetic operators and nothing else.
"50 basis points / 100" does not parse; write "50 / 100". "4:30 - 3:00" does not
parse; write "4.5 - 3.0" and say in the Claim column that these are clock times.
"carried from row 2" does not parse; write the actual expression. Move every unit
and note into the Claim column or the prose under the table. The Result column may
carry units. See create-week.md section 8 for the full notation table.

RETURN (final summary):
- Final scroll-stopper score (1-100)
- Final objective score (1-100)
- Winner-pattern pass (yes/no): did the post clear the §3j winner patterns (one of hooks 1–9, stack-and-pivot body, matching close)?
- Hook pattern chosen (one of patterns 1–9 in §3j, or "n/a" for non-Engine-1 types)
- Rounds taken
- Status: SHIP or NEEDS_MANUAL_REVIEW
- List of validated figures cited

Write only to post_output_path.
```

The orchestrator waits for all 20 subagents to finish. If any subagent fails (error, OOM, exceeds 10 rounds without meeting the shipping bar), record the failure in the week README and continue with the rest. A failed slot is not a reason to abandon the run; it is a row in "Posts below threshold".

**Pre-merge validation pass** (new in Week 32+). Before locking the score table in §9, the orchestrator MUST run `content/linkedin/scripts/audit-week.py {week_folder}` and dispatch one correction round per slot the script flags. The audit covers: structural completeness, formatting violations (the brand name in body, em dash, bullets, US spellings, hedging), legal-language violations (no conflating coaching/guidance/regulated advice; no false universal claims; no unsupported Targeted Support universal claims), figure references against the validated-figures index, source-confidence floor per §3d, duplicate hook detection (jaccard ≥ 0.55), and the hook-empiric scan (event verb in first two lines; number present for Engine 1 maths slots; specific reader situation present for side-door-ICP slots).

**Added Aug 2026, now automated in the script:**

1. **Arithmetic recomputation (§3d-2).** Every row of every Engine 1 post's `## Arithmetic` block is parsed and recomputed. Expressions are evaluated through a restricted AST walker (numeric literals and arithmetic operators only, never `eval`), with a 1% tolerance so sensible rounding passes and the live "the project currency20,000 relief on the project currency30,000 at 40%" error does not.
2. **Audience breadth (§3e).** Every slot must carry an `## Audience breadth` block; Engine 1 and Engine 3 slots must read "millions".
3. **Week structure (§3c-2, §3c-0, §3h).** Golden slot is Engine 1 or 3; at most one Engine 3, in the golden slot, from an allowed type. Protected slots and the staggering rule are now **conditional on a declared news wave**: the script reads the week README's `News wave check` block, and when it answers "yes" it permits same-subject Engine 1 posts in the protected slots and on the same peak day, while capping the wave at three days. When no wave is declared, the old behaviour applies unchanged. The `commentary-on-current-news` ban on the golden slot was removed 29 Aug 2026.

**Still manual:** sign-off consistency (§11b). All 20 posts must carry the approved sign-off verbatim. Automating it needs an approved-block field in the week README to compare against, which does not exist yet. The orchestrator does not draft posts itself; it dispatches the corrections to the same subagent session (§5, the `sessionID` pattern) with the exact failing sentence and required distinction. The script returns exit code 0 when the audit is clean and exit code 1 when findings are present; the orchestrator must not proceed to merge while exit code is 1.

### The independent second opinion (added 5 Nov 2026, optional)

`node scripts/jev-review-week.js {week_folder}` runs an **optional** independent read on the gate, using Jev (TypeSafe's System One decision model) rather than an LLM panel. It scores each post against the same `content-quality.md` rubric the panel uses, as four `Score` questions bundled into one request per post, and reports Jev's own ranking of the week.

**It is advisory. It does not gate anything, and it does not override the panel.** The panel plus the shipping bar decide what ships. What Jev adds is a second instrument with a different failure mode: the panel is a self-assessment by the model that wrote the post, and Jev is not.

**Read the two numbers as two different instruments, never as one scale.** Before the ratchet was removed (§6), the panel's gate score spanned about **one point** across a whole week — 110 of 182 posts scored 95 and 63 scored 96 — so it could not correlate with anything. Jev's span about **15 points**. A raw difference between them measures the calibration difference between two instruments, not any given post. The comparable quantity is the **rank correlation**: if the two agree on which posts are strong, that agreement is meaningful; if they disagree about the ordering, that is worth a human's attention.

**A correlation near zero against a flat panel is a finding about the panel, not about the posts.** A panel whose scores barely vary cannot correlate with anything. After the ratchet fix the panel spreads, so a near-zero correlation becomes meaningful — it would say the two instruments genuinely disagree about the ordering.

**Two limits, stated plainly.** Neither instrument has been shown to predict reach. The panel's relationship to performance is currently **unknown**: of 181 panel-scored posts, only 6 have ever appeared in a top-50 analytics export, and none has exceeded 8,424 impressions, while unscored posts have reached 197,245. Jev's scores are a second opinion about craft, not a reach prediction. The week-level test that would settle it is in §9, "Score table": join the week's scores to the next export's impressions and check whether the spread predicts the spread.

**It needs a key.** `TYPESAFE_API_KEY` from https://console.typesafe.ai/keys, in `server/.env`. The script refuses to run without it, and `--dry-run` shows the requests it would send without calling the API. It is never written to disk and never appears in a logged payload.

**Where it is genuinely useful:** the per-axis breakdown. `value_density` consistently returns the lowest confidence and the widest spread, which says the panel's value-density judgment is the least settled of the four axes, and points at where to spend a rewrite.

## 6. Per-post loop (dual expert-panel)

For one post. Each round runs two expert-panel passes — one focused on the scroll-stopper, one on the objective. Both axes are independent measurements.

```
current = first draft of the post

for round in 1..10:
    run_a = expert_panel(
        artifact  = current,
        brief     = "Score scroll-stopper only. Read the post-type file's hook section and check the first 1-2 lines against the type's hook patterns. Return 1-100 and top 3 fixes.",
        rubric    = experts/linkedin.md + scoring-rubrics/content-quality.md,
        humanizer = weighted 1.5x
    )
    run_b = expert_panel(
        artifact  = current,
        brief     = "Score OBJECTIVE only. The post type declares one objective: follows / saves / shares / comments / profile views. Score whether the post's mechanics (hook → body → close → format) actually deliver that objective for the ICP. Return 1-100 and top 3 fixes.",
        rubric    = scoring-rubrics/content-quality.md,
        objective = from post_type file
    )

    append round to iteration log:
        "R{round} | scroll-stopper: {run_a.score} | objective: {run_b.score}"
        "  scroll-stopper fixes: {run_a.fixes}"
        "  objective fixes: {run_b.fixes}"

    if SHIP_BAR is met by run_a and run_b:      # see "The shipping bar" below
        mark SHIP, write final scores, break

    current = apply_fixes(current, run_a.fixes + run_b.fixes)

if loop exhausted without the bar:
    keep best version (highest min of the two axes across rounds)
    mark NEEDS_MANUAL_REVIEW in the post file
    record in week README "Posts below threshold"
```

### The shipping bar (changed 5 Nov 2026 — this is the important fix)

**The score must measure. The bar must decide.** These are two different things and they used to be the same number, which is why the gate had no resolution.

**What the gate was doing.** Measured across 181 shipped posts in 12 weeks, the panel's gate score was **95 in 110 posts and 96 in 63**. The within-week spread was 0 to 2 points. The 95/95 gate passed almost everything and ranked nothing.

**Why.** The iteration logs show the loop is a one-way ratchet:

| Round | posts | mean | spread |
|---|---|---|---|
| R1 | 172 | 90.2 | **31 points** |
| R2 | 138 | 92.6 | 12 |
| R3 | 96 | 94.1 | 8 |
| R5 | 33 | 95.0 | 4 |
| R8 | 2 | 95.0 | **0** |

Round-to-round changes on the lower axis: **285 up, 3 down**, net +2.67 points per round. Of 112 posts that started below 95, **108 (96%) reached 95+**.

The panel's *first* judgement discriminates — the R1 range is 65 to 97. The loop's job of lifting weak posts to 95 is precisely what destroys the spread. **The gate and the compression were the same mechanism.** The panel was not measuring; it was climbing toward a target, and the target was the score.

**What changed.** The two are now separate:

1. **The score is a measurement and may land anywhere.** The panel scores the post as it judges it. The score is not nudged toward 95 and is not treated as a target to reach.
2. **The shipping bar is a separate, explicit criterion**, evaluated on the same two axes, and it is stated in the prompt rather than implied by a number.
3. **The loop stops on the bar, and the score that stopped it is recorded as-is.** A post that ships at 88 because the bar was met at 88 is a genuine 88. It is not 95 in disguise.

**The bar, stated plainly:**

> The post ships when the panel finds **no remaining defect worth fixing on either axis**. That is: the panel returns no fixes it would apply, or only fixes that are stylistic preferences rather than defects. The score at that point is whatever it is.

This replaces "score ≥ 95 on both axes" with a defect test, and it is the defect test that the panel was always good at — the fixes list. A panel that says "the hook is generic and the close is a shrug" has told you the post is not ready, whatever number it attached. A panel that says "nothing here needs changing" has told you it is ready, whatever number it attached.

**What this does and does not fix.**

- **It restores resolution.** The score will spread, because it is no longer being pulled to a target. A week will show which posts were strong and which were adequate.
- **It does not make the score predictive.** See the caveat below. Do not treat the spread as a quality prediction until it has been checked against real performance.

**The caveat, stated plainly, because it is the uncomfortable part.** The panel's relationship to real performance is currently **unknown, not merely weak**. Of 181 panel-scored posts, only **6 have ever appeared in a top-50 analytics export**, because the export's top performers mostly predate the v2 process. Comparing the two groups:

| | posts in any top-50 export | median impressions | max |
|---|---|---|---|
| panel-scored | 6 | 3,378 | **8,424** |
| not panel-scored | 105 | 2,611 | **197,245** |

The medians are comparable. The maxima are not: **no panel-scored post has ever exceeded 8,424 impressions.** The channel's biggest post of the quarter, at 197,245, was never panel-scored at all.

So the honest position is: the v2 panel has never been validated against performance, and on the narrow evidence available it does not look better than the unscored population it overlaps. **This is a reason to run the measurement, not a reason to trust either number.** The next weeks' export will be the first real test, and the week's post-level impressions should be recorded so it can be run.

**What to record so the test can happen.** In the week README's score table, the post's score and the bar outcome. When the next export lands, join the week's posts to their impressions and check whether the score spread predicts the reach spread. Until that check exists, the score is a craft signal and nothing more.

**The 5k trust-anchor threshold (§3i) and the ≥20k golden-slot target (§3c-2) are unaffected.** Those are reach thresholds measured against real analytics, not panel scores, and they remain the numbers that matter for performance.

**The `>=95` in the Definition of Done (§10) is changed accordingly.** A post ships on the bar, and its score is recorded honestly. The audit script checks that every post has a score and a bar outcome; it does not check that the score is 95, because that was the bug.

Notes:

- Include in the panel 5 time poor professionals who are also financially anxious.
- Include in the panel 5 top-tier social strategist who has written hooks for accounts with millions of followers
- Two expert-panel runs per round are independent. A post scoring 95 scroll-stopper / 80 objective is NOT shipped.
- Each run reads the post-type file fresh — re-checks against type-specific rules every round.
- `apply_fixes` combines fixes from both runs; the subagent decides ordering.
- Iteration count is recorded per post. Cap is hard at 10.
- Expert-panel skill lives at `.agents/skills/content-ops/`. Use the experts/linkedin.md panel and scoring-rubrics/content-quality.md rubric as defaults.
- **The score may fall.** If a rewrite makes the post worse, the panel should say so and the score should drop. A loop that cannot move a score down is not measuring. The bar is what decides shipping, not the direction of travel.

**The panel skill's own thresholds are overridden here, deliberately.** The `content-ops` skill is registered under the name `expert-panel` (its frontmatter `name:` is `expert-panel`, its directory is `content-ops`) and it targets **90+/100 across all experts, max 3 rounds**. This process targets **95+ on each of two independent axes, max 10 rounds**. The v2 numbers win. The panel supplies the *method* — assemble 7–10 experts, weight the humanizer at 1.5x, score brutally honestly, iterate until the gate is met — not its thresholds. Do not stop at 90, and do not stop after 3 rounds. The 10-round cap is on the *post* loop (both axes together), not on each panel run.

**Why the two-axis split exists.** The `expert-panel` skill scores one artifact once, on one rubric, producing one aggregate. v2 needs two *independent* scores on the same artifact — scroll-stopper and objective — because a post can be genuinely excellent at one and genuinely failing at the other, and a single aggregate hides that. A 95/80 post is not shipped, so the aggregate would have to be 87.5 and the loop would keep iterating. Run the two passes separately, keep them separately, and record both in the iteration log.

## 7. Validated figures: index lookup (no per-subagent dispatch)

The orchestrator pre-builds a validated figures index in pre-flight (§3) at `week-WW/validated-figures.md`. Subagents read this index instead of dispatching their own validator subagents.

**Why this changed (v1 → v2 of this file).** In v1 each subagent dispatched its own validator subagent for every figure. With 20 subagents × up to 3 figures per post, that was up to 60 validator runs per week. The orchestrator's pre-flight builds the index once. Subagents do a single file read.

**Lookup rule.** Subagent reads `week-WW/validated-figures.md`. If the figure is in the index at confidence ≥0.8, use it. Cite in the post's "Validated figures" table.

**On miss (figure not in index).** Remove the figure from the post. Re-loop the post body without it. Do NOT dispatch a new validator subagent.

**Adding new figures mid-week is not the subagent's job.** If a figure genuinely should be in the index but isn't, that's a pre-flight gap to fix in next week's orchestrator run. Subagents do not patch the index.

## 8. Post file format

One file per slot. Path: `week-WW/{slot_id}.md`.

The post text itself sits in a single copy-paste block at the top. Metadata below it.

```markdown
# {Day} {Time} — {Post Type}
**Slot:** {slot_id}
**Engine:** {1-numbers | 2-trust | 3-solidarity}   # 3 = golden slot only, see §3c-0
**Theme angle:** {angle}
**Objective (from post-type file):** {follows | saves | shares | comments | profile views}

## Post (copy-paste ready)

{hook — first 1-2 lines, verbatim}

{body lines, verbatim}

{close — closing line(s), verbatim}

## Format / assets
{plain text | first-comment pin | photo (scene only, no stock) | etc.}

## Hook empirics (new in Week 32+)
- Hook pattern: {one of the eight, or kid-quote for shitpost-based-on-kids}
- Event verb in first two lines: {yes/no}
- Number present in hook: {yes/no}        # mandatory yes for Engine 1 maths
- Specific reader situation: {yes/no}    # mandatory yes for side-door-icp
- Reads closest to top-engagement post slug: {best guess from analytics export or "n/a"}
- Differs by: {one line or "n/a"}

## Audience breadth (new Aug 2026, per §3e)
- Population the first two lines describe: {plain words}
- Order of magnitude: {millions | hundreds of thousands | tens of thousands | niche}
- Engine 1 slots must be "millions". If not, the slot should have been re-assigned at pre-flight.
- Comparable post from the export: {slug} at {N} impressions

## Arithmetic (new Aug 2026, mandatory for Engine 1, per §3d-2)

Every number the post derives, as a reproducible expression. Not sourced figures — those go in the table below.

| Claim in post | Expression | Result | Rate/term stated in body? |
|---|---|---|---|
| {"40% relief on a the project currency30,000 contribution"} | {0.40 * 30000} | {the project currency12,000} | {yes} |

If the post derives no numbers: write "No derived arithmetic."

**The Expression cell notation rule (added 5 Nov 2026, per W46).** The Expression cell contains **only digits and the operators `+ - x / ( )`**. No units, no percent signs, no words, no clock times, no `×` or `÷` characters, and no notes. Everything else goes in the Claim column or the prose under the table.

The reason is that `audit-week.py` recomputes these rows through a restricted AST walker that accepts numeric literals and arithmetic operators and nothing else. It cannot parse:

| Written | Why it fails | Write it as |
|---|---|---|
| `50 basis points / 100` | unit words | `50 / 100` |
| `4.00% - 3.75%` | percent signs | `4.00 - 3.75` |
| `4:30 - 3:00` | colons are not a numeric literal | `4.5 - 3.0` (clock hours as decimals) |
| `6 weeks x 5 weekdays` | unit words | `6 * 5` |
| `carried from row 2` | it is prose | the actual expression, `30 * 90` |
| `30 weekdays x 90 minutes / 60` | unit words | `30 * 90 / 60` |

The Result column may carry units ("90 minutes", "the project currency12,000"). Only the Expression cell is restricted.

Three W46 slots failed the §3d-2 check with arithmetic that was entirely correct and written in a form a human reads. The reasoning was right; the notation was not, and a checker that produces false negatives on correct work is a cost, not a safety. If a future week hits this repeatedly, the better fix is to teach the audit's normaliser about units and clock times, not to keep asking subagents to write worse arithmetic.

## Validated figures

| Figure | Claim | Source | Confidence | Validated by | Date |
|---|---|---|---|---|---|
| {the project currencyX} | {claim} | {agency + doc} | {0.85} | {index ref} | {YYYY-MM-DD} |

If no figures used: write "No UK financial figures used."

## Iteration log

R1 | scroll-stopper: {score} | objective: {score}
  scroll-stopper fixes: {fixes}
  objective fixes: {fixes}
R2 | ...
...
SHIP at R{N} | scroll-stopper: {final} | objective: {final}

Or, if exhausted without meeting the shipping bar:
BEST after 10 rounds | scroll-stopper: {best} | objective: {best}
NEEDS_MANUAL_REVIEW — {one-line reason}

## Final scores
- Scroll-stopper: {X}/100
- Objective: {X}/100
- Shipping bar: {met | not met} — {one line: what the panel still wanted fixed, or "no remaining defects"}
```

**The score is recorded as measured.** A post that met the bar at 88 records 88. The score is not adjusted, floored, or nudged. See §6, "The shipping bar".

## 9. Week README format

Path: `week-WW/README.md`.

```markdown
# Week {WW} — {THEME}

## Frame
{THEME_FRAME — the one-sentence angle proposed in pre-flight}

## Analytics baseline
Trailing 28-day impressions: {X}
Median post reach: {X}
Posts above 20k impressions in trailing 28 days: {N}   # target >= 2; below that, see §3e
Trailing 28-day new followers: {X}   (baseline is ~4/day independent of posting)
Trailing 28-day excess followers per 1k impressions: {Z}   # target >= 1.0; below that, see §3g
Trailing 28-day ER: {Y}%        # logged only, gates nothing (see §3)
Shipping bar: the panel finds no remaining defect on either axis. The score is recorded as measured, never moved by ER and never moved by anything else. See §6, "The shipping bar".

## News wave check (per §3h)
**Qualifying UK news event live this week?** {yes/no + what}
**If yes:** theme displaced? {yes/no}   wave shape: {N posts across N days}   anchor 2-4 days ahead? {yes/no}

## Golden slot (per §3c-2)
**Tuesday 11:00 subject:** {the one thing this week is actually betting on}
**Named holder count (per §3e):** {the product/threshold millions already hold, + how many}
**Trust anchor:** previous week Friday 11:00, {shipped? yes/no}, gap 4 days
**Same-theme neighbours (per §3h):** {life-only, or the wave posts occupying tue-13:30 / tue-16:30 / wed-08:30}
**Target:** 20k impressions AND >= 1.0 excess followers per 1k for the week. Record both next week.

## Founder/business Engine 2 slots (per §3g)
Minimum two per week. {slot} — {angle}; {slot} — {angle}

## Sequencing map (per §3c — blocking)

| Engine 1 slot | Trust anchor slot | Gap (days) | Passes 2-4d gate? |
|---|---|---|---|
| tue-11:00 (golden) | prev-week fri-11:00 | 4 | {yes/no} |
| wed-11:00 | mon-11:00 | 2 | {yes/no} |
| {slot} | {slot} | {N} | {yes/no} |

Any "no" is a blocking pre-flight failure. Re-sequence before dispatch.

## Slot grid

| Slot | Day | Time | Post type | Engine | Theme angle (one fee + reader situation) | Audience (§3e) |
|---|---|---|---|---|---|---|
| mon-08:30 | Monday | 08:30 | countryside living humour | 2 | {angle} | {population + magnitude} |
| ... | ... | ... | ... | ... | ... | ... |

## Score table

The score is recorded as measured. A post that met the shipping bar at 88 records 88. Do not adjust it toward a target. See §6, "The shipping bar".

| Slot | Post type | Engine | Scroll-stopper | Objective | Bar | Iterations | Status |
|---|---|---|---|---|---|---|---|
| mon-08:30 | countryside living humour | 2 | {X} | {X} | met | {N} | SHIP / NEEDS_MANUAL_REVIEW |
| ... | ... | ... | ... | ... | ... | ... | ... |

**Read the spread.** If every post in this table scored within a point of every other, the scores have been flattened and the table cannot tell you which post was strongest. `audit-week.py` fails the week in that case. The spread is the measurement working; a table of twenty 95s is the measurement broken.

**This table is the dataset that validates the panel.** When the next analytics export lands, join each slot's post to its impressions and check whether the score spread predicts the reach spread. Until that check has been run, the score is a craft signal and nothing more. The check is worth doing deliberately, because of what it found the first time: of 181 panel-scored posts, only 6 have ever appeared in a top-50 export, and none of them has exceeded 8,424 impressions, while unscored posts have reached 197,245.

## Posts below threshold
{For each post that did not meet the shipping bar within 10 rounds:}
- **{slot_id}** — {one-line reason} — best scores: scroll-stopper {X}, objective {X}

## Theme angle gaps
{Any slot from the grid that had no credible angle, flagged in pre-flight.}

## Pre-merge validation pass (new in Week 32+)
For each slot the audit script flagged, name the slot, the failure category, and the dispatched correction round (or the orchestrator's manual override rationale). Reference `content/linkedin/scripts/audit-week.py {week_folder}` output.

## Notes for the human
{Free-form. Sequencing thoughts. Which posts to draft visuals for. Which to A/B test. Engine 1 reach driver identified. Trust anchors identified. Mid-week hook contrast notes per §LESSONS-7.}
```

## 10. Definition of Done

The week is done when ALL of the following are true:

- [ ] `content/linkedin/weeks/week-WW/` exists
- [ ] 20 post `.md` files exist, one per slot in `schedule.md`
- [ ] Each post has: copy-paste post block, format notes, validated figures table, iteration log, final scores
- [ ] Every post's shipping bar is met on both axes (or marked NEEDS_MANUAL_REVIEW with honest best scores). The score is recorded as measured and is NOT required to be 95 — see §6, "The shipping bar"
- [ ] Every UK figure in every post has a "Validated figures" entry with confidence ≥0.8
- [ ] No figure with confidence <0.8 appears in any post body
- [ ] Every Engine 1 post has an `## Arithmetic` block and every row recomputes independently (§3d-2)
- [ ] Every Engine 1 slot's audience breadth reads "millions" (§3e)
- [ ] Every Engine 1 slot has a trust anchor 2–4 days earlier, recorded in the README sequencing map (§3c)
- [ ] Golden slot (tue-11:00) is Engine 1 or 3 and addresses millions via a named holder count (§3c-2, §3e)
- [ ] At least two Engine 2 slots are founder or business-operations content, not personal-finance trust content (§3g)
- [ ] A qualifying news event, if live, has displaced the theme and is running as a 3-day wave with an anchor 2-4 days ahead of it (§3h)
- [ ] Every post closes with something the reader can do or say back, and no post closes on a mic-drop (§11b)
- [ ] All 20 posts carry the approved sign-off block verbatim (§11b)
- [ ] No post body contains "the brand"
- [ ] No post body contains em dashes (`—`), bullet lists, or US spellings (favor/recognize/organize/color/behavior/ize)
- [ ] No post body contains hedging ("this is not financial advice", "may not", "could potentially")
- [ ] Every post expresses a clear opinion and contains personality recognisably specific to the brand
- [ ] No post body references a day of the week that does not match the publication day
- [ ] Week README exists with frame, slot grid, score table, and (if applicable) "Posts below threshold" + "Theme angle gaps"
- [ ] 5 day documents exist in `week-WW/days/` (`01-monday.md`, `02-tuesday.md`, `03-wednesday.md`, `04-thursday.md`, `05-friday.md`), one per weekday
- [ ] All 20 slots have been posted to the agent-work Discord channel via `post-to-discord.mjs --week week-WW` (§13) **only after explicit human confirmation**; orchestrator has recorded the sent/failed/skipped counts in the build comment
- [ ] Orchestrator goal marked complete

**Process gate (added 15 Oct 2026).** This file is a living process. The orchestrator's run is not complete until any new lessons that emerged in the build are recorded in `create-week.md` (or `LESSONS.md` for cross-week process lessons). Concretely:

- A **type-level** lesson (e.g. "countryside 'this morning' hooks at 8:30 are a problem" — W43 finding) goes to both the relevant `post-types/<kebab>.md` AND to `create-week.md` §3b anti-patterns.
- A **process-level** lesson (e.g. "LIFE_SLOTS should be type-based, not slot-based" — W43 audit-script finding) goes to `create-week.md` and triggers a follow-up PR.
- A **subject-level** lesson (e.g. "triple lock → double lock from April 2030" — W43 finding) goes to `create-week.md` §3c-3 (or the relevant sub-section) AND to `week-XX/validated-figures.md` for the next state-pension week.
- A **cross-week** lesson (e.g. "Engine 3 candidate at fri-13:30 cleared all four tests but was downgraded due to placement rule" — W43 finding) goes to `LESSONS.md`.

The orchestrator does not mark the goal complete until at least one of these has been written. "I will update later" is not acceptable; the run is the place to capture the lesson while the evidence is fresh.

**Where the W46 lessons went.** The Week 46 run (Bank Rate 4%, 5 Nov 2026) produced six lessons, recorded in full in `LESSONS.md`. The two that change this file's own instructions are:

- **§5 now forbids dispatching a slot twice**, and tells the orchestrator to wait for a background subagent's notification rather than inferring liveness from the filesystem. Two slots were dispatched twice in W46 because a slow agent was mistaken for a dead one, and the second write silently replaced the first. The failure is invisible in the output: both agents report SHIP and the file is valid.
- **The `## Arithmetic` Expression cell has a notation rule.** The audit's restricted AST walker accepts numeric literals and `+ - x / ( )` only. It cannot read a unit, a clock time, a note, a `×` or a `÷`. Three W46 slots failed the §3d-2 check with arithmetic that was entirely correct and written in a form a human reads. The dispatch prompt now says: an Expression cell contains only digits and `+ - x / ( )`, with every unit, clock time and note moved into the Claim column.

**One thing W46 showed that this file does not yet gate.** The distinct-angle rule is currently enforced by the drafting subagents reading each other's output, not by the audit. Three angle defects got through in W46 and were caught only by the subagents: a duplicate hook pair at jaccard 0.69, a beat reused across four sibling slots, and a factual error in a sentence the audit does not parse. `audit-week.py` checks structure, notation, confidence floors and arithmetic. It does not check whether a sentence is true or whether two slots are saying the same thing. A post-dispatch distinctness pass over all 20 slots is the durable fix and is not built yet. Until it is, the distinct-angle rule depends on subagents drafting after their siblings land.

## 11. Anti-patterns (v2 brand rules)

These break the post. If the expert-panel loop has not already docked for them, the subagent self-checks against this list before writing.

- Mentioning the brand name in the post body. Anywhere. Ever.
- Em dashes. Use commas, full stops, or new lines.
- US spellings. UK English always: favour, recognise, organise, colour, behaviour, organise, apologise.
- Bullet points. Paragraphs and single-line statements only.
- Emoji used as punctuation. Deliberate and sparing, or none.
- Hedging in body. State clearly. No "this is not financial advice."
- Generic content. Every post must contain something only the brand could write.
- Vague figures. Every claim specific enough to be checked.
- Unverified numbers. Every UK figure validated to confidence ≥0.8 OR not present.
- **Arithmetic the post cannot show its working for.** Every derived number goes in the `## Arithmetic` block and must recompute. See §3d-2.
- **Tax-relief claims without the rate and the base.** "You get the project currency20,000 back" is banned. "40% relief on a the project currency30,000 contribution is the project currency12,000" is the required form.
- **Pricing one side of a gap when the argument is the gap.** If the point is 2% versus 5%, show the difference, not the 2%.
- **A narrow subject in an Engine 1 slot.** Funds, FIRE mechanics, the brand's own week. These cap at 1–3k impressions no matter how good the hook is. See §3e.
- Calling out specific days of the week in the introduce-the-theme post. Use theme previews, not "Monday / Tuesday".
- Closing introduce-the-theme with "Save this" — it earns follows.
- Quoting wellness influencers in countryside-living-humour.
- Romanticising the countryside as escape.
- Romanticising finance as freedom.
- Implying the follow without asking, in introduce-the-theme.
- Promising more than the week delivers in introduce-the-theme.
- **the brand's children as the subject of any post.** Standing rule from 6 Aug 2026: no quotes, no anecdotes, no identifiable detail, no images. Where a post is about family life the subject is the system parents are inside, never the child. `shitpost-based-on-kids` is retired. Where a child must be referred to at all, they are **she / her / daughter**.
- Posts that read as the brand's journey of discovery on their own pension. **the brand is self-employed and runs their own pension.** the brand has sorted it. Posts teach from expertise, not confess from confusion.
- Posts that imply the brand currently has a workplace pension or is being auto-enrolled. the brand does not. Workplace pensions are reader scenarios for the a named persona, not the brand's.
- Posts that say "I just realised" / "I did the maths for the first time" / "I had assumed" about pension mechanics. the brand already does this work. The lens is teaching, not learning.
- Calling out days of the week that do not match the publication day. A post published on Monday through Friday must not reference Saturday or Sunday in the post body. Posts scheduled for Friday 08:30 (something-to-do-this-weekend) may reference "this weekend" correctly because it is the upcoming weekend. All other day references must match the publication day or be avoided entirely.

If the subagent catches itself about to write any of these, stop and revise.

## 11b. The sign-off block (new Aug 2026)

The only conversion surface on the entire channel, and currently the least controlled part of every post.

Measured funnel from the school day post (42,969 impressions, first 24 hours): **68 profile views (0.16% of impressions), 2 signups (2.9% of profile views)**. Roughly **one signup per 21,000 impressions**. Applied to the quarter's 441,117 impressions that is about 21 signups. The impression-to-profile-view step is where almost everything is lost, and the sign-off is the only lever on it.

**Standardised 6 Aug 2026. This is the approved block, used verbatim on every post in every week:**

```
----

I'm the brand, the founder of the brand. The personal finance industry's best product is your confusion. I'm here to ruin it. Follow for more.
```

Four different variants had been running simultaneously, and the weakest was sitting on the highest-reach post of the quarter. Weeks 33, 34 and 35 have all been swept to the block above, separator included. The separator is literal text in the LinkedIn post, not Markdown, so it must be the four hyphens exactly.

**Standing rule.** One approved sign-off, verbatim, on every post. The orchestrator writes it into the week README at pre-flight and the audit pass checks all 20 posts against it. Changing it is a deliberate brand decision made here, never per-week.

**The "no CTAs" rule was removed 5 Aug 2026** (the brand's call). Every post now closes with something the reader can do or say back: save it, check theirs, cross one off, tell you which one they did not know. It stays in voice — dry, direct, no exclamation marks. "Save this list. Cross off the ones you already knew about" (8,355 impressions at 1.42%) is the model. "Everything else is noise" (10,903 impressions, 3 engagements) is the anti-model. Engagement bait, fake questions the post already answered, and "Save this" on `introduce-the-theme` remain banned. Full evidence in `LINKEDIN_ANALYTICS.md` §"Closers and CTAs".

## 12. Day documents (publish-ready aggregation)

After all 20 post files ship and the README is complete, the orchestrator generates one document per day. These are the publish-ready view: 5 files, each holding that day's 4 slots in chronological order. The per-post files stay in `week-WW/` for reference; the day documents are the operational artefacts (schedule to these, copy from these).

Path: `week-WW/days/`

Filenames:

```
01-monday.md
02-tuesday.md
03-wednesday.md
04-thursday.md
05-friday.md
```

Format per day:

```markdown
# Week {WW} — {Day} — {Theme}
**Day theme:** {2-3 sentences on what the day does — which slots are theme-heavy, which are life content, the day's emotional arc.}

---

## Slot 1: {slot_id} — {Post Type}
**Objective:** {follows | saves | shares | comments | profile views}  
**Theme angle:** {angle from slot grid}

{post text — copy-paste block, NOT three separate sections}

**Final scores:** {X}/100 (scroll-stopper), {Y}/100 (objective)

---

## Slot 2: {slot_id} — {Post Type}
...

---

## Slot 3: {slot_id} — {Post Type}
...

---

## Slot 4: {slot_id} — {Post Type}
...
```

Why this format:

- Day header with theme blurb — the day's emotional arc, not just a list of slots.
- Per slot: minimum metadata (objective + theme angle) for context. No full iteration log, no validated figures table (those live in the per-post files).
- Copy-paste block format — each post is one block, ready to paste into LinkedIn.
- Final scores inline — quick reference for which posts landed hardest.
- `---` between slots — visual separation, easy to scroll through.

The orchestrator generates these from the post files (same script logic as a re-extraction). Generation is mechanical — no creative writing, no iteration.

## 13. Post to Discord (auto-post step — new Sept 2026, gated 15 Oct 2026)

**Default: do not post.** The orchestrator does NOT post to Discord by default. The Discord step is **opt-in per run** and requires explicit confirmation from the human before any send. A re-run on a re-done week that has already been posted will produce duplicates in the channel — Discord webhooks have no idempotency. The W43 re-do posted the full set three times across the run (first dispatch, NMR re-draft pass, full re-do with new rules). That is now considered a process failure, not a feature.

**The default for any future orchestrator run:**

1. Build the week, pass the audit, generate the day docs, save everything to `week-WW/`.
2. **Stop and report.** The orchestrator's run is complete at this point. **Do not run `post-to-discord.mjs` automatically.**
3. The human (the brand) reviews the day docs and decides which slots to publish. The human then runs the post-to-discord command themselves, or explicitly asks the orchestrator to run it for a specific subset.

**If the human does explicitly ask for the post-to-discord step to run** (e.g. "post them", "send to Discord", "ship the week"), the orchestrator runs the verification dry-run first (`--dry-run`), shows the embed-description lengths and the sent/failed/skipped counts, and waits for a second confirmation before the live send. This is the same two-step pattern the file already uses for the day-doc regen and the audit pass.

**Exception: a single-slot re-send** (`--slot <slot-id>`) for a specific fix is allowed without the second confirmation, because the human has named the slot they want re-sent. The full-week send always requires the second confirmation.

Command (run from the repo root with the agent-work `DISCORD_WEBHOOK_URL` exported, only after the two-step confirmation above):

```bash
node content/linkedin/scripts/post-to-discord.mjs --week week-WW
```

What the script does:

- Scans `week-WW/*.md` for the 20 slot files (`mon|tue|wed|thu|fri-08:30|11:00|13:30|16:30.md`); ignores README, `validated-figures.md`, `drafts/`, `days/`.
- For each slot: extracts `## Post (copy-paste ready)`, the Engine, Objective, Theme angle, and slot title.
- Sends one Discord embed per slot. Embed description = the post body verbatim (under Discord's 4096-char embed description limit — week-40's longest post is 1834 chars, no truncation has fired yet).
- Embed colour `the accent colour` (the brand colour). Footer shows `week-WW • <slot>.md • Copy-paste ready`.
- 350ms gap between sends (Discord webhook rate-limit hygiene).
- Stops after 3 consecutive send failures to avoid spamming the channel.
- One `--slot <slot-id>` invocation re-sends a single slot (use only for fixes — re-sending a slot that already shipped produces a duplicate).

Webhook resolution order (first match wins):

1. `--webhook <url>` CLI flag
2. `DISCORD_WEBHOOK_LINKEDIN` env var (reserved for a future LinkedIn-specific channel)
3. `DISCORD_WEBHOOK_URL` env var — current agent-work channel (`client/.env`)

The agent-work webhook lives in `client/.env`. If the orchestrator runs from a shell that hasn't sourced `.env`, export `DISCORD_WEBHOOK_URL` explicitly.

Verification (run before the live send, never after a single-slot test):

```bash
node content/linkedin/scripts/post-to-discord.mjs --week week-WW --dry-run
```

The dry run parses every slot, prints the embed description length per slot, and exits without sending. If any slot exceeds 4096 chars, the script truncates and flags it; if the body cannot be found, the slot is reported as skipped and the run continues.

**Do not run a single live slot as a "test" before the full-week send.** Discord webhooks have no idempotency — the test slot will ship twice in the channel. The original failure was a post that shipped twice in the channel.

Reporting: the orchestrator posts the script's stdout (sent/failed/skipped counts) as a comment on the week's the brand issue and exits the build run. If `errors > 0`, the build is `in_progress` not `done` until the brand confirms the missing slots landed.
