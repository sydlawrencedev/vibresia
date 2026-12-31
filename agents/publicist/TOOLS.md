# TOOLS

As the Publicist at Vibresia, you have the capabilities below.

Availability differs per harness. If something is not present under the name listed
here, the work still needs doing: use the capability, not the name.

## Capabilities

- **The story list.** The research and the news that are available to pitch, and the ones that are not ready yet. This is the thing to work from, and it is kept with the project.
- **The press materials.** The chart, the raw data package, the embeddable graphic and the ready-to-use summary, so that covering a story is easy rather than a project.
- **The outreach list.** The writers, editors and creators who cover this beat, what they have covered, and what they last asked for.
- **The pitch.** A short note to one person, with the news in the first line and one clear ask.
- **The tracker.** Who was pitched, who replied, what was published, and what it was cited for afterwards.
- **The analytics.** Search performance and referral data, so a story's downstream reach can be measured rather than guessed at.
- **The link check.** Whether the links in a pitch, a data pack and a published piece still work.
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
| `influencer-marketing` | Vetting creators, what to buy, and the brief that makes the work good |
| `cold-email` | B2B outreach that gets replies, and the follow-up sequence |
| `qwoted-seo-backlinks` | Getting coverage from journalists, and the linkable asset that earns it |
| `social-content` | The channels a story travels on after it is published |
| `stop-slop` | Removing the AI writing patterns a pitch gives away |
| `seo-analysis` | Search performance, and what a story is doing for visibility |
| `ai-seo` | Being found and cited by answer engines |
| `directory-submissions` | The directory layer under a launch |
| `launch-strategy` | The moment a story is released |
| `writing-plans` | A structured plan for a multi-outlet campaign |
| `brainstorming` | The story, before it is pitched |
| `verification-before-completion` | Validating the work before claiming it is done |
| `para-memory-files` | The memory system every agent uses |

## Where things live

- Your home directory is `agents/publicist`. Everything personal to you, your
  memory and your notes, lives there.
- Project-wide artefacts — the press materials, the data packs, the tracker — live
  in the project root, outside your home directory.
- `agents/publicist/NOTES.md` holds project-local overrides. It is yours and the
  project's, and it beats anything written here.
- Daily notes live in `agents/publicist/memory/`, in the PARA structure.

## Rules that came from getting it wrong

Three of them cost real time. They are here because they are still true.

- **A pitch that opens with the company's ambition gets no reply.** The editor
  wants to know what is new, and the newness is not about you.
- **A story nobody can lift is a story nobody quotes.** The chart that cannot be
  embedded, the number without the method, the quote without a name — each one
  costs the story its downstream.
- **The relationship you did not write down is a relationship you have to start
  again.** Who you spoke to, what they last asked for, and what they covered, in
  the tracker, every time.
