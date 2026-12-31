---
name: using-superpowers
description: Use when starting any piece of work - establishes how to find and use the skills that apply, requiring a skill to be read before any action, including a clarifying question
---

# The method, and how to start it

**This is the entry point.** It does not do the work; it makes sure the work
starts with the skill that knows how to do it.

## The rule

**Read the skill that applies before you act, and before you ask.** Even a
one-in-a-hundred chance that a skill applies is a reason to read it. If the
skill turns out to be the wrong one, you have lost a paragraph.

A skill that has been read is worth more than a skill that has been guessed
at from its name, and a rule that has been read is worth more than a rule that
has been assumed. That is the whole of it.

## The order

**The person's instructions come first.** What the person asked for, and what
the project's own documents say, outrank anything here.

1. **The person's explicit instructions** — the request, the project's
   `AGENTS.md`, the agent's own `NOTES.md`.
2. **The kit's ground rules** — \`agents/_shared/GROUND_RULES.md\`, which say
   what "done" means here.
3. **The skills** — the method for the kind of work in front of you.

**Process skills first, then the work.** The process skill decides *how* the
work is approached — brainstorming before a feature, systematic debugging
before a fix — and the implementation skills decide what it is made of.
"Let's build X" is brainstorming first. "This is broken" is debugging first.

**Some skills are rigid and some are flexible.** A test-driven-development
skill or a debugging skill is followed exactly; the discipline is the point.
A pattern skill is applied as the situation needs. The skill says which it
is.

## Where the skills are

**Each agent's own \`TOOLS.md\` names the skills it has**, and
\`agents/_shared/SKILLS.md\` lists them all and says when each is used. The
skills a job needs are named in the job's own frontmatter, and the installer
resolves that list when the project is installed.

**How a skill is loaded depends on the harness.** Where the harness has a
skill mechanism, use it. Where it does not, the work still needs doing: read
the skill's file and follow it. The name of the tool is not the work, and a
harness that cannot load a skill by name has not made the skill unnecessary.

## The red flags

| The thought | What is true |
|---|---|
| "This is only a quick question" | Questions are tasks too, and a skill may answer them better than you can. |
| "I need more context first" | Reading the skill comes before the clarifying question, and it may say what to ask. |
| "Let me look at the code first" | The skill says how to look, and what to look for. |
| "I know this skill already" | Skills change. Read the current one. |
| "The skill is overkill here" | Simple work becomes complicated work when the method is skipped. |
| "That is not really a task" | An action is a task. |
| "I will just do this one thing first" | That is the moment the method is for. |

## When you are a subagent

**A subagent dispatched to do one specific thing does not start here.** It
does the thing it was sent to do, with the skills that thing names. The method
is the dispatcher's, not the subagent's.
