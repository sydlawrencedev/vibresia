1. /blog/plex-visualizer-mac
   line: - [Does Plex have a visualiser?](https://vibresia.com/blog/plex-visualizer-mac): partly, in Plexamp and the mobile apps as a Plex Pass feature, and what works in the desktop app or browser
2. /blog/twitch-visualizer-mac
   line: - [Does Twitch have a visualiser?](https://vibresia.com/blog/twitch-visualizer-mac): no, its graphics are alerts for stream events, so the visuals come from the broadcaster, and how to capture them on a Mac
3. /blog/parachord-visualizer-mac
   line: - [Does Parachord have a visualiser?](https://vibresia.com/blog/parachord-visualizer-mac): no, it is a multi-source player, and Vibresia draws whatever the Mac is playing
4. /vibescapes
   line: - [The gallery of vibescapes](https://vibresia.com/vibescapes): the ones that come with Vibresia and the ones people have written and shared, newest first, each with its maker's name

## Judgement calls

**The brief's premise about Parachord does not match the page.** The brief says Parachord makes music videos from a track. The page source says nothing of the kind. It calls Parachord a multi-source player in the lineage of Tomahawk, cites Parachord's own README as listing no visualiser, and spends its second section on why a system-audio visualiser suits a resolver that jumps between Spotify, Apple Music, Amazon Music, YouTube, Bandcamp, SoundCloud, a Subsonic server and local files. The page's code comment is explicit that there is no integration between the two apps. I wrote the line to the page, with no video claim. If Parachord does have a video feature, it is not on this page and would need its own sourced line.

**Spelling.** The three page titles and H1s use "visualizer", and so does the existing Apple Music line in the file. I used "visualiser" to hold the house rule on American spellings, which the brief also requires. If you would rather the labels matched the on-page H1s exactly, it is one word in each of the three lines.

**Placement.** The three app lines belong in "Comparisons", with the existing app cluster and the VLC line. Each needs its own note, since a page about stream alerts and a page about a multi-source player do not share one. The gallery line does not belong in that section at all: it is Vibresia's own page, it names no other app, and it is the only page on the site whose content comes from other people. Put it with the app's own links above the "Comparisons" heading, next to "Setting up an AI assistant". The generator only rewrites the `chrome:referees` block, so none of these lines will be moved by a build.
