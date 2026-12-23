Charts and 3D views
===================

Every chart is drawn as SVG by this repository. There is no graphics library, model file or WebGL. The build needs no network or external assets.

Each screen opens with one dark green panel that answers its own question. Tables and controls stay light. The panel's colours are the same tokens with other values, set by the `instrument` class in app/base.css, and printing uses the light values.

| Screen | Question | Lead chart |
| --- | --- | --- |
| SignalProof | What is left after costs? | Result before and after costs on one scale, with the cost shaded |
| Strategy Lab | Do the results hold up later? | The running average of the earlier and later sample over every result, with each sample's share of results at the same height |
| TraderDNA | Did size increase after a loss? | Each position as a multiple of its prior median size |
| CopyRisk | Did the balance hide open losses? | Equity and balance, with equity below balance shaded |
| MarketReplay | What would I do next? | The candles revealed so far |

Flat charts are the default. In SignalProof and TraderDNA, arrow keys, a slider and a finger or pointer all move the same marker. In Strategy Lab they move the split between the samples.

One mark is shared by every tool: the caliper, in app/caliper.js. It spans two values at their true distance and names it.

| Screen | The caliper measures |
| --- | --- |
| SignalProof | The cost at the chosen exit, or the deepest decline |
| Strategy Lab | The change from the earlier to the later average, and 0R to the chosen scenario on the cost surface |
| TraderDNA | From the prior median, 1×, to the size of the chosen position |
| CopyRisk | Balance down to equity at the largest floating loss |
| MarketReplay | 1R: the stop distance around the last price, or from entry to stop |

The space between two lines is ruled with one upright per observation, so it stays exact and does not outweigh the result. In Strategy Lab a dense row of results is named only when at least five targets or stops end within one narrow band. The cost grid and the cost surface both draw the break-even line.

Four views have a 3D option beside the flat one. In each of them depth is data, never decoration:

| View | Across | Depth | Height |
| --- | --- | --- | --- |
| 3D by cost, SignalProof and Strategy Lab | Time | Multiple of your spread and slippage, 0× to 2×. With bid/ask ticks, slippage only | Cumulative R |
| Cost surface | Spread | Entry delay | Average R per signal |
| Stress, 3D curves | Trade number | Drawdown rank | Change in capital |
| Trading week | Weekday | Entry window | Net result |

app/space.js holds the one projection they share. It is orthographic, so equal values keep equal heights at any depth and any turn, and turning never changes the scale. Drag sideways, use the slider or press Face front. A vertical swipe still scrolls the page. The tests in test/space.test.js check equal heights, the turn limits and that the 1× and 2× cost levels equal separate replays.

Lite hides the 3D options and keeps the flat charts. Hidden practice observations never enter a chart.
