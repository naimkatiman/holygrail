Contributing to TradingRail
=========================

Start with a reproducible case. Use invented prices, dates and identifiers. Never attach a real statement, a Telegram export, a broker account number or credentials to a public issue.

For a calculation change

- Describe the earliest time each input was knowable. Include both sides of any cutoff.
- Add a failing example with a hand-calculated expected outcome. Include losses and uncertain results.
- Update docs/methodology.md when the model changes. Change the report version for incompatible behavior.
- Run npm test and npm run build with Node.js 22.13 or later. No package installation is needed.

For an interface change

Use npm start and open the local URL. Exercise a phone-sized viewport and a desktop viewport. Test the portable HTML build too. Try the sample import, a rejected file and a JSON comparison. Use keyboard controls and confirm no network traffic follows file selection.

Keep one concern per change. Do not include private source data, local build output or vendor feeds. Contributions must be original or appropriately licensed for distribution under the repository license. Report privacy issues privately to the maintainer with a minimal synthetic example.
