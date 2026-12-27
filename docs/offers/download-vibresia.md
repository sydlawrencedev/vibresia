# Offer: download Vibresia

Written 16 December 2026 from `campaigns/download-vibresia/brief.md` and
`content/product-truth.md`. A person approves the price, the guarantee and the terms. The
price here is the one in the product truth sheet, and nothing in this document changes it.

## 1. What the customer gets

A free Mac app that turns whatever your Mac is playing into live visuals that move with the
music, with no account and no setup beyond allowing system audio. One sentence: **free live
visuals for whatever your Mac is playing.**

## 2. What it is worth

- **What it costs them.** Nothing in money (free, no trial, no ads, no account). In time: a
  download and one permission prompt, and the app needs macOS 14.2 or later (Apple silicon or Intel).
  Source: `content/product-truth.md`, `site/install.md`.
- **What it is worth to them.** The alternative is a paid tool, or nothing. TouchDesigner Pro is
  US$2,200 according to `docs/competitors.md`, which is a different job (a node-based
  environment), so the honest comparison is "nothing, yet", and the offer is that it costs
  nothing to find out. The prices of other tools are not stated here: they have to be read from
  `content/data/competitors.json` in the run that uses them.

There is a gap, but it is not a price gap. It is the effort of getting any visual to work with
whatever is playing.

## 3. The value equation

| It goes up because | It goes down because |
|---|---|
| Nothing to install into a music app and nothing to build | Mac (Apple silicon or Intel, macOS 14.2 or later) |
| Free, open source, no account | The Windows version is a community beta without every Mac feature |
| Works with Spotify, Apple Music, a browser or a film | Not a VJ tool: no outputs, timeline or mapping |

The honest move is the one the page already makes: shrink what the visitor has to do, not add
features.

## 4. What is in the way

| Objection | The answer, with its source |
|---|---|
| Does it work with my music app? | It listens to system audio from any app (`content/product-truth.md`) |
| Is it safe to install? | Signed with a Developer ID certificate and notarised by Apple (`site/install.md`). Open source under MIT |
| What does it send about me? | Audio is analysed on the Mac and never uploaded. Anonymous usage statistics are on by default and can be switched off in the About panel (`content/product-truth.md`) |
| Is it for me? | If you are on Linux or mobile, no. The page should say so early |

## 5. Bonuses

None. The product is free and every feature is included, so there is nothing to bundle and
nothing to stack.

## 6. The guarantee

No money is taken, so there is none to return. The risk reversal is that the visitor can delete
the app and nothing else remains: no account, no cloud sync, no subscription. A donation link
("buy me a coffee") exists and changes nothing in the app. It is never framed as an obligation
(`shareware.md`).

## 7. Urgency

None. Nothing is scarce and nothing expires, so no urgency is written. A countdown or a
"limited" label would be false.

## 8. Where the offer meets the rest

The home page, `/download`, the install page, the README and every comparison page must say the
same three things: it is free, it is Mac (macOS 14.2 and later, Apple silicon or Intel), and audio stays
on the Mac. The conversion routines check the pages against this document and against
`content/product-truth.md`.

Unknown, not failing: no test has been run yet on what wording lifts downloads. That belongs to
`docs/cro-log.md`, one change at a time.
