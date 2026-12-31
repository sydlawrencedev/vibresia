# SHIPPING

**Every run ends the same way: the work it made goes onto a branch and into a
pull request, or the run says why there was nothing to ship.** This is the last
step of a run, and it is not a deploy. Merging and deploying stay with a person.

The routine that sends you here says the same thing in one paragraph. This is
the detail.

## The rule

- **A pull request is the review, and review is the point.** The run moves its
  own work into review; it never moves it into done.
- **Never commit to the default branch.** Not `main`, not `master`, not
  whatever the project calls it. If the run starts on it, make a branch first.
- **Never force-push, never merge, never tag and never release.** A run that
  merges its own pull request has skipped the only step this contract exists to
  protect.
- **One pull request per run**, unless the routine says its unit is smaller,
  as `github-issue-triage` does with one issue per pull request.
- **If the run changed nothing, there is nothing to ship.** Say `SHIP=none` and
  stop. An empty commit and an empty pull request are noise somebody has to
  read.

## The six outcomes

Report exactly one line at the end. It is what the person reads when the run
finishes.

| Line | When |
|---|---|
| `SHIP=pr <url>` | The branch is pushed and the pull request is open. |
| `SHIP=branch <branch>` | The branch is pushed, and no pull request could be opened. Include the compare URL the push printed. |
| `SHIP=local <branch>` | The commit is on a local branch and was not pushed: no remote, no network or no credential. |
| `SHIP=none` | The run changed no file. |
| `SHIP=not-a-repo` | The project is not a git repository. The routine's own handoff is the output. |
| `SHIP=blocked <reason>` | The work exists and could not be shipped: a failed check, a rejected push, a protected branch, a secret in the diff. Say what would unblock it. |

`SHIP=pr` is not "done" and not "live". The change is in review.

## What to commit

**Only the paths this run changed.** Stage them by name. `git add -A` and
`git commit -a` sweep up somebody else's work, and the person reviewing the
pull request cannot tell which changes were the run's.

Never commit:

- a `.env` file, a token, a key, a credential, a cookie or a `*.pem`;
- a file the routine says is not committed, such as the keyword harvest's
  report and the error check's report;
- a generated export, a recording or a build artefact that the project ignores;
- anything that was already modified when the run started. Check
  `git status --porcelain` before the first edit, and leave those paths alone.

If the staged diff contains something that looks like a secret, stop. Unstage
it, report `SHIP=blocked`, and say which path and what it matched. The project
may have its own secret scanner; run it if it does.

**A pull request is not a publication.** For a draft-only routine, the pull
request carries the drafts. Nothing in it has reached a customer, a CMS, an ad
account or a social account until a person merges it and the project deploys
it.

## The steps

### 1. Check the repository

```bash
git rev-parse --is-inside-work-tree
git status --porcelain
git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null || echo main
```

The first command decides between `SHIP=not-a-repo` and the rest. The second
is the list of changes that are not the run's. The third is the default branch,
and `main` is the fallback when the remote head is not set.

### 2. Make the branch

```bash
git switch -c "luros/<routine>-<YYYY-MM-DD>"
```

If the run is already on a branch the harness or the project made, use that
branch and do not make a second one. If the routine names its own branch
convention, its rule wins.

### 3. Stage only the run's files

```bash
git add -- <path> <path>
git diff --cached --stat
```

Read the stat before committing. A file the run did not touch is a file that
does not belong in the pull request.

### 4. Commit

```bash
git commit -m "<routine>: <what changed>" -m "<the evidence, one or two lines>"
```

The subject says what changed, in the routine's own words. The body says what
the run read and what it checked. A commit message that says "update" is a
commit nobody can review six months later.

### 5. Push the branch

```bash
git push -u origin HEAD
```

A rejected push is not a reason to force it. Run `git fetch origin`, read why,
and report `SHIP=blocked`. To check the branch reached the remote:
`git branch -r --contains <sha>`. If there is no remote or no network, report
`SHIP=local <branch>` and keep the commit.

### 6. Open the pull request

```bash
gh pr create --base "<default>" --head "<branch>" \
  --title "<the commit subject>" --body-file <the body file>
```

The body has five short sections:

```markdown
## What changed
<two or three lines, the routine and the date>

## Why
<the finding the run acted on, with its evidence>

## Checks
<the commands, and what they printed>

## What a reviewer should look at
<the risky part, and anything that was not verified>

## What this run did not do
<the parked items, the checks that could not run, the follow-ups>
```

To read it back: `gh pr view <branch> --json url,state`.

If `gh` is missing or not authenticated, do not install it and do not go
looking for a token on disk. The push prints the compare URL; report
`SHIP=branch <branch>` with that URL. If the host is not GitHub, push the
branch and give the host's create-pull-request URL the same way.

## When the project has its own ship helper

Use it for the worktree and the branch, then open the pull request from the
branch it pushed. A helper that prints `STATUS=pushed` has pushed a branch; it
has not opened a pull request and it has not landed anything. Do not treat its
status as `SHIP=pr`.

A helper that commits in a dedicated worktree may use `git add -A` there,
because that tree holds only the run's work. That is the exception, and it only
holds inside the worktree.

## On GitHub Actions

A workflow that runs a routine needs two permissions, or the push and the pull
request will both fail:

```yaml
permissions:
  contents: write
  pull-requests: write
```

Give `gh` the workflow token, and never print it:

```yaml
env:
  GH_TOKEN: <the workflow token>
```

A pull request opened with the workflow token starts its workflow runs in the
approval-required state. That is expected: it is the review.

## When not to ship

- **Nothing changed.** `SHIP=none`.
- **The project is not a repository.** `SHIP=not-a-repo`. Do not run `git
  init` in somebody's project to make this step work.
- **A check failed and could not be fixed.** Revert that file, keep the rest,
  and report `SHIP=blocked` with the check and its output. Never open a pull
  request whose checks you know fail.
- **The only changes are secrets or ignored artefacts.** Unstage them and
  report `SHIP=none`, naming what was left out.
- **The push is rejected.** Report `SHIP=blocked` with the reason. A protected
  branch is doing its job.

## What not to do

- Do not `git push --force`, `git push -f` or `git push --no-verify`.
- Do not merge, squash-merge, rebase-merge or close the pull request.
- Do not approve your own pull request.
- Do not open a pull request from a fork, or into a branch you do not own.
- Do not include a token in the body, the diff, the commit message or a log.
- Do not claim the change is live. A pull request is in review.
