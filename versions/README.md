# TradingRail · 21 FX exposure studies

Each numbered HTML file is a complete offline app. The series starts at `6cf6ac9` and builds on the previous version each time. The source tree at the branch root matches V21. Each linked commit below contains that version’s source.

**Scope.** Score the default **FX exposure** view (`#market`). The navigation links to Signals, Strategy Lab, Trades, Risk and Replay. Those five views carry over from the baseline. V11 plays FX history within the exposure chart. The separate Replay tool has its own route.

## Capture guide

From the repository root, run `python -m http.server 8000 --bind 127.0.0.1 --directory versions` and open [v01.html](http://127.0.0.1:8000/v01.html) through [v21.html](http://127.0.0.1:8000/v21.html). On Windows the Python launcher also accepts `py -3` in place of `python`.

- Start each file in a fresh page at 1440 × 930 or 390 × 844. Wait for a value in `#fx-pnl`. The initial position is long 10,000 EUR/USD over five ECB publication intervals.
- With WebGL2 enabled, V01–V03 show extruded bars and V04–V20 show the 3D surface. For a 3D capture, wait for a visible `.fx-scene canvas`. Lite mode disables WebGL.
- V21 on screens up to 530px opens with flat bars. Capture that initial state, then tap **Explore 3D** (`#fx-chart-mode`) and wait for the canvas. At 1440px the surface appears immediately.
- Some changes require an action. Try **Compare** in V07, **Pin** and then **Worst** in V15, or **Import data** and then **Signals** in V20. These steps require no personal data.

## Version map

[manifest.tsv](manifest.tsv) includes filenames, routes, views, ideas, full source commit IDs and SHA-256 digests. To reproduce a build, check out its linked commit in a separate worktree, then run `npm test` and `npm run build` with Node.js 22.13 or newer. Compare `dist/TradingRail.html` with the matching file below.

| File | View | Idea tested | Source |
| --- | --- | --- | --- |
| [v01.html](v01.html) | FX exposure | Separate the position controls from the return chart so both stay visible while sizing a trade. | [`16a9c65`](https://github.com/naimkatiman/holygrail/commit/16a9c65a4e0e909539c0613f56d92aaec8f0897b) |
| [v02.html](v02.html) | FX exposure | Put the currency pair and trade direction first in the position panel. | [`09f6bb0`](https://github.com/naimkatiman/holygrail/commit/09f6bb0235a9580eafde8d4051c6fd55a26019c3) |
| [v03.html](v03.html) | FX navigation | Group all six tools in a horizontal bar to give the chart more width. | [`24f191f`](https://github.com/naimkatiman/holygrail/commit/24f191f112cab26abf75d514d4366b601e720c91) |
| [v04.html](v04.html) | FX exposure | Plot 20 holding periods on a single interactive Three.js surface. | [`5f8f49f`](https://github.com/naimkatiman/holygrail/commit/5f8f49f2b8870382e91fed61e1c928c4ec91f91e) |
| [v05.html](v05.html) | FX exposure | Use translucent walls and a continuous bright line to distinguish the selected period. | [`0483ea3`](https://github.com/naimkatiman/holygrail/commit/0483ea373041a515d9e5b10ccbe1b1cf8dda6685) |
| [v06.html](v06.html) | FX exposure | Let users rotate and tilt the surface by touch, mouse or keyboard. | [`a5de494`](https://github.com/naimkatiman/holygrail/commit/a5de494500fb4fc370fcf3cef85d11f8bfa9501a) |
| [v07.html](v07.html) | FX pair comparison | Compare five pairs on the same scale and date in the Compare dialog. | [`ab38865`](https://github.com/naimkatiman/holygrail/commit/ab38865341bc672b7b008e368c1c6b91d32b877a) |
| [v08.html](v08.html) | FX loss distribution | Select a histogram bar to inspect a matching historical window. | [`440cf1b`](https://github.com/naimkatiman/holygrail/commit/440cf1bfe59518d4646b5743d9a8e1a6c871a8e5) |
| [v09.html](v09.html) | FX on phones | Fit the chart and key results into a narrow screen with less scrolling. | [`4b256fd`](https://github.com/naimkatiman/holygrail/commit/4b256fdae1fff6c866c223edb44a293d07d46b75) |
| [v10.html](v10.html) | FX exposure | Show the path of the position between its opening and closing rates in a sparkline. | [`3244675`](https://github.com/naimkatiman/holygrail/commit/324467585f8f32123c35f24593214b322d4b6aa9) |
| [v11.html](v11.html) | FX exposure | Play through historical windows while keeping the chart and position result in sync. | [`a9286a9`](https://github.com/naimkatiman/holygrail/commit/a9286a95810d22d1f6e8b90c7665c331623da838) |
| [v12.html](v12.html) | FX exposure | Switch between the 3D surface and flat bars for a direct comparison. | [`7ee6aed`](https://github.com/naimkatiman/holygrail/commit/7ee6aedd06042a60a2350207319be4053f89f0d0) |
| [v13.html](v13.html) | FX exposure | Project zero, the loss threshold and the selected change onto the 3D surface. | [`6d396ce`](https://github.com/naimkatiman/holygrail/commit/6d396ce0e50bf5880ba07fd17dc0c3952faed141) |
| [v14.html](v14.html) | FX actions | Move CSV export into the heading and make trade review and spread checks easier to find. | [`68a4981`](https://github.com/naimkatiman/holygrail/commit/68a4981289fbd143867881cd5c2faf3c19bdb13d) |
| [v15.html](v15.html) | FX exposure | Pin a historical window and measure its difference from a second window. | [`39fc22a`](https://github.com/naimkatiman/holygrail/commit/39fc22a2ef2da2c066135ccccfee580f73e14f73) |
| [v16.html](v16.html) | FX exposure | Expand the chart into a dedicated inspection view with its own readout. | [`0849010`](https://github.com/naimkatiman/holygrail/commit/0849010db4a8aa86b58ed71b93bab567e571cab9) |
| [v17.html](v17.html) | FX position sizing | Offer lot presets and show how to correct an invalid amount. | [`f74fc1d`](https://github.com/naimkatiman/holygrail/commit/f74fc1d17e613647bf1555bb834343139bcd09d8) |
| [v18.html](v18.html) | FX loss review | Show the threshold and loss count together and step through the matching dates. | [`bcc8ff9`](https://github.com/naimkatiman/holygrail/commit/bcc8ff935981e0935cf90f448f3b04ed1ae83457) |
| [v19.html](v19.html) | FX exposure | Scrub through gains and losses on a timeline and mark threshold crossings in 3D. | [`a29d5ae`](https://github.com/naimkatiman/holygrail/commit/a29d5ae6f7d2136ddcec3f7b20d4dde676d11662) |
| [v20.html](v20.html) | FX import dialog | Choose the analysis first so the dialog can show relevant file examples and storage details. | [`e9a40fa`](https://github.com/naimkatiman/holygrail/commit/e9a40faa25317eb0d752e3362154378eb3a5eb62) |
| [v21.html](v21.html) | FX exposure | Compare four holding periods for one end date, level the 3D chart and open phones on flat bars. | [`50a8ac5`](https://github.com/naimkatiman/holygrail/commit/50a8ac59d8ba11b8c6ff924624b241510503945e) |
