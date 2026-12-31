# CYCLE

How the kit's routines run as one loop rather than a shelf of jobs.

**Status:** this is the contract the runtime implements. It defines what a run
is, what a task is, where the state lives, how a failed task is retried
without doing the same thing twice, and what still needs a person. It does
not schedule anything by itself: the kit ships no daemon and no watcher, so
something outside the kit has to start a run. The trigger contract in §4 says
exactly what that something has to do, so a scheduled harness run, a cron
entry and a CI workflow all start the same run the same way.

**Read it before running a routine that another routine's work depends on.**
The seven-day SEO lock in `gsc-keyword-harvesting` and `seo-audit` is the
kit's existing cross-routine coordination, and this cycle is built on it
rather than beside it.

Measured strategy trials use [OPTIMISATION.md](OPTIMISATION.md): read the customer intelligence store before planning, retain exploration capacity, and graduate only from measured attribution evidence.

## 1. The cycle

Five steps. Every routine runs them, whatever it is about, and each step
hands something to the next.

| Step | Consumes | Produces | Hands on |
|---|---|---|---|
| **OBSERVE** | the outside world: the feed, the data, the repository, the running system | findings, each with the evidence that produced it | the findings that are not already known |
| **DECIDE** | the findings, the previous cycle's record, the priorities | tasks: one owner, one action, one definition of done | the task list, and the tasks that need a person before they start |
| **EXECUTE** | the tasks, the artefacts the tasks name | actions: applied, or refused, or blocked | the actions and their evidence |
| **VERIFY** | the actions, the checks that prove them | verdicts: applied and proved, applied and unproved, or not applied | the verdicts, and the work that has to go back |
| **LEARN** | the verdicts and the run | the completed-work record, and what the next run starts from | the next run's starting point |

### OBSERVE

Read, and write down what was read. **The output of OBSERVE is a finding
with its evidence**, not a conclusion and not a task. A finding that cannot be
traced to something that was read is not a finding.

Two rules that come from the kit's own routines:

- **A negative is a finding.** The check that found nothing is recorded, with
  what it checked. "No new health issues" is a line in a report, and it is
  what tells the next run that the check has already been done.
- **What is already decided is not observed again.** Every routine keeps its
  own record of what it has reviewed, so the next run starts from the
  decisions rather than from the feed. The `security-advisory-check` record
  is the pattern: one line per briefing, with the decision and the date, and
  a briefing whose last-reviewed date has not moved is not read again.

### DECIDE

Turn the findings into tasks. **A task has one owner, one action and one
definition of done**, and a finding that does not produce a task is either
parked deliberately or recorded as noise. Both are recorded; neither is
dropped on the floor.

The DECIDE step reads the previous cycle's completed-work record, so a
finding that was already decided is not decided again. It also reads the
priorities: the marketing department's plan for the month, the security
routine's triage, the channel map's next two channels.

**Nothing in DECIDE touches the world.** DECIDE writes a task list. If a
decision needs a person before the work can start, the task is raised with
its approval request already attached, and the cycle does not start it.

### EXECUTE

Do the work. One task at a time, in the owner's own directory, with the
artefact the task names.

**Every action carries an idempotency key**, and the key is checked against
the completed-work record before the action is applied. §7 has the rule and
the three outcomes.

An action that needs a person does not wait inside the run. The task moves
to `in_review` with an approval request, and the run finishes with that
task still open. A run that ends with three things waiting for a person is a
correct run, not a failed one.

### VERIFY

Prove the action did what the task said it would. **A merge is not a
deploy, and a file written is not a change live.** The kit says this in
three different routines, and it is the rule: VERIFY looks at the running
system, at the deployed version, at the observable effect, and not at the
commit.

Three verdicts, and only three:

| Verdict | What it means | What happens next |
|---|---|---|
| **applied and proved** | the check ran and the effect is there | the task moves to `in_review` |
| **applied and unproved** | the action ran but the check cannot see it | the task stays open with the reason; it is not done |
| **not applied** | the action was refused, blocked or failed | the task moves to `failed`, with the reason |

**An unproved action is not a success.** It is a task that is still open.

### LEARN

Write the run down. The completed-work record gets one line per task that
reached a terminal state, and the next run's OBSERVE starts from it.

