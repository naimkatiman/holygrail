Charts and 3D views
===================

Every chart is drawn as SVG by this repository. There is no graphics library, model file or WebGL. The build needs no network or external assets.

The flat chart is the default on every screen. It shows the result before and after costs on one scale, with the cost between them shaded. Arrow keys, a slider and a finger or pointer all move the same marker.

Four views have a 3D option beside the flat one. In each of them depth is data, never decoration:

| View | Across | Depth | Height |
| --- | --- | --- | --- |
| 3D by cost, SignalProof and Strategy Lab | Time | Multiple of your spread and slippage, 0× to 2× | Cumulative R |
| Cost surface | Spread | Entry delay | Average R per signal |
| Stress, 3D curves | Trade number | Drawdown rank | Change in capital |
| Trading week | Weekday | Entry window | Net result |

app/space.js holds the one projection they share. It is orthographic, so equal values keep equal heights at any depth and any turn, and turning never changes the scale. Drag sideways, use the slider or press Face front. A vertical swipe still scrolls the page. The tests in test/space.test.js check equal heights, the turn limits and that the 1× and 2× cost levels equal separate replays.

Lite hides the 3D options and keeps the flat charts. Hidden practice observations never enter a chart.
