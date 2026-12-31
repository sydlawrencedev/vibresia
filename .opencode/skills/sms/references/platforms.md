# SMS platform reference

What to choose between, and what to check before you commit.

**The project already has a platform, usually.** This file is for the case
where it does not, for the case where the platform it has is the wrong shape,
and for the checks to run on whichever platform is in use. It names no vendor:
the platforms that send SMS change, the prices change faster, and a kit that
tells a customer which vendor to buy is a kit that is wrong within a year.
**Confirm the current price, the current limits and the current registration
requirements at the platform's own site before committing to it.**

## What kind of platform is this

There are three shapes, and they are not interchangeable.

| Shape | What it is | What it is good at | What it costs you |
|---|---|---|---|
| **The raw API** | A messaging API with no campaign tooling on top | Transactional messages, product-embedded SMS, anything the product itself sends | You build the consent records, the templates, the sending and the suppression |
| **The marketing platform** | A campaign tool with segmentation, journeys and a flow builder on top | Broadcasts, abandoned-cart nudges, win-back sequences | You are inside somebody else's idea of a customer journey, and their flows are not yours |
| **The email platform that also sends SMS** | The email tool the project already has, with SMS added | A project that already sends email and wants one subscriber profile | The SMS product is usually the smaller half of it and is optimised for email |
| **The commerce-native platform** | SMS built for a shop's own data and integrations | Shops that live in one commerce platform | It is tied to that platform, and moving means moving the customer |

**One subscriber profile beats two tools.** A project that already sends email
should find out whether its email platform sends SMS before it signs up for
anything else. Two subscriber lists is the most common way a messaging
programme goes wrong, and it is very hard to undo.

**Transactional and marketing SMS are different businesses.** Transactional
messages answer the customer. Marketing messages ask for something. A platform
that does both well is rare, and a project that sends order confirmations and
promotional blasts through one account needs to know that the consent and the
suppression rules are handled separately — because they are, on every platform
that does both, and getting it wrong is a compliance problem rather than a
cost problem.

## The checks, whichever platform it is

### The cost

- **Cost per message, and cost per segment.** Segment pricing means a message
  to one country can cost several times a message to another. A campaign that
  reaches several countries costs several times what the list size suggests.
- **MMS costs more than SMS, and always will.** A message over the character
  limit is an MMS, and an MMS is billed at a different rate. A long link plus
  a long message is two prices.
- **The free tier, if there is one, is small.** It exists to make the first
  send possible, not to make the programme work. Check what it becomes when
  it is exceeded, and check whether exceeding it stops the sending or starts
  the billing.
- **Short codes cost a monthly fee on top of the messages.** The fee is
  per-month, per-number, and it is only worth it at a list size that makes
  the fee a rounding error against the messages themselves.

### The registration

- **A2P 10DLC registration is not optional.** In the US, a business sending
  to US numbers registers the brand and the campaign, and the approval takes
  weeks. A launch planned for next month that needs registration next week
  will not have it. **Start the registration before the campaign is designed.**
- **Toll-free numbers have their own registration**, with their own approval
  timeline, and their own rules about what may be sent.
- **The registration is tied to the message content.** A campaign that changes
  its wording materially may need to be re-registered. Write the templates
  before the registration, not after.
- **Outside the US, the rules are local.** The EU, the UK, Australia, Canada
  and India each have their own registration, consent and formatting rules,
  and a platform that handles the US well may handle somewhere else badly.

### The sending

- **Quiet hours are a legal requirement in most places**, and they are
  calculated from the recipient, not the sender. The recipient's area code
  is the starting point, and area codes lie: people move, and a mobile number
  carries a number that says almost nothing about where the person is.
- **The STOP and HELP keywords have to work, immediately, every time.** A
  keyword that takes an hour to stop the sending is a keyword that did not
  work.
- **The suppression list is the thing that keeps a programme legal.** Every
  opt-out, every hard bounce and every complaint has to be in it, and it has
  to survive a list export and a re-import without losing anybody. A platform
  whose suppression list is per-campaign is the wrong platform.

### The fit

- **The integration paths.** What it connects to: the commerce platform, the
  CRM, the product's own event stream. A programme that starts from the
  product's events needs the product's events, and a platform that only
  accepts CSV is a platform that starts offline.
- **Whether the platform is an MCP server or an API.** A managed platform with
  a model context server can be read directly by an agent; a raw API needs a
  client. That difference decides how much of the work the kit can do for
  itself, and it is worth asking about before signing up.
- **The reporting.** Send rate, delivery rate, failure rate, link click, and
  opt-out rate, per message and per segment. A platform that reports only the
  send rate is telling you the messages left.
- **What the platform does to the content.** Some platforms rewrite links,
  strip characters, or treat a message over the limit as two. The message
  that arrives is not always the message that was written, and the difference
  has to be checked once rather than every time.

### The things that go wrong

- **Email and SMS billing on one invoice spikes on a large list.** A list
  that is comfortable weekly is expensive monthly, and the bill arrives after
  the campaign.
- **Unsubscribes land in a different place from bounces.** A suppression list
  that holds only one of them sends to people who asked to stop.
- **The reporting is on the platform's clock, not the campaign's.** A message
  delivered at 2am in the recipient's morning counts as delivered at 2am.

## Choosing, in one page

| The project is | The shape to look for | The thing to check first |
|---|---|---|
| A shop on one commerce platform | The commerce-native platform | Whether the SMS tool and the shop share a subscriber profile |
| Sending transactional messages from the product | The raw API | Registration time, and whether the product's own events can reach it |
| Already running email campaigns | The email platform that also sends SMS | Whether SMS is a first-class channel there or an add-on |
| A shop with a large, segmented list | The marketing platform | Segment pricing, and the size of the free tier |
| Somewhere outside the US | Whichever platform is strongest locally | The local registration and consent rules, not the US ones |
| Testing whether SMS works at all | Whatever the project already has | The cost of the first thousand messages, not the price per message |