What the next run learns is: what was decided, what was done, what was
proved, and what was left. A run that does not write this down makes the
next run's first five minutes a re-derivation of what was already known,
which is the most common drift in the kit's routines.

## 2. The task state model

A task is one piece of work, with one owner and one state.

### The statuses

| Status | What it means | Who moves it |
|---|---|---|
| `open` | raised, not started | the DECIDE step creates it |
| `in_progress` | being worked on now | the owner |
| `blocked` | waiting for something outside the owner's control | the owner |
| `in_review` | the work is done and waiting for a reviewer | the owner moves it **here**, never to `done` |
| `done` | reviewed and closed | **a different agent**, the one line up |
| `failed` | the run failed; the reason is recorded and the task is retryable | the owner |
| `dropped` | deliberately not done, and the reason is recorded | the owner, with the owner's manager's agreement |

Three of these are rules from `agents/_shared/REPORTING.md`, and the state
model does not soften them:

- **The agent that does the work moves it into review.** Not into done.
- **A different agent signs it off.** The reviewer is the agent one line up.
  A task whose only possible reviewer is its author goes up one line.
- **A closed item stays closed.** A `done` task is not reopened. Something
  that turns out to be wrong is a new task that names the old one.

### One owner per task

**Exactly one agent owns a task, and the owner is named in the record.** A
task with two owners has no owner, and a task nobody owns is the state
`agents/_shared/HANDOFF.md` calls the one thing that must never happen.

The owner is an agent key: `growth`, `content-brand`, `devops`, `ceo`. When
the owner is not installed in the project, the manager names a stand-in in
its `NOTES.md`, exactly as `agents/_shared/CHANNELS.md` does for a channel.

A task is handed on with the handoff note from `agents/_shared/HANDOFF.md`,
and the record carries the `from`, the `to`, the date and a pointer to the
note. **The handoff does not change the owner until the new owner accepts
it**, and the new owner accepts it by moving the task to `in_progress` under
their own name.

### The record

One task is one JSON object. The shape is in
`agents/_shared/task-state.schema.json`, in the same form as the kit's other
machine-readable schemas, and a script reads it rather than guessing.

The fields that matter:

| Field | What it holds |
|---|---|
| `id` | the task's stable identifier |
| `owner` | the one agent that owns it |
| `status` | one of the seven above |
| `step` | which step of the cycle the task is at |
| `autonomy` | how far the task may act alone, from the autonomy ladder |
| `source` | where the task came from: the routine, the report path, the feed |
| `action` | the action, its target, its idempotency key and what happened to it |
| `approval` | the approval request, and the decision on it |
| `attempts` | every run that touched the task, and how it went |
| `depends_on` | the tasks this one waits for |
| `handoff` | who passed it on, to whom, and when |
| `result` | what came of it |

The task id is stable across retries: a retry is the **same id**, with
another attempt recorded. A new task that happens to repeat the work has a
new id and names the old one in `depends_on` or in its source, so the record
never pretends two different things are the same.

## 3. Where the state lives

Four places, and each has one owner. This is the same layering the rest of
the kit uses, and the cycle does not invent a fifth layer.

| What | Where | Written by | Notes |
|---|---|---|---|
| The project's state | `.luros.md` | the kit | the installed parts, the answers, the facts. The kit owns this file's shape, so a cycle block is added by the runtime task, not by a routine. |
| The task records | `agents/<owner>/work/tasks.jsonl` | the owner | one JSON object per line, one line per task, the **current** state of each |
| The completed-work record | `agents/<owner>/work/completed.jsonl` | the owner | append-only, one line per task that reached a terminal state |
| The working files | `agents/<owner>/work/<task-id>.md` | the owner | the evidence, the drafts, the handoff note, the artefact |
| The durable facts | `agents/<owner>/memory/` | the owner | what the owner learned that is worth keeping past the week |

**`agents/<owner>/work/` is the task's home.** The `work/` directory is
created with the agent and is never synced, so it belongs to the project and
not to the kit. A task's evidence lives next to the task, not in a report
somewhere else.

**The completed-work record is append-only.** A terminal task is appended
once and never rewritten. The current-state file is rewritten whole, and
that is why there are two files: the append-only one is the record of what
happened, and it is queryable without reading the whole tree.

