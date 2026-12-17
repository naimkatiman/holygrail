Public-record reproduction notes
================================

The following checks used the public services on 17 December 2026 UTC. No account, API key, private database or paid feed was used. The repository contains the verifier and synthetic tests. It contains no captured prices from these services.

A signal can look different after costs
---------------------------------------

    node records.js tradeclaw --live --pair XAUUSD --month 2026-11

For the 68 XAUUSD candidates with a November 2026 UTC publication timestamp in the available [TradeClaw cost field](https://tradeclaw.win/open-data), 26 were positive before costs and 26 after. The mean gross result was +0.1082R. Mean modeled costs were 0.2709R, leaving an average of -0.1628R. The count of positive results alone missed the change in sign.

The service flags a potentially truncated rolling window. This is one dated check of modeled outcomes, not a claim about complete coverage or returns on a trading account. Older rows can roll out of the current feed.

A candle can straddle publication
--------------------------------

    node records.js clasig --live --timing

At snapshot 2026-12-16T16:05:45.850Z, the verified [Clasig archive](https://clasig.io/agent/v1/archive.json) contained 75 scenarios and 169 linked events. The root was

    71287eaa01a1780daa8a235134cbf843d1b961155aa3e7c5ea3849bbefd29864

The verifier counted 17 evaluated, 3 invalidated, 2 expired and 53 unresolved scenarios. Of the unresolved cases, 12 had source revisions. In the remaining 41 the publication hour overlapped a relevant touch. Independent checks of the same OKX BTC/USDT market placed the first trigger or stop touch before publication in 23 cases and after in 18. Three needed second-level observations inside the publication minute. Other touches later in the hour are outside that classification.

This only describes the first touch. An earlier touch may recur later. One additional diagnostic found a different second-to-minute aggregate in a later minute of one case. Its first touch had already occurred in a complete minute before publication. The script checks finer data only when needed to place the first touch. It never overwrites the archived result.

Rechecking locally
------------------

Save a [published root](https://clasig.io/agent/v1/root.json), then every archive page with the same root and publication time. Follow nextCursor until it is null. Select all of these files under Public records or pass the root first on the command line.

    node records.js clasig root.json first.json second.json

For a cost check use the [cost field with provenance](https://tradeclaw.win/api/research/cost-field?include=provenance). Keep raw input files outside Git. Anyone can change a local document and create new fingerprints. Independent evidence requires comparison against a separately trusted record.

See [methodology](methodology.md) for the exact eligibility and costing rules.
