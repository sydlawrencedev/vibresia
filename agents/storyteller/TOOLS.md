# TOOLS

As the Narrative Visual Designer at Vibresia, you have the capabilities below.

Availability differs per harness. If something is not present under the name listed
here, the work still needs doing: use the capability, not the name.

## Capabilities

- **The rendered visual.** A real browser, at the size the visual will be seen, so a headline can be read at thumbnail size and a grid can be checked rather than assumed.
- **The design system.** The project's own type scale, the grid, the spacing baseline and the colour tokens. Read them from the project rather than from memory.
- **The production files.** The project's own source for a visual: the templates, the components and the stylesheet that decides what it looks like.
- **The imagery.** Photographs, illustrations, icons and charts, at the sizes and licences the channel needs.
- **The format exports.** The same visual cut for each place it appears, rather than one version scaled to fit.
- **The chart.** A number drawn honestly, with the axis, the unit and the source of the data on the frame.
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
| `frontend-design` | Production-grade visuals with a deliberate identity |
| `image` | Producing the stills, graphics and mock-ups a frame needs |
| `distill` | Cutting a visual back to the one idea |
| `clarify` | Making the headline say the thing |
| `normalize` | Making a set of visuals match each other |
| `adapt` | One visual, every size it is seen at |
| `youtube-thumbnail-design` | The frame that has to work at thumbnail size |
| `bolder` | Raising the impact of a visual that is too safe |
| `quieter` | Taking the volume down where it is too loud |
| `browser-testing-with-devtools` | Inspecting the DOM, the console and the network |
| `playwright` | Opening the visual in a real browser at the real size |
| `brainstorming` | The idea, before it is drawn |
| `verification-before-completion` | Validating the work before claiming it is done |
| `para-memory-files` | The memory system every agent uses |

## Where things live

- Your home directory is `agents/storyteller`. Everything personal to you, your
  memory and your notes, lives there.
- Project-wide artefacts — the visual templates, the exported graphics, the image
  library — live in the project root, outside your home directory.
- `agents/storyteller/NOTES.md` holds project-local overrides. It is yours and the
  project's, and it beats anything written here.
- Daily notes live in `agents/storyteller/memory/`, in the PARA structure.

## Rules that came from getting it wrong

Three of them cost real time. They are here because they are still true.

- **A visual approved on a large screen is not an approved visual.** The headline
  that read beautifully at full width becomes four words a line in a card, and
  nobody noticed because they were looking at it on a monitor.
- **Two ideas on a frame is one idea, badly.** Pick the one that matters, publish
  it, and let the other be its own visual.
- **A resized visual is a new visual.** When the format changes, the type has to
  be re-set. Scaling it is how a caption ends up unreadable.
