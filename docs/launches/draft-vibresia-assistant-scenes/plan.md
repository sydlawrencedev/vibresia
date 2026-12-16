# Launch plan (draft): write a music visual by describing it

Draft of 16 December 2026. **The owner decided on 16 December 2026 to launch with a Show HN in a window in February 2027; Product Hunt is not planned. Not ready: the exact date still needs the owner's approval.**
This plan only fills in the other five parts so the owner can say yes or no. Nothing was prepared on any platform and nothing was sent.
Offer and facts: `campaigns/download-vibresia/brief.md`, `content/product-truth.md`. No shared learnings file exists
(`docs/proof/learnings.md`), and no campaign has results to promote.

## The seven parts

| Part | Draft |
|---|---|
| Thesis | There is something new to show, and it is not the app: an AI assistant can write a scene for your music, and the result is a link anyone can open. The guide `/blog/how-to-make-a-music-visualizer` (3 December 2026) and the remote MCP server at `https://vibresia.com/mcp` are the demonstrable new things. The free Mac app is the destination, not the news |
| Audience | Creative coders and people using AI assistants who want to make something visual (`docs/positioning/context.md` segments 3 and 4). Not the general listener, who is better reached through search and share links |
| Channel | **Hacker News as a "Show HN"**, because a reader can try it straight away: a shared vibescape plays in any browser through WebGL with no download (`content/product-truth.md`). Then the MCP and assistant directories, where listings are already filed (`docs/mcp-directories.md`). **Product Hunt only if the owner wants it**: it rewards a launch with a visual gallery, which suits this, but the product is Mac only and a visitor on another system cannot try the app |
| Assets | A launch landing page (`/blog/how-to-make-a-music-visualizer` may serve), 3 to 5 share links as the gallery, a short demo video (the home page reel exists), the maker's first comment, one UTM per platform. None written |
| Date | **A window in February 2027, exact day not set.** Needs three weeks of preparation, so preparation starts in January. The site's year pages refresh in January 2027 (`SEO_CHANGELOG.md`), so a date after that refresh is cleaner |
| Measure | `download_clicked` sessions per platform, with `download_requested` as the check, and first referrer from PostHog. The 28-day baseline is 142 click sessions (`docs/measurement/baseline.md`). Engagement (rank, upvotes) stays in its own column |
| Decision | If a platform brings at least 20 download-click sessions in the week and the people stay (`app_launched` cannot be joined to the web person today, so retention is not measurable yet), it goes on the list for the next update. Otherwise it does not. These numbers are proposals |

## Gaps to close before it is ready

- The how-did-you-hear question does not exist and installs cannot be tied to a channel (`docs/channels/ledger.md`). Without that, the month-later read cannot be done.
- Nothing can be said about customers who stayed, because there are no accounts.
- Every claim in the listings must come from `content/product-truth.md`. The listing must say Mac only (Apple silicon, macOS 14.2 or later) and that Windows is a community beta.
- Never ask for upvotes. A person posts; the content-brand agent drafts.

## Not applicable

A paid spot has no budget (`docs/gtm/plan.md`). Directory submission lists would come from the `directory-submissions` skill.
