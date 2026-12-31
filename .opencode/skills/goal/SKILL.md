---
name: goal
description: >
  What the whole project is trying to achieve, the steps between here and
  there, and which one comes next. Use this skill when somebody asks
  "what now", "what should I do next", "how do I get started", "what is
  this kit for", or when the assistant has just installed Luros and needs
  to say what happens next. Also use for "run luros setup doctor",
  "check my Luros setup", and requests to repair incomplete setup. It reads the project's own reports to work
  out what has already run, so the answer is never out of date.
---

# The goal

The kit is a marketing team in the project. This is what the team is
for, and what it does next.

## Setup doctor

For "run luros setup doctor" or a request to check or fix setup, read the
**Setup doctor** section of `https://luros.app/install.md` and carry it through
inspection, repair and rechecking. This is an assistant workflow; store installs
need no `luros` executable. Read the project’s saved module selection and verify
access through the store. Check only selected modules and their applicable shared
jobs. Unselected modules are skipped, never missing dependencies. Preserve saved
answers, project edits and verified outputs; resume incomplete jobs and check the
live scheduler before adding a trigger. Do not turn intentional pauses back on.

If the recipe cannot be read, report that blocker rather than inventing a repair
procedure. Do not claim health from installed files alone: applicable connections,
job outputs and enabled schedule triggers must be verified. Report repairs,
remaining blockers and checks that could not be verified.

## Where it comes from

**The kit reads the project's own reports.** Every routine and every
playbook says where it writes what it produces, and a file in that place
is the evidence that it ran. So the position in the journey is worked out
from what is on disk, not from a list somebody ticks. There is no
checklist to fall out of date.

## The steps

1. **Install the kit.** The files are in the project and the licence is checked.
2. **Answer the questions about the project.** The website, what the business
   is, which modules, and the goal. The answers go in `.agents/project.config.json`
   and are never asked again.
3. **Run the module's first job, and write the lesson.** Record the result
   and the lesson in the owning agent's `work/lessons.jsonl`, so later runs
   use what this project taught it. Then add the rest of the module.
4. **Run the playbooks, in the order they depend on each other.** Measurement
   first, because everything else is judged against it. Then positioning, the
   waitlist, the launch, the social week, the search and conversion work, and
   the home page and delight work last.
5. **Run the routines, each on its own clock.** Daily, weekly, fortnightly,
   monthly, quarterly. They are the work that keeps the site honest.
6. **Write the trigger, so the routines run without you.** The trigger runs the
   runner each routine ships, from the project root:
   `node scripts/run-served-routine.mjs --capability <slug> --routine <name>`.
   Preview the trigger; activate and verify it as part of authorised setup. A trigger
   that starts before the work is in place produces reports about a kit that
   is not doing anything yet.
7. **Keep the kit current.** Run the store's install line again, and then the
   helper bootstrap for the parts that changed. It brings the project back in step
   with the current parts, and never overwrites a file the project changed.

## How to read the position

**Read the project's own record.** It is what every routine writes, so it is
never out of date:

```bash
cat .luros/setup-progress.json
```

That says every job, its phase, whether it ran, what it produced and, when
it could not run, what was missing. The playbooks write under `docs/playbooks`,
the routines under `docs/routines`, and the trigger is `.luros/crontab` or
`.github/workflows/luros.yml`.

**`luros goal --json` prints the same thing** when the kit is installed on
the machine, which is what the desktop app and a local install give you. **A
store install has no `luros` command**, so the project's own record is the
route, not a fallback.

## What is not allowed to happen on its own

**Nothing is published, nothing is spent, and nothing is subscribed to
without the person.** The kit prepares the work and the person approves it.
That is the rule every routine carries in its own frontmatter, and it is
the rule that makes the kit safe to run on a schedule.

## Setup is complete when the work is running

After the first result, continue through the applicable playbooks, run every
applicable routine once, and create and verify its recurring schedule. Do not
stop to offer the remainder as future work. Read the selected capabilities
and deduplicate shared jobs; do not activate unrelated free add-on work.
A completed audit counts as that routine's first run. Repeat only when a job
requires it or a correction is needed.

Keep per-job evidence in `.luros/setup-progress.json`: job id, phase, status,
output path, run time and blockers. Record active scheduler IDs, timezone
and next run, checking for duplicates on resume. A local schedule file alone
does not prove the trigger is active; inspect the scheduler or enabled workflow.
No-data or credential failures are blockers, not successful first runs.
Continue independent jobs and name blocked or explicitly deferred work.
Installation and a successful module load mean access is ready. Setup is
complete only when all applicable outputs, first runs and schedules are verified.
Every first run keeps its normal publishing, spending and communication review
boundaries. Nothing in setup expands those permissions.
