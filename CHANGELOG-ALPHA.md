# Changelog (v11 Alpha)

This changelog tracks changes made during the v11 alpha development cycle.

## Unreleased

### Breaking Changes

#### `Text` on WebGPU, built on `@pmndrs/glyph` (#2588)

`@react-three/drei` and `@react-three/drei/webgpu` export `Text` again. It is a new implementation
on [@pmndrs/glyph](https://github.com/pmndrs/glyph) for `WebGPURenderer` (WebGPU and WebGL2
backends). `@react-three/drei/legacy` keeps the troika-three-text `Text`, unchanged: glyph does not
draw on the classic `WebGLRenderer`. Core re-exports the build's implementation through
`#drei-platform`.

The two share prop names, not every behaviour. On WebGPU:

- `font` is a `.font.glb` baked with `glyph bake`. A `.ttf`/`.otf` URL and the default font are
  baked in the browser, which takes seconds and breaks in bundled production builds (Vite 5.4 and
  8.4 builds throw `Worker failed`); `<Text>` warns when it does that. `.woff`/`.woff2` throw.
- `anchorX`/`anchorY` take keywords only. `outlineWidth` is limited to 5% of `fontSize`.
  `outlineOffsetX`/`outlineOffsetY` draw a hard shadow.
- `outlineBlur`, `strokeWidth`/`strokeColor`/`strokeOpacity`, `characters`, `clipRect`,
  `curveRadius`, `depthOffset`, `overflowWrap`, `fontWeight`, `fontStyle`, `sdfGlyphSize`,
  `glyphGeometryDetail` and `debugSDF` are not supported: absent from `TextProps`, and a warning at
  runtime.
- `material` is a glyph text material, not a three material given as a child. The ref is glyph's
  `Text` (an `Object3D`), not a `Mesh`.

Vite 5 to 7 need `optimizeDeps: { exclude: ['@pmndrs/glyph'] }` for glyph to find its Wasm file.

drei now depends on `@pmndrs/glyph`, pinned to `0.2.0-canary-fed7a9ec-20261206`: 0.1.0 declares
`react <19.3` and fails `npm install` next to React 19.3. It adds about 25 MB to `node_modules`
and, for apps that import `Text` from the root entry, 554 kB of minified JavaScript (163 kB gzipped)
plus a 1.3 MB Wasm file (0.5 MB gzipped). Both are loaded when the first text mounts: drei imports
glyph dynamically, so a bundler puts it in a chunk of its own, and apps that do not import `Text`
bundle none of it. `Text` is left out of `/native`.

The full prop table is in `devDocs/MIGRATION_V10_TO_V11.md`.

**Files changed:** `package.json`, `yarn.lock`, `src/webgpu/UI/Text/` (new), `src/core/UI/Text/`
(new), `src/core/UI/index.ts`, `src/webgpu/UI/index.ts`, `src/utils/drei-platform.ts`,
`src/utils/drei-platform-webgpu.ts`, `src/legacy/UI/Text/Text.stories.tsx`,
`src/legacy/UI/Text/Text.docs.mdx`, `src/core/Portal/Hud/Hud.stories.tsx`,
`src/core/Staging/Billboard/Billboard.stories.tsx`,
`src/core/Performance/DetectGPU/DetectGPU.stories.tsx`,
`src/core/Helpers/useContextBridge/useContextBridge.stories.tsx`, `.storybook/main.mts`,
`.storybook/textProbe.ts` (new), `.storybook/public/fonts/`, `vite.config.mts`,
`test/browser/Text.test.tsx` (new), `test/browser/fixtures/` (new),
`scripts/generate-native-exports.ts`, `component-overrides.json`, `component-status.json`,
`component-status.generated.ts`, `docs/abstractions/text.mdx`, `devDocs/MIGRATION_V10_TO_V11.md`

#### Requires `@react-three/fiber` 10.0.0-beta.1

The peer range moves from `>=10.0.0-alpha.6` to `>=10.0.0-beta.1`, the version drei is developed and
tested against. r3f beta.1 removed the deprecated `@react-three/fiber/webgpu` entry; drei does not
import it. Install both betas together: `npm install @react-three/drei@beta @react-three/fiber@beta`.

**Files changed:** `package.json`, `README.md`, `devDocs/MIGRATION_V10_TO_V11.md`

#### Requires `@react-three/fiber` 10.0.0-alpha.6; the root entry is WebGPU (#2878)

r3f alpha.6 makes `Canvas` from `@react-three/fiber` render with `WebGPURenderer` and moves
`WebGLRenderer` to `@react-three/fiber/legacy`. drei follows it: the root, `/core`, `/external` and
`/experimental` entries are now built with the WebGPU platform aliases, so their render targets and
materials match the default Canvas. WebGL apps import `Canvas` from `/legacy` and drei from
`/legacy`, which re-exports every shared component built for WebGL:

```diff
  // WebGPU (default)
- import { Canvas } from '@react-three/fiber/webgpu'
+ import { Canvas } from '@react-three/fiber'
  import { OrbitControls } from '@react-three/drei'
  import { MeshDistortMaterial } from '@react-three/drei/webgpu'

  // WebGL
- import { Canvas } from '@react-three/fiber'
- import { OrbitControls } from '@react-three/drei'
+ import { Canvas } from '@react-three/fiber/legacy'
+ import { OrbitControls, MeshDistortMaterial } from '@react-three/drei/legacy'
```

Peers are now `@react-three/fiber >=10.0.0-alpha.6` and `react`/`react-dom >=19.0 <19.4` (React
19.3 is supported, as in r3f). r3f moved `shadows` into the renderer settings (`renderer={{ shadows }}`
/ `gl={{ shadows }}`); docs that showed `<Canvas shadows>` or `<Canvas renderer={true}>` are updated.

#2878 also moved deprecated `state.gl` reads to `state.renderer`, replaced numeric `useFrame`
priorities (which run in the opposite order in v10) with phases, and fixed `RenderCubeTexture`'s
capture order.

**Fixed on top of #2878:**

- `<Outlines>` (experimental) and `<Splat>` from the root entry threw
  `Cannot read properties of undefined (reading 'clone')`: `shaderMaterial` reached
  `THREE.UniformsUtils` through `#three`, and `three/webgpu` has no `UniformsUtils`. It imports
  plain `three` now.
- The WebGPU `Inspector` crashed on three r186, which removed `Inspector.init()`. It calls `init()`
  only when present, so r185 keeps working (supersedes #2848).
- Legacy elements are registered on `@react-three/fiber/legacy`'s `ThreeElements` instead of the
  default entry's. They collided with WebGPU elements of the same name (strict WebGL apps got TS2717
  on `meshTransmissionMaterial`) and leaked into WebGPU apps' JSX. The `@ts-expect-error` /
  `@ts-ignore` workarounds for that collision are gone; WebGPU `MeshPortalMaterial`, `Caustics` and
  `Grid` declare their own elements (`portalMaterialImplWebGPU`, `causticsProjectionMaterialWebGPU`,
  `gridMaterialWebGPU`).
- Legacy `MeshPortalMaterial` no longer types `resolution` as a required prop; the component computes
  it.
- The WebGPU `Line` types the material props it already forwards (`transparent`, `depthTest`, ...).

#### `Stars` is gone from `/webgpu`; use `@pmndrs/sky` instead

