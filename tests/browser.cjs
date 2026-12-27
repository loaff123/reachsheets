const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const { chromium } = require('playwright')

const prefix = '/reachsheets/'
const root = process.env.STATIC_ROOT || path.resolve(__dirname, '..')
const capture = process.env.CAPTURE
const hosted = process.argv[2]
const files = new Set([
  'index.html',
  'site.css',
  'app.mjs',
  'engine.mjs',
  'model.mjs',
  'geo.mjs',
  'sheet.mjs',
  'verify.mjs',
  'view.mjs',
  'embudo.geojson',
  'NOTICE.md',
  'LICENSE',
])
const types = {
  mjs: 'text/javascript',
  css: 'text/css',
  html: 'text/html',
  geojson: 'application/geo+json',
}
const server = http.createServer((req, res) => {
  const name = req.url.slice(prefix.length) || 'index.html'
  if (req.method !== 'GET' || !req.url.startsWith(prefix) || !files.has(name))
    return res.writeHead(404).end()
  res.setHeader('Content-Type', types[name.split('.').at(-1)] || 'text/plain')
  res.end(fs.readFileSync(path.join(root, name)))
})
const fixture = fs.readFileSync(path.join(__dirname, '..', 'embudo.geojson'))

function checkDownloads(ledger, collection, model) {
  assert.equal(ledger.format, 'reachsheets/1')
  assert.equal(ledger.solution.turn, 50)
  assert.equal(ledger.stations, model.points.length)
  assert.equal(ledger.solution.pages.length, 9)
  assert.equal(collection.type, 'FeatureCollection')
  assert.equal(collection.features.length, 9)
  const [lon, lat] = model.origin
  const rad = Math.PI / 180
  const metres = 6371008.8 * rad
  const toXY = ([x, y]) => [(x - lon) * metres * Math.cos(lat * rad), (y - lat) * metres]
  const delta = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  let rotation = 0
  for (const [index, feature] of collection.features.entries()) {
    const meta = feature.properties
    const page = ledger.solution.pages[index]
    assert.equal(feature.geometry.type, 'Polygon')
    assert.equal(meta.page, index + 1)
    assert.equal(meta.scale, 20000)
    assert.equal(meta.axis_deg, page.angle)
    assert(Math.abs(meta.to_m - model.d[page.j]) < 1e-6)
    if (index) {
      const prior = collection.features[index - 1].properties
      assert(Math.abs(meta.from_m - prior.to_m) < 1e-6)
      assert(prior.end_m - meta.start_m >= 600 - 1e-6)
      const diff = Math.abs(meta.right_deg - prior.right_deg)
      rotation += Math.min(diff, 360 - diff)
    }
    const ring = feature.geometry.coordinates[0].map(toXY)
    assert.equal(ring.length, 5)
    assert.deepEqual(ring[0], ring[4])
    for (let k = 0; k < 4; k++) {
      const [x, y] = ring[k],
        [u, v] = ring[k + 1]
      const len = delta(ring[k], ring[k + 1])
      assert(Math.abs(len - (k % 2 ? 3000 : 4800)) < 1e-5)
      // The inward distance from each edge must include the full corridor buffer.
      for (let i = page.left; i <= page.right; i++) {
        const [a, b] = model.points[i]
        assert(((u - x) * (b - y) - (v - y) * (a - x)) / len >= 250 - 1e-5)
      }
    }
  }
  assert.equal(rotation, 50)
}

