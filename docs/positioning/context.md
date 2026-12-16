# Positioning: Vibresia

Written 16 December 2026 from `content/product-truth.md`, `docs/competitors.md`,
`docs/conversion-model.md` and the 28-day measurement baseline
(`docs/measurement/baseline.md`). Where a statement is a hypothesis, it says so.
External use of this positioning needs the founder's OK.

## 1. The position

Vibresia is a free Mac app that turns whatever your Mac is playing into live visuals,
and lets you or an AI assistant write your own.

Test: the sentence should be one a competitor could not say with all three parts true.
That is only established for price: TouchDesigner, Resolume and VDMX are paid
(`docs/competitors.md`). Whether MilkDrop, ProjectM or LUME capture Mac system audio
without setup, or have an assistant route, has not been checked here. Check it against
`content/data/competitors.json` and the competitor's own page in the run that uses it,
and do not claim it until then.

## 2. Who it is for, and the job

The primary goal is **more downloads of the app**. This is inferred from the funnel
(`docs/conversion-model.md`: the conversion is a download). The founder has not stated a
goal in the installer, so it is recorded as an assumption to confirm.

The segment, narrowest first:

1. **People who want something beautiful on a screen while music plays.** Observed:
   the home page is the first page 540 people saw in the baseline window, and
   `/vibescapes` is second at 112.
2. **Mac users nostalgic for iTunes Visualizer, Milkdrop or Winamp-era visuals.**
   Hypothesis. The market scanner and the comparison pages target it.
3. **Creative coders who want music as an input without building the audio side.**
   Hypothesis, supported by the custom-vibescape events (`custom_vibescape_opened`,
   268 events from 79 people in 28 days).
4. **People using AI coding assistants who want to make something visual.**
   Hypothesis. `chatgpt.com` and `github.com` are first referrers for 8 people in the
   baseline window.

Not for: Linux, mobile or Intel Macs; professional VJs who need outputs, mapping,
timelines or MIDI/OSC control; anyone who wants visuals inside a streaming app's window.
The Windows beta is community-built and lacks some Mac features.

## 3. What it is instead of

| The alternative | Who chooses it | Why | What Vibresia does differently |
|---|---|---|---|
| VJ and node tools (TouchDesigner, Resolume, VDMX, MadMapper, Millumin, Notch) | Performers and installers | Depth, outputs, mapping | Free, no project file, plays from any app. Not a performance tool, and does not claim to be |
| Free classic visualisers (MilkDrop, ProjectM, NestDrop, Synesthesia) | People who know them | Free and familiar | Vibresia is Mac-native on Apple silicon, captures system audio and has an assistant route. Whether the others lack any of these is unchecked |
| Other free system-audio visualisers (LUME, announced 10 December 2026) | People who find a new launch | New and free | Open source, 18 built-in scenes, assistant route. No comparison page yet |
| Streaming apps' own visuals, or none | Most listeners | Already there | Works with whatever plays; not tied to one service |
| Nothing, yet | People who have not thought about it | No felt pain | A reach problem, not a comparison problem: `/blog` and `/vibescapes` are how they arrive |

## 4. Why now

A Mac can capture system audio from any app (macOS 14.2 and later), so a visualiser no
longer needs a plug-in per music service. AI coding assistants can write a one-function
shader and preview it through an MCP server, so a custom scene is a sentence rather than
a project. Both are in the shipped product (`content/product-truth.md`).

## 5. What it claims

| Claim | Evidence | Strength |
|---|---|---|
| Free: every feature, no trial, no account, no ads | `content/product-truth.md`, price `0` in structured data | Fact about the product |
| Plays from any app on the Mac | `content/product-truth.md` | Fact, checked against the code on 2 November 2026 |
| Audio is analysed on the Mac and never uploaded | `content/product-truth.md`, `site/privacy.html` | Fact, must match the privacy page |
| 18 built-in vibescapes | `content/product-truth.md` | Fact, recount on release |
| An assistant can write a vibescape, locally or through `https://vibresia.com/mcp` | `content/product-truth.md` | Fact. The remote server cannot check that a shader compiles or hear music |
| Open source under MIT | `LICENSE` | Fact. The name and logo are not covered |

Claims with no evidence are not made: no user counts, no ratings, no "best". Install
numbers are not claimed on pages until a proof card holds the method.

## 6. What it does not claim

- It is not a DJ, VJ or live-performance tool.
- It does not run on Linux, iOS, Android or Intel Macs, and has no web app.
- It does not use Shazam matching in the shipped build.
- It is not on the App Store.
- The Windows build is a community beta and does not claim feature parity.

## 7. The proof

See `docs/proof/`. The first cards are the baseline figures and the product facts that a
page repeats. Customer quotes and reviews: none on file.

## 8. The voice

UK English ("visualiser"), except where the query is spelled the US way. No em dashes in
shipped copy. Plain statements, no superlatives. See `content/product-truth.md`.

## Open decisions for the founder

1. Confirm the goal (more downloads) and the 90-day outcome proposed in
   `docs/measurement/baseline.md`.
2. Nothing comparing Vibresia's capabilities with a named free visualiser goes on a page
   until the competitor record is checked in that run.
