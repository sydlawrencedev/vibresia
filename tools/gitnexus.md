---
name: gitnexus
title: GitNexus code graph
version: 1.0.0
description: Index the codebase into a knowledge graph, so agents can trace impact, explore unfamiliar code and review changes with the structure in hand.
requires:
  agents:
    - devops
    - frontend-engineer
    - version-control
  skills:
    - gitnexus-cli
    - gitnexus-debugging
    - gitnexus-exploring
    - gitnexus-guide
    - gitnexus-impact-analysis
    - gitnexus-lfg
    - gitnexus-pdg-query
    - gitnexus-plan
    - gitnexus-refactoring
    - gitnexus-review
    - gitnexus-taint-analysis
    - gitnexus-work
questions:
  - id: mcp_scope
    prompt: Where should the GitNexus MCP server be registered?
    kind: select
    default: project
    options:
      - value: project
        label: This project only
        detail: writes .mcp.json, which Claude Code reads
      - value: global
        label: Every project on this machine
        detail: runs gitnexus setup for each harness it finds
      - value: none
        label: Not now
        detail: the skills still install; the server is not registered
  - id: build_index
    prompt: Build the code graph index now?
    kind: confirm
    default: "yes"
setup:
  - type: mcp
    server: gitnexus
    command: npx
    args: ["-y", "gitnexus@1.6.12", "mcp"]
    scope_from: mcp_scope
    package: gitnexus
    version: 1.6.12
    setup_args: ["-y", "gitnexus@1.6.12", "setup"]
    other_harness_note: "For OpenCode, add this to opencode.json:  \"mcp\": { \"gitnexus\": { \"command\": \"npx\", \"args\": [\"-y\", \"gitnexus@1.6.12\", \"mcp\"] } }"
  - type: index
    command: npx
    args: ["-y", "gitnexus@1.6.12", "analyze"]
    enabled_from: build_index
    timeout_ms: 600000
---

# GitNexus

The codebase as a knowledge graph: every symbol, every call, every import,
and the relationships between them. An agent that can query the graph
answers "what does this change touch?" and "where does this value come
from?" without grepping for ten minutes and hoping.

## Why it is here

Reading a codebase is the slowest part of most agent work, and the part
agents are worst at. Search finds text; a graph finds *structure*. The
difference shows up in the three questions that come up on every change:

- **What does this touch?** A symbol's callers, its importers, the tests
  that cover it. The graph knows; a search engine guesses.
- **Where does this value come from?** The chain from a source to a sink,
  through every branch that guards it.
- **What breaks if I change this?** The blast radius, before the change is
  made rather than after.

## What got installed

| Thing | Where | What it is |
|---|---|---|
| The skills | `.opencode/skills/`, `.claude/skills/` | Twelve skills covering the CLI, exploring, debugging, impact analysis, refactoring, review, and the plan/work pipeline. |
| The MCP server | `.mcp.json`, if you chose this project | The server the harness talks to. It serves every repository indexed on this machine. |
| The index | `.gitnexus/` | The graph itself. It is a build artefact: it is not committed, and it is rebuilt when the code changes. |

## Using it

Ask for what you want; the skills know the commands.

```bash
npx gitnexus status     # is the index fresh?
npx gitnexus analyze    # rebuild it
npx gitnexus clean      # throw it away
```

The interesting ones are the questions the graph answers. "What calls
`parseConfig`?" "What would break if I changed this?" "Which tests cover
this path?" — those are graph questions, and they are the ones a search
box cannot answer.

## Keeping it honest

The index is only as good as the last `analyze`. A stale index is worse
than no index, because it answers confidently from an old picture of the
code. Two habits keep it honest:

- **Run `status` before you trust it.** The skills do this for you, and
  they say so when the index is stale rather than answering from it.
- **Rebuild after a change, not before a question.** In Claude Code the
  post-commit hook re-indexes automatically. Elsewhere, `analyze` takes a
  moment and is worth the moment.

## If it is not working

- **The server is not connected.** Check the harness's MCP list. The
  server is `gitnexus mcp`; a cold `npx` install can exceed the
  connection timeout on the first run, which is why the global setup
  prefers an installed binary.
- **The index is empty.** `analyze` needs a git repository. A directory
  that is not one has nothing to index against.
- **The skills are not found.** They are installed into `.opencode/skills/`
  and `.claude/skills/`. A harness that reads its skills from somewhere
  else will not see them.

## Licence

GitNexus is published under the **PolyForm Noncommercial 1.0.0** licence.
That matters before the kit is shared: non-commercial terms and a
commercial use are different things, and the difference is worth checking
rather than assuming.