async function run(browser, url, width, model) {
  const mobile = width < 500
  const p = await browser.newPage({
    viewport: { width, height: mobile ? 844 : 940 },
    isMobile: mobile,
    hasTouch: mobile,
  })
  p.setDefaultTimeout(24000)
  const errors = [],
    issues = [],
    requests = []
  p.on('pageerror', (event) => errors.push(event.message))
  p.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text())
  })
  p.on('requestfailed', (r) => errors.push([r.url(), r.failure()?.errorText]))
  p.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push([r.url(), r.status()])
  })
  p.on('request', (r) => requests.push([r.method(), r.url()]))
  const get = (id) => p.locator('#' + id)
  const click = (id) => (mobile ? get(id).tap() : get(id).click())
  const textOf = async (id) => (await get(id).textContent()).trim()
  const count = (n) =>
    p.waitForFunction(
      (target) => document.querySelector('#count')?.textContent.trim() === target,
      String(n),
    )
  const current = async (n) => assert.equal(await get('page').inputValue(), String(n))
  async function scan(name) {
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow at ' + name,
    )
    const violations = await p.evaluate(async () => {
      const audit = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
      })
      return audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])
    })
    if (violations.length) issues.push({ name, violations })
    if (capture)
      await p.screenshot({ path: path.join(capture, width + '-' + name + '.png'), fullPage: true })
  }
  async function download(id) {
    const event = p.waitForEvent('download')
    await click(id)
    const file = await event
    const ext = id === 'geo' ? 'geojson' : id
    assert(
      file
        .suggestedFilename()
        .toLowerCase()
        .endsWith('.' + ext),
    )
    return fs.readFileSync(await file.path(), 'utf8')
  }
  const record = async () => JSON.parse(await download('json'))
  const upload = (buffer) =>
    get('file').setInputFiles({
      name: 'local-test.geojson',
      mimeType: 'application/geo+json',
      buffer,
    })
  try {
    await p.goto(url)
    await count(9)
    await p.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
    await scan('demo')
    assert.equal(await textOf('turn'), '50°')
    await current(1)
    const ledger = await record()
    const polygons = JSON.parse(await download('geo'))
    checkDownloads(ledger, polygons, model)
    if (capture) {
      fs.writeFileSync(path.join(capture, width + '-ledger.json'), JSON.stringify(ledger))
      fs.writeFileSync(path.join(capture, width + '-frames.geojson'), JSON.stringify(polygons))
    }
    const svg = await download('svg')
    assert(
      await p.evaluate((raw) => {
        const doc = new DOMParser().parseFromString(raw, 'image/svg+xml')
        return (
          doc.documentElement.localName === 'svg' &&
          !doc.querySelector('parsererror') &&
          !!doc.querySelector('path') &&
          doc.documentElement.getAttribute('width') === '270mm' &&
          doc.documentElement.getAttribute('height') === '184mm'
        )
      }, svg),
    )
    if (!hosted && !mobile && capture) {
      await p.evaluate(() => {
        window.print = () => {
          window.printCalled = true
        }
      })
      await click('print')
      await p.waitForFunction(() => window.printCalled)
      await p.pdf({
        path: path.join(capture, 'atlas.pdf'),
        preferCSSPageSize: true,
        printBackground: true,
      })
    }
    await click('next')
    await current(2)
    await click('prev')
    await current(1)
    await get('map').press('ArrowRight')
    await current(2)
    assert.notEqual(await download('svg'), svg)
    await get('map').press('ArrowLeft')
    await current(1)
    await get('page').selectOption('9')
    await current(9)
    await click('reset')
    await current(1)
    const third = p.locator('#map [data-k="2"]:has(circle)')
    if (mobile) await third.tap()
    else await third.click()
    await current(3)
    await get('map').press('Home')
    await current(1)
    await click('add')
    const kept = await record()
    assert.deepEqual(kept.settings.zones, [[4000, 6000]])
    assert.equal(kept.solution.turn, 90)
    assert.equal(kept.solution.pages.length, 9)
    await click('clear')
    await click('protect')
    const revised = await record()
    const oldEnd = polygons.features[0].properties.to_m
    assert.equal(revised.settings.zones.length, 1)
    const [lo, hi] = revised.settings.zones[0]
    assert(Math.abs(lo - (oldEnd - 500)) < 1 && Math.abs(hi - (oldEnd + 500)) < 1)
    for (const page of revised.solution.pages.slice(1)) {
      const gap = model.d[page.i]
      assert(gap < lo || gap > hi)
    }
    await click('clear')
    assert.deepEqual((await record()).settings.zones, [])
    await get('scale').selectOption('30000')
    await count(6)
    await click('reset')
    await count(9)
    await get('step').selectOption('180')
    await count(15)
    assert(JSON.parse(await download('geo')).features.every((f) => f.properties.right_deg === 0))
    await get('scale').selectOption('1000')
    await count('—')
    for (const id of ['geo', 'json', 'svg', 'print']) assert(await get(id).isDisabled())
    await click('reset')
    await count(9)
    await click('lang')
    assert.match(await p.locator('html').getAttribute('lang'), /^zh/)
    await scan('zh')
    const before = await textOf('source')
    const status = await textOf('status')
    await upload(Buffer.from('{"type":"LineString","coordinates":[[0,0],[0,0]]}'))
    await p.waitForFunction((previous) => {
      const current = document.querySelector('#status').textContent.trim()
      return current && current !== previous
    }, status)
    await scan('invalid')
    await upload(fixture)
    await p.waitForFunction(
      (previous) => document.querySelector('#source').textContent.trim() !== previous,
      before,
    )
    await count(9)
    assert.equal((await record()).solution.turn, 50)
    await upload(
      Buffer.from(
        JSON.stringify({
          type: 'Feature',
          properties: { name: '<b>private</b>' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [144.95, -37.81],
              [144.96, -37.81],
            ],
          },
        }),
      ),
    )
    await count(1)
    assert.equal((await record()).solution.turn, 0)
    assert(!JSON.stringify(await record()).includes('private'))
    assert(await get('protect').isDisabled())
    await p.reload()
    await count(9)
    assert.equal(await textOf('turn'), '50°')
    assert(requests.every(([method, u]) => method === 'GET' && u.startsWith(url)))
    assert.deepEqual(errors, [])
    assert.deepEqual(issues, [])
  } finally {
    console.log(JSON.stringify({ width, requests: requests.length, errors, issues }))
    await p.close()
  }
}

async function main() {
  const { plan } = await import('../model.mjs')
  const model = plan(JSON.parse(fixture.toString('utf8')))
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
  try {
    let url = hosted
    if (!url) {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
      url = 'http://127.0.0.1:' + server.address().port + prefix
    }
    if (capture) fs.mkdirSync(capture, { recursive: true })
    for (const width of [1280, 390]) await run(browser, url, width, model)
  } finally {
    await browser.close()
    if (server.listening) server.close()
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
