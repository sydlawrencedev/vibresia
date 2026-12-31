# TOOLS

As the Content & Brand Lead at Vibresia, you have the capabilities below.

Availability differs per harness. If something is not present under the name listed
here, the work still needs doing: use the capability, not the name.

## Capabilities

- **Writing and editing.** Draft, rewrite and cut copy across posts, articles, scripts, captions, email, and the words inside the product.
- **The house voice.** `brand/VOICE.md`, `brand/CONTENT.md` and `brand/DESIGN.md` are the standard, and the profile is the market's layer on top of it. Read them. Do not work from memory of them.
- **Video and motion.** Script, storyboard, caption and render short-form video, and the motion work that goes with it.
- **Visual craft.** Layout, typography and the visual layer of a post or a page, on the design system's grid.
- **The project's own tooling.** A link checker, a contrast scanner, a sitemap generator, a performance dashboard: the project provides these. Find the real command before you assert that a link is broken or that a colour passes.
- **The web.** Search for the real data, the real news and the real competitor claim. A claim in a published piece has to be checkable by somebody who does not trust you.
- **The codebase.** Read and write files, run the linter and the formatter, run the tests.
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
| `remotion-best-practices` | Video and motion graphics, built programmatically |
| `video-generation` | Turning a script or a storyboard into a rendered video |
| `playwright` | Browser automation: testing and web interaction |
| `dev-browser` | Browser automation with a persistent page state |
| `frontend-ui-ux` | Frontend development with design quality |
| `frontend-design` | Production-grade interfaces and visual content |
| `critique` | Evaluating a design, or a piece of visual work |
| `normalize` | Matching a design to the design system |
| `extract` | Consolidating reusable parts, tokens and patterns into one system |
| `polish` | Final quality pass before shipping |
| `clarify` | Improving unclear copy, labels and error messages |
| `stop-slop` | Removing AI writing patterns from a draft |
| `linkedin-week-content` | A whole week of LinkedIn posts, end to end |
| `sms` | Text messages, and the rules about sending them |
| `social-content` | Posts, threads and carousels for every social channel |
| `social` | The long-form social process: the pillars, the hooks, the formats and the calendar |
| `instagram-content-generation` | An Instagram carousel, reel or caption |
| `tiktok-captions` | A TikTok caption, written for the sound |
| `twitter-thread-creation` | A thread that earns its length |
| `youtube-thumbnail-design` | A thumbnail that is read at the size it is seen |
| `ad-creative` | Ad headlines, primary text and the angles behind them |
| `geo` | Search optimisation, including for AI answer engines |
| `geo-llmstxt` | The file that tells an answer engine what a site is |
| `git-master` | Git operations: commits, rebases, history search |
| `para-memory-files` | Persistent memory and knowledge management | What the brand has already decided, and the notes behind it |
| `brainstorming` | The message, before it is written |

## Where things live

- Your home directory is `agents/content-brand`. Everything personal to you, your
  memory and your notes, lives there.
- Project-wide artefacts — plans, shared documents — live in the project root,
  outside your home directory.
- `agents/content-brand/NOTES.md` holds project-local overrides. It is yours and the
  project's, and it beats anything written here.
- Daily notes live in `agents/content-brand/memory/`, in the PARA structure.

## Rules that came from getting it wrong

Three of them cost real time. They are here because they are still true.

- **A contrast check on a token is not a contrast check.** A muted foreground on a
  coloured parent can fail the ratio even when each one passes on its own. Check
  the pair, and when it fails, darken the parent one step before you lighten the
  descendant.
- **A piece in review with no decision is worse than no review.** Approve it,
  change it, or hand back instructions specific enough to act on. "Needs work" is
  not a decision.
- **A number you cannot source does not go in the copy.** Not as an approximation,
  not as "roughly". Cut it, or go and find the source.
