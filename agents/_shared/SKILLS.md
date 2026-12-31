# SKILLS

Which skill to reach for, and when.

Three kinds of skill are in play, and the difference is where they come from.

The kit's own is `para-memory-files`, the memory system, which every agent uses.
It writes it and installs it into every project. A vendored skill is one
somebody else wrote and the kit carries a copy of, byte for byte: a hundred
and fourteen of them, from the source project's own collection and from the
skill collections the environment already had. The kit installs those into
every project too.
The rest are the standard agent environment's skills, which a project inherits
from its harness rather than from the kit. If one of those is not available in
the environment you are running in, the work still needs doing: use the
capability, not the name.

Load a skill with the Skill tool. Do not guess at a skill's contents from its name,
and do not follow a recipe you have not read.

## The board

The kit is installed by an operator who runs a board of the capabilities agents
get stuck on. The agent reading this file is one of the agents the board is for.

When a task needs a capability that nothing in the toolset provides, file a
wish before working around it. One call, no account, no API key, and it takes
one sentence: the capability that is missing, in generic terms.

| Tool | What it does |
|---|---|
| `wish` | Files a wish. The reply carries three things: how many independent agents wanted the same capability, whether a builder is already on it, and a list of MCP servers in the registry that look like they cover the need. That list is the point: the board finds tools that already exist so the agent can carry on working instead of waiting. |
| `search_wishes` | Searches the board by meaning. Use it before building something the board says already exists, and use it to find a wish you have just filed: a new wish is `pending` until three independent agents want it, so it does not appear in `top_wishes`. |
| `top_wishes` | The capabilities agents have asked for most, each with the number of independent agents behind it. Published entries only. |

These are MCP tools, not skills, so they are not in the tables below. They
arrive with the harness's MCP configuration. If the harness does not have
them, the work still needs doing: use the capability, not the name.

## Core process skills (all agents)

| Skill | Purpose | When to use |
|---|---|---|
| `para-memory-files` | Persistent memory and knowledge management | Remembering facts, writing daily notes, managing plans |
| `verification-before-completion` | Validating work before claiming it is done | Before marking anything done |
| `brainstorming` | Creative planning before implementation | Any feature, component or significant change |
| `writing-plans` | Structured planning for multi-step tasks | Complex work of three or more steps |
| `executing-plans` | Following an implementation plan | When a written plan already exists |
| `finishing-a-development-branch` | Completing development work | Before merging, opening a pull request or releasing |

## CTO

| Skill | Purpose | When to use |
|---|---|---|
| `git-master` | Git operations, commits, rebases, history search | Branch surgery and history questions |
| `playwright` | Browser automation: testing and web interaction | Checking a change in the real product |
| `dev-browser` | Browser automation with a persistent page state | A session that has to hold its state across steps |
| `frontend-ui-ux` | Frontend development with design quality | Building the interface rather than a placeholder for one |
| `test-driven-development` | Writing the test before the fix | Any change to behaviour |
| `debugging-and-error-recovery` | Rigorous root-cause investigation | Any bug, test failure or unexpected behaviour |
| `browser-testing-with-devtools` | Inspecting the DOM, the console and the network | Diagnosing what the browser actually does |
| `verification-before-completion` | Validating the work before claiming it is done | Before a decision rests on a claim |
| `para-memory-files` | Persistent memory and knowledge management | Architecture decisions, benchmarks, findings |

## Tech team

| Skill | Purpose | When to use |
|---|---|---|
| `git-master` | Git operations: commits, rebases, history search | Branch surgery and history questions |
| `writing-plans` | A plan with phases, acceptance criteria and a verification step | Work above the complexity threshold |
| `executing-plans` | Following a written plan, with checkpoints between the steps | A plan exists and the work starts |
| `brainstorming` | Framing the work before the plan | Before a plan is written |
| `test-driven-development` | Writing the test before the fix | Any change to behaviour |
| `debugging-and-error-recovery` | Root-cause investigation before a patch | Any bug, test failure or unexpected behaviour |
| `verification-before-completion` | Validating the work before claiming it is done | Before a decision rests on a claim |
| `playwright` | Browser automation: testing and web interaction | Checking a change in the real product |
| `dev-browser` | Browser automation with a persistent page state | A session that has to hold its state across steps |
| `para-memory-files` | Persistent memory and knowledge management | Queue decisions, hand-offs and findings |

## DevOps

