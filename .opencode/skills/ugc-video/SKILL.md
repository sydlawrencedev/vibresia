---
name: ugc-video
description: >
  Produce short-form vertical (9:16) AI-generated UGC videos featuring distinct
  ICP-matched speakers with character consistency, native synced dialogue,
  visible on-screen proof cutaways, kinetic captions, and a mandatory 7-day
  working-formats freshness gate before scripting. Use when creating organic
  or paid social talking-head UGC clips, B2B teardowns, founder explainers,
  or progressive listicles for the Social Content module.
---

# UGC video production

Produce authentic, unscripted-feeling 9:16 vertical UGC videos featuring
ICP-matched speakers, real on-screen proof, and verified audio and visuals.

Every claim, feature, trial term, and URL in a video must come from the
project's own product-facts file. Never invent customer revenue, lead counts,
testimonials, or pricing.

---

## Phase 0: Mandatory working-formats freshness gate (< 7 days)

**Do not write a single hook, persona, or script until this gate passes.**

1. Locate the project's working-formats file (default:
   `content/video/working-formats.md`, or `<video_dir>/working-formats.md`) and
   run the mechanical gate check:

   ```bash
   node scripts/check_working_formats.mjs content/video/working-formats.md [format_id]
   ```

2. Verify three conditions (enforced by the script above):
   - **Exists:** the file is present on disk.
   - **Fresh (< 7 days old):** `last_verified` (ISO date `YYYY-MM-DD`) is
     strictly less than 7 days before today's date.
   - **ICP match:** the `icp` field matches the project's current target
     audience and channels.
3. **If the file is missing, 7 or more days old, or out of step with the ICP:**
   - Stop before drafting concepts.
   - Research what short-form video formats are currently outperforming for the
     project's exact ICP and channels (platform search, competitor/creator
     benchmarks, and the project's own recent video results).
   - Write or update `<video_dir>/working-formats.md` using
     `references/working-formats-template.md`, recording today's `last_verified`
     date, the sources/signals checked, and the concrete approved format shapes
     (runtime, opening-line pattern, caption style, proof beat, ending shape).
   - Confirm the refreshed formats before moving to production.
4. **Every concept in a batch must name an approved `format_id`** from the
   current working-formats list. Do not improvise unapproved formats on
   autopilot.

---

## Phase 1: Ground in project truth and qualify missing decisions

Read the project first so you never ask questions the repository already
answers:

- Product facts and verified proof boundaries (e.g. `.luros/docs/product-facts.md`
  or `answers.product_facts` in `.luros.md`)
- Tone-of-voice and content craft files in full (never from memory):
  - `brand/VOICE.md` (kit house voice: four tests, spelling locale, banned
    phrasing, and punctuation rules such as no em dashes in spoken copy or
    on-screen captions)
  - `brand/CONTENT.md` (core content craft: opening with the viewer's
    situation, specific numbers, no product-first openings, no banned labels)
  - `brand/profiles/<brand_profile>.md` whenever `brand_profile` in
    `.luros.md` or `.agents/project.config.json` is not `none`
  - The project's generated voice docs when present:
    `.luros/docs/founder-voice/voices.md` (or `answers.voices` in `.luros.md`)
    and `.luros/docs/founder-voice/edits.md` (or `<voice_dir>/edits.md`), plus
    any project-level tone-of-voice file
- ICP definition and target channels
- Existing real product visuals (screen recordings, animated module HUDs,
  verified dashboards) that can serve as on-screen proof

Then ask concise qualifying questions only for missing decisions that
materially change the output:

- Offer and CTA focus (e.g. self-service vs. managed, whether to omit price,
  trial framing, single feature/module per video vs. overview)
- Organic social vs. paid acquisition, target platforms, and aspect ratio
- Locale, accent spread, and ICP casting diversity
- Visual style mix (pure talking head vs. hybrid with proof cutaways)
- Active video-generation provider/API and rough spend cap

---

## Phase 2: Slate approval and pilot-first discipline

1. Propose the full slate of distinct personas, approved `format_id` values,
   opening hooks, proof cutaways, and estimated generation cost for human
   approval before spending anything on video APIs.
2. **Always generate 1 pilot video first** (or 1 per distinct format family)
   and get sign-off on energy, accent realism, captions, and pacing before
   batch-generating the remaining slate.

---

## Phase 3: Scriptwriting and delivery rules

### Match the project's tone-of-voice files
- **Read `brand/VOICE.md` and `brand/CONTENT.md` before writing a single line**
  of spoken script, hook, overlay text, or caption, plus the active
  `brand/profiles/<brand_profile>.md` when `brand_profile` is not `none`.
