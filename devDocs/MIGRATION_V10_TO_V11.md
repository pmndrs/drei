# Migration Guide: Drei v10 → v11

> **Alpha Release** — v11 is currently in alpha. We'd love your feedback!
>
> - 🐛 [Report an issue](https://github.com/pmndrs/drei/issues/new) — Found a bug? Let us know
> - 💬 [Join the discussion](https://github.com/pmndrs/drei/discussions) — Questions or ideas
> - 📋 [Track progress](https://github.com/pmndrs/drei/milestone/2) — See what's coming
> - 🔧 [Remaining components](https://github.com/pmndrs/drei/issues/2603) — WebGPU migration tracker

---

## Progress

Do not record progress here. A percentage typed into a document is wrong the day
after it is written — this line said `~90%` for six months while the number of
components with a WebGPU story was two.

Current state is derived from the filesystem:

```bash
yarn audit:components          # regenerate component-status.json
node scripts/audit-components.js --summary
```

Remaining work is tracked in GitHub milestones, in the order it has to happen:
**v11 alpha.7 — Visibility & Gating** → **v11 alpha.8 — WebGPU Correctness** →
**v11 beta.1 — Surface & Docs**.

Note that `implemented` in `component-status.json` means only that a file exists
under `src/webgpu/`. It is not a claim that the component works.

---

## Overview

Drei v11 introduces a major architectural change to support both WebGL and WebGPU renderers through separate entry points while maintaining a renderer-agnostic core. This is a coordinated release with R3F v10 — Three.js split their renderer, R3F followed, and Drei completes the stack.

Since we were already making breaking changes, we took the opportunity to modernize: new build tooling, reorganized components into a folder structure that enables future workflows, and comprehensive TSDocs throughout. Your intellisense is about to get a lot more useful.

### What's New for Users

- [New Entry Point Structure](#entry-points) — Platform-specific components now live in `/legacy` and `/webgpu`
- [Platform-Specific Components](#component-classification) — Materials, render targets, and effects require explicit imports
- [External & Experimental Folders](#component-classification) — Third-party wrappers and rough features have dedicated paths
- [Migration Steps](#migration-steps) — Most projects upgrade in 3 steps

### What's New for Contributors

- [Component-as-a-Folder](#component-as-a-folder-caaf-structure) — Each component gets its own folder with co-located files
- [Build System (obuild)](#build-system-obuild) — Modern tooling, ESM-only
- [Import Aliases](#import-aliases) — `#three` maps to the right renderer automatically
- [Stories & Visual Testing](#storybook) — Co-located stories and a pixel-diff parity harness (coverage is uneven; see `yarn audit:components --summary`)
- [Testing Infrastructure](#testing) — Static analysis, bundle verification, and platform parity tests

---

# 🎯 For Users

## Entry Points

The biggest user-facing change is how you import platform-specific components.

### Before (v10)

```tsx
// Single entry point for everything
import { OrbitControls, Environment, Bvh, MeshDistortMaterial } from '@react-three/drei'
```

### After (v11)

```tsx
// Root - shared components for Fiber's default WebGPU Canvas
import { OrbitControls, Environment, Bvh } from '@react-three/drei'

// Explicit entry points
import { OrbitControls } from '@react-three/drei/core' // Core only
import { Bvh } from '@react-three/drei/external' // External wrappers
import { MarchingCubes } from '@react-three/drei/experimental' // Experimental

// Platform-specific
import { MeshDistortMaterial } from '@react-three/drei/legacy' // WebGL only
import { MeshDistortMaterial } from '@react-three/drei/webgpu' // WebGPU only
```

**📝 Bundle behavior:** Root, `/core`, `/external`, and `/experimental` use WebGPU internals, matching `Canvas` from `@react-three/fiber`. Import additional WebGPU materials from `/webgpu`. For WebGL, pair `Canvas` from `@react-three/fiber/legacy` with shared components and materials from `@react-three/drei/legacy`:

```tsx
import { Canvas } from '@react-three/fiber/legacy'
import { Stage, OrbitControls, MeshDistortMaterial } from '@react-three/drei/legacy'
```

---

## Component Classification

### Renderer-Agnostic (Root Export)

These shared components are built for each renderer. Use the root entry with WebGPU and `/legacy` with WebGL:

**Core:**

- All cameras: `OrthographicCamera`, `PerspectiveCamera`
- All controls: `OrbitControls`, `MapControls`, `TrackballControls`, etc.
- Staging: `Environment`, `Float`, `Sky`, `Stage`, `Grid`, etc.
- Geometry: `Line`, `Capsule`, `RoundedBox`, `Text3D`, `Points`, etc.
- Helpers: `Html`, `PositionalAudio`, `Gizmos`, etc.
- All loaders and hooks

**External:**

- `Bvh` (three-mesh-bvh)
- `CameraControls` (camera-controls)
- `Facemesh`, `FaceLandmarker`
- `Splat`, which is WebGL-only (see below)

**Experimental:**

- `MarchingCubes`
- `useTrail`

### Platform-Specific (Explicit Imports Required)

These components have separate implementations for each renderer:

**Render Targets:**

- `Fbo` / `useFBO`
- `useDepthBuffer`
- `RenderTexture`
- `RenderCubeTexture`
- `CubeCamera`
- `Effects`

**Materials (GLSL vs TSL):**

- `MeshDistortMaterial`
- `MeshReflectorMaterial`
- `MeshTransmissionMaterial`
- `MeshRefractionMaterial`
- `MeshWobbleMaterial`
- `MeshPortalMaterial`
- `Outlines`
- `Caustics`
- `ContactShadows`
- `AccumulativeShadows`
- And more...

### WebGL-only in v11

These have no WebGPU implementation. Use them with `Canvas` from `@react-three/fiber/legacy`. All but
`Splat` are exported only from `@react-three/drei/legacy`, so a root or `/webgpu` import of them
fails to resolve rather than rendering wrongly.

| Component            | Import from                                                         | Why, and the WebGPU alternative                                                                                   |
| -------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `Stars`              | `@react-three/drei/legacy`                                          | On WebGPU use [`@pmndrs/sky`](https://github.com/pmndrs/sky), which has a star field.                             |
| `Effects`            | `@react-three/drei/legacy`                                          | Wraps three-stdlib's WebGL `EffectComposer`. On WebGPU use three's `RenderPipeline` (`useRenderPipeline` in r3f). |
| `AsciiRenderer`      | `@react-three/drei/legacy`                                          | Wraps three-stdlib's WebGL `AsciiEffect`.                                                                         |
| `shaderMaterial`     | `@react-three/drei/legacy`                                          | A GLSL `ShaderMaterial` factory. On WebGPU write the material in TSL.                                             |
| `useBoxProjectedEnv` | `@react-three/drei/legacy`                                          | Patches material GLSL through `onBeforeCompile`, which node materials never call.                                 |
| `ShadowAlpha`        | `@react-three/drei/legacy`                                          | Patches the depth material's GLSL through `onBeforeCompile`.                                                      |
| `Splat`              | `@react-three/drei` or `@react-three/drei/external` (not `/legacy`) | GLSL and the WebGL context. On a WebGPU Canvas it throws on mount and says so.                                    |

### `Text` is built on `@pmndrs/glyph` on WebGPU

`Text` from `@react-three/drei` (and `/webgpu`) is a new implementation on
[@pmndrs/glyph](https://github.com/pmndrs/glyph), for `Canvas` from `@react-three/fiber`. `Text` from
`@react-three/drei/legacy` is still the troika-three-text one, for `Canvas` from
`@react-three/fiber/legacy`: glyph does not draw on the classic `WebGLRenderer`, and troika does not
draw on `WebGPURenderer`. The prop names are the same where both can do the same thing.

```diff
- import { Text } from '@react-three/drei'            // v10: troika, WebGL
+ import { Text } from '@react-three/drei/legacy'     // v11, WebGL: troika, unchanged
+ import { Text } from '@react-three/drei'            // v11, WebGPU: glyph
```

Moving a `Text` to WebGPU:

1. **Bake the font.** `npx glyph bake --input MyFont.ttf --output public/fonts/my-font.font.glb --msdf`
   and pass the `.font.glb` as `font`. A `.ttf`/`.otf` URL, and the default font, are baked in the
   browser instead: that takes seconds, and its worker is lost in bundled production builds (Vite 5.4
   and 8.4 builds throw `Worker failed`), so use it while developing only. `.woff`/`.woff2` throw.
2. **Vite 5 to 7:** add `optimizeDeps: { exclude: ['@pmndrs/glyph'] }`, or the dev server serves
   `index.html` where glyph asks for its Wasm file.
3. **Check the props below.** The ones glyph cannot honour are gone from `TextProps` (a type error)
   and warn once at runtime.

| troika `Text` prop (`/legacy`)                    | glyph `Text` (root, `/webgpu`)                                                                                          |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `children` (string, number)                       | Same.                                                                                                                   |
| `children` (a material)                           | **Different.** Ignored with a warning. Use `material`.                                                                  |
| `color`                                           | Same.                                                                                                                   |
| `fontSize`                                        | Same (default 1).                                                                                                       |
| `maxWidth`                                        | Same. Lines break by the Unicode line breaking rules.                                                                   |
| `lineHeight`                                      | Same: a multiple of `fontSize`, the font's own when not set.                                                            |
| `letterSpacing`                                   | Same: in ems.                                                                                                           |
| `textAlign`                                       | Same, `left` and `right` physical in right-to-left text too.                                                            |
| `direction`                                       | Same (default `auto`).                                                                                                  |
| `whiteSpace`                                      | Same for `'normal'` and `'nowrap'`.                                                                                     |
| `anchorX`, `anchorY` (keywords)                   | Same, same defaults (`center`, `middle`).                                                                               |
| `anchorX`, `anchorY` (number, percentage)         | **Not supported.** Warns and anchors at the centre; offset the text with `position`.                                    |
| `font` (`.ttf`, `.otf`)                           | **Different.** Baked in the browser: slow, development only.                                                            |
| `font` (`.woff`)                                  | **Not supported.** Throws. Bake the `.ttf`/`.otf` to a `.font.glb`.                                                     |
| `font` not set                                    | **Different.** Roboto, like troika, but baked in the browser: slow, development only.                                   |
| `outlineWidth`, `outlineColor`, `outlineOpacity`  | Same up to 5% of `fontSize` (MSDF fonts only). **Different** beyond: reduced to 5% with a warning.                      |
| `outlineOffsetX`, `outlineOffsetY`                | **Different.** A hard shadow of the glyphs in `outlineColor`; `outlineWidth` does not widen it.                         |
| `outlineBlur`                                     | **Not supported.**                                                                                                      |
| `strokeWidth`, `strokeColor`, `strokeOpacity`     | **Not supported.** `fillOpacity={0}` with an outline draws hollow letters.                                              |
| `fillOpacity`                                     | Same.                                                                                                                   |
| `characters`                                      | **Not supported**, not needed: the text suspends until the font is ready.                                               |
| `clipRect`, `curveRadius`, `depthOffset`          | **Not supported.**                                                                                                      |
| `overflowWrap`                                    | **Not supported.**                                                                                                      |
| `fontWeight`, `fontStyle`                         | **Not supported.** Pass the font file of that weight or style.                                                          |
| `sdfGlyphSize`, `glyphGeometryDetail`, `debugSDF` | **Not supported.** `useMsdf(url, { emSize })` from `@pmndrs/glyph/react` gives a finer atlas; pass the font it returns. |
| other troika properties (`textIndent`, `lang`, …) | **Not supported**, and not warned about: they were never in `TextProps`.                                                |
| `material`, `material-*`, `geometry`, shadows     | **Different.** `material` is a glyph text material from `defineTextMaterial`. The text is not a `Mesh`.                 |
| `onSync`                                          | **Different.** Called with the text object when its layout is known or changes, not after every sync.                   |
| `ref`                                             | **Different.** glyph's `Text` (`Object3D`: `measure()`, `glyphs()`, `boundingBox`), not troika's `Mesh`.                |
| `position`, `rotation`, `scale`, pointer events   | Same. Pointer events test the rectangle the text is drawn in, as troika does.                                           |

---

## Migration Steps

### Step 1: Update Dependencies

Drei v11 requires R3F v10 — this isn't optional, even for legacy WebGL projects. R3F v10 introduces WebGPU support, a new Scheduler, and Nodes integration that Drei v11 depends on throughout. For Three.js, we recommend 0.182+ (the version this release was built against), though earlier WebGPU-capable versions may work.

> **⚠️ TODO: Test installation commands**
>
> **Testing needed:** Verify these commands work across:
>
> - npm vs yarn vs pnpm
> - Different R3F v10 alpha versions
> - Peer dependency resolution (especially Three.js version conflicts)
>
> **Blocker?** Do we need R3F v10 officially released first, or can users test with alpha?

```bash
npm install @react-three/drei@11
# or
yarn add @react-three/drei@11
```

### Step 2: Update Imports

#### If you're using WebGPU (the default):

`Canvas` from `@react-three/fiber` renders with WebGPU (R3F 10.0.0-beta.1+), and drei's root entry is built for it.

```tsx
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment, Fbo } from '@react-three/drei'

// TSL materials live in /webgpu
import { MeshDistortMaterial } from '@react-three/drei/webgpu'
```

#### If you're using WebGL:

Import `Canvas` from `@react-three/fiber/legacy`, and drei from `/legacy`. It re-exports every shared component built for WebGL, so the root entry is not needed at all.

```tsx
import { Canvas } from '@react-three/fiber/legacy'
import { OrbitControls, Environment, Fbo, MeshDistortMaterial } from '@react-three/drei/legacy'
```

**Why the split?** Components like `Fbo`, `RenderTexture` and the materials are tied to the renderer. The root entry uses WebGPU internals; on a `/legacy` Canvas they break, so WebGL apps import everything from `/legacy`.

### Step 3: Bundle Optimization (Optional)

For smaller bundles, use explicit entry points:

```tsx
// Instead of root import
import { OrbitControls, Environment, Bvh, MarchingCubes } from '@react-three/drei'

// Use specific entry points
import { OrbitControls, Environment } from '@react-three/drei/core'
import { Bvh } from '@react-three/drei/external'
import { MarchingCubes } from '@react-three/drei/experimental'
```

---

## Examples

Here's how the same scene looks with different renderer configurations:

### WebGPU Project

```tsx
import { Canvas } from '@react-three/fiber'
import { OrbitControls, Environment } from '@react-three/drei'
import { MeshDistortMaterial } from '@react-three/drei/webgpu'

function Scene() {
  return (
    <>
      <OrbitControls />
      <Environment preset="sunset" />
      <mesh>
        <sphereGeometry />
        <MeshDistortMaterial distort={0.5} speed={2} />
      </mesh>
    </>
  )
}
```

### WebGL Project

```tsx
import { Canvas } from '@react-three/fiber/legacy'
import { OrbitControls, Environment, MeshDistortMaterial } from '@react-three/drei/legacy'

function Scene() {
  return (
    <>
      <OrbitControls />
      <Environment preset="sunset" />
      <mesh>
        <sphereGeometry />
        <MeshDistortMaterial distort={0.5} speed={2} />
      </mesh>
    </>
  )
}
```

**📝 Pattern:** The Canvas import picks the renderer, and the drei entry follows it: root plus `/webgpu` with `@react-three/fiber`, `/legacy` alone with `@react-three/fiber/legacy`.

---

# 🔧 For Contributors

## Component-as-a-Folder (CaaF) Structure

Components are now organized in a modular folder structure:

**Before:**

```
src/core/OrbitControls.tsx
src/core/Environment.tsx
```

**After:**

```
src/core/Controls/OrbitControls/
  ├── index.ts
  ├── OrbitControls.tsx
  ├── OrbitControls.docs.mdx  // optional
  └── OrbitControls.stories.tsx

src/core/Staging/Environment/
  ├── index.ts
  ├── Environment.tsx
  └── Environment.stories.tsx
```

**Why CaaF?**

- **Co-location** — Component, stories, and docs live together. No hunting across folders.
- **Self-contained** — Each component is a portable unit. Easy to understand, easy to update.
- **Scalable** — Adding new components is straightforward: create a folder, follow the pattern.
- **Future-ready** — This structure enables workflows like component-level code generation down the road.

**Naming conventions:**

```
src/core/Category/ComponentName/
  ├── index.ts                   # Re-exports the component
  ├── ComponentName.tsx          # Main implementation
  ├── ComponentName.stories.tsx  # Storybook stories (also serve as tests)
  └── ComponentName.docs.mdx     # Optional documentation
```

### Component Types

Components fall into four categories based on renderer compatibility:

| Type                    | Example              | Where it lives                               | How it works                                   |
| ----------------------- | -------------------- | -------------------------------------------- | ---------------------------------------------- |
| **Universal**           | `OrbitControls`      | `/core`                                      | Just works everywhere                          |
| **Platform-Aliased**    | `Cloud`              | `/core`, exported from `/legacy` & `/webgpu` | Uses `#drei-platform` aliases at build time    |
| **Dual Implementation** | `MeshWobbleMaterial` | Separate files in `/legacy` and `/webgpu`    | Same API, different code (GLSL vs TSL)         |
| **Platform-Only**       | `AsciiRenderer`      | Only in `/legacy`                            | Not ported yet, or renderer-specific by nature |

> **⚠️ Open Question:** Should platform-aliased components live in a `/dual` folder instead of `/core`? Currently they're in core but don't export from the core entry point, which can be confusing for contributors.

---

## Build System (obuild)

Drei v11 uses **obuild**, the successor to Unbuild (which powers R3F v10). It's built on **Rolldown** — the Rust-based bundler that's generating a lot of excitement — and uses modern tooling like OXC under the hood.

**Why obuild?**

- Handles our complex multi-entry setup (root, core, legacy, webgpu, etc.) cleanly
- Same API and workflow as Unbuild, so familiar patterns
- Great support for the platform aliasing system that makes WebGL/WebGPU splitting work

Build commands work the same as before: `yarn build` handles everything.

### ESM-Only Package

Drei v11 is **ESM-only** — we no longer ship CommonJS bundles. This aligns with the broader ecosystem shift toward ESM as the standard:

- **@react-three/fiber** is ESM-first (CJS support depreciated)
- **Three.js** is ESM-first (CJS support deprecated)
- **[Storybook 10](https://storybook.js.org/blog/storybook-is-going-esm-only/)** is going ESM-only
- **Modern bundlers** (Vite, esbuild, webpack 5+) all handle ESM natively

ESM is the **official, standardized** module system for JavaScript. It works natively in browsers and Node.js, and forms the foundation of modern runtimes like Deno and Bun.

**Why ESM-only?**

- Simpler build and publish process
- Better tree-shaking
- No "dual package hazard" bugs
- Smaller published package size
- Anyone using drei already needs R3F and Three.js — both ESM — so CJS wouldn't help

**If you need CJS:** Node.js supports dynamic `import()` in CommonJS files. However, if you're using drei, you're already in an ESM environment due to R3F and Three.js dependencies.

For details on how the alias system works, see [Platform Aliases](./building/PLATFORM_ALIASES.md).

---

## Documentation Generation

Drei v11 includes a redesigned documentation system. TSDoc comments in components automatically generate MDX documentation for [docs.pmnd.rs](https://docs.pmnd.rs).

See [Documentation Generation](./DOCS_GENERATION.md) for details on writing TSDoc and using the generation scripts.

---

## Import Aliases

**For contributors only:** Internal aliases enable renderer-agnostic code. Users don't interact with these directly.

| Alias            | Purpose                                                    |
| ---------------- | ---------------------------------------------------------- |
| `#three`         | Maps to `three` or `three/webgpu` depending on entry point |
| `#three-addons`  | Split Three.js addons (Line2, etc.)                        |
| `#drei-platform` | Split drei components (materials, shadows, render targets) |

**How it works:** When you build for WebGL, `#three` resolves to `three`. When you build for WebGPU, it resolves to `three/webgpu`. This lets components in `/core` work with both renderers without code duplication.

For the full guide on when to use each alias and how to add new split components, see [Platform Aliases](./building/PLATFORM_ALIASES.md).

---

## Storybook

Run Storybook from root:

```bash
yarn storybook
```

This picks up all stories across all platforms.

**Platform switching:** There's a global renderer toggle in Storybook. The `<Setup>` component handles canvas switching, and `<PlatformSwitch>` detects the active renderer to output the right content. See `.storybook/Setup.tsx` and `.storybook/components/PlatformSwitch.tsx`.

**Caveat:** Because Storybook doesn't go through the production build, platform aliases don't resolve automatically. For dual components, you may need to explicitly import and inject platform-specific code in your story (see `Cloud.stories.tsx` for an example).

**Adding stories:**

- Create `ComponentName.stories.tsx` in the component folder
- For simple components, consider combining multiple stories in one file (individual story files for every shape variant gets tedious)

See [Storybook Guide](../.storybook/README.md) for the full documentation on Setup, PlatformSwitch, tags, and story patterns.

---

## Visual Regression Testing

We use **Chromatic** for visual regression testing. Stories double as visual tests — Chromatic snapshots each story and flags visual changes in PRs.

**What this means for contributors:**

- Every component should have at least one story
- Stories should exercise the component's key visual states
- Chromatic runs in CI and will flag visual diffs for review

---

## Testing

Drei v11 includes a comprehensive testing infrastructure covering static analysis, bundle integrity, and platform parity.

**Test commands:**

```bash
yarn test           # Run all tests (requires build)
yarn test:lint      # Static analysis (ESLint, TypeScript, Prettier)
yarn test:bundles   # Verify THREE imports per entry point
yarn test:canary    # Lightweight import verification
yarn test:parity    # Compare Legacy vs WebGPU renders
```

**Platform parity tests** are particularly useful when working on dual-implementation components. They capture screenshots of stories in both Legacy and WebGPU modes and flag visual differences exceeding 5%.

To add a component to parity testing, add the `parity` tag to its story:

```tsx
export default {
  title: 'Materials/MeshDistortMaterial',
  tags: ['parity'], // Enables Legacy vs WebGPU comparison
} satisfies Meta
```

See the full [Testing Guide](./TESTING.md) for details on each test type, CI integration, and troubleshooting.

---

# 📚 Reference

## Breaking Changes

### 1. Material Imports

**Before:**

```tsx
import { MeshDistortMaterial, MeshReflectorMaterial } from '@react-three/drei'
```

**After:**

```tsx
// WebGL
import { MeshDistortMaterial, MeshReflectorMaterial } from '@react-three/drei/legacy'

// WebGPU
import { MeshDistortMaterial, MeshReflectorMaterial } from '@react-three/drei/webgpu'
```

### 2. Render Target Components

Render targets (`Fbo`, `RenderTexture`, `RenderCubeTexture`) are platform-specific and must be imported from `/legacy` or `/webgpu`.

```tsx
// WebGL
import { Fbo, RenderTexture } from '@react-three/drei/legacy'

// WebGPU
import { Fbo, RenderTexture } from '@react-three/drei/webgpu'
```

---

## API Compatibility

### No Changes Required

These components have **no API changes** - they work identically:

- All cameras
- All controls
- Most helpers
- All loaders
- Staging components
- Geometry components

### Platform-Specific Behavior

These components have **identical APIs** but different internal implementations:

- Materials (GLSL vs TSL under the hood)
- Render targets (WebGLRenderTarget vs RenderTarget)
- Post-processing effects
- Some Experimental components like Volumetric Spotlights need work

---

## Performance Considerations

### Bundle Size

| Entry Point                | Contents                                          |
| -------------------------- | ------------------------------------------------- |
| Root (`@react-three/drei`) | core + external + experimental (~same as v10)     |
| `/core`                    | Smallest bundle, production-ready components only |
| `/external`                | External library wrappers (e.g., Bvh)             |
| `/experimental`            | Rough/experimental features                       |
| `/legacy`                  | WebGL-specific implementations                    |
| `/webgpu`                  | WebGPU-specific implementations                   |

### Tree-Shaking

All entry points support tree-shaking: components you don't import drop out of the bundle.

---

## WebGPU-Specific Notes

### TSL Materials

WebGPU materials use Three Shading Language (TSL) instead of GLSL:

- Better performance in many cases
- Type-safe shader construction
- Improved debugging
- Different syntax but same visual results

### Render Targets

WebGPU uses a different render target API:

- `RenderTarget` instead of `WebGLRenderTarget`
- Different configuration options
- Same functionality, different implementation

---

## Troubleshooting

### "Cannot find module '@react-three/drei/legacy'"

Make sure you're using Drei v11 and your bundler supports package.json `exports` field.

### "require is not defined" or CJS-related errors

Drei v11 is ESM-only. If you see CommonJS-related errors:

1. **Check your bundler** — Make sure you're using a modern bundler (Vite, webpack 5+, esbuild) that supports ESM
2. **Check your Node.js version** — Use Node.js 18+ for best ESM support
3. **Check your test runner** — Jest and other test runners may need ESM configuration. Consider switching to Vitest which handles ESM natively.
4. **Dynamic imports in CJS** — If you must use CommonJS, use dynamic `import()`:
   ```js
   // In a .cjs file
   const drei = await import('@react-three/drei')
   ```

### Materials look different between WebGL and WebGPU

This is a known issue being worked on as we refine TSL implementations. Report discrepancies on GitHub.

**💡 EXPAND:** List known visual differences and expected timeline for fixes

### Type errors after upgrade

Clear your node_modules and reinstall:

```bash
rm -rf node_modules
npm install
# or
yarn install
```

---

## Getting Help

- 📖 [Documentation](https://drei.docs.pmnd.rs/)
- 💬 [Discord](https://discord.gg/poimandres)
- 🐛 [GitHub Issues](https://github.com/pmndrs/drei/issues)

## Feedback

We'd love to hear your feedback on the v11 architecture! Please open an issue or discussion on GitHub.