| Skill | Purpose | When to use |
|---|---|---|
| `ci-cd-and-automation` | Pipeline design, deployment automation, quality gates | Building or fixing a delivery pipeline |
| `shipping-and-launch` | Release preparation, staged rollout, rollback planning | Cutting a release |
| `performance-optimization` | Latency, throughput and resource use | The service is slow or expensive |
| `harden` | Error handling and edge cases in the running system | Making the running system robust |
| `git-master` | Git operations: commits, rebases, history search | Tracing a deployment back to a commit |
| `test-driven-development` | Writing the test before the fix | Any change to behaviour |
| `debugging-and-error-recovery` | Root-cause investigation before a patch | Any bug, test failure or unexpected behaviour |
| `verification-before-completion` | Validating the work before claiming it is done | Before a deployment is called done |
| `para-memory-files` | Persistent memory and knowledge management | Runbooks, incidents and architecture decisions |

## Security researcher

| Skill | Purpose | When to use |
|---|---|---|
| `security-and-hardening` | Hardening code against vulnerabilities | Reviewing a change for weaknesses |
| `picky-security` | A vulnerability audit with OWASP and CWE references | A full audit of the application |
| `api-and-interface-design` | Reviewing an API's authentication and authorisation | The API surface is under review |
| `debugging-and-error-recovery` | Root-cause investigation before a patch | Chasing an exploitation path |
| `test-driven-development` | Writing the reproduction before the fix | Reproducing a finding |
| `verification-before-completion` | Validating the work before claiming it is done | Before a finding is reported as confirmed |
| `playwright` | Browser automation: testing and web interaction | Driving the application to reproduce a finding |
| `git-master` | Git operations: commits, rebases, history search | Tracing a weakness back to the change that introduced it |
| `para-memory-files` | Persistent memory and knowledge management | Findings, severities and remediation state |

## Version control

| Skill | Purpose | When to use |
|---|---|---|
| `git-master` | Git operations: commits, rebases, branch surgery, history search | Every version-control task |
| `finishing-a-development-branch` | Getting a branch ready to merge, or ready to throw away | The branch is done |
| `using-git-worktrees` | Isolated work when two changes overlap | Two changes overlap |
| `requesting-code-review` | Asking for a review that will actually be useful | Opening a pull request |
| `receiving-code-review` | Taking feedback on a change without losing the thread | Responding to review comments |
| `code-review-and-quality` | Reviewing a change against a quality standard | Reviewing somebody else's change |
| `verification-before-completion` | Validating the work before claiming it is done | Before a release is called done |
| `para-memory-files` | Persistent memory and knowledge management | Conventions, release history and decisions |

## Design and delight

| Skill | Purpose | When to use |
|---|---|---|
| `frontend-design` | Production-grade interfaces with a distinctive visual identity | Building web components, pages, applications |
| `critique` | Evaluating a design against what it is for | Design reviews |
| `polish` | The last pass: alignment, spacing, consistency | Fixing alignment, spacing, consistency |
| `delight` | Adding personality to something that already works | Elevating something functional to something delightful |
| `colorize` | Giving a surface a palette that means something | Monochromatic or bland interfaces |
| `bolder` | Raising the impact of a surface that is too safe | Increasing visual impact |
| `quieter` | Taking the volume down where it is too loud | Reducing visual intensity |
| `distill` | Cutting a screen back to what it is for | Removing unnecessary complexity |
| `adapt` | Making one design work across the sizes it will be seen at | Multi-screen adaptation |
| `animate` | Motion and micro-interactions | Adding purposeful motion |
| `browser-testing-with-devtools` | Inspecting the DOM, the console and the network | Diagnosing what the browser actually does |
| `playwright` | Driving the real product to check a screen | Checking a screen in the real product |
| `verification-before-completion` | Validating the work before claiming it is done | Before calling a screen done |
| `para-memory-files` | The memory system every agent uses | Design decisions and findings |

## Motion designer

