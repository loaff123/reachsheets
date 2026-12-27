import { demand } from './engine.mjs'
export function frames(model) {
  const { solution, o, d, points, inverse } = model
  demand(solution, 'infeasible')
  let previous
  return solution.pages.map((p, k) => {
    // Lift an axis to a direction so printed neighbours realise the
    // minimum change, even across the 0°/180° seam.
    let a = p.angle
    if (o.step === 180) a = 0
    else if (k === 0) {
      const u = points[p.i],
        v = points[p.j]
      if (
        (v[0] - u[0]) * Math.cos((a * Math.PI) / 180) + (v[1] - u[1]) * Math.sin((a * Math.PI) / 180) <
        0
      )
        a += 180
    } else a += 180 * Math.round((previous - a) / 180)
    previous = a
    const angle = ((a % 360) + 360) % 360,
      r = (angle * Math.PI) / 180,
      c = Math.cos(r),
      s = Math.sin(r)
    const [x, y] = p.center
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ].map(([u, v]) => [
      x + (c * u * o.width - s * v * o.height) / 2,
      y + (s * u * o.width + c * v * o.height) / 2,
    ])
    const gap = k ? d[solution.pages[k - 1].right] - d[p.left] : 0
    return {
      p,
      c,
      s,
      corners,
      meta: {
        page: k + 1,
        prev: k || null,
        next: k + 1 < solution.pages.length ? k + 2 : null,
        from_m: d[p.i],
        to_m: d[p.j],
        start_m: d[p.left],
        end_m: d[p.right],
        shared_prev_m: gap,
        width_m: o.width,
        height_m: o.height,
        buffer_m: o.buffer,
        scale: model.settings.scale,
        axis_deg: p.angle,
        right_deg: angle,
        center_lon: inverse(p.center)[0],
        center_lat: inverse(p.center)[1],
      },
    }
  })
}
export function geo(model) {
  return {
    type: 'FeatureCollection',
    features: frames(model).map((f) => ({
      type: 'Feature',
      properties: f.meta,
      geometry: { type: 'Polygon', coordinates: [f.corners.map(model.inverse)] },
    })),
  }
}
export function ledger(m) {
  return {
    format: 'reachsheets/1',
    settings: m.settings,
    origin: m.origin,
    stations: m.points.length,
    length_m: m.d.at(-1),
    solution: m.solution,
  }
}
export function compare(m, solve) {
  const metric = (s) => (s ? { pages: s.pages.length, turn: s.turn } : null)
  return {
    optimal: metric(m.solution),
    greedy: metric(solve(m.points, m.o, 'greedy')),
    north: metric(solve(m.points, { ...m.o, step: 180 })),
  }
}
