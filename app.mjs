import { parse, plan, defaults } from './model.mjs'
import { solve } from './engine.mjs'
import { geo, frames, ledger, compare } from './geo.mjs'
import { km, sheet, book } from './sheet.mjs'
import { overview } from './view.mjs'
const $ = (id) => document.getElementById(id)
let zh = false,
  example,
  line,
  m,
  list = [],
  index = 0,
  stats,
  serial = 0
const t = (en, cn) => (zh ? cn : en)
const error = (code) =>
  ({
    geometry: t(
      'Open a single GeoJSON LineString or a Feature with one line.',
      '请导入单个 GeoJSON LineString 或包含一条线的 Feature。',
    ),
    coordinate: t(
      'Use longitude, latitude pairs within 65° of the equator.',
      '请用经度、纬度坐标，纬度不超过 65°。',
    ),
    duplicate: t('Remove consecutive identical points.', '请移除连续重复点。'),
    extent: t(
      'The local projection supports a bounding diagonal up to 80 km.',
      '局部投影要求外接矩形对角线不超过 80 公里。',
    ),
    dateline: t('The page could cross the date line.', '图幅可能跨越日期变更线。'),
    size: t('Use a file of 2 MiB or less.', '请使用不超过 2 MiB 的文件。'),
    stations: t('Use 2–30,000 stations after interpolation.', '插值后需要 2 至 30,000 个站点。'),
    budget: t(
      'Work limit reached. Increase the spacing or angle step, or use a shorter line.',
      '计算超限，请增大站距或角度步长，或缩短线路。',
    ),
    zones: t(
      'Use up to 100 ordered intervals within the route length.',
      '最多可用 100 个区段，起止距离须有序且在线路内。',
    ),
    print: t(
      'Print limit reached. Use individual sheets or a smaller scale.',
      '超出打印限制，请逐页下载或缩小比例尺。',
    ),
    verification: t('Coverage check failed. No new plan applied.', '覆盖检查失败，未应用新方案。'),
    load: t(
      'Could not load the example. Use HTTP or open a local line.',
      '示例加载失败，请使用 HTTP 服务或导入本地线路。',
    ),
  })[code] ?? t('Invalid data. Check the GeoJSON file.', '数据无效，请检查 GeoJSON 文件。')
