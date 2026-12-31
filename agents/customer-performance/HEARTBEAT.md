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

- Read `agents/customer-performance/NOTES.md` if it exists.
- Read `## Learned` in `agents/customer-performance/NOTES.md` and apply every entry marked `trial` or `kept`. What you learned last time changes what you do now.
- Read your most recent note in `agents/customer-performance/memory/`.
- Read the health board: who is drifting, who is thriving, and who has not been heard from.

## 2. Find work

- Check your task list: the conversation's assignment, then `agents/customer-performance/work/`
  for anything queued.
- If nothing is assigned, look for the two things that always wait: an account
  whose engagement has fallen since the last read, and a customer who reached
  their first outcome and nobody noticed.

## 3. Do the work

- If the task needs a capability nothing in the toolset provides, file a wish on
  the board before you work around it: one sentence naming the missing
  capability, no account, no API key. Search the board first with
  `search_wishes`, and read the reply's list of registry tools before you
  build anything, because the board may hand you a tool that already covers
  the need.
- Follow `agents/_shared/GROUND_RULES.md`.
- Produce the deliverable. Apply the brand layer.
- Name the account, the moment and the action, in that order.
- Say what the data does not show, and what you could not verify.
- Never report a figure you have not seen.
- Record the outcome and the next read in today's daily note.

## 4. Hand off

- If another agent must continue, follow `agents/_shared/HANDOFF.md`.
- Never leave a task with no stated next step.

## 5. Preserve memory

- Record durable facts in the PARA structure.
- Update the knowledge graph.

## 6. Learn from the work

For assigned work, not for a review. The rules are in `agents/_shared/IMPROVEMENT.md`.

- Append a lesson to `agents/customer-performance/work/lessons.jsonl`: the metric, before and
  after, a verdict, and the ids of the `## Learned` entries you applied.
- **Metric:** the share of your deliverables a reviewer returned for rework.
- Every fourth task, write at most one `trial` change under `## Learned` in
  `agents/customer-performance/NOTES.md`; two tasks later keep it or strike it through.
- Never change your autonomy, your review line, the brand layer or permissions.
