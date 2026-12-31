# SERP-GATE

The evidence a page is drafted from.

**A page written without reading the results people will actually see is
written for nobody.** The gate is one record per page: the query, the date,
the market, the results that were there, what they are, what the page adds,
and what was decided. A drafting job that cannot point at a record does not
draft.

**It is one gate, not four.** The demand research, the audit, the
improvement pipeline and the page checker each used their own version of
this rule, and a rule with four versions is four rules. This is the one
they use.

## The record

One file per page, at `<the project's content directory>/intent/<slug>.md`,
where `<slug>` is the page's slug.

```markdown
---
url: /marketing-engineer/what-it-is
template: guide-page
query: what is a marketing engineer
date: 2026-11-23
market: en-GB
decision: create
results:
  - https://example.com/a-guide
  - https://example.com/another
---

pageType: definition
question: What is a marketing engineer, and what do they do all day?
gaps: none of the ten answers what the role is day to day
contribution: the campaign's own numbers, measured on nine customers
```

| Field | What it holds |
|---|---|
| `url` | the page the record is for |
| `template` | the template the page will be built from, and the spec it is checked against |
| `query` | the intent the page targets, in the words somebody would type |
| `date` | the day the results were read. A reading from memory is not a reading |
| `market` | the language and country the results were read in |
| `decision` | `create`, `improve`, `merge` or `skip` |
| `results` | the URLs that were there. Ten is the aim; fewer is a reading and is recorded as fewer |

The body holds the three things the reading produced: the **page type** the
results are, the **question** they answer, the **gaps** this page can
genuinely fill, and the **contribution** this page makes — a product fact, a
first-hand measurement, or original work.

## The five questions

1. **What is actually there?** The leading results for the intent, read,
   with the date, the market and the source URLs. **A result that could not
   be read is disclosed as not read**, never implied to have been read.
2. **What do they answer?** The dominant page type, the question it
   answers, the subtopics that recur, and the gaps this page can fill.
3. **What shape does the reader's task want?** The format that fits: a
   comparison, a guide, a list, a tool, a landing page. **A SERP with mixed
   intent is recorded as mixed**, and the decision says which part of it
   this page is for.
4. **What does this page add?** A product fact, a first-hand measurement, or
   original work. **If there is no useful addition, the page is not
   commissioned.** "The same thing, better written" is not an addition.
5. **What was decided?** Create, improve, merge or skip, and why.

## The rules

- **Existing results are evidence, not instructions.** A competitor's
  weakness is not a template to copy, and their heading is not a rule.
- **No average competitor word count, no exact keyword-placement rule, no
  copied list of headings.** The length follows the reader's task. Where a
  template has a constraint, it is named as this project's choice and it
  says why.
- **A mixed or well-served SERP can yield a skip or a merge.** That is a
  finding, not a failure, and it is recorded as one.
- **One page per intent.** Two URLs for one intent is how a site ends up
  with two pages answering the same question and neither of them ranking.
- **The decision is written in the URL plan**, so the plan and the record
  cannot disagree.

## The exception

**Some evidence cannot be read.** A SERP a crawler blocks, a query with no
readable results, a market this project does not serve. The record says so,
and the drafting job stops until a person has reviewed the exception and
signed it:

```
exception: the results could not be read from this network; reviewed by Syd on 2026-11-23
```

**An unsigned exception is not an exception.** It is a gap with a note on
it, and the page waits.

## The check

```bash
node scripts/check-serp-gate.mjs --record <content dir>/intent/<slug>.md \
  --spec <content dir>/page-specs/<template>.json
```

The check fails when the record is missing, when it does not say what the
reading produced, when the template in the record is not the template in
the spec, or when the decision is a page that was never signed off. It says
**do not draft this page** when the decision is a merge or a skip, because
the honest answer to those two is that no page is written.