- **Read the project's generated voice docs before drafting** whenever they
  exist: `.luros/docs/founder-voice/voices.md` (resolved via `answers.voices`
  in `.luros.md`) for speaker-specific register, topics, and hard boundaries,
  and `.luros/docs/founder-voice/edits.md` (inside `answers.voice_dir`) so
  every recorded human edit lesson carries straight into new scripts.
- **Check every spoken line, hook, and caption against those files** before
  generating audio or video: enforce the four voice tests (specific, direct,
  warm, honest), declared spelling locale (UK English by default), zero em
  dashes in audience-facing captions or end cards, zero banned buzzwords or
  hedging, and verified numbers only.

### Sound unscripted, never like read brochure copy
- **Start mid-thought at 0:00.** Never open with "Hi guys", "Hey everyone", or
  throat-clearing. Lead with a consequential mistake, sharp teardown finding,
  or concrete hypothetical.
- **Write for the ear, not a landing page.** Use natural spoken contractions
  and founder-to-mate phrasing. Keep every sentence short enough to say in one
  natural breath.
- **Keep cheeky or contrarian briefs genuinely cheeky (never 70% SaaS pitch):**
  Say the quiet part out loud with dry, specific, self-deprecating humour
  rather than marketing-blog abstractions (avoid sterile lines like *"Search
  compounds"* when a real person would name the concrete contrast or joke).
  Earn the product mention once late in the piece as a throwaway punchline or
  personal shortcut, and verify every cadence or product detail (such as daily
  vs. weekly routines) against `.luros/docs/product-facts.md` before recording
  audio.

### Word budgets per generated clip turn
- Target **22 to 28 words per 10-second turn** (roughly 2.6 to 3.0 words per
  second) so delivery stays relaxed and never clips the final syllable.
- **Tighten duration to match word count.** Excess dead time at the end of a
  clip (more than ~1 second) causes generative video models to stutter, repeat
  a phrase, or ad-lib filler words. If a closing turn is ~22 words, request
  `8s` rather than `10s`.
- Avoid packing four rapid short list items into one 10-second turn; split
  cleanly across turns so no mid-clip item gets swallowed.

### Pronunciation and brand-name traps
- **Split unfamiliar CamelCase tool or brand names phonetically** in the spoken
  prompt (for example, write *"Post Hog"* as two words in the video prompt
  while spelling *"PostHog"* normally in on-screen captions and lists). Video
  models routinely skip or slur unfamiliar CamelCase tokens when left joined.
- **Do not add redundant phonetic cues for standard acronyms** — writing both
  an acronym and a spaced-out phonetic spelling next to it in the prompt can
  cause the model to echo the acronym twice. Use either plain English (for
  example, *"search and AI visibility"*) or state the acronym once cleanly.
- **Avoid clumsy possessives on brand names** (write *"installed Brand for
  SEO"* rather than *"Brand's SEO"*).
- **Add one clean phonetic cue** only for non-dictionary brand names that need
  a pronunciation hint.

### Ending shape: split-clip seamless loop vs. CTA card
- **Looping organic Reels / Shorts (split-clip zero-seam technique):**
  Never try to fake a loop by cutting from the end of Turn 3 back to frame 0 of
  Turn 1 — head position, posture, and micro-lighting drift over 28 seconds,
  creating a visible jump-cut seam on loop back.
  Instead, **record the closing bridge clause and the opening hook as ONE
  continuous unbroken spoken phrase in the same clip**, then split it right in
  the middle:
  1. Shoot the bridge + opener together in one continuous shot (extending from
     Turn 1's interaction ID keeps the exact same voice and lighting without
     re-shooting the middle body).
  2. Verify the exact millisecond split boundary before assembling by
     extracting two short test audio snippets (`[split - 1.5s .. split]` and
     `[split .. split + 1.5s]`) and checking that neither half clips a syllable.
  3. Split that clip at the verified boundary (`loopSplit` for a single
     continuous take, or `loopBridge: { video, start, split, end }` in
     `scripts/assemble_ugc.py`). Pass separate `-i` decoder inputs for each
     half of the bridge clip so FFmpeg `concat` never deadlocks on a shared
     decoder buffer.
  4. Place the **second half (`split -> end`) at `0:00`** (opening mid-thought)
     and place the **first half (`start -> split`) at the very end** of the
     video, with **no end audio fade**, so frame `last` and frame `0` are
     literally consecutive frames of the same shot and audio breath.
  5. Do **not** append a static CTA end card on a looping video; it breaks the
     loop. For branded explainers and teardowns, pin a single-line action/URL
     overlay pill cleanly from the end of the proof cutaway all the way to the
     final frame so the CTA stays readable without breaking the loop.
- **Standalone / direct-CTA videos:** append a crisp 2.2 to 2.6s static CTA
  card resting on a darkened hold of the last frame.
- **Stealth / unbranded organic listicles:** keep the entire piece unbranded —
  no product HUD cutaway, no branded CTA card, no brand-accent colour calling
  out one item over the others. Use uniform neutral styling across all list
  rows so the featured product sits credibly beside peer tools.

---

## Phase 4: Directing sheet, reference portraits, and anti-deadpan casting

### Directing, blocking, and eyeline sheet (mandatory before generating stills)
Before generating a single still or video prompt, lock a **per-beat directing
sheet** covering four decisions so every shot feels genuinely directed rather
than a static talking head:

1. **Camera position and movement:** Specify the exact physical camera vantage
   and motion for every beat (for example: handheld doorway walk-up over the
   shoulder -> medium off-axis two-beat -> slow push-in on the punchline). Never
   hold consecutive beats on the exact same static medium framing.
2. **Strict eyeline rule (pick one and lock it across all stills and clips):**
   - **Direct-to-lens (solo selfie / monologue):** hold natural eye contact with
     the lens, breaking only for deliberate physical actions (grabbing a prop,
     checking a screen, dropping an item in a trolley).
   - **Off-axis documentary / ambush (`founder-hypothetical-qa`,
     `street-voxpop-story`):** keep eye contact strictly **15 to 25 degrees
     off-axis** toward the interviewer standing beside the camera throughout
     every beat. Never let the speaker's eyes dart randomly back to the lens
     mid-sentence.
   - **Deliberate fourth-wall break:** strict off-axis eyeline everywhere except
     one explicitly scripted deadpan glance directly down the lens on a single
     comic beat.
3. **Physical business (what hands and body actually do):** Never park a speaker
   stiffly upright holding a prop at chest height like a newsreader. Give every
   beat a concrete physical verb: hunched forward actively doing a task (playing
   a game, making a brew, scanning a shelf) -> startled pause / chair swivel ->
   leaning back and gesturing freely with one hand -> sneaking a quick glance
   back at the task mid-answer -> physically turning back to resume the task on
   the closing line.
4. **True mid-action ambush opening (walk-up formats):** In Beat 1 of any
   caught-off-guard format, frame the subject **genuinely mid-task and facing
   away from the camera** (for example, over-the-shoulder seeing their screen or
   desk first while the camera walks in), and trigger the head turn / chair
   swivel only *after* the off-camera voice interrupts them.

### Reference portraits and anti-deadpan casting
Generate one locked 9:16 portrait per speaker/beat before shooting any video
clip (`scripts/generate_ref.mjs`), and visually inspect every portrait before
spending on video generation:

- **Frame 0 sets the speaker's energy.** Never prompt "calm, neutral, static
  stare" — the video model inherits flat, teleprompter energy. Prompt an
  **awake, animated, mid-conversation expression** (leaning slightly forward,
  raised eyebrows, natural wry grin, mid-chest framing with room for subtle
  gestures).
- **Workplace authenticity:** film speakers where the ICP actually works
  (home desk by a daylight window, studio shelf, co-working booth, office with
  a tiny black clip-on lapel mic). Avoid studio rim lights, stock grins, or
  heavy cinema bokeh.
- **Strictly full-bleed photo:** explicitly forbid phone frames, iOS status
  bars, clocks, battery icons, or UI overlays in the image prompt. If a status
  bar still appears, crop it out to clean 9:16 before video generation.
- **Same phone hand across the entire video:** For handheld selfie UGC, pick
  one hand to hold the phone out of frame (default: right hand) and keep the
  phone in that exact same hand across every still, turn, and scene cut. Never
  switch which hand holds the phone mid-video; keep props and gestures strictly
  on the opposite free hand.

---

## Phase 5: Consistent multi-turn video generation

Check which video models are active on the project's API key before running
(`scripts/generate_clip.mjs` targets `gemini-omni-1.2-flash` over the Gemini
Interactions API `POST /v1beta/interactions`; swap model via `VIDEO_MODEL` if
the provider changes).

### The three hard limits of `gemini-omni-1.2-flash` (measured, not guessed)

| Limit | Error you get | What to do |
|---|---|---|
| Chained media stops at about 30 seconds | `400 The provided media exceeds the maximum supported duration` | A 30s chain cannot be extended. Branch from a shorter prefix instead (see the two-chain sprint below). |
| One extension is at most 10 seconds | `400 Extension duration 11 seconds exceeds maximum duration 10 seconds` | Keep a turn to 10s and cut words from the script. A 9s turn is fine. |
| Video as input is blocked in some regions | `400 Input blocked: Using uploaded video or audio for video generation isn't available in your region` | There is no file-based fallback. If the stored interaction id is gone, **the whole chain has to be regenerated**. |

**The interaction id is the only continuity handle.** `generate_clip.mjs` writes
each interaction id to `os.tmpdir()/ugc-video-meta/`, which macOS is free to
clear. If the id is lost there is no way back onto the same take, so treat the
meta directory as precious: keep the batch in one session, and if a chain has
to be regenerated, regenerate it from the reference portrait rather than
patching a tail.

### Two-chain sprint: a 60 second sprint inside a 30 second chain cap

A countdown sprint needs about 60 seconds of speech. Shoot it as one chain plus
branch extensions, not as one chain:

1. Chain A: `clip1` (10s) -> `clip2` (10s) -> `clip3` (10s). The last file is a
   30 second take covering the first three points.
2. Branch extensions: every further turn extends **the same 20 second
   interaction id** (`"extendFrom": "clip2"`), so each branch file is also a 30
   second take and each new 10 second segment lives at `[20..30]`.
3. Stitch with `segments` in `scripts/assemble_ugc.py`:
   `[{clip3, 0, 30}, {clip4, 20, 30}, {clip5, 20, 30}, {clip6, 20, 29}]`.

Every branch shares the identical voice, face, lighting and room tone, because
every branch shares the identical 20 second prefix. The cut between segments is
a jump cut, which is what the format wants anyway.

**Trim a branch's dead tail.** A model often fills its 10 second slot with
about 8 seconds of speech and leaves room tone behind. Measure the tail (the
RMS envelope of the last two seconds) and pull the segment end in to the last
word, or the sprint gets a two second hole in the middle of it.

### Auditing each turn before extending to the next
- Listening to Turn 1 before calling Turn 2 (and Turn 2 before Turn 3) catches skipped words or tone
  issues early and avoids paying for wasted downstream turns.
- **Recover turn-boundary clipped words locally before regenerating:** if Turn
  `N+1` slightly clips the final word of Turn `N` (for example, cutting the
  tail off a word right at the 20s seam), check Turn `N`'s raw clip first — it
  usually holds the complete, unclipped word. Splice Turn `N` through that
  complete word and resume Turn `N+1` on the breath directly behind a B-roll
  or HUD cutaway (zero visual seam, zero extra API cost).
- **A dropped brand name is a content bug, not a caption bug.** `Luros` heard
  as "Luaros" or "Louross" means the model did not say the name; rewrite the
  line so the name sits on its own ("That is why I run Luros every week for
  conversion") and take it again. Captions always spell it `Luros`.
- **Finger-counting choreography (when used):**
  - If a listicle speaker counts on their fingers, choreograph the **exact
    finger count per spoken number** (`1` index, `2` index + middle, `3`,
    `4` thumb tucked, `5` all spread) on the **same raised hand** across turns,
    and visually check the exact frame at every single number.
  - Because Turn 2 opens with the hand still holding Turn 1's finger count,
    tie each new finger explicitly to the exact trigger word (for example, *"at
    the exact instant she says 'Three', immediately extend the ring finger"*),
    otherwise the hand can lag one number behind.
  - If finger counting is not part of the format, explicitly keep hands down
    or casually holding a mug so stray fingers never contradict spoken numbers.
- **Format-specific staging rules:**
  - **Recurring house interviewer (`founder-hypothetical-qa`, `street-voxpop-story`):**
    Lock one reusable interviewer character reference (for example,
    `content/video/characters/interviewer/raw/reference.jpg`) and pass it in
    `referenceImages` when generating two-shot street or studio reference frames
    so the exact same recognisable presenter appears across every episode. Keep
    all brand logos/mic flags strictly on the **interviewer** (jacket badge or
    handheld mic cube), never on the interviewee, so the guest's story feels
    authentic rather than rehearsed.
  - **Hypothetical Q&A (`founder-hypothetical-qa`):** Follow the Phase 4
    directing sheet strictly: open with a true mid-action ambush walk-up (start
    over-the-shoulder or angled into the room while the founder is genuinely
    absorbed in a real task, then react/turn only when interrupted), lock one
    consistent 15 to 25 degree off-axis eyeline to the interviewer across every
    beat (no random lens-darting), and give the founder continuous physical
    business through to a physical return to their task on the exit punchline.
  - **Countdown advice sprint (`sixty-second-advice-sprint`):** cast an
    experienced, seasoned operator (late 40s to early 50s, sharp and energetic,
    older-and-wiser credibility without feeling dated). Place an **upright
    standing physical tabletop countdown timer facing directly toward the camera
    lens** on the desk in the reference portrait, **and** composite a crisp
    synced programmatic countdown pill (`countdown` in `assemble_ugc.py`) so
    live ticking digits stay sharp. For full 60-second sprints beyond a single
    ~30s interaction chain, stitch two tightly matched 30s chains with crisp
    jump-cuts (`segments` in `assemble_ugc.py`) and use **heavy color emoji
    cues** inside rapid kinetic captions.
  - **Repainting a physical prop's own display (`propCountdown`):** a model
    asked to show a timer on a desk renders digits that count to nothing, and a
    crisp countdown badge floating above the frame does not fix that. **Measure
    the prop's display and paint the countdown onto the prop.** Find the display
    from its own pixels with `scripts/find_display.py`, which finds the red
    digit row in a frame and ignores the thin trim band above it, then put the
    measured box into `propCountdown.windows` in the edit plan. The assembler
    masks the prop's own digits with a dark panel and draws a real seven
    segment countdown in their place.
    - **Track the box in short windows while the camera moves.** A phone shot
      that pushes in over the first few seconds changes the display's size and
      position every frame. A single box goes wrong; a box per second is close
      enough that the jump is invisible, because the mask covers the original
      digits either way.
    - Boxes are in the **1080x1920** canvas. A 720x1280 measurement is 1.5x.
    - If a separate countdown badge also sits in the frame, **remove it**. Two
      clocks in one shot is worse than one wrong clock.
  - **Street voxpop (`street-voxpop-story`):** compose a handheld street-level
    two-shot reference frame showing **both** the recurring branded interviewer
    (holding the branded handheld mic cube) and the unbranded interviewee in
    natural city daylight with real street depth behind them. Let the
    interviewee own the story with one genuinely memorable, specific anecdote
    rather than pitching the brand.
    - **Forbid the laughter in the prompt.** A street interview makes people
      laugh, and a laughing interviewee reads as a bit, not a founder. Say
      plainly that there is no laughing, no giggling and no chuckling from
      either person, and that expressions stay warm and closed-mouth.
    - **The interviewer does not say the brand name in the question.** "Quick
      one from Luros" is an advert wearing a costume. The branding rides on the
      interviewer's mic flag and chest badge, and the brand line belongs at the
      end of the story: the interviewee says what the product did for them, and
      the product is named once, at the end, by name.

### Multi-location recurring-presenter stack (fal.ai reference-to-video)

When a recurring series features one real founder/presenter moving across
multiple physical locations (for example, *Marketing's Expensive Mistakes*),
single-chain Gemini Interactions cannot carry a locked real voice across
scenes. Pilot benchmarks across four `fal.ai` reference-to-video engines
settled on **Meta Muse Video 2** (`meta/muse-video-2/reference-to-video`)
paired with pre-generated 48 kHz local **LuxTTS** audio (`scripts/series-tts.py`
+ `scripts/series-muse.mjs`):

| Engine (`fal.ai`) | Strengths | Pitfalls & guardrails |
|---|---|---|
| **Meta Muse Video 2** (`meta/muse-video-2/reference-to-video`, 720p upscaled to 1080x1920 via Lanczos) — **recommended default** | Lowest total cost (~30x cheaper than Seedance 2.5 at 1080p); pins pre-generated LuxTTS voiceover via `@Audio1`; generates natural, sparse, shot-matched native foley (footsteps, trolley clunks, outdoor air); multi-shot jump cuts and camera motion. | Follow Meta's official guide (`https://dev.meta.ai/docs/skills/muse-video-2-guide.md`): pass multi-angle turnaround sheet + verified 9:16 shot stills, use positive-only visual phrasing, quote exact wardrobe lettering, and **never write voice adjectives** ("baritone", "deep") — Muse follows the adjective instead of `@Audio1`. **Apply phonetic brand spellings inside the Muse text prompt as well as the LuxTTS input** (`Luros` -> `Luross`, `P&G` -> `P and G`) — when native foley is enabled without strict audio copy, Muse reads the text prompt to drive pronunciation and will mispronounce `"Luros"` as *"Lurohs"* even if `@Audio1` says *"Luross"*. Add **`+2.0s` duration headroom** per act and prompt `"Begin speaking promptly at 0.2 s and finish at least 0.8 s before the end"` so Muse never waits 2s at the start and clips the final consonant. Do **not** append the strict `Copy the audio from @Audio1 exactly without any changes.` line when you want Muse's native foley (strict copy outputs dry WAV with zero ambient sound); reserve strict copy for music or post-mixed dubbing only. |
| **Google Gemini Omni Flash 1.2** (`google/gemini-omni-flash/v1.2/reference-to-video`, 1080p) | Native 1080p visuals and crisp on-location foley at very low per-second cost. | `<VIDEO_REF_0>` only loosely approximates presenter voice timbre; if strict real-voice lock is required, separate native foley (`fal-ai/sam-audio/separate`) and convert only the vocal stem (`resemble-ai/chatterboxhd/speech-to-speech`, 48 kHz) before remixing. |
| **MiniMax H3 Max** (`minimax/h3-max/reference-to-video`, 1080P) | Pins exact dry WAV via `target_audio_url` with zero separate lip-sync step; cheap per-scene retakes. | Must set `prompt_expansion_mode: "disabled"` — default `"balanced"` rewrites prompts into warm/orange beauty-filtered skin grades. Output carries no native room foley. |
| **ByteDance Seedance 2.5** (`bytedance/seedance-2.5/reference-to-video`) | Strong pinned voice + native foley + expressive push-ins. | Roughly 30x more expensive than Muse Video 2 at 1080p; uneconomical for high-volume recurring series. |

### Spatial geography, camera-hand, and wardrobe continuity rules

- **Selfie-camera geography:** On a front-facing selfie camera, whatever sits
  *behind* the presenter's shoulders is where they just came *from*. Plot every
  location cut forward through physical space (for example: supermarket cleaning
  aisle -> checkouts and stocked indoor aisles receding behind the shoulders
  with exit daylight lighting the face from ahead -> supermarket storefront
  receding behind the shoulder in the car park). Placing exit doors behind a
  selfie camera makes the presenter look like they are walking backwards *into*
  the building.
- **Single camera-hand lock (phone always in the same hand):** The presenter
  must always hold the recording phone in the **exact same hand** across every
  shot of the entire video (default: right arm steadily extended out of frame;
  never switch which hand holds the phone between cuts). Keep all props and
  gestures strictly on the opposite free hand, and never prompt a prop or
  gesture on the camera-holding side or video models spawn a floating second
  phone.
- **Lock micro-details across every source still before video spend:** Specify
  the exact collar side for a clip-on lapel mic (for example, *presenter's left
  hoodie collar edge, viewer's right*) and exact jewellery finish (for example,
  *single plain weathered brushed-palladium wedding band, no grooves or mirror
  shine*) in both image and video prompts. Extract a horizontal contact strip of
  **all** source stills side-by-side and verify consistency before spending on
  video generation.
- **Audio and video cuts must land together:** Inspect 4 fps strips across every
  scene transition to verify that visual cuts fall cleanly inside the natural
  breath pause between lines rather than splitting audio and video across a
  scene boundary.
- **Foley and ambience discipline:** Never glue a single continuous looped
  ambient bed across jump cuts, and never run `acompressor` on room tone (it
  lifts the noise floor into a constant hum/white-noise drone). Prefer native
  multi-modal foley from the video model (Muse Video 2 / Seedance) so room
  acoustics shift naturally at every cut.
- **LuxTTS vs. Chatterbox HD for vocal energy & cadence:** Local 48 kHz LuxTTS
  (`scripts/series-tts.py`) is ideal for calm, dry documentary narration
  (spell brand names phonetically: `Luros` -> `Luross`, `P&G` -> `P and G`;
  relax silence trimming to `-48 dB` / `140 ms`; if a short line ends on a
  rising pitch, regenerate or trim a trailing sentence). For **cheeky,
  playful, or high-energy founder banter** where calm reference clips sound too
  monotone in LuxTTS, use **`resemble-ai/chatterboxhd/text-to-speech`**
  anchored to the **full 30s studio voice reference**
  (`syd-voice-reference.wav`, not a short 10s snippet) with **high accent lock
  (`cfg: 0.78`, `exaggeration: 0.54-0.56`, `temperature: 0.72`,
  `high_quality_audio: true`)**. Never push `exaggeration` above `0.58` or drop
  `cfg` below `0.70` on British voices — looser guidance pulls British vowels
  noticeably Australian. Avoid ALL-CAPS words like `ONE` (Chatterbox spells
  them out letter-by-letter), and lock Meta Muse Video 2 onto the expressive
  track with `Copy the audio from @Audio1 exactly without any changes.` so Muse
  preserves every inflection peak and comic emphasis.

### Animated branded end cards and overlay boundary polish

- **End pinned top pills `0.08s` before the end card** (`speechEnd - 0.08`) so
  they never bleed for a single frame onto Frame 0 of the end card.
- **Clamp the final speech caption** to the exact aligned end of the final
  spoken word so closing captions never linger across silent tail frames.
- **Deterministic animated end cards (`scripts/series-endcard-motion.mjs`):**
  Render `1080x1920` 24fps end cards by frame-stepping HTML/SVG/CSS in headless
  Chrome (`window.seek(t)`, matching `video/launch-ad/render.cjs`):
  - Load the repo's real `.woff2` variable fonts via relative file URLs (never
    inline base64 font blobs into HTML files that security/secret linters scan)
    and remove any temporary HTML after encoding.
  - Keep Frame 0 bright enough (`mean_luma >= 26`, rich Luros Ink plum glow) so
    `check_frames.py` never flags a black frame, and hold cleanly to the final
    frame with zero fade to black and no fake bottom button.
  - Reserve motion for restrained staggered arrival plus **one** rare moment of
    delight (for example, interpolating the exact Bezier eye control points of
    `assets/cat/mark-dark.svg` for a knowing cat blink ~1.5s in while the rest
    of the frame holds completely still).
  - **Zero typographic widows on the end card (and every multi-line overlay):**
    Never leave a single lonely word on the last line of an end-card title,
    subtitle, or tagline. Use `text-wrap: balance`, bind the final two words of
    every title line and tagline with non-breaking glue (`white-space: nowrap`
    + `&nbsp;`), balance multi-word titles so line 2 holds at least two words
    (for example, `MARKETING'S` / `EXPENSIVE MISTAKES`), and run the live DOM
    widow check (`window.enforceNoWidows()`) before encoding.

---

## Phase 6: Visible proof cutaways and assembly

**Never ask an AI video model to generate readable dashboards or UI text.**
It produces garbled letters that destroy buyer trust.

Instead, keep the speaker's continuous audio uninterrupted underneath and cut
away at roughly `10s to 20s` to **real visible proof**:
- Real product screen recordings or animated module HUDs already in the repo
- Crisp programmatically rendered audit, teardown, PR diff, or before/after
  cards at `1080x1920` (matching the project's real design tokens and verified
  product facts)

Use `scripts/assemble_ugc.py` (Python Pillow RGBA overlays + FFmpeg) to build
the final `1080x1920` H.264 (`yuv420p`, `+faststart`) export with loudness
normalisation (`loudnorm=I=-16:TP=-1.5:LRA=11`):

- **Why PIL PNG overlays over FFmpeg `drawtext`:** works even when local FFmpeg
  lacks `libfreetype` or `libass`, and yields cleaner rounded pills, shadows,
  and typography.
- **Universal 9:16 social safe zone (`1080x1920`, TikTok + Reels + Shorts):**
  TikTok covers the bottom ~33% (`y > 1280`) with the username, multi-line
  description, audio ticker, and navigation bar, the top ~12% (`y < 240`) with
  status/navigation tabs, and the right ~160px (`x > 920`) with Like/Comment/
  Share icons. Keep **every** vital text overlay strictly inside `y = 240..1280`
  and `x = 40..920`:
  - **Pinned top thesis / hook banner:** `yTop = 240` (6 words max for pinned
    thesis; clears top tabs and sits cleanly above the speaker's forehead).
  - **Speech captions (1–3 words):** `captionY = 1135..1210` (upper-chest
    eye line, well above TikTok's `y = 1280` bottom UI floor).
  - **Persistent URL / action pill:** `yTop = 1215` (directly beneath captions,
    finishing above `y = 1285`).
  - **Progressive 1–5 lists:** compact rows on the opposite horizontal side
    from the speaker's counting hand (`xLeft = 40`, `yTop = 735`, ending above
    `y = 1145`), with captions cleanly below at `y = 1215`.
  - **Custom proof cards:** keep card content inside `y = 365..1120` so the
    pinned thesis above and captions below never collide with the card or enter
    TikTok's bottom UI zone.
- **The end fade eats the last word.** The assembler fades the last 0.15s of
  the audio, so a trim that lands on the final syllable cuts the word off and
  the speaker sounds interrupted. **Give the audio a tail:** set `trimEnd` and
  `audioTrimEnd` at least 0.2s past the end of the last word, so the fade falls
  in room tone. `audioFadeDuration` (default `0.15`) shortens or removes the
  fade, and `audioTrimEnd` on its own lets you cut the audio earlier than the
  video, which is how you drop a repeated final line while the picture holds.
  Measure where the speech really stops before choosing the trim.
- **Speech captions:** 1 to 3 words at a time for fast B2B Reels (punchy bold
  text on a shared baseline via `font.getmetrics()`, never per-word top-bbox
  offsets), or crisp frosted dark pills for understated clips.
- **No widows in any on-screen text:** Every wrapped text block (end cards, CTA
  cards, hook banners, captions, proof cards) must use balanced widow-free line
  wrapping (`wrap_text` in `skills/ugc-video/scripts/assemble_ugc.py`,
  `wrap_no_widows` in `scripts/series-endcard.py`, and `split_groups` in
  `skills/ugc-video/scripts/make_captions.py`) so no multi-line overlay or
  caption chunk ends with a lonely single word.
- **Pillow rendering pitfalls already solved in `assemble_ugc.py`:**
  - Use `radius = box_height // 2` (never `999`) for true stadium pills.
  - Avoid missing Unicode symbols (such as `→`) unless verified in the chosen
    font; missing glyphs render as empty rectangles.
  - Use opaque pill fills when drawing on top of semi-transparent dark cards so
    the background video does not punch through the pill.
  - Place progressive stacking lists on the opposite horizontal half from the
    speaker's counting hand so neither obscures the other.

---

## Phase 7: Mandatory audio and visual QA gate

Per `tools/video.md`, **a render nobody watched and listened to is not a
render.** Before presenting any video:

1. **Audio & timing check (local, zero extra API calls):**
   - Extract the audio track (`ffmpeg -vn`) and run `silencedetect` to verify
     exact pause boundaries for cutaway and caption timing.
   - Listen to / inspect the full audio end-to-end to confirm verbatim words,
     clean brand pronunciation, natural energy, zero repeated phrases, and zero
     clipped endings.
2. **Visual frame check:**
   - Extract and inspect keyframes covering **every distinct visual state** of
     the final MP4: opening hook / pinned thesis, finger counts (if any), each
     proof cutaway, caption safe-area legibility, and the closing frame or CTA
     card.
   - Confirm **zero typographic widows** on the end card and every multi-line
     overlay, banner, or caption frame; if any single word hangs alone on a
     final line, re-wrap or tighten copy before shipping.
   - Audit **directing and eyeline discipline** across 2 fps contact strips and
     4 fps cut-boundary strips:
     - Beat 1 must open mid-action rather than statically posed (with mouth
       strictly closed during off-camera questions).
     - Eyelines must obey the declared rule with zero accidental lens-darting
       or left/right flip on off-axis interviews.
     - Never ship an unmotivated mid-answer zoom-reset or hand-teleport cut in
       the same chair; shoot single-location answers as one unbroken take (up to
       15s in Muse Video 2) or bridge cuts with a genuinely distinct angle / HUD
       cutaway.
     - Confirm **zero overlay collisions**: top hook banners sit strictly on
       clear headroom above the speaker's hair (never covering forehead/eyes),
       and when wardrobe carries bright chest lettering (such as hot-pink
       `GROW`), use opaque dark frosted caption pills (`captionStyle: "minimal"`)
       below the lettering rather than floating coloured text over matching
       chest print.
     - Confirm **zero `-120 dB` digital dead-air cliffs** across 100ms RMS
       windows (especially when using `Copy the audio from @Audio1` on dry TTS):
       carry natural quiet room floor (~`-44 dB`, zero `acompressor`) and
       action-synced foley across physical tails like chair spins or prop
       handling.
     - Align caption bursts to **word-level timestamps** (`stable-ts`) so no
       caption pops on screen before the speaker's mouth opens, and keep every
       burst strictly 1 to 3 words.
3. **Technical check:**
   - Run `ffprobe` to verify `1080x1920`, H.264 video stream, 48kHz AAC audio
     stream, and exact expected duration.

### The audio gate needs a second opinion, and it needs to be a different provider

**Transcribe the finished file with a provider that did not make the footage**
(`scripts/transcribe.mjs`, fal.ai Whisper, `FAL_KEY`):

```bash
FAL_KEY=... node scripts/transcribe.mjs <clip.mp4> --out <clip.transcript.json>
```

If the only key the project has is the one that generated the video, the audit
cannot run once that key's credits run out, and a render nobody could check
goes out anyway. A second provider is not a luxury here.

**Whisper hallucinates on room tone, and so does any speech model.** A clip that
ends in silence after the last word can come back as *"Try the seven day free
trial bout"* or *"Completely changed"*, words that were never spoken. Before
you regenerate a take over a suspicious ending:

1. Transcribe a **narrow window** around the ending (for example 26.0s to
   29.0s). A window that is mostly speech tells you what is really there.
2. Measure the **RMS envelope** of the last two seconds. Room tone sits at
   roughly -48 dBFS, speech at -15 to -25 dBFS. Energy that drops to room
   tone and stays there means the take ended, and the extra word was a
   hallucination.

**Write the captions from the word clock, by hand.** `scripts/make_captions.py`
turns a transcript into timed 1-3 word captions, but a mechanical split
produces captions like *"Never the 10"* and carries a hallucination straight
onto the screen (*"free trial bout."*). Use the transcript to get the **timing**
(word by word), and hand-write the **wording**:

- Spell the brand the way it is written on screen (`Luros`), never the way
  speech recognition heard it (`Louross`).
- Fix a dropped word in the caption when the audio drops it ("missing internal"
  becomes "missing internal links"), and note it in the commit.
- Keep the punctuation of the sentence, not the sentence fragment.

### Overlay stacking: the pinned thesis and the hook banner

The proven shape, from the pilots that were approved:

- A **big full-hook banner** for the first four to five seconds
  (`hookBanner`, `style: "light"`, `yTop: 240`). This is the whole hook.
- A **pinned thesis pill** for everything after it (`badges`, `yTop: 240`, six
  words or fewer). This is the short version of the same line.
- **Speech captions** at `captionY = 1100` and a **URL pill** at `yTop = 1215`.
  Leave about 100px between them, and both inside `y < 1280`.
- If a **HUD cutaway** covers the middle of the video, move the pinned thesis
  pill out of the cutaway window rather than laying it over the product
  footage.