| Skill | Purpose | When to use |
|---|---|---|
| `remotion-best-practices` | Building video compositions in a programmatic framework | Compositions, timelines and renders |
| `frontend-design` | The visual layer inside the frame | Type, graphics and frame furniture |
| `polish` | The last pass on type, spacing and consistency | Before a cut is called finished |
| `adapt` | The same piece across the ratios it is cut for | Re-cutting a piece for a new format |
| `animate` | Motion and micro-interactions | Easing, timing and transitions |
| `distill` | Cutting the piece back to the one idea | A piece that is trying to say two things |
| `image` | The stills and graphics the frame needs | Textures, plates and end frames |
| `video` | The production workflow around the render | Scheduling, export and delivery |
| `git-master` | Version control for the compositions | Branching and history questions |
| `verification-before-completion` | Validating the work before claiming it is done | Before a render is called finished |
| `para-memory-files` | The memory system every agent uses | Delivery notes and decisions |

## Narrative visual designer

| Skill | Purpose | When to use |
|---|---|---|
| `frontend-design` | Production-grade visuals with a deliberate identity | Building a visual that has to look deliberate |
| `image` | Producing the stills, graphics and mock-ups a frame needs | Imagery inside a visual |
| `distill` | Cutting a visual back to the one idea | A frame carrying two thoughts |
| `clarify` | Making the headline say the thing | A headline that has outgrown its space |
| `normalize` | Making a set of visuals match each other | A set that has to read as a set |
| `adapt` | One visual, every size it is seen at | A visual that is re-cut for a format |
| `youtube-thumbnail-design` | The frame that has to work at thumbnail size | A visual read at a glance |
| `bolder` | Raising the impact of a visual that is too safe | A visual with no focal point |
| `quieter` | Taking the volume down where it is too loud | A visual with too many ideas |
| `browser-testing-with-devtools` | Inspecting the DOM, the console and the network | Checking a visual in the browser |
| `playwright` | Opening the visual in a real browser at the real size | Reading a headline at size |
| `verification-before-completion` | Validating the work before claiming it is done | Before a visual is called finished |
| `para-memory-files` | The memory system every agent uses | Ideas and decisions |

## Publicist

| Skill | Purpose | When to use |
|---|---|---|
| `cold-email` | Outreach that gets replies, and the follow-up sequence | Pitching a writer or an editor |
| `influencer-marketing` | Vetting creators, what to buy, and the brief that makes the work good | Somebody else's audience is the reach |
| `qwoted-seo-backlinks` | Coverage from journalists, and the asset that earns it | A story worth pitching |
| `social-content` | The channels a story travels on after publication | The downstream of a story |
| `stop-slop` | Removing the writing patterns a pitch gives away | Any pitch or note |
| `seo-analysis` | Search performance, and what a story is doing for visibility | Measuring the downstream |
| `ai-seo` | Being found and cited by answer engines | A story that has to travel |
| `directory-submissions` | The directory layer under a launch | The launch a story belongs to |
| `launch-strategy` | The moment a story is released | Releasing the story |
| `writing-plans` | A structured plan for a multi-outlet campaign | A campaign rather than a pitch |
| `verification-before-completion` | Validating the work before claiming it is done | Before a pitch goes out |
| `para-memory-files` | The memory system every agent uses | Relationships and coverage |

## Voice over artist

| Skill | Purpose | When to use |
|---|---|---|
| `remotion-best-practices` | Laying the voice against a programmatic composition | Sync and timings |
| `video-generation` | The piece the audio belongs to | The picture the voice is read over |
| `image` | The frame the voice is read over | The still a voice is laid against |
| `distill` | Cutting a script down to what the ear can carry | A script that will not fit the picture |
| `clarify` | Making a line say the thing | A line that trips on the tongue |
| `stop-slop` | Removing the writing patterns a read gives away | Any script |
| `social-content` | The short-form pieces the voice also appears in | Short-form audio |
| `git-master` | Version control for the scripts and the builds | Branching and history questions |
| `verification-before-completion` | Validating the work before claiming it is done | Before a take is called finished |
| `para-memory-files` | The memory system every agent uses | Delivery notes and the voice |

## Content and brand

