// /blog/what-is-a-music-visualiser
// Target queries: "what is a music visualiser", "what is a song visualizer".
// An explainer, not a ranked list. Facts about other products come through
// the helpers. GooM is in the same search cluster but has no record yet, so
// this page does not name it.

export default (h) => ({
    slug: "what-is-a-music-visualiser",
    template: "2a",
    publishedISO: "2026-12-03",
    updatedISO: "2026-12-03",
    title: "What Is a Music Visualiser? How It Follows a Song",
    description: "A music visualiser turns sound into moving pictures. Here's what it listens for, and the difference between one app's effect and one that hears the whole Mac.",
    eyebrow: "Music visualisers",
    breadcrumb: "What is a music visualiser?",
    h1: "What is a music visualiser?",
    answer: `A music visualiser is a program that draws moving pictures from sound. It listens to a song, picks out things like the beat, the bass and the louder moments, and uses those to change what is on screen. It does not play the music, edit it, or replace the app the song is coming from. It only adds a picture that moves with it.`,
    cta: "See it follow whatever is playing",
    sections: [
        {
            h2: "What it is listening for",
            html: `<p>The simplest visualisers watch how loud the sound is and make something pulse when it gets louder. A more useful one splits the sound. Bass, the low end, often drives a slow swell. Mids and treble move smaller, faster parts of the picture. A beat detector marks the hits, so a scene can cut or flash on time instead of drifting. Tempo is the speed of those hits, which is what lets a scene change on the bar rather than at random.</p>
    <p>None of that needs the visualiser to know the song's name. It can do the job from the sound alone. Some go further. Vibresia, which we make, notices when the track changes in Apple Music or Spotify and looks the title and artist up in Apple's public catalogue to work out a genre. That is extra. The picture still comes from the sound.</p>`,
        },
        {
            h2: "Where the sound comes from",
            html: `<p>This is the split that matters when you are choosing one. A visualiser built into a music app only hears that app. Apple's own is the clear case: open the Music app, play a song, and choose Window, then Visualizer. ${h.limit("apple-music-visualizer")}. Switch to Spotify, a browser tab or a film and that picture stops, because the Music app is no longer what is playing.</p>
    <p>The other kind listens to the computer, not to one player. On a Mac, system audio is the mix of whatever is coming out of the speakers. A visualiser that hears that mix keeps going when you change apps. Vibresia works that way. It also offers the microphone and a built-in demo tone, so you can see it move with the room or with no music app open at all. Nothing is uploaded: the analysis happens on the Mac.</p>`,
        },
        {
            h2: "A preset, a scene, and a plug-in",
            html: `<p>People use three words for what is on screen, and they are not the same thing.</p>
    <p>A preset is a saved look, usually a file of equations. MilkDrop, the Winamp visualiser, is famous for these. ${h.strength("milkdrop", 0)}. The presets outlived the player: ${h.link("projectm")} is an open-source rebuild that plays the same preset files on Mac, Windows and Linux. ${h.limit("projectm", 2)}. ${h.limit("projectm", 3)}.</p>
    <p>A scene, in Vibresia, is one GLSL function, <b>vec3 render(vec2 p, float t)</b>. The app compiles it, draws it and reports errors in plain words. There are 18 built-in scenes, and Auto Scan moves between them on the beat. You can write one yourself, or describe one to an AI assistant and have it written. It does not play MilkDrop presets.</p>
    <p>A plug-in is a piece of software that only runs inside another program. MilkDrop is a Winamp plug-in for Windows. ${h.limit("milkdrop")}. If the host app is not running, the plug-in is not either.</p>`,
        },
        {
            h2: "What people use one for",
            html: `<p>Most of the time it is a second screen. A display beside the work, a TV while people are in the room, or full screen while an album plays. The music source changes more often than the picture needs to: a playlist, then a video someone sends, then a browser tab. A visualiser tied to one app goes dark at the first switch. One that hears the Mac does not.</p>
    <p>It is not a show-control system. It does not cue lights, map a projection onto a building, or run a VJ set. Those are different jobs, and the comparison pages on this site are where those tools are set against each other. A music visualiser's job is the picture that follows the song.</p>`,
        },
        {
            h2: "A song visualizer is the same thing",
            html: `<p>Search spells it both ways. "Music visualiser" and "song visualizer" are the same question: something on screen that moves with a track. British spelling uses an s, American spelling a z. The programs do not care which word you typed.</p>
    <p>What does change the answer is the device. Vibresia is a Mac app. It needs ${h.rec("vibresia").requirements}. There is no iPhone, iPad, Android or Linux version. A community-built Windows beta exists, and it plays the same scenes, but it does not yet have every Mac feature. If you wanted a visualiser inside one phone app, that is a different product from one that hears a Mac.</p>`,
        },
        {
            h2: "Where to go from here",
            html: `<p>If you want the short list of Mac apps, read <a href="/blog/best-music-visualizer-for-mac-2026">the best music visualizer for Mac in 2026</a>. If you wanted MilkDrop's presets, <a href="/blog/does-milkdrop-work-on-mac">does MilkDrop work on a Mac?</a> says no, and what does. If the question was about one player, the app pages start at <a href="/blog/apple-music-visualizer">Apple Music</a> and cover Spotify, YouTube Music, SoundCloud, TIDAL, Amazon Music, Deezer, Mixcloud, VLC, Plex and Twitch.</p>`,
        },
    ],
    faq: [
        { q: "What is a music visualiser?", a: "A program that draws moving pictures from sound. It follows loudness, and often the beat, bass, mids and treble, without playing or editing the song." },
        { q: "What is a song visualizer?", a: "The same thing. Song visualizer and music visualiser are two spellings of one question: a picture that moves with a track." },
        { q: "Does a visualiser work with every music app?", a: "Only if it listens to the computer's sound, not to one player. Apple's own visualiser only hears the Music app. Vibresia hears the Mac's system audio, so it follows Spotify, a browser and a film as well." },
        { q: "Is a music visualiser the same as a VJ tool?", a: "No. A visualiser follows the music. A VJ tool is for performing visuals in a live show, with clips, cues and outputs a listening visualiser does not have." },
    ],
    related: [
        { href: "/blog/how-to-make-a-music-visualizer", text: "How to make a music visualizer" },
        { href: "/blog/best-music-visualizer-for-mac-2026", text: "The best music visualizer for Mac in 2026" },
        { href: "/blog/does-milkdrop-work-on-mac", text: "Does MilkDrop work on a Mac?" },
        { href: "/blog/apple-music-visualizer", text: "A visualiser for every music app" },
        { href: "/comparison", text: "Vibresia compared with other visualisers" },
    ],
});
