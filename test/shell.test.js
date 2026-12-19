import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const clay = read('app/clay.css')
const rule = (css, selector) => {
  const at = css.indexOf(selector + ' {')
  assert.ok(at >= 0, 'missing rule ' + selector)
  return css.slice(at, css.indexOf('}', at))
}

test('shell sheets come before the view stage sheets', () => {
  const links = [...read('index.html').matchAll(/href="\.\/app\/([a-z-]+)\.css"/g)].map(m => m[1])
  const shell = links.indexOf('clay')
  for (const view of ['reference-market', 'signals-stage', 'lab-stage', 'journal-stage', 'vault', 'desk'])
    assert.ok(links.indexOf(view) > shell, view + ' must load after the shell')
  assert.ok(links.indexOf('world') < shell)
})

test('the primary action states its own width and label, so a view sheet cannot reduce it to a bare glyph', () => {
  assert.match(rule(clay, '#shell>#topbar .btn.primary'), /width:auto/)
  assert.match(rule(clay, '#shell>#topbar .btn.primary span'), /position:static[^}]*clip-path:none/)
  assert.match(rule(clay, '#shell>#topbar .btn'), /flex:none; white-space:nowrap/)
})

test('landscape phones have no bottom dock: it becomes a left rail published as --rail-w', () => {
  const landscape = clay.slice(clay.indexOf('(orientation:landscape)'))
  assert.match(landscape.slice(0, 200), /--dock-h:0px; --rail-w:calc\(76px/)
})

test('the primary action is named for what it does at every width', () => {
  const main = read('app/main.js')
  assert.match(main, /const named=invite\.startsWith\('Import'\)\?invite:'Import: '\+invite/)
  assert.match(main, /aria-label="\$\{named\}"/)
})
