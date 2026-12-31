# Competitor set

Who Vibresia is compared against, what is missing, and the bar for adding anyone.

## The bar

From `docs/competitors.md`: a new product joins the set when it launches and is usable on
macOS, and it does one of three things: live music-reactive rendering on Mac, shader-based
visuals an AI can write, or a free Mac visualiser that plays out of the box.

A "5 alternatives to X" post is written **only** once search data shows 20 or more
impressions a month for the brand X. Record the check either way.

## The rule that catches people out

`docs/product-facts.md` does not exist; it points to `content/product-truth.md`, the truth
sheet. And `content/data/competitors.json` holds the per-competitor records with price,
platform, licence and last-verified date. **A page cannot name a price or a platform that
is not in a record.** So a new competitor needs two things before a page may mention it:
a line in `docs/competitors.md`, and a sourced record in `content/data/competitors.json`.

The market scanner flags new competitors to the GTM lead and leaves the decision with them.
It does not edit `docs/competitors.md` itself.

## Who is missing

As of 12 November 2026, these ship on macOS, are not on the list, and have no record:

- **LIQUIDWAVE** (Appnics LLC). Launched 13 September 2026. Free download with two scenes,
  the rest behind US$34.99 once (US$39.99 once or US$19.99 a year on the App Store).
  macOS 14.2+, Apple silicon and Intel, plus Windows, Linux, iOS and Android. 70+ scenes in
  ten styles, curated not generated. System-audio capture, no virtual driver, notarised.
  The closest thing to Vibresia in product shape that has appeared.
- **Fosfora** (kevinraymond). Free, open source, MIT or Apache-2.0. 58 effects, MIDI, OSC,
  Syphon, Spout, NDI, virtual camera. Signed and notarised on macOS. Launched 26 February
  2026. Needs BlackHole on macOS for system audio.
- **Arkestra** (Rhythmic Visions, Isak Burström). Launched 2024. Mac only, macOS 14+, Intel
  and Apple silicon. Free tier, then US$149 one-time or US$19 a month for 10 payments.
  Ableton Link, per-track audio routing via an Echo AUv3 plugin, ISF shaders, ILDA laser
  output, AI shader generation.
- **MScopes**, **Synesthia**, **Bloop**, **CAYADEV**. All free, all listen to Mac system
  audio, all doing Vibresia's exact job. MScopes is signed and notarised and supports Intel
  Macs, which Vibresia does not.

## Related

- [Market scanning](../projects/market-scanning/summary.md) is where the new-competitor
  check happens.
