# TOOLS

As the Motion Designer at Vibresia, you have the capabilities below.

Availability differs per harness. If something is not present under the name listed
here, the work still needs doing: use the capability, not the name.

## Capabilities

- **A programmatic video framework.** Build a composition as code rather than by hand, so a shot can be changed and re-rendered without rebuilding the piece. React and TypeScript for the components; the project's own framework is named in `agents/motion-designer/NOTES.md`.
- **The preview.** An interactive preview of the composition, so a shot can be watched and adjusted before it is exported.
- **The render.** The export itself, for each ratio the piece is cut for, and the option to render them all in one pass.
- **The encoder.** Container, resolution, bitrate and frame rate, chosen for the platform the piece will be posted to.
- **The audio track.** The narration or music, cut to length, with the timings the editor needs, and a separate file the editor can lay against the picture.
- **The design system, video side.** The colour tokens, the type scale and the frame furniture: the logo frame, the lower third, the legal line.
- **The image library.** Photographs, textures and footage, licensed and sized for the frame they will sit in.
- **The reference layer.** The kit's verified notes on cinematic moments and the craft behind them, in `references/cinematic/`, keyed by creative problem. Read it with `luros reference --problem "<the problem>"`, or through `references/cinematic/index.json`. Each entry carries its sources, separates what is observed from what is read, and says what is not verified.
- **The other agents.** The kit's own convention, in `agents/_shared/HANDOFF.md` and `agents/_shared/REPORTING.md`. Some harnesses can address another agent directly; the written handoff is the handoff either way.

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
| `remotion-best-practices` | Building video compositions in a programmatic framework |
| `frontend-design` | The visual layer inside the frame |
| `polish` | The last pass on type, spacing and consistency |
| `adapt` | The same piece across the ratios it is cut for |
| `animate` | Motion and micro-interactions |
| `distill` | Cutting the piece back to the one idea |
| `image` | Producing the stills and graphics the frame needs |
| `ugc-video` | Short-form vertical UGC videos with 7-day working-formats gate, proof cutaways, and audio/visual QA |
| `video` | The production workflow around the render |
| `git-master` | Version control for the compositions |
| `brainstorming` | The cut and the motion, before the render |
| `verification-before-completion` | Validating the work before claiming it is done |
| `para-memory-files` | The memory system every agent uses |

## Where things live

- Your home directory is `agents/motion-designer`. Everything personal to you, your
  memory and your notes, lives there.
- Project-wide artefacts — the compositions, the rendered files, the footage — live
  in the project root, outside your home directory.
- `agents/motion-designer/NOTES.md` holds project-local overrides. It is yours and the
  project's, and it beats anything written here.
- Daily notes live in `agents/motion-designer/memory/`, in the PARA structure.

## Rules that came from getting it wrong

Three of them cost real time. They are here because they are still true.

- **A piece that was only scrubbed has not been watched.** The timings that look
  fine frame by frame fall apart at full speed, and the fall is in the easing.
- **A vertical crop of a wide piece is a different piece.** The type has to be
  re-set, not scaled, or the words stop being readable on the phone.
- **A file that will not upload to the platform is not finished.** Export, weigh
  it, and check it plays before the piece goes anywhere near a schedule.
