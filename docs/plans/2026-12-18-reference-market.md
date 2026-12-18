TradingRail real markets
========================

Default to a historical exposure explorer using public European Central Bank reference observations. Show the publication date, distinguish cross rates and derived changes, and preserve the five existing tools with their labelled examples. Use existing Three.js on the chart with keyboard and flat fallbacks. Support broker data on device. No new dependencies, paid endpoints, credentials, trade execution or licensed feed exports.

Check downloaded data against the ECB, implement invalid-source and fallback tests, and compare a selected interval against an independent calculation. Test real browsers at phone and desktop widths, including no WebGL, identity, privacy and existing tools. Verify the production HTML and the offline release separately. Release via the existing feature branch. Self-approved for the requested scope because the public series is reusable and the app keeps imported files on device.

Release checks
--------------

The snapshot contains 64 observations through 17 December 2026. EUR/USD moved from 1.0855 to 1.0711 over its last five intervals. A position of 10,000 EUR changed by minus 144 USD before costs. The independent calculation found 15 declines of at least 1 percent in 59 overlapping windows. Browser checks covered selection, direction, amount, cross rates, CSV downloads and local MT5 fixture processing. The market files stay in memory. A real broker statement was not used for the tests.
