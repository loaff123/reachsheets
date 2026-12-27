import { demand, distances, solve } from './engine.mjs'
import { verify } from './verify.mjs'
export const defaults = { scale: 20000, buffer: 250, overlap: 600, step: 5, spacing: 100, zones: [] }
const deg = Math.PI / 180,
  metres = 6371008.8 * deg
export function lineOf(data) {
  const g = data?.type === 'Feature' ? data.geometry : data
  demand(g?.type === 'LineString' && !Object.hasOwn(data, 'crs') && !Object.hasOwn(g, 'crs'), 'geometry')
  const a = g.coordinates
  demand(Array.isArray(a) && a.length >= 2 && a.length <= 30000, 'stations')
  for (const p of a) {
    demand(
      Array.isArray(p) &&
        (p.length === 2 || p.length === 3) &&
        p.every(Number.isFinite) &&
        Math.abs(p[0]) <= 180 &&
        Math.abs(p[1]) <= 65,
      'coordinate',
    )
  }
  return a.map(([x, y]) => [x, y])
}
export function parse(text) {
  demand(typeof text === 'string' && text.length <= 2 * 1024 * 1024, 'size')
  try {
    return JSON.parse(text)
  } catch {
    throw Error('json')
  }
}
export function prepare(data, settings = defaults) {
  demand(settings && Object.keys(settings).every((k) => Object.hasOwn(defaults, k)), 'settings')
  const { scale, buffer, overlap, step, spacing, zones } = settings
  demand(Number.isInteger(scale) && scale >= 1000 && scale <= 100000, 'scale')
  demand(Number.isInteger(spacing) && spacing >= 10 && spacing <= 1000, 'spacing')
  const line = lineOf(data),
    xs = line.map((p) => p[0]),
    ys = line.map((p) => p[1])
  const lng = (Math.min(...xs) + Math.max(...xs)) / 2,
    lat = (Math.min(...ys) + Math.max(...ys)) / 2
  const fac = metres * Math.cos(lat * deg)
  const inverse = ([x, y]) => [lng + x / fac, lat + y / metres]
  const path = line.map(([u, v]) => [(u - lng) * fac, (v - lat) * metres])
  demand(
    Math.hypot(
      (Math.max(...xs) - Math.min(...xs)) * fac,
      (Math.max(...ys) - Math.min(...ys)) * metres,
    ) <= 80000,
    'extent',
  )
  // Reject complete layouts that could cross the antimeridian.
  demand((180 - Math.max(...xs.map(Math.abs))) * fac > scale * 0.284, 'dateline')
  const points = [path[0]]
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      dx = path[i][0] - x,
      dy = path[i][1] - y
    const n = Math.ceil(Math.hypot(dx, dy) / spacing)
    demand(n > 0, 'duplicate')
    demand(points.length + n <= 30000, 'stations')
    for (let j = 1; j < n; j++) points.push([x + (dx * j) / n, y + (dy * j) / n])
    points.push(path[i])
  }
  const d = distances(points)
  const o = { width: scale * 0.24, height: scale * 0.15, buffer, overlap, step, zones }
  return { points, o, d, inverse, settings, origin: [lng, lat], line }
}
export function plan(data, settings = defaults, method = 'optimal') {
  const m = prepare(data, settings)
  const solution = solve(m.points, m.o, method)
  if (solution) verify(m.points, m.o, solution)
  return { ...m, solution }
}
