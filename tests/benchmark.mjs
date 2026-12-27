import assert from 'node:assert/strict'
import fs from 'node:fs'
import { solve } from '../engine.mjs'
import { verify } from '../verify.mjs'
import { prepare, defaults } from '../model.mjs'
import { frames } from '../geo.mjs'
const metric = (s) => (s ? [s.pages.length, s.turn] : null)
const data = JSON.parse(fs.readFileSync('embudo.geojson'))
const river = []
for (const scale of [10000, 15000, 20000, 25000, 30000, 40000]) {
  const m = prepare(data, { ...defaults, scale })
  const solution = solve(m.points, m.o)
  const greedy = solve(m.points, m.o, 'greedy')
  const north = { ...m.o, step: 180 },
    fixed = solve(m.points, north)
  for (const [o, s] of [
    [m.o, solution],
    [m.o, greedy],
    [north, fixed],
  ])
    if (s) verify(m.points, o, s)
  const overlaps = frames({ ...m, solution })
    .slice(1)
    .map((f) => f.meta.shared_prev_m)
  river.push({
    scale,
    optimal: metric(solution),
    greedy: metric(greedy),
    north: metric(fixed),
    shared: [Math.min(...overlaps), Math.max(...overlaps)],
  })
}
const variation = []
for (const step of [1, 5, 15, 45, 90, 180])
  for (const spacing of [50, 100, 250]) {
    const m = prepare(data, { ...defaults, step, spacing })
    variation.push({ spacing, step, n: m.points.length, optimal: metric(solve(m.points, m.o)) })
  }
const seed = 10781
let state = seed
const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
function route(n, dist) {
  let x = 0,
    y = 0,
    a = 0
  return Array.from({ length: n }, () => {
    a += (rand() - 0.5) * 0.48
    x += dist * Math.cos(a)
    y += dist * Math.sin(a)
    return [x, y]
  })
}
const rows = [],
  cases = []
for (let i = 0; i < 24; i++) {
  const points = route(600, 1 + (i % 6))
  const o = {
    width: 295,
    height: 165,
    buffer: 12,
    overlap: i % 2 ? 50 : 20,
    step: 5,
    zones: i % 4 === 0 ? [[200, 250]] : [],
  }
  cases.push({ points, o })
}
function run(method) {
  const t = performance.now()
  const plans = cases.map(({ points, o }) => solve(points, o, method))
  return { ms: performance.now() - t, plans }
}
const methods = ['optimal', 'scan', 'greedy']
for (const k of methods) solve(cases[0].points, cases[0].o, k)
const timings = []
for (let i = 0; i < 5; i++) {
  const results = {}
  for (let j = 0; j < 3; j++) {
    const k = methods[(j + i) % 3]
    results[k] = run(k)
  }
  timings.push(methods.map((k) => results[k].ms))
  assert.deepEqual(results.scan.plans, results.optimal.plans)
  if (i === 0)
    for (let j = 0; j < cases.length; j++) {
      const { points, o } = cases[j],
        p = results.optimal.plans[j],
        g = results.greedy.plans[j]
      assert.equal(p?.pages.length, g?.pages.length)
      if (p) {
        verify(points, o, p)
        verify(points, o, g)
        assert(p.turn <= g.turn)
      }
      rows.push({ i: j, optimal: metric(p), greedy: metric(g) })
    }
}
const long = route(20000, 6),
  o = cases[0].o
const t = performance.now()
const solution = solve(long, o)
verify(long, o, solution)
const stress = {
  n: long.length,
  headings: 180 / o.step,
  score: metric(solution),
  ms: performance.now() - t,
  peakKiB: process.resourceUsage().maxRSS,
}
const median = methods.map((_, i) => timings.map((a) => a[i]).sort((a, b) => a - b)[2])
const counts = {
  strict: rows.filter((r) => r.optimal && r.optimal[1] < r.greedy[1]).length,
  feasible: rows.filter((r) => r.optimal).length,
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      arch: process.arch,
      os: process.platform,
      river,
      variation,
      seed,
      rows,
      counts,
      methods,
      timings,
      median,
      stress,
    },
    null,
    2,
  ),
)
assert(stress.ms < 5000 && stress.peakKiB < 524288)
