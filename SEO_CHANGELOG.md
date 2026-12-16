# SEO changelog

Every change that could move a page in search: what changed, on which URL,
for which queries, and why. Newest first. It's how a ranking change gets
explained later (docs/seo.md, Phase 6). Log the deploy date when a change goes
live, not the commit date.

## 2026-12-16 (deployed 2026-12-16T12:47:56Z): competitor facts corrected at the source

`scripts/check-sources.mjs` could not confirm twelve quotes across thirteen facts on 2026-12-16: ten whose source could be read but had changed, and three behind a bot check. One of them was a wrong fact and is now correct; the rest were re-quoted or re-sourced at the source, and one claim the page no longer supports was dropped. The checker itself was changed so the same failures cannot sit there unnoticed. Not a ranking change: a correction of facts about other products, on the pages that state them.

- **After Effects' macOS requirement was wrong.** Adobe's system requirements page
  now lists macOS 15 Sequoia as the minimum, on an Apple silicon M1 Mac, with 16GB
  of unified memory. Our records said macOS Sonoma (version 14). Corrected in
  `content/data/competitors.json` (verified 2026-12-16) and regenerated:
  `/comparison/touchdesigner-vs-after-effects`, where the claim appeared in four
  places. A `requirementsSource` was added, so the requirement is sourced rather
  than floating on its own.
- **Houdini's three quotes came from a page that was restructured.** SideFX replaced
  the sentences on `/get/try-houdini/` with a comparison table. The facts still
  hold; the quotes now quote the table (`Commercial use NO Only for personal,
  non-commercial projects`, `Render resolution Up to 1920×1080`, `Houdini Engine
  (Unreal, Unity, Maya, 3ds Max) No`). The claim that digital assets created in
  Apprentice cannot be used with Houdini Engine was dropped: the page no longer
  says it. Regenerated `/comparison/houdini-vs-touchdesigner`.
- **Blender's three quotes came from a site behind a bot check.** blender.org
  answers 403 to a script, so its quotes could never be confirmed. They now come
  from pages a script can read: the manual for the GPL rule and the display
  recommendation, and Blender's own release directory for the download sizes
  (5.3.1 is about 360 MB for the macOS disk image and 384 MB for the Windows
  installer, not the 330 MB and 349 MB our page said). The RAM, VRAM and graphics
  API figures moved into the record's requirements, which keep the human-checked
  source. Regenerated `/comparison/touchdesigner-vs-blender`.
- **TikTok's three quotes were on pages built by script, and two had a serial comma
  the page does not have.** The help centre renders in the browser, so the wording
  was read from the rendered page on 2026-12-16 and the quotes corrected to
  match: `dissolving and more`, not `dissolving, and more`, and `Apple Music and
  Spotify`, not `Apple Music, and Spotify`. The facts are marked for a person to
  check.
- **Amazon Music's citation pointed at Apple's retired Discussions forum.**
  `discussions.apple.com/thread/255979675` redirects to support.apple.com. The
  fact now rests on Amazon Music's App Store listing, which gives the platforms
  as iPhone, iPad, Apple TV and Apple Watch, so the page says Amazon publishes no
  native Mac app rather than that it is unclear. Regenerated
  `/blog/amazon-music-visualizer-mac`, and the source list on
  `/blog/apple-music-visualizer`, which carries the same record.
- **The ATEM manual is 322 MB.** The two quotes taken from Blackmagic's manual
  could never be checked because the fetch was cut off at the page timeout. PDFs
  now get four minutes, and the checker tells a page built by script (an empty
  framework root) apart from a page whose wording changed: the first is reported
  as unconfirmed, the second still fails. `scripts/check-sources.test.mjs` covers
  both. Deployed 2026-12-16T12:47:56Z as Worker version
  73b53966-47f3-4f22-8ad8-03d91fb8d411.

## 2026-12-16 (deployed 2026-12-16T11:15:09Z): vMix output counts corrected

vMix's own pages now say up to eight NDI outputs (`https://www.vmix.com/ndi/`) and list eight external and eight virtual outputs in the edition table (`https://www.vmix.com/purchase/`); our records said four, from 2 November. Updated `content/data/competitors.json` (verified 2026-12-16) and regenerated the six pages that use it: `propresenter-vs-vmix`, `vmix-vs-atem`, `vmix-vs-obs`, `vmix-vs-resolume`, `vmix-vs-tricaster`, `vmix-vs-wirecast`. The old claim that the extra outputs come "only with the 4K, Pro and Max editions" was dropped for the output table, because the flattened page does not show which edition has which count; the NDI sentence keeps it, because vMix says so in words. Not a ranking change: a correction of a competitor fact. Found by `scripts/check-sources.mjs`. Deployed 2026-12-16T11:15:09Z as Worker version ae97d485-7f44-45b3-8df7-c2e513156dbe; the live page now reads "eight independently configurable NDI outputs".

## 2026-12-16 (deployed 2026-12-16T11:15:09Z): home page title and a plain H1

