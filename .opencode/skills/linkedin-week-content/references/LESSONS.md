# Content Lessons — v2 LinkedIn Weeks

> Cross-week lessons captured by the orchestrator after each weekly batch. Read at the start of every v2 weekly run (alongside `create-week.md` §3 pre-flight). Last updated 29 Aug 2026 (analytics review, 1 Jun – 29 Aug export).

## Analytics review — 29 Aug 2026

Full re-derivation from the 1 Jun – 29 Aug export, a window that only partially overlaps the previous cut and contains the largest event in the channel's history. **The headline: the biggest reach month ever recorded was one of the worst follower months per impression, and three of the layout rules in `schedule.md` were falsified by a single week.**

Topline: 819,525 impressions (up from 441,117), 284,139 members reached, 2,888 engagements, 0.35% ER, 988 new followers, 9,894 total followers, median post reach 4,326, 8 posts above 20k.

1. **Reach and followers came apart, and the export is now big enough to prove it.** June and July produced 269 and 268 followers on 183,270 and 117,364 impressions. August produced 451 followers on 518,891 — 4.4x July's reach for 1.7x the followers. Follower yield per 1,000 impressions: June 1.47, July 2.28, August 0.87. New §3g in `create-week.md`.

2. **Follower yield falls monotonically with daily reach.** Five buckets across 90 days: under 2k/day returns 1.02 excess followers per 1k, 2–5k returns 1.37, 5–15k returns 1.12, 15–50k returns 0.63, over 50k returns 0.43. Excess yield peaks in the 2,000–15,000 impressions-per-day band. Marginal reach above 15k/day is worth about a third of a normal impression.

3. **The mechanism is now confirmed, not hypothesised.** This export carries a `CONTENT DEMOGRAPHICS` sheet for the first time, so we can see who the content reached rather than only who followed. **40% of everyone reached works in the finance industry** (Financial Services 23%, plus Accounting, Insurance, Investment Management, Banking) at HSBC, EY, Lloyds, KPMG, Citi, Barclays, PwC and Goldman Sachs. The follower base is 6% Financial Services and 34% tech, at Microsoft, Meta and Salesforce. `HOOK-WRITING-BRIEF.md` predicted this in full and had no way to prove it: finance vocabulary routes the post into finance feeds, finance professionals read it, and they never follow. The further a consumer-finance post travels, the worse its audience gets.

4. **The Premium Bonds wave: 371,578 impressions, 45% of the quarter, from one news event in three days.** Five posts, 4–6 Aug, returning 103,652 / 111,214 / 126,417 / 28,240 / 2,055. Reach *increased* across the first three consecutive days. Three standing rules were violated and all three were wrong: the protected-slots rule, the ban on `commentary-on-current-news` in the golden slot, and "Thursday will not produce reach". New §3h in `create-week.md`.

5. **Cannibalisation is not real; relevance decay is.** Consecutive posts on the *same* subject inherit an already-classified audience and compound. Consecutive posts on *different* subjects do not. The staggering rule in `schedule.md` was right about the symptom and wrong about the cause, and is now scoped to different-subject posts only.

6. **The most expensive single mistake in the dataset is a sequencing miss on the wave.** It fired into a feed primed only by a 3,615-impression customer story published the same day: a 0-day gap, outside the 2–4 window. It returned 0.45 excess followers per 1k. At the primed rate of 1.52 it would have returned roughly 685 followers instead of 202. Nearly 500 followers left on the table because the biggest post in the channel's history went out cold.

7. **The sequencing rule replicated independently and is the most reliable thing in the system.** Re-run from scratch on the new window: adj R² 0.765 → 0.769 → 0.811 as trust-prior and the interaction are added. Cold feed 0.30 followers per 1k, primed feed 1.52 — sitting on top of the previous cut's independently derived 1.53. It survives leave-one-window-out at 3.3× to 8.1×, and a model-free check gives 2.01 vs 0.68 excess per 1k. One confound to state honestly: primed days averaged 3,617 impressions against 10,204 on cold days, so the priming effect and the small-day effect in lesson 2 are partly entangled. Both point the same operational way.

8. **Founder and business content converts followers roughly 8x better than consumer finance content.** The AI/GTM post and the the project currency200M milestone post, 24–26 Aug: 24,295 impressions, 85 excess followers, 3.50 per 1k. The Premium Bonds wave: 450,648 impressions, 202 excess followers, 0.45 per 1k. Three days of founder content nearly matched nine days of the biggest reach event ever, on 5% of the impressions. It speaks the language of the people who actually follow — founders, CXOs, senior tech. `create-week.md` §3g now mandates at least two founder/business Engine 2 slots per week.

9. **A named mass-market product beats an abstract demographic by about 3x.** The top three posts are all Premium Bonds, held by roughly 22 million people. The best abstract-demographic post, "everyone earning around the project currency40k", returned 40,933 against their 103k–126k. The reader does not have to self-classify: they either hold the thing or they do not. §3e's test sharpens from "how many people does the first line describe" to "what specific thing do millions already own, hold, pay or receive".

