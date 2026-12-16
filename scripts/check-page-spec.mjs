#!/usr/bin/env node
/**
 * The page spec check.
 *
 * **A template is what a page of that type looks like. A spec is what a
 * page of that type has to contain.** The SEO playbook says a comparison
 * page has a verdict first, then the two products, then the pricing, then
 * who each is for, then the FAQ. That is prose, and prose is advice, and
 * advice is what a page does not ship without when the batch is fifty
 * pages long and the writer is tired.
 *
 * So the same list is written down as a spec, one file per template, and
 * a generated page is checked against it before it publishes. The spec
 * holds the rules; the check holds the page to them; the failure list
 * goes back to the drafting step.
 *
 * **The numbers in a spec are the project's decisions.** How many sections
 * a comparison page has, how many links it carries, how many questions
 * its FAQ holds: those are choices somebody made for their own site, and
 * this script never has an opinion about them. It reads them and it
 * applies them. A spec with three sections and a spec with nine are both
 * correct, and the one that is correct is the one the project wrote.
 *
 * **The check reports and never repairs.** An unsupported claim is a
 * sentence a person has to remove, replace or source, and a script that
 * quietly rewrote it would be inventing the same sentence with a
 * different number in it. So the check names the claim, names the source
 * it is missing from, and stops there.
 *
 * **The rules, and what each one proves:**
 *
 *   - `sections` — the required sections are there, in the order the spec
 *     puts them in. A page whose sections are in a different order is a
 *     page that answers a different question.
 *   - `h1` — exactly one H1, and it says what the page is for. Two H1s
 *     is two pages' worth of heading and one page's worth of promise.
 *   - `faq` — the FAQ block is there and holds the number of questions
 *     the spec asks for. The visible questions and the FAQPage schema
 *     have to agree, or an answer engine quotes one and finds the other.
 *   - `internal-links` — the page links to enough other pages to be
 *     worth reaching. A page nothing links to is a page no crawler
 *     finds.
 *   - `verdict` — the page recommends something, where the template calls
 *     for a recommendation. A comparison that never says which one to
 *     pick is a table, not an answer.
 *   - `claims` — every product fact is traceable to a source file or
 *     marked CONFIRM, and no statistic or superlative is on the page
 *     that is in none of the sources.
 *
 * **The check runs where the pages are made.** It is a script in the
 * repository, run by the build before a publish, and it is the same
 * script for a project that has one page and for a project that has
 * fifty. It is not a service, and it holds no state: the spec is in the
 * repository and the page is in the repository, and the check is what
 * happens when the two meet.
 *
 * Usage:
 *   node scripts/check-page-spec.mjs --spec page-specs/comparison-page.json --page dist/compare/x.html
 *   node scripts/check-page-spec.mjs --kit
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The rules, in the order they are reported.
 *
 * **The order is the order a person reads them in.** The structure of the
 * page first, then the heading, then the FAQ, then the links, then the
 * recommendation, then the claims: a page that fails is usually wrong in
 * more than one of those, and the first failure is the one that explains
 * the rest.
 */
export const RULES = ['sections', 'h1', 'faq', 'internal-links', 'verdict', 'claims'];

/**
 * The check for each rule.
 *
 * **The list and the checks are one thing.** A rule that is named in
 * `RULES` and has no check is a rule that is never run, and a rule that
 * has a check and is not named is a check whose result nobody reads.
 */
const CHECKS = {
  sections: (spec, html) => checkSections(spec, html),
  h1: (spec, html) => checkH1(spec, html),
  faq: (spec, html) => checkFaq(spec, html),
  'internal-links': (spec, html) => checkInternalLinks(spec, html),
  verdict: (spec, html) => checkVerdict(spec, html),
  claims: (spec, html, facts) => checkClaims(spec, html, facts),
};

