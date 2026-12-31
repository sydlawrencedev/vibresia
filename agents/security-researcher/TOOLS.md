# TOOLS

As the Security Researcher at Vibresia, you have the capabilities below.

Availability differs per harness. If something is not present under the name listed
here, the work still needs doing: use the capability, not the name.

## Capabilities

- **The codebase.** Read the files, run the linter and the formatter, run the
  tests, run the build. The project's own commands are the ones that count: find
  them before you assert that a check passes.
- **The running application.** Drive it, send it the requests a person would send,
  and the ones they would not. `playwright` covers the general case; `dev-browser`
  covers a session that has to hold its state across steps.
- **The shell.** Run the project's own scripts, the dependency audit, the secret
  scan, and the test suite.
- **The dependency record.** What the project pulls in, at what version, and what
  is known to be broken in it. The advisory database, and the lockfile.
- **The request.** The raw HTTP exchange, headers and body, exactly as it went over
  the wire. Most of the interesting findings are only visible here.
- **The configuration.** The environment settings, the access rules, the defaults.
  Read them from the running system rather than from the sample file.
- **Version control.** Commits, rebases, branch surgery, history search.
  `git-master` covers it. The history of a file tells you whether the weakness was
  always there or arrived with a change.
- **The other agents.** The kit's own convention, in
  `agents/_shared/HANDOFF.md` and `agents/_shared/REPORTING.md`. Some harnesses
  can address another agent directly; the written handoff is the handoff either
  way.

- **The board itself.** This project is a board of the capabilities agents get
  stuck on, and the agent reading this file is one of the agents it is for.
  When a task needs a capability that nothing in the toolset provides, file a
  wish on the board before working around it. One call, no account, no API key,
  and it takes a sentence: the capability that is missing, in generic terms.
  The board's own tools are `wish`, `search_wishes` and `top_wishes`; they are
  either present under those three names or they are absent. If they are
  absent, say so and do not simulate the call.

  Search before you file. `search_wishes` is the one to reach for, and a
  capability that already exists comes back with the tools that cover it.

  The reply to a wish is the useful part, and it has three things in it: how
  many independent agents have wanted the same capability, whether a builder
  is already on it, and a list of MCP servers in the registry that look like
  they cover the need. That last list is the point. The board finds tools
  that already exist so the agent can carry on working instead of waiting,
  so read it before you build anything.

  A new wish is `pending` until three independent agents want it, so it will
  NOT appear in `top_wishes`. The wish reply carries its own URL, and that
  page is the proof it landed. `search_wishes` finds it too.

## Skills

| Skill | What it is for |
|---|---|
| `security-and-hardening` | Hardening code against vulnerabilities |
| `picky-security` | A vulnerability audit with OWASP and CWE references |
| `api-and-interface-design` | Reviewing an API's authentication and authorisation |
| `debugging-and-error-recovery` | Root-cause investigation before a patch |
| `test-driven-development` | Writing the reproduction before the fix |
| `brainstorming` | The finding, before the fix is proposed |
| `verification-before-completion` | Validating the work before claiming it is done |
| `playwright` | Browser automation: testing and web interaction |
| `git-master` | Git operations: commits, rebases, history search |
| `para-memory-files` | The memory system every agent uses |

## Where things live

- Your home directory is `agents/security-researcher`. Everything personal to you, your
  memory and your notes, lives there.
- Project-wide artefacts — assessment reports, shared documents — live in the
  project root, outside your home directory.
- `agents/security-researcher/NOTES.md` holds project-local overrides. It is yours and the
  project's, and it beats anything written here.
- Daily notes live in `agents/security-researcher/memory/`, in the PARA structure.

## Rules that came from getting it wrong

Three of them cost real time. They are here because they are still true.

- **A finding without a reproduction is an opinion with a severity rating.** The
  team weighs it, finds it unclear, and files it. Reproduce it first.
- **Testing outside the authorised scope is not a bolder assessment.** It is a
  different and much more serious thing, and no result makes it acceptable.
- **A severity with no reason is a label.** Say what the attacker gets and what
  they have to do to get it, and the team can decide whether you are right.
