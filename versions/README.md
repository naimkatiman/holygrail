# TradingRail · 72 FX exposure studies

Each file is a standalone app. The [version map](#version-map) gives the view, the idea tested and the exact source commit for each build. [manifest.tsv](manifest.tsv) contains the same details plus the route and SHA-256 checksum. Its first 21 entries match the earlier handoff.

The series focuses on **FX exposure** (`#market`). V53 incorporates the 1.4 tools and keeps FX as the landing view. The other routes are Signals (`#signals`), Strategy Lab (`#lab`), Trades (`#journal`), Risk (`#risk`) and Replay (`#replay`). The 72 experiments cover the FX workspace and its related controls.

## Capture guide

From the repository root, serve just this folder on your computer.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory versions
```

On Windows, `py -3` also works in place of `python`. Open [v01.html](http://127.0.0.1:8000/v01.html) through [v72.html](http://127.0.0.1:8000/v72.html). Use a fresh page at 1440 × 930 and 390 × 844 with WebGL2 enabled, Lite off and data saving off. The default position is long EUR/USD, 10,000 units over five ECB publication intervals.

**Capture the first screen before interacting.** Wait for text in `#fx-pnl`. For consistent stills, use reduced motion, move the pointer off the chart and wait for two animation frames after each change. Run a separate pass with motion enabled to see the opening and swipe cues. Keep filenames and version notes separate from the images shown to blind reviewers.

| Versions | Initial view at 1440px | Initial view at 390px | How to capture 3D on the phone |
| --- | --- | --- | --- |
| V01–V03 | Extruded bars | Extruded bars | Already in 3D |
| V04–V20 | 3D surface | 3D surface | Already in 3D |
| V21–V37 | 3D chart | Flat bars | Tap `#fx-chart-mode` for inline 3D |
| V38–V55 | 3D chart | Flat bars | Tap `#fx-chart-mode` to open the expanded viewer |
| V56–V72 | 3D chart | 3D chart | Tap `#fx-focus` for the expanded viewer |

For a 3D capture, wait for a visible `.fx-scene canvas`. Expansion is available from V16. Click `#fx-focus` only if `#fx-theatre[open]` is absent. The same button closes the viewer.

### Interactions worth capturing

- **V07–V20**. Open Compare in V07, choose Pin then Worst in V15, or open Import data then Signals in V20. No personal files are needed.
- **V26–V45**. Toggle all 20 periods in V26 or Solo from V32. From V40, drag vertically in the expanded chart to tilt and horizontally to change dates.
- **V46–V55**. Use Align to compare on a shared zero line. From V49, hold the 20-interval button and capture while pressed. In the expanded portrait viewer from V54, use `[data-phone-view="align"]` and open `#phone-options` for additional controls.
- **V56–V72**. Open Explore 3D. From V61, start vertically and steer sideways without lifting to orbit. Try rotating the phone in V68 and tapping an interval label in V69. In V72, capture halfway through a horizontal swipe to see the exact cash readout.

## Source and reproduction

The repository root contains the V72 source. Each commit link below opens the original source for that version. For a local rebuild, create a separate Git worktree at the chosen commit. Run `npm test` and `npm run build` there with Node.js 22.13 or newer. Compare `dist/TradingRail.html` with the checksum in the manifest.

The numbered versions follow the first parent through the V53 merge. To list just the 72 source commits in order, run this in a full clone.

```sh
git log --first-parent --reverse --oneline 6cf6ac9..2b4de70
```

## Version map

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
| [v22.html](v22.html) | FX exposure | Preview the return under the pointer before committing to a date. | [`32b644e`](https://github.com/naimkatiman/holygrail/commit/32b644eaedf38dd268e34c66c5a51df6ee8ef457) |
| [v23.html](v23.html) | FX chart controls | Separate horizontal date selection from vertical phone scrolling and support keyboard navigation. | [`54c5501`](https://github.com/naimkatiman/holygrail/commit/54c5501742021ad82269c52f5c3be437381d5421) |
| [v24.html](v24.html) | FX surface | Use translucent contours to distinguish all 20 holding periods. | [`6a9f258`](https://github.com/naimkatiman/holygrail/commit/6a9f258e9fa38e271dff1814d7d050d5dfd99173) |
| [v25.html](v25.html) | FX surface | Select a dot to change the holding period while keeping the end date fixed. | [`f2f1b7b`](https://github.com/naimkatiman/holygrail/commit/f2f1b7b3a8097df1f99994222e2554bd45bffdd2) |
| [v26.html](v26.html) | FX surface | Show four glass ribbons with separate zero lines and offer all 20 periods on demand. | [`b9add16`](https://github.com/naimkatiman/holygrail/commit/b9add16fd96cf685812f0f4595c96ec52ec9b2a5) |
| [v27.html](v27.html) | FX camera | Turn the chart with a touch or drag and return the camera to level. | [`148f31d`](https://github.com/naimkatiman/holygrail/commit/148f31dc9e42fc80a872f526d682fa3877ad7dc3) |
| [v28.html](v28.html) | FX surface | Select a ribbon directly and highlight the matching holding period. | [`faad146`](https://github.com/naimkatiman/holygrail/commit/faad146795454d631d5f7aa016c801cd13637b39) |
| [v29.html](v29.html) | FX camera | Add depth to the starting angle while keeping the zero lines horizontal. | [`20bef49`](https://github.com/naimkatiman/holygrail/commit/20bef49c3f8f0412dafcbf859de0362aeb32c11e) |
| [v30.html](v30.html) | FX on phones | Make camera controls available on phones and give the expanded landscape chart more room. | [`c920d9a`](https://github.com/naimkatiman/holygrail/commit/c920d9a7b8ef64e6be23ce801ab825f6790c31b5) |
| [v31.html](v31.html) | FX date comparison | Mark the pinned date on the chart and update the cash difference as the second date changes. | [`6f5d40f`](https://github.com/naimkatiman/holygrail/commit/6f5d40f7026dc55206900e153d28bdb240e1716a) |
| [v32.html](v32.html) | FX Solo view | Isolate one holding period to inspect gains and losses in 3D. | [`038f92a`](https://github.com/naimkatiman/holygrail/commit/038f92a90d1fe64b3eb3e9c40526c20146987c50) |
| [v33.html](v33.html) | FX surface | Guide the first drag and use brighter lighting to identify the active ribbon. | [`5d40c34`](https://github.com/naimkatiman/holygrail/commit/5d40c34eadf62dae4aff42bfe9eb3958c13d1f1e) |
| [v34.html](v34.html) | FX date comparison | Preview the percentage and cash change for four periods at one date without changing the selection. | [`462fffc`](https://github.com/naimkatiman/holygrail/commit/462fffc5f743a4af585071bfabd124b18031ceb1) |
| [v35.html](v35.html) | FX expanded chart | Fit pinned results and holding period controls together in the expanded chart. | [`dd686da`](https://github.com/naimkatiman/holygrail/commit/dd686dac84f7d075f6d3c9c7b99e4227ddde3980) |
| [v36.html](v36.html) | FX expanded chart | Keep the position size and selected result visible while exploring the chart. | [`5236c6b`](https://github.com/naimkatiman/holygrail/commit/5236c6b754661328e2ac3031834290f9c8fef4ce) |
| [v37.html](v37.html) | FX camera | Animate the layers around a fixed selection and respect reduced motion. | [`712f8d5`](https://github.com/naimkatiman/holygrail/commit/712f8d54c24a93450e9192e69291f69fd28a6f29) |
| [v38.html](v38.html) | FX on phones | Open Explore 3D directly in the expanded viewer with four cash outcomes. | [`a4499c3`](https://github.com/naimkatiman/holygrail/commit/a4499c3c1978a03f8dd395c5cffde8396c8ffc12) |
| [v39.html](v39.html) | FX surface | Draw a line from each ribbon’s zero level to its return on the selected date. | [`49e295a`](https://github.com/naimkatiman/holygrail/commit/49e295a526fc6745fbc2660b0b89f8c03af8aeea) |
| [v40.html](v40.html) | FX expanded chart | Use vertical drags for tilt and horizontal drags for dates. | [`ae0af49`](https://github.com/naimkatiman/holygrail/commit/ae0af4980e56b3b3d1fcda8edecfea858f768d00) |
| [v41.html](v41.html) | FX camera | Move the hover comparison away from the active point and smooth the first camera frames. | [`91bda2a`](https://github.com/naimkatiman/holygrail/commit/91bda2a66cec9f2f249aecb73603ea2a24000b75) |
| [v42.html](v42.html) | FX surface | Separate the four holding periods with deeper glass and light along each crest. | [`84bb4c3`](https://github.com/naimkatiman/holygrail/commit/84bb4c353be7da00d9f5d3080a7ecd4bc10e3b68) |
| [v43.html](v43.html) | FX pair comparison | Compare currency pairs from the chart while preserving the date, pin and camera angle. | [`bca25d1`](https://github.com/naimkatiman/holygrail/commit/bca25d1103e2d00de665c910248bfdd747cab201) |
| [v44.html](v44.html) | FX surface | Label each selected point with its holding period and signed return. | [`ab09f34`](https://github.com/naimkatiman/holygrail/commit/ab09f34ca20cb573d5ff6dbea32ccac403e9a896) |
| [v45.html](v45.html) | FX on phones | Keep labels clear of moving curves and fit comparisons on small screens. | [`ba45bdb`](https://github.com/naimkatiman/holygrail/commit/ba45bdb110f8593e0bad33e15982ecc1db74d7a7) |
| [v46.html](v46.html) | FX Align view | Bring four returns onto a common zero line and date axis in one camera move. | [`2a43fab`](https://github.com/naimkatiman/holygrail/commit/2a43fab31081914413bff154970bf3e51f87ef70) |
| [v47.html](v47.html) | FX chart scales | Mark a shared date through the layers and add percentage guides to Align and Solo. | [`5d81d37`](https://github.com/naimkatiman/holygrail/commit/5d81d379b2d6e69dabfda932684854b22cf8507d) |
| [v48.html](v48.html) | FX Align view | Distinguish overlapping lines by stroke and color and label the Bars and Depth controls. | [`55b2bf7`](https://github.com/naimkatiman/holygrail/commit/55b2bf7e693bffff36af2fb14863cb1edb68ef22) |
| [v49.html](v49.html) | FX Align view | Hold an interval to follow one line through crossings at the same date and scale. | [`3c32f27`](https://github.com/naimkatiman/holygrail/commit/3c32f271619637bcffec2486da65373ab85d38e3) |
| [v50.html](v50.html) | FX Align view | Restore all curves on touch release and let keyboard users trace a line. | [`208dc53`](https://github.com/naimkatiman/holygrail/commit/208dc5356dd9701a1e73adee0d829208deec607b) |
| [v51.html](v51.html) | FX Align view | Show the date, return and cash amount for the line being traced. | [`a6fd2f4`](https://github.com/naimkatiman/holygrail/commit/a6fd2f41dfc4883622fb8e2d94f11a5ecea5ca55) |
| [v52.html](v52.html) | FX Align view | Distinguish a temporary trace from the saved selection and enlarge the phone readout. | [`3d4e2d1`](https://github.com/naimkatiman/holygrail/commit/3d4e2d1d07113629b70449942ddf5d747b683be9) |
| [v53.html](v53.html) | FX on phones | Separate four holding periods in portrait while keeping FX as the landing view after the 1.4 merge. | [`572e51e`](https://github.com/naimkatiman/holygrail/commit/572e51ed1da865adf95ed448fd268023a8c8c1e5) |
| [v54.html](v54.html) | FX phone controls | Put Depth, Align and Bars within thumb reach and move advanced controls into a settings sheet. | [`9485bd3`](https://github.com/naimkatiman/holygrail/commit/9485bd3e372919eee08b5ef6989483f91f28d2b4) |
| [v55.html](v55.html) | FX camera | Light each ribbon separately and rotate the portrait camera to show the edges. | [`ac1790c`](https://github.com/naimkatiman/holygrail/commit/ac1790c2c685a8b953d23e8ab900e4a407a0f34f) |
| [v56.html](v56.html) | FX on phones | Open directly on the Three.js chart and offer a full-screen view. | [`3285b7a`](https://github.com/naimkatiman/holygrail/commit/3285b7a9379cbecb21b9f65498a922726f5731c9) |
| [v57.html](v57.html) | FX position sizing | Place the quote and chart together with an expandable position editor. | [`11fa945`](https://github.com/naimkatiman/holygrail/commit/11fa945f30415448ada5d93ae3b975a4978fe86a) |
| [v58.html](v58.html) | FX surface | Label each break-even line and mark the same date across all four layers. | [`9134bfd`](https://github.com/naimkatiman/holygrail/commit/9134bfd4518fc7044643005a1bc044773ab1b770) |
| [v59.html](v59.html) | FX position sizing | Keep the cash result in sync with trade size and preserve tap targets through rotation. | [`e1efe5c`](https://github.com/naimkatiman/holygrail/commit/e1efe5c0fea3b1553a15677ec407adc77936e2f2) |
| [v60.html](v60.html) | FX expanded chart | Return to the chart after closing the viewer or rotating the phone. | [`747e529`](https://github.com/naimkatiman/holygrail/commit/747e52903fb09bd88196892b51ccb15720b06452) |
| [v61.html](v61.html) | FX camera | Tilt and then steer sideways with one finger, with a reset that preserves the selected date. | [`669758a`](https://github.com/naimkatiman/holygrail/commit/669758a6221e451147a93896dfc821f7beb60179) |
| [v62.html](v62.html) | FX touch controls | Process swipes once per display frame and avoid recalculating layout during the gesture. | [`aae0eec`](https://github.com/naimkatiman/holygrail/commit/aae0eec488230b2ee97a82da6ce10333037d3cd1) |
| [v63.html](v63.html) | FX rendering | Reuse camera bounds while moving and restore full resolution when the chart stops. | [`0fdd301`](https://github.com/naimkatiman/holygrail/commit/0fdd30190e5b12e6484fbd9edf58c22b0bc6f2f4) |
| [v64.html](v64.html) | FX on phones | Demonstrate the first swipe with a moving cue and label the ECB holding period beside the result. | [`ad699ea`](https://github.com/naimkatiman/holygrail/commit/ad699ea8a4a657571fc919adcc40032ede12c365) |
| [v65.html](v65.html) | FX on phones | Keep the chart within the screen and distinguish cash profit or loss from percentage returns. | [`c8ece84`](https://github.com/naimkatiman/holygrail/commit/c8ece84c32d4d018598412d157f7d1d3019bf45e) |
| [v66.html](v66.html) | FX touch controls | Accept the next tap after a fast swipe and remove symbols that could suggest leverage. | [`9f4c099`](https://github.com/naimkatiman/holygrail/commit/9f4c099324fcce452d07ef0e4f029ef9d377d25b) |
| [v67.html](v67.html) | FX loss review | Show the current loss count and an adjustable threshold next to the selected interval. | [`e98edc5`](https://github.com/naimkatiman/holygrail/commit/e98edc5db17a6be3bbfa007c1ed64beeb58037d0) |
| [v68.html](v68.html) | FX landscape | Keep the expanded chart open and its touch controls accessible through rotation. | [`ae71b94`](https://github.com/naimkatiman/holygrail/commit/ae71b946f97d63a03f6995823a2f2a5ca5bd11ef) |
| [v69.html](v69.html) | FX interval selection | Tap a label to change periods at the same date and improve readings on wide phones. | [`994ce61`](https://github.com/naimkatiman/holygrail/commit/994ce6103e7c07ccd0c8143d177fddecebd5a706) |
| [v70.html](v70.html) | FX interval selection | Fit interval shortcuts to the available space when the chart is pinned or tilted. | [`634f19e`](https://github.com/naimkatiman/holygrail/commit/634f19eec3d8e1834d06ec6455a6c05b928799cd) |
| [v71.html](v71.html) | FX landscape | Keep the chart visible on initial load and enlarge controls on wide phones. | [`8ec9734`](https://github.com/naimkatiman/holygrail/commit/8ec973483f40fa1bd217fe4ffe7009d43e0187ee) |
| [v72.html](v72.html) | FX touch readout | Show the date, percentage and exact cash result above the finger during a swipe. | [`2b4de70`](https://github.com/naimkatiman/holygrail/commit/2b4de7010f7982e9fc15db3e6521004b8f6b1249) |
