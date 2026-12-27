// Index map. Both axes use the same projected units per screen pixel.
export function overview(svg, m, list, index, zh) {
  const w = 530,
    h = 490
  const framePoints = list.flatMap((f) => f.corners)
  const pts = [...m.points, ...framePoints]
  let a = Infinity,
    b = -Infinity,
    c = Infinity,
    d = -Infinity
  for (const [x, y] of pts) {
    a = Math.min(a, x)
    b = Math.max(b, x)
    c = Math.min(c, y)
    d = Math.max(d, y)
  }
  const scale = Math.min((w - 94) / (b - a), (h - 88) / (d - c))
  const pos = ([x, y]) => [w / 2 + (x - (a + b) / 2) * scale, h / 2 - (y - (c + d) / 2) * scale]
  const coords = (p) =>
    p
      .map((q) =>
        pos(q)
          .map((x) => x.toFixed(2))
          .join(','),
      )
      .join(' ')
  const tag = (x, y, txt, color = '#24453c', size = 15) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="middle" font-size="' +
    size +
    '" fill="' +
    color +
    '" font-weight="650">' +
    txt +
    '</text>'
  let html =
    '<defs><pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="#ccd6c7"/></pattern></defs><rect width="530" height="490" fill="url(#dots)"/>'
  const unit = 10 ** Math.floor(Math.log10(120 / scale))
  const length = unit * scale > 40 ? unit : unit * 2
  const px = length * scale
  html +=
    '<path d="M25 455v6h' +
    px +
    'v-6" fill="none" stroke="#26483f" stroke-width="2"/>' +
    tag(25 + px / 2, 447, length >= 1000 ? length / 1000 + ' km' : Number(length.toPrecision(3)) + ' m')
  html += '<path d="M32 39L24 62L32 57L40 62Z" fill="#113c36"/>' + tag(32, 29, 'N')
  const frame = (f, i) => {
    const selected = i === index
    return (
      '<g data-k="' +
      i +
      '"><polygon points="' +
      coords(f.corners) +
      '" fill="' +
      (selected ? '#ffba75' : '#fff') +
      '" fill-opacity="' +
      (selected ? 0.7 : 0.43) +
      '" stroke="' +
      (selected ? '#9f361e' : '#5f887e') +
      '" stroke-width="' +
      (selected ? 2.8 : 1.4) +
      '"/></g>'
    )
  }
  for (let i = 0; i < list.length; i++) if (i !== index) html += frame(list[i], i)
  if (list.length) html += frame(list[index], index)
  html +=
    '<g pointer-events="none" fill="none" stroke-linejoin="round" stroke-linecap="round"><polyline points="' +
    coords(m.points) +
    '" stroke="#08787f" stroke-width="3.8"/>'
  for (const [l, r] of m.o.zones) {
    const i = m.d.findIndex((x) => x >= l),
      j = m.d.findLastIndex((x) => x <= r)
    if (i >= 0 && i <= j)
      html +=
        '<polyline points="' +
        coords(m.points.slice(i, j + 1)) +
        '" stroke="#992f49" stroke-width="6" stroke-dasharray="5 5"/>'
  }
  html += '</g>'
  // Draw badges above the route so the numbered control stays legible.
  for (const [i, f] of list.entries())
    if (list.length < 28 || i === index) {
      const [x, y] = pos(f.p.center)
      html +=
        '<g data-k="' +
        i +
        '"><circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="12" fill="' +
        (i === index ? '#a33b13' : '#164d44') +
        '" stroke="white" stroke-width="1.5"/>' +
        tag(x, y, i + 1, 'white', 14) +
        '</g>'
    }
  for (const [i, label] of [
    [0, zh ? '起点' : 'Start'],
    [m.points.length - 1, zh ? '终点' : 'End'],
  ]) {
    const [x, y] = pos(m.points[i])
    html +=
      '<g pointer-events="none"><circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="5" stroke="white" stroke-width="2" fill="#123f3b"/>' +
      tag(x, y + (y < h / 2 ? -12 : 23), label) +
      '</g>'
  }
  svg.setAttribute('viewBox', '0 0 530 490')
  svg.innerHTML = html
}
