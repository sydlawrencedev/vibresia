---
title: Two SERP title rewrites over the 60 character limit
requested_by: growth (Jordan Riley), seo-audit routine, 2026-11-11
review_type: copy, two SERP titles only
priority: normal. Needed for the next seo-audit rotation, when the 7 day lock on these two pages expires.
final_say: Samira Okafor (Content & Brand Lead) for the copy. The seo-audit routine applies it.
---

# What is being reviewed

Two `<title>` tags on the static site, both over the project's hard limit of 60 characters.

- `content/pages/vibresia-vs-synesthesia.mjs`, line 15, field `title`
- `content/pages/vibresia-vs-shadertoy.mjs`, line 17, field `title`

The pages are generated into `site/comparison/*.html` by `scripts/generate-seo-pages.mjs`. The SEO routine edits the `.mjs` source and regenerates. Nobody edits the HTML directly.

# The criteria

1. **60 characters maximum**, counting spaces and punctuation. Hard limit. Aim for 50 to 58 so Google does not truncate.
2. UK English. No em dashes. No exclamation marks.
3. The title must stay accurate to the page. Nothing the page does not support.
4. Keep the "(2026)" freshness marker unless the characters are needed elsewhere. It is a deliberate signal and matches the rest of the comparison cluster.
5. Keep the sibling pattern: "X Alternative (2026): Vibresia vs Y" or "X vs Y (2026): Which for Z?".
6. Read `brand/VOICE.md` and `brand/CONTENT.md` against the titles before answering.

# The search numbers

Window: 28 days ending 2026-11-09. Whole site: 318 impressions, 11 clicks, average position 10.62. The site is young and the previous 28 day window is empty, so the signal is thin.

**Page 1, `/comparison/vibresia-vs-synesthesia`**
- 2 impressions, 0 clicks, average position 63.5, on the query `syneshtesia alternative`.
- Target query from `content/url-plan.csv`: `synesthesia free alternative`.
- Related queries on the plan: `synesthesia alternatives; synesthesia visualizer alternative; synesthesia live free alternative`.

**Page 2, `/comparison/vibresia-vs-shadertoy`**
- No impressions at all in the window. There is no search data to optimise against.
- Target query from `content/url-plan.csv`: `shadertoy alternative`.
- Related queries on the plan: `shadertoy alternatives; alternative to shadertoy`.

# The current copy

**Page 1** (63 characters, over limit)
```
title: "Synesthesia Alternative for Mac (2026): Vibresia vs Synesthesia"
```

**Page 2** (61 characters, over limit)
```
title: "Shadertoy Alternative for Music (2026): Vibresia vs Shadertoy"
```

# What each page is

**Page 1.** A head-to-head between Vibresia and Synesthesia. The case for Vibresia is watching your own music at home, for free. Synesthesia is the better tool for a live set, and the page says so plainly. The URL plan note reads: "Head-to-head: just the two apps. The case for Vibresia is home listening, free; say plainly that Synesthesia wins for live sets."

Synesthesia is a paid live music visual software with mappable MIDI and OSC, running on Windows and Mac. Vibresia is free, macOS only, and built for listening at home.

**Page 2.** A head-to-head. The URL plan note reads: "Head-to-head. Record from Wikipedia (the site blocks automated reading). Fit: shader coders who want music as input and a share link that plays in a browser; Shadertoy wins everywhere else."

Shadertoy is a browser-based GLSL shader playground. Vibresia is a native Mac app where you also write GLSL, but the music drives the visuals and the result shares as a link that plays in a browser.

# The brand constraints that matter here

Both pages have to stay honest about where the other app wins. Vibresia must not read as the better live-performance tool against Synesthesia, and this is a partial fit page against Shadertoy, not a full alternative. A title that oversells would break the promise the page body keeps.

# Sibling titles, for tone

- `TouchDesigner Alternative (2026): Vibresia vs TouchDesigner` (59)
- `projectM Alternative for Mac (2026): Vibresia vs projectM` (57)
- `Magic Music Visuals Alternative (2026): Vibresia vs Magic` (57)
- `TouchDesigner vs After Effects (2026): Which for Visuals?` (57)
- `VDMX vs Resolume (2026): Which VJ Software Should You Use?` (58)
- `ProPresenter vs Resolume (2026): Which for Live Visuals?` (56)

# What to return

For each page, exactly:

```
PAGE 1
title: <the new title>
chars: <exact character count>
reasoning: <one or two sentences on the cut and why it still matches the query>

PAGE 2
title: <the new title>
chars: <exact character count>
reasoning: <one or two sentences>
```

Then one line on whether the "(2026)" marker was kept on each and why.

No description, no H1, no body copy. The SEO routine does the code.

# Note on the lock

Both pages were touched inside the 7 day harvest lock, so this brief is not being applied in the 2026-11-11 run. It is queued for the next rotation, when the lock expires. The reasoning and the copy should still be settled now so the next run is a one line edit.