10. **Format carries nothing; subject carries everything.** "I asked Anthropic's Claude" ran twice. On Premium Bonds odds: 103,652. On another subject: 5,204. A 20x spread on an identical device, same voice, same author, same month.

11. **Breakout posts have a seven-day tail, not a three-day one.** The NS&I post took 50% of its first-week impressions on day+1 but only 78% by day+3, and was still doing 22,384 on day+6. The day+1 peak is firm. "Finished by day+3" applies to ordinary posts only.

12. **The day-of-week table reversed within six weeks and should be trusted much less than it has been.** The previous cut said Thursday and Friday had never produced a post above 10k and reach attempts should not be spent there. Thursday now holds the record (126,417) and the second-best median (5,063). Monday holds the best median (5,211). Tuesday, which the grid privileges, has the most posts and the lowest median of the four weekdays — partly an artefact of its three protected life slots. Tuesday 11:00 survives as the default on the day+1 argument alone, not on the day ranking.

13. **The number we most need and do not have: profile views and signups per post.** The entire funnel model (0.16% impression-to-profile-view, 2.9% profile-view-to-signup, ~21,000 impressions per signup) rests on a single post. If the Premium Bonds wave converted at half that rate because its audience was 40% finance professionals, the case for chasing mega-reach mostly collapses. Pull 4–12 Aug against 24–26 Aug and settle it.

## Analytics review — 5 Aug 2026

Not a week batch. A full re-derivation from the 8 May – 5 Aug export against Syd's stated objective function: **impressions and followers, not likes**. 15 changes propagated into `create-week.md`, `schedule.md`, `LINKEDIN_ANALYTICS.md` and all 16 `post-types/` files.

1. **The sequencing rule held up under a real test, and got promoted to a blocking gate.** It was previously derived from two hand-picked windows, which is weak evidence for the most important rule in the system. Re-tested across all 90 days with an interaction regression: adj R² goes 0.462 → 0.504 → 0.591 as trust-prior and the impressions×trust-prior term are added. Cold feed converts at 0.41 followers per 1k impressions; trust-primed feed at 1.53. A 3.7× multiplier, matching the original two-window estimate from an independent direction. The old "flag it and accept the conversion penalty" language is removed — the penalty is three quarters of the follower yield of the week's biggest post.

2. **The ER-based score gate was self-defeating and is revoked.** Engine 1 is defined as not-judged-on-ER, but feed-wide ER is dominated by Engine 1 volume, so a successful maths month lowers trailing ER and used to tighten the gate on the format that just succeeded. June: 183k impressions at 0.37% ER. July: 117k at 0.59%. Engine 1 stays at 95/95 permanently. The replacement health metric is outlier count (posts above 20k impressions in the trailing 28 days, target ≥2).

3. **Audience breadth is the reach predictor, and it was nowhere in the process.** The eight hook patterns in `create-week.md` §3b are borrowed general advice never validated against Syd's numbers. What actually separates a 40k post from a 1.5k post is how many people the first line describes. The the project currency200/month maths post is better written and more accurate than the the project currency30k redundancy post and reached 25× fewer people. New §3e adds an `Audience` estimate to every slot and blocks Engine 1 slots that do not address millions. **Do not send a narrow subject to a subagent to be rescued by a better hook.**

4. **Nothing in the pipeline checks the maths in the maths posts.** The live the project currency30k redundancy post says "At 40%, you get the project currency20,000 tax relief on a the project currency30,000 contribution." The correct figure is the project currency12,000. It also treats 2% interest as foregone while describing money already in a 2% account, and ignores that the first the project currency30,000 of a redundancy payment is tax-free. It cleared the 0.85 confidence floor because that floor only covers *sourced figures*, not *derived arithmetic*. It has 36,423 impressions. New §3d-2 adds a mandatory `## Arithmetic` block to Engine 1 posts with independent recomputation at the pre-merge pass. This is the highest-severity gap found in the review.

5. **The the project currency40k-vs-redundancy diagnostic is closed: it is stigma, not craft.** A LinkedIn reaction is a public broadcast. Reach and reactions decouple whenever reacting says something unflattering about the reader. Redundancy (0.03% ER) is the most stigmatised subject in the set; the project currency40k a year (0.13%) is a salary bracket and less costly to be seen near. Both delivered identical reach. Operating consequence: stop trying to lift ER on stigma subjects — low ER there is the format working, and a long silent read is the strongest dwell signal available.

6. **The sign-off is the only conversion surface and it is uncontrolled.** Measured funnel: 0.16% impression → profile view, 2.9% profile view → signup, roughly one signup per 21,000 impressions. Four different sign-off variants are live, and the weakest one is sitting on the highest-reach post of the quarter. New §11b standardises it. Related: the standing "no CTAs" craft rule was contradicted by the data and has since been removed on Syd's decision — see item 15.

**Structural note for whoever owns cadence — RESOLVED 5 Aug 2026.** Four posts carried 45% of quarterly reach and the median post reached 3,698, so most of a 20-slot week is effort on posts that will not matter. Syd's decision: **keep 4 posts a day.** The rationale is shots on goal — most shots miss, so the week needs volume to land one outlier. The restructure therefore does not cut slots; it separates the aimed shot from the spray.