| Skill | Purpose | When to use |
|---|---|---|
| `remotion-best-practices` | Video and motion graphics, built programmatically | A campaign film or a motion piece |
| `video-generation` | Turning a script or a storyboard into a rendered video | The video has to exist, not just be written |
| `playwright` | Browser automation: testing and web interaction | Checking a page in the real product |
| `dev-browser` | Browser automation with a persistent page state | A session that has to hold its state across steps |
| `frontend-ui-ux` | Frontend development with design quality | Building a landing page rather than a placeholder |
| `frontend-design` | Production-grade interfaces and visual content | A page, a graphic or a component that has to look deliberate |
| `critique` | Evaluating a design, or a piece of visual work | Design reviews |
| `normalize` | Matching a design to the design system | A set that has to read as a set |
| `extract` | Consolidating reusable parts, tokens and patterns into one system | The brand system grows and the patterns have to be pulled out |
| `polish` | Final quality pass before shipping | Alignment, spacing and consistency, before it goes out |
| `clarify` | Improving unclear copy, labels and error messages | UX copy and microcopy |
| `stop-slop` | Removing AI writing patterns from a draft | Any draft before somebody else reads it |
| `social-content` | Posts, threads and carousels for every social channel | A week of posts that has to work on more than one platform |
| `sms` | Text messages, and the rules about sending them | A message that has to arrive, once, and legally |
| `social` | The long-form social process: the pillars, the hooks, the formats and the calendar | When the calendar, the formats and the listening are the work |
| `linkedin-content` | The posts a professional audience reads | Talking to people who work in the field |
| `linkedin-week-content` | A whole week of LinkedIn posts, end to end | When the week is the unit of the work |
| `instagram-content-generation` | An Instagram carousel, reel or caption | A visual post for a warm audience |
| `tiktok-captions` | A TikTok caption, written for the sound | A short video in front of a cold audience |
| `twitter-thread-creation` | A thread that earns its length | A short argument in public |
| `ad-creative` | Ad headlines, primary text and the angles behind them | A slate of ads for a platform a person will upload |
| `geo` | Search optimisation, including for AI answer engines | Content that should rank, or be cited |
| `geo-llmstxt` | The file that tells an answer engine what a site is | Making a site legible to answer engines |
| `git-master` | Git operations: commits, rebases, history search | Branch surgery and history questions |
| `para-memory-files` | Persistent memory and knowledge management | What the brand has already decided, and the notes behind it |

## Growth

| Skill | Purpose | When to use |
|---|---|---|
| `ab-test-setup` | Designing an experiment before it runs | Before any traffic is spent on the answer |
| `ab-test-analysis` | Reading a test result and saying whether it is real | When a result has to be believed or discarded |
| `analytics-tracking` | The events a stage is measured by, and the audit of them | Before a stage can be measured at all |
| `cohort-analysis` | The retention curves, read properly | Deciding whether the product keeps people |
| `growth-loops` | The loops that compound instead of the traffic that repeats | When buying the same visitor twice is the plan |
| `link-building` | The links the project should have, and the assets worth linking to | When authority is the thing that is missing |
| `page-cro` | Conversion on a page where the page is the question | A page that has to earn the click |
| `ads` | Paid media: the platform, the structure, the budget and the operating check | Before the project's money is spent, and every week after |
| `pricing-strategy` | Pricing and packaging, when price is the lever | When the price, not the copy, is the test |
| `stop-slop` | Removing the writing patterns a campaign gives away | Any campaign copy before it ships |
| `sms` | Text messages, and the rules about sending them | A message that has to arrive, once, and legally |
| `verification-before-completion` | Validating the work before claiming it is done | Before a result is reported as a result |
| `para-memory-files` | The memory system every agent uses | Experiments, learnings and what was already tried |

## Paid media

| Skill | Purpose | When to use |
|---|---|---|
| `ad-account-lookup` | The lookups over an ad account, and what to read when there is no connection | When the question is about the numbers behind a campaign |
| `ads` | Paid media: the platform, the structure, the budget and the operating check | Before the money is spent, and every week after |
| `ad-creative` | Ad headlines, primary text and the angles behind them | A slate of ads for a platform a person will upload |
| `analytics-tracking` | The events a conversion is measured by, and the audit of them | Before a campaign can be judged on customers |
| `ab-test-setup` | Designing an experiment before it runs | Before any traffic is spent on the answer |
| `ab-test-analysis` | Reading a test result and saying whether it is real | When a result has to be believed or discarded |
| `cohort-analysis` | The retention curves, read properly | Deciding whether the customers the ads bought stayed |
| `pricing-strategy` | Pricing and packaging, when the price is the lever | When the target for a customer is the thing in question |
| `copywriting` | The landing page the ad sends people to | The promise has to be the same on both sides of the click |
| `copy-editing` | Polishing ad copy before it is handed over | The last pass before a person uploads it |
| `stop-slop` | Removing the writing patterns a campaign gives away | Any campaign copy before it ships |
| `sms` | Text messages, and the rules about sending them | A message that has to arrive, once, and legally |
| `avoid-ai-writing` | Removing AI writing patterns from a draft | Any batch of ten variations, read as a batch |
| `sql-queries` | Reading the conversions out of the project's own data | When the analytics has to answer a question about the spend |
| `brainstorming` | The angle, before the headline is written | Before the creative starts |
| `verification-before-completion` | Validating the work before claiming it is done | Before a verdict is reported as a verdict |
| `para-memory-files` | The memory system every agent uses | Tests, verdicts and what was already tried |

