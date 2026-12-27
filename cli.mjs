import fs from 'node:fs'
import { solve } from './engine.mjs'
import { parse, defaults, plan } from './model.mjs'
import { compare, ledger, geo, frames } from './geo.mjs'
import { sheet } from './sheet.mjs'
const read = (file) => {
  const stat = fs.statSync(file)
  if (!stat.isFile() || stat.size > 2097152) throw Error('size')
  return parse(new TextDecoder('utf8', { fatal: true }).decode(fs.readFileSync(file)))
}
try {
  const [mode = '--demo', path, settings, idx, ...rest] = process.argv.slice(2)
  if (rest.length || (idx !== undefined && mode !== '--svg')) throw Error('usage')
  const opts = settings ? read(settings) : {}
  if (!opts || typeof opts !== 'object' || Array.isArray(opts)) throw Error('settings')
  const model = plan(read(path ?? new URL('./embudo.geojson', import.meta.url)), {
    ...defaults,
    ...opts,
  })
  const { solution, d, points } = model
  switch (mode) {
    case '--geo':
      console.log(JSON.stringify(geo(model)))
      break
    case '--json':
      console.log(JSON.stringify(ledger(model)))
      break
    case '--svg': {
      const a = frames(model),
        i = Number(idx ?? 1)
      if (!Number.isInteger(i) || i < 1 || i > a.length) throw Error('page')
      console.log(sheet(model, a[i - 1]))
      break
    }
    case '--demo': {
      const stats = compare(model, solve)
      console.log(
        (path ? 'Local line' : 'Rio Grande near Embudo · USGS') +
          ' | ' +
          (d.at(-1) / 1000).toFixed(2) +
          ' km | ' +
          points.length +
          ' stations',
      )
      for (const k of ['north', 'greedy', 'optimal']) {
        const v = stats[k]
        console.log(k + ' | ' + (v ? v.pages + ' sheets | ' + v.turn + ' degrees' : 'infeasible'))
      }
      if (solution) console.log('Verified buffered coverage and handoffs')
      break
    }
    default:
      throw Error('usage')
  }
} catch (e) {
  console.error('Cannot complete:', e.code || e.message)
  console.error('node cli.mjs [--demo|--geo|--json|--svg] [line.geojson [settings.json [page]]]')
  process.exitCode = 1
}