The WebGPU `Stars` never rendered (#2786), and
[`@pmndrs/sky`](https://github.com/pmndrs/sky) now covers WebGPU skies, star
field included, and does it better. Rather than fix a component we would tell
people not to use, `Stars` and `StarfieldMaterial` are removed from the
`/webgpu` and `/native` entries. `Stars` stays in `/legacy` for WebGL, and
`component-overrides.json` marks it `wont-port`, with the reason.

`Sky` stays on both renderers (see below) and its docs now point to
`@pmndrs/sky` for a physically based atmosphere.

**Files changed:** `src/webgpu/Staging/Stars/` (removed),
`src/webgpu/Materials/StarsMaterial.tsx` (removed), `src/webgpu/Staging/index.ts`,
`src/webgpu/Materials/index.ts`, `src/native/index.ts`,
`src/utils/withUniforms.test.ts`, `src/utils/drei-platform.ts`,
`src/utils/drei-platform-webgpu.ts`, `src/legacy/Staging/Stars/Stars.tsx`,
`src/legacy/Staging/Stars/Stars.docs.mdx`, `src/core/Staging/Sky/Sky.tsx`,
`src/core/Staging/Sky/Sky.docs.mdx`, `component-overrides.json`,
`component-status.json`, `component-status.generated.ts`,
`devDocs/MIGRATION_V10_TO_V11.md`, `examples/src/demos/core/staging/Stars.tsx`,
`examples/src/demos/componentRegistry.tsx`

#### `Sky` picks its implementation at build time

`Sky` used to import both three's WebGL `Sky` and its WebGPU `SkyMesh` and
choose between them at runtime, so every entry bundled both, including three's
WebGL renderer module in `/webgpu` and `/native`. It now imports through
`#three-addons` like `Line` and `Edges`: `/webgpu` and `/native` get only
`SkyMesh`, and the other entries get only `Sky`.

What changes for users: `Sky` imported from the root entry or `/core` is now
WebGL-only. On WebGPU, import it from `@react-three/drei/webgpu`, as the
migration guide already says. Both built entries were rendered in a real
`<Canvas>` (WebGL and WebGPU), with default and custom props reaching the
uniforms. The Storybook story is now tagged `legacyOnly`, because Storybook
aliases `#three-addons` to the WebGL file whichever renderer is selected.

**Files changed:** `src/core/Staging/Sky/Sky.tsx`,
`src/core/Staging/Sky/Sky.stories.tsx`, `src/core/Staging/Sky/Sky.docs.mdx`,
`src/utils/three-addons.ts`, `src/utils/three-addons-webgpu.ts`

#### `Points` and `PointMaterial` work on WebGPU; `Points` renders a `Sprite` there (#2818)

On WebGPU every `<Points>` rendered as 1px dots: WebGPU point primitives have
no size, and `WebGPURenderer` draws them at 1px on both backends (three's
`PointsNodeMaterial` docs). `size` and `sizeAttenuation` did nothing, and
`PointMaterial`'s round mask, an `onBeforeCompile` patch that `NodeMaterial`
never calls, had nothing to cut. #2818 describes this as "hard squares"; on
WebGPU they were 1px points.

Both components now have a WebGPU implementation and are routed through
`#drei-platform`, so the root and `/webgpu` get it and `/legacy` keeps the WebGL
one:

- `Points` on WebGPU draws one `THREE.Sprite`, instanced once per point, which
  is how three documents sized points on WebGPU. Positions, colours and sizes
  are per-instance attributes. If the material has no `positionNode`, `Points`
  points it at the instance positions, so `<PointMaterial>`,
  `<pointsMaterial>` and `PointsNodeMaterial` all work as children. Raycasting
  is per point (same threshold semantics as `THREE.Points`), and frustum
  culling is off by default because a Sprite culls on its origin.
- `PointMaterial` on WebGPU is a `PointsNodeMaterial` with the same circle mask
  in TSL, as an `opacityNode` on `uv()`. Inside a plain `<points>` it warns
  once and draws 1px points, because that is all WebGPU can draw there.

**Breaking on WebGPU:** the `Points` ref is a `THREE.Sprite`, not a
`THREE.Points`. As on WebGL, the `size` attribute is uploaded but not read by
`PointsMaterial`; read it with `sizeNode = attribute('size')`.

Checked in Storybook on both builds: every WebGPU story (buffer, instances,
selection with hover raycast, `PointMaterial`) and the WebGL ones. Unit tests
for the raycast, the `positionNode` binding and the material run with
`npx vitest run --config /dev/null <file> --environment node` and are not part
of `yarn test`.

**Files changed:** `src/core/Geometry/Points/Points.tsx`,
`src/core/Helpers/PointMaterial/PointMaterial.tsx`,
`src/legacy/Geometry/Points/*` (moved from core),
`src/legacy/Materials/PointMaterial/*` (moved from core),
`src/webgpu/Geometry/Points/*`, `src/webgpu/Materials/PointMaterial/*`,
`src/utils/drei-platform.ts`, `src/utils/drei-platform-webgpu.ts`,
`component-overrides.json`

#### drei depends on `math` instead of the deprecated `maath` (#2874)

[`math`](https://github.com/pmndrs/math) 0.1.0 replaces `maath`, by @smeng9. What users can notice:

- drei no longer installs `maath`. An app that imports `maath` without listing it in its own
  `package.json` has to add it.
- `math` has no counterpart to maath's `easing.damp` family (`maxSpeed`, `eps`, the "still moving"
  return value, the Vector3/Euler/Quaternion/lookAt variants; tracked in pmndrs/math#94), so drei
  keeps an internal port on top of `math`'s `spring.damp`. `ScrollControls`, `PresentationControls`,
  `MotionPathControls` and `FaceControls` keep their props and defaults. The spring is now solved
  exactly where maath approximated the exponential, so damped values differ slightly: by at most
  1.2e-3 × the distance travelled at 30 fps and up with a damping of 0.1 s or more, about 2e-3 ×
  while `maxSpeed` limits the motion, and more on long frames (8.6e-2 × with 250 ms frames at 0.1 s).
  Motion settles, and stops invalidating under `frameloop="demand"`, on the same frame as before
  or one frame apart (usually earlier), and up to four frames apart around 250 ms frames.
- drei no longer writes a `__damp` field onto what it damps (`useScroll()` state, the camera or
  object of `MotionPathControls`). If your code also damps one of those with maath's `easing`, the
  two no longer share a velocity.
- `math` has no `RoundedPlaneGeometry`; the `Image` docs now define a small one on `ShapeGeometry`.

**Files changed:** `package.json`, `yarn.lock`, `src/utils/damp.ts` (new), `src/utils/damp.test.ts`
(new), `src/utils/damp.maath.test.ts` (new), `src/utils/damp.maath-reference.json` (new),
`vitest.config.ts`, `src/core/Controls/ScrollControls/ScrollControls.tsx`,
`src/core/Controls/MotionPathControls/MotionPathControls.tsx`,
`src/core/Controls/PresentationControls/PresentationControls.tsx`,
`src/external/Controls/FaceControls/FaceControls.tsx`, `FaceControls.stories.tsx`,
`Points.stories.tsx`, `Instances.stories.tsx`, `src/legacy/Materials/Image/Image.docs.mdx`,
`docs/abstractions/image.mdx`, `examples/package.json`, `examples/yarn.lock`,
`examples/src/demos/core/controls/FaceControls.tsx`

#### `Bounds` frames perspective cameras closer (#2900)

`Bounds` computed the perspective fit distance with `Math.atan` where the framing formula needs
`Math.tan`, so `fit` and `reset()` stopped the camera further away than `margin` asks for. It now
uses `tan`: with the same `margin` the camera ends closer and the object fills more of the view, by
a factor that grows with the field of view:

| fov | old distance, relative to the new one | camera now closer by |
| --- | ------------------------------------- | -------------------- |
| 35  | 1.06 ×                                | 6%                   |
| 50  | 1.13 ×                                | 12%                  |
| 75  | 1.32 ×                                | 24%                  |
| 90  | 1.50 ×                                | 33%                  |

With r3f v10's default camera (fov 50) that is 12%; at fov 75, r3f v9's default, 24%. The same
distance feeds `clip()` (camera `near`/`far`, `controls.maxDistance`) and `getSize().distance`, so
those shrink by the same factor. Orthographic cameras are unchanged. To keep the old framing,
multiply `margin` by the factor in the second column for your fov.

**Files changed:** `src/core/Staging/Bounds/Bounds.tsx`, `test/browser/Bounds.test.tsx` (new)

#### `Select` calls `onChange` on every selection change (#2726, #2170)

`onChange` is documented as the callback for selection changes, but it only fired while a box
selection was being dragged, so click selections, shift-click toggles and deselecting by clicking
empty space never reached it. It now fires on every change, including once on mount with `[]`.
During a box drag it fires as before. `onChangePointerUp` is unchanged: it still fires whenever the
selection changes with the pointer up, and once when a box drag ends. Code that used both callbacks
for a click selection now gets the same array from each.

**Files changed:** `src/core/UI/Select/Select.tsx`, `test/browser/Select.test.tsx` (new)

### Features

#### `Points` on WebGPU can be frustum culled on the bounds of its points

WebGPU `<Points>` draws an instanced `Sprite`, and a Sprite is culled on its own origin, so
culling stayed off. `frustumCulled` now culls the cloud on the bounding sphere of its points. It is
still off by default.

- With `<Point>` children the sphere follows the points every frame.
- With buffers the sphere is computed once per set of arrays, as on `THREE.Points`. After moving
  points, call `ref.current.geometry.computeBoundingSphere()`.
- The sphere does not include the drawn point size, as on `THREE.Points`.
- It needs three 0.186 or later, where objects are culled through `intersectsFrustum()`. On 0.185
  `frustumCulled` still culls on the Sprite's origin.

The geometry on the ref is now an `InstancedBufferGeometry` subclass whose `computeBoundingSphere()`
covers the instance positions instead of the unit quad.

**Files changed:** `src/webgpu/Geometry/Points/Points.tsx`,
`src/webgpu/Geometry/Points/Points.test.ts`, `src/webgpu/Geometry/Points/Points.stories.tsx`

#### `Raycaster` and `RaycasterHelper` (#2266, #2681)

`<Raycaster origin direction near far helper />` is a `THREE.Raycaster` (the ref) with a declarative
ray. With `helper` (`true` or `[numberOfHitsToVisualize]`) it tests the ray against the scene every
frame and draws it: the origin turns green on a hit and red on a miss, squares mark `near` and
`far`, and a dot marks each hit. `RaycasterHelper` is exported for raycasters you drive yourself, and
`useHelper` now accepts a ref to whatever the helper's constructor takes first, so
`useHelper(raycasterRef, RaycasterHelper)` type-checks. The helper is drei's own copy of
`@gsimone/three-raycaster-helper` built from `Line`, `Mesh` and `InstancedMesh` with basic
materials, so it is in core and works on both renderers; no dependency is added. Ported from
@abernier's draft #2266.

**Files changed:** `src/core/Gizmos/Raycaster/` (new), `src/core/Gizmos/index.ts`,
`src/core/Gizmos/useHelper/useHelper.tsx`, `test/browser/Raycaster.test.tsx` (new),
`examples/src/demos/componentRegistry.tsx`, `component-status.json`, `component-status.generated.ts`

### Internal

#### Story and browser tests can run on a real WebGPU backend

Headless Chromium exposes no WebGPU adapter by default, so the story suite ran `WebGPURenderer` on
its WebGL2 backend. `DREI_WEBGPU_FLAGS` is passed to Chromium's launch arguments for both test
projects; with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan`
the suite runs on Dawn over SwiftShader's Vulkan, with no GPU hardware. Unset, nothing changes.

**Files changed:** `vite.config.mts`, `CLAUDE.md`

#### The story test browser has a fake camera

Headless Chromium has no camera, so `getUserMedia` rejected with `NotSupportedError` in the
`WebcamVideoTexture` story. Every story still passed, but the unhandled error made
`yarn test:stories:legacy` exit non-zero. The story project now launches Chromium with its fake
capture device, so the story draws a real stream and both story runs exit clean.

**Files changed:** `vite.config.mts`

#### drei develops and tests against three 0.187

`three` and `@types/three` move from 0.185 to 0.187 in drei's dev dependencies and in the example
app. The peer range stays `three >=0.185`. `@types/three` 0.187 no longer declares
`Inspector.init()`, which three removed in 0.186, so the WebGPU `Inspector` calls it through an
optional internal type; on 0.185 it still runs.

**Files changed:** `package.json`, `yarn.lock`, `examples/package.json`, `examples/yarn.lock`,
`src/webgpu/Performance/Inspector/inspector-runtime.ts`

#### The `CurveModifier` story draws its curve with a `Line` (#2803)

The story drew the closed curve with a `LineLoop`, which `WebGPURenderer` does not support: every
frame logged "Objects of type THREE.LineLoop are not supported". A closed `CatmullRomCurve3`'s points
end where they start, so a plain `Line` draws the same loop on both renderers. (The component did not
bend the mesh on WebGPU either; see "`CurveModifier` bends the mesh on WebGPU" under Bug Fixes.)

**Files changed:** `src/core/Geometry/CurveModifier/CurveModifier.stories.tsx`

#### `Instances` and `ScreenQuad` stories render on both renderers (#2803)

Both components are renderer-agnostic, but their stories drew with a GLSL `ShaderMaterial`, which
`WebGPURenderer` cannot compile ("NodeBuilder: Material "ShaderMaterial" is not compatible"), so on
the default build the story showed nothing. Each story now picks its material with `PlatformSwitch`:
the GLSL one on `WebGLRenderer`, the same shader in TSL on `WebGPURenderer`. `ScreenQuad`'s JSDoc
shows both, with the clip-space pass-through vertex stage the triangle needs.

**Files changed:** `src/core/Helpers/Instances/Instances.stories.tsx`,
`src/core/Geometry/ScreenQuad/ScreenQuad.stories.tsx`, `src/core/Geometry/ScreenQuad/ScreenQuad.tsx`

#### The `Environment` "Ground" story uses each renderer's `ContactShadows` (#2803)

The story imported the WebGL `ContactShadows` directly, so on the WebGPU build it logged
`NodeBuilder: Material "MeshDepthMaterial" is not compatible` and `... "ShaderMaterial" is not
compatible` and drew no shadow. `Environment` itself was fine. The story now picks the legacy or the
WebGPU `ContactShadows` with `PlatformSwitch`.

**Files changed:** `src/core/Staging/Environment/Environment.stories.tsx`

#### The migration guide lists what is WebGL-only (#2803)

`devDocs/MIGRATION_V10_TO_V11.md` names the components with no WebGPU implementation (`Stars`,
`Effects`, `AsciiRenderer`, `shaderMaterial`, `useBoxProjectedEnv`, `ShadowAlpha`, `Text`, `Splat`),
where each is imported from, and the WebGPU alternative where there is one. They get no stubs on
the root entry: an import of them there fails to resolve rather than rendering wrongly. The guide no
longer lists `Text` and `Splat` among the renderer-agnostic components.

**Files changed:** `devDocs/MIGRATION_V10_TO_V11.md`

#### Chromatic captures stories instead of timing out

On Chromatic, 24 stories failed with "Component error" because capture timed out: load > 15 s or
render > 30 s. The Storybook animation freeze, meant to stop the render loop for visual tests, did
nothing under r3f v10. `SchedulerPause` wrote `frameloop: 'never'` straight into the store, and v10's
scheduler only hears about the mode through `setFrameloop()`. So every story rendered every frame,
and the heavy ones (cube cameras, reflections, accumulated shadows, 1000 instances) never let a
software-rendered page settle.

The freeze now runs 30 frames, counted rather than timed so the frozen state does not depend on
machine speed, then calls `setFrameloop('demand')`. r3f still renders when React commits, such as a
model or HDR arriving later, then goes idle. The 30 frames let content that settles over a few frames
finish first, like double-buffered render textures (#2884) and objects placed in `useFrame`. Stories
using `OrbitControls autoRotate`, which invalidates every frame, gate it on `shouldFreezeAnimations()`.

Measured on a production Storybook build in a browser identifying as Chromatic: stories still drawing
once loaded went from 217 of 226 to 18, and 16 of the 19 timed-out stories now stop drawing. The
remaining drawers are mostly expected (video textures, the Inspector, which opts out) or still under
investigation (AccumulativeShadows, Stage, MarchingCubes).

**Files changed:** `.storybook/Setup.tsx`, stories for BBAnchor, Environment, Decal, Caustics,
MeshRefractionMaterial, AccumulativeShadows (legacy), MeshTransmissionMaterial and SpotLight

#### Core is checked and tested as each entry ships it (#2875)

Core ships in both builds, but `tsconfig.json` and Storybook only ever resolved the WebGL aliases, so
after #2878 nothing checked the code the root entry actually ships. `tsconfig.webgpu.json` typechecks
it with the WebGPU aliases (`yarn typecheck` runs both), which is how the `UniformsUtils` crash above
was found. Storybook picks its alias set with `DREI_RENDERER=webgpu|legacy` (default `webgpu`),
applied per importer so `src/legacy/` keeps the WebGL set, and the toolbar starts on the build's
renderer. `yarn test:stories` and `yarn test:stories:legacy` run each; both pass 225/225. A
`Portals/Fbo > Platform target` story fails if the aliases drift. Running both modes fixed stories
that only passed by accident: Sky now renders the TSL `SkyMesh` on WebGPU instead of being pinned to
WebGL, the WebGPU Grid story pins itself to WebGPU, and Points/ScreenQuad stopped using
`#include <encodings_fragment>` (removed in three r154).

**Files changed:** `package.json`, `tsconfig.webgpu.json` (new), `CLAUDE.md`,
`devDocs/MIGRATION_V10_TO_V11.md`, `.storybook/{main.mts,preview.tsx,index.d.ts}`,
`src/legacy/**` (fiber imports and augmentations), `src/legacy/Materials/shaderMaterial`,
`src/legacy/Materials/MeshPortalMaterial`, `src/webgpu/Materials/{MeshPortalMaterial,MeshTransmissionMaterial}`,
`src/webgpu/Effects/Caustics`, `src/webgpu/Staging/Grid`, `src/webgpu/Geometry/Line`,
`src/webgpu/Performance/Inspector`, `src/core/{Cameras,Portal/Mask,Portal/View,Helpers/useDepthBuffer,Staging/Sky}`,
`src/core/Geometry/{CatmullRomLine,CubicBezierLine,QuadraticBezierLine}`, `src/external/Geometry/Splat`,
stories (Sky, Grid, Points, ScreenQuad, Fbo, MeshPortalMaterial), Stage / Inspector / useGLTF /
MeshTransmissionMaterial docs

#### The component audit gives the same answer on Linux and macOS

`yarn test:components` failed on a clean Linux checkout. It reported that the
`Shapes` registry entry had no audit record and that both generated status files
were stale. The audit found a component's files with `fs.existsSync`, and macOS
matches file names case-insensitively, so the committed status had been
generated there. Linux did not count `Html/HTML.stories.tsx` as `Html`'s story
or `SpotLight/Spotlight.stories.tsx` as `SpotLight`'s. It also did not find
`Shapes/shapes.tsx`, so the `Shapes` component disappeared.

Those three files now follow the `<Name>.<suffix>` convention. The audit
compares names against the directory listing instead of asking the filesystem,
so every machine sees the same result. If a file differs from the expected
name only in letter case, `--check` reports it on every filesystem. The status
files it generates are unchanged. CI's `lint` job now runs
`yarn test:components`.

**Files changed:** `scripts/audit-components.js`,
`src/core/Geometry/Shapes/Shapes.tsx` (renamed from `shapes.tsx`),
`src/core/Geometry/Shapes/index.ts`,
`src/core/UI/Html/Html.stories.tsx` (renamed from `HTML.stories.tsx`),
`src/legacy/Staging/SpotLight/SpotLight.stories.tsx` (renamed from
`Spotlight.stories.tsx`), `.github/workflows/release.yml`

#### The story suite now sees uncaptured WebGPU errors

The vitest story suite renders every story on a real WebGPU device, and a
shader that failed to compile used to pass: three logs the device's
`uncapturederror` and nothing asserted on it (#2817). Worse, the evidence was
only sometimes there — a story's test resolves in milliseconds, before
`requestDevice()` returns, so whether the GPU ever saw the shaders depended on
how long the tab happened to live.

`Setup` now wraps `renderer.onError` (the hook three routes every uncaptured
GPU error through) and announces each Canvas the moment it mounts. With
`DREI_STRICT_GPU=1`, `vitest.setup.ts` waits for the story's renderer to
initialise, render a frame and flush its queue, then fails the story on any
error that is not on a tiny allowlist. Without the flag the run keeps its old
timing and only reports what arrived on its own, because the longer story
lifetime also surfaces loader failures that need fixing first.

The allowlist holds exactly one environmental cause and its cascade: three
r0.185's mipmap WGSL uses `@interpolate(flat, either)`, which the Chromium 127
that Playwright 1.45 pins cannot parse. Chrome 145 and 153 render the same
stories clean, so it disappears with a Playwright bump.

**Files changed:** `.storybook/gpuErrors.ts` (new), `.storybook/vitest.setup.ts`,
`.storybook/Setup.tsx`, `vite.config.mts`

#### Playwright bumped; WebGPU error allowlist removed (#2844)

`@playwright/test` goes from `^1.45.2` to `^1.63.0`, so the story run uses a Chromium whose Dawn
parses three's `@interpolate(flat, either)` mipmap WGSL. The allowlist for that parse error and its
cascade is gone from `.storybook/gpuErrors.ts`: with `DREI_STRICT_GPU=1` any uncaptured WebGPU error
now fails the story. The parity test also runs again: it resolves `__dirname` under ESM, opens
`iframe` instead of `iframe.html`, finds the canvas under `#storybook-root`, and skips docs entries
and stories tagged `legacyOnly` or `webgpuOnly`.

**Files changed:** `package.json`, `yarn.lock`, `.storybook/gpuErrors.ts`,
`.storybook/vitest.setup.ts`, `test/parity/platform-parity.test.ts`

#### Reject colliding generated documentation outputs (#2812)

The docs generator now validates discovered output paths before backing up or writing docs.
Conflicting components report both source paths and the shared destination, and generation exits
with a failure status. Watch mode rejects conflicting additions without replacing its tracked map.
This is a safeguard only; renderer-specific discovery and the shared-page model remain unchanged.

**Files changed:** `scripts/generate-docs.ts`

#### WebGL-only legacy stories are limited to the legacy renderer (#2843)

Seven legacy story files rendered WebGL-only components (GLSL materials, `onBeforeCompile`) on the
WebGPU renderer. Whole-file WebGL stories (AccumulativeShadows, ContactShadows, ShadowAlpha, Stars)
are now tagged `legacyOnly` and pass `limitedTo="legacy"` to `<Setup>`; Stars drops its `dual` tag,
since the WebGPU Stars was removed. In mixed files only the story that imports the legacy component
directly (MeshDistortMaterial and MeshWobbleMaterial `Ref`, SpotLight `Shadows`) is limited, through
`parameters.limitedTo`.

**Files changed:** stories for AccumulativeShadows, ContactShadows, MeshDistortMaterial,
MeshWobbleMaterial, ShadowAlpha, SpotLight and Stars in `src/legacy/`

#### `Bounds` has a story (#2752)

`Staging/Bounds` frames two meshes with `<Bounds fit clip observe>` and exposes `fit`, `clip`,
`observe` and `margin` as controls. It renders under the build's renderer.

**Files changed:** `src/core/Staging/Bounds/Bounds.stories.tsx` (new), `component-status.json`,
`component-status.generated.ts`

#### The WebGL `GradientTexture` has a story (#2749)

Only the WebGPU `GradientTexture` had stories. `Textures/GradientTexture` now shows the legacy one,
linear and radial, with `stops`, `colors`, `type`, `size`, `width` and `innerCircleRadius` as
controls. It is tagged `legacyOnly` and pinned to the WebGL renderer.

**Files changed:** `src/legacy/Textures/GradientTexture/GradientTexture.stories.tsx` (new),
`component-status.json`, `component-status.generated.ts`

#### Dead links in the docs (#2882)

Four doc links pointed nowhere: in-page anchors on pages with no such heading (`useTrail` to
`Trail`, `useSurfaceSampler` to `Sampler`) and repository paths written as if relative to the
repository root (`CONTRIBUTING`, the `useGLTF` source line with the draco decoder version). They now
use full URLs, and the repository links follow v11's layout (`devDocs/CONTRIBUTING.md`,
`src/core/Loaders/useGLTF/useGLTF.tsx`). The `pmnd.rs/discord` link in `CONTRIBUTING`, which
returns 404, now points to `discord.gg/poimandres`. The other links #2882 fixed are no longer in
the v11 docs.

**Files changed:** `docs/misc/trail-use-trail.mdx`, `docs/misc/use-surface-sampler.mdx`,
`docs/getting-started/introduction.mdx`, `docs/loaders/gltf-use-gltf.mdx`, `devDocs/CONTRIBUTING.md`

### Features

#### Three.js Inspector for R3F v10

Added WebGPU `<Inspector>` and `useInspectorControls`, continuing the design from
#2753. The inspector loads on the client before Canvas creation, profiles through R3F v10 frame phases,
supports regular `frameloop="always"` rendering, and restores the previous inspector on unmount.
Demand and manual rendering are not supported yet.
The panel mounts beside the scene's event source so UI drags can bubble normally without
triggering scene or camera input on that source.
Controls use Three's built-in editors and support nested folders, colors, sliders, selects, and reactive values.

**Files changed:** `src/webgpu/Performance/Inspector`, `src/webgpu/index.ts`,
`scripts/generate-native-exports.ts`, `examples/src/demos/componentRegistry.tsx`

#### `MeshTransmissionMaterial` takes a `stencilBuffer` prop (#2748)

The buffers `MeshTransmissionMaterial` renders the scene into had no stencil attachment, so stencil
masks (`useMask`) hid geometry in the main render but not in what the material refracts. The new
`stencilBuffer` prop, on both implementations (legacy and WebGPU), gives both buffers one. It is
read on mount, defaults to `false`, and changes nothing else: buffer sizes are as before. The canvas
needs a stencil buffer as well (`gl={{ stencil: true }}`).

**Files changed:** `src/legacy/Materials/MeshTransmissionMaterial/MeshTransmissionMaterial.tsx`,
`src/legacy/Materials/MeshTransmissionMaterial/MeshTransmissionMaterial.docs.mdx`,
`src/webgpu/Materials/MeshTransmissionMaterial/MeshTransmissionMaterial.tsx`,
`test/browser/MeshTransmissionMaterial.test.tsx` (new), `vite.config.mts`

### Bug Fixes

#### `Outlines` from the root entry is the WebGPU implementation (#2803, #2818)

The root and `/experimental` entries exported the GLSL `Outlines`, a `ShaderMaterial` that the
default (WebGPU) `Canvas` cannot compile, while the TSL version shipped only from `/webgpu`.
`Outlines` now resolves through `#drei-platform` like `Trail`: the WebGPU build gets the TSL
implementation and `/legacy` keeps the GLSL one, which moved to `src/legacy/Effects/Outlines`. The
TSL version also ignored `screenspace`: both branches pushed vertices out in local units, so
`screenspace thickness={4}` drew a hull four units thick. It now offsets in clip space as the GLSL
version does, so the thickness is in drawing-buffer pixels at any distance. The props are the same
on both renderers.

**Files changed:** `src/experimental/Effects/Outlines/Outlines.tsx`,
`src/legacy/Effects/Outlines/` (moved from `src/experimental/Effects/Outlines/Outlines.tsx`),
`src/legacy/Effects/index.ts`, `src/legacy/Materials/index.ts`, `src/utils/drei-platform.ts`,
`src/utils/drei-platform-webgpu.ts`, `src/webgpu/Effects/Outlines/Outlines.tsx`,
`test/browser/Outlines.test.tsx`, `component-overrides.json`

#### `useDepthBuffer` from the root entry is the WebGPU implementation; `frames` holds (#2803, #2825)

The root and `/webgpu` entries exported the single-target `useDepthBuffer` from `core/`, which
renders the scene into a target and returns that target's `DepthTexture`. A mesh in the scene that
samples it is then drawn into the very target it samples: WebGPU rejects that usage, and the WebGL
backend reports a feedback loop (`INVALID_OPERATION`). The ping-pong version in
`src/webgpu/Helpers/useDepthBuffer`, which copies the depth into a second target, was not exported
from any entry. `useDepthBuffer` now resolves through `#drei-platform`: the WebGPU build gets the
ping-pong version, `/legacy` keeps the single-target one. This also gives `/webgpu`'s `SpotLight` the
`depthCapture` phase it orders itself around. On WebGPU the hook returns a colour texture with the
depth in its red channel instead of a `DepthTexture`; sample `.r` / `.x` as before. Its copy target
was 8 bits per channel, which quantised the depth too coarsely for soft edges; it is half float now.

The single-target version kept its capture count in a `let` in the hook body, so every re-render
started the count again and `frames` only held while the component never re-rendered. It is a ref
now, as in the WebGPU version.

**Files changed:** `src/core/Helpers/useDepthBuffer/useDepthBuffer.ts`,
`src/legacy/Helpers/useDepthBuffer/` (moved from `src/core/Helpers/useDepthBuffer/useDepthBuffer.ts`),
`src/webgpu/Helpers/useDepthBuffer/useDepthBuffer.ts`, `src/utils/drei-platform.ts`,
`src/utils/drei-platform-webgpu.ts`, `test/browser/useDepthBuffer.test.tsx` (new)

#### `CurveModifier` bends the mesh on WebGPU

`CurveModifier` used three's GLSL `Flow` (`CurveModifier.js`) on every build. It bends the mesh in an
`onBeforeCompile` patch, which `WebGPURenderer` ignores, so on the default Canvas the mesh was drawn
straight and `moveAlongCurve` did nothing. The `Flow` now resolves through `#drei-platform`: `/legacy`
keeps the GLSL one, the WebGPU build gets three's TSL `Flow` (`CurveModifierGPU.js`) behind a small
adapter. The TSL `Flow` keeps its uniforms as plain numbers (`uniforms.pathOffset = 0.5`); the adapter
exposes each as a `{ value }` accessor over them, so the documented `ref.current.uniforms.pathOffset.value`
and `moveAlongCurve()` work unchanged on both renderers.

`CurveModifierRef` is now a drei interface instead of three's GLSL `Flow` class: the same members,
with the uniforms typed (`spineLength` was missing from three's types) and `curveArray` typed as the
curves it holds. On WebGPU `uniforms.spineTexture.value` is read-only, since the TSL shader samples the
texture it was built with; the texture's contents still update through `updateCurve`.

**Files changed:** `src/core/Geometry/CurveModifier/CurveModifier.tsx`,
`src/webgpu/Geometry/CurveModifier/CurveModifierFlow.ts` (new), `src/utils/drei-platform.ts`,
`src/utils/drei-platform-webgpu.ts`, `test/browser/CurveModifier.test.tsx` (new),
`CHANGELOG-ALPHA.md`

#### `Splat` says plainly that it is WebGL-only (#2803, #2818)

`Splat` draws with a GLSL `ShaderMaterial` and reads the WebGL context and `WebGLRenderer`
internals, so it cannot run on `WebGPURenderer`, and it will not be ported: it is now `wont-port`.
It already refused a non-WebGL renderer before loading, but the message ("Splat requires
WebGLRenderer. Import Canvas from @react-three/fiber/legacy.") did not say why or where `Splat` comes
from. It now names `<Splat>`, the cause, and the fix: render it in a `Canvas` from
`@react-three/fiber/legacy`, importing `Splat` from `@react-three/drei` or `/external` (it is not in
`/legacy`, which does not re-export `external/`).

**Files changed:** `src/external/Geometry/Splat/Splat.tsx`, `test/browser/Splat.test.tsx` (new),
`component-overrides.json`

#### `ShadowAlpha` is exported from `/legacy` again

`src/legacy/Staging/index.ts` did not list `ShadowAlpha`, so no entry exported it: the component was
in the tree, with a story and docs, but `import { ShadowAlpha } from '@react-three/drei/legacy'`
failed. It is exported from `/legacy` now. It stays WebGL-only (it patches the depth material's GLSL).

**Files changed:** `src/legacy/Staging/index.ts`

#### `ScrollControls` scrolls the right way after a Suspense fallback (#2896)

`ScrollControls` measured its scroll length once, when it attached the scroll listener. If
something under the `Canvas` suspended, the canvas was hidden with `display: none` at that moment:
the length read 0, the threshold went negative and the scene scrolled the opposite way. The
length is now measured on every scroll.

**Files changed:** `src/core/Controls/ScrollControls/ScrollControls.tsx`,
`test/browser/ScrollControls.test.tsx` (new)

#### `ContactShadows` blurs correctly away from the origin (#2758)

The blur passes rendered a plane fixed at the world origin through the shadow camera, which moves
with the component. Placed anywhere but the origin, the shadow was blurred off-centre and
cropped, or lost entirely once the camera no longer saw the plane. Both implementations, legacy
and WebGPU, now blur through a camera of their own that stays on the blur plane. Shadows at the
origin are unchanged.

**Files changed:** `src/legacy/Materials/ContactShadows/ContactShadows.tsx`,
`src/webgpu/Staging/ContactShadows/ContactShadows.tsx`, `test/browser/ContactShadows.test.tsx` (new)

#### `Html` recomputes occlusion when `occlude` changes (#2757, #2702)

`Html` only recomputed occlusion when the camera or the object moved, so toggling `occlude` or
passing new occluders changed nothing (visibility, `onOcclude`, z-index range) until something
moved. A change of the prop now forces one recompute on the next frame and invalidates, so it also
applies under `frameloop="demand"`. `occlude` arrays are compared item by item, so an inline
`occlude={[ref]}` does not schedule a frame on every render.

**Files changed:** `src/core/UI/Html/Html.tsx`, `test/browser/Html.test.tsx`

#### `TrackballControls` works under `frameloop="demand"` (#2756, #2745)

three's `TrackballControls` applies input only in `update()`, which drei runs in `useFrame`, and
dispatches `change` only from `update()`. Under `frameloop="demand"` nothing scheduled the first
frame, so dragging and zooming did nothing. The controls now invalidate on `start` and on pointer
moves during a drag; damping keeps the loop going through `change` until it settles, and an idle
pointer still renders nothing.

**Files changed:** `src/core/Controls/TrackballControls/TrackballControls.tsx`,
`test/browser/TrackballControls.test.tsx` (new)

#### `Backdrop` props are typed with `BackdropProps` (#2751)

`Backdrop` exported `BackdropProps` but did not use it, so TypeScript inferred its props from the
destructuring: `children` was required, and `receiveShadow` and the group props (`position`,
`scale`, ...) were `any`. `<Backdrop />` without children failed to typecheck, and a wrong
`position` passed. Type-only; the emitted JavaScript is unchanged.

**Files changed:** `src/core/Staging/Backdrop/Backdrop.tsx`

#### `useTexture` passes keyed textures to `onLoad` (#2696)

With a record input (`useTexture({ map: ..., normalMap: ... }, onLoad)`), `onLoad` received the
textures as an array in the record's order, though it is typed, and the hook returns, the record
keyed by name. `onLoad` now receives the same keyed object the hook returns. Array and string
inputs are unchanged.

**Files changed:** `src/core/Loaders/useTexture/useTexture.tsx`, `test/browser/useTexture.test.tsx` (new)

#### `GradientTexture` redraws when any gradient input changes (#2750)

The gradient canvas was memoized on `stops` alone, so changing `colors`, `size`, `width`, `type`
or the circle radii kept the old texture until `stops` changed identity. Both implementations,
legacy and WebGPU, now redraw when any of them changes. As with `stops` already, an inline
`colors={[...]}` array creates a new texture on every render; keep it stable (a constant or
`useMemo`) if the component re-renders often.

**Files changed:** `src/legacy/Textures/GradientTexture/GradientTexture.tsx`,
`src/webgpu/Textures/GradientTexture/GradientTexture.tsx`, `test/browser/GradientTexture.test.tsx` (new)

#### `Outlines` disposes its creased geometry on unmount (#2912)

The unmount cleanup read the outline group from its ref, which React has already cleared by then, so
the creased copy of the parent's geometry leaked once per unmount (`renderer.info.memory.geometries`
grew by one each time an outline was toggled off). Whether the outline held a copy was also decided
from the current `angle`: switching `angle` to `0` leaked the copy, and switching from `0` to a
crease angle disposed the parent mesh's own geometry. Both implementations, the GLSL one in
`/experimental` and the WebGPU one, now keep the group from setup and dispose the outline geometry
only when it is a copy.

**Files changed:** `src/experimental/Effects/Outlines/Outlines.tsx`,
`src/webgpu/Effects/Outlines/Outlines.tsx`, `test/browser/Outlines.test.tsx`

#### `useTexture` returns the same record while its textures are unchanged (#2849, #2768)

The record form was mapped in a memo keyed on the input object, which is usually an inline literal
(`useTexture({ map: '/a.png' })`) and so new on every render: the hook returned a new object on
every render, and effects or memos that depended on it re-ran every time. It now returns the
previous record while the keys and their textures are the same, and a new one when a key, a URL
or a loaded texture changes. Array and string inputs are unchanged.

**Files changed:** `src/core/Loaders/useTexture/useTexture.tsx`, `test/browser/useTexture.test.tsx`

#### `useGLTF` imports the meshopt decoder only when a model needs it (#2684)

`useGLTF` imported three's `MeshoptDecoder` statically, so every app that used drei's GLTF loading
carried the decoder and its embedded WASM (about 26 kB minified) in the main bundle, and compiled
the WASM at startup, whether or not a model was meshopt-compressed. The loader now gets a small
stand-in that imports the decoder on the first meshopt-compressed buffer. `meshopt` still defaults
to `true`, `preload` and `extendLoader` behave as before, and the loader is still configured
synchronously. In a Vite/esbuild consumer bundle the main chunk shrinks by 26 kB and the decoder
becomes its own lazy chunk.

**Files changed:** `src/core/Loaders/useGLTF/useGLTF.tsx`, `src/core/Loaders/useGLTF/useGLTF.docs.mdx`,
`test/browser/useGLTF.test.tsx` (new)

#### `Svg` keeps a user's `renderOrder` (#2137)

`Svg` numbers its fill and stroke meshes `0, 1, 2, ...` so overlapping paths draw in document order,
and that numbering overwrote any `renderOrder` the user gave, on `Svg` or in `fillMeshProps` /
`strokeMeshProps`. The numbering now starts from that value: `<Svg renderOrder={10}>` gives
`10, 11, 12, ...`, and `strokeMeshProps={{ renderOrder: 100 }}` lifts every stroke above the fills.
Without a `renderOrder` the output is unchanged.

**Files changed:** `src/core/Helpers/Svg/Svg.tsx`, `test/browser/Svg.test.tsx` (new)

#### `TransformControls` shows its gizmo again

Since three r169 `TransformControls` is no longer a scene object: the gizmo is the object returned
by `controls.getHelper()`. v11 moved from three-stdlib's controls to three's own and only mounted
the controls, so nothing was drawn and there were no handles to drag. The helper is now part of
the scene.

**Files changed:** `src/core/Gizmos/TransformControls/TransformControls.tsx`,
`test/browser/TransformControls.test.tsx`

#### `TransformControls` passes `minX`/`maxX`/... and the plane toggles to the controls (#2337)

three's `TransformControls` clamps a translated object to `minX`/`maxX`/`minY`/`maxY`/`minZ`/`maxZ`
and hides plane handles with `showXY`/`showYZ`/`showXZ`/`showXYZE`/`showE`, but drei spread those
props onto the group it wraps the children in, so they had no effect. They now go to the controls
and are typed (`@types/three` spells one of them `minx`).

**Files changed:** `src/core/Gizmos/TransformControls/TransformControls.tsx`,
`test/browser/TransformControls.test.tsx` (new)

#### `SpriteAnimator` loads image-only sprite sheets again (#2251)

`<SpriteAnimator textureImageURL="sheet.png" numberOfFrames={8} />` rendered nothing: the component
loaded only when `textureDataURL` was set as well, although `useSpriteLoader` splits a sheet without
JSON into `numberOfFrames`. It now loads whenever `textureImageURL` is set, and an `Image only` story
shows it.

**Files changed:** `src/core/Helpers/SpriteAnimator/SpriteAnimator.tsx`,
`src/core/Helpers/SpriteAnimator/SpriteAnimator.stories.tsx`, `test/browser/SpriteAnimator.test.tsx` (new)

#### `GizmoHelper` orbits the controls target, not the world origin (#2374)

Clicking a gizmo axis measured the camera's distance to a module-level `Vector3` that was never
assigned, so with the target (controls target or `onTarget`) off the origin the camera landed at
its distance from `(0, 0, 0)` and drifted further with every click. The tween now keeps the
camera's distance to the focus point. `GizmoHelper` without default controls also no longer throws
every frame of a tween (`state.controls` is `null` then).

**Files changed:** `src/core/Gizmos/gizmo/GizmoHelper.tsx`, `test/browser/GizmoHelper.test.tsx` (new),
`vite.config.mts`

#### `Html transform` stays on its projected position at odd canvas sizes (#2783)

With an odd canvas width or height, a transformed `Html` was painted tens of pixels away from its
object. The outer translate and the wrapper's perspective origin were rounded separately, and the
half-pixel gap between them is magnified by the perspective. Both now derive from the wrapper size,
and the transformed divs use `transform-origin: 0 0`, which also removes the half-pixel origin
Safari rounds at DPR 1 (#720). `pixelPerfect` no longer applies in transform mode; it still snaps
the non-transform position.

**Files changed:** `src/core/UI/Html/Html.tsx`, `test/browser/Html.test.tsx`

#### `Outlines` `screenspace` is no longer inverted (#2072)

#2048 changed the `screenspace` uniform from `float` to `bool` and rewrote `screenspace == 0.0` as
`screenspace`, which swapped the two branches. Since then the default treated `thickness` as pixels
(the default `0.05` drew nothing), and `screenspace` treated it as world units (`thickness={4}`
wrapped the mesh in a hull four units thick). The branches are back the right way round:
`screenspace` thickness is in drawing-buffer pixels at any distance, the default is in world units.

**Files changed:** `src/experimental/Effects/Outlines/Outlines.tsx`, `docs/abstractions/outlines.mdx`,
`test/browser/Outlines.test.tsx` (new), `vite.config.mts`

#### `MeshTransmissionMaterial` no longer bundles a second copy of three's nodes (#2905)

The WebGPU `MeshTransmissionMaterial` imported `PhysicalLightingModel` from
`three/src/nodes/functions/PhysicalLightingModel.js`. three lists `./src/nodes/**/*` as having
side effects, so bundlers kept that copy of the node code next to `three/webgpu`, even in apps that
never use the material. It now imports the same class from `three/webgpu`. In a minimal Vite build
next to `three/webgpu`, the deep import added 410 KB (86 KB gzip); the `three/webgpu` import adds
nothing.

**Files changed:** `src/webgpu/Materials/MeshTransmissionMaterial/MeshTransmissionMaterial.tsx`

#### `FaceLandmarker` no longer hangs the page under StrictMode (#2873)

The FaceControls example made the page unresponsive as soon as it loaded.
`FaceLandmarker` closed its MediaPipe instance in an effect cleanup. React's
StrictMode runs that cleanup and then the effect again on the same component,
so the tree kept using a closed landmarker, and `detectForVideo` on it never
returns. The close now waits a tick and is cancelled if the effect runs again
for the same instance. Real unmounts and option changes still close it.

`useVideoFrame` (used by `VideoTexture` and `WebcamVideoTexture` for
`onVideoFrame`) also did not store the handle of its first
`requestVideoFrameCallback`. A cleanup before the first frame, which StrictMode
always causes, cancelled nothing and left a second callback loop running, so
`onVideoFrame` ran twice per frame.

**Files changed:** `src/external/Helpers/FaceLandmarker/FaceLandmarker.tsx`,
`src/core/Textures/VideoTexture/VideoTexture.tsx`

#### `GizmoHelper` lands the camera exactly on the clicked axis (#2763)

The tween stopped once the camera was within 0.01 rad of the target, which
left it slightly off the requested axis. For the top and bottom views that
offset sits on the orbit pole, where `OrbitControls` derives its azimuth from
the camera position, so the view ended up rotated by an amount that depended
on where the camera started. Measured on the example over 8 starting
positions, the −Y view's azimuth varied by up to 88.6°. The last frame now
snaps onto the target rotation and goes through the same update path as the
animation frames, which also adds the missing `invalidate()` for
`frameloop="demand"`.

**Files changed:** `src/core/Gizmos/gizmo/GizmoHelper.tsx`

#### Defer Html root teardown outside React commits (#2867)

Html now defers its DOM root unmount until React has finished committing. Effect
replay cancels a pending teardown and retains the existing root. Browser regressions
cover cleanup with and without StrictMode, label remounts, portal moves, and transform
changes with both renderer classes. WebGPURenderer uses its WebGL backend in these tests.
They run as the `browser` project in `vite.config.mts`, next to the stories (`yarn test:stories`).

**Files changed:** `src/core/UI/Html/Html.tsx`, `test/browser/Html.test.tsx`, `vite.config.mts`

#### `Environment` loads gainmap files on WebGPU (#2842)

`<Environment files="*.jpg">` (and `.jpeg`/`.webp`) threw
`TypeError: renderer.readRenderTargetPixels is not a function` on WebGPU. The
root `@monogrid/gainmap-js` entry only ships WebGL loaders, which read the
decoded gain map back with the synchronous `readRenderTargetPixels`; the WebGPU
renderer only has `readRenderTargetPixelsAsync`. Since 3.2.0 the package also
ships WebGPU loaders at `@monogrid/gainmap-js/webgpu`, with the same API.

`useEnvironment` now takes `GainMapLoader` and `HDRJPGLoader` from
`#drei-platform`, so the root, `/core`, `/webgpu` and `/native` entries (all
built with the WebGPU aliases) get the WebGPU loaders, and only `/legacy` keeps
the WebGL ones. The minimum `@monogrid/gainmap-js` is now 3.2.0. Both built
entries were rendered in a real `<Canvas>` (WebGL and WebGPU) with the Gainmap
story's file. The Gainmap story keeps running on both Storybook builds, so the
default (WebGPU) build covers the WebGPU loaders. The gainmap package stays
external, so the root `dist/index.mjs` only changes its import specifier:
515,156 → 515,163 bytes (125,882 → 125,884 gzip).

**Files changed:** `src/core/Staging/useEnvironment/useEnvironment.tsx`,
`src/utils/drei-platform.ts`, `src/utils/drei-platform-webgpu.ts`,
`package.json`, `yarn.lock`

#### `Line` disposes what it replaces, and keeps its material across `points` changes (#2897, #2771)

The WebGPU `Line` never disposed its geometry or material and left them to the garbage collector.
On three 0.185 and 0.186 the renderer holds rendered geometries and their uploaded attributes until
`dispose()`, so every `points` change and every unmount leaked (#2897). The legacy `Line` disposed
both in one effect keyed on both, so a `points` change, which builds a new geometry, also disposed
the material that was still in use and forced a shader recompile on every update (#2771).

Both now dispose each object in its own effect: a `points` change disposes only the replaced
geometry, the material is disposed when it is replaced or on unmount, and the last geometry on
unmount.

**Files changed:** `src/legacy/Geometry/Line/Line.tsx`, `src/webgpu/Geometry/Line/Line.tsx`

#### `Preload` now actually preloads on WebGPU (#2809)

`Preload` called `gl.compile(scene, camera)` and assumed it was synchronous. On
`WebGLRenderer` it is, but on the WebGPU `Renderer` `compile` is a getter that
returns `compileAsync`, so the call handed back a promise nobody awaited and
nothing was precompiled. Worse, the WebGPU renderer skips drawing any object
whose pipeline is still compiling, so a fire-and-forget compile would make
objects pop in one at a time.

`Preload` now inspects what `renderer.compile()` returns: a synchronous result
(WebGL) keeps the old behaviour, a promise (WebGPU) makes the component suspend
via `suspend-react` until every pipeline is ready, so the first frame that
reaches the screen is fully compiled on both renderers. Wrap it in a
`<Suspense>` boundary as you would any other loader. It also reads
`state.renderer` instead of the deprecated `state.gl`, and keeps the
`#drei-platform` `CubeRenderTarget` handling from #2764. Added a story.

**Files changed:** `src/core/Loaders/Preload/Preload.tsx`,
`src/core/Loaders/Preload/Preload.stories.tsx`

#### `<Point>` hits report the right point and distance

`PositionPoint.raycast` found the closest point on the ray in the parent's
space but mapped it to world space with the point's own matrix, so the point's
position was added twice: a `<Point>` at (1, 2, 3) hit by a ray from (1, 2, 10)
reported `e.point` (2, 4, 6) and `e.distance` 4.58 instead of (1, 2, 3) and 7.
r3f orders hits by distance, so with overlapping points an event could go to
the wrong one. It now maps through the parent's matrix, scales the threshold
by the parent as `THREE.Points` does, and skips the first undrawn point
(`>=` instead of `>` against the draw count). Fixed in both implementations.

**Files changed:** `src/legacy/Geometry/Points/Points.tsx`,
`src/legacy/Geometry/Points/Points.test.ts` (new),
`src/webgpu/Geometry/Points/Points.tsx`, `src/webgpu/Geometry/Points/Points.test.ts`

#### `Points` colours are RGB with `stride={2}` on WebGL

`PointsBuffer` on WebGL gave the `color` attribute an item size of `stride`, so
with `stride={2}` each colour was read as two components and the colours came
out wrong. Colours are now always RGB, as on WebGPU. The explicit `count` on
the colour and size attributes is gone too; the size one divided by `stride`
although sizes hold one value per point.

**Files changed:** `src/legacy/Geometry/Points/Points.tsx`

### Fixes

#### Offscreen passes keep the caller's render target; finite and on-demand captures display (#2876, #2884)

- `useDepthBuffer`, `ContactShadows`, `MeshTransmissionMaterial`, `AccumulativeShadows`,
  `MeshReflectorMaterial`, `Caustics`, `MeshPortalMaterial` and `RenderTexture` (legacy and WebGPU
  where both exist) no longer end their offscreen passes with `setRenderTarget(null)`. Inside a
  `View`, `RenderTexture`, `Hud`, cube camera face or effect pass, the rest of the frame now goes
  to the target, cube face and mip level that were bound, not the canvas. Scene and renderer state
  they change is put back even when a pass throws.
- `ContactShadows` keeps the visibility it had instead of forcing `visible = true` after each
  capture, and on WebGPU no longer leaves the renderer's clear colour white.
- `RenderTexture` and `RenderCubeTexture` with `frames={1}` (or any finite `frames`) or under
  `frameloop="demand"` show their latest capture. They used to display the other buffer of a
  ping-pong pair, so the only capture of `frames={1}` was never shown and demand mode showed the
  capture one invalidation late. A finite `frames` no longer restarts when the component
  re-renders. `RenderTexture` now renders into the texture it attaches (one target, no ping-pong);
  its ref is that texture. `RenderCubeTexture`'s `fbo` is the buffer on display.

Supersedes #2883, #2886, #2887, #2888, #2890, #2891 and #2892 by @gakialter.

**Files changed:** `src/utils/renderState.ts` (new), the components above, the
`MeshTransmissionMaterial` and WebGPU `BlurPass` docs, render-state stories for `RenderTexture`,
`RenderCubeTexture` (new) and `Caustics` with `.storybook/renderStateProbe.tsx` (new)

#### `PerspectiveCamera` / `OrthographicCamera`: `frames` survives re-renders; film-into-texture stories

The frame counter for the film-into-texture path was a `let` in the component
body, so every React re-render reset it to 0. `frames={1}` filmed again on each
re-render of the camera (57 times in 6 s under a 100 ms re-render, measured on
both renderers) instead of once. It is now a ref, as in `CubeCamera`.

Both cameras also get a "Filming into texture" story, which the path never had.
Found and written by @Karine91 in #2832, which fixed #2823 a week before #2837
and was missed in review.

**Files changed:** `src/core/Cameras/PerspectiveCamera/PerspectiveCamera.tsx`,
`src/core/Cameras/OrthographicCamera/OrthographicCamera.tsx`,
`src/core/Cameras/PerspectiveCamera/PerspectiveCamera.stories.tsx`,
`src/core/Cameras/OrthographicCamera/OrthographicCamera.stories.tsx`

#### `withUniforms` materials survive `clone()` and `copy()`

`material.clone()` on any WebGPU material built with `withUniforms` did not throw
and did copy the uniform values, but `NodeMaterial.copy()` assigns node properties
by reference, so the clone rendered with the original's shader graph and therefore
the original's uniform nodes. Writes to the clone's uniforms went to nodes nothing
read; writes to the original moved both meshes (#2828). `copy()` now keeps the
graphs the instance's constructor built and copies the values across. Graphs
assigned after construction are still shared, as three shares them.

Added `src/utils/withUniforms.test.ts`, covering the helper and the eight
`withUniforms` classes the `/webgpu` entry exports. It is not wired into
`yarn test` yet; run it with a node vitest config that maps the tsconfig aliases.

**Files changed:** `src/utils/withUniforms.ts`, `src/utils/withUniforms.test.ts`

#### Fix WebGPU node material constructors

Fixed constructor crashes by exposing custom uniforms through `withUniforms`
without overriding Three's built-in properties (#2765, #2813). R3F props update
the instance's shader uniforms. Use separate material instances for independent uniforms.

Also fixed portal blur mask generation and cleanup.

**Files changed:** `src/utils/withUniforms.ts`, `src/webgpu/Materials`,
`src/webgpu/Effects`, `src/webgpu/Staging`, `src/webgpu/index.ts`

### Features

#### `MeshDiscardMaterial` now has a WebGPU implementation

`src/webgpu/Materials/DiscardMaterial` already held the TSL material — a
`MeshBasicNodeMaterial` whose `fragmentNode` calls `Discard()` — but only as a
process-wide singleton that `MeshTransmissionMaterial` and `AccumulativeShadows`
swap onto a mesh for the duration of an FBO pass. There was no JSX wrapper, and
nothing named `MeshDiscardMaterial` was exported from `/webgpu` at all;
importing the legacy one into a WebGPU app hands `WebGPURenderer` a GLSL
`ShaderMaterial`.

Added `<MeshDiscardMaterial />` for the WebGPU entry. To give each element its
own material without duplicating the TSL, `DiscardMaterial.tsx` now exports the
constructible `DiscardNodeMaterial` class and the existing `DiscardMaterial`
export is an instance of it — unchanged in type and behaviour for its current
callers.

The prop surface is `meshBasicMaterial` rather than legacy's `shaderMaterial`,
because that is what the underlying material actually is; the props that do
anything (`side`, `transparent`, `opacity`, `depthWrite`, `colorWrite`, …) are
common to both. Ref behaviour matches: a `ForwardRefComponent` handing back the
material instance.

`src/native/index.ts` is generated from the built `/webgpu` declarations and
still predates this export, so `MeshDiscardMaterial` is not yet re-exported for
React Native — `yarn generate:native` will pick it up.

**Files changed:**
`src/webgpu/Materials/MeshDiscardMaterial/MeshDiscardMaterial.tsx`,
`src/webgpu/Materials/MeshDiscardMaterial/MeshDiscardMaterial.stories.tsx`,
`src/webgpu/Materials/MeshDiscardMaterial/index.ts`,
`src/webgpu/Materials/DiscardMaterial/DiscardMaterial.tsx`,
`src/webgpu/Materials/index.ts`

Tracked in #2660.

### Bug Fixes

#### `Html` no longer shadows the renderer in its frame loop

`Html`'s `useFrame` callback named its state argument `gl`, hiding the renderer
destructured from `useThree()` in the same component. The blending-occlusion
branch then read `gl.camera.position`, which only worked because `gl` there was
the r3f root state, not the renderer (#2819). The callback no longer takes the
argument and the occluder mesh looks at the already-in-scope scene `camera`.
While there, the component now reads `renderer.domElement` instead of the
deprecated `gl`, which warned on every render under r3f v10. Added a story that
mounts blending occlusion with the default plane occluder behind a sphere, so the
branch is rendered by the headless story run.

**Files changed:** `src/core/UI/Html/Html.tsx`, `src/core/UI/Html/HTML.stories.tsx`

#### `PerspectiveCamera` / `OrthographicCamera`: restore the previous render target and drop `state.gl`

The film-into-texture path (children as a function) rendered through the deprecated
`state.gl`, which warns on every access under r3f v10, and finished with
`setRenderTarget(null)` -- resetting to the canvas regardless of what was bound
before. Inside `View`, `RenderTexture`, `Hud` or a post-processing pipeline that
dropped the caller's target on both renderers. The pass now uses `state.renderer`,
saves `getRenderTarget()` before rendering and restores it afterwards, matching
`RenderTexture`. No init guard was added: r3f v10 awaits `renderer.init()` in
`configure()` before mounting the React tree, so `useFrame` cannot run against an
uninitialised WebGPU backend (#2823).

**Files changed:** `src/core/Cameras/PerspectiveCamera/PerspectiveCamera.tsx`,
`src/core/Cameras/OrthographicCamera/OrthographicCamera.tsx`

#### Fix WebGPU node material constructors

Fixed constructor crashes by exposing custom uniforms through `withUniforms`
without overriding Three's built-in properties (#2765, #2813). R3F props update
the instance's shader uniforms. Use separate material instances for independent uniforms.

Also fixed portal blur mask generation and cleanup.

**Files changed:** `src/utils/withUniforms.ts`, `src/webgpu/Materials`,
`src/webgpu/Effects`, `src/webgpu/Staging`, `src/webgpu/index.ts`

#### WebGPU `Wireframe`: barycentric buffer sized before de-indexing, and `simplify` did nothing

`setBarycentricCoordinates` read `position.count` from the geometry it was
given, then called `toNonIndexed()` - which expands the position attribute
(585 to 3072 vertices on a default `TorusKnotGeometry`) - and sized the
`barycentric` attribute from the stale number. WGSL answers an out-of-range
vertex fetch with zeros, so every indexed geometry lost most of its edges with
no error (#2814). The count is now read after the conversion.

The `simplify` prop was declared, documented and listed as an effect dependency
but never read (#2815). It now does what the legacy component does: the third
corner of each triangle gets `z = 1`, which hides the edge shared by the two
triangles of a quad. The corner order alternates per triangle exactly as in
legacy, so the same edge (the diagonal) is removed. The helper takes it as a
second argument: `setBarycentricCoordinates(geometry, simplify = false)`.

Also fixed `<Wireframe geometry={...}>` with an indexed geometry passed
directly rather than as a ref: the de-indexed geometry the helper returned was
discarded and the original - which has no `barycentric` attribute - was drawn.
The component now always draws the returned geometry and disposes it on
cleanup when the conversion created it.

`WireframeMaterial.test.ts` now asserts the attribute sizing and the `simplify`
layout. There is no unit vitest project yet (only `storybook`), so it runs
with `npx vitest run <file> --environment node` and is not part of `yarn test`.

**Files changed:** `src/webgpu/Materials/WireframeMaterial/WireframeMaterial.tsx`,
`src/webgpu/Materials/WireframeMaterial/WireframeMaterial.test.ts`,
`src/webgpu/Geometry/Wireframe/Wireframe.tsx`

#### `BakeShadows` was a silent no-op on WebGPU

`src/webgpu/Staging/BakeShadows/BakeShadows.tsx` was byte-identical to the
WebGL implementation — copied wholesale in `a49d950b` so the `/webgpu` barrel
had something to export, never ported. It set `renderer.shadowMap.autoUpdate`
and `.needsUpdate`, but `WebGPURenderer.shadowMap` is a plain config object
(`{ enabled, transmitted, type }`, `three/src/renderers/common/Renderer.js`)
with no update flags. Nothing threw and shadows kept re-rendering every frame,
which is the one thing the component exists to prevent.

WebGPU moved shadow-update control onto the light: `ShadowNode.updateBefore()`
reads `shadow.needsUpdate || shadow.autoUpdate` and clears `needsUpdate` itself
once the map has been drawn. The port now traverses the scene for
shadow-casting lights and sets `shadow.autoUpdate = false`,
`shadow.needsUpdate = true` — which buys exactly one more shadow render, no
frame counting needed. Prior flags are recorded per light and restored on
unmount rather than blindly set to `true`. The scan runs per frame so lights
that mount later (a suspended GLTF, a conditional light) are picked up; each
shadow is only touched the first time it is seen, so a frozen light is never
re-armed. Dropped the deprecated `state.gl` access — the renderer is not needed
at all now.

Added `BakeShadows.stories.tsx`: a box orbiting over a receiving plane, pinned
to WebGPU with `limitedTo="webgpu"` and tagged `webgpuOnly`. The component
renders nothing, so a shadow that should be moving is the only way to see
whether it works.

Dropped the now-stale `BakeShadows` entry from `component-overrides.json`,
which pinned it to `todo` on the grounds that it was a copy rather than a port.
`component-status.json` / `component-status.generated.ts` need regenerating
(`yarn audit:components`) to pick up the new story and the dropped override.

**Files changed:** `src/webgpu/Staging/BakeShadows/BakeShadows.tsx`,
`src/webgpu/Staging/BakeShadows/BakeShadows.stories.tsx`,
`src/webgpu/Staging/BakeShadows/BakeShadows.test.ts`,
`component-overrides.json`

Fixes #2665.

#### WebGPU `BlurPass` is a real TSL pass

`src/webgpu/Materials/BlurPass/BlurPass.tsx` was still the WebGL implementation —
its first line said so. It imported `WebGLRenderTarget` and `WebGLRenderer` from
`#three` and pulled in the legacy GLSL `ConvolutionMaterial`, so it could not be
exported from the `/webgpu` barrel without breaking the entry point the way #2764
did. The export sat commented out.

Converted:

- `WebGLRenderTarget` → `RenderTarget` from `three/webgpu`. `three/webgpu`
  exports no `WebGLRenderer` at all, so `render()` now takes the common
  `Renderer` base that `WebGPURenderer` extends.
- The hand-rolled `Scene` + `Camera` + fullscreen-triangle `Mesh` is now a
  `QuadMesh`, three's own post-processing helper, driven with
  `quad.render(renderer)`.
- Drives the TSL `ConvolutionMaterial` next door instead of the legacy GLSL one.
  The GLSL `USE_DEPTH` define becomes the material's `useDepth` uniform, and the
  `uniforms.*.value` writes become the material's typed accessors.
- Added `setSize()` and `dispose()`.

While wiring it up: the TSL `ConvolutionMaterial` declared a
`depthToBlurRatioBias` uniform and then hard-coded `0.25` in its place, so the
prop `BlurPass` forwards was inert. The uniform is now actually read. Its default
is `0.25`, so nothing changes for existing callers.

The WebGPU `MeshReflectorMaterial` does not consume `BlurPass` — it blurs through
TSL's `reflector()` node — so nothing downstream changed shape. The only consumer
of any `BlurPass` is the legacy `MeshReflectorMaterial`, which uses the legacy one
and was not touched.

Barrel export in `src/webgpu/Materials/index.ts` is uncommented. `yarn build` and
`yarn test:bundles` pass; the `/webgpu` entry now exports `BlurPass` and contains
no `WebGLRenderer` reference.

Added `BlurPass.stories.tsx` (`webgpuOnly`, `limitedTo="webgpu"`): an offscreen
scene of primitives rendered to a target, shown beside the same target after the
blur.

Dropped the `BlurPass` entry from `component-overrides.json`. It pinned the
component to `todo` with a reason describing the pre-conversion state, which
would have outlived the conversion; the derived status now stands on its own.
`component-status.json` is regenerated centrally and is not touched here.

**Files changed:** `src/webgpu/Materials/BlurPass/BlurPass.tsx`,
`src/webgpu/Materials/BlurPass/BlurPass.stories.tsx`,
`src/webgpu/Materials/ConvolutionMaterial/ConvolutionMaterial.tsx`,
`src/webgpu/Materials/index.ts`, `component-overrides.json`

Closes #2811.

#### Legacy `ConvolutionMaterial` ignored `depthToBlurRatioBias`

The WebGL `ConvolutionMaterial` created a `depthToBlurRatioBias` uniform,
declared it in the fragment shader, and then never read it: the depth clamp
used a literal `0.25` instead. `BlurPass` forwards the prop into that uniform
every frame, so setting `depthToBlurRatioBias` on the legacy
`MeshReflectorMaterial` reached the GPU and did nothing.

The GLSL now reads the uniform. Its default is `0.25`, so anyone leaving the
prop alone sees no change.

This is the legacy half of the fix that #2811 applied to the TSL port, which had
inherited the same bug faithfully. Before this, the two renderers only agreed at
the default; the WebGPU material honoured a non-default bias and the WebGL one
silently did not. They now agree at any value.

`MeshReflectorMaterialClass` has its own `depthToBlurRatioBias` uniform for the
reflector shader itself and was already reading it; it is untouched.

**Files changed:** `src/legacy/Materials/ConvolutionMaterial/ConvolutionMaterial.tsx`

Fixes #2816.

### Internal

#### The examples app is typechecked, and CI runs it

`examples/` had never been typechecked. Its `tsconfig` was there, but nothing
ran it, and the demos had drifted from the v11 API in ways that only a type
checker would catch: `Edges` given a material child and a `visible` prop it
no longer takes, `CubeTexture` rendered without the `files`/`path` it
requires, `SpriteAnimator` handed `fps="18"`, `Html` a `maxWidth` prop that
does not exist, `Example` an `onPointerDown` typed as a DOM mouse event, and
`FaceControls` still written against the pre-v11 API (`autostart`, `webcam`,
`webcamVideoTextureSrc`, `onVideoFrame`, `controls.detect`). The demos are
documentation of how to use v11, so each of those was a bug, not noise.
`FaceControls` was rewritten to the `manualDetect` + `manualUpdate` pattern
its stories use; the rest were corrected in place.

Two of the errors were the checker disagreeing with itself. `examples/` had its
own `@types/react`, so drei's files (resolved from the root) and the demos
(resolved from `examples/`) saw two structurally identical but unrelated
`Ref` types and could not pass one to the other. It also resolved a newer
`typescript` than root, which judged two `@ts-expect-error` directives in
`core/UI/Select` stale that root's compiler still needs. Neither was fixable
with `paths` (tried; worse). Both are fixed by removing the duplicates:
`examples/` no longer declares `@types/react`, `@types/react-dom` or
`typescript`, so it inherits root's through normal module resolution, and
`typecheck` runs root's compiler explicitly. `noUnusedLocals` and
`noUnusedParameters` were dropped from the examples tsconfig for the same
reason the earlier `noImplicitAny` alignment happened: they were only ever
firing inside `../src`, on files root considers fine.

`yarn test` now includes `test:examples`, and the `lint` CI job installs
`examples/` and runs it.

**Files changed:** `examples/package.json`, `examples/tsconfig.json`,
`examples/yarn.lock`, `examples/src/demos/**`, `package.json`,
`.github/workflows/release.yml`

Fixes #2808.

#### "Agnostic" was an assumption about a directory, and four components broke it

110 of 143 components are classified `agnostic` — they live in `core/`,
`external/` or `experimental/`, so they are assumed to work on both renderers.
Nothing had ever checked that. Four of them are WebGL-only, and all four ship
from the **root** entry, the one that claims to work everywhere.

`core/Helpers/PointMaterial` patches `PointsMaterial`'s fragment GLSL through
`onBeforeCompile`, which `NodeMaterial` never calls — so on WebGPU points render
as hard squares instead of antialiased circles, with no error. It also reads
`renderer.capabilities`, which the WebGPU `Renderer` does not have at all; that
would throw, except the callback never fires.

`Outlines` is broken on WebGPU through **both** entries: the root entry exports
`experimental/Effects/Outlines`, a GLSL `ShaderMaterial`, while `/webgpu`
exports the TSL version that throws on every construction (#2813).

`external/Geometry/Splat` types `THREE.WebGLRenderer` into its public surface and
is raw GLSL. `core/Loaders/Preload` calls `gl.compile()`, a getter aliasing
`compileAsync` on WebGPU (#2809).

`--check` now fails on `agnosticButNot`: a component classified `agnostic` whose
`core`/`external`/`experimental` source contains GLSL, `onBeforeCompile`,
`ShaderMaterial`, or a renderer member `three/webgpu` lacks. GLSL detection was
widened to catch a raw shader body in a template literal, which is how the
`experimental/Outlines` case had stayed invisible.

The check finds three of the four. `Preload` is the limit of it — `compile`
exists on both renderers and only the semantics differ, which grep cannot see.
The other 106 agnostic components have not been read one by one for that class.

**Files changed:** `scripts/audit-components.js`, `component-overrides.json`,
`component-status.json`, `component-status.generated.ts`

Tracked in #2818.

#### The dashboard could not see five components, and counted two twice

`examples/src/demos/componentRegistry.tsx` listed `MeshPortalMaterial` and
`MeshTransmissionMaterial` twice each — the second copy of each had no demo, and
the two `MeshTransmissionMaterial` entries shared a `path`, so one was an
unreachable route. It also omitted `HtmlMaterial`, `ShadowAlpha`, `Shapes`,
`useDepthBuffer` and `useVariants`, all exported public API. The dashboard
therefore rendered 140 rows and printed every statistic over 140 while the
library has 143.

Nothing caught it. The `unknown` banner warns about registry entries the audit
does not recognise — a set that is empty — and never about audited components
the registry has dropped, which is the direction that actually drifts, because
the audit is generated and the registry is written by hand.
`audit-components.js --check` now fails on a missing entry, a duplicate entry,
and an entry with no audit record.

Two WebGPU stat cards were replaced. **"WebGPU implemented 27/27"** counted over
components whose `rendererSupport` is `dual` — and a component is only `dual`
_because_ it has a WebGPU implementation, so that card could only ever read
100%. It also silently dropped `Outlines` and `HtmlMaterial`, which have WebGPU
implementations but no legacy twin. It now counts every component with a
`src/webgpu/` file: **29**.

**"WebGPU with a story 3/27"** used `webgpuStory`, meaning a story co-located in
`src/webgpu/`. But **17** components are genuinely rendered under WebGPU, most
through a legacy story's `PlatformSwitch` branch, and `webgpuExercised` already
held that number. This is the second time the two were conflated, in opposite
directions: the card started on the aggregate `story` flag and reported 20, was
corrected to the co-located count and reported 3. Both are now shown, and the
per-row badge distinguishes them — green for a component's own story, amber for
one rendered through another tree's.

**Files changed:** `scripts/audit-components.js`,
`examples/src/demos/componentRegistry.tsx`,
`examples/src/catalog/ComponentCatalog.tsx`, `component-status.json`,
`component-status.generated.ts`

#### The audit can now tell a copy from a port

A file under `src/webgpu/` identical to its legacy twin once comments are
stripped is a copy, not a port. That is worse than a missing component: it reads
as implemented, ships from the `/webgpu` entry, and silently does nothing when
the API it calls does not exist on `WebGPURenderer`. `BakeShadows` sat that way
since #2599, calling `renderer.shadowMap.autoUpdate` — which
`WebGPURenderer.shadowMap` does not have.

`--check` now fails when such a component is classified anything other than
`todo` or `wont-port`, so it has to be ported or acknowledged in
`component-overrides.json`. The new `webgpuIsCopy` field appears in the summary
and on the dashboard. Two components match today, `BakeShadows` and `BlurPass`,
both already classified `todo`.

**Files changed:** `scripts/audit-components.js`, `component-status.json`,
`component-status.generated.ts`, `examples/src/catalog/ComponentCatalog.tsx`

Tracked in #2665, #2811.

#### Three files claimed a conversion state they did not have

`src/webgpu/Staging/BakeShadows/BakeShadows.tsx` and
`src/webgpu/Textures/GradientTexture/GradientTexture.tsx` both opened with
`//* TODO: Convert GLSL shaders to TSL for WebGPU`, copy-pasted from a template.
Neither file contains a shader of any kind — `BakeShadows` is thirteen lines
toggling `shadowMap.autoUpdate`, `GradientTexture` paints a 2D canvas. The
banner made two finished components read as unported in every triage pass.
Removed from both; `BlurPass` kept it, where it was accurate at the time — it
has since been converted, see _WebGPU `BlurPass` is a real TSL pass_ above.

Deleted `src/webgpu/Staging/SoftShadows/SoftShadows.stub.tsx`. It threw
"It uses ShaderChunk to inject PCSS shaders which is WebGL-only", but nothing
imported it and the claim was no longer true: `index.ts` exports
`SoftShadows.tsx`, which drives `PCSSShadowNode.ts` — 162 lines of TSL. Its own
comment said the stub would be replaced when the component was converted; the
conversion happened and the stub stayed, reading as a won't-port marker for a
component that had been ported.

**Files changed:** `src/webgpu/Staging/BakeShadows/BakeShadows.tsx`,
`src/webgpu/Textures/GradientTexture/GradientTexture.tsx`,
`src/webgpu/Staging/SoftShadows/SoftShadows.stub.tsx`

Tracked in #2664, #2665.

#### The component audit was under-reporting, and `done` was misleading

`scripts/audit-components.js` discovered components only by the
Component-as-a-Folder convention (`<Name>/<Name>.tsx`), so four root-exported
public components were invisible to it: `PivotControls` (implementation lives in
`index.tsx`) and `GizmoHelper` / `GizmoViewport` / `GizmoViewcube` (three
components sharing a lowercase `gizmo/` folder). The real count is **143**, not 139. Discovery now understands all three layouts; new components should still use
the convention.

Renamed the `done` classification to `implemented`. It is derived purely from
"a file exists under `src/webgpu/`" and never meant the component works — while
it was called `done`, seven `done` components had open bug reports and none of
them had a story.

Removed `## Progress: ~90%` from the migration guide. It said `~90%` for six
months while the number of WebGPU components with a story was two. Progress now
points at the generated status and the GitHub milestones. Also corrected the
claim that "every component now has stories and regression tests".

Deleted `MeshTransmissionMaterial copy.tsx` — 226 lines, unreferenced, and
divergent from the real 975-line implementation.

**Files changed:** `scripts/audit-components.js`, `component-status.json`,
`CLAUDE.md`, `devDocs/MIGRATION_V10_TO_V11.md`,
`src/webgpu/Materials/MeshTransmissionMaterial/MeshTransmissionMaterial copy.tsx`

Tracked in #2806.

#### The component dashboards can no longer drift

Four hand-maintained files claimed to describe conversion state and disagreed
with each other and with the filesystem. The examples dashboard had `tests`
wrong on **55 of 140** entries and `webgpuStatus` wrong on **19 of 33** — it
reported `AccumulativeShadows`, `BakeShadows`, `BlurPass`, `Caustics` and 15
others as having no WebGPU implementation while the files were on disk.

`scripts/audit-components.js` now also emits `component-status.generated.ts`,
and the dashboard reads it. The registry keeps only what a human has to write —
identity, prose, and which demo to render. **799 lines of hand-typed status were
deleted from it**, and `yarn test:components` fails if the generated file goes
stale.

Deleted outright as dead code: `.storybook/componentRegistry.tsx` (2,031 lines),
`.storybook/catalog/ComponentCatalog.tsx` (427) and
`.storybook/components/ExampleCard.tsx` (116). Nothing imported them, they were
not in the TypeScript program, and they imported `../demos/componentRegistry` —
a path that does not exist.

Columns that cannot be derived (`structure`, `imports`, `types`) were removed
rather than guessed. Added a `WebGPU story` column, because the aggregate
`story` flag is true for a story in _any_ tree and so reported 20 of 29 WebGPU
components as covered when the real number is **2**. An entry the audit does not
recognise now renders a visible warning instead of a confident zero.

**Files changed:** `scripts/audit-components.js`, `component-status.generated.ts`,
`component-status.json`, `examples/src/demos/componentRegistry.tsx`,
`examples/src/catalog/ComponentCatalog.tsx`,
`examples/src/components/ExampleCard.tsx`, `.prettierignore`,
`.storybook/componentRegistry.tsx`, `.storybook/catalog/ComponentCatalog.tsx`,
`.storybook/components/ExampleCard.tsx`

Tracked in #2806.

#### All 64 co-located test files assert nothing

`src/**/*.test.ts` looked like coverage. Every one of the 64 files is:

```ts
describe('Backdrop', () => {
  it('TODO: Add tests after Phase 2', () => {
    // Placeholder test - will implement after migration complete
  })
})
```

Zero `expect`, zero `assert`, zero `render` — in all 64. Wiring them into CI
as-is would have added 64 always-green tests, which is worse than not running
them.

The audit now distinguishes a test _file_ from a test that _asserts_:

```
  test files  55 / 143
  REAL tests   0 / 143   (the rest assert nothing)
```

The dashboard shows 🟡 for "file exists but asserts nothing" rather than the 🟢
it was showing for 55 components. This is the same "a file exists" mistake that
made `done` and the aggregate `story` flag misleading — third instance.

**Files changed:** `scripts/audit-components.js`, `component-status.generated.ts`,
`component-status.json`, `examples/src/catalog/ComponentCatalog.tsx`,
`examples/src/components/ExampleCard.tsx`,
`examples/src/demos/componentRegistry.tsx`

Tracked in #2802.

#### `.storybook` was declared in tsconfig but never typechecked

`include: ["./src", "./.storybook"]` looked right. TypeScript's wildcard
expansion skips entries beginning with a dot, so only the 6 `.storybook` files
reachable as imports from `src/` were in the program — 13 files on disk, 6
checked. That is how three files importing a non-existent path survived (removed
in #2806).

Globs are now explicit, and three real problems surfaced immediately:

- **`preview.tsx` declared `globalTypes` and `initialGlobals` twice.** A `backend`
  toolbar (webgl/webgpu, default webgl) arrived from master's #2593 during the
  master → v11-working merge, alongside v11's own `renderer` toolbar. Duplicate
  keys mean the last wins, so **`backend` never existed at runtime**. Nothing
  reads `globals.backend`; `context.globals.renderer` is used throughout the
  stories. The dead half is removed.
- `main.mts` imports `./favicon.ts` with an extension — allowed now via
  `allowImportingTsExtensions`, which is valid because `emitDeclarationOnly` is on.
- `theme.ts` tripped TS4082; annotated with `ThemeVars` explicitly.

Verified: `yarn test` passes, `yarn build-storybook` succeeds, and all **203
stories across 123 files** still render.

**Files changed:** `tsconfig.json`, `.storybook/preview.tsx`, `.storybook/theme.ts`

Tracked in #2807.

## 11.0.0-alpha.6

Published 2026-08-31.

### Dependencies & Stability

This is a stability-only pass: dependency updates and the fixes needed to build
against them. No component work.

#### Updated to three 0.185.1 and @react-three/fiber 10.0.0-alpha.4

R3F v10 raised its `three` peer floor to `>=0.185.0`, so drei's `>=0.182` made it
impossible to install alongside r3f alpha.4.

- `three` / `@types/three` -> `^0.185.1` / `^0.185.0`; peer `three: ">=0.185"`
- `@react-three/fiber` -> `10.0.0-alpha.4`
- `react` / `react-dom` peers -> `>=19.0 <19.3`, matching r3f v10's tested range
- `three-mesh-bvh` `^0.9.14`, `stats-gl` `^4.2.3`, `troika-three-text` `^0.52.5`

**Files changed:** `package.json`, `yarn.lock`

#### Fixed: `/webgpu` entry could not be built (#2764)

`@react-three/drei/webgpu` imported `WebGLCubeRenderTarget` from `three/webgpu`,
which does not export it — so the entry failed at build time and took dependent
projects down with it. three r183+ renamed the WebGPU cube target to
`CubeRenderTarget`. Three `core/` components also reached past the platform alias
and had to be routed through `#drei-platform`.

**Files changed:** `src/utils/drei-platform-webgpu.ts`,
`src/core/Staging/Environment/Environment.tsx`,
`src/core/Portal/RenderCubeTexture/RenderCubeTexture.tsx`,
`src/core/Loaders/Preload/Preload.tsx`

#### Removed: `Text` from the `/webgpu` entry

It depended on a vendored troika fork declared as a `file:` tarball, which could
never be published to npm. Upstream troika still ships no WebGPU build. The fork
has been removed entirely; text returns via
[@pmndrs/glyph](https://github.com/pmndrs/glyph), which covers both renderers.

This matches `11.0.0-alpha.5`, which also exported no `Text` from `/webgpu`, so
it is not a regression. **WebGL `Text` is unaffected** and is still exported from
`@react-three/drei/legacy`.

**Files changed:** `src/webgpu/UI/index.ts`, `src/webgpu/UI/Text/` (removed),
`lib/troika/` (removed), `package.json`, and five stories that referenced it

#### Type fixes for three 0.185 / r3f v10

The bump surfaced 198 type errors; all are resolved.

- `UniformNode` became generic over `<TNodeType, TValue>` (98 of them)
- `attribute()` and `varying()` need explicit node-type arguments, or their type
  parameter widens to `string` / `unknown` and every swizzle stops resolving
- `Loop()` no longer accepts a bare node — use a number or `{ start, end }`
- Added a renderer-agnostic `getMaxAnisotropy()` to `utils/generic`: WebGPU
  exposes it on the renderer, WebGL on `.capabilities`
- Fixed `HelperArgs<[]>` resolving to `never`, which made any zero-argument
  helper constructor reject every argument list. Pre-existing drei bug, surfaced
  by three-mesh-bvh 0.9.14

**Behavioural changes from upstream, worth knowing:** `ShapePath.toShapes()` lost
its `isCCW` parameter, and `FirstPersonControls.activeLook` no longer exists in
three at all.

**Files changed:** 28 files across `src/core`, `src/legacy`, `src/webgpu`,
`src/external`, `src/utils`

#### Fixed: the example app was uninstallable

`yarn examples:webgpu` failed with `Couldn't find the node_modules state file`.
`examples/package.json` still pointed `@react-three/fiber` at
`file:../lib/react-three-fiber-10.0.0-alpha.0.tgz`, a tarball deleted in #2606
("unbundle r3f now its on npm") — so `yarn --cwd examples install` could not
resolve and the app has been unusable since January.

- `@react-three/fiber` -> `10.0.0-alpha.4` from npm, matching the root package
- `three` -> `^0.185.1`, `@types/three` -> `^0.185.0`, likewise

Also fixed a dev-only `ReferenceError: __MEDIAPIPE_TASKS_VISION_VERSION__ is
not defined` thrown by `FaceLandmarker` at module scope. Vite's `define` only
reaches files under the Vite root, and drei's `src/` sits outside the examples
root, so the constant survived into the browser. The production build was
always correct. Now injected as a runtime global for dev.

**Note:** `examples/` is a separate project. It needs its own
`yarn --cwd examples install`.

**Files changed:** `examples/package.json`, `examples/yarn.lock`,
`examples/vite.config.ts`

### Known Issues

- **`Stars` does not render under WebGPU.** Confirmed during alpha.6 verification.
  Not addressed in this release; tracked for the next alpha.
- **`Text` is unavailable on the `/webgpu` entry** until the
  [@pmndrs/glyph](https://github.com/pmndrs/glyph) migration. `DetectGPU`'s story
  renders nothing under WebGPU as a result, since its only output was a text label.
- **Raw Node ESM cannot import the built entries** — `detect-gpu` is CommonJS and
  its named exports are unreadable without a bundler. Vite, webpack, Next and
  vitest all handle it. Pre-existing; alpha.5 behaves identically.

### Features

#### `useGLTF` - New Options API & KTX2 Support

Added built-in KTX2 texture support and a new options object API:

```tsx
// New options API (recommended)
useGLTF('/model.glb', { ktx2: true })
useGLTF('/model.glb', { draco: true, meshopt: true, ktx2: true })
useGLTF('/model.glb', { draco: '/custom-draco/', ktx2: '/custom-basis/' })

// Preload with KTX2 - works even before Canvas mounts
useGLTF.preload('/model.glb', { ktx2: true })

// Set transcoder path globally
useGLTF.setKTX2TranscoderPath('/custom/basis/')
```

The legacy positional API is deprecated but still works (emits console warning):

```tsx
// Legacy (deprecated)
useGLTF('/model.glb', true, true)
```

**Files changed:**

- `src/core/Loaders/useGLTF/useGLTF.tsx`

#### `useVariants` - KHR Material Variants Hook

Added a hook to interact with glTF models that use the [KHR_materials_variants](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_variants) extension. Allows switching between material variants at runtime.

```tsx
const gltf = useGLTF('model.glb')
const { activeVariant, setVariant, variants, materials } = useVariants(gltf)

// Switch variant
setVariant('midnight')

// Or pass variant directly
useVariants(gltf, 'midnight')
```

**Files added:**

- `src/core/Loaders/useVariants/useVariants.tsx`

#### `PivotControls` - `onDrag` / `onDragEnd` Now Use Named Props

`onDrag` and `onDragEnd` callbacks now receive a single object with named properties instead of positional arguments, consistent with `onDragStart` and `onHover`:

```tsx
<PivotControls
  onDrag={({ local, deltaLocal, world, deltaWorld }) => {}}
  onDragEnd={({ local }) => saveTransform(local)}
/>
```

Previously `onDrag` passed four positional `Matrix4` args `(l, deltaL, w, deltaW)` and `onDragEnd` received no arguments.

New `OnDragProps` type is exported from `@react-three/drei`.

**Files changed:**

- `src/core/Gizmos/PivotControls/context.ts`
- `src/core/Gizmos/PivotControls/index.tsx`
- `src/core/Gizmos/PivotControls/PivotControls.docs.mdx`

### Deprecations

#### `Stats` - Deprecated in Favor of `StatsGl`

`<Stats />` (based on `stats.js`) is now deprecated. Use `<StatsGl />` instead. A console warning is emitted on mount.

**Files changed:**

- `src/core/Performance/Stats/Stats.tsx`

### Bug Fixes

#### `MeshRefractionMaterial` (Legacy) - Restored React Component Wrapper

The legacy `MeshRefractionMaterial` was missing its React component wrapper after the v11 restructure, exporting only the raw shader material. Restored the full component that handles:

- BVH setup from parent mesh geometry for accurate ray-mesh intersection
- Shader defines computation (CUBEUV, CHROMATIC_ABERRATIONS, FAST_CHROMA, ENVMAP_TYPE_CUBEM)
- Per-frame camera matrix updates (viewMatrixInverse, projectionMatrixInverse)
- Viewport resolution tracking
- Fixed geometry index check: non-indexed geometry is no longer unnecessarily converted with `toNonIndexed()`

```tsx
// Now works as a proper React component again
<mesh>
  <dodecahedronGeometry />
  <MeshRefractionMaterial envMap={envMap} bounces={3} ior={2.4} />
</mesh>
```

**Files changed:**

- `src/legacy/Materials/MeshRefractionMaterial/MeshRefractionMaterial.tsx`

#### `MeshRefractionMaterial` (WebGPU) - TSL Cleanup

Cleaned up the WebGPU TSL implementation:

- Replaced custom `equirectUv` function with TSL built-in `equirectUV`
- Removed unused `_resolution` and `_thickness` uniforms (dead shader code)
- Fixed `Fn` parameter patterns to use TSL-idiomatic array destructuring
- Resolved pre-existing TypeScript error with `args={[fastChroma]}`

**Files changed:**

- `src/webgpu/Materials/MeshRefractionMaterial/MeshRefractionMaterial.tsx`

#### `MeshRefractionMaterial` Story - Added Dual Renderer Support

Updated the Storybook story to use `PlatformSwitch` for WebGL/WebGPU dual testing, with platform-specific imports for all dependent components (Caustics, AccumulativeShadows, MeshTransmissionMaterial).

**Files changed:**

- `src/legacy/Materials/MeshRefractionMaterial/MeshRefractionMaterial.stories.tsx`

#### `View` - Fixed Offscreen Detection for Non-Fullscreen Canvases

The `isOffscreen` check in `computeContainerPosition` compared tracked element coordinates against raw canvas `width`/`height`, assuming the canvas was at position `(0, 0)` in the viewport. When the canvas was offset (e.g., below a header), views would disappear prematurely during scrolling. Now uses the canvas's actual bounding edges (`canvasSize.top`, `canvasSize.left`) for correct offscreen detection.

**Files changed:**

- `src/core/Portal/View/View.tsx`

#### `Html` - Fixed Occlusion Mesh Sizing for Orthographic Cameras in Transform Mode

Previously, the occlusion mesh in transform mode grouped orthographic cameras with custom geometry, falling back to `props.scale` instead of measuring the element's `clientWidth`/`clientHeight`. When no `scale` prop was provided, the mesh size was never set. Now orthographic cameras use the same `clientWidth`/`clientHeight`-based sizing as perspective cameras, since `getObjectCSSMatrix` applies the same `distanceFactor` ratio for both camera types.

**Files changed:**

- `src/core/UI/Html/Html.tsx`

#### `useKTX2.preload()` - Fixed `detectSupport` Not Being Called

Previously, `useKTX2.preload()` never called `KTX2Loader.detectSupport(renderer)`, which meant preloaded KTX2 textures might not decode correctly. This is now fixed by deferring the preload until a renderer becomes available.

**Files changed:**

- `src/core/Loaders/useKTX2/useKTX2.tsx`

### CI

#### Package Size Reports on Pull Requests

Added a new GitHub Actions workflow ([`pkg-size/action`](https://github.com/pkg-size/action)) that automatically comments on PRs with a package size report. Shows uncompressed and gzip sizes, sorted by size delta, with unchanged files collapsed. This is purely advisory and never blocks merges.

**Files added:**

- `.github/workflows/pkg-size.yml`

### Internal

#### `KTX2LoaderService` - New Internal Singleton

Added an internal service that manages the KTX2Loader lifecycle with deferred initialization. This handles the challenge that `KTX2Loader.detectSupport(renderer)` must be called before loading, but `useLoader.preload()` runs outside React context where no renderer is available.

Key behaviors:

- Lazy initialization of KTX2Loader singleton
- Queues preload callbacks when renderer isn't available yet
- Auto-flushes queue when first hook registers the renderer
- HMR-safe via globalThis pattern

**Files added:**

- `src/utils/KTX2LoaderService.ts`
