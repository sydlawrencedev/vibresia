# Marketing department board

Written 16 December 2026. The department is the kit's installed agents with a job on each
role and a reporting line that reaches a person. Nothing here creates an agent. The human
project owner is Syd Lawrence, who decides money, hiring, market changes and anything said on
the company's behalf.

Installed agents (`.agents/skills/.skillsvault/agents/`): biz-ops, business-experimenter, ceo,
content-brand, cto, design-delight, devops, frontend-engineer, growth, gtm-owner, icp,
market-strategy-synthesizer, product-manager, publicist, security-researcher, tech-team,
test-manager, version-control.

## Roles, owners and reporting lines

| # | Role | Agent | Reports to | Routines and playbooks owned | Staffed |
|---|---|---|---|---|---|
| 1 | Marketing Manager | `ceo`, `gtm-owner` for go-to-market | Syd | `channel-map`, `launch` | Yes |
| 2 | Market Researcher | `market-strategy-synthesizer` | `gtm-owner` | `ongoing-market-scanner`, `positioning` | Yes |
| 3 | SEO Specialist | `growth` | `gtm-owner` | `seo-audit`, `gsc-keyword-harvesting`, `internal-linking`, `link-building`, `seo` | Yes |
| 4 | AI Visibility Specialist | `growth` | `gtm-owner` | `ai-visibility-check` | Yes, but the check needs a one-time browser sign-in |
| 5 | Content Strategist | `content-brand` | `gtm-owner` | `original-statistics`, `fact-routing`, `proof-library` | Yes |
| 6 | Content Writer | `content-brand`; `storyteller` for visuals | `gtm-owner` | none of its own | `content-brand` yes; `storyteller` is a Claude agent in this session, not an installed Luros file |
| 7 | Conversion Specialist | `growth` | `gtm-owner` | `conversion-rate-optimisation`, `organic-conversion-review`, `conversion`, `homepage`, `delight` | Yes |
| 8 | Growth Analyst | `biz-ops` | `ceo` | `channel-ledger`, `measurement` | Yes |
| 9 | Paid Media Specialist | `paid-media` | `gtm-owner` | `ads` | No. The paid media module is not selected and there is no budget |
| 10 | Partnership Specialist | `partnerships` | `gtm-owner` | co-marketing | No. Not installed. Outreach to synthtopia.com style sites sits with `publicist` for now |
| 11 | Positioning and Plan Lead | `gtm-owner` | Marketing Manager | `gtm-plan`, `offers` | Yes |
| 12 | Community Lead | `community-lead` | Marketing Manager | community review | No. Not installed in this project. There is no community channel to read yet |
| 13 | Video and Creator Lead | `storyteller`, `publicist` for creators | Marketing Manager | video pipeline | No. Not installed |
| 14 | Lifecycle Lead | `customer-performance` | Growth Analyst | customer-journey review | No. The app has no account or lifecycle email |

Engineering routines (`posthog-error-check`, `dogfood-testing`, `security-advisory-check`,
`github-issue-triage`) belong to `tech-team`, `devops` and `security-researcher`, not to
this department, as the kit's preset says.

## Escalation

Anything needing a decision about money, a hire, a market, a price or a public statement goes to
Syd through the Marketing Manager. Governance is set so routines may modify files in this
repository and must ask before they publish or spend (`governance/permissions.json`).

## Board

| Item | Owner | Status |
|---|---|---|
| Baseline and conversion model | `biz-ops` | Done, 16 December 2026 (`docs/measurement/baseline.md`) |
| Positioning | `gtm-owner` | Written, awaiting Syd's OK for external use |
| Go-to-market plan | `gtm-owner` | Written, needs the objective, a budget and a launch decision from Syd |
| AI visibility check | `growth` | Blocked on a one-time browser sign-in |
| Search Console and PostHog reads | `biz-ops` | Working |
