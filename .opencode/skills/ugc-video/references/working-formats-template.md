---
last_verified: "YYYY-MM-DD"
expires_after_days: 7
icp: "<Target buyer segment from the project's positioning / ICP doc>"
channels:
  - instagram-reels
  - tiktok
  - linkedin-video
  - youtube-shorts
sources:
  - "<Platform research, creator benchmarks, or internal video performance log>"
---

# Working short-form video formats

**Freshness rule:** Every UGC video brief must reference a `format_id` from this
file, and `last_verified` must be less than 7 days old. When this file reaches
7 days old or the ICP changes, refresh it before scripting new videos.

---

## Approved formats

### `founder-teardown-proof` — Founder talking-head teardown with visible proof
- **Best for:** B2B founders, SaaS buyers, skeptical technical or commercial
  audiences who trust show over tell.
- **Runtime:** 25–45 seconds (3 continuous turns or 1 lesson).
- **0–3s hook:** Consequential teardown finding delivered mid-thought straight
  to camera, zero "hi guys". Example: *"I looked at a [sector] website this
  morning. ChatGPT does not mention them once. Here is why."*
- **On-screen overlays:**
  - Pinned top thesis (6 words max) held for the full video.
  - Fast 1–3 word kinetic speech captions underneath.
- **10–20s proof beat:** Cut to real product evidence (audit screen, live HUD,
  PR diff, before/after diagnosis) while continuous voiceover continues.
- **Ending:** Partner-sendable takeaway that loops grammatically back into
  second `0:00` (no static CTA card breaking the loop; use a brief on-screen
  URL/trial pill during the spoken trial mention).

### `costly-mistake-proof` — Costly mistake + live mechanism
- **Best for:** Buyers currently overpaying an agency, freelancer, or broken
  manual workflow.
- **Runtime:** 25–40 seconds.
- **0–3s hook:** Sharp, costly mistake or surprising verdict straight to
  camera. Example: *"Stop paying for [broken workflow]. Here is what actually
  ships the work instead."*
- **On-screen overlays:** Pinned top thesis (6 words max) + 1–3 word captions.
- **10–20s proof beat:** Side-by-side workflow comparison or live product HUD
  proving the approval gate / mechanism.
- **Ending:** Seamless loop back to `0:00`, or 2.5s static CTA card when
  running standalone.

### `restart-hypothetical` — Day-one restart hypothetical
- **Best for:** Lean founders with zero marketing headcount looking for a clear
  first move.
- **Runtime:** 25–45 seconds.
- **0–3s hook:** Concrete constraint hypothetical. Example: *"If I had to grow
  from zero next month with no marketing hire, this is day one."*
- **On-screen overlays:** Pinned top thesis (6 words max) + 1–3 word captions.
- **10–20s proof beat:** Step-one artefact on screen (real output, schedule,
  draft queue, or product HUD).
- **Ending:** Seamless loop back to `0:00` + send-to-co-founder prompt.

### `five-things-listicle` — Stealth organic 5-item stack listicle
- **Best for:** High-save, low-friction organic reach where the product sits
  naturally at item #4 alongside 4 credible everyday habits or tools.
- **Runtime:** 18–25 seconds.
- **0–3s hook:** Full-hook white banner across the top (e.g. *"5 things I use
  to grow my business in 2027"*).
- **On-screen overlays:** Progressive stacked list (`1` through `5`) appearing
  one after another on the opposite side from the speaker's counting hand, with
  item #4 highlighted subtly.
- **Hand choreography:** Exact finger count matched to each spoken number
  (`1` -> `2` -> `3` -> `4` -> `5`), verified frame-by-frame.
- **Ending:** Finishes organically right on item #5 with **no branded CTA end
  card**.

### `founder-hypothetical-qa` — Asking founders hypothetical questions
- **Best for:** High-retention organic discovery and founder personality where
  a surprising or contrarian answer earns rewatches and comments.
- **Runtime:** 20–35 seconds.
- **0–3s hook:** Off-camera interviewer asks a punchy, unexpected business
  hypothetical straight into frame; founder reacts immediately with a surprising
  response instead of a safe cliché.
- **On-screen overlays:** Pinned top question (`y = 240`) + fast 1–3 word
  kinetic captions (`y = 1155..1210`), all inside the TikTok safe zone
  (`y = 240..1280`).
- **Ending:** Crisp punchline or split-clip seamless loop back into the opening
  question.

### `sixty-second-advice-sprint` — "[Topic] advice in 60 seconds" countdown sprint
- **Best for:** High-save, high-share tactical authority clips where speed and
  density signal real expertise.
- **Runtime:** 30–60 seconds.
- **0–3s hook:** Speaker sits behind a table with a physical countdown timer in
  front of them, taps start, and sprints through dense, actionable advice with
  zero fluff.
- **On-screen overlays:** Pinned top title (`y = 240`) + **heavy emoji usage in
  rapid kinetic captions** (`y = 1155..1210`) + clean synced digital countdown
  badge inside the safe zone (`y = 240..1280`, `x = 40..920`) so ticking digits
  stay sharp alongside the physical desk timer.
- **Ending:** Lands right as the countdown hits zero with a punchy final point.

### `street-voxpop-story` — Street voxpop interview with a standout story
- **Best for:** Scroll-stopping organic reach and shares driven by human
  curiosity and authentic storytelling.
- **Runtime:** 25–45 seconds.
- **0–3s hook:** Fast handheld street interview on a busy city road; interviewer
  holds a visible handheld mic up to a passer-by/founder and asks one sharp
  question that triggers a genuinely surprising or memorable story.
- **On-screen overlays:** Pinned top context prompt (`y = 240`) + rapid 1–3 word
  kinetic captions (`y = 1155..1210`) strictly inside `y = 240..1280`.
- **Ending:** Finishes cleanly on the story's payoff with light or zero overt
  branding so it stays native and shareable.

---

## Refresh log

| Date | Verified by | Key change |
|---|---|---|
| YYYY-MM-DD | `<agent or person>` | Initial ICP format baseline |
