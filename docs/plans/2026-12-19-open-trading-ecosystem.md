TradingRail open execution-cost ecosystem
=========================================

Turn TradingRail from a standalone browser workbench into an installable, zero-dependency, MIT-licensed execution-cost truth layer for traders, quant CI pipelines, and AI trading agents, backed by a crowdsourced Open Broker Spread Index (`tradingrail-spread/0.1`). Preserve every privacy and offline invariant: zero external npm dependencies, `connect-src 'none'` on the main workspace and offline download, and stable `holygrail/0.1` report digests.

Why this combination
--------------------

- Avoid the OpenBB horizontal-infrastructure trap: never rely on free horizontal tools alone. Build a proprietary anonymized statistical dataset (Open Broker Spread Index) plus an installable developer and AI-agent primitive (CLI CI gate + MCP server) that creates organic pull for paid convenience (automated read-only multi-account sync, prop-rule tracking, B2B white-label embed licenses).
- Fix the viral distribution leaks verified on tradingrail.com: flip the default landing view from ECB FX exposure to SignalProof so first-time visitors immediately see real cost drag (`+57.35R` gross to `+44.75R` net), add `og:image`, `twitter:card`, `robots.txt`, `sitemap.xml`, and `llms.txt`, add `tradingrail.com` attribution and 1-click Copy PNG + Copy verdict to the Export dialog, and add anonymized spread-receipt export directly inside Broker spread check.

Layers and commit split
-----------------------

1. Core open data protocol (`lib/spread-index.js`, `data/spread-index/README.md`, `data/spread-index/SCHEMA.json`, `test/spread-index.test.js`):
   - `buildSpreadReceipt(market, { broker, accountType, units })` computes deterministic UTC-hour spread statistics from `spreadStats`, adds median/P95 basis points against median midpoint price, strips all raw ticks, timestamps, filenames, and account IDs, and signs the canonical payload with SHA-256 (`tradingrail-spread/0.1`).
   - `verifySpreadReceipt(doc)` fails closed on schema, bounds, ordering (`median <= p95 <= peak`), or digest tampering.
   - `aggregateSpreadIndex(receipts)` rejects tampered or duplicate digests, computes tick-weighted median/P95 bps and hourly distributions by symbol and broker, and ranks strictly by lowest measured median spread bps.

2. Programmatic SDK, CLI CI gate, and zero-dependency MCP server (`index.js`, `bin/tradingrail.js`, `mcp.js`, `package.json`, `test/ecosystem.test.js`):
   - Export clean ESM entry points in `package.json` (`exports` + `bin` `tradingrail`).
   - `bin/tradingrail.js` provides `audit` (with `--fail-if-net-lte` / `--fail-if-expectancy-lte` CI gate returning exit code 3 on failure), `spreads` (with `--receipt`), `index verify|merge`, `records`, and `mcp`.
   - `mcp.js` implements stdio JSON-RPC 2.0 MCP (`initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`) with zero dependencies and five local read-only tools: `audit_signals`, `stress_test_strategy`, `measure_broker_spreads`, `audit_trade_journal`, and `verify_public_record`.

3. Viral sharing, SEO/static edge routes, and landing hook (`online/og.js`, `online/build.js`, `edge/market.js`, `index.html`, `online/quotes.html`, `app/main.js`, `app/scorecard.js`, `app/dialogs.js`, `app/spread-review.js`, `app/spread-review.css`, `app/scorecard.css`, `test/connections.test.js`, `test/site.test.js`, `test/card.test.js`):
   - Generate deterministic 1200x630 `og.png` plus `robots.txt`, `sitemap.xml`, and `llms.txt` inside the explicit hosted asset allowlist verified by `online/build.js` and served read-only by `edge/market.js` with strict security headers.
   - Default landing view opens on SignalProof (`#signals`) while keeping `#market` (FX exposure) and ECB live feed refresh intact.
   - Add `tradingrail.com` footer attribution to the exported PNG scorecard (without leaking symbols, dates, or trade rows), add Copy PNG and Copy verdict actions in Export, and add optional anonymized `tradingrail-spread/0.1` JSON export inside Broker spread check.

4. CI and ecosystem documentation (`.github/workflows/ci.yml`, `README.md`):
   - Run `npm test`, `npm run build:hosted`, CLI/MCP smoke checks, and spread-index receipt verification in GitHub Actions.
   - Document browser workspace, `npx tradingrail`, MCP setup for Claude/Codex/Cursor, Open Broker Spread Index PR workflow, and commercial licensing path.

Pass/fail verification gates
----------------------------

- `npm test` passes all existing 137 tests plus all new regression tests for `spread-index`, CLI CI gates, MCP JSON-RPC protocol, and edge/SEO asset boundaries.
- `npm run build` and `npm run build:hosted` succeed cleanly and enforce the exact hosted asset inventory (`demo/index.html`, `index.html`, `llms.txt`, `og.png`, `quotes/index.html`, `robots.txt`, `sitemap.xml`) with `connect-src 'none'` preserved on `dist/TradingRail.html`.
- CLI smoke tests verify `audit --demo XAUUSD --fail-if-net-lte 50` exits 3, `spreads --receipt` produces a verifiable `tradingrail-spread/0.1` receipt, and `index merge` ranks brokers deterministically.
- MCP stdio smoke test completes `initialize` -> `tools/list` (5 tools) -> `tools/call` (`audit_signals`, `measure_broker_spreads`, `verify_public_record`) over piped stdin/stdout.
- Browser verification (desktop 1440x900 and phone 390x844) confirms SignalProof default view, `#market` route, Export PNG + Copy verdict + `tradingrail.com` canvas footer, Broker spread check receipt export, and zero console/page errors.
- No push, npm publish, repo creation, or Cloudflare deploy runs until the owner reviews the worktree commits.
