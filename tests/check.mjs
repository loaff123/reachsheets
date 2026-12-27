import assert from 'node:assert/strict'
import fs from 'node:fs'
import { solve } from '../engine.mjs'
import { parse, defaults, prepare, plan } from '../model.mjs'
import { frames, geo, ledger } from '../geo.mjs'
import { verify } from '../verify.mjs'
import { book, sheet } from '../sheet.mjs'
const g = parse(fs.readFileSync('embudo.geojson', 'utf8'))
const m = plan(g),
  s = m.solution
assert.equal(m.line.length, 334)
assert.equal(m.points.length, 586)
assert.equal(s.pages.length, 9)
assert.equal(s.turn, 50)
assert.deepEqual(s, solve(m.points, m.o, 'scan'))
assert.deepEqual(plan({ type: 'Feature', properties: { name: 'discard' }, geometry: g }).solution, s)
const out = geo(m),
  fsheets = frames(m)
assert.equal(out.features.length, 9)
assert.equal(ledger(m).stations, 586)
assert.equal(book(m, fsheets).match(/<svg /g).length, 9)
assert.match(sheet(m, fsheets[0]), /width="270mm" height="184mm"/)
assert.throws(() => book(m, Array(151).fill(fsheets[0])), /print/)
let rotation = 0
for (const [k, f] of out.features.entries()) {
  const props = f.properties,
    ring = f.geometry.coordinates[0]
  assert.deepEqual(ring[0], ring[4])
  assert.equal(props.page, k + 1)
  const xy = ring.map(([u, v]) => [
    (((u - m.origin[0]) * Math.cos((m.origin[1] * Math.PI) / 180) * Math.PI) / 180) * 6371008.8,
    (((v - m.origin[1]) * Math.PI) / 180) * 6371008.8,
  ])
  let area = 0
  for (let i = 0; i < 4; i++) {
    const [a, b] = xy[i],
      [c, d] = xy[i + 1]
    area += a * d - b * c
    assert(Math.abs(Math.hypot(c - a, d - b) - (i % 2 ? m.o.height : m.o.width)) < 1e-6)
    for (const [x, y] of m.points.slice(fsheets[k].p.left, fsheets[k].p.right + 1)) {
      assert(((c - a) * (y - b) - (d - b) * (x - a)) / Math.hypot(c - a, d - b) >= m.o.buffer - 1e-6)
    }
  }
  assert(area > 0)
  if (k) {
    assert(props.shared_prev_m >= m.o.overlap)
    const a = Math.abs(props.right_deg - out.features[k - 1].properties.right_deg)
    rotation += Math.min(a, 360 - a)
  }
}
assert.equal(rotation, s.turn)
const z = m.d[s.pages[0].j]
const other = plan(g, { ...defaults, zones: [[z - 500, z + 500]] })
assert(other.solution.pages.every((p) => Math.abs(m.d[p.j] - z) > 500))
assert.equal(plan(g, { ...defaults, zones: [[0, 50000]] }).solution, null)
for (const alter of [
  (v) => v.turn++,
  (v) => (v.pages[1].center[0] += 9000),
  (v) => v.pages[1].left++,
  (v) => (v.pages[2].angle += 1),
  (v) => v.pages.pop(),
  (v) => v.pages[0].j++,
]) {
  const copy = structuredClone(s)
  alter(copy)
  assert.throws(() => verify(m.points, m.o, copy))
}
const demo = [
    [0, 0],
    [3, 4],
    [8, 0],
    [3, 10],
  ],
  o = { width: 14, height: 8, buffer: 1, step: 90, overlap: 0, zones: [] }
assert.equal(solve(demo, o, 'greedy').turn, 90)
assert.equal(solve(demo, o).turn, 0)
for (const points of [
  [
    [0, 0],
    [0, 0],
  ],
  [
    [0, 70],
    [1, 70],
  ],
  [
    [179.99, 0],
    [-179.9, 0],
  ],
  [
    [0, 0],
    [0, 2],
  ],
  [
    [0, 0],
    [null, 0],
  ],
  [],
  [
    [0, 0],
    [0, 0, 4],
  ],
])
  assert.throws(() => prepare({ type: 'LineString', coordinates: points }))
for (const opts of [
  { step: 7 },
  { buffer: -1 },
  { scale: 0 },
  { spacing: 0 },
  { zones: [[900, 50]] },
  { extra: 2 },
])
  assert.throws(() => plan(g, { ...defaults, ...opts }))
assert.throws(() => parse('{bad'))
assert.throws(
  () =>
    solve(
      Array.from({ length: 20000 }, (_, i) => [i, 0]),
      { ...o, width: 10001, height: 5000, step: 180, buffer: 0, overlap: 10000 },
    ),
  /budget/,
)
assert.throws(
  () =>
    solve(
      Array.from({ length: 15000 }, (_, i) => [i, 0]),
      { ...o, step: 1 },
    ),
  /budget/,
)
console.log(
  'Verified station chain, frame polygons, buffered line, print turns, protected zones, greedy counterexample, 6 corrupt plans and bounded work',
)