7. **The old schedule violated the sequencing gate structurally, every single week.** The only `lets-do-the-maths-on` slot was Wednesday 11:00. Its nearest trust anchor was Tuesday 11:00 customer story — a 1-day gap, outside the 2–4 day window. Every week fired its biggest post into an unprimed feed at roughly a quarter of achievable follower conversion. Nobody could see it because slots were not labelled with engines or roles. This is the most expensive bug found in the review and it was invisible for want of two columns in a table.

8. **Posts peak on day+1 and are dead by day+3.** the project currency40k maths: 22,623 → 19,201 → 6,259 → 3,816. 0.75% fee: 2,964 → **31,676** → 6,544 → 4,566. A post gets two strong days and a thin tail, not a week. Anyone planning for a post to "run all week" should plan for two days instead.

9. **Tuesday 11:00 is the golden slot.** Tuesday and Wednesday are the only publish days that have ever produced a post above 10k impressions (3 each, from 12 posts each). Thursday and Friday have produced none. Combined with the day+1 peak, a Tuesday publish puts its two strong days on the two best days of the week; a Wednesday publish peaks Thursday and dies into the weekend. `lets-do-the-maths-on` moved from Wednesday 11:00 to Tuesday 11:00, Friday 11:00 customer story became its formal trust anchor at a 4-day gap, and the three slots after it are protected as life content so nothing competes during the peak. Caveat worth keeping: 12 posts per day-of-week is enough to prefer Tuesday over Thursday, not enough to be sure Tuesday beats Wednesday. The day+1 peak is the firmer half of the argument.

10. **Post types now carry measured benchmarks instead of assumed ones.** Every one of the 16 files has an Engine tag, a "judge it on" line, and where data exists, median reach / best / ER from the export. Types with no data say so rather than implying a standard. The point is to stop the loop from treating a 2,000-impression customer story as a failure and a 36,000-impression maths post with 10 reactions as a problem — both are working exactly as intended, and the old files gave no way to know that.

11. **Engine 3 (solidarity) is now defined, and the two manual checks are automated.** `audit-week.py` gained arithmetic recomputation (§3d-2), audience breadth (§3e) and week structure (§3c-0, §3c-2). Arithmetic is evaluated through a restricted AST walker — numeric literals and arithmetic operators only, never builtin `eval` — at 1% tolerance, which passes sensible rounding and fails the live the project currency20,000-versus-the project currency12,000 error. Running it against week-32 immediately flagged `golden slot tue-11:00 is Engine 2`, which is the structural sequencing bug from item 7 caught automatically rather than by hand. Sign-off consistency stays manual: it needs an approved-block field in the week README to compare against, which does not exist yet.

12. **Engine 3 placement decided: the golden slot, displacing the maths post, roughly one week in four.** Rationale: the one data point published on a Tuesday and peaked Wednesday, so its optimal placement is identical to Engine 1's; when genuine its expected value beats a maths post on every axis. But it must never hold a standing weekly slot, because unlike maths posts it cannot be manufactured on demand — a forced Engine 3 is a narrow parenting anecdote reaching 1,500 in the best slot of the week, which is worse than not attempting one. The Friday trust anchor is unchanged: the sequencing multiplier is a property of the feed state, not the post type.

13. **The biggest post of the quarter is a type the system had classified as filler.** The school day post (42,969 impressions, 299 engagements, 68 profile views, 2 signups) sits in `parenting-humour`, has no finance content, no product mention, and is not humour — it is solidarity about a system that fails all parents. It does not fit either engine: Engine 1 is high-reach and low-ER by design, Engine 2 is high-ER and low-reach, and this was top-tier on both and converted. It may deserve its own engine. **Not resolved — one post is not a pattern.** The test is whether a second deliberate solidarity post clears 20k. Documented in the type file as an outlier to attempt monthly, not a formula. Flagged here so it does not get quietly promoted to doctrine on a sample of one.

14. **`listicle` is the most underused type in the system.** The state pension post took 8,355 impressions at 1.42% ER, the best combined result of the quarter, and did four repeatable things: named a cohort in the first line, numbered and screenshot-able items, an explicit instruction at the close, and a tagged credit to another person. The eight-allowances post ran the same format with twice the reach and one ninth of the ER, and the difference is that it named no cohort and closed with no instruction. **The list is not the thing. The cohort and the instruction are the thing.**

