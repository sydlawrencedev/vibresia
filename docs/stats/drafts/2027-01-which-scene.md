# Draft, not published: which built-in scene people use

**Status.** Draft for the owner. A new statistic needs a written sign-off before it is published. This file is not a page, not in the sitemap, and not linked from the site.

**Question.** Of people who changed scene in the app, which built-in vibescape did they use?

**Source.** PostHog project 673583, HogQL, read-only on 2027-01-01. Event `mode_changed`, property `mode`, distinct `person_id`. Window 2026-10-01 to 2027-01-01 (90 days).

**Cohort.** 214 people. Every scene named below is at least 50 people. Usage statistics are on by default, so the cohort is people who left them on.

**Counts (people).** autoScan 213, ribbons 149, silk 147, vortex 142, spectrum 136, flux 136, kaleidoscope 129, liquid 123, tunnel 122, machine 120, waveform 120, warp 120, particles 110, band 106, nyan 104, danceFloor 98, hamster 95, llama 94, badger 90, custom 66.

**Reading, not a headline yet.** autoScan is 213 of 214 people, which is what a default scan would look like, so "most people used autoScan" is a weak claim. The next scenes by people are ribbons (149, 70%) and silk (147, 69%). Custom is 66 people (31%).

**Not done.** No method page under `docs/stats/`, no URL, no schema, no journalist note. The published statistic at `/stats/data/what-mac-music-visualiser-visitors-look-for` was not refreshed: its method is search queries, not scene use.
