HolyGrail release plan
======================

Goal

Let someone test a trading claim against their own data, including losses, costs and unknown results. The public package must work without an account or any paid API. No live orders, price redistribution or operational credentials.

Design

One standalone static site and reusable JavaScript modules. Run with a local, loopback-only Node server or a static host. Process inputs and generate reports in the browser. Include only synthetic examples. Leave the original services and archives unchanged.

Delivery

1. Define exact file contracts for timestamped signals, market data, completed trades and optional equity observations. Validate timestamps, units, missing data and bid/ask ordering.
2. Build SignalProof first. Separate pre-publication touches, late entries, fills, gaps, ambiguous price paths and costs. Show a reason for every input.
3. Add HolyGrail research tools for cost sensitivity, chronological holdout checks, market conditions and reproducible drawdown simulations. Add TraderDNA behaviour analysis, CopyRisk equity review and a forward-only MarketReplay practice mode.
4. Connect the modules to a responsive dashboard with local import, transparent examples, reviewable assumptions and portable reports.
5. Publish installation instructions, methodology and tests. Keep public release separate from local validation.

Acceptance checks

Use hand-calculated fixtures for both directions, ambiguous candles, edited records, cash flows, history gaps and incomplete evidence. Verify deterministic results and report tamper detection. Run a clean checkout, desktop and phone flows, keyboard navigation and invalid uploads. Check network requests, tracked files and commit metadata before release.

Scope

All five tools share the same data contracts. The initial examples use artificial gold and Bitcoin series. Source checks accept existing public record formats without bundling third-party market prices.

Implementation log

- 17 December 2026. Added statement and price input, SignalProof, the research lab, two portfolio views and forward-only practice. Verified both synthetic markets through the same import readers as local files.
- 18 December 2026. Added offline distribution and standalone checks for published archives. Verified public counts and modeled cost arithmetic, with the sample limitations in docs/verification.md.
- 18 December 2026. Browser tests exercised desktop and mobile imports, edited records, report comparison, navigation, practice controls and clearing the workspace. Corrected partial-bar timing, account depletion and holdout selection.

Release checks

Build and test the source archive independently. Confirm the standalone file matches a clean build. Inspect repository history for unintended files and private identifiers before distribution.
