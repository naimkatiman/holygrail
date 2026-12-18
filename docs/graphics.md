Offline graphics
================

TradingRail uses a local subset of [Three.js](https://github.com/mrdoob/three.js) 0.187.0 under the MIT license. The copyright and permission notice are in lib/three.js and the embedded module. The build needs no network or external assets.

The spread dial is original geometry. Its 48 grip flutes, scale marks and recessed indicator are modeled in models/dial.sculta. The editable model is in millimeters. A strict export from [Sculta](https://github.com/wrong-nebula/sculta) 0.4.7 produces the indexed triangles for a display model. Sculta is a separate build tool. Its executable and WASM code are not embedded. The instrument is intended for the screen and has no fabrication certification.

Maintainers can regenerate the pinned outputs with separately installed tools. Set THREE_ROOT and ESBUILD_ROOT to the absolute package folders for three 0.187.0 and esbuild 0.21.5. Set SCULTA_CLI to the absolute path of sculta-3d 0.4.7 bin/sculta.mjs. Then run

    node scripts/three.mjs
    node scripts/dial.mjs --check

Omit --check to regenerate the dial. The script validates topology and places intermediate studio previews under dist/instrument. End users can use the committed output directly.

The flat chart remains available with keyboard inspection. The spatial view places both data edges on the same numerical scale. The tilt changes how the cut face catches the light. No hidden practice observations enter the visible geometry.

The original account comparison bars use models/ingot.sculta. Use node scripts/ingot.mjs --check with the same SCULTA_CLI to verify the 126-triangle asset. The bars represent a relative height at a single timestamp. They are not currency denominations or a claim about holdings.

The interactive public-record example uses three instances of models/link.sculta. Rebuild the original swept link with node scripts/link.mjs, then use node scripts/link.mjs --check. Both mesh generators enforce the Sculta version and verify the watertight topology. The highlighted link is the selected example. Changing a value tests the same local check used with supplied files.