Changed on `/`: the title, `og:title` and `twitter:title` from "Vibresia — your music, your world" to "Vibresia: free music visualiser for Mac and Windows" (53 characters). The brand line "Your music. Your world." is now a styled `div` with the same look, and a new H1 under it says what the product does: "Free live visuals for whatever your Mac is playing". Why: the old title and H1 named no function (`docs/homepage/review-2026-12-16.md`). Home is the first page 540 people saw in the 28 days to 16 December, and 132 of 663 home-landing sessions clicked download. Measure `download_clicked` sessions per home-landing session, and search clicks and position for the home page, for 28 days from the deploy date. Baseline: 19.9% (132 of 663) and 34 clicks from 120 impressions. Deployed 2026-12-16T11:15:09Z as Worker version ae97d485-7f44-45b3-8df7-c2e513156dbe; the live title is "Vibresia: free music visualiser for Mac and Windows".

## 2026-12-03 (deployed 2026-12-03): how to make a music visualizer

New guide at `/blog/how-to-make-a-music-visualizer` for "how to make a music visualizer". It answers that query as how to build a vibescape: View All, then + Custom Vibescape, the `vec3 render(vec2 p, float t)` function, Test before save, and the local MCP server. It does not give steps for CapCut, Resolve, Blender, After Effects or Premiere. The explainer links to it. Deployed 2026-12-03 as Worker version eebc7304-bcbb-4167-8496-dd8a824a8058.

## 2026-12-03 (deployed 2026-12-03): what is a music visualiser

New explainer at `/blog/what-is-a-music-visualiser` for "what is a music visualiser" and "what is a song visualizer". It defines the category, splits one-app effects from system-audio visualisers, and links to the Mac list, the MilkDrop answer, and the app spokes. GooM is in the same cluster and is not named, because there is no sourced record yet. The owner reviewed the draft and it merged on 2026-12-03. Deployed the same day as Worker version eebc7304-bcbb-4167-8496-dd8a824a8058. The best-of page links to it so it is not an orphan.

Recurring dates:

- **January each year**: refresh every page with the year in its title or
  URL. For a URL with the year in it, publish the new year's URL and 301 the
  old one. First due January 2027.
- **Quarterly**: re-check prices in `content/data/competitors.json`. First due
  February 2027.
- **Monthly**: Search Console review (positions 11-20 with impressions;
  low click-through on page one; one query, several URLs).
- **August 2027**: the validator starts warning about records checked on
  2026-11-02; it fails them in November 2027.
- **Eight weeks after launch**: decide which `later` rows in
  `content/url-plan.csv` to build, from impressions.

## 2026-12-02: the December 2026 Search Console review, measured, nothing shipped

The monthly review ran on 2026-12-02 against Search Console
(`sc-domain:vibresia.com`) for 2026-11-02 to 2026-11-30, the latest complete
day. Totals: 49 clicks, 1,759 impressions, 2.79% click-through, average
position 11.4. The previous 28 days were 0 clicks and 5 impressions, because
the site had only just launched.

The November title and copy changes went live on 2026-12-01, one day after
this window closes, so this review cannot say whether those four titles moved
their click-through rate. Rewriting them again would measure the old titles a
second time. No page was edited.

What the window does show, against the Phase 6 bars (position 11–20 with more
than 50 impressions; position 1–10 with a weak click-through; one query on
several URLs):

- No query sits at position 11–20 with more than 50 impressions. The largest
  page-2 page is `/comparison/nestdrop-vs-milkdrop` at position 12.6 with 51
  impressions and 0 clicks, but its disclosed queries are "nestdrop" at
  position 29.6, not the pair.
- The only page-1 query with a weak click-through and more than a handful of
  impressions is "touchdesigner vs after effects" (16 impressions, 0 clicks,
  position 7.6). That page's title was rewritten on 2026-12-01, so it stays
  on the 28-day cooldown.
- The only query on more than one URL is the brand name "vibresia", split
  across the homepage and two share pages. That is the product name, not two
  articles competing.
- `/blog/apple-music-visualizer` is still the largest page (248 impressions,
  3 clicks, position 16.1). Its generic query "apple music visualizer" is at
  position 36.9. The iTunes section shipped on 2026-12-01, after this window.

No template is proposed for an A/B test. The bar is 1,000 visits a month, and
this export is Search Console impressions, not visits. The November visit
count for referee pages was 664.

Next measurement is the January 2027 review, which will be the first window
that contains the 2026-12-01 titles.

## 2026-12-01 (deployed 2026-12-01): the November 2026 Search Console review

The monthly review for November 2026 (issue 65) is the site's second month of
data: 1,574 impressions and 46 clicks in the page table, and 256 impressions in
the query table, so most queries have one to twenty impressions and none
reaches fifty. Nothing below is a proven fix; every change is a direction the
review gave, to be checked next month. Source: Search Console
(`sc-domain:vibresia.com`), tables `googlesearchconsole_search_analytics_by_page`,
`_by_query` and `_by_query_page`, November 2026.

### Titles and descriptions on four referee pages

A query at position 1 to 20 with impressions and a click-through rate below
what that position earns is a title problem, not a ranking problem (docs/seo.md,
Phase 3). Each title below now carries the query's wording and promises the
answer the page already gives.