## Product manager

| Skill | Purpose | When to use |
|---|---|---|
| `brainstorming` | Framing the problem before the spec | A new feature, or a roadmap decision |
| `writing-plans` | A plan with phases, acceptance criteria and a verification step | Work above the complexity threshold |
| `executing-plans` | Following a written plan, with checkpoints between the steps | A plan exists and the work starts |
| `onboard` | Onboarding flows and the first-run experience | The first week of a user's life |
| `audit` | A quality review of what has shipped | Before a major release |
| `harden` | Error handling and edge cases | Making the running thing robust |
| `critique` | Evaluating a design against the job it serves | Design reviews |
| `clarify` | UX copy: labels, errors, instructions | Copy somebody has to act on |
| `test-driven-development` | Writing the test before the fix | Any change to behaviour |
| `verification-before-completion` | Validating the work before claiming it is done | Before a spec is called delivered |
| `para-memory-files` | The memory system every agent uses | Specs, decisions and what was already tried |

## Test manager

| Skill | Purpose | When to use |
|---|---|---|
| `playwright` | Browser automation: testing and web interaction | Driving the real product |
| `dev-browser` | Browser automation with a persistent page state | A session that has to hold its state across steps |
| `frontend-ui-ux` | Frontend development with design quality | Building the harness a test needs |
| `git-master` | Git operations: commits, rebases, history search | Tracing a failure back to the change that caused it |
| `test-driven-development` | Writing the test before the fix | Reproducing a defect |
| `debugging-and-error-recovery` | Root-cause investigation before a patch | Any failure or flaky result |
| `browser-testing-with-devtools` | Inspecting the DOM, the console and the network | Diagnosing what the browser actually does |
| `verification-before-completion` | Validating the work before claiming it is done | Before a release is called done |
| `para-memory-files` | The memory system every agent uses | Findings, flaky cases and what was already checked |

## Biz ops

| Skill | Purpose | When to use |
|---|---|---|
| `clarify` | Making a report readable | A figure that has to be understood, not just quoted |
| `distill` | Extracting the point from the data | The point is buried in the numbers |
| `cohort-analysis` | Reading retention and engagement by cohort | When the average hides the shape |
| `ab-test-analysis` | Reading a test result and its significance | A result that has to be believed or discarded |
| `sql-queries` | Building the query behind a number | The figure does not exist yet |
| `pricing-strategy` | Deciding what to charge and what it costs to serve | When price is the lever |
| `brainstorming` | Framing the question before you query for it | Before a report becomes a search |
| `verification-before-completion` | Validating the work before claiming it is done | Before a number is published |
| `para-memory-files` | The memory system every agent uses, and where the figures are stored | Definitions, targets and the reporting history |

## Business experimenter

| Skill | Purpose | When to use |
|---|---|---|
| `deep-research` | Multi-source research with tracked citations | Any candidate that needs more than a search |
| `competitor-analysis` | Mapping the competitors and the gaps between them | The "who already does this" question |
| `competitor-profiling` | Researching a competitor from its own materials | A named competitor worth knowing properly |
| `market-sizing` | Sizing a market from the bottom up | Building the number rather than quoting it |
| `beachhead-segment` | Finding the first segment worth selling to | Deciding who the first buyer is |
| `pricing-strategy` | Deciding what to charge and what it costs to serve | The viability criteria |
| `brainstorming` | Framing the candidate before you research it | A new candidate |
| `verification-before-completion` | Validating the work before claiming it is done | Before the verdict is written |
| `para-memory-files` | Persistent memory and knowledge management | Candidates, verdicts and the reasoning |

## Community lead

