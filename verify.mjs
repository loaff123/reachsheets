// Geometry check independent of the support queues and optimiser.
// Input points and options have already passed the solver's validation.
export function verify(points, o, solution) {
  const ok = (v) => {
    if (!v) throw Error('verification')
  }
  const d = [0]
  for (let i = 1; i < points.length; i++)
    d.push(d[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const n = d.length - 1,
    half = Math.max(0, o.overlap / 2 - 1e-8)
  ok(Array.isArray(solution?.pages) && solution.pages.length > 0 && solution.pages.length <= n)
  let prev = null,
    turn = 0,
    visits = 0
  for (const p of solution.pages) {
    const { i, j, left, right, angle, center } = p
    visits += right - left + 1
    ok(visits <= 3000000)
    ok(
      [i, j, left, right, angle].every(Number.isInteger) &&
        i === (prev?.j ?? 0) &&
        i < j &&
        j <= n &&
        left >= 0 &&
        left <= i &&
        right >= j &&
        right <= n,
    )
    ok(angle >= 0 && angle < 180 && angle % o.step === 0)
    ok(Array.isArray(center) && center.length === 2 && center.every(Number.isFinite))
    if (prev) {
      ok(!o.zones.some(([l, r]) => d[i] >= l && d[i] <= r))
      ok(d[i] >= half && d[i] + half <= d[n])
      ok(d[left] <= d[i] - half && (left === i || d[left + 1] > d[i] - half))
      ok(d[prev.right] - d[left] >= o.overlap - 1e-6)
      const delta = Math.abs(prev.angle - angle)
      turn += delta > 90 ? 180 - delta : delta
    }
    if (j < n) ok(d[right] >= d[j] + half && (j === right || d[right - 1] < d[j] + half))
    const a = (angle * Math.PI) / 180
    const axes = [
      [Math.cos(a), Math.sin(a), o.width],
      [-Math.sin(a), Math.cos(a), o.height],
    ]
    for (const [x, y, size] of axes)
      for (let k = left; k <= right; k++) {
        const offset = (points[k][0] - center[0]) * x + (points[k][1] - center[1]) * y
        ok(Math.abs(offset) + o.buffer <= size / 2 + 1e-6)
      }
    prev = p
  }
  ok(prev.j === n && solution.turn === turn)
  return true
}
