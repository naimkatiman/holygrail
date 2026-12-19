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

The vendored Three.js subset
----------------------------

lib/three.js is one ES module built by scripts/three.mjs from three 0.187.0 with esbuild. It exports only what the views and the stage kit import: the core renderer, standard and physical materials, VSM shadows, and from the addons EffectComposer, RenderPass, GTAOPass, BokehPass, ShaderPass and the room environment. To add a class, add it to the export list in scripts/three.mjs and rebuild. Never edit lib/three.js by hand.

The stage kit
-------------

Every 3D view goes through app/stage-kit.js. A view calls createStage(host, {look, home, ...}) only outside Lite mode (?lite=1). createStage returns null when WebGL 2 is unavailable, and the view then shows its flat version. Otherwise it owns:

- the renderer and camera framing: home() returns a box and insets, and the kit fits the box into the free part of the canvas;
- the orbit, with damping, a spring back home and reduced-motion handling;
- one key light, a hemisphere fill and bounce, and an environment;
- post-processing;
- picking and anchors for HTML labels;
- recovery from a lost context.

The look is a plain object. Views start from daylight in app/clay-world.js:

- a warm key from the front left;
- a softly cool sky fill and a warm floor bounce;
- the Blender day studio for reflections, swung automatically so its brightest window agrees with the key.

The finishing pass lets the picture lose a little light away from the key side (look.falloff, default .13) and toward the top of the frame (look.skyFall, default .07), so the set sits in a pool of light rather than in an even wash. Set either to 0 to turn it off.

With keepShadow on, the kit checks where the dense part of the home box's shadow lands and raises the key in one 5 degree step (look.keyRise) if that brings it inside the frame. The authored key wins over a perfect fit: a key lifted to the cap or swung toward the camera models nothing, and a soft shadow tail that leaves the frame still reads as light. look.keySwing lets it also turn toward the camera azimuth, never to within about 34 degrees of it. stage.light reports the direction in use, and stage.relit(listener) calls back when a resize moves it.

New objects (stage.add) and a newly arrived studio mean new shader programs. The kit compiles them with compileAsync before it draws the next frame, so on Direct3D a view's first frame no longer blocks the page for up to a second; the occlusion and finishing passes, in their live and their at-rest settings, are compiled the same way once per page. The shared canvas is cleared when a stage is created, so a new view never shows the previous one while it prepares.

app/clay-world.js holds the shared world:

- the colours (ink, paint);
- clay with a fine procedural micro-surface, band-limited so it never shimmers;
- porcelain with sheen and a satin coat;
- the cobalt glaze;
- a translucent sheet with a lit rim for thresholds (rimColor and rimStrength are options and live uniforms, carried by clone()), and collars() for the lit edge where a block pierces it;
- a studio floor, bed(), with a pool of light that follows the subject;
- ground().

ground(stage, {boxes}) is the one grounding call for a static set. It builds the cove backdrop, whose pool of light is computed in its shader (no texture), and bakes the soft shadow and sky occlusion of the boxes on the CPU, tracing only the boxes that can reach each texel. Measured in Chrome on the development machine, best of 15: about 3 ms for a plinth, of which the backdrop is under 1 ms; more for tall frames and many boxes. It also sizes the shadow map to the set, and with a stage and no explicit sunFrom it rebakes the shadow by itself when a resize moves the key.

Keeping the page fast:

- A software rasteriser (SwiftShader, llvmpipe) gets the lean path from the first frame: no post-processing and a cheap shadow filter.
- The live picture never runs ambient occlusion or depth of field: on an integrated GPU they cost 8 to 12 ms a frame and broke the frame budget of a drag. They belong to the converged picture at rest.
- A run of very slow frames switches a live stage to the lean path for good.

Measured on the development machine (Intel Arc 140T, Direct3D 11, 1440x960, cook/r3/engine/orbit3.cjs): during a sustained orbit the frame interval p90 is 17.0 to 17.2 ms on all six views; during a keyboard scrub it is 17.1 to 17.2 ms except CopyRisk, whose own per-step rebuild is CPU-bound.

The rest-quality path
---------------------

When nothing has changed for look.settle (150 ms), the kit converges the picture instead of redrawing the same frame. Each sample renders into a half-float target with:

- the camera jittered by a sub-pixel tent-filtered Halton offset, which anti-aliases edges and 2 to 3 px bars;
- the sun moved over a disc of look.sunSize radians, so shadows are crisp at contact and soften with distance;
- the ambient occlusion kernel turned;
- the lens point moved when look.aperture is above 0, for depth of field (the only depth of field the kit draws).

At most look.restBatch (2) samples are drawn per frame, so a press that lands mid-convergence waits at most one short frame. The display fades from the live frame to the running average so nothing pops. After look.samples (32), about a quarter of a second, the canvas holds the converged image and the stage stops drawing.

Any pointer movement, animation, resize, ratio change or invalidate() goes straight back to the live path. The canvas data-rest attribute reads live, converging, still or lean. The lean path never converges. The pure parts (sampling, weights, pacing, key placement, minimum bar width, the tap decision) are in lib/stage-math.js and are tested in test/stage-math.test.js.

The ambient occlusion denoiser's per-pixel kernel rotation is disabled at its source. It left a fixed speckle beside thin blocks that accumulation could not remove. The output pass adds only a sub-LSB dither.

Lost and restored contexts
--------------------------

On a lost context the view's lost callback switches it to its flat version. On restore the kit rebuilds the stage at the device's real pixel ratio. A guard keeps objects of the old context from being deleted against the new one. The stage host draws its own focus ring above the canvas on :focus-visible.

Blender-rendered environments
-----------------------------

lib/studio-env.js holds two studios, ink and day, used for reflections and image-based light. scripts/studio-env.py builds each studio from primitives in Blender 5.x. It renders each one with Cycles through an equirectangular camera (512x256, 96 samples, denoised) and stores it as two PNG data URIs: an 8-bit colour mantissa and a shared exponent, so highlights keep their range. It also writes studioFacts: the mean, the peak and the direction of the brightest source.

Regenerate with

    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --factory-startup --python scripts/studio-env.py

At run time app/studio-light.js decodes the PNG bytes itself through lib/studio-decode.js (inflate and unfilter, no canvas readback). It then checks the decoded light against studioFacts. If a browser perturbs the data, or the values are implausible, the kit keeps the procedural room environment instead.
