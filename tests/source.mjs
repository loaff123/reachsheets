// Reconstruct the ordered line from the USGS NLDI response on stdin.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const input = JSON.parse(fs.readFileSync(0, 'utf8'))
const order = [
  17865278, 17864538, 17865286, 17864594, 17864626, 17864652, 17865304, 17864670, 17864668, 17864756,
]
const line = []
assert.equal(input.features.length, order.length)
for (const id of order) {
  const g = input.features.find((f) => f.properties.nhdplus_comid === id).geometry
  assert.equal(g.type, 'LineString')
  if (line.length) assert.deepEqual(line.at(-1), g.coordinates[0])
  line.push(...g.coordinates.slice(line.length ? 1 : 0))
}
console.log(JSON.stringify({ type: 'LineString', coordinates: line }))
