// Projected metres. Page axes are unoriented directions on a 180° circle.
export const EPS = 1e-7
export const angleCost = (a, b) => Math.min(Math.abs(a - b), 180 - Math.abs(a - b))
export const demand = (ok, msg) => {
  if (!ok) throw Error(msg)
}
const between = (x, lo, hi) => Number.isFinite(x) && x >= lo && x <= hi
export function distances(points) {
  demand(Array.isArray(points) && points.length >= 2 && points.length <= 30000, 'stations')
  const d = new Float64Array(points.length)
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    demand(Array.isArray(p) && p.length === 2 && p.every((x) => between(x, -1e7, 1e7)), 'point')
    if (i) {
      const q = points[i - 1]
      d[i] = d[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1])
      demand(d[i] > d[i - 1], 'duplicate')
    }
  }
  return d
}
function prepare(points, o) {
  const d = distances(points)
  demand(
    o &&
      between(o.width, 1, 100000) &&
      between(o.height, 1, 100000) &&
      between(o.buffer, 0, 100000) &&
      between(o.overlap, 0, 1e7),
    'dimensions',
  )
  demand(Number.isInteger(o.step) && o.step > 0 && 180 % o.step === 0, 'step')
  demand(
    Array.isArray(o.zones) &&
      o.zones.length <= 100 &&
      o.zones.every(
        (z) => Array.isArray(z) && z.length === 2 && between(z[0], 0, 1e10) && between(z[1], z[0], 1e10),
      ),
    'zones',
  )
  const half = Math.max(0, o.overlap / 2 - 1e-8),
    last = d.length - 1,
    m = 180 / o.step
  demand(m * d.length <= 1800000, 'budget')
  const ids = [],
    left = [],
    right = []
  let lo = 0,
    hi = 0
  for (let i = 0; i <= last; i++) {
    if (
      i > 0 &&
      i < last &&
      (d[i] < half || d[i] + half > d[last] || o.zones.some(([a, b]) => a <= d[i] && d[i] <= b))
    )
      continue
    while (lo < i && d[lo + 1] <= d[i] - half) lo++
    while (hi < last && d[hi] < d[i] + half) hi++
    ids.push(i)
    left.push(i === 0 ? 0 : lo)
    right.push(i === last ? last : hi)
  }
  return { points, o, ids, left, right, m }
}
function basis(angle) {
  const a = (angle * Math.PI) / 180
  return [Math.cos(a), Math.sin(a)]
}
// For a fixed heading find the furthest usable end from every start.
// Four monotone queues maintain the support box as both ends advance.
function reaches({ points, o, ids, left, right }, h) {
  const [c, s] = basis(h * o.step),
    n = points.length
  const w = o.width - 2 * o.buffer + EPS,
    b = o.height - 2 * o.buffer + EPS
  const x = new Float64Array(n),
    y = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const [u, v] = points[i]
    x[i] = u * c + v * s
    y[i] = v * c - u * s
  }
  const lowX = new Int32Array(n),
    highX = new Int32Array(n),
    lowY = new Int32Array(n),
    highY = new Int32Array(n)
  let a0 = 0,
    a1 = 0,
    b0 = 0,
    b1 = 0,
    c0 = 0,
    c1 = 0,
    d0 = 0,
    d1 = 0,
    end = 0,
    j = -1
  const far = new Int32Array(ids.length)
  for (let k = 0; k < ids.length; k++) {
    const l = left[k]
    while (a0 < a1 && lowX[a0] < l) a0++
    while (b0 < b1 && highX[b0] < l) b0++
    while (c0 < c1 && lowY[c0] < l) c0++
    while (d0 < d1 && highY[d0] < l) d0++
    end = Math.max(l, end)
    for (; end < n; end++) {
      const u = x[end],
        v = y[end]
      if (
        end > l &&
        (Math.max(u, x[highX[b0]]) - Math.min(u, x[lowX[a0]]) > w ||
          Math.max(v, y[highY[d0]]) - Math.min(v, y[lowY[c0]]) > b)
      )
        break
      while (a1 > a0 && x[lowX[a1 - 1]] >= u) a1--
      while (b1 > b0 && x[highX[b1 - 1]] <= u) b1--
      while (c1 > c0 && y[lowY[c1 - 1]] >= v) c1--
      while (d1 > d0 && y[highY[d1 - 1]] <= v) d1--
      lowX[a1++] = highX[b1++] = lowY[c1++] = highY[d1++] = end
    }
    while (j + 1 < ids.length && right[j + 1] < end) j++
    far[k] = j
  }
  return far
}
function page(model, k, j, h) {
  const { points, o, ids, left, right } = model
  model.visits = (model.visits ?? 0) + right[j] - left[k] + 1
  demand(model.visits <= 3000000, 'budget')
  const angle = h * o.step,
    [c, s] = basis(angle)
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity
  for (let t = left[k]; t <= right[j]; t++) {
    const [u, v] = points[t],
      x = u * c + v * s,
      y = v * c - u * s
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const x = (x0 + x1) / 2,
    y = (y0 + y1) / 2
  return {
    i: ids[k],
    j: ids[j],
    angle,
    left: left[k],
    right: right[j],
    center: [x * c - y * s, x * s + y * c],
  }
}
function greedy(model, far) {
  let k = 0,
    prev = -1,
    turn = 0
  const pages = []
  while (k < model.ids.length - 1) {
    let target = k,
      best = Infinity,
      h = -1
    for (let a = 0; a < far.length; a++) {
      const penalty = prev === -1 ? 0 : angleCost(prev, a * model.o.step)
      if (far[a][k] > target || (far[a][k] === target && penalty < best)) {
        target = far[a][k]
        best = penalty
        h = a
      }
    }
    if (target <= k) return null
    pages.push(page(model, k, target, h))
    prev = h * model.o.step
    turn += best
    k = target
  }
  return { turn, pages }
}
// Relax both directions around the ring twice. Each edge costs one
// angular step. owner traces the chosen outgoing axis for reconstruction.
function turns(cost, owner, step) {
  const m = cost.length
  for (let dir of [1, -1]) {
    let i = 0
    for (let k = 0; k < 2 * m; k++) {
      const j = (i + dir + m) % m
      if (cost[i] + step < cost[j]) {
        cost[j] = cost[i] + step
        owner[j] = owner[i]
      }
      i = j
    }
  }
}
export function solve(points, o, method = 'optimal') {
  const model = prepare(points, o),
    { m, ids } = model,
    L = ids.length
  demand(['optimal', 'greedy', 'scan'].includes(method), 'method')
  demand(method !== 'scan' || L * L * m <= 60000000, 'budget')
  if (2 * o.buffer > Math.min(o.width, o.height) + EPS) return null
  const far = Array.from({ length: m }, (_, h) => reaches(model, h))
  if (method === 'greedy') return greedy(model, far)
  // A page outweighs every possible difference in cumulative turns.
  const unit = 90 * L + 1,
    next = new Int32Array(L * m),
    axis = new Uint8Array(L * m)
  const cost = new Float64Array(m),
    owner = new Uint8Array(m)
  const table = new Float64Array(L * m),
    queue = new Int32Array(m * L),
    head = new Int32Array(m),
    tail = new Int32Array(m)
  for (let i = L - 2; i >= 0; i--) {
    for (let h = 0; h < m; h++) {
      const bound = far[h][i],
        q = h * L
      let end = -1,
        value = Infinity
      if (method === 'scan') {
        for (let j = bound; j > i; j--) {
          const v = table[j * m + h]
          if (v < value) {
            end = j
            value = v
          }
        }
      } else {
        // Ends enter in descending order. A later insertion survives
        // longer, so it dominates earlier entries with greater cost.
        let a = head[h],
          b = tail[h]
        while (a < b && queue[q + a] > bound) a++
        if (i + 1 <= bound) {
          const v = table[(i + 1) * m + h]
          while (a < b && table[queue[q + b - 1] * m + h] > v) b--
          queue[q + b++] = i + 1
        }
        head[h] = a
        tail[h] = b
        if (a < b) {
          end = queue[q + a]
          value = table[end * m + h]
        }
      }
      next[i * m + h] = end
      cost[h] = unit + value
      owner[h] = h
    }
    if (i) turns(cost, owner, o.step)
    table.set(cost, i * m)
    axis.set(owner, i * m)
  }
  const score = Math.min(...cost)
  if (!Number.isFinite(score)) return null
  const pages = []
  let i = 0,
    h = cost.indexOf(score)
  while (i < L - 1) {
    h = axis[i * m + h]
    const j = next[i * m + h]
    demand(j > i, 'internal')
    pages.push(page(model, i, j, h))
    i = j
  }
  return { turn: score % unit, pages }
}
