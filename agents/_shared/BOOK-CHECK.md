# BOOK-CHECK

How a production job calls an asset done, in a campaign that has a book.

**Status:** this is the contract a production job follows. It says when the
check runs, what it checks, and what passing it does not mean.

## The rule

**A job that makes an asset runs the check before it calls the asset done.**
Not after, and not only when somebody asks: an asset that has not been
checked is a draft, and a draft in `outputs/` is an approved asset that
nobody approved.

```bash
node scripts/check-campaign-book.mjs --campaign campaigns/<slug> \
  --asset campaigns/<slug>/outputs/<file>
```

The check exits non-zero and names what failed. Every failure is something
a person or a job can act on.

## What it checks

Five things, and nothing else.

1. **The book has been approved.** A person put a name and a date on it.
2. **The asset names the book version it was made from.** An asset that
   names none cannot be traced to a book, so nobody can tell later whether
   it is still current.
3. **The book's offer line is the brief's offer.** Two offers in one
   campaign is a campaign with two products in it.
4. **The size and the files are the ones the book requires.** The asset
   names its kind and its size, and every file the book requires.
5. **Every claim the asset makes is on the book's allowed list.** A claim
   that is not on it is a claim nobody approved.

## What passing it does not mean

**It does not judge the work.** Whether the creative is good is a person's
call, and a check that made it would be a check with taste in it.

**A passed asset is still in review.** The cycle is what decides that, and
this check does not move a task. It removes one reason to send the task
back: the asset does not match the book. Whether it is any good is still
the person's.

## Where the book comes from

**The house files are the default, not an approval.** `brand/VOICE.md` and
`brand/DESIGN.md` say how the product talks and looks. The book says how
this campaign does it, and a person approves that. A campaign that copies
the house files into its book has not approved anything.

**The book is the campaign's own.** It lives at `campaigns/<slug>/book.md`,
it is empty until a person fills it in, and the sync does not touch
`campaigns/`.
