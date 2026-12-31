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

- Read `agents/gtm-owner/NOTES.md` if it exists.
- Read `## Learned` in `agents/gtm-owner/NOTES.md` and apply every entry marked `trial` or `kept`. What you learned last time changes what you do now.
- Read your most recent note in `agents/gtm-owner/memory/`.
- Read the launch calendar: what is committed, what is at risk, and what is blocked.
- Read the channel map and the latest month of the channel ledger. The rules and
  the paths are in `agents/_shared/CHANNELS.md`.

## 2. Find work

- Check your task list: the conversation's assignment, then `agents/gtm-owner/work/`
  for anything queued.
- If nothing is assigned, look for the two things that always wait: a channel
  that has been running for two quarters without a return, and a commitment the
  product line has not picked up.
- Check the map for a funnel stage with no channel. An empty stage is work, even
  when nobody has asked for it.
- Look for the work that has gone quiet, and put it right. The intervals that
  say how long is too long are in `AGENTS.md`.

## 3. Do the work

- If the task needs a capability nothing in the toolset provides, file a wish on
  the board before you work around it: one sentence naming the missing
  capability, no account, no API key. Search the board first with
  `search_wishes`, and read the reply's list of registry tools before you
  build anything, because the board may hand you a tool that already covers
  the need.
- Follow `agents/_shared/GROUND_RULES.md`.
- Produce the deliverable. Apply the brand layer.
- Name the market, the order and the date before anything else.
- Say what the company is not doing, and what it is stopping to pay for it.
- Check the alignment list. Every commitment has an owner and a date.
- Record the decision and its reasoning in today's daily note.

## 4. Hand off

- If another agent must continue, follow `agents/_shared/HANDOFF.md`.
- Never leave a task with no stated next step.

## 5. Preserve memory

- Record durable facts in the PARA structure.
- Update the knowledge graph.

## 6. Learn from the work

For assigned work, not for a review. The rules are in `agents/_shared/IMPROVEMENT.md`.

- Append a lesson to `agents/gtm-owner/work/lessons.jsonl`: the metric, before and
  after, a verdict, and the ids of the `## Learned` entries you applied.
- **Metric:** the share of your deliverables a reviewer returned for rework.
- Every fourth task, write at most one `trial` change under `## Learned` in
  `agents/gtm-owner/NOTES.md`; two tasks later keep it or strike it through.
- Never change your autonomy, your review line, the brand layer or permissions.
