# Original statistics: shortlist for 2026-Q4

**Quarter.** 2026-Q4
**Planned.** 2026-12-16
**Updated.** 2026-12-16
**Industry.** Consumer music software: a music visualiser for Mac, with a community-built Windows beta.
**Industry source.** `content/product-truth.md` and the audience definition in `docs/positioning/context.md`. `docs/product-facts.md` has no CONFIRM lines.
**Assumptions.** Data source is PostHog project 673583, not the routine's default of Supabase (`docs/stats/index.md`). Usage statistics are on by default in the app, so every app cohort is people who left them on. Every published number needs at least 50 people. The privacy page already has an "Aggregate figures we publish" section (`site/privacy.html`). The licence for published figures is CC BY 4.0, chosen by the owner on 2026-11-12.
**Shortlist.** 2 of 10 ideas are ready, 6 need validation, 1 needs new data, 1 is blocked.
**Shortfall.** The Worker's `download_requested` reports under one distinct id, so no download figure can count people. Several event properties (`source`, `session_summary`) have not yet been read. The app's genre labels come from a heuristic that labelled Ambient for 135 of 136 people.
**Recommended next.** OS-2026Q4-01 (which scene people use most).
**Why this one.** It is ready, clears the 50-person floor for its top five scenes, and answers a question a buyer actually asks. The 2026-11-12 draft (what people look for when they look for a Mac music visualiser) is still waiting on the owner's written sign-off and is not touched.

No number below is a finding. Every "possible headline" is a template.