const ids = ['scale', 'buffer', 'overlap', 'step', 'spacing']
function controls() {
  document.documentElement.lang = t('en', 'zh-CN')
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(...el.dataset.t.split('|'))
  for (const el of document.querySelectorAll('[data-a]'))
    el.setAttribute('aria-label', t(...el.dataset.a.split('|')))
  $('lang').textContent = t('简中', 'English')
  const opts = [
    [1000, 2500, 5000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000],
    [0, 25, 50, 100, 150, 250, 350, 500, 750, 1000],
    [0, 50, 100, 200, 400, 600, 800, 1000, 1500, 2000],
    [1, 2, 5, 10, 15, 30, 45, 90, 180],
    [10, 25, 50, 100, 250, 500, 1000],
  ]
  ids.forEach((id, k) => {
    $(id).replaceChildren(
      ...opts[k].map(
        (v) =>
          new Option(
            id === 'scale'
              ? '1:' + v.toLocaleString('en-US')
              : id === 'step'
                ? v === 180
                  ? t('North up', '北向上')
                  : v + '°'
                : v,
            v,
          ),
      ),
    )
    $(id).value = m?.settings[id] ?? defaults[id]
  })
}
const button = (value, fn) => {
  const el = document.createElement('button')
  el.textContent = value
  el.onclick = fn
  return el
}
function select(k) {
  index = Math.max(0, Math.min(list.length - 1, k))
  const f = list[index]
  $('page').value = index + 1
  $('prev').disabled = !index
  $('next').disabled = $('protect').disabled = index + 1 >= list.length
  $('page').disabled = !f
  $('preview').innerHTML = f ? sheet(m, f, zh, 'preview') : ''
  if (!f) $('preview').textContent = t('No feasible chain', '没有可行的分幅方案')
  $('details').replaceChildren()
  if (f) {
    const v = f.meta
    for (const [key, value] of [
      [t('Core interval', '本页区间'), km(v.from_m) + ' – ' + km(v.to_m) + ' km'],
      [t('Shared with previous', '与上页重叠'), index ? Math.round(v.shared_prev_m) + ' m' : '—'],
      [t('Frame size', '图框大小'), Math.round(v.width_m) + ' × ' + Math.round(v.height_m) + ' m'],
      [t('Rightward direction', '向右方向'), v.right_deg + '°'],
    ]) {
      const row = document.createElement('div'),
        dt = document.createElement('dt'),
        dd = document.createElement('dd')
      dt.textContent = key
      dd.textContent = value
      row.append(dt, dd)
      $('details').append(row)
    }
  }
  for (const row of $('rows').children) row.classList.toggle('current', row.rowIndex === index + 1)
  overview($('map'), m, list, index, zh)
}
function render() {
  controls()
  if (!m) return
  $('source').textContent =
    line === example
      ? t('Rio Grande · Embudo, NM · USGS', '里奥格兰德河 · 恩布多 · USGS')
      : t('Your local line', '本地线路')
  $('distance').textContent = km(m.d.at(-1)) + ' km'
  $('count').textContent = list.length || '—'
  $('turn').textContent = list.length ? m.solution.turn + '°' : '—'
  const label = (x) =>
    x ? x.pages + t(' sheets', ' 页') + ' / ' + x.turn + '°' : t('infeasible', '无解')
  $('comparison').textContent = list.length
    ? t('North up · ', '固定北向 · ') +
      label(stats.north) +
      t('   |   Farthest first · ', '   |   最远优先 · ') +
      label(stats.greedy)
    : t(
        'No plan fits this grid. Increase the scale denominator, reduce overlap or remove a zone.',
        '当前网格无解。可增大比例尺分母、减少重叠或移除限制。',
      )
  $('tags').replaceChildren(
    ...m.o.zones.map(([l, r], i) => {
      const b = button((l / 1000).toFixed(3) + '–' + (r / 1000).toFixed(3) + ' km ×', () =>
        setZones(m.o.zones.filter((_, k) => i !== k)),
      )
      b.setAttribute('aria-label', t('Remove zone ', '移除区段 ') + b.textContent)
      return b
    }),
  )
  $('add').disabled = false
  $('clear').disabled = !m.o.zones.length
  $('page').replaceChildren(
    ...list.map((_, i) => new Option(t('Sheet ', '分幅 ') + (i + 1) + ' / ' + list.length, i + 1)),
  )
  $('rows').replaceChildren(
    ...list.map(({ meta: v }, i) => {
      const row = document.createElement('tr')
      row.insertCell().append(
        button(i + 1, () => {
          select(i)
          $('map').focus()
        }),
      )
      for (const a of [
        km(v.from_m) + ' → ' + km(v.to_m),
        km(v.start_m) + ' – ' + km(v.end_m),
        i ? Math.round(v.shared_prev_m) : '—',
        v.right_deg + '°',
      ])
        row.insertCell().textContent = a
      return row
    }),
  )
  for (const id of ['geo', 'svg', 'json', 'print']) $(id).disabled = !list.length
  $('paper').replaceChildren()
  select(index)
}
function apply(data, options, k = 0) {
  try {
    const a = plan(data, options)
    if (a.solution?.pages.length > 1500) throw Error('budget')
    const ff = a.solution ? frames(a) : []
    const scores = a.solution ? compare(a, solve) : null
    m = a
    list = ff
    stats = scores
    line = data
    index = k
    $('status').textContent = ''
    render()
  } catch (e) {
    controls()
    $('status').textContent = error(e.message)
  }
}
function setZones(zones) {
  apply(line, { ...m.settings, zones }, index)
}
$('zoneForm').onsubmit = (e) => {
  e.preventDefault()
  if (!m) return
  const [lo, hi] = ['lo', 'hi'].map((id) =>
    /^\d+(\.\d{1,3})?$/.test($(id).value) ? Number($(id).value) * 1000 : NaN,
  )
  if (!(lo <= hi && hi <= m.d.at(-1))) {
    $('status').textContent = error('zones')
    return
  }
  setZones([...m.o.zones, [lo, hi]])
}
$('protect').onclick = () => {
  const d = list[index].meta.to_m
  setZones([...m.o.zones, [Math.max(0, d - 500), Math.min(m.d.at(-1), d + 500)]])
}
$('clear').onclick = () => setZones([])
$('map').onclick = (e) => {
  const group = e.target.closest('[data-k]')
  if (group) select(+group.dataset.k)
}
$('map').onkeydown = (e) => {
  if (!m || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  select(
    e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : index + (e.key === 'ArrowLeft' ? -1 : 1),
  )
}
$('next').onclick = () => select(index + 1)
$('prev').onclick = () => select(index - 1)
$('page').onchange = () => select(Number($('page').value) - 1)
$('lang').onclick = () => {
  zh = !zh
  $('status').textContent = ''
  render()
}
$('reset').onclick = () => {
  serial++
  $('zoneForm').reset()
  if (example) apply(example, defaults)
}
for (const id of ids)
  $(id).onchange = () => {
    if (m) apply(line, { ...m.settings, [id]: Number($(id).value) })
  }
$('open').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  const id = ++serial
  try {
    if (file.size > 2097152) throw Error('size')
    const data = parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
    if (id === serial) {
      $('zoneForm').reset()
      apply(data, defaults)
    }
  } catch (err) {
    if (id === serial) $('status').textContent = error(err.message)
  }
}
function save(ext, data, type) {
  const a = document.createElement('a')
  a.download = 'reachsheets.' + ext
  a.href = URL.createObjectURL(new Blob([data], { type }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
$('geo').onclick = () => save('geojson', JSON.stringify(geo(m)), 'application/geo+json')
$('json').onclick = () => save('json', JSON.stringify(ledger(m)), 'application/json')
$('svg').onclick = () => save('svg', sheet(m, list[index], zh), 'image/svg+xml')
function printLayout() {
  try {
    if (!list.length) throw Error('print')
    $('paper').innerHTML = book(m, list, zh)
    return true
  } catch (e) {
    $('status').textContent = error(e.message)
    $('paper').textContent = error(e.message)
    return false
  }
}
$('print').onclick = () => {
  if (printLayout()) window.print()
}
window.onbeforeprint = printLayout
controls()
fetch('./embudo.geojson')
  .then((r) => r.json())
  .then((g) => {
    example = g
    $('reset').disabled = false
    if (!line && !serial) apply(g, defaults)
  })
  .catch(() => {
    $('status').textContent = error('load')
  })