| URL | Impressions | Clicks | Title before | Title after |
| --- | --- | --- | --- | --- |
| `/comparison/qlab-vs-resolume` | 59 | 0 | QLab vs Resolume (2026): Which for Live Shows? | QLab vs Resolume (2026): Licence Cost and Which to Use |
| `/comparison/vmix-vs-resolume` | 84 | 0 | vMix vs Resolume (2026): Switcher or VJ Software? | Resolume vs vMix (2026): Switcher or VJ Software? |
| `/comparison/touchdesigner-vs-after-effects` | 81 | 1 | TouchDesigner vs After Effects (2026): Which for Visuals? | TouchDesigner vs After Effects (2026): Which for Live Visuals? |
| `/comparison/resolume-vs-touchdesigner` | 59 | 0 | Resolume vs TouchDesigner (2026): Which Should You Use? | Resolume vs TouchDesigner (2026): Which for Live Visuals? |

- QLab's page ranked first for "qlab license cost" and was clicked zero times,
  so the title names the cost and the H1 asks for it: "QLab vs Resolume: show
  control or a VJ application, and what it costs?"
- vMix's page now leads with the order that ranked better: "resolume vs vmix"
  sat at 4.3 and "vmix vs resolume" at 5.0. The URL and the breadcrumb keep
  the pair's own order, which is what `resolume-vs-vdmx` already does.
- Every description was rewritten to one shape: the question in the reader's
  words, the difference in a sentence, then prices and who each one suits.
- Every title is 65 characters or fewer and every description 160 or fewer,
  which is what the generator's own validator enforces.

### The iTunes visualizer, and the Mac hub

`/blog/apple-music-visualizer` sat at position 15.5 with 238 impressions.
Its own query ranks well ("does apple music have a visualizer", 7.7 to 11);
the generic ones pull the average down ("apple music visualizer", 37.1;
"itunes visualizer", 31.2; "music visualizer mac", 46.3).

- The section headed "Looking for the iTunes visualizer?" is now headed
  "iTunes visualizer on Mac: Apple's own, under the name people still type",
  so the heading itself carries the query people still type. The section says
  there is no iTunes visualizer to download separately and nothing to install.
- The first paragraph now links to `/blog/best-music-visualizer-for-mac-2026`,
  the hub that owns the generic "music visualizer for Mac" query. The link
  text is the hub's own title, so the hub is the page that claims the query.
- The title and H1 were left alone. "Does Apple Music Have a Visualizer? Yes,
  on Mac. Here's How" is the answer to the page's own query, and "on Mac" is
  the difference between the Mac, the iPhone and the Apple TV, not a claim on
  the generic query. The review suggested removing generic wording from this
  title and the VLC one; there was none to remove, and stripping the platform
  would cost both pages the "visualizer on Mac" queries they are meant to win.

### The VLC page

`/blog/vlc-visualizer-mac` sat at position 14.0 with 62 impressions.

- The first paragraph now says "VLC visualizations" and says there is nothing
  separate to download, because "vlc visualizations download" (32.5) shows
  people want the install steps rather than the menu path.
- The first paragraph links to the hub, for the same reason as above.

### One misspelling

`/comparison/vibresia-vs-synesthesia` ranked for "syneshtesia alternative"
(4 impressions, position 38.2). The FAQ answer for "Is there a free alternative
to Synesthesia?" now says once that the misspelling is the same app.

### Nothing changed on purpose

- **No A/B test.** No template reached 1,000 pageviews in the month (2b 664,
  2d 264, 2c 151, 2a 115), so no experiment was created. The 2b referee
  pages are closest. They have had 576 visits and no download clicks, which
  reads as a placement problem rather than a wording one.
- **No pages merged.** Three pages rank for "music visualizer mac": the hub
  at positions 50 to 87, the Apple Music page at 46 to 79 and the VLC page at
  92. They answer three different questions, so nothing was merged.
- **The VDMX pages were left alone.** "vdmx vs resolume" also ranked
  `/comparison/vmix-vs-resolume` at 23 and `/comparison/touchdesigner-vs-vdmx`
  at 26, but neither page says "VDMX vs Resolume" anywhere, so there was
  nothing to remove.

### Pages with no impressions, checked

`/comparison/projectm-vs-milkdrop`, `/comparison/touchdesigner-vs-blender` and
`/comparison/vibresia-vs-plane9` had no impressions in November. All three are
in `/sitemaps/comparisons.xml`, return their own canonical, carry
`index, follow`, run 1,200 to 2,400 words and are linked from the comparisons
hub. Nothing is wrong with them: they went live on 2026-11-02 and 2026-11-03,
so they are a month old. Checking whether Google has indexed them needs URL
Inspection, which this session could not run.

### Checked live on 2026-12-01

Every changed URL returns 200 with the new title, description and H1: the
four referee pages, the Apple Music page, the VLC page and the Synesthesia
page. The "iTunes visualizer on Mac" heading is on the Apple Music page, the
first paragraph of both question pages links to the hub, and the "syneshtesia"
answer is on the Synesthesia page.

All four sitemaps serve, and the `lastmod` dates for the six changed URLs
moved to 2026-12-01. Googlebot, GPTBot and ClaudeBot get 200. `llms.txt` is
unchanged and byte-for-byte identical to the tree (MD5
`396c093cccd4062e85cc74a70e6da2a3`). A `.html` URL still redirects to the
clean URL with a 307.

The sitemap is worth re-submitting in Search Console by hand, because the
`lastmod` dates moved. That needs an account, so it was not done here.

## 2026-11-04 (deployed 2026-11-04): Parachord, on the list and with a page

