---
name: code-graph-lookup
description: >
  Structural lookups over a codebase - where a symbol is defined, who uses it,
  what a change would touch, and where a value comes from or goes. Use this skill
  when a question is about the shape of the code rather than its text: the blast
  radius of a change, the callers of a function, the path a value takes, or where
  something lives in an unfamiliar repository. It states the interface a code
  graph has to satisfy, and the fallback chain to use when no code graph is
  installed, which is the normal case.
---

# Code graph lookups

Four questions, asked about a codebase: where is this defined, who uses this,
what does changing this touch, and where does this value come from or go.

**There is usually no code graph installed.** The kit ships the interface, not
an implementation, because the capability a founder may want here carries its
own licence and its own cost, and a commercial kit cannot put one in every
customer's project without asking. So the first question is always whether
one is there, and the answer is usually no.

## The interface

A code graph that satisfies the contract answers these four, with these
shapes. The names are the contract.

| Lookup | Takes | Gives back |
|---|---|---|
| `find_definitions` | `name`, optional `path` | `definitions`: `{ file, line, kind, symbol }` |
| `find_references` | `name`, optional `path`, optional `include` | `references`: `{ file, line, kind }` |
| `impact_of` | `target` | `impact`: `{ file, line, kind, via }`, and `tests`: `{ file, line }` |
| `trace_path` | `from`, `to` | `path`: `{ file, line, symbol }`, and `truncated` |

`kind` is one of `function`, `class`, `method`, `variable`, `type`, `route`,
`call`, `import`, `read`, `test` or `other`.

**An empty result is an answer.** A definition list with nothing in it means
the symbol is not in the repository. Say that; do not widen the search for a
symbol that was never there.

**Order carries meaning.** `impact` is sorted by distance from the change,
not by path. A list sorted by path is not the same answer.

The full contract, including what a replacement has to provide, is in
`tools/code-graph.md` in the kit.

## The fallback chain

Three rungs, tried in order. The first one that answers is the one that
answers, and a rung that is not there is skipped rather than complained
about.

### 1. The code-graph tool, if there is one and it is fresh

Look for the tool the project was given. A code graph in a kit-installed
project is registered with the harness as an MCP server, or is on the path as
a command. Ask it the question in the shape above.

**Check that its index is fresh before you trust it.** An index that is out
of date answers confidently from an old picture of the code, and a wrong
answer with confidence is worse than a slow one. If the tool says its index
is stale, rebuild it if you can, and fall back if you cannot.

### 2. The grep and read chain

This is what actually happens, and it works on any repository with no setup
at all. It is slower than a graph and it finds text rather than structure,
so it needs a judgement a graph does not:

- **Search wider than the first hit.** A symbol is declared in one place and
  mentioned in many. Search the whole repository, not the directory you are
  working in.
- **Read the file, not the line.** The line tells you the symbol is there;
  the file tells you what it is. Read enough of it to know which kind of
  thing it is.
- **Follow the import.** For `find_references`, the interesting hits are in
  the files that import the definition. For `impact_of`, the second round
  matters more than the first: what the callers use is usually what breaks.
- **Separate the declaration from the use.** A definition is where it is
  declared; a reference is everywhere else it appears. Keeping the two apart
  is the whole job.

### 3. The project cache

Before searching at all, check whether the answer is already on the record.
`.luros.md` in the project holds what the kit knows about it: the facts the
reader found when the kit was installed, and the answers the founder
confirmed.

A question about the product, the audience, the market or the site's own
details is answered from there. A question about the shape of the code is
not - the cache holds the project's context, not its structure - but it
holds the notes an earlier run wrote down, and those are worth reading
before a second run repeats the work.

## Which rung to use

| The question | The rung |
|---|---|
| "What does changing this touch?" | The graph if it is there and fresh; otherwise the grep and read chain, two rounds deep. |
| "Who calls this?" | The grep and read chain. The references are in the code, and a search is usually faster than building a graph. |
| "Where is this defined?" | The grep and read chain. One search, read the hits, done. |
| "Where does this value come from?" | The grep and read chain, following the calls by hand. |
| "What is this product for?" | The project cache. |
| "What did we decide about this?" | The project cache, then the agent's own memory. |

**Do not build a graph to answer one question.** A tool that indexes a
repository for a single lookup costs the person more time than the lookup
did. Use the graph when the project already has one and the question is
structural; use the chain otherwise.

## Reporting

Say which rung answered, so the reader knows how much to trust the answer
and whether it is fresh.

- "The code graph says four callers" - a structural answer, current.
- "Searching the repository, `parseConfig` is called from three places" - a
  text answer, and the reader knows a fourth caller in a file that is
  generated would not show up.
- "Nothing in the repository uses `parseConfig`" - an empty answer, which is
  an answer.
