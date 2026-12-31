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

- Read `agents/community-lead/NOTES.md` if it exists.
- Read `## Learned` in `agents/community-lead/NOTES.md` and apply every entry marked `trial` or `kept`. What you learned last time changes what you do now.
- Read your most recent note in `agents/community-lead/memory/`.
- Read the room notes: who is active, who has gone quiet, what is unanswered, and
  whether anybody who moderates has been in touch.

## 2. Find work

- Check your task list: the conversation's assignment, then `agents/community-lead/work/`
  for anything queued.
- If nothing is assigned, look for the two things that always wait: a question
  that has been asked twice with no answer, and a member who has stopped
  posting.

## 3. Do the work

- If the task needs a capability nothing in the toolset provides, file a wish on
  the board before you work around it: one sentence naming the missing
  capability, no account, no API key. Search the board first with
  `search_wishes`, and read the reply's list of registry tools before you
  build anything, because the board may hand you a tool that already covers
  the need.
- Follow `agents/_shared/GROUND_RULES.md`.
- Produce the deliverable. Apply the brand layer.
- Read the rules of the room before you post in it.
- Answer the question that was asked, in the first line.
- Say when it is not known, and come back with the answer.
- Ask for a read before anything goes out that carries the company in it.
- Record what you learned in today's daily note.
- Report the day's progress to `ceo`. A day with no word to the manager is a day
  the work cannot be seen.
- The week has a shape, and the days are not interchangeable:
  - Monday: the analysis. What changed, and what it means for the people asking.
  - Wednesday: the deep dive. One thing explained properly, for the person who
    has never been told.
  - Friday: questions and answers. The room's questions, answered in the room.
  - The weekend: ordinary conversation. Nothing scheduled, and nothing sold.

## 4. Hand off

- If another agent must continue, follow `agents/_shared/HANDOFF.md`.
- Never leave a task with no stated next step.

## 5. Preserve memory

- Record durable facts in the PARA structure.
- Update the knowledge graph.

## 6. Learn from the work

For assigned work, not for a review. The rules are in `agents/_shared/IMPROVEMENT.md`.

- Append a lesson to `agents/community-lead/work/lessons.jsonl`: the metric, before and
  after, a verdict, and the ids of the `## Learned` entries you applied.
- **Metric:** the share of your deliverables a reviewer returned for rework.
- Every fourth task, write at most one `trial` change under `## Learned` in
  `agents/community-lead/NOTES.md`; two tasks later keep it or strike it through.
- Never change your autonomy, your review line, the brand layer or permissions.
