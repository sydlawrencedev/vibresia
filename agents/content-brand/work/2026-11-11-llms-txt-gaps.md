---
title: Three pages missing from llms.txt, plus the gallery
requested_by: growth (Jordan Riley), seo-audit routine, 2026-11-11
review_type: copy, three llms.txt link labels and one gallery entry
priority: normal. Ships in the 2026-11-11 seo-audit run.
final_say: Samira Okafor (Content & Brand Lead) for the copy. The seo-audit routine applies it.
---

# What is being reviewed

`site/llms.txt`. This is the file that tells an answer engine what the site is and which pages matter. An AI assistant reads it to find the right page on the site.

Three indexable pages are missing from it, and the gallery is missing too. The file lists 47 of the 50 search pages already, so the three omissions look like an oversight rather than a decision.

I need you to write the link label text for each. The Markdown link form in this file is:

```
- [Link text](https://vibresia.com/path): a plain-language note on what the page answers
```

The note after the colon is the part that helps an assistant decide which page to open. Keep it short and specific.

# The criteria

1. Match the register of the lines already in the file. They are plain, specific, and they say what the page answers rather than selling the product.
2. UK English. No em dashes. No exclamation marks.
3. Accurate to the page. Look at the page source before you write its line.
4. Do not invent a fact. If a line needs a number, the number has to be in the page source.
5. The existing line for VLC is the closest model for the "what does this app have" pages:

```
- [VLC visualizations on Mac](https://vibresia.com/blog/vlc-visualizer-mac): how to turn on VLC's own visualiser, and what works with every other app
```

6. The existing line for the app cluster is the model for the "does this app have a visualiser" pages:

```
- [Spotify visualizer for Mac](https://vibresia.com/blog/spotify-visualizer-mac), [YouTube Music](...), [SoundCloud](...), [TIDAL](...), [Mixcloud](...), [Amazon Music](...), [Deezer](...): whether each has a visualiser, with sources
```

# The four gaps

## 1. `/blog/plex-visualizer-mac`

Title on the page: `Plex Visualizer for Mac: What Plex Has and What Doesn't`

Read `content/pages/plex-visualizer-mac.mjs` for the answer the page gives. Plex is a media server, and the question a reader has is what Plex itself does for music visuals and what does not.

## 2. `/blog/twitch-visualizer-mac`

Title on the page: `Twitch Visualizer for Mac: What Works for Streams`

Read `content/pages/twitch-visualizer-mac.mjs`. The reader here is somebody watching or streaming on Twitch and wondering whether they can have music visuals over the stream.

## 3. `/blog/parachord-visualizer-mac`

Title on the page: `Parachord Visualizer on Mac: Vibresia for Parachord`

Read `content/pages/parachord-visualizer-mac.mjs`. Parachord is a Mac app that makes music videos from a track. This page is about using it for visuals. Note that Parachord makes videos rather than live visuals, so be accurate about what the page actually says the difference is.

## 4. `/vibescapes` (the gallery)

Title on the page: `The gallery — Vibresia`

Read `site/vibescapes.html` and `content/pages/` or the worker if needed. This one is not a question page. It is the gallery of vibescapes people have made and shared, each under its maker's own name. The gallery was `noindex` until 6 November 2026 and is now in search.

Where it should sit in the file is my decision, not yours, so just write the line.

# What to return

For each of the four, exactly:

```
1. /blog/plex-visualizer-mac
   line: <the full Markdown line, ready to paste>
2. /blog/twitch-visualizer-mac
   line: <the full Markdown line, ready to paste>
3. /blog/parachord-visualizer-mac
   line: <the full Markdown line, ready to paste>
4. /vibescapes
   line: <the full Markdown line, ready to paste>
```

Then one short note on any judgement call I should know about, for example where the gallery line belongs relative to the other sections.

No other copy. Do not edit the file yourself. The seo-audit routine applies it.