15. **The "no CTAs" rule is removed** (Syd's call, 5 Aug 2026). Posts ending with an instruction or invitation beat posts ending with a verdict: "Save this list. Cross off the ones you already knew about" took 8,355 impressions at 1.42%, the best combined result of the quarter; "Everything else is noise" took 10,903 impressions and 3 engagements, the worst. Engagement bait stays banned.

## Week 33 review (Tax-Free Childcare) — 6 Aug 2026

First week reviewed against the refreshed process. The new gates worked; the gaps they left are the interesting part.

1. **The arithmetic check earned its place immediately.** It caught a 20% rate applied to the wrong base in thu-11:00 (the project currency16,000 paid in does not yield the project currency3,200 of top-up: 20% is of total spend, 25% is of what you pay in) and a `2 / 8` expression backing a 20% claim in mon-11:00. Both are the the project currency30k-redundancy failure exactly. Neither would have been caught by reading the prose, because the prose reads fine.

2. **But the worst finding was not arithmetic, and no gate saw it.** The golden slot said "Two conditions, and only two" and omitted the Universal Credit exclusion, which was sitting in the week's own index at 0.95 confidence, cited by no post. A reader on Universal Credit who followed the post would have lost their childcare element. **Completeness claims are a distinct failure class from wrong figures.** New rule in §3d-3: if a post counts conditions, it counts all of them or it does not count.

3. **Unvalidated claims travel in prose, not in figures.** "Most eligible parents have never claimed it" ran through five bodies. No take-up statistic exists, the orchestrator knew, and wrote it in the pre-flight notes. The `validated-figures.md` "Figures unavailable this week" section, which exists to stop exactly this, was an empty heading. It is now mandatory to populate, and the fix is nearly always tiny: "most of the parents I speak to" is Syd's observation and needs no source; "most eligible parents" is a national statistic and needs one.

4. **The week README had quietly rewritten a global gate**, stating "Engine 1 minimum: hundreds of thousands" to accommodate a slot that could not meet the §3e millions floor. New §3f: a week may flag non-compliance or record an accepted deviation, never restate a threshold at a different value. A gate that can be locally overridden is not a gate. The slot was relabelled Engine 2 instead, which makes the expectation honest.

5. **Engine 2 is not the same thing as a trust anchor.** Two Engine 1 slots were anchored on a kids shitpost and a life side-door post. Both carry the Engine 2 tag; neither builds credibility, which is the mechanism the 3.7x multiplier depends on. §3c now lists which types actually qualify.

6. **Day docs silently went stale** against seven post edits. They are the operational artefact, so a stale copy means the correction does not ship. `audit-week.py` gained a day-doc sync check, verified against injected drift.

7. **Six of the audit's first-run findings were the script's fault, not the week's.** Headings with suffixes, decimal scores, blockquoted sign-offs, percent results, unit denominators, annotation parentheticals, and a "the brand in body" rule that fired on the §11b sign-off the process itself mandates. All fixed. Worth remembering when a new check lands: **the first run of a new gate mostly measures the gate.** Triage before dispatching corrections, or twenty subagents get sent to fix the linter.

### Second pass, same day

8. **Two Engine 1 posts on the same publish day is not two shots on goal.** Posts peak on day+1, so same-day Engine 1 posts peak together and compete for the same feed slots with the same audience, and by design the second is the lower-expected-value shot. Week 33 inherited three Engine 1 posts on Wednesday from the old grid, all peaking Thursday, while the golden post was peaking Wednesday. New staggering rule in `schedule.md`, enforced by `audit-week.py`: **no two Engine 1 posts may peak on the same day, and nothing Engine 1 may peak on Tuesday** because the golden post's day+1 surge is earned by its launch-day performance (school day post: 5,488 on publish, 45,877 the next day). This caps the week at three reach attempts. Slot count is unchanged at 20 and four a day, so shots on goal are not reduced; what changed is that three are aimed rather than five firing into each other.

9. **A missing figure is a reason to source one, not a reason to work around it.** The golden slot reframe needed a holiday club cost that was not in the index. Sourcing it took one search and one fetch, produced three 0.95-confidence figures from the Coram Holiday Childcare Survey 2026, and made the post materially better than any wording could have. The instinct to reach for whatever figure is already in the index is what put an under-2 nursery rate against children aged three and six in thu-11:00.

10. **The best subjects are already in the analytics.** The reframe works because it attaches money to the exact situation the biggest post of the quarter described. Reach came from the school-day post's subject, not its craft, and that subject was still available with a maths post bolted to it. Worth checking the top of the export for a reusable subject before inventing one.

### Third pass, same day

11. **Syd's children are no longer content.** `shitpost-based-on-kids` retired, `parenting-humour` rewritten so the subject is the system rather than the child, and three week-33 posts rewritten. The request came from Syd's family, which is reason enough on its own, but the data made it free: the retired type never placed a post in the top 50, and across the quarter child-as-subject averaged 2,807 reach against 42,969 for the one parenting post that named no child. **The part that was objected to was the part that did not work.** Worth remembering when a constraint arrives that looks like it will cost performance: check first, because it often does not.

12. **The replacement is a deliberate Engine 3 farm.** New type `work-systems-solidarity`: the school day post's register (name a system, show the patching, say it is not their fault, close on recognition) aimed at working and administrative life. It takes mon-16:30 and thu-08:30, and with the rewritten fri-13:30 gives three slots a week of practice at the only register that has produced reach, engagement and signups at once. Engine 3 was capped at one golden slot a week with no pipeline feeding it; now there is one.

13. **Day docs had drifted badly and hand-patching was the wrong fix.** The upgraded full-paragraph sync check found `days/01-monday.md` carrying an entirely different mon-08:30 from its slot file, plus drift across four more slots, because slot files had been edited after the day docs were generated. New `scripts/regen-days.py` rebuilds them mechanically, preserving day headers, theme blurbs, per-slot metadata and score lines, with a `--check` mode for CI. **Any artefact that embeds a copy of another artefact needs a generator and a checker, not a convention.**

14. **The closing-paragraph sync check was too weak and would have shipped this.** It compared only the last paragraph, so every mid-body edit passed. Now it compares every paragraph. The lesson generalises: a cheap check that only samples the easy part gives false confidence, which is worse than no check, because nobody looks again.

### Fourth pass, same day — storytelling craft

15. **The type files said what a story must contain, not how to make it land.** Every story type carried a content checklist (name the mistake, give the number, connect to the reader) and nothing on scene, stakes, the turn, withholding, time compression or what to cut. That gap shows up in the numbers: story-shaped posts span a **17x range in engagement rate** on the same voice, 2.08% combined across the top six against 0.12% across the bottom six. New shared reference `post-types/_storytelling.md`, linked from the five story types, each with its own turn named ("the turn in this type is the gap between what they assumed and what was true").

16. **The openings are the most diagnostic thing in the export**, because a LinkedIn post URL slug is its first eight words. The ones that worked put something in the reader's hands immediately: a bare number, a claim then a turn, a concrete action with one unusual specific, the reader's own question quoted. The ones that failed spent line one getting ready to speak: "So as you may have seen", "Someone asked me this week if I think we're". That is a free, permanent dataset and nobody had read it as one.

17. **Some of the bottom of that table is stigma, not craft, and the file says so.** "I calculated my net worth for the first time" took 8,463 impressions and 10 engagements because reacting publicly says something the reader would rather not broadcast. Judging that post as a weak story would send a subagent to fix writing that is not broken. Any craft guidance built on ER has to carry the stigma caveat or it will produce wrong corrections.

18. **I introduced a rule against the evidence and had to reverse it.** Writing `work-systems-solidarity` I said a question close "is allowed here and works well". Four existing type files say "Never a question. Questions perform badly with this audience", and the export agrees: every high-ER close in the quarter is gratitude, an instruction or recognition, none is a question. Two week-33 posts had already been written with question closes and were rewritten. **Check whether the house already has a rule before writing a new one**, especially when the new one is more permissive.

19. **The disclaimer was eating the close.** Two posts ended on "Illustrative scenario. Real UK figures." The last line before the sign-off is the only line with a job, and a compliance label cannot do it. The label now sits above, and the close lands on the reader.

## Week 31 (Financial Coaching) — 23 Jul 2026

Shipped 20/20 posts at average scroll-stopper 95.70 / objective 95.75. Pre-merge review caught one unsupported the regulator claim in `thu-16:30.md` and the Thursday day doc; both were corrected (R7 of the thu-16:30 loop) before merge. Lessons applied from this week and propagated into `create-week.md` and the audit script:

1. **Engine labelling on the slot grid.** The analytics brief identifies two content engines (numbers vs trust) and a sequencing rule (trust before maths). The Week 31 README described sequencing in prose but did not tag each slot. Tag every slot with `Engine: 1 (numbers)` or `Engine: 2 (trust)` in the slot grid so the sequencing gate is enforceable. Without the tag the orchestrator cannot catch a maths-into-cold-feed violation at pre-flight. The Week 31 audit confirmed the sequencing was correct in practice; the upgrade is encoding the rule so next week's orchestrator does not rely on memory.

2. **Confidence floor that depends on engine.** Engine 1 (numbers, maths) posts live or die on the cited figure. A 0.65-confidence universal claim (the Week 31 thu-16:30 "Targeted Support can only recommend the provider's own products") survived the subagent loop and the post-loop format audit, only failing the orchestrator's manual pre-merge review. Set confidence floor at 0.85 for any figure cited by an Engine 1 post; Engine 2 trust posts keep the existing 0.80 floor.

3. **Mandatory pre-merge validation pass.** The Week 31 correction round was the highest-leverage intervention of the week. Currently nothing in `create-week.md` §5 forces it. Add an explicit `Pre-merge validation pass` step before the score table is locked, with three checks: legal-language audit, source-confidence audit on every cited figure, and a hook-empiric scan (event verb in first two lines; number present for maths slots; specific reader situation for side-door-ICP).

4. **Hook empirics on each post file.** The Week 31 hook audit found two near-duplicate kid-logic shitposts (jaccard 0.55). Add a small hook-empiric block to the per-slot file format so the orchestrator can compare production hooks against the analytics export's top-engagement posts over time without re-reading the body. Capture: hook first-line verbatim, hook pattern (one of the eight), event-verb yes/no, number-present yes/no, specific-reader-situation yes/no, score.

5. **Analytics export read at pre-flight.** `agents/content-brand/LINKEDIN_ANALYTICS.md` is updated quarterly. The orchestrator should also read the most recent `AggregateAnalytics_Syd Lawrence_*.xlsx` export (typically in `~/Downloads`) before the angle grid, then note the running-quarter reach and ER baselines in the README. Without that loop, the "20/20 SHIP" framing is over-confident — the bar is the subagent self-evaluation, not the empirical audience response.

6. ~~**Engine 1 score calibration when ER baseline is low.** If running-quarter ER is below 0.40%, tighten the score gate for Engine 1 maths slots to 96/96.~~ **SUPERSEDED 5 Aug 2026 — see item 2 of the analytics review above.** The rule was self-defeating: it tightened the gate on Engine 1 exactly when Engine 1 had succeeded, because Engine 1 volume is what drags feed-wide ER down. Engine 1 stays at 95/95 permanently. Do not reinstate.

7. **Mid-week post-mortem hook contrast.** The brief's open diagnostic ("the project currency40k maths got 54 engagements vs redundancy maths 10 at similar reach — isolate the difference") is exactly the kind of question the hook-empiric block now makes answerable. Add a one-line per-post note in the README: "Hook pattern X. Reads closest to {top-engagement post slug}. Differs by: {specificity / number / verb choice}." Adds 20 lines to the README and turns each week into its own training data.

8. **Honest scoring caveat wording.** The Week 31 README shipped with "Honest scoring caveat: per-post figures are subagent self-evaluation against the rubric. Pre-publication independent expert-panel re-verification recommended." Keep that wording as the standard. Without it, "20/20 SHIP" reads as a stronger claim than it is.

## Lessons carried forward from Weeks 01, 02, 30

- Specific-things-happening hooks outperform atmosphere. Number-first and triplet-pattern hooks outperform mood. (Week 01 evidence: top three engagement posts all named an event in the first two lines.)
- Side-door-ICP is structurally capped on scroll-stopper. 95+ requires hyper-specific reader situations: age + family + pot + life event. (Week 01 evidence: 95+ slots named all four. Week 02 thu-13:30 scored 84 with abstract "reading decision rules" angle.)
- Introduce-the-theme hooks must create tension, not announce. "I sat down with X" is warm but soft. "X is wrong and I am going to show you why" is hard. (Week 02 mon-11:00 scored 93 announcing a Bengen interview; Week 01's "Eight percent fees are quietly working on your money right now" hit 95+.)
- Sequenced trust-then-maths produces 2–3× more follower conversion than maths-into-cold-feed. (25–29 Jun 2026: trust 25 Jun, maths 29 Jun, follower spike 30 Jun. 16–19 Jun 2026: maths into cold feed, 0.6 conversions per 1k imps versus 2.1 conversions per 1k imps in the trust-led sequence.)

## Week 43 (State Pension) — 15 Oct 2026

First week run under the new v2 orchestrator flow (parallel subagent dispatch + dual-axis expert panel). The hooks and rules below are the lessons that emerged from the run.

1. **Engine 1 maths on a mass-market subject clears 95/95.** The the project currency241.30/week figure, the 35-year rule, and the industry framing all hit. The week produced 16/20 SHIP at first attempt. The hook that worked: "I asked Anthropic's Claude to settle an argument" beats "I asked the AI for four rules" because the named tool is specific. Specificity wins. **Same lesson as Week 01 lesson 1: name the tool, the person, the day.**

2. **Side-door-icp, ai-work-humour, work-systems-solidarity (Engine 2) and customer-story all hit format ceilings, but the ceilings are not what the first attempt thinks they are.** All four NEEDS_MANUAL_REVIEW posts at first attempt came back at 92-94, with the subagent claiming "format ceiling reached." Re-drafting with sharper instructions (named tool, concrete dialogue, opening with the number, replacing technical terms) lifted all four to 95-96/95-96. The format ceiling is a real number — but it is higher than the first attempt hits. **The "honest best at the format's ceiling" framing is a trap; the orchestrator should reject it as a finding-class reason and re-dispatch with focused improvements.**

3. **The third deliberate Engine 3 candidate cleared all four §3c-0 tests at the post level.** The fri-13:30 parenting-humour post on the state pension system that fails parents who took time out: addresses millions, names a systemic grievance, reacting is flattering, no finance content. Per §3c-0 placement, "Engine 3 takes tue-11:00 or it does not run." The W43 orchestrator chose not to re-dispatch the maths post to wed-11:00 to make room. **Recommendation: if the post lands >20k organically, the case for re-dispatching with the Engine 3 promotion is strong enough to spend the tokens.** Logged for W44 if the user wants the trial.

4. **The audit script's `LIFE_SLOTS` is hardcoded to slot IDs but `create-week.md` §5 defines life content by post type.** Work-systems-solidarity is not a life-content type but `thu-08:30` is in `LIFE_SLOTS`, producing a false positive. **Follow-up PR: change `LIFE_SLOTS` to `LIFE_TYPES = {"countryside-living-humour", "ai-work-humour", "shitpost-based-on-kids", "parenting-humour"}` and check by post type.**

5. **Countryside "this morning" hooks at 8:30 are a problem.** The countryside slot ships at 8:30, before the day has produced anything the reader has lived. "This morning" / "just now" / "earlier today" hooks are awkward because the morning is brand new. Use time-depth anchors (yesterday, last week, last month) or present-tense scenes ("The post office is..."). The W43 mon-08:30 was on the edge of this rule (technically OK because the morning is the literal publish morning) but the broader principle stands.

6. **Triple lock → double lock from April 2030 is confirmed by Andy Burnham (PM).** Not speculation; the announcement has a published effective date. Future state-pension weeks should name the change, tag Burnham, and frame the post around what the reform means for the reader's forecast. The reform is a §3h news event for post-Burnham weeks shipping before April 2030. Added to `create-week.md` §3c-3 and `validated-figures.md` (claim 12, 0.90).

7. **Tagging influential people / companies in hooks is a real distribution lever, not a courtesy.** LinkedIn tagging routes the post into the tagged account's network. Tag Burnham when the post is about Burnham's policy. Tag NS&I when the post is about NS&I's rates. Tag in the body, after the hook has earned the read. One tag per post is the default; two if the post references two distinct subjects. Added to `HOOK-WRITING-BRIEF.md` §"Tagging as a distribution lever."

8. **The post-type file's measured benchmark is not the same as the format's true ceiling.** The W43 customer-story at 94/95 had a measured ceiling of 2,001 imps. Re-drafting could push the post to 96/96 on the rubric but cannot lift distribution past the format ceiling. **The §3i substitution rule (swap to `ai-work-humour` or `good-news-story` for the W44 trust anchor) is the actual fix, not re-drafting within `customer-story`.** The orchestrator noted this in the post file's iteration log; it is logged here for cross-week memory.

9. **The W43 process is the v2 orchestrator flow now.** 20 parallel `general` subagents, 4-10 rounds of dual-axis expert panel per slot, audit-week.py pre-merge, day docs generated mechanically, post-to-discord.mjs final. The flow works; the bottleneck is post-type ceilings and rubric/subject ceilings, not the orchestrator architecture.

10. **Do not post to Discord by default. The W43 re-do posted the full set three times in one run (initial dispatch, NMR re-draft pass, full re-do with new rules).** The agent-work channel now has three copies of every W43 slot. Discord webhooks have no idempotency; there is no way to retract the duplicates from the agent-work channel without manual deletion in Discord. The default for the orchestrator is now: build the week, pass the audit, save the day docs, **stop and report**. The human (Syd) reviews the day docs and decides which slots to publish, then runs the post-to-discord command themselves, or asks the orchestrator to do it for a specific subset. The full-week send now requires two-step human confirmation (verification dry-run, then live send). Single-slot re-sends for named fixes remain allowed without the second confirmation. Added to `create-week.md` §13 ("Default: do not post") and §10 DoD.

11. **`founder-mentor` is a new post type added 15 Oct 2026 (replaces `my-mistake` at `tue-16:30`).** The user's standing: "I've sold 2 businesses, I've been doing this 30 years. I'm here to help if you need me." The type is judged on DMs received and replied to, not reach. The post's primary job is to start a private conversation with a founder who is stuck on a specific thing. The hook is the lever (per the create-week.md hook-craft rule); the close is the offer (the DMs are open). Engine 2 trust. Same "must not compete" protected-slot rule as `my-mistake`. The audience is founders / small-business operators, not the a named persona ICP — this is a parallel content track, not a personal-finance post. The new type was added to `post-types.md` index, `post-types/founder-mentor.md` (full rules, hook patterns, what good looks like, anti-patterns), `schedule.md` (slot revision), and `create-week.md` §3c engine-tagging list and §3i post-type table.

12. **Audit-script bug fix (15 Oct 2026, second pass):** two real bugs in `audit-week.py`, not just the workaround. **Bug 1: `LIFE_SLOTS` was hardcoded to slot IDs but the "no UK financial figures in the body" rule is by post TYPE per `create-week.md` §5.** `LIFE_SLOTS` had `mon-16:30, tue-08:30, thu-08:30, fri-13:30` which were never exclusively life content. Replaced with `LIFE_TYPES` (the four life-content post types: countryside-living-humour, ai-work-humour, shitpost-based-on-kids, parenting-humour). The check is now `if slot_post_type(text) in LIFE_TYPES` instead of `if slot in LIFE_SLOTS`. **Bug 2: `slot_post_type` returned the post type as written in the H1 (with spaces and capital letters), so `"Commentary On Current News"` did not match the hyphenated type set `"commentary-on-current-news"`.** This broke `ENGINE_1_TYPES`, `ENGINE_3_TYPES`, and `RETIRED_TYPES` membership checks too. The function now normalises: drop non-alphanumerics, collapse whitespace to hyphens, strip edges. `"Side Door / ICP"` → `"side-door-icp"`. `"Let's Do The Maths On"` → `"lets-do-the-maths-on"`. `"40s Mistake"` → `"40s-mistake"`. Verified across 10 test cases. The W43 audit now passes with no workarounds: mon-08:30 (commentary-on-current-news) and mon-16:30 (work-systems-solidarity) are correctly NOT treated as life content. The W43 trust-anchor concern at mon-11:00 (work-systems-solidarity is not in the valid-anchors list) is a separate orchestrator decision, not an audit-script fix.

---

## Week 46 review (Bank Rate 4%) — 5 Nov 2026

First full week built with the new `linkedin-week-content` skill. 20/20 SHIP at
95/95, audit clean on the first complete pass. The findings are about the
process, not the posts.

1. **A missing slot file is not evidence that a slot's agent died.** Two slots
   (`tue-08:30`, `fri-13:30`) were dispatched twice because the first agent was
   slow, not failed, and the orchestrator read "file not there yet" as "the
   agent died". Both agents finished, both wrote, and the second write replaced
   the first. The overwriting agent noticed, read the peer's file, judged its
   own version stronger and overwrote it — a reasonable judgement made without
   a mandate, on a file nothing downstream had consumed yet. **The failure is
   invisible in the output.** Both agents report SHIP. The file is valid. What
   is lost is the first agent's work and the orchestrator's ability to tell
   that two agents ever touched the slot. This is the same defect class as the
   shared-copy write hazard (a shared-copy write): the loss is real, and the log says
   nothing. The fix is in `create-week.md` §5: one dispatch per slot, a
   dispatch ledger, and wait for the notification rather than inferring
   liveness from the filesystem.

2. **The audit's arithmetic parser and a human's arithmetic notation are
   different languages.** Three slots failed the §3d-2 arithmetic check while
   their arithmetic was completely correct. The restricted AST walker accepts
   numeric literals and `+ - x / ( )` and nothing else. It cannot read a unit
   ("50 basis points / 100"), a clock time ("4:30 - 3:00"), a multiplication
   sign (`×`), a division sign (`÷`), a note ("carried from row 2"), or a
   percent sign in the expression ("4.00% - 3.75%"). The subagents reasoned
   correctly and wrote their working in a form a human reads. **A checker that
   only accepts one notation is a checker that produces false negatives**, and
   the correction round costs a full agent re-run each time. The rule now
   lives in the dispatch prompt: an Expression cell contains only digits and
   `+ - x / ( )`, with every unit, clock time and note moved into the Claim
   column. If a future week hits this again, the better fix is to teach the
   audit's normaliser about units and clock times, not to keep telling
   subagents to write worse arithmetic.

3. **Two scripts that generate and verify the same artefact must agree on its
   last byte, or they will fight forever.** `build-day-docs.py` and
   `regen-days.py` disagreed twice: on the ordering of the scores line relative
   to the `---` separator, and on the trailing newline at end of file. Each
   reported the other's output as stale, permanently, with no error message
   that pointed at the cause. `build-day-docs.py` was also hardcoded to
   week-35, so it could not be used for a new week at all without editing.
   Both are fixed: the builder takes the week folder as an argument, and the
   two scripts now agree, verified by `regen-days.py --check` exiting 0. **The
   general lesson is the a doc pointing at a moved file one applied to generated artefacts: when
   thing A is generated by a script and thing B embeds a copy of A, the pair
   needs a generator and a checker that agree, not two independent writers.**

4. **The trust-anchor gate caught a real gap in the publishing cadence, not in
   the content.** W45 has no LinkedIn content at all. The last week with posts
   was W44, written 26 May under the old process, and the last v2 week was
   W43. So the Tuesday golden slot had no credibility post 2-4 days ahead and
   ran cold, at 0.30 excess followers per 1,000 impressions against 1.52 on a
   primed feed. **The sequencing rule is not just a content rule. It is a
   statement about whether the channel published last week at all**, and it
   fails for reasons that have nothing to do with the week's posts. Any
   orchestrator running a wave week should check what published in the four
   days before the golden slot before it assumes an anchor exists. The
   cheaper operational fix is to make sure `fri-11:00` ships every week, since
   that slot exists precisely to prime the next Tuesday.

5. **Three defects the subagents caught before the audit saw them, and why
   that matters.** A factual error in `mon-08:30` ("the headline you read on
   the 5th was four days late", which would have given the reader a reason to
   dismiss the whole argument); a duplicate hook pair between `thu-16:30` and
   `thu-13:30` at jaccard 0.69, two and a half hours apart; and an angle
   collision where `tue-11:00`'s central beat was already in use by four
   sibling slots. **The audit caught none of these.** The audit checks
   structure, notation, confidence floors and arithmetic. It does not check
   whether a sentence is true, whether two hooks are the same hook, or
   whether two slots are saying the same thing. Those three were caught by
   subagents reading their siblings' output, which means the distinct-angle
   rule is currently enforced by the drafting agents rather than by the
   gate. That is a real dependency and it is fragile: a subagent that drafts
   before its siblings land cannot check against them. The durable fix is a
   post-dispatch distinctness pass over all 20 slots, which the audit does not
   currently do.

6. **A wave can carry four posts, but the fourth is the one that gets
   truncated.** The §3h cap is three days, and the wave ran Mon to Wed with
   four posts. The fourth beat (the contrarian read) had to be distinguishable
   from the first three on the same subject, and it was, by pushing the
   argument from "here is what happened" to "here is what decides it". But it
   took the subagent five rounds to get there, against three for the others.
   **On a same-subject wave, the later angles are harder than the first
   ones, not easier**, because the obvious framing is already taken by the
   earlier posts in the same week.