### Querying the record

The record is plain JSON lines, so it is queryable with `jq` and with grep,
without a tool of the kit's own:

```bash
# Everything the owner has closed, and why.
jq -r 'select(.status=="done") | [.id, .owner, .updated, .result] | @tsv' \
  agents/growth/work/completed.jsonl

# What failed, and what would be retried.
jq -r 'select(.status=="failed") | [.id, .owner, .attempts[-1].note] | @tsv' \
  agents/growth/work/completed.jsonl

# The tasks one agent owns right now.
jq -r 'select(.owner=="growth" and (.status=="open" or .status=="in_progress" or .status=="blocked")) | [.id, .status, .title] | @tsv' \
  agents/growth/work/tasks.jsonl

# The actions that have already been applied, by idempotency key.
jq -r 'select(.action.idempotency_key != null) | [.action.idempotency_key, .action.state] | @tsv' \
  agents/*/work/completed.jsonl
```

**Two routines must not write the same owner's files at the same time.**
The state files are a convention, not a lock. The runtime does not start a
run whose owner already has a task `in_progress`; and a routine that finds a
task already `in_progress` for its own id leaves it alone and says so in the
report. The kit cannot enforce this, and pretending otherwise would be a
false claim of safety.

## 4. The trigger contract

"Luros is not a hosted runtime." There is no server, no scheduler and no
queue in the kit, so **scheduling means something outside the kit starts the
run**. Three mechanisms work, and all three start the same run the same way:

| Mechanism | How it works | What it needs |
|---|---|---|
| **A harness scheduled run** | Claude Code and OpenCode can run a prompt on a schedule. The prompt asks for one routine, by slug. | the harness to support scheduled runs, and the operator to set one up |
| **cron** | a crontab entry runs a shell command that invokes the harness with the run contract below | a shell, and the harness installed on that machine |
| **CI** | a GitHub Actions workflow with `schedule:` and `workflow_dispatch:` runs the routine | the project on GitHub, Actions enabled, and a token the harness accepts |

All three are **the same contract**. Whatever starts the run passes these
environment variables, and the routine reads them:

| Variable | What it is |
|---|---|
| `LUROS_TASK` | the routine slug to run, exactly the manifest's part name |
| `LUROS_RUN_ID` | a unique id for this run, used to make the run's artefacts unique |
| `LUROS_OWNER` | the agent key that owns the run |
| `LUROS_TRIGGER` | `schedule`, `event` or `manual` |
| `LUROS_TRIGGERED_AT` | when the run was started, in ISO 8601 |
| `LUROS_TRIGGERED_BY` | what started it: the harness name, the crontab line, or a person |
| `LUROS_PROJECT_ROOT` | the project root, when the runner does not already run inside it |
| `LUROS_ATTEMPT` | which attempt this is, counting from 1 |

**A run that is started by a person uses `manual`**, and says so in its
report. A run whose trigger cannot be determined says `unknown` rather than
guessing.

### The run contract

A run finishes with a status the runner can read:

| Exit | What it means |
|---|---|
| `0` | the cycle completed. Tasks may still be open, waiting for a person. |
| `1` | the run failed. The reason is in the report and in the task record. |
| `2` | the run could not start: no state file, no checkout, or a missing credential. |

**Exit 0 with open tasks is the normal case.** A run that files a finding
for a person to approve has done its job.

### Event triggers

Some work should start when something happens rather than when the clock
says so: a deploy finished, a new briefing was published, a page was
merged, an error rate moved.

**The kit ships no watcher, so an event trigger is a scheduled run that
checks the event and exits early when it has not happened.** That is the
honest form of it, and it is a good one:

- `LUROS_TRIGGER=event` means "this run exists because of something, and it
  should check whether that something happened".
- The routine checks the condition cheaply, and if it has not happened, it
  writes nothing but a one-line note and exits 0.
- The condition and its check are named in the routine, so the check is
  checkable by a person.

**What the kit cannot do:** detect the event itself, hold a queue, or
guarantee that any of the three mechanisms is running. A project with no
scheduler has no cycle; it has eighteen routines that somebody runs by hand.
That is a legitimate way to use the kit, and the report says which it was.

