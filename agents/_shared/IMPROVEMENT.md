# IMPROVEMENT

How every agent, routine and playbook gets better from its own results.

`CYCLE.md` ends every run with LEARN: write down what was decided, done and
proved. That makes the next run start from the record. **It does not make the
next run behave differently.** This document is the missing half: the rule for
turning a record into a change, and the limits on what a change may touch.

## 1. The loop

Three tiers, and each reads only the one below it.

| Tier | When | Writes | Reads |
|---|---|---|---|
| **Lesson** | the end of every run | one line in `agents/<owner>/work/lessons.jsonl` | the run, and the metric the part declares |
| **Retro** | every fourth run of a routine, every playbook cycle, every fourth assigned task of an agent | at most one change, in `agents/<owner>/NOTES.md`, marked `trial` | the last eight lessons, and the agent's `evolution/` signals |
| **Verdict** | two runs after a change was made | `kept` or `reverted`, on the entry and on the lesson that carries it | the metric before and after |
| **Apply** | the start of every run | nothing: it changes what the run does | every `## Learned` entry marked `trial` or `kept` |

### The lesson

One JSON object per line, appended and never rewritten:

```json
{"part":"seo-audit","run":"2026-11-12T06:00Z","metric":"issues reappearing after fix","before":7,"after":4,"change":null,"verdict":"improved","note":"canonical fixes held"}
```

| Field | What it holds |
|---|---|
| `part` | the routine, playbook or agent key |
| `metric` | the metric the part declares under **Self-improvement**, named exactly |
| `before`, `after` | the value at the last run and at this one, or `null` with the reason in `note` |
| `change` | the id of the NOTES.md change this run was testing, or `null` |
| `verdict` | `improved`, `flat`, `worse` or `unmeasurable` |

**`unmeasurable` is a real verdict.** A metric that could not be read this run
is recorded as such. It is never filled in from memory.

### The retro

Read the last eight lessons and the agent's `evolution/geneStore.json`, then
make one of three decisions and write it down:

1. **Change one thing.** Add an entry to `NOTES.md` under `## Learned`, marked
   `trial`, naming the lever, the change, the metric it should move, and the
   run on which it is judged. **It applies from the next run.** See §2.
2. **Leave it.** The metric is moving the right way, or eight lessons are not
   enough to say. Record "no change" with the reason.
3. **Retire a check.** A step that has not produced a finding in eight runs is
   a candidate for removal. Propose it; do not delete it.

**One change at a time.** Two changes in one retro make the verdict unreadable.

### The verdict

Two runs after a change, compare the metric with the lesson that preceded the
change. `improved` keeps it. `flat` or `worse` reverts it: the entry is struck
through in `NOTES.md`, not deleted, with the numbers beside it. **A reverted
change is not proposed again without new evidence**, and the retro says what
the new evidence is.

## 2. What a change may touch

The **lever** is the part of the work the retro is allowed to change, and each
part names its own under **Self-improvement**. The limits are the same for all:

| A change may | A change may not |
|---|---|
| reorder, add or drop a check inside the part | raise the part's `autonomy` |
| change a threshold, a window, a list or a template | shorten or remove `needs_review` |
| change where it looks, and what it looks for | edit the brand layer: `brand/` |
| record a new fact in `product_facts` as **CONFIRM** | touch `governance/` or the project's permissions |
| propose a change to the kit, as a note for the founder | edit a generated file |

**A part cannot improve its own leash.** Autonomy goes up only when a person
raises it in the project's config. A retro that wants more autonomy writes the
case for it as a proposal and stops.

**A change inside the lever takes effect on its own.** The lever is part of the
work the part already does, at the autonomy it already has: the order of its
checks, a threshold, a list, a template. Tuning that is not a new action, so it
is not held for approval. It is a trial: it applies from the next run, the run
report says which entry was applied, and the reviewer one line up sees it there.
If it does not help, the verdict reverts it.

**A change outside the lever is a proposal, and waits.** Anything that would
make the part do something it does not do today, reach somewhere it does not
reach, or act without the review the part has now is written as a proposal and
takes effect only when a person, or the reviewer one line up, accepts it.

## 3. How a change reaches the next run

**A lesson that nothing reads changes nothing.** So reading is a step, and it is
the first one. Every routine, playbook and agent heartbeat opens by reading
`agents/<owner>/NOTES.md` and applying every `## Learned` entry marked `trial`
or `kept`, in the order written. An entry marked `reverted` is ignored. The run
then records the entry's id in the `change` field of its lesson, so the verdict
can tell which runs carried it.

An entry looks like this:

```markdown
## Learned

- **L-003 · trial** · seo-audit · lever: order of checks
  Run the canonical and redirect checks before the schema checks.
  Moves: issues that reappear within 30 days. Judged on the run after next.
- **L-001 · kept** · seo-audit · lever: threshold
  Ignore pages with fewer than 20 impressions in 28 days.
- ~~**L-002 · reverted** · seo-audit · lever: window~~
  ~~Shorten the window to 14 days.~~ Metric 7 → 9. Not proposed again.
```

**The list is capped at twelve active entries.** At the cap the retro merges or
retires one before it adds another, so the notes stay short enough to be read
whole at the start of every run.

## 4. Where the changes live

A project never edits generated files, so a learned change cannot go into the
routine's own file. It goes into `agents/<owner>/NOTES.md`, which every agent
reads first and which, by the kit's own rule, overrides the defaults for that
project and never the brand layer. `luros sync` leaves it alone, so what a
project has learned survives a kit update.

**What is worth sending back to the kit** is a change that would have helped
any project: a better default, a check every run should make. Write it as a
note under `## For the kit` in the same file. The kit ships no upload path, so
the founder decides whether to send it.

## 5. The three failures this prevents

- **Drift.** A change with no metric cannot be judged, so the kit does not
  accept one.
- **Thrash.** Changing something every run means no run tests anything.
- **Ratchet.** A part that grants itself more freedom each time it succeeds.
  The table above closes that door.
- **A lesson nobody reads.** The apply step is first in every heartbeat, and a
  test holds it there.
