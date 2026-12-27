import { demand } from './engine.mjs'
export const km = (x) => (x / 1000).toFixed(2)
const num = (x) => x.toFixed(3)
const pair = (x, y) => num(x) + ',' + num(y)
export function sheet(m, f, zh = false, prefix = '') {
  const { p, c, s, meta } = f,
    { points, d, o, inverse } = m
  const t = (en, cn) => (zh ? cn : en)
  const scale = 1000 / m.settings.scale
  const loc = ([x, y]) => {
    const u = x - p.center[0],
      v = y - p.center[1]
    return [135 + (u * c + v * s) * scale, 91 + (u * s - v * c) * scale]
  }
  const path = (i, j) =>
    'M' +
    points
      .slice(i, j + 1)
      .map((v) => pair(...loc(v)))
      .join('L')
  const route = path(p.left, p.right)
  const frame = meta.page,
    count = m.solution.pages.length
  const core = path(p.i, p.j)
  const title =
    t('CORRIDOR', '线路') + '   /   ' + String(frame).padStart(2, '0') + '   ' + t('of ', '/ ') + count
  const grid = []
  // The grid is centred in page coordinates. It is a distance reference.
  const unit = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((u) => u * scale >= 25)
  const size = unit * scale
  for (let i = -4; i <= 4; i++) {
    grid.push('M' + num(135 + i * size) + ' 16v150', 'M15 ' + num(91 + i * size) + 'h240')
  }
  let marks = ''
  for (const [idx, fill, letter] of [
    [p.i, '#065859', 'A'],
    [p.j, '#9f361e', 'B'],
  ]) {
    const [x, y] = loc(points[idx])
    marks +=
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="1.45" fill="' +
      fill +
      '" stroke="white" stroke-width=".4"/>'
    marks += txt(
      Math.min(251, Math.max(19, x + 3)),
      Math.min(162, Math.max(21, y - 2)),
      letter,
      3.8,
      'middle',
      fill,
    ).replace('<text ', '<text stroke="white" stroke-width=".9" paint-order="stroke" ')
  }
  function txt(x, y, label, size = 3.1, anchor = 'start', color = '#183a41') {
    return (
      '<text x="' +
      x +
      '" y="' +
      y +
      '" text-anchor="' +
      anchor +
      '" fill="' +
      color +
      '" font-size="' +
      size +
      '">' +
      label +
      '</text>'
    )
  }
  const format = (i) =>
    inverse(points[i])
      .map((v) => v.toFixed(5))
      .join(', ')
  const info =
    frame > 1
      ? t('Shared with previous ', '与前页重叠 ') + Math.round(meta.shared_prev_m) + ' m'
      : t('First sheet', '起始页')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="270mm" height="184mm" viewBox="0 0 270 184" font-family="system-ui,sans-serif" font-weight="600" role="img" aria-label="' +
    title +
    '">' +
    '<defs><clipPath id="box' +
    prefix +
    frame +
    '"><rect x="15" y="16" width="240" height="150"/></clipPath></defs>' +
    '<rect width="270" height="184" fill="white"/>' +
    txt(15, 8, title, 5) +
    txt(15, 13, 'ReachSheets · 1:' + m.settings.scale, 3) +
    txt(135, 8, km(d[p.i]) + ' – ' + km(d[p.j]) + ' km', 5, 'middle') +
    txt(135, 13, info, 3, 'middle') +
    txt(255, 8, t('Grid ', '网格 ') + unit + ' m', 3.5, 'end') +
    txt(255, 13, t('Buffer ', '缓冲 ') + o.buffer + ' m', 3, 'end') +
    '<g clip-path="url(#box' +
    prefix +
    frame +
    ')"><rect x="15" y="16" width="240" height="150" fill="#f9fbf8"/>' +
    '<path d="' +
    grid.join('') +
    '" stroke="#baccc4" stroke-width=".2"/>' +
    '<g fill="none" stroke-linecap="round" stroke-linejoin="round">' +
    (o.buffer
      ? '<path d="' + route + '" stroke="#c8e7df" stroke-width="' + 2 * o.buffer * scale + '"/>'
      : '') +
    '<path d="' +
    route +
    '" stroke="#af4b26" stroke-width=".9" stroke-dasharray="1.7 1.2"/>' +
    '<path d="' +
    core +
    '" stroke="#005b67" stroke-width="1.1"/></g></g>' +
    marks +
    '<rect x="15" y="16" width="240" height="150" fill="none" stroke="#416769" stroke-width=".3"/>' +
    '<g transform="translate(7.5 28) rotate(' +
    meta.right_deg +
    ')"><path fill="#123e45" d="M0 -6L2.4 4L0 2L-2.4 4Z"/></g>' +
    txt(7.5, 19, 'N', 3.3, 'middle') +
    txt(15, 172, 'A  ' + format(p.i), 3.2) +
    txt(15, 178, 'B  ' + format(p.j), 3.2) +
    txt(135, 172, t('Longitude, latitude · WGS84', '经度、纬度 · WGS84'), 3, 'middle') +
    txt(135, 178, t('Planning diagram · no basemap', '规划示意图 · 无底图'), 3, 'middle') +
    '<path d="M' +
    num(255 - size) +
    ' 173v-2h' +
    num(size) +
    'v2" stroke="#123e45" fill="none" stroke-width=".6"/>' +
    txt(255, 178, unit + ' m', 3.4, 'end') +
    '</svg>'
  )
}
export function book(m, frames, zh) {
  demand(
    frames.length <= 150 && frames.reduce((n, f) => n + f.p.right - f.p.left + 1, 0) <= 160000,
    'print',
  )
  return frames.map((f) => sheet(m, f, zh)).join('')
}
