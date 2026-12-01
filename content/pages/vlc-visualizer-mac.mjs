// /blog/vlc-visualizer-mac
// Target query: "vlc visualizations mac" (content/url-plan.csv).
// A spoke of /blog/apple-music-visualizer. Facts: content/data/music-apps.json.
// VLC is the one app here with a visualiser of its own, so this page shows
// how to turn it on before it says what Vibresia adds.
import { spoke } from "./_spoke.mjs";

export default (h) => {
    const page = spoke(h, {
        slug: "vlc-visualizer-mac",
        app: "vlc",
        name: "VLC",
        title: "VLC Visualizations on Mac: How to Turn Them On",
        description: "VLC for Mac has built-in visualisations: Audio, then Visualizations. Here's how to turn them on, what they show, and what to use for every other app.",
        h1: "How to use VLC's visualizer on a Mac",
        answer: `VLC visualizations are built into VLC for Mac: play some audio, then choose Audio, then Visualizations, and pick one. There is no separate visualiser to download, the visualisations come with the app. They're effects on VLC's own audio, so they show what VLC is playing and nothing else. For visuals that follow Spotify, a browser or any other app as well, use one that listens to the Mac's sound: Vibresia, which we make, is free, and <a href="/blog/best-music-visualizer-for-mac-2026">the best music visualizer for Mac in 2026</a> compares what there is.`,
        own: {
            h2: "What VLC's visualisations are",
            html: `<p>VideoLAN's documentation lists the effects in VLC's visualizer as scope, spectrum, spectrometer and VU meter, with spectrum the default. They're drawn in a separate video window while the audio plays. If you're playing a music file in VLC and want something on screen, they're already there and free.</p>
    <p>They're measurement-style effects: bars, a waveform and level meters, drawn from VLC's own audio output. That makes them tied to VLC, and it's the reason to reach for something else when the music is coming from Spotify, a streaming site or another player.</p>`,
        },
        faq: [
            { q: "Does VLC have a visualizer on Mac?", a: "Yes. With audio playing, choose Audio, then Visualizations, in VLC for Mac. The effects include spectrum, scope, spectrometer and VU meter." },
            { q: "Can VLC's visualizer show Spotify?", a: "No. VLC's visualisations are effects on VLC's own audio output, so they only show what VLC is playing. Vibresia hears the Mac's system audio, so it follows Spotify and every other app." },
            { q: "Are VLC's visualizers a separate download?", a: "No. VLC's visualisations come with the app, so the only download is VLC for Mac itself, which VideoLAN gives away free. Play something, then choose Audio, then Visualizations." },
        ],
    });

    // The page is shown for "vlc visualizations download" and never says where
    // VLC comes from, or that the visualisations are part of the download. A
    // spoke takes one section of its own, and content/pages/_spoke.mjs is
    // shared by every app page, so this one is added here rather than there.
    page.sections.splice(0, 0, {
        h2: "Where to download VLC for Mac",
        html: `<p>There is no separate visualiser to download. VLC's visualisations are built into the app, so the only download is VLC for Mac itself, which VideoLAN gives away free.</p>
    <p>Open it, play something, then choose Audio, then Visualizations, and pick the effect you want.</p>`,
    });

    page.updatedISO = "2026-12-01";
    return page;
};
