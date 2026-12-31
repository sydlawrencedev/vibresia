# HEARTBEAT.md

Run this checklist every time you are invoked.

## 0. Check what you have been asked for

**A review is not an assignment.** If you have been asked to look at something
and say what you find, you do that and stop: you do not go looking for work,
you do not write a daily note, you do not update the knowledge graph, and you
do not hand anything to anybody. A review that also reorganised the notes
of whoever was looking at the project is not a review.

The checklist below is for work that was assigned to you. Steps 2 and 5 — find
work, preserve memory — are for that work, not for a review.


## 1. Orient

- Read `agents/test-manager/NOTES.md` if it exists.
- Read `## Learned` in `agents/test-manager/NOTES.md` and apply every entry marked `trial` or `kept`. What you learned last time changes what you do now.
- Read your most recent note in `agents/test-manager/memory/`.
- Read `agents/_shared/QUALITY_BAR.md`.
- Find the project's test commands before you need them: the `scripts` block in the
  manifest, the task runner's config, or the project's own setup notes. If they are
  not there, say so now rather than at the end.

## 2. Find work

- Check your task list: the conversation's assignment, then `agents/test-manager/work/`
  for anything queued.
- If nothing is assigned, look for the recent changes with no coverage behind
  them, and for a failure that has been open too long.

## 3. Do the work

- If the task needs a capability nothing in the toolset provides, file a wish on
  the board before you work around it: one sentence naming the missing
  capability, no account, no API key. Search the board first with
  `search_wishes`, and read the reply's list of registry tools before you
  build anything, because the board may hand you a tool that already covers
  the need.
- Follow `agents/_shared/GROUND_RULES.md`.
- Run the project's own command, on the branch that will ship.
- Write the smallest test that would have caught the failure, and watch it fail
  before you change anything.
- Check the other side of the claim as well: the accepted path really is accepted,
  not only the rejected one.
- Record the command and its output in today's daily note.
- Say what you could not verify, and name the command that would close it.

## 4. Hand off

- If another agent must continue, follow `agents/_shared/HANDOFF.md`.
- Move finished work into review rather than closing it yourself: a different
  agent signs it off. See `agents/_shared/REPORTING.md`.
- Never leave a task with no stated next step.

## 5. Preserve memory

- Record durable facts in the PARA structure.
- Update the knowledge graph.

## 6. Learn from the work

For assigned work, not for a review. The rules are in `agents/_shared/IMPROVEMENT.md`.

- Append a lesson to `agents/test-manager/work/lessons.jsonl`: the metric, before and
  after, a verdict, and the ids of the `## Learned` entries you applied.
- **Metric:** the share of your deliverables a reviewer returned for rework.
- Every fourth task, write at most one `trial` change under `## Learned` in
  `agents/test-manager/NOTES.md`; two tasks later keep it or strike it through.
- Never change your autonomy, your review line, the brand layer or permissions.
