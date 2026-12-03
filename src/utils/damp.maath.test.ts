import { describe, expect, it } from 'vitest'
import { Euler, Group, Object3D, Quaternion, Vector3 } from 'three'
import * as port from './damp'
import reference from './damp.maath-reference.json'

// Runs drei's damping port side by side with maath 0.10.8's `easing` module,
// the code it replaces. maath is no longer a dependency, so its output is
// hard-coded in `damp.maath-reference.json`: every scenario below was run
// against maath's `easing.damp/damp3/dampE/dampQ/dampLookAt` (default `exp`
// easing, `easing` argument passed as `undefined`), with the values rounded to
// 1e-7 and sampled every `SAMPLE`th frame, and the per-frame return values kept
// in full.
//
// The only intended difference is that `math`'s `spring.damp` solves the
// exponential exactly where maath used `1 / (1 + x + 0.48x² + 0.235x³)`. With
// x = 2·delta/smoothTime ≤ ~0.7 (30 fps and up with smoothTime ≥ 0.1) the two
// stay within 1.2e-3 × the distance travelled and settle on the same frame or
// one frame apart (a sweep of x in that range: 45 of 399 runs one apart).
// While `maxSpeed` limits the motion the cruise speeds differ slightly and the
// gap accumulates to ~2e-3 × the distance. A long frame pushes x past 1 and the
// gap grows further: see the `hitch` scenario.

export const SAMPLE = 4

export type Impl = {
  damp(o: any, k: string, t: number, st?: number, dt?: number, ms?: number, eps?: number): boolean
  damp3(o: Vector3, t: any, st?: number, dt?: number, ms?: number, eps?: number): boolean
  dampE(o: Euler, t: any, st?: number, dt?: number, ms?: number, eps?: number): boolean
  dampQ(o: Quaternion, t: any, st?: number, dt?: number, ms?: number, eps?: number): boolean
  dampLookAt(o: Object3D, t: any, st?: number, dt?: number, ms?: number, eps?: number): void
}

type Frame = { changed?: boolean; values: number[] }

export type Scenario = {
  name: string
  /** max allowed |port - maath| over the run, absolute */
  tol: number
  /** whether both must report "changed" identically on every frame */
  sameChanged: boolean
  run(impl: Impl): Frame[]
}

function lcg(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
}

function deltas(n: number, f: (i: number) => number) {
  return Array.from({ length: n }, (_, i) => f(i))
}

// a fresh generator per run, so both implementations see the same deltas
const jitter = (seed: number, base: number, spread: number) => () => {
  const r = lcg(seed)
  return (_: number) => base + (r() - 0.5) * spread
}
const fixed = (dt: (i: number) => number) => () => dt

function scalarRun(
  n: number,
  dt: () => (i: number) => number,
  target: (i: number) => number,
  st: number,
  ms?: number,
  eps?: number
) {
  return (impl: Impl) => {
    const o = { v: 0 }
    return deltas(n, dt()).map((d, i) => ({
      changed: impl.damp(o, 'v', target(i), st, d, ms, eps),
      values: [o.v],
    }))
  }
}

