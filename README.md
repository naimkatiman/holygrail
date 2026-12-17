HolyGrail
=========

Would a published signal still have worked when you could act on it?

HolyGrail is an open-source trading research workbench. Bring a price file and timestamped signals. Inspect the entry, the effect of costs and the reason each result counted. Run it locally without a broker login, API key or subscription.

![SignalProof comparing results before and after costs on an artificial gold series](docs/signalproof.png)

Run it
------

Use Node.js 22.13 or newer. No package installation is required.

    npm start

Open http://127.0.0.1:4173 in your browser. To make a portable copy, run the following command and open dist/HolyGrail.html in a modern browser. That file works offline.

    npm run build

Start with the synthetic gold dataset. Raise the spread in Execution model, switch to Drawdown and inspect an individual signal. Select the market in the top bar to try Bitcoin. Import data offers downloadable sample files for every supported format. Clear workspace restores the synthetic example. No imported files are saved by the app.

Five tools
----------

| Tool | What it answers | What to bring |
| --- | --- | --- |
| SignalProof | Which signals had an entry after publication, and which are uncertain? | One market's candles or bid/ask ticks plus signal CSV or a supported Telegram Desktop JSON export |
| Strategy Lab | Do the results hold up in a later period, after costs or in another market regime? | Candles for built-in rules, or prices with your own signal history |
| TraderDNA | How often did position size increase after a loss? | Completed trades in CSV or an English MT5 Positions HTML table |
| CopyRisk | Did the closed balance hide open losses? | Time-aligned equity, balance and external cash flows |
| MarketReplay | What would I do before the next observation? | Candle or tick history for a simulated session |

Strategy Lab offers a range breakout, a breakout fade and a moving mean crossover. Supply the output of a custom rule as a signals file. The app does not execute uploaded strategy code. MarketReplay takes practice orders only.

Reproduce a result
------------------

Use Export report to save aggregate JSON. The same view, data and parameters should reproduce the report. Detailed CSV and print views include individual outcomes. Review them before sharing.

    node audit.js --demo XAUUSD
    node audit.js --prices quotes.csv --signals signals.csv
    node audit.js --prices bars.csv --view lab --rule breakout --length 12
    node audit.js --demo XAUUSD --verify holygrail-signals.json
    node audit.js --help

The verification command returns exit code 2 on a mismatch. Windows PowerShell users saving output should use UTF-8 to preserve JSON text. The browser download is ready to verify directly.

Check existing public records
-----------------------------

Use Public records in the sidebar with saved JSON exports. For a fresh read, these optional CLI commands contact the listed public services. They send no local files.

    node records.js clasig --live
    node records.js clasig --live --timing
    node records.js tradeclaw --live --pair XAUUSD --month 2026-11

Clasig checks every event and the full archive fingerprint. The optional timing comparison requests OKX BTC/USDT candles to check whether a first level touch preceded publication. TradeClaw reconciles the public gross result and modeled charges for each included row. Public archives change and the available window can be incomplete. See the [reproduction notes](docs/verification.md) for a dated example and limitations.

Before interpreting a chart
---------------------------

1R is one planned entry-to-stop distance. A sum of R does not represent account return. Bid/ask ticks include the observed spread. OHLC files must describe midpoint candles. Fees, slippage, rollover and missing prices can materially affect outcomes. The software does not model all of these costs. It keeps unresolved signals visible.

The included examples use artificial paths. No result establishes a profitable strategy, a safe account, an independently verified publication time or actual fills. This is research software. Past and simulated outcomes cannot predict future returns.

[Original Sculta dial and Three.js graphics](docs/graphics.md) · [File formats and methodology](docs/methodology.md) · [How to contribute](CONTRIBUTING.md) · [MIT license](LICENSE)

Run the test suite with npm test. The license covers this software. Third-party datasets and user files keep their own terms.