/**
 * The marker a person writes on a claim they have checked and cannot
 * source yet.
 *
 * **It is the same marker the SEO audit uses.** "Copy you ship must not
 * state a product fact that is not in the facts file or is marked
 * CONFIRM." A claim with the marker is a claim a person has taken
 * responsibility for, and the check takes it at their word and says so in
 * the evidence.
 */
export const CONFIRM_MARKER = 'CONFIRM';

/** The directory the kit's own specs live in. */
export const SPEC_DIR = 'page-specs';

/**
 * The claims that are numbers about the world.
 *
 * **A number with a currency mark, a number with a percentage sign, and a
 * number with a unit word.** The unit word is what makes it a statistic
 * rather than a date or a version number: "40%", "£99", "1,720,194
 * impressions", "14 days". A bare number is not a statistic, so a date
 * in a byline is left alone.
 */
const STATISTICS = [
  /[£$€]\s?\d[\d,]*(?:\.\d+)?/g,
  /\b\d[\d,]*(?:\.\d+)?\s?%/g,
  /\b\d[\d,]*(?:\.\d+)?\s+(?:requests?|users?|customers?|clients?|seats?|agents?|routines?|playbooks?|pages?|guides?|days?|months?|weeks?|years?|hours?|minutes?|times?|tools?|integrations?|campaigns?|posts?|sign-?ups?|results?|leads?|clicks?|impressions?|people|teams?|companies|organisations?|organizations?)\b/gi,
];

/**
 * The spec, read and checked.
 *
 * **A spec that cannot be read is a failure, not a skip.** A missing spec
 * means the page has no gate, and a page with no gate is a page that
 * ships whatever the writer felt like writing that afternoon.
 *
 * Returns `{ spec, errors }`.
 */
export function readSpec(file) {
  const errors = [];
  if (!existsSync(file)) return { spec: null, errors: [`${file} does not exist`] };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    return { spec: null, errors: [`${file} is not valid JSON: ${err.message}`] };
  }
  return { spec: parsed, errors: specProblems(parsed, file) };
}

/**
 * What is wrong with a spec.
 *
 * **The numbers are checked, and the patterns are compiled.** A spec with
 * a broken regex fails when it is read rather than when a page is
 * checked, because a page that fails because the spec is broken teaches
 * the reader the wrong thing.
 */
export function specProblems(spec, file = 'the spec') {
  const errors = [];
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return [`${file} is not an object`];
  }
  if (typeof spec.template !== 'string' || spec.template.trim() === '') {
    errors.push(`${file} does not name the template it is for`);
  }
  if (typeof spec.version !== 'string' || spec.version.trim() === '') {
    errors.push(`${file} does not state a version`);
  }
  for (const section of spec.sections ?? []) {
    if (typeof section?.heading !== 'string') {
      errors.push(`${file} has a section without a heading pattern`);
      continue;
    }
    try {
      new RegExp(section.heading, 'i');
    } catch (err) {
      errors.push(`${file} has a section heading that is not a pattern: ${section.heading} (${err.message})`);
    }
  }
  for (const pattern of [spec.h1?.matches, spec.verdict?.heading, spec.faq?.heading]) {
    if (typeof pattern !== 'string') continue;
    try {
      new RegExp(pattern, 'i');
    } catch (err) {
      errors.push(`${file} has a pattern that does not compile: ${pattern} (${err.message})`);
    }
  }
  for (const word of spec.claims?.superlatives ?? []) {
    if (typeof word !== 'string' || word.trim() === '') {
      errors.push(`${file} has a superlative that is not a word`);
    }
  }
  return errors;
}

/**
 * The marker that stands for a block boundary while the text is read.
 *
 * **A block is a paragraph, a list item, a table cell, a heading.** It
 * is the unit a reader sees, and it is the unit a writer marks.
 */
const BLOCK_MARKER = '';

/**
 * The page, without the parts a reader never sees.
 *
 * **The script and the style come out, and the body stays.** A number in
 * a script is the site's code and not a claim about the product, and a
 * check that read the script would fail every page for a reason that has
 * nothing to do with the page.
 */
