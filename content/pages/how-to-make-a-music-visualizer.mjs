// /blog/how-to-make-a-music-visualizer
// Target query: "how to make a music visualizer". The page answers it as
// how to build a vibescape in Vibresia. Steps come from VisualiserMac/README.md
// and the published /agents page. Editor apps (CapCut, Resolve, Blender,
// After Effects, Premiere) are out of this page.

export default (h) => ({
    slug: "how-to-make-a-music-visualizer",
    template: "2a",
    publishedISO: "2026-12-03",
    updatedISO: "2026-12-03",
    title: "How to Make a Music Visualizer in Vibresia",
    description: "Build a vibescape in Vibresia: one GLSL function, vec3 render(vec2 p, float t). Paste it, press Test, or have an assistant write it.",
    eyebrow: "Making a vibescape",
    breadcrumb: "How to make a music visualizer",
    h1: "How to make a music visualizer",
    answer: `In Vibresia you make one by writing a vibescape. A vibescape is a single GLSL function, <b>vec3 render(vec2 p, float t)</b>, that returns a colour for each point on the screen. The app already listens to the Mac and hands you the music as numbers, so the function is only the picture. You can paste the code, open a file someone sent you, or describe the picture and have an assistant write it.`,
    cta: "Get Vibresia free and write one",
    sections: [
        {
            h2: "Open a new vibescape",
            html: `<p>In the app, choose <b>View All</b>, then <b>+ Custom Vibescape</b>. That sheet is the whole workshop. It offers three ways in, and you can use any of them:</p>
    <ul>
    <li>Paste GLSL you already have.</li>
    <li>Ask an AI assistant to write it. The sheet includes a prompt for that.</li>
    <li>Open a file somebody sent you.</li>
    </ul>
    <p>Nothing is saved until it compiles. Press <b>Test</b> and the app draws the vibescape so you can see the picture. If the code fails, the failure is explained in words, not as a graphics-driver log. It needs ${h.rec("vibresia").requirements}.</p>`,
        },
        {
            h2: "The function you write",
            html: `<p>You write the body of <b>render</b>, not a full shader program. The app supplies <b>main</b>, the uniforms and the helpers. <b>p</b> is the position on screen, centred on 0,0, about -0.5 to 0.5 vertically. <b>t</b> is time in seconds. The function returns a <b>vec3</b> colour.</p>
    <p>A small one looks like this. The ring is geometry. <b>uTreble</b> adds the highs. <b>uActive</b> dims the picture when little is playing, without turning it black.</p>
    <pre><code>vec3 render(vec2 p, float t)
{
    float d = length(p);
    float ring = smoothstep(0.05, 0.0, abs(d - 0.25));
    vec3 colour = vec3(1.0, 0.3, 0.8) * ring;
    colour += vec3(0.2, 0.9, 1.0) * uTreble;
    return colour * (0.2 + 0.8 * uActive);
}</code></pre>
    <p>Change a number and press Test again. That is the loop: edit, test, keep it once the picture is the one you wanted.</p>`,
        },
        {
            h2: "The music is already measured",
            html: `<p>You do not analyse the song yourself. These uniforms are the music, as numbers you can multiply by:</p>
    <ul>
    <li><b>uBass</b>, <b>uMid</b>, <b>uTreble</b> and <b>uLevel</b> are the low, middle, high and overall loudness.</li>
    <li><b>uBeat</b> marks a hit, <b>uBeatStrength</b> says how hard it was, and <b>uBeats</b> counts them.</li>
    <li><b>uBands</b> is the spectrum, 96 bands.</li>
    <li><b>uActive</b> is how much is playing. <b>uTime</b> and <b>uClock</b> are time.</li>
    <li><b>uGenre</b> is the genre as a number: 0 classical, 1 electronic, 2 rock, 3 pop, 4 hip-hop, 5 jazz, 6 blues, 7 country, 8 R&amp;B, 9 ambient. Vibresia fills it from the song's catalogue entry when Apple Music or Spotify says what is playing, and from the sound when it cannot.</li>
    </ul>
    <p>The pointer, the keyboard and a MIDI keyboard are uniforms too, so a vibescape can react to the person as well as to the track. Helpers for shapes, colour and noise are provided. The full list is what the local assistant calls <b>vibescape_reference</b>, so you do not have to memorise it.</p>`,
        },
        {
            h2: "Or have an assistant write it",
            html: `<p>If you would rather describe the picture than write the function, point an assistant at Vibresia. The app ships a local MCP server: the same binary, run with <b>--mcp</b>. It can write a vibescape, check that it compiles, look at the picture and try again. A vibescape it saves shows up in the app within a second, because it writes the same files the app reads. The Custom Vibescape sheet shows the command for the copy of the app on your Mac, with a button to copy it.</p>
    <p>The usual command, when the app is in the Applications folder, is:</p>
    <pre><code>claude mcp add vibresia -- "/Applications/Vibresia.app/Contents/MacOS/Vibresia" --mcp</code></pre>
    <p>Any assistant that speaks MCP can use it. <a href="/agents">Setting up an AI assistant</a> has the steps for Claude, Cursor, VS Code and the others, and for the web server at vibresia.com/mcp. The web server can write a vibescape and hand back a link that plays in a browser. It cannot draw, check that a shader compiles, or hear the Mac. The local server can do all three, including <b>what_i_hear</b>, which reports the genre, the instruments, the tempo, the levels and the shape of the spectrum at that moment.</p>
    <p>Ask it to look before it saves. Nothing is kept unless the code compiles, and a failure comes back as words and a line number.</p>`,
        },
        {
            h2: "Keep it, share it, or export a clip",
            html: `<p>Once Test has drawn the picture you want, save it. It joins your list, next to the 18 built-in scenes. Auto Scan can move through those built-in scenes on the beat. Your own vibescape stays where you put it.</p>
    <p>A scene you like can be shared as a short link, vibresia.com/s/ and an id. That link plays in any browser, with or without the app. The browser plays the shared picture. It does not visualise the visitor's own music. You can also export the last ten seconds, with the music, as a video in Downloads.</p>
    <p>Vibresia does not play MilkDrop presets, and a vibescape is not a timeline or a node graph. If you wanted a ranked list of finished Mac apps instead of a scene of your own, read <a href="/blog/best-music-visualizer-for-mac-2026">the best music visualizer for Mac in 2026</a>. For what the word means, read <a href="/blog/what-is-a-music-visualiser">what is a music visualiser</a>.</p>`,
        },
    ],
    faq: [
        { q: "How do you make a music visualizer in Vibresia?", a: "Choose View All, then + Custom Vibescape. Write vec3 render(vec2 p, float t), or paste code, or open a file. Press Test. Nothing is saved until it compiles." },
        { q: "Do I have to write code?", a: "No. Describe the picture to an assistant connected to Vibresia's MCP server and it writes the function. The Custom Vibescape sheet also includes a prompt you can copy." },
        { q: "What does the function receive?", a: "p is the point on screen and t is time in seconds. The music arrives as uniforms such as uBass, uTreble, uBeat and uBands. You return a colour." },
        { q: "Can I share a vibescape I made?", a: "Yes. A short link plays it in any browser. You can also export the last ten seconds, with the music, as a video." },
    ],
    related: [
        { href: "/agents", text: "Have an assistant write a vibescape" },
        { href: "/vibescapes", text: "The gallery of vibescapes" },
        { href: "/blog/what-is-a-music-visualiser", text: "What is a music visualiser?" },
        { href: "/blog/best-music-visualizer-for-mac-2026", text: "The best music visualizer for Mac in 2026" },
    ],
});