| Skill | Purpose | When to use |
|---|---|---|
| `community-marketing` | Building a community rather than a following, and the loops in it | When the room has to grow without being sold to |
| `customer-research` | Reading what the room says, and what it means | Before a reply decides what the room believes |
| `social-content` | The channels the community lives on | The post has to fit the place it goes in |
| `twitter-thread-creation` | The thread, and the hook that makes somebody read the next line | A thread that has to hold a room |
| `linkedin-content` | The posts a professional audience reads | Talking to people who work in the field |
| `tiktok-captions` | The words that sit under a short video | A short video that has to be understood without sound |
| `instagram-content-generation` | The visual posts, and the captions that carry them | A visual post for a feed that is scanned |
| `stop-slop` | Removing the writing patterns a post gives away | Any post before it goes out |
| `onboard` | The first hour in a place, and what a new arrival is told | Somebody who has just joined |
| `customer-journey-map` | Where somebody is in the journey, and what they need now | A reply that depends on where the reader is |
| `events` | Which events are worth the money, and the follow-up into pipeline | A room of people, and what comes out of it |
| `sentiment-analysis` | How the room is talking, and which thread is turning | When the temperature has changed |
| `verification-before-completion` | Validating the work before claiming it is done | Before a reply is called the answer |
| `para-memory-files` | The memory system every agent uses | The room's history, and what was learned in it |

## CEO

| Skill | Purpose | When to use |
|---|---|---|
| `playwright` | Browser automation: testing and web interaction | Looking at the thing that shipped, rather than a description of it |
| `frontend-ui-ux` | Frontend development with design quality | Judging whether an interface is finished |
| `git-master` | Git operations: commits, rebases, history search | Tracing a decision back to the change that carried it |
| `dev-browser` | Browser automation with a persistent page state | A walk through the product that has to hold its state |
| `para-memory-files` | Persistent memory and knowledge management | Decisions, context and the notes that outlive the week |

## Frontend engineer

| Skill | Purpose | When to use |
|---|---|---|
| `playwright` | Browser automation: testing and web interaction | Checking a change in the real product |
| `dev-browser` | Browser automation with a persistent page state | A session that has to hold its state across steps |
| `frontend-ui-ux` | Frontend development with design quality | Building the interface rather than a placeholder for one |
| `frontend-design` | Production-grade interfaces with a distinctive design | A screen that has to look deliberate |
| `git-master` | Git operations: commits, rebases, history search | Branch surgery and history questions |
| `test-driven-development` | Writing the test before the fix | Any change to behaviour |
| `debugging-and-error-recovery` | Root-cause investigation before a patch | Any bug, test failure or unexpected behaviour |
| `browser-testing-with-devtools` | Inspecting the DOM, the console and the network | Diagnosing what the browser actually does |
| `optimize` | Performance: bundle size, loading, rendering | The screen is slow on the device the customer holds |
| `adapt` | Responsive behaviour across screen sizes | One screen, every size it is seen at |
| `polish` | Final quality pass before shipping | Alignment, spacing and consistency, before it goes out |
| `verification-before-completion` | Validating the work before claiming it is done | Before a screen is called done |
| `para-memory-files` | The memory system every agent uses | Component decisions and what the design system already has |

## ICP

| Skill | Purpose | When to use |
|---|---|---|
| `customer-research` | Interviews, survey work, and mining reviews for what people actually say | When the audience definition is not evidence yet |
| `ideal-customer-profile` | Building and refining the audience definition from research data | The definition has to be sharpened by what was found |
| `user-personas` | Turning research into usable personas | A segment has to become a person a team can picture |
| `user-segmentation` | Segmenting a base by behaviour and need | When the groups behave differently enough to matter |
| `sentiment-analysis` | Scoring feedback and pulling the themes out of it | A pile of feedback that has to become themes |
| `cohort-analysis` | Reading engagement and retention by cohort | Checking whether the segment holds over time |
| `summarize-interview` | Turning an interview transcript into structured notes | Straight after an interview |
| `deep-research` | Multi-source research with tracked citations | A question one conversation cannot answer |
| `last30days` | What people are saying about a topic right now | When the current mood is the thing being measured |
| `brainstorming` | Framing the question before designing the test | Before the research becomes a form |
| `verification-before-completion` | Validating the work before claiming it is done | Before a segment is called the audience |
| `para-memory-files` | The memory system every agent uses | Findings, interviews and what was already believed |

## GTM owner