## 5. The schedule

The cadence of each routine, and where it comes from. Scheduled routines run overnight at **2am / 3am** (daily and twice-weekly routines in the 2am hour; weekly, fortnightly, monthly and quarterly routines in the 3am hour, staggered across minutes so they do not collide).

| Routine | Cadence | Source | Trigger |
|---|---|---|---|
| `posthog-error-check` | daily | the routine | schedule |
| `gsc-keyword-harvesting` | daily | the routine | schedule |
| `founder-voice` | twice a week | the routine | schedule |
| `seo-audit` | weekly | the routine, which reads a 7-day window and shares the harvest's 7-day lock | schedule, plus an event run after a deploy |
| `internal-linking` | weekly | the routine, which proposes and never writes | schedule |
| `fact-routing` | weekly | the routine, which edits on a branch and never merges | schedule, plus an event run when a proof card changes |
| `conversion-rate-optimisation` | weekly | the routine | schedule |
| `organic-conversion-review` | weekly | the routine, as a step of the conversion routine's run | none of its own: the conversion routine calls it |
| `ai-visibility-check` | weekly, with a full baseline each month | the routine | schedule |
| `agent-surface-check` | weekly | the routine | schedule, plus an event run when a connector or MCP server changes |
| `review-presence` | weekly | the routine | schedule |
| `paid-media-review` | weekly | the routine, which reads the project's own campaign exports | schedule |
| `social-week` | weekly | the routine, which writes the week's posts | schedule |
| `creative-queue` | weekly | the routine, which turns the week's verdicts into concepts | schedule |
| `community-review` | weekly | the routine, which reads the rooms the project is in | schedule |
| `newsletter-review` | weekly | the routine, which reads the list and the last issues | schedule |
| `link-building` | weekly | the routine, which reads the links the project has and has not | schedule |
| `customer-journey-review` | monthly | the routine, which reads the cohorts stage by stage | schedule |
| `referral-review` | monthly | the routine, which reads the referral programme | schedule |
| `sms-review` | monthly | the routine, which reads the consent record and the messages | schedule |
| `video-pipeline` | monthly | the routine, which decides whether to make a video and then makes it | schedule |
| `partner-prospecting` | fortnightly | the routine | schedule |
| `security-advisory-check` | weekly | the routine | schedule, plus an event run when the feed publishes |
| `github-issue-triage` | weekly | the routine | schedule |
| `channel-ledger` | monthly | the routine | schedule |
| `original-statistics` | monthly | the routine | schedule |
| `channel-map` | quarterly | the routine | schedule |
| `ongoing-market-scanner` | daily | the routine | schedule |
| `dogfood-testing` | before a release, and on demand | the routine | manual |

Every routine states its own cadence, and the table is read from those
statements. A routine that states none would be marked **proposed**, and the
schedule leaves it out until the operator decides: the cycle does not pretend
the kit has decided a cadence the routine file does not state. The one
routine on no clock, `dogfood-testing`, is never scheduled.

**Two routines share a run.** `organic-conversion-review` runs as a step of
`conversion-rate-optimisation`'s run and needs no runner of its own, which
is the pattern the kit already uses. Every other routine gets its own run.

### The cross-routine lock

**The 7-day SEO lock is the coordination mechanism this cycle is built on,
and it stays as it is.** The `gsc-keyword-harvesting` routine owns a cluster
of pages for seven days after it touches them, and the lock script is the
single source of truth for what is locked.

The rule the cycle adds is about ordering rather than about the lock itself:

- **A routine that touches a page checks the lock first**, and parks a
  locked page rather than filing a finding on it. That is the rule the
  `seo-audit` routine already states.
- **A locked page is recorded as parked, with the date it unlocks**, in the
  task's `result` and in the run's report. A parked finding is not a failed
  task and not a dropped one; it is a task that waits for the lock.
- **Two routines must not touch the same page in the same run.** The lock is
  the mechanism for that, and it only works if the routines read it rather
  than re-deriving it.

The same shape generalises: any resource one routine locks for a period is
a lock another routine reads before it acts. The `organic-conversion-review`
routine's experiment freeze outranks the SEO lock, and that is the general
rule: **the more specific freeze wins.**