export function blockTexts(html) {
  const text = String(html)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<template[\s\S]*?<\/template>/gi, ' ')
    // **A block ends a sentence.** A table cell and the cell beside it
    // are two pieces of text, and a number at the end of one and a word
    // at the start of the next are not a statistic together. Without
    // this, a row reading "2026 | Tools" was read as a figure called
    // "2026 Tools", and a page was failed for a table.
    .replace(/<\/(?:p|li|dd|dt|h[1-6]|td|th|tr|div|section|article|blockquote|figcaption)\b[^>]*>|<br\s*\/?>/gi, BLOCK_MARKER)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&pound;|&#163;/g, '£');
  return text
    .split(BLOCK_MARKER)
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter((block) => block !== '');
}

/**
 * The whole page as text.
 */
export function visibleText(html) {
  return blockTexts(html).join(' ');
}

/**
 * The part of the page that is the page.
 *
 * **The main region is the content.** The header and the footer are the
 * site's furniture: they carry the same links on every page, so a link
 * count that included them would pass on a page with no links of its
 * own. A page with no `<main>` is read whole, because a page that does
 * not mark its content has not told us where it is.
 */
export function contentRegion(html) {
  const main = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(html);
  if (main) return main[1];
  const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  return body ? body[1] : String(html);
}

/**
 * The headings of a region, in the order they appear.
 *
 * **The level comes with them.** A spec's pattern may want to say "an h2",
 * and a page that puts its answer in an h3 has changed the shape of the
 * page as well as the order of it.
 */
export function headingsOf(region) {
  const out = [];
  const pattern = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  for (const match of String(region).matchAll(pattern)) {
    out.push({ level: Number(match[1]), text: visibleText(match[2]) });
  }
  return out;
}

/**
 * The internal links of a region: the links to another page of the site.
 *
 * **A link to a page, not to a state.** A link with a query string is a
 * button that carries the page's context into the next one, and the
 * breadcrumb to the home page is navigation. Neither is a related page,
 * and counting them would let a page pass the rule with nothing of its
 * own to offer.
 */
export function internalLinks(region, { self = null } = {}) {
  const out = [];
  for (const match of String(region).matchAll(/<a\b[^>]*href="([^"]+)"/gi)) {
    const href = match[1].trim();
    if (!href.startsWith('/')) continue;
    if (href.includes('?') || href.includes('#')) continue;
    if (href === '/') continue;
    if (self && href === self) continue;
    out.push(href);
  }
  return out;
}

/**
 * The FAQ block of a page: the questions it shows and the questions its
 * schema claims.
 *
 * **Both, because they have to agree.** A page that shows five questions
 * and a schema that claims three is a page that asks an answer engine to
 * quote a question it cannot find.
 */
