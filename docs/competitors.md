# Competitor set

The set of products Vibresia is compared against, and what each one is. The
market scanner checks this list for new entrants and the harvest uses it to
decide which comparisons are worth writing.

Last reviewed: 1 January 2027. Derived from the comparison pages that exist
in `site/comparison/`, plus competitors the market scanner has flagged.

## Direct competitors

Products that do what Vibresia does: a music visualiser that reacts to audio on
a Mac.

| Product | Category | Note |
|---|---|---|
| TouchDesigner | Paid, node-based, cross-platform | The most common "too complex" comparison. US$2,200 for Pro, licences are perpetual. |
| Resolume Arena | Paid, VJ software | Live-performance VJ software. |
| VDMX | Paid, VJ software | Live-performance VJ software. |
| MadMapper | Paid, VJ software | Live-performance VJ software. |
| Millumin | Paid, VJ software | Live-performance VJ software. |
| Notch | Paid, realtime 3D | Realtime graphics for live events. |
| QLC+ | Free, open source | Free but capped at 1280x1280 output, and not for paid work. |
| ProjectM | Free, open source | Free for any use and open source under the MIT licence. |
| MilkDrop | Free, open source | Free for any use, with no output cap and no licence tiers. |
| NestDrop | Free, open source | The NestDrop competitor page. |
| LUME | Free, system-audio visualiser | Imaginando, announced 10 December 2026. macOS 14.2 or later and Windows. Listens to system output. Fourteen visuals. No comparison page yet: brand search is under 20 impressions a month. |
| SoundVisualizer | Free, system-audio visualiser | CaYaDev, version 4.0.1 released 11 December 2026. Windows, Apple silicon Mac, Linux, and Android. Listens to system output. No comparison page yet: no disclosed brand query in the 28-day export ending 2027-01-01. |
| Audiolume | Free, with a one-time unlock | TADOO LLC. Mac App Store listing read 1 January 2027, version 1.3.3 dated 6 December 2026. Full-screen visuals for whatever the Mac is playing. Six visualisers free, the rest one in-app purchase. System audio needs macOS 15.2 or later. No comparison page yet: no disclosed "audiolume" query in the export ending 2027-01-01. |
| VVVV | Paid | Live visuals and installations. |
| Houdini | Paid | Procedural 3D, heavy for this job. |
| Blender | Free and open source | The Blender comparison page. |

## Adjacent and alternative products

Products a buyer in the same moment might pick instead. They are not the same
category, and the comparison pages say so.

| Product | Category | Note |
|---|---|---|
| After Effects | Paid, motion graphics | The After Effects comparison page. |
| OBS | Free, streaming | The OBS comparison page. |
| Wirecast | Paid, streaming | The Wirecast comparison page. |
| TriCaster | Paid, broadcast | The TriCaster comparison page. |
| Atem | Paid, broadcast | The Atem comparison page. |
| ProPresenter | Paid, church presentation | The ProPresenter comparison page. |
| Watchout | Paid, digital signage | The Watchout comparison page. |
| Disguise | Paid, live production | The Disguise comparison page. |
| Pixera | Paid, digital signage | The Pixera comparison page. |
| qlab | Paid, cueing | The qlab comparison page. |
| Plane9 | Paid, instant gratification | The Plane9 comparison page. |
| Shadertoy | Free, browser shader | The Shadertoy comparison page. |
| Synesthesia | Free, shader-based | The Synesthesia comparison page. |
| Magic Music Visuals | Paid, generative | The Magic Music Visuals comparison page. |
| Parachord | Free, browser | The Parachord comparison page. |
| Spout, Resolume and friends | — | See `site/blog/` for the platform-specific pages. |

## Platform pages

These are not competitors, they are the music services people ask about:
Spotify, Apple Music, YouTube Music, Tidal, Deezer, SoundCloud, Mixcloud,
Twitch, VLC and Plex. Each has a blog page at `/blog/<service>-visualizer-mac`.

## New competitor bar

A new product joins this list when:

1. It launches and is usable on macOS, and
2. It does one of: live music-reactive rendering on Mac, shader-based visuals
   an AI can write, or a free Mac visualiser that plays out of the box.

A "5 alternatives to X" post is written **only** once search data shows 20 or
more impressions a month for the brand X. Record the check either way, in
`docs/market-scan/`.

## What Vibresia is compared on

The comparison pages argue five things, in this order:

1. **Free.** No account, no ads, no trial, no price.
2. **Plays out of the box.** No build step, no plugin, no project file.
3. **Mac-native.** Apple silicon, macOS 14.2 or later.
4. **Shader-based.** A vibescape is one function, so an AI assistant can write
   one and preview it.
5. **Privacy.** Audio is analysed on the Mac and never leaves it.

Facts about Vibresia come from `docs/product-facts.md`. Facts about a
competitor come from that competitor's own comparison page, checked in the same
run.