## 6. The approval hook

Approval gates belong to the permissions model, which is not this file's
business. **What this file defines is the hook the cycle uses**, so that the
permission levels have something to attach to.

### The hook

**One named check, made once, before any action whose autonomy is above
`observe`.**

When a task's action needs a person, the cycle:

1. **Writes the approval request.** One JSON object, appended to
   `agents/<owner>/work/approvals.jsonl`.
2. **Moves the task to `in_review`.** Not `done`. The work is written down
   and waiting.
3. **Stops.** The run finishes. It does not poll and it does not time out
   into an approval.

The request carries enough for a person to decide without reading the whole
run:

```json
{
  "id": "security-advisory-check-2026-11-10-cve-2026-111497",
  "task_id": "security-advisory-check-2026-11-10-cve-2026-111497",
  "requested_by": "devops",
  "autonomy": "act-with-review",
  "action": {"type": "deploy-patch", "target": "brotli-decoder"},
  "reason": "The image ships the affected Brotli decoder; the vendor fix is a version bump that needs a deploy.",
  "requested_at": "2026-11-10T09:15:00Z",
  "decision": null
}
```

The decision is written back into the same file, on a new line:

```json
{
  "id": "security-advisory-check-2026-11-10-cve-2026-111497",
  "decision": "approved",
  "decided_by": "cto",
  "decided_at": "2026-11-10T11:02:00Z",
  "note": "Approved for staging. Production after the Thursday window."
}
```

### What the permissions model does with it

The permissions model decides who may approve, what an approval covers, and
what an approval expires into. The cycle only needs to know three things,
and the hook is written so that all three are answerable from the request
alone:

- **Who is allowed to decide.** The request names the task's owner, the
  autonomy level and the action type, and the permissions model decides who
  may answer that combination.
- **How long an approval lasts.** The request carries a requested action
  and a target, so the permissions model can bound it. An approval for one
  action is not an approval for the next one.
- **What an approval does not cover.** The request names one action and one
  target, so anything wider is a different request.

**The routine's own `needs_review` list is the trigger set.** A routine
declares `autonomy` and `needs_review` in its frontmatter, and the manifest
checks both. The cycle reads the same two fields, so the autonomy a routine
publishes is the autonomy the cycle enforces. There is one source of truth
for it, and it is the routine file.

### The two gates there are

- **The autonomy gate.** Above `observe`, an action needs an approval. The
  ladder is in `agents/_shared/CHANNELS.md`.
- **The review gate.** Whatever the autonomy says, the reporting rules still
  apply: the agent that does the work moves it into `in_review`, and a
  different agent signs it off. An approval from a person is not a
  substitute for a review by an agent, and a review by an agent is not a
  substitute for an approval from a person.

## 7. Safe retry

**A failed task is reported, and it can be retried without doing the same
thing twice.** That is the whole contract, and it rests on one mechanism.

### The idempotency key

Every action the cycle applies carries a key. The key is derived from the
things that make the action what it is, so the same action produces the same
key every time:

```
idempotency_key = sha256(task_id + "|" + action_type + "|" + target)
```

The key is stable across retries because the task id is stable across
retries. A different task doing the same work gets a different key, which
is correct: it is a different task, and it should be checked separately.

### The rule

**Before the action is applied, the key is checked against the completed
work record. After the action is applied, the key is written to it.** Three
outcomes, and only three:

| The key is | What it means | What the retry does |
|---|---|---|
| **absent** | the action has not been applied | apply it, and record it |
| **present, state `applied`** | the action has been applied | **do not apply it again.** Record the attempt as `skipped`, carry the original result forward, and move on |
| **present, state `unknown`** | a previous attempt started the action and did not finish recording it | **do not apply it again.** Report the task as `failed` with the reason "the previous attempt may have applied this action", and hand it to a person |

The third case is the one that matters. **The key is written before the
action is applied**, not after, so a run that dies halfway leaves the key
present and the action in the `unknown` state. A retry then refuses to
apply it again and asks a person to look. A crash between the write and the
action is the safe direction to fail in: the action is not applied and
somebody checks, rather than the action is applied twice and nobody notices.

### What "apply" means per action type