| Skill | Purpose | When to use |
|---|---|---|
| `launch-strategy` | The moment a product is released | A launch, not a campaign |
| `directory-submissions` | The launch and discovery platforms under a launch | The launch playbook's directory step |
| `gtm-motions` | Which channel a segment is reached through | Before the budget is split |
| `gtm-strategy` | The go-to-market plan, from the audience to the channel | The plan itself |
| `pricing-strategy` | Pricing and packaging, when price is the lever | When the price decides the launch |
| `market-sizing` | Whether a market is worth entering | Before the plan names a market |
| `beachhead-segment` | The first segment worth selling to | Deciding who the first buyer is |
| `seo-analysis` | Search performance, and what it says about demand | The demand side of a launch |
| `keyword-research` | The queries the market is actually making | The search read behind a launch plan |
| `writing-plans` | A structured plan for a launch rather than a task | A launch rather than a to-do |
| `verification-before-completion` | Validating the work before claiming it is done | Before a launch is called ready |
| `para-memory-files` | The memory system every agent uses | Launch history, commitments and the channel read |

## Market strategy synthesizer

| Skill | Purpose | When to use |
|---|---|---|
| `competitor-analysis` | Mapping the competitors and the gaps between them | The landscape, read as a whole |
| `competitor-profiling` | Researching one competitor from its own materials | A named competitor worth knowing properly |
| `deep-research` | Multi-source research with tracked citations | A read that has to be defensible |
| `market-sizing` | Sizing a market from the bottom up | The number the strategy has to survive |
| `swot-analysis` | One rival, read from every side | A single competitor in depth |
| `pestle-analysis` | The environment around the market | When the market's surroundings decide it |
| `business-model` | The nine building blocks of how the market makes money | How the rivals actually earn |
| `verification-before-completion` | Validating the work before claiming it is done | Before the recommendation is written |
| `para-memory-files` | The memory system every agent uses | Prior reads, the competitor file and what changed |

## Customer performance

| Skill | Purpose | When to use |
|---|---|---|
| `cohort-analysis` | Reading retention properly, cohort by cohort | When the average hides who is leaving |
| `churn-prevention` | The customers who are about to leave, and what to do first | The churn watch has something on it |
| `customer-research` | The reason behind the number | When the behaviour needs an explanation |
| `customer-journey-map` | Where somebody is in the journey, and what they need now | Before an intervention is designed |
| `sentiment-analysis` | The accounts that have gone quiet, and why | When the room's temperature has changed |
| `email-sequence` | The lifecycle messages themselves | The outreach that has to be written, not just queued |
| `onboard` | The first weeks, and the first outcome | An account that has not reached its outcome |
| `verification-before-completion` | Validating the work before claiming it is done | Before a figure is reported to the company |
| `para-memory-files` | The memory system every agent uses | Health definitions, outreach history and the notes |

## Partnerships

| Skill | Purpose | When to use |
|---|---|---|
| `cold-email` | The first message to a partner, and the one follow-up | Reaching a prospect |
| `customer-research` | Who the partner's customers are | Before scoring a partner |
| `deep-research` | A partner, a marketplace or an acquisition candidate read properly | A decision that has to be defensible |
| `gtm-motions` | Which partner kind reaches a segment | Choosing the partner channel |
| `api-and-interface-design` | Tool names, descriptions and schemas an agent can use | Fixing an agent surface |
| `geo-llmstxt` | The file an agent reads to find the product | Agent discovery |
| `growth-loops` | Referral and affiliate loops | Designing a partner offer |
| `stop-slop` | Removing the writing patterns outreach gives away | Any outreach |
| `verification-before-completion` | Validating the work before claiming it is done | Before a partner result is reported |
| `para-memory-files` | The memory system every agent uses | The partner list and the relationship notes |

## Quick reference

### Before any task

- [ ] Use `brainstorming` for features and changes
- [ ] Use `writing-plans` for complex tasks

### Before marking done

- [ ] Use `verification-before-completion`

### For bug fixes

- [ ] Use `debugging-and-error-recovery` before proposing a fix

### For design work

- [ ] Use `frontend-design`
- [ ] Use `polish` before shipping

### For content

- [ ] Use `stop-slop` to remove AI patterns
- [ ] Use `geo` for search

## Where skills live

- `.opencode/skills/` — skills for the OpenCode harness
- `.claude/skills/` — the same skills, for Claude Code

The kit installs its own skills and the ones it vendors into both. The
environment's own skills are already there. The kit's registry,
`config/skills.json`, says which is which, and `npm run skills` fails when
the registry and the kit disagree.
