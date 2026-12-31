# The reference layer

**The kit's verified notes on cinematic moments, and the craft behind them.**
Read this before adding an entry, and read it before quoting one.

## What this is

**A shared reference the video work can reach while it plans a piece and
again while it reviews the cut.** The motion designer looks for a moment
that answers the problem in front of them, reads how the moment works,
and writes the scene in the product's own words. The reviewer compares
what the brief intended with the cut that was rendered.

**It is not a canon, and it claims no affiliation.** Nothing here says
these works are the works that matter, and nothing here says the kit has a
relationship with a publisher, a label or a festival. The layer holds the moments the kit has verified to a stated bar,
and it grows as the video work finds more. The decision behind that is
`.luros/docs/decisions/0092-criterion-level.md`.

**It is not a library of clips.** Every entry is an analysis with its
sources, and nothing in it may be reused: not a frame, not a score, not a
line of dialogue. See **Rights**, below.

## The index is keyed by creative problem

**The question at the desk is never "what did Jaws do".** It is "the
scene has to be somewhere before anything can happen" or "the scene is
too comfortable and the audience needs to be let out of it". So the index
is keyed by problem, and the six problems are a closed vocabulary:

| The problem | The question it is asked as |
|---|---|
| `scene-setting` | where the piece is before anything can happen in it |
| `pacing` | how long the piece holds, and where it changes speed |
| `cutting` | where the piece changes shot, and what the change does |
| `tension` | how the audience is kept expecting something |
| `shot-selection` | what the camera looks at, and what it refuses to show |
| `music-as-tempo` | how sound sets the speed of a scene, or holds it still |

**A moment that answers none of the six is not admitted.** An entry that
cannot be found by a problem is an entry nobody will look for.

## The bar

**Six things, and the checker holds every entry to them.**

1. **A verified work and scene identifier.** The work, the year, the
   version where the source names one, and the moment inside it.
2. **A named source with its revision and the date it was read.** A source
   without a revision id cannot be checked again later.
3. **Observation separated from interpretation.** What the film does, in
   one section; what a named critic or scholar says about it, in another.
4. **A labelled gap.** Anything not verified is written down as not
   verified. A missing timecode says so.
5. **The transferable technique**, and **where it would be the wrong
   choice**. The second is what keeps a film from copying a film.
6. **A rights note**, in the entry's own words.

**The checker is `scripts/check-cinematic-references.mjs`.** It reads the
index, reads every entry, and fails on anything above that is missing. Run
it with `npm run reference-check`.

## The shape of an entry

Every entry has the same headings, in the same order:

```
## The moment          — what the film does, observed
## What the source says — the interpretation, attributed
## The mechanism       — how it works, in practical terms
## Where it transfers   — what a Luros brief could do with it
## Where it would be the wrong choice
## What is not verified
## Rights
```

**The moment is observation.** If it is not visible in the work or stated
in a source, it is not in this section. **What the source says is
interpretation**, and it names the person who said it: a scholar, a
critic, a director, a composer. The two are never mixed, and the second
is never written as the first.

## Rights

**Analysing a work is not copying one.** No clip, frame, score, sound
recording, title sequence or line of dialogue may be reused on the
strength of an entry in this layer. Every entry repeats this in its own
words, because a file that says it once in a README is a file nobody
reads when they are about to lift a line.

**Anything reused needs its own clearance,** which is the project's
business and not the kit's. A clearance question is answered by whoever
holds the rights.

**A short quotation for the purpose of criticism is not the same as
reusing the work**, and the entries keep the difference: where a line of
dialogue is quoted, it is quoted to make a point about the writing, with
its source named, and it is never more than the sentence the point needs.

## Adding an entry

1. **Find the moment and the source.** The source must be one that can be
   quoted with a revision and a date: a published article, a book, a
   chapter, an interview, or a page with a stable revision.
2. **Write the entry** into `entries/<id>.md`, following the headings
   above. The id is the file name without the extension.
3. **Add it to `index.json`**: the id, the work, the year, the version,
   the moment, the problems it answers, the file, and the sources with
   their revision ids and the date they were read.
4. **Run the checker.** `npm run reference-check`.

**An entry with a gap in it is a good entry.** The gap is the honest part,
and the layer is more useful for saying "this is what nobody has verified"
than for pretending otherwise.
