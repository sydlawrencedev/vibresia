# Telegram Channel Ads

Buying a post in a Telegram channel is influencer marketing with a different measurement model. There is no likes-based engagement rate, no ranking feed, and the slot is usually sold by the channel's admin rather than by a creator persona. Use this reference when the user wants to advertise in Telegram channels, vet a channel before paying, or price a post.

## Contents
- How Telegram channel ads are bought
- Vetting a channel
- Pricing a post
- The measurements

## How Telegram Channel Ads Are Bought

| Route | How it works | Fits when |
|---|---|---|
| **Direct deal with the admin** | Most channels print an ad contact (a username or link) in their description. Price, format and how long the post stays up are agreed in chat. | You have picked specific channels and want control over the creative. |
| **Ad marketplaces and agencies** | Third parties resell placements across many channels and handle payment. | You need volume across many channels quickly. |
| **Telegram Ads** | Telegram's own self-serve platform for short sponsored messages (up to 160 characters) shown in public channels with 1,000+ subscribers. You target channels, topics or languages and pay for impressions. | You want reach without negotiating and accept a text-only format. |

Direct deals are often quoted as "1/24", "1/48" or "1/72": the post stays at the top of the channel for one hour (no other posts) and in the feed for 24, 48 or 72 hours before it is deleted. Permanent posts cost more. See [Pricing a Post](#pricing-a-post) for what each window is worth.

Paid posts are ads. Apply the disclosure rules of your market and of the channel's audience (SKILL.md §4); Russian-language channels, for example, must label ads by law.

## Vetting a Channel

Run these checks before paying. For most public channels the web preview at `t.me/s/<username>` shows recent posts with their view counters, which is enough for checks 1–5.

**1. Reach: views ÷ subscribers.** Take the median views of 10–20 posts that are at least a week old (newer posts are still collecting views) and divide by the subscriber count.

**Compare it with other channels of the same size.** A channel's reach is read against channels like it, not against a number in a table. The bands move: a channel in the bottom tenth for its size is selling mostly subscribers who never open it, and a channel in the top tenth is worth more per subscriber than its price suggests. **Size does not protect you.** Plenty of channels above a million subscribers reach fewer than one subscriber in twenty.

**2. Compare within topic and language.** The baselines differ several-fold between topics, and a channel's own language is part of it. A low reach in a topic that reads as busy is ordinary; the same reach in a quiet topic is weak. **Read a channel against a channel like it**, and say which one it is being read against.

**3. Check that it is active.** The ratio only means something for channels that post every week. A channel that has been silent for months can show a high ratio, because the denominator stopped moving and the last few posts are the ones still getting views. A high ratio on a quiet channel is not a loyal audience.

**4. Count the ads.** Scroll the last 20–30 posts. An ad-heavy channel competes with every other ad published that day, and your post is one of them.

**5. Check for ad networks.** Some channels share an ad contact with other channels. Search the ad contact from the description to see what else it sells, and price a bundle on the combined expected views rather than on the number of channels.

**6. Check the channel's age against its story.** Telegram does not show when a channel was created, but its numeric ID gives a period: since late 2017 Telegram has issued channel IDs from blocks that change every few months. A channel presenting itself as a new project while holding an ID from years earlier was created as something else and renamed or sold, together with whatever audience it had.

**7. Ask for the admin's statistics.** Admins see Telegram's built-in channel statistics (views, followers gained and lost, traffic sources). Screenshots of the last 30 days settle most doubts, and a refusal to share them is a signal.

## Pricing a Post

**Forecast from the channel's own history.** Expected views ≈ the median views of its recent week-old posts. An ad performs close to a regular post in the same channel, so the channel's ordinary reach is the right forecast.

**Compare on CPM, not on price per subscriber.** CPM = price ÷ expected views × 1,000. Two channels with the same subscriber count and price can differ several times on CPM.

**Account for the deletion window.** Share of a permanent post's views that a post collects before it is deleted:

| Deleted after | Typical share of views | Middle half of posts |
|---|---|---|
| 24 hours | 50% | 39–68% |
| 48 hours | 62% | 50–81% |
| 72 hours | 67% | 56–83% |
| 7 days | 92% | 80–100% |

A 24-hour post is worth about half of a permanent one. Recompute the CPM on the views the window actually buys.

**Do not pay extra for a time slot.** The posting hour changes the total very little, so a slot premium buys a position rather than more readers.

**Measure each placement separately.** Give every channel its own link or promo code (SKILL.md §6), because a channel's audience can be loyal to the channel and indifferent to its ads.

## The measurements

Options for vetting public channels. The checks above work with the first option alone.

- **Manual check (free).** The `t.me/s/<username>` preview plus the arithmetic above. Slow for more than a handful of channels, and it needs nothing.
- **Telegram's built-in statistics.** Exact numbers including traffic sources, but only the admin can see them, so you depend on screenshots.
- **Telegram Ads.** Skips channel-by-channel vetting: Telegram reports impressions directly, at the cost of a 160-character text format.
- **Third-party Telegram analytics catalogs.** Several services index public channels with subscriber history and post views. Coverage, history depth and free limits vary, and a number from one of them is a benchmark to check against the channel's own history rather than a measurement of this channel.

**The number to trust is the channel's own.** Every figure a catalog holds is a median across a population, and a channel that sits in the bottom tenth of its band is being paid as though it sat in the top.