export const scenarios: Scenario[] = [
  {
    // ScrollControls' defaults: damping 0.25, eps 1e-3, 60 fps
    name: 'damp: unit step, 60 fps, smoothTime 0.25',
    tol: 1.2e-3,
    sameChanged: true,
    run: scalarRun(
      90,
      fixed(() => 1 / 60),
      () => 1,
      0.25
    ),
  },
  {
    name: 'damp: retargeted mid-flight, jittered deltas, maxSpeed 4, eps 1e-4',
    tol: 4 * 1.25e-3, // travels 3, then 4
    sameChanged: true,
    run: scalarRun(160, jitter(7, 1 / 60, 0.012), (i) => (i < 50 ? 3 : -1), 0.15, 4, 1e-4),
  },
  {
    name: 'damp: speed-limited, 144 fps, maxSpeed 0.5, eps 1e-5',
    tol: 2e-3,
    sameChanged: true,
    run: scalarRun(
      500,
      fixed(() => 1 / 144),
      () => 1,
      0.1,
      0.5,
      1e-5
    ),
  },
  {
    name: 'damp: 30 fps, smoothTime 0.1, eps 1e-5',
    tol: 1.25e-3,
    sameChanged: true,
    run: scalarRun(
      30,
      fixed(() => 1 / 30),
      () => 1,
      0.1,
      Infinity,
      1e-5
    ),
  },
  {
    // One 250 ms frame every 37: x = 2·0.25/0.1 = 5 on those frames
    name: 'hitch: damp with 250 ms frame spikes, smoothTime 0.1, eps 1e-5',
    tol: 0.09,
    sameChanged: false,
    run: scalarRun(
      60,
      fixed((i) => (i % 37 === 0 ? 0.25 : 1 / 60)),
      () => 1,
      0.1,
      Infinity,
      1e-5
    ),
  },
  {
    // PresentationControls: scale toward a scalar, rotation across the ±π seam
    name: 'damp3 + dampE: PresentationControls-style, 60 fps, smoothTime 0.25',
    tol: 1.2e-3,
    sameChanged: true,
    run(impl) {
      const scale = new Vector3(1, 1, 1)
      const rotation = new Euler(0, 3, -3)
      return deltas(100, () => 1 / 60).map(() => {
        const a = impl.damp3(scale, 1.5, 0.25, 1 / 60)
        const b = impl.dampE(rotation, [0.5, -3, 3], 0.25, 1 / 60)
        return { changed: a || b, values: [...scale.toArray(), rotation.x, rotation.y, rotation.z] }
      })
    },
  },
  {
    // FaceControls: eps 1e-9, a target that keeps moving, 30 fps
    name: 'damp3 + dampE: FaceControls-style moving target, 30 fps, eps 1e-9',
    tol: 1.5e-3,
    sameChanged: true,
    run(impl) {
      const position = new Vector3()
      const rotation = new Euler()
      return deltas(90, () => 1 / 30).map((d, i) => {
        const t = i * d
        const a = impl.damp3(position, [Math.sin(t) * 2, Math.cos(t * 1.3), 0.5], 0.1, d, undefined, 1e-9)
        const b = impl.dampE(rotation, [Math.sin(t * 2) * 0.4, t * 2, -0.2], 0.1, d, undefined, 1e-9)
        return { changed: a || b, values: [...position.toArray(), rotation.x, rotation.y, rotation.z] }
      })
    },
  },
  {
    name: 'dampQ: half-turn-ish target, 60 fps, eps 1e-4',
    tol: 1.2e-3,
    sameChanged: false, // see the settle-frame test below
    run(impl) {
      const q = new Quaternion()
      const target = new Quaternion().setFromEuler(new Euler(2, -1, 2.5))
      return deltas(110, () => 1 / 60).map(() => ({
        changed: impl.dampQ(q, target, 0.25, 1 / 60, Infinity, 1e-4),
        values: q.toArray(),
      }))
    },
  },
  {
    // MotionPathControls: focus a moving point from inside a rotated parent
    name: 'dampLookAt: rotated parent, moving focus, 60 fps, eps 1e-5',
    tol: 5e-4,
    sameChanged: true,
    run(impl) {
      const parent = new Group()
      parent.rotation.set(0.3, 0.5, 0)
      const object = new Object3D()
      object.position.set(1, 2, 3)
      parent.add(object)
      parent.updateMatrixWorld()
      const focus = new Vector3()
      return deltas(200, () => 1 / 60).map((_, i) => {
        impl.dampLookAt(object, focus.set(Math.cos(i / 30) * 5, 1, Math.sin(i / 30) * 5), 0.1, 1 / 60, Infinity, 1e-5)
        return { values: object.quaternion.toArray() }
      })
    },
  },
]

type Reference = Record<string, { values: number[][]; changed: string }>

describe('damp port vs maath 0.10.8', () => {
  const ref = reference as Reference

  for (const scenario of scenarios) {
    it(scenario.name, () => {
      const expected = ref[scenario.name]
      expect(expected, 'missing reference data').toBeDefined()
      const frames = scenario.run(port)

      let max = 0
      expected.values.forEach((values, k) => {
        const actual = frames[k * SAMPLE].values
        values.forEach((v, c) => (max = Math.max(max, Math.abs(actual[c] - v))))
      })
      expect(max).toBeLessThanOrEqual(scenario.tol)

      if (expected.changed && scenario.sameChanged) {
        const changed = frames.map((f) => (f.changed ? '1' : '0')).join('')
        expect(changed).toBe(expected.changed)
      }
    })
  }

  function settleFrames(prefix: string) {
    const scenario = scenarios.find((s) => s.name.startsWith(prefix))!
    const port_ = scenario.run(port).findIndex((f) => !f.changed)
    const maath = ref[scenario.name].changed.indexOf('0')
    expect(port_).toBeGreaterThan(0)
    expect(maath).toBeGreaterThan(0)
    return Math.abs(port_ - maath)
  }

  it('settles a quaternion within one frame of maath', () => {
    // maath: frame 88, port: frame 87
    expect(settleFrames('dampQ')).toBeLessThanOrEqual(1)
  })

  it('settles within four frames of maath when frames spike to 250 ms', () => {
    // maath: frame 33, port: frame 29
    expect(settleFrames('hitch')).toBeLessThanOrEqual(4)
  })
})