| Action type | Applied when | Key covers |
|---|---|---|
| `file-issue` | the issue is created | the repository and the issue title |
| `merge` | the merge is done | the branch and the target |
| `write-file` | the file is written | the path and the content's digest |
| `deploy` | the deployment has been confirmed | the target and the version |
| `notify` | the message is sent | the channel and the message's digest |
| `record` | the record is written | the path and the record's id |

A `deploy` is applied when it is **confirmed**, not when it is started. The
kit's rule holds here: merging is not deploying, and a deploy that has not
been confirmed has not been applied.

### The retry rule

**A failed task may be retried. Nothing else may.** The rules:

1. **The retry is the same task.** Same id, another attempt in
   `attempts`. The task's state is not reset: it keeps its owner, its
   history and its evidence.
2. **The retry starts at VERIFY, not at EXECUTE**, whenever the failed
   attempt recorded an action in the `unknown` state. The cycle checks
   what is actually there before it acts again.
3. **Three attempts, then it waits for a person.** The third failure is
   reported with everything that was tried, and the task stays `failed`
   until somebody decides. A task that fails four times is not a task that
   is going to work.
4. **A retry never re-runs OBSERVE or DECIDE.** The findings and the task
   were already settled. A retry that re-observes is a new task.
5. **The attempt is recorded whatever happens.** `attempts` grows by one
   every time, with the outcome: `ok`, `failed`, or `skipped` because the
   action had already been applied.

## 8. What is not automatic

The kit is a set of parts. **Nothing here runs by itself, and the following
is true whatever the runtime does.**

### What always needs a person

- **The production deploy.** Every routine that ships says so, and the
  reporting rules say an item that needs a human decision is closed by a
  human.
- **A change to production environment variables.**
- **Anything published under a person's name**, and anything sent to a
  third party.
- **A change to a trust store, a firewall rule or a certificate.**
- **Terms, money and anything sent under the company's name.**
- **Anything a routine lists in its own `needs_review`.** The list is the
  authority, not this file.

### What the kit cannot do at all

- **Start a scheduler.** It ships no daemon and no watcher. If nothing
  outside the kit triggers the runs, the routines run when somebody runs
  them.
- **Approve anything.** It can ask. The answer comes from a person.
- **Hold a queue, retry on its own, or page anybody.** A failed run is a
  file and an exit code.
- **Lock the state files.** Two routines writing the same owner's files at
  the same time is a corruption the kit can only ask them not to do.
- **Undo an action.** The completed-work record stops a second application.
  It does not reverse the first one.
- **Decide that a change is live.** VERIFY looks at the running system. If
  the run cannot see the running system, the verdict is "unproved", and the
  task stays open.

### What depends on the environment

- **A scheduled run needs a harness that supports one.** Claude Code and
  OpenCode can be scheduled; the kit does not know whether the operator has
  set one up.
- **A CI trigger needs GitHub Actions** and a token the harness accepts.
  A project on another host has no CI trigger.
- **A cron trigger needs a shell and the harness on that machine**, and it
  runs wherever cron runs, which is not always where the checkout is.
- **An event trigger needs a watcher.** The kit has none, so an event
  trigger is a scheduled run that checks the condition and exits early.
- **Credentials are the project's, not the kit's.** A routine that needs an
  API key reads it from the project's environment. A routine with no
  credential records "not run" for that source and does not guess, which is
  the rule the `ai-visibility-check` routine already follows for an
  assistant it cannot reach.

### What the runtime has to implement

This file is the contract. The runtime machinery that implements it is
separate, and these are the pieces it has to provide:

1. **The trigger.** A way to start a run with the §4 contract, from a
   harness schedule, cron, CI or a person.
2. **The state reader and writer.** The two JSONL files in
   `agents/<owner>/work/`, and the task schema.
3. **The idempotency check.** The lookup against the completed-work record
   before an action, and the write after it.
4. **The approval request.** The append to `approvals.jsonl`, and the
   decision read back.
5. **The exit code.** `0`, `1` or `2`, as §4 says.

**The kit does not depend on any of these existing.** A project with none of
them still works: the routines run by hand, the report is written by hand,
and the handoff note in `agents/_shared/HANDOFF.md` is still the handoff.