export function faqOf(html) {
  const block = /<(dl|div|section)[^>]*class="[^"]*\bfaq\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/i.exec(html);
  const shown = block ? (block[2].match(/<dt[\s>]/gi) ?? []).length : 0;
  const blocks = [...String(html).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => {
      try {
        return JSON.parse(match[1]);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const schema = blocks.find((entry) => entry['@type'] === 'FAQPage');
  const claimed = Array.isArray(schema?.mainEntity) ? schema.mainEntity.length : 0;
  return { shown, claimed, hasSchema: Boolean(schema) };
}

/**
 * The result of one rule.
 */
function result(rule, ok, summary, evidence = []) {
  return { rule, ok, summary, evidence };
}

/**
 * The required sections, in the order the spec puts them in.
 *
 * **A section is found by its heading pattern.** The heading a template
 * renders is often the competitor's name or the year, so a spec cannot
 * quote it; it says what the heading looks like and the check finds it.
 *
 * **The order is checked against the first section after the one before
 * it.** A page whose "Where both fall short" comes before its verdict is
 * a page that puts the gap before the answer, and the order is the
 * point of the section list.
 */
export function checkSections(spec, html) {
  const required = (spec.sections ?? []).filter((section) => section?.required !== false);
  if (required.length === 0) {
    return result('sections', true, 'the spec asks for no sections');
  }
  const headings = headingsOf(contentRegion(html));
  const evidence = [];
  let previous = -1;
  for (const section of required) {
    const pattern = new RegExp(section.heading, 'i');
    const wanted = section.min ?? 1;
    const matches = [];
    headings.forEach((heading, index) => {
      if (pattern.test(heading.text)) matches.push(index);
    });
    if (matches.length < wanted) {
      evidence.push(`the "${section.id ?? section.heading}" section is missing: ${matches.length} heading(s) match /${section.heading}/ and the spec asks for ${wanted}`);
      continue;
    }
    const first = matches[0];
    const last = matches[matches.length - 1];
    if (first <= previous) {
      evidence.push(`the "${section.id ?? section.heading}" section is out of order: "${headings[first].text}" comes before the section the spec puts before it`);
      continue;
    }
    previous = last;
  }
  if (evidence.length > 0) {
    return result('sections', false, `${evidence.length} section problem(s)`, evidence);
  }
  return result('sections', true, `${required.length} required section(s), in order`);
}

/**
 * Exactly one H1, saying what the page is for.
 *
 * **The count is the rule and the wording is the rule.** Two H1s is a
 * page that has not decided what it is, and an H1 that does not match
 * the target intent is a page that answered a different question.
 */
export function checkH1(spec, html) {
  const wanted = spec.h1?.count ?? 1;
  const headings = headingsOf(String(html));
  const h1s = headings.filter((heading) => heading.level === 1);
  if (h1s.length !== wanted) {
    return result('h1', false, `the page has ${h1s.length} H1 and the spec asks for ${wanted}`, [
      h1s.length === 0
        ? 'the page has no H1, so a reader and a crawler have no idea what it is for'
        : `the page has ${h1s.length} H1: ${h1s.map((heading) => `"${heading.text}"`).join(', ')}`,
    ]);
  }
  const pattern = spec.h1?.matches;
  if (pattern) {
    const matcher = new RegExp(pattern, 'i');
    if (!matcher.test(h1s[0].text)) {
      return result('h1', false, 'the H1 does not match the target intent', [
        `the H1 says "${h1s[0].text}" and the target intent is /${pattern}/`,
      ]);
    }
  }
  return result('h1', true, `one H1: "${h1s[0].text}"`);
}

/**
 * The FAQ block, with the number of questions the spec asks for.
 *
 * **The schema has to agree with the visible questions.** A page that
 * shows none and claims some is lying to an answer engine, and a page
 * that shows some and claims none is wasting the questions it wrote.
 */
export function checkFaq(spec, html) {
  const wanted = spec.faq?.min ?? 0;
  const faq = faqOf(html);
  const evidence = [];
  if (faq.shown < wanted) {
    evidence.push(`the page shows ${faq.shown} question(s) and the spec asks for ${wanted}`);
  }
  if (spec.faq?.schema === true) {
    if (!faq.hasSchema) {
      evidence.push('the page has no FAQPage schema, so an answer engine has nothing to quote');
    } else if (faq.claimed !== faq.shown) {
      evidence.push(`the page shows ${faq.shown} question(s) and the schema claims ${faq.claimed}, so they differ`);
    }
  }
  if (evidence.length > 0) {
    return result('faq', false, `${evidence.length} FAQ problem(s)`, evidence);
  }
  return result('faq', true, `${faq.shown} question(s), and the schema agrees`);
}

/**
 * The links to other pages.
 *
 * **The count is the spec's number.** Three is enough for a page nobody
 * links to and eleven is a page with a menu. The project decides.
 */
export function checkInternalLinks(spec, html) {
  const wanted = spec.internalLinks?.min ?? 0;
  const links = internalLinks(contentRegion(html));
  const unique = [...new Set(links)];
  if (unique.length < wanted) {
    return result('internal-links', false, `the page has ${unique.length} internal link(s) and the spec asks for ${wanted}`, [
      unique.length === 0
        ? 'the page links to nothing of its own, so nothing finds it'
        : `the page links to: ${unique.join(', ')}`,
    ]);
  }
  return result('internal-links', true, `${unique.length} internal link(s)`);
}

/**
 * The recommendation, where the template calls for one.
 *
 * **A template that calls for no verdict says so.** A guide that answers
 * a question has no "pick this if", and a spec that demanded one would
 * be asking for a section the page has no reason to carry.
 */
export function checkVerdict(spec, html) {
  const verdict = spec.verdict ?? {};
  if (verdict.required === false) {
    return result('verdict', true, 'this template calls for no verdict section');
  }
  const pattern = verdict.heading;
  if (!pattern) {
    return result('verdict', true, 'this template calls for no verdict section');
  }
  const wanted = verdict.min ?? 1;
  const matcher = new RegExp(pattern, 'i');
  const found = headingsOf(contentRegion(html)).filter((heading) => matcher.test(heading.text));
  if (found.length < wanted) {
    return result('verdict', false, `the page has ${found.length} verdict section(s) and the spec asks for ${wanted}`, [
      `no heading matches /${pattern}/, so the page never says which one to pick`,
    ]);
  }
  return result('verdict', true, `${found.length} verdict section(s): ${found.map((heading) => `"${heading.text}"`).join(', ')}`);
}

/**
 * The claims, and the sources they have to be in.
 *
 * **A claim is traceable when the figure or the word is in a source
 * file.** The source files are the project's own: the product facts
 * sheet, the structured data the template is generated from. A figure
 * that is in none of them was written by somebody in a hurry, and it is
 * on the page.
 *
 * **Three ways a figure is traceable, and the order matters.**
 *
 *   - **As written.** The figure on the page is in the source, spelled
 *     the same way. This is the ordinary case.
 *   - **Through the original.** The page says which figure it converted:
 *     "about £32 a month (39 EUR)". The original is in the source, so
 *     the page's figure is too, and the check follows it back rather
 *     than failing a page that told the reader where the number came
 *     from.
 *   - **Through the number.** The source carries the figure as a number
 *     and the page writes it out: "14 days" in the copy, "14-day" in
 *     the facts. The number is the same number.
 *
 * **A percentage has to be a percentage in the source.** A bare number
 * is a weaker signal than a figure with its unit, so a percentage is
 * only traceable when the source says the same percentage. That is the
 * figure that is most often invented.
 *
 * **A claim marked CONFIRM is taken at its author's word.** The marker
 * is the SEO audit's own, and it means a person has checked the figure
 * and will stand behind it.
 *
 * **The check names the claim and stops.** It does not rewrite the
 * sentence, because a sentence with an unsourced number in it is a
 * sentence a person has to decide about.
 */
export function checkClaims(spec, html, facts = '') {
  const claims = spec.claims ?? {};
  const source = String(facts).toLowerCase();
  const evidence = [];
  const superlatives = (claims.superlatives ?? []).map((word) => String(word).toLowerCase());

  for (const block of blockTexts(contentRegion(html))) {
    // **A block marked CONFIRM is taken at its author's word.** The
    // marker is the SEO audit's own, and it means a person has checked
    // the claim and will stand behind it. It is written on the block,
    // because a block is what a person reads and marks.
    if (new RegExp(`\\b${CONFIRM_MARKER}\\b`).test(block)) continue;

    for (const sentence of block.split(/(?<=[.!?])\s+/).filter((part) => part.trim() !== '')) {
      const tokens = [];
      if (claims.statistics !== false) {
        for (const pattern of STATISTICS) {
          for (const match of sentence.matchAll(pattern)) {
            tokens.push({ token: match[0].trim(), kind: 'statistic' });
          }
        }
      }
      for (const word of superlatives) {
        if (new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(sentence)) {
          tokens.push({ token: word, kind: 'superlative' });
        }
      }
      for (const { token, kind } of tokens) {
        if (kind === 'superlative') {
          if (source.includes(token.toLowerCase())) continue;
          evidence.push(`the superlative "${token}" is in no source file: "${sentence.slice(0, 160)}"`);
          continue;
        }
        const trace = traceableFigure(token, sentence, source);
        if (trace) continue;
        evidence.push(`the figure "${token}" is in no source file: "${sentence.slice(0, 160)}"`);
      }
    }
  }

  if (evidence.length > 0) {
    return result('claims', false, `${evidence.length} unsourced claim(s)`, evidence);
  }
  return result('claims', true, 'every claim on the page is in a source file');
}

/**
 * Whether a figure on the page can be traced to a source.
 *
 * **Returns the reason it can, or null.** The reason is worth having:
 * "the page keeps the original in brackets (39 EUR)" says something a
 * person can check, and "not in any source" says something they have to
 * go and look for.
 */
export function traceableFigure(token, sentence, source) {
  const lower = String(token).toLowerCase();
  if (source.includes(lower)) return 'the figure is in the source as written';

  const number = token.replace(/[^\d.,]/g, '');
  if (!number) return null;

  // **A percentage is a percentage in the source, or it is not
  // traceable.** "40%" in the copy and "40" somewhere in a long facts
  // file is not a sourced percentage.
  if (/%/.test(token)) {
    const percentage = new RegExp(`(?<![\\d.,])${escapeRegExp(number)}\\s*(?:%|per\\s*cent|percent)`, 'i');
    return percentage.test(source) ? 'the source says the same percentage' : null;
  }

  // **The page says which figure it converted from.**
  for (const match of String(sentence).matchAll(/\(([^)]{1,60})\)/g)) {
    const original = match[1];
    const originalNumber = original.replace(/[^\d.,]/g, '');
    if (originalNumber && numberInSource(originalNumber, source)) {
      return `the page keeps the original in brackets (${original.trim()})`;
    }
  }

  // **The number is the number.** The copy writes "14 days" and the
  // facts write "14-day".
  if (numberInSource(number, source)) return 'the figure is in the source';

  return null;
}

/**
 * Whether a number is in a text as a number of its own.
 *
 * **The boundaries matter.** "40" is not in "1,720,194" and "3" is not
 * in "13", and a check that found them there would pass every figure on
 * the page.
 *
 * **A decimal point is part of the number.** "2.5" is not "25", and a
 * check that read the point as a thousands separator found "25" in
 * "£2.50" and passed a figure that was not there. The number is compared
 * as a number, on both sides, so a figure written "1,200" in the copy
 * and "1200" in the facts is the same figure and "2.5" and "25" are not.
 */
export function numberInSource(number, source) {
  const wanted = asNumber(number);
  if (wanted === null) return false;
  for (const match of String(source).matchAll(NUMBER_IN_TEXT)) {
    if (asNumber(match[0]) === wanted) return true;
  }
  return false;
}

/** A number in a text, with the thousands separators it may carry. */
const NUMBER_IN_TEXT = /(?<![\d.,])\d[\d,]*(?:\.\d+)?(?![\d.,])/g;

/**
 * A string as a number, or null when it is not one.
 *
 * **The thousands separators are removed and the decimal point is
 * kept**, because a point is part of the number and a comma is not.
 */
function asNumber(text) {
  const cleaned = String(text).replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/** A regular expression from a string, with the characters that mean something escaped. */
function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A page, checked against its spec.
 *
 * **The facts are the source files the spec names, read once.** They are
 * the project's own files, so the caller passes the text and this
 * function does not go looking for them.
 */
export function checkPage(spec, html, { facts = '' } = {}) {
  const results = RULES.map((rule) => CHECKS[rule](spec, html, facts));
  return { pass: results.every((entry) => entry.ok), results };
}

/**
 * The source files a spec names, read and joined.
 *
 * **A pattern is a pattern.** "content/hubs*.json" reads every file in
 * that directory whose name matches, so a spec does not have to be
 * rewritten every time a set of pages is added.
 */
export function readFacts(spec, root = KIT_ROOT) {
  const wanted = spec?.claims?.facts ?? [];
  const files = [];
  for (const entry of wanted) {
    if (typeof entry !== 'string' || entry.trim() === '') continue;
    if (entry.includes('*')) {
      const cut = entry.lastIndexOf('/');
      const dir = cut >= 0 ? entry.slice(0, cut) : '';
      const pattern = cut >= 0 ? entry.slice(cut + 1) : entry;
      const matcher = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
      const full = join(root, ...dir.split('/').filter(Boolean));
      if (!existsSync(full)) continue;
      for (const name of readdirSync(full).sort()) {
        if (matcher.test(name)) files.push(join(dir, name));
      }
      continue;
    }
    files.push(entry);
  }
  const texts = [];
  for (const file of files) {
    const full = join(root, ...file.split('/').filter(Boolean));
    if (!existsSync(full)) continue;
    texts.push(readFileSync(full, 'utf8'));
  }
  return { files, text: texts.join('\n') };
}

/**
 * The kit's own pages, rendered the way the site renders them.
 *
 * **The check holds the page a reader would get.** The pages are built
 * from the content bundle by the same functions the worker calls, so a
 * rule that passes here is a rule the published page passes.
 */
export async function kitPages() {
  const content = await import('../worker/src/content.generated.js');
  const hubModule = await import('../worker/src/hub-page.js');
  const comparisonModule = await import('../worker/src/comparison-page.js');
  const guideModule = await import('../worker/src/guide-page.js');
  const { CONTENT } = content;
  const guides = JSON.parse(CONTENT['guides.json']).guides;
  const hubs = JSON.parse(CONTENT['hubs.json']).hubs;
  const pairs = JSON.parse(CONTENT['comparisons.json']).pairs;
  const competitors = JSON.parse(CONTENT['competitors.json']).competitors;
  const names = new Map(competitors.map((competitor) => [competitor.slug, competitor.name]));
  const bySlug = new Map(competitors.map((competitor) => [competitor.slug, competitor]));
  const pages = [];

  for (const hub of hubs) {
    const spokes = (hub.spokes ?? [])
      .map((slug) => guides.find((guide) => guide.slug === slug && guide.hub === hub.slug))
      .filter(Boolean);
    pages.push({
      path: hub.path ?? `/${hub.slug}`,
      template: 'hub-page',
      html: hubModule.hubPage({ hub, spokes, all: guides, hubs }),
    });
  }

  for (const pair of pairs) {
    pages.push({
      path: `/compare/${pair.slug}`,
      template: pair.module ? 'module-comparison-page' : 'comparison-page',
      html: comparisonModule.comparisonPage({
        pair,
        a: bySlug.get(pair.a),
        b: bySlug.get(pair.b),
        third: pair.thirdOption?.optIn === true ? pair.thirdOption : null,
        related: pairs,
        names,
        allGuides: guides,
      }),
    });
  }

  for (const guide of guides) {
    const hub = guide.hub ? hubs.find((entry) => entry.slug === guide.hub) : null;
    pages.push({
      path: `/guides/${guide.slug}`,
      template: 'guide-page',
      html: guideModule.guidePage({ guide, all: guides, hub, hubs }),
    });
  }

  return pages;
}

/**
 * The kit's own specs, read from the directory beside the checker.
 */
export function kitSpecs(root = KIT_ROOT) {
  const dir = join(root, SPEC_DIR);
  if (!existsSync(dir)) return [];
  const specs = [];
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith('.json')) continue;
    const { spec, errors } = readSpec(join(dir, name));
    if (errors.length > 0) {
      specs.push({ name, spec: null, errors });
      continue;
    }
    specs.push({ name, spec, errors: [] });
  }
  return specs;
}

