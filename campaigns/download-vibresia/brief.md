# Campaign brief: download Vibresia

Written 16 December 2026 from the founder's confirmed installer answers
(`.skillsvault/onboarding.json`: `offer_audience`, `offer_price`, `audience_segment`,
`conversion_events`) and `docs/conversion-model.md`. Nothing here was invented: each
field names its source. The founder can change any field; change it here, not in a page.

## Offer

Free Mac visualiser that turns whatever your Mac is playing into live visuals, and works
with any audio source. No subscription, no trial, no account.

For: music listeners who want a desktop visualiser that works with any audio source
(installer answer `offer_audience`). Price: free, no subscription or trial
(`offer_price`). Windows is a community-built beta.

## Qualified outcome

A download of the app starts: the Worker records `download_requested`
(`docs/conversion-model.md`). The paths `/download` and `/download/windows` are the
confirmed conversion events from the installer. `download_clicked` is the site-side
approximation and a lower bound. A page view is not an outcome.

## Definition of done

For a change to any page in this campaign: the page was fetched live after deploy and the
change was seen; `download_clicked` and `download_requested` were both read for the same
window and any disagreement was reported as a capture gap; the result is recorded in
`docs/cro-log.md` with the window and the counts. A claim on the page has a source in
`content/product-truth.md` or a card in `docs/proof/cards/`.