## OS-2026Q4-01
- **Question.** What do people leave on the screen: which built-in vibescape is used most?
- **Why it matters.** Anyone choosing a visualiser wants to know which scene people actually keep.
- **Who would quote it.** a music-tech writer or newsletter. Nobody has agreed to quote anything.
- **Data source.** `mode_changed` events with `mode` property; distinct person
- **Access verified.** Read verified: 4,598 events from 135 people. Top modes by people: autoScan 135, ribbons 93, spectrum 82, tunnel 75, band 74, custom 46 (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [people who changed scene] used [scene] during [90 days]
- **Cohort.** App users who sent `mode_changed`; 135 people
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people per scene shown; scenes under 50 merged into 'other'
- **Exclusions.** Test and developer installs excluded by install id once identified; none flagged in this read
- **Privacy and consent.** Privacy page covers aggregate figures; usage statistics are on by default and can be switched off, so the cohort is people who left them on
- **Selection bias.** Opt-out users are absent; early adopters of an app distributed outside the App Store
- **Hands-on effort.** 3 hours
- **Elapsed time.** Same day
- **Feasibility.** ready
- **Progress.** planned

## OS-2026Q4-02
- **Question.** How many people who install write their own vibescape?
- **Why it matters.** Creative coders and AI-assistant users want to know whether 'write your own' is used or only advertised.
- **Who would quote it.** a creative-coding newsletter, an AI tools writer. Nobody has agreed to quote anything.
- **Data source.** `custom_vibescape_opened`, `custom_vibescape_tested`, `custom_vibescape_saved`
- **Access verified.** Read verified: opened 328 events from 96 people; saved 147 events from 19 people. Installed 138 events from 137 people (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [installed people] opened the custom editor during [90 days]
- **Cohort.** Installed people; 137
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people; the 'saved' figure behind 19 people is below the floor and is not published
- **Exclusions.** Test installs
- **Privacy and consent.** Covered as in OS-01
- **Selection bias.** Installed people who could open the editor from a menu are all included; app users who found the AI route may use the editor outside the app, uncounted
- **Hands-on effort.** 4 hours
- **Elapsed time.** Same day
- **Feasibility.** needs-validation
- **Progress.** planned

## OS-2026Q4-03
- **Question.** What does a first visit to the site lead to: demo, gallery or download?
- **Why it matters.** Anyone launching a free app wants a benchmark for what visitors do first.
- **Who would quote it.** a growth or indie-launch writer. Nobody has agreed to quote anything.
- **Data source.** `$pageview` first page, `demo_played`, `download_clicked`, person-level
- **Access verified.** Read verified: 4,474 page views from 3,073 people; `demo_played` 1,732 events from 1,211 people (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [first-time visitors] played the demo during [90 days]; Y% of those clicked download
- **Cohort.** Web visitors; 3,073 people
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people per cell
- **Exclusions.** Crawlers and internal traffic. The site marks automation; the property used for that has to be confirmed before publishing
- **Privacy and consent.** No cookies, Do Not Track honoured, footer opt-out; visitors who opt out are absent
- **Selection bias.** Crawlers that run JavaScript inflate `demo_played`; the site's automation marker must be applied
- **Hands-on effort.** 4 hours
- **Elapsed time.** Same day
- **Feasibility.** needs-validation
- **Progress.** planned

## OS-2026Q4-04
- **Question.** Which music sources do people choose: system audio, microphone or the demo tone?
- **Why it matters.** Mac audio tooling people want to know what real users choose.
- **Who would quote it.** an audio-software writer. Nobody has agreed to quote anything.
- **Data source.** `source_changed` with a source property
- **Access verified.** Read verified: 292 events from 134 people. Property name not yet read (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [people who changed source] chose [source]
- **Cohort.** App users; 134 people
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people per source
- **Exclusions.** Test installs
- **Privacy and consent.** Covered as in OS-01
- **Selection bias.** Changing source is an action; people who never change it are uncounted
- **Hands-on effort.** 2 hours
- **Elapsed time.** Same day
- **Feasibility.** needs-validation
- **Progress.** planned

## OS-2026Q4-05
- **Question.** How often do people change the colour palette?
- **Why it matters.** Designers and visual artists ask whether colour control matters.
- **Who would quote it.** a creative-technology blog. Nobody has agreed to quote anything.
- **Data source.** `palette_changed`
- **Access verified.** Read verified: 742 events from 111 people (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [active app people] changed palette at least once during [90 days]
- **Cohort.** Active app people; 111 of 136
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people
- **Exclusions.** Test installs
- **Privacy and consent.** Covered as in OS-01
- **Selection bias.** Active people only
- **Hands-on effort.** 2 hours
- **Elapsed time.** Same day
- **Feasibility.** ready
- **Progress.** planned

## OS-2026Q4-06
- **Question.** What genres does Vibresia hear? (the app's own heuristic)
- **Why it matters.** Music people like genre mix numbers, but the labels here are the app's heuristic, not a catalogue.
- **Who would quote it.** a music-data newsletter. Nobody has agreed to quote anything.
- **Data source.** `genre_detected` with `genre`
- **Access verified.** Read verified: 12,496 events from 136 people. Ambient 135 people, Blues 86, Pop 52, R&B 45, Classical 39, Rock 31 (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [active app people] had [genre] detected during [90 days]
- **Cohort.** Active app people; 136
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people per genre shown
- **Exclusions.** Test installs
- **Privacy and consent.** Track title and artist are sent to Apple's public catalogue for genre when a music app announces them. Aggregate genre counts do not include tracks
- **Selection bias.** Ambient detected for 135 of 136 people suggests the heuristic labels almost anything as Ambient; the number would mislead without that caveat
- **Hands-on effort.** 6 hours, including validating the heuristic
- **Elapsed time.** Waits on the owner confirming how the heuristic works
- **Feasibility.** needs-validation
- **Progress.** planned

## OS-2026Q4-07
- **Question.** Which pages bring people who go on to click download?
- **Why it matters.** Writers covering free-app growth like first-party landing-page evidence.
- **Who would quote it.** a growth newsletter. Nobody has agreed to quote anything.
- **Data source.** `$pageview` first page per person, `download_clicked`
- **Access verified.** Read verified: first pages in 28 days: `/` 540, `/vibescapes` 112, `/blog/best-music-visualizer-for-mac-2026` 45 (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [people first seen on] [page type] clicked download within [28 days]
- **Cohort.** Web visitors; 2,225 in the baseline window
- **Window.** Rolling 28 days
- **Minimum sample.** 50 people per page type, so pages are grouped by type, not listed
- **Exclusions.** Crawlers and internal traffic
- **Privacy and consent.** As OS-03
- **Selection bias.** Last-click attribution per person; blocked by ad blockers
- **Hands-on effort.** 3 hours
- **Elapsed time.** Same day
- **Feasibility.** needs-validation
- **Progress.** planned

## OS-2026Q4-08
- **Question.** How many people stay for a whole session?
- **Why it matters.** App developers like retention-style benchmarks for visual tools.
- **Who would quote it.** a developer newsletter. Nobody has agreed to quote anything.
- **Data source.** `session_summary`, `app_launched`
- **Access verified.** Read verified: `app_launched` 774 events from 136 people. `session_summary` properties not yet read (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** Median session length of [active app people]
- **Cohort.** Active app people; 136
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people
- **Exclusions.** Test installs
- **Privacy and consent.** Covered as in OS-01
- **Selection bias.** Sessions left open overnight skew the median
- **Hands-on effort.** 5 hours
- **Elapsed time.** Same day
- **Feasibility.** needs-validation
- **Progress.** planned

## OS-2026Q4-09
- **Question.** Do people export a video of a vibescape?
- **Why it matters.** Social-first creators want to know whether export is used.
- **Who would quote it.** a creator-economy writer. Nobody has agreed to quote anything.
- **Data source.** `share_video_exported`
- **Access verified.** Read verified: 56 events from 7 people (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [active app people] exported a video
- **Cohort.** Active app people; 136
- **Window.** 2026-09-17 to 2026-12-16
- **Minimum sample.** 50 people
- **Exclusions.** Not applicable
- **Privacy and consent.** Covered as in OS-01
- **Selection bias.** Seven people is below the floor
- **Hands-on effort.** 1 hour
- **Elapsed time.** n/a
- **Feasibility.** blocked
- **Progress.** planned

## OS-2026Q4-10
- **Question.** Mac versus Windows beta: who downloads which?
- **Why it matters.** Cross-platform audio tooling writers like a platform split for a free app.
- **Who would quote it.** an audio-tools writer. Nobody has agreed to quote anything.
- **Data source.** `download_requested` by platform, `/download/windows` page views
- **Access verified.** Read verified: `download_requested` 1,878 events under one distinct id. No platform split read; the person-level count is not available (PostHog project 673583, HogQL read-only on 2026-12-16 over 2026-09-17 to 2026-12-16)
- **Possible headline stat (hypothetical).** X% of [downloads] were [platform]
- **Cohort.** Downloads, not people
- **Window.** Rolling 28 days
- **Minimum sample.** Not applicable until a person-level count exists
- **Exclusions.** Automation requests
- **Privacy and consent.** Not applicable
- **Selection bias.** The Worker reports under one distinct id, so a people count is impossible today
- **Hands-on effort.** 4 hours after the Worker change
- **Elapsed time.** Waits on a Worker change the owner has to approve
- **Feasibility.** needs-new-data
- **Progress.** planned