/**
 * The report, as text.
 *
 * **Every line says what was expected and what was found.** A failure
 * that does not say which rule failed is a failure nobody can act on.
 */
export function formatReport({ label, results }) {
  const lines = [];
  for (const entry of results) {
    lines.push(`  ${entry.ok ? 'pass' : 'FAIL'}  ${entry.rule.padEnd(15)} ${entry.summary}`);
    for (const evidence of entry.evidence) lines.push(`        ${evidence}`);
  }
  return [`page-spec: ${label}`, ...lines].join('\n');
}

/**
 * The command.
 *
 * **Three ways in.** A spec and a page, which is how a project runs it;
 * `--kit`, which is how the kit checks its own pages; and `--list`, which
 * is how a person finds out what the kit ships.
 */
export async function main(argv = process.argv.slice(2)) {
  const asJson = argv.includes('--json');
  const root = resolve(readOption(argv, '--root') ?? process.cwd());
  const specFile = readOption(argv, '--spec');
  const pages = argv.reduce((out, value, index) => {
    if (value === '--page' && argv[index + 1]) out.push(argv[index + 1]);
    return out;
  }, []);

  if (argv.includes('--list')) {
    for (const entry of kitSpecs(KIT_ROOT)) {
      process.stdout.write(`${entry.name}: ${entry.spec?.description ?? entry.errors.join('; ')}\n`);
    }
    return 0;
  }

  const reports = [];

  if (argv.includes('--kit')) {
    const specs = new Map(kitSpecs(KIT_ROOT).map((entry) => [entry.spec?.template, entry]));
    const pagesToCheck = await kitPages();
    for (const page of pagesToCheck) {
      const entry = specs.get(page.template);
      if (!entry) {
        reports.push({ label: page.path, results: [result('spec', false, `there is no spec for the ${page.template} template`)] });
        continue;
      }
      const facts = readFacts(entry.spec, KIT_ROOT);
      reports.push({ label: page.path, results: checkPage(entry.spec, page.html, { facts: facts.text }).results });
    }
  } else {
    if (!specFile) {
      process.stderr.write('check-page-spec: --spec <file> and --page <file> are needed, or --kit\n');
      return 2;
    }
    const { spec, errors } = readSpec(resolve(root, specFile));
    if (errors.length > 0 || !spec) {
      for (const error of errors) process.stderr.write(`check-page-spec: ${error}\n`);
      return 2;
    }
    const facts = readFacts(spec, root);
    for (const page of pages) {
      const full = resolve(root, page);
      if (!existsSync(full)) {
        process.stderr.write(`check-page-spec: ${full} does not exist\n`);
        return 2;
      }
      const html = readFileSync(full, 'utf8');
      reports.push({ label: page, results: checkPage(spec, html, { facts: facts.text }).results });
    }
  }

  const failures = reports.filter((report) => report.results.some((entry) => !entry.ok));
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ reports }, null, 2)}\n`);
  } else {
    for (const report of reports) process.stdout.write(`${formatReport(report)}\n\n`);
    process.stdout.write(
      `page-spec: ${reports.length} page(s), ${failures.length} with a failure\n`,
    );
  }
  if (failures.length > 0) {
    process.stderr.write('check-page-spec: a page that fails its spec does not publish.\n');
    process.stderr.write('The failure list goes back to the drafting step. The check does not fix it.\n');
    return 1;
  }
  return 0;
}

/** The value of an option, or null. */
function readOption(argv, name) {
  const index = argv.indexOf(name);
  if (index < 0) return null;
  return argv[index + 1] ?? null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main();
}