| URL | Target query |
| --- | --- |
| `/blog/parachord-visualizer-mac` | parachord visualizer |
| `/blog/apple-music-visualizer` | does apple music have a visualizer |

- Parachord is on the list of music apps: it is in `content/data/music-apps.json`
  with facts from its own README, so it appears in the table of apps on the hub
  page and in the list of spokes below it.
- It has a page of its own. Parachord is a multi-source player, in the lineage
  of Tomahawk, and its own feature list has no visualiser in it — so the page
  says that plainly, and says that Vibresia is the visualiser built into it
  rather than a second app to install.
- The page sets out Parachord's copy-protection rules, because they shape what
  any visualiser can do: the scene reads audio that is already playing, in
  Parachord's own renderer, and never touches a key or intercepts a stream.
- Demand evidence: owner request 2026-11-04, no autocomplete suggestions. The
  page is built because the owner asked for it, not because search data asked
  for it.
- Every fact about Parachord is quoted from its own GitHub page, and the
  source checker confirms the quotes are there.
- Checked live on 2026-11-04: the page returns 200 with its own canonical and
  FAQPage; the hub page lists Parachord; `/sitemaps/questions.xml` lists the
  new page; Googlebot and GPTBot get 200; a `.html` URL redirects to the clean
  URL with a 307.

## 2026-11-03 (deployed 2026-11-03): the Twitch record, corrected

| URL | Target query |
| --- | --- |
| `/blog/twitch-visualizer-mac` | visualizer for twitch |

- Twitch's App Store listing covers iPhone, iPad, Apple TV and iMessage, so
  the page now says there is no native Twitch app for Mac rather than
  "for macOS".
- The list of browsers Twitch is watched in is no longer quoted from the
  page. That page is rendered by script, so the list was read from the
  rendered page and marked as one to check by hand, rather than quoted from
  HTML that is not there.
- The source checker now compares the two hosts of a redirect both ways
  round, so a help centre that moves from `support.example.com` to
  `www.example.com` is still the same publisher, and only a redirect to a
  different site is a failure.
- Checked live on 2026-11-03: the page returns 200 and the corrected
  wording is on it.

## 2026-11-03 (deployed 2026-11-03): batch 10, question pages for Plex and Twitch

The site is heading for about 50 pages in total rather than 50 of one
kind, and these are the kind that were thin: questions people actually
ask about a service.

| URL | Target query |
| --- | --- |
| `/blog/plex-visualizer-mac` | visualizer for plex |
| `/blog/twitch-visualizer-mac` | visualizer for twitch |

- Plex is the first app in the cluster that actually has visualisers, and
  the page says where they are: in Plexamp and the mobile apps, behind
  Plex Pass, and not in the Mac desktop app or the web player, which is
  where a lot of people play their library on a Mac.
- Twitch has none. Its animated graphics are alerts for followers, Bits
  and raids. The page is honest about that and useful anyway, because for a
  music stream the visual layer comes from another app, and an app that
  listens to the Mac's system audio can be captured into the streaming
  software like any other source.
- The source checker now covers the facts behind the "visualizer for {app}"
  pages as well as the competitor records, and it caught three Plex quotes
  that were not on the page as written.
- `llms.txt` now lists every referee pair from the pairs file, in three
  groups, rather than a hand-kept list of thirty-five comparisons.
- Checked live on 2026-11-03: both pages return 200, the comparisons hub
  links the new pairs, and `llms.txt` lists all 28 referee pairs.

## 2026-11-03 (deployed 2026-11-03): batch 10, seven more referee pairs

| URL | Target query |
| --- | --- |
| `/comparison/touchdesigner-vs-after-effects` | touchdesigner vs after effects |
| `/comparison/touchdesigner-vs-notch` | touchdesigner vs notch |
| `/comparison/vmix-vs-tricaster` | vmix vs tricaster |
| `/comparison/vmix-vs-atem` | vmix vs atem |
| `/comparison/watchout-vs-disguise` | watchout vs disguise |
| `/comparison/watchout-vs-pixera` | watchout vs pixera |
| `/comparison/qlab-vs-propresenter` | qlab vs propresenter |

- Six new records, each researched from the maker's own pages: After Effects
  (Adobe), Notch, TriCaster (Vizrt), ATEM (Blackmagic Design), disguise and
  Pixera (AV Stumpfl). Every one of the 362 sources in the file is confirmed
  by quote.
- Three of the six homepages in the brief were wrong, which is what the
  check is for: pixera.com is a maker of microscope cameras rather than the
  live media software, notch.com belongs to an engineering firm, and
  vizrt.com's old TriCaster path returns 404.
- Two pairs were researched and dropped: ProPresenter against EasyWorship
  and against Proclaim. Both are church presentation software, and a church's
  problem is lyrics and scripture on a screen, not visuals that react to the
  music. That is the reasoning that keeps the site off WinAmp, and it
  applies just as much here.
- The source checker now retries with a plain user agent when a browser one
  is refused: Adobe's help server serves plain clients and blocks browsers,
  which had left a dozen Adobe quotes unconfirmed. It also finds a quote the
  page renders with different spacing, which is how Notch's "P rojects saved
  with the Trial" was caught.
