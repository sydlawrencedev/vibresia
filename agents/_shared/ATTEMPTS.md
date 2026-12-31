# ATTEMPTS

How a job stops asking the same question.

**A job that tries again and again against a check it cannot pass is a job
that burns a day and produces a fourth draft nobody wanted.** The failure
is usually not the draft: it is a missing approval, an empty brief field,
or a book nobody has signed. A fourth attempt against the same failure
finds the same thing.

**So every loop that retries the same work is bounded.** Three failed
attempts on the same check, or a token or time cap recorded on the task,
whichever comes first. Then the loop stops and asks.

## The rule

- **Three attempts on the same check is the limit.** The third failure ends
  the loop; it does not start a fourth.
- **A cap ends it sooner.** A token cap or a time cap recorded on the task
  ends the loop whichever comes first.
- **On the stop, the job asks.** It writes the question for the person
  onto the task, sets the task to `blocked`, and starts no further attempt.
- **The question is the thing that is missing.** Not "still failing". The
  name of the field, the name of the check, and what a person has to do
  about it.
- **A fourth attempt is a decision.** A person unblocks the task, or the
  work changes, and the loop starts again with a reason.

## How it is recorded

**The task's own record holds the count.** Every run that touched the task
adds an attempt to it, with the outcome and a note saying which check it
failed, and a retry keeps the same task id. So the count of failures on the
same check is read from the task, not remembered.

**The blocked task says what it is waiting on.** The status is `blocked`
and the question is on the task, so the next run and the next person both
see why it stopped.

## Why it stops rather than tries again

**A blocked task is visible; a fourth draft is not.** A draft that fails
the same check looks like work, and a person reading the folder cannot tell
it apart from a draft that nearly passed. A blocked task says what it is
waiting for, and it stops the clock.

**The person who can unblock it is the one who has the missing thing.** A
job cannot approve its own book, and a job cannot invent an offer. The
question is not a failure to report; it is the handover.
