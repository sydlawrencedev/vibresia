// Tests for the source checker.
//
// The checker is what stands between a comparison page and a fact that has
// quietly changed, so the rules it applies have to be tested on purpose:
// a quote that is no longer on the page must fail, a page a script cannot
// read must be reported rather than failed, and a page built by script must
// not be mistaken for a page whose wording changed.

import { test } from "node:test";
import assert from "node:assert/strict";

import { checkFact, factsOf, appFacts, isScriptRendered } from "./check-sources.mjs";

const page = (text) => async () => ({ url: "https://example.com/page", text });

test("a quote that is on the page passes", async () => {
    const problems = await checkFact(
        { where: "example.limits[0]", url: "https://example.com/page", quote: "It must be used on non-commercial projects" },
        page("It must be used on Non-commercial projects, and nothing else.")
    );
    assert.deepEqual(problems, []);
});

test("a quote that is no longer on the page fails", async () => {
    const problems = await checkFact(
        { where: "example.limits[0]", url: "https://example.com/page", quote: "It must be used on non-commercial projects" },
        page("Houdini Apprentice is free for personal, non-commercial projects.")
    );
    assert.equal(problems.length, 1);
    assert.match(problems[0], /the quote isn't on/);
});

test("a quote that is not on the page is not matched by its first words", async () => {
    const problems = await checkFact(
        { where: "example.limits[0]", url: "https://example.com/page", quote: "Visual effects: Layer dynamic effects like flashing, blurring, dissolving, and more." },
        page("Visual effects: Layer dynamic effects like flashing, blurring, dissolving and more.")
    );
    assert.equal(problems.length, 1, "a serial comma the page does not have is a different quote");
});

test("a redirect to another site is a problem", async () => {
    const problems = await checkFact(
        { where: "example.macApp", url: "https://example.com/thread" },
        async () => ({ url: "https://support.example.org/thread", text: "Anything at all." })
    );
    assert.equal(problems.length, 1);
    assert.match(problems[0], /redirects to support\.example\.org, a different site/);
});

test("a redirect within the same site is not a problem", async () => {
    const problems = await checkFact(
        { where: "example.macApp", url: "https://help.example.com/thread" },
        async () => ({ url: "https://www.example.com/thread", text: "Anything at all." })
    );
    assert.deepEqual(problems, []);
});

test("a page built by script is told apart from a page with little text", () => {
    // TikTok's help centre answers 200 with an empty shell.
    const shell = '<!doctype html><html><head><title>TikTok Support</title></head><body><div id="root"></div></body></html>';
    assert.equal(isScriptRendered(shell, "TikTok Support"), true);
});

test("a page with real words is not mistaken for a page built by script", () => {
    const html = '<html><body><div id="root"><p>It must be used on non-commercial projects.</p></div></body></html>';
    assert.equal(isScriptRendered(html, "It must be used on non-commercial projects."), false);
});

test("a short page without a framework root is not called script-rendered", () => {
    const html = "<html><body><p>Not much here.</p></body></html>";
    assert.equal(isScriptRendered(html, "Not much here."), false);
});

test("a record's facts are collected with their quotes", () => {
    const facts = factsOf({
        slug: "example",
        profile: { sourceUrl: "https://example.com/", quote: "A tagline" },
        limits: ["A plain sentence", { text: "A sourced limit", sourceUrl: "https://example.com/limits", quote: "A limit" }],
        io: {
            sourceUrl: "https://example.com/io",
            midi: { status: "no", text: "No MIDI", sourceUrl: "https://example.com/io", quote: "No MIDI here" },
        },
    });
    const where = facts.map((f) => f.where);
    assert.deepEqual(where, ["example.profile", "example.limits[1]", "example.io", "example.io.midi"]);
    assert.equal(facts.find((f) => f.where === "example.limits[1]").quote, "A limit");
});

test("a music app's facts are collected with their quotes", () => {
    const facts = appFacts([{
        slug: "example-app",
        visualizerFacts: [{ text: "A fact", sourceUrl: "https://example.com/a", quote: "A quote" }],
        macApp: { text: "No Mac app", sourceUrl: "https://example.com/b" },
        webPlayer: { text: "A web player", sourceUrl: "https://example.com/c" },
        other: [{ text: "Another", sourceUrl: "https://example.com/d", quote: "Another quote" }],
    }]);
    assert.deepEqual(facts.map((f) => f.where), [
        "example-app.visualizerFacts[0]",
        "example-app.macApp",
        "example-app.webPlayer",
        "example-app.other[0]",
    ]);
});