- Checked live on 2026-11-03: the seven pages return 200 with their own
  canonical and JSON-LD, the seven reverse orders 301 to the canonical one,
  and `/sitemaps/comparisons.xml` lists 35 URLs.

## 2026-11-03 (deployed 2026-11-03): "Share my sound"

The button on the question-page hub said "Use my microphone", which reads as
the site taking the microphone rather than the reader offering it. It says
"Share my sound" now, which is the word the app already uses for its own
"Share System Audio". The note under it and the FAQ on that page follow the
same vocabulary.

- `/blog/apple-music-visualizer`: the button, the note beside it, and the
  FAQ question, which is now "What happens when I share my sound?".
- The button cannot overflow its row. The message shown when the browser
  refuses the microphone was long enough to run off the side of a phone; it
  is now short, with the explanation in the note beside it, where there is
  room to wrap.
- Nothing else on the site changed. The other mentions of a microphone are
  facts about other products (MilkDrop's line-in, OBS's permission,
  Shadertoy's inputs) and about the app's own source picker, where "Use
  Microphone" is the accurate name.

## 2026-11-02 (deployed 2026-11-02): batch 9, eleven more referee pairs

The URL plan's rows were used up, so this wave came from a wider autocomplete
sweep on 2026-11-02. The playbook's own evidence says third-party X vs Y
pages are the biggest traffic engine, and this is the wave it points at.

| URL | Target query |
| --- | --- |
| `/comparison/vmix-vs-obs` | vmix vs obs |
| `/comparison/vmix-vs-resolume` | vmix vs resolume |
| `/comparison/vmix-vs-wirecast` | vmix vs wirecast |
| `/comparison/watchout-vs-resolume` | watchout vs resolume |
| `/comparison/qlab-vs-resolume` | qlab vs resolume |
| `/comparison/propresenter-vs-resolume` | propresenter vs resolume |
| `/comparison/propresenter-vs-obs` | propresenter vs obs |
| `/comparison/propresenter-vs-vmix` | propresenter vs vmix |
| `/comparison/houdini-vs-touchdesigner` | houdini vs touchdesigner |
| `/comparison/madmapper-vs-touchdesigner` | madmapper vs touchdesigner |
| `/comparison/madmapper-vs-millumin` | madmapper vs millumin |

- Six new records, each researched from the maker's own pages: vMix
  (StudioCoast), ProPresenter (Renewed Vision), WATCHOUT (Dataton), QLab
  (Figure 53), Houdini (SideFX) and Wirecast (Telestream). Every fact
  carries a source and a date; `scripts/check-sources.mjs` fetched 270
  sources and confirmed 170 of them by quote.
- Four of the six homepages in the brief were wrong, and the research caught
  all four: ProPresenter is Renewed Vision, not Renewed Media; WATCHOUT's
  product page has moved; vMix is documented at vmix.com, because vmix.tv
  is now a different business; and QLab's site redirects to qlab.app. Each
  record carries the URL that resolves.
- One note in the plan was wrong and was dropped rather than built:
  "synesthesia vs mobius" is not the VJ software. The suggestions around
  it are the Mobius strip and the Strymon pedal.
- Vibresia is the third option on none of them, and that is deliberate:
  these are show, production and creative tools, and Vibresia neither
  performs video nor sequences a show. A page claiming otherwise would be
  wrong for the people reading it.
- Each pair has one canonical order, the order people type, and the reverse
  301s to it. The redirects are now generated from the pairs file, so a new
  pair cannot be forgotten.
- 39 search pages now, and 29 competitor records.

Checked live on 2026-11-02: all 39 search pages and the author page return
200 with their own canonical and JSON-LD; the eleven new reverse orders 301
to the canonical one; `/sitemaps/comparisons.xml` lists 28 URLs,
`blog.xml` 3 and `questions.xml` 9; `robots.txt` lists all three sitemaps;
`llms.txt` lists every new pair; and the comparisons hub lists them.

## 2026-11-02 (deployed 2026-11-02): batch 8, more referee pairs

The URL plan's "later" rows were used up, so this wave came from fresh
demand research: Google autocomplete on 2026-11-02. The playbook's own
evidence says third-party X vs Y pages are the biggest traffic engine, and
this batch has the pairs people actually type.

| URL | Target query | Demand evidence |
| --- | --- | --- |
| `/comparison/resolume-vs-madmapper` | resolume vs madmapper | autocomplete: "resolume vs madmapper", "madmapper alternative" |
| `/comparison/resolume-vs-obs` | resolume vs obs | autocomplete: "resolume vs obs", "obs alternative for mac" |
| `/comparison/resolume-vs-millumin` | resolume vs millumin | autocomplete: "resolume vs millumin", "millumin alternative" |
| `/comparison/touchdesigner-vs-blender` | touchdesigner vs blender | autocomplete: "touchdesigner vs blender", "blender vs touchdesigner" |
| `/comparison/touchdesigner-vs-vvvv` | touchdesigner vs vvvv | autocomplete: "touchdesigner vs vvvv", "vvvv alternatives" |

- Five new records, each researched from the maker's own pages: MadMapper
  (Digidance), OBS Studio (OBS Project), Millumin, Blender (Blender
  Foundation) and vvvv. Every fact carries a source and a date, and
  `scripts/check-sources.mjs` fetched 177 sources and confirmed 115 of
  them by quote.
- Vibresia is the third option on none of them, and that is deliberate:
  Resolume, MadMapper, Millumin, Blender and vvvv are show or production
  tools, and Vibresia neither performs video nor sequences a show. A page
  claiming otherwise would be wrong for the people reading it.
- The comparison that matters on `/comparison/resolume-vs-obs` is not the
  price. OBS Studio has no built-in MIDI, OSC, NDI, Spout or DMX at all, and
  each comes from a community plug-in; Resolume has all of them, with DMX in
  Arena.
- `/comparison/touchdesigner-vs-blender` turns on one fact: Blender cannot
  drive visuals from live system audio, because its frequency analysis node
  samples a sound held in the file rather than an incoming signal.
- `/comparison/touchdesigner-vs-vvvv` turns on the platform: vvvv has no
  native macOS version, so on a Mac TouchDesigner is the one that runs on
  your own hardware.
- Each pair has one canonical order, the one people search, and the reverse
  301s to it. A test now fails if a pair has no redirect.
- The three referee pairs from batch 6 got the same "Control and
  connections" treatment, and projectM and MilkDrop now carry their own
  limits and I/O, so a page can say what a MilkDrop preset engine can and
  cannot be wired into.

Checked live on 2026-11-02: all 28 search pages and the author page return
200 with their own canonical and JSON-LD; the five new reverse orders 301 to
the canonical one; `/sitemaps/comparisons.xml` lists 17 URLs, `blog.xml` 3
and `questions.xml` 9; and `robots.txt` lists all three sitemaps.

## 2026-11-02 (deployed 2026-11-02): what each app can be wired into

The VJ records were thin on limits and I/O, so the referee pages couldn't
compare the two apps on the thing that decides a live-show rig: what you can
connect to it. Resolume, VDMX, TouchDesigner and NestDrop now carry MIDI,
OSC, Syphon, Spout, NDI, DMX and video, each with its own source and date.

| URL | Change |
| --- | --- |
| `/comparison/resolume-vs-vdmx` | A "Control and connections" table. The caveat that used to say our record of Resolume didn't cover its control options or video connections is gone: it does now. |
| `/comparison/resolume-vs-touchdesigner` | The same table. Arena's show features, and the shared-memory limit on TouchDesigner's Syphon and Spout. |
| `/comparison/touchdesigner-vs-vdmx` | The same table. Both wire into the same gear; VDMX has no Spout because it is macOS only. |

- Facts came from each product's own documentation, researched by six
  sub-agents, one per product, and merged by the lead agent. Nothing is
  stated that isn't on a page we can name.
- "Not that we could find" is an answer. Where a product's own site doesn't
  document a protocol, the cell says so rather than implying the product
  can't do it: VDMX's Spout cell reads that Spout is for Windows and VDMX is
  macOS only.
- A limit is now either a sentence or a sentence with its own source, so a
  limit that came from a manual rather than the profile page says which.
- A page's source list now names only the pages it actually states facts
  from. Before, a record carried more facts than any one page repeated and
  the list named all of them.
- New `scripts/check-sources.mjs` fetches every source a fact leans on and
  asks whether it stayed on the site we named and whether the quote we
  recorded appears on it. It exists because a validator can check a source
  URL is a URL but not that it is the page the fact came from: research
  returned `resolution.com` for a Resolume page, which answers 200 and
  belongs to a different company. All 86 sources pass.
- Not deployed yet. The deploy is the owner's.

## 2026-11-02 (deployed 2026-11-02): one sitemap per template

The question pages were listed in the same sitemap as the best-of lists, so
Search Console could not report on the two kinds of page apart. The question
pages now have their own `/sitemaps/questions.xml`, listed in `robots.txt`;
`blog.xml` carries the best-of lists alone and `comparisons.xml` the
head-to-heads and the hub.

- Submit `/sitemaps/questions.xml` in Search Console after the deploy, with
  the other two, so each template's impressions can be read separately. The
  monthly review reports by template, and it needs the sitemaps to match.
- The question pages move out of `blog.xml` and into `questions.xml`. The
  URLs don't change, so nothing needs a redirect.

## 2026-11-02 (deployed 2026-11-02): batch 6, referee pages

Template 2b at `/comparison/{a}-vs-{b}`, from `content/data/competitor-pairs.json`:
projectM vs MilkDrop (third option on), NestDrop vs MilkDrop, Resolume vs
VDMX, Resolume vs TouchDesigner, TouchDesigner vs VDMX (third option off: no
Vibresia call to action, reel or mention). A test fails if Vibresia appears on
a pair that didn't opt in. Reverse orders 301 to the canonical one
(`site/_redirects`). The hub lists them under "Other apps, side by side".

- Drafted by five sub-agents from a written brief, one page each; reviewed
  against the records before building. Resolume vs VDMX gained a note that
  Resolume's record doesn't cover its controls or video connections, so the
  VDMX section isn't read as saying Resolume lacks them.
- VDMX's record gained pricing: VDMX6 US$199.99, VDMX6 Plus US$349, one-time
  (store page; vidvox.net rounds to 199).
- Records are thin on limits and I/O for VJ tools; filling them would make
  these pages stronger.
- `docs/seo.md` gained section 7 (lessons from this run), and
  `seo-playbook-status.md` records where the work stands.

## 2026-11-02 (deployed 2026-11-02): batch 5, three more spokes, footer, routines

- Spokes for Amazon Music, Deezer and VLC, researched by three sub-agents.
  VLC is the one app with its own visualiser (Audio, then Visualizations;
  VideoLAN's docs), so its page shows how to turn it on; the hub now says so.
  Verdict tables leave out a row that has no fact (VLC has no web player).
- Check by hand: Amazon's main help pages couldn't be read; its facts come
  from Amazon-owned help mirrors and an Apple forum thread, and whether its
  Mac app is still offered is unclear.
- Footer links "Visualizers for every music app" (the hub) on every page.
- Routines: the monthly SEO review now proposes a CTA experiment for any
  template past 1,000 visits a month; a new quarterly routine re-checks
  competitor prices (1 Feb, May, Aug, Nov) and opens an issue.

## 2026-11-02 (deployed 2026-11-02): batch 4, question pages

Template 2d, the first of its kind, so it waits for Syd's approval before it
merges. Hub `/blog/apple-music-visualizer` ("does apple music have a
visualizer") with a live Vibresia scene drawn in the browser by
`site/share/preview.js`, following the microphone if the reader allows it
(nothing recorded or sent). Spokes for Spotify, YouTube Music, SoundCloud,
TIDAL and Mixcloud, each with a verdict table computed from
`content/data/music-apps.json`.

- App facts were researched by five sub-agents in parallel and merged by the
  lead agent. No service documents a visualiser except Apple's Music app,
  so pages say "not that we could find", not "no".
- Check by hand before merging (the build prints these): SoundCloud's and
  TIDAL's help centres block automated reading, so their facts come from
  search snippets; TIDAL's macOS minimum disagrees (14 on its page, 12 in
  Homebrew). Apple Music's web player fact needs its page confirmed.
- Mixcloud has no autocomplete demand; built at Syd's request. Prune first if
  it gets no impressions.
- New "later" spokes with demand: Amazon Music, VLC, Deezer.
- Spokes need 300 words plus the computed table (Phase 5); hubs and
  comparisons stay at 600.

## 2026-11-02 (deployed 2026-11-02): schema, author and reel

- Every indexable page now carries one shared `Organization` (Minith Labs,
  `https://minithlabs.com/#org`) and `WebSite` node from
  `content/data/schema.json`, and an `FAQPage` whose questions are visible
  on the page. New FAQs on the homepage, `/agents`, `/comparison`, the
  author page and all 18 `/share/{scene}` pages. `scripts/check-schema.mjs`
  (in `npm test` and the release script) fails any indexable page without
  them. Noindex pages (privacy, terms, `/vibe`, `/vibescapes`, `/share/`,
  `/s/{id}`) are skipped.
- Author: `content/data/author.json`, from Syd's answers to five questions.
  Byline now "a visual artist and developer who makes Vibresia"; the Person
  schema gains jobTitle, description, image (GitHub avatar), knowsAbout and
  LinkedIn and X in sameAs. `/author/syd-lawrence` is now generated, with a
  bio and a list of every search page.
- The homepage demo reel (`media/demo-low.mp4`, poster first) is on every
  search page under the table, loaded only when scrolled near, so it doesn't
  slow the first paint. Its first play is counted as `demo_played`.

## 2026-11-02 (deployed 2026-11-02): batch 3

Four more head-to-heads, chosen by "{competitor} alternative(s)" demand in
Google autocomplete (2026-11-02), where Vibresia is a real answer for the
searcher. Author: Syd Lawrence.

| URL | Target query | Title |
| --- | --- | --- |
| `/comparison/vibresia-vs-projectm` | projectm alternative | projectM Alternative for Mac (2026): Vibresia vs projectM |
| `/comparison/vibresia-vs-plane9` | plane9 alternatives | Plane9 Alternative for Mac (2026): Vibresia vs Plane9 |
| `/comparison/vibresia-vs-magic-music-visuals` | magic music visuals alternative | Magic Music Visuals Alternative (2026): Vibresia vs Magic |
| `/comparison/vibresia-vs-shadertoy` | shadertoy alternative | Shadertoy Alternative for Music (2026): Vibresia vs Shadertoy |

- Magic Music Visuals and Shadertoy block automated reading with a human
  check, so their records come from third-party pages (Wikipedia; a 2021
  VintageSynth article) and are marked `"via": "third-party"`. Their pages
  say so in the sources section, and the price cell reads "Not confirmed"
  rather than guessing. Magic's prices (found only in 2020-2021 sources)
  are left out until someone confirms them on its site.
- Demand without a head-to-head: Resolume, Winamp, VDMX, NestDrop,
  Specterr and VideoSync. Their searchers want a VJ tool, a music player or
  a music-video maker, which Vibresia isn't. Resolume stays a "later"
  referee list.
- All six head-to-heads link to each other and to `/comparison`.
- `docs/seo.md` gained "How an agent runs this": which gates need a person,
  what done means, git, first-wave volume, and delegating to sub-agents.
  2c now lives at `/comparison/{product}-vs-{competitor}` and covers the
  singular "{competitor} alternative" query.

Checked live on 2026-11-02: the four pages and the updated hub return 200
with their own canonical and JSON-LD; `/sitemaps/comparisons.xml` lists 7
URLs; `llms.txt` lists every comparison.

Core Web Vitals, 2026-11-02 (lab, in a browser at 375px, not throttled; the
PageSpeed Insights API was over its keyless daily quota): best-of and
head-to-head pages are about 65 KB in total with no layout shift (CLS 0) and
a 30-170 ms time to first byte. The two render-blocking requests are the
Google Fonts stylesheet and `/chrome.css`. Paint timings need a foreground
tab or PageSpeed Insights; take field data from Search Console once the
pages have traffic.

`docs/seo.md` also gained "Keep the playbook moving": five qualifying
questions at the end of every step.

## 2026-11-02 (deployed 2026-11-02): batch 2

Template 2c, head-to-heads at `/comparison/vibresia-vs-{competitor}`. Author:
Syd Lawrence. These replace the planned "{competitor} alternatives" lists for
Synesthesia and TouchDesigner: just the two apps, the case for Vibresia, and
who should pick the other one.

| URL | Target query | Title | Schema |
| --- | --- | --- | --- |
| `/comparison/vibresia-vs-synesthesia` | synesthesia free alternative | Synesthesia Alternative for Mac (2026): Vibresia vs Synesthesia | Article, BreadcrumbList, SoftwareApplication x2, FAQPage |
| `/comparison/vibresia-vs-touchdesigner` | touchdesigner alternatives for mac | TouchDesigner Alternative (2026): Vibresia vs TouchDesigner | Article, BreadcrumbList, SoftwareApplication x2, FAQPage |

- New sitemap `/sitemaps/comparisons.xml`, listed in `robots.txt`; both
  pages in `llms.txt`.
- Synesthesia's record gained a pricing section (Standard US$199, Pro
  US$399, one-time; the page shows "$" with no currency code). The best-of
  page's price cell for Synesthesia changed from "Free to try; paid plans on
  its site" to "US$199, one-time", and it links to the new comparison.
- Resolume stays a "later" referee list, with no head-to-head: its
  searchers want another VJ tool, and Vibresia isn't one.
- New hub `/comparison` lists every head-to-head, is in the comparisons
  sitemap and is linked from every page's footer. Each head-to-head links to
  the hub and to every other head-to-head ("More comparisons").
- New check `scripts/check-links.mjs` (in `npm test` and the release
  script): every sitemap page must be reachable from the homepage, and no
  internal link may lead nowhere. Deepest sitemap page is two clicks from
  the homepage.
- Price cells for an app with a free tier beside paid ones now read "Free
  version; paid from ..." instead of "Free" (TouchDesigner on the hub).

## 2026-11-02 (deployed 2026-11-02): batch 1

Batch 1 of `content/url-plan.csv`. Template 2a. Author: Syd Lawrence.

| URL | Target query | Title | Schema |
| --- | --- | --- | --- |
| `/blog/best-music-visualizer-for-mac-2026` | best music visualizer for mac | Best Music Visualizer for Mac (2026): 7 Apps Compared | Article, BreadcrumbList, ItemList, FAQPage |
| `/blog/milkdrop-alternatives-mac-2026` | milkdrop alternative for mac | MilkDrop Alternatives for Mac (2026): 5 Options Compared | Article, BreadcrumbList, ItemList, FAQPage |
| `/blog/does-milkdrop-work-on-mac` | does milkdrop work on mac | Does MilkDrop Work on Mac? No, but Its Presets Can | Article, BreadcrumbList, FAQPage |
| `/author/syd-lawrence` | (author page) | Syd Lawrence, who makes Vibresia | ProfilePage, Person |

- Links: every page's footer links to the first two; each search page links
  to the other two and to the author page.
- New sitemap `/sitemaps/blog.xml`, listed in `robots.txt`. The author page
  is in `/sitemap.xml`.
- The three pages are listed in `llms.txt` under "Comparisons".
- Download links carry `src=seo-{slug}-{top|bottom}`. Every event on a
  search page carries `template` (from `<meta name="seo-template">`), and
  `download_clicked` adds `slug`.
- Analytics go through `/ingest/batch/` on vibresia.com (the Worker passes
  them to PostHog), so blocklists that name PostHog's host don't skew one
  template against another. Every site page now points there.
- First touch: the first pageview sets `$initial_pathname` and
  `$initial_referring_domain` on the person.
- PostHog dashboard "Search pages by template" (Shareware project):
  visits, download click rate, per-page totals and server-counted
  downloads. Search Console (`sc-domain:vibresia.com`) is connected and
  syncing by page, query, and query and page; its tile is added once those
  tables have data.
- Demand evidence: Google autocomplete on 2026-11-02 (no volume data).
- Competitor facts checked 2026-11-02, from each app's own pages.

Checked live on 2026-11-02: every page above, the `/comparison` hub and the
author page return 200 with their own canonical and JSON-LD; the three
sitemaps and `robots.txt` serve; Googlebot and GPTBot get 200; `/ingest`
forwards to PostHog (a GET is 405, any other path 404). `.html` URLs and a
trailing slash redirect to the clean URL with a 307 (Cloudflare's asset
handling), and the canonical tags name the clean URL.

Still to do: submit `/sitemap.xml`, `/sitemaps/blog.xml` and
`/sitemaps/comparisons.xml` in Search Console, and note the first
impressions here.
