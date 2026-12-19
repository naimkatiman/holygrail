import test from 'node:test'
import assert from 'node:assert/strict'
import { describe, equivalent, keep, settle, usable } from '../app/focus.js'

// A small fake document: enough of the DOM for focus.js (selectors are compound simple selectors joined by commas).
function matchOne(node, sel) {
  const parts = sel.trim().match(/:not\(\[[^\]]*\]\)|\[[^\]]*\]|[#.]?[\w-]+/g) || []
  return parts.every(p => {
    if (p.startsWith(':not(')) return !matchOne(node, p.slice(5, -1))
    if (p[0] === '#') return node.id === p.slice(1)
    if (p[0] === '.') return node.classes.includes(p.slice(1))
    if (p[0] === '[') {
      const m = p.slice(1, -1).match(/^([\w-]+)(~?=)?"?([^"]*)"?$/)
      const v = node.getAttribute(m[1])
      if (!m[2]) return v !== null
      return m[2] === '~=' ? (v || '').split(/\s+/).includes(m[3]) : v === m[3]
    }
    return node.tagName === p.toUpperCase()
  })
}
class Node {
  constructor(doc, tag, attrs = {}, kids = []) {
    this.ownerDocument = doc; this.tagName = tag.toUpperCase(); this.attrs = { ...attrs }; this.children = []; this.parentElement = null
    this.box = { width: 40, height: 40, left: 10, right: 50 }; this.disabled = !!attrs.disabled
    for (const k of kids) this.append(k)
  }
  get id() { return this.attrs.id || '' }
  get className() { return this.attrs.class || '' }
  get classes() { return this.className.split(/\s+/).filter(Boolean) }
  getAttribute(n) { return n in this.attrs ? String(this.attrs[n]) : null }
  append(k) { k.parentElement = this; this.children.push(k) }
  remove() { const p = this.parentElement; p.children.splice(p.children.indexOf(this), 1); this.parentElement = null }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === this.ownerDocument.root }
  matches(s) { return s.split(',').some(one => matchOne(this, one)) }
  closest(s) { for (let n = this; n; n = n.parentElement) if (n.matches(s)) return n; return null }
  all() { return this.children.flatMap(k => [k, ...k.all()]) }
  querySelectorAll(s) { return this.all().filter(n => n.matches(s)) }
  querySelector(s) { return this.querySelectorAll(s)[0] || null }
  contains(n) { for (; n; n = n.parentElement) if (n === this) return true; return false }
  getBoundingClientRect() { return this.box }
  focus() { if (usable(this)) this.ownerDocument.activeElement = this }
  compareDocumentPosition(other) { const order = this.ownerDocument.root.all(); return order.indexOf(other) > order.indexOf(this) ? 4 : 2 }
}
function makeDoc(build) {
  const doc = { defaultView: { innerWidth: 1000, getComputedStyle: () => ({ visibility: 'visible' }) } }
  const h = (tag, attrs, ...kids) => new Node(doc, tag, attrs, kids)
  doc.root = h('html', {}, doc.body = h('body', {}, ...build(h)))
  doc.activeElement = doc.body
  doc.getElementById = id => doc.root.all().find(n => n.id === id) || null
  doc.querySelector = s => doc.root.querySelector(s)
  return doc
}

test('a rebuilt pager button gets focus back on the same action', () => {
  const doc = makeDoc(h => [h('main', { id: 'page', tabindex: '-1' }, h('div', { id: 'content' }, h('div', { class: 'pages' },
    h('button', { 'data-action': 'prev' }), h('button', { 'data-action': 'next' }))))])
  const old = doc.querySelector('[data-action="next"]')
  old.focus()
  const memo = describe(doc.activeElement)
  const pages = old.parentElement
  pages.children.slice().forEach(k => k.remove())
  pages.append(new Node(doc, 'button', { 'data-action': 'prev' }))
  const fresh = new Node(doc, 'button', { 'data-action': 'next' })
  pages.append(fresh)
  doc.activeElement = doc.body
  keep('', memo, doc)
  assert.equal(doc.activeElement, fresh)
})

test('a pager button that is now disabled hands focus to its neighbour, never the body', () => {
  const doc = makeDoc(h => [h('main', { id: 'page', tabindex: '-1' }, h('div', { id: 'content' }, h('div', { class: 'pages' },
    h('button', { 'data-action': 'prev', disabled: true }), h('button', { 'data-action': 'next' }))))])
  const prev = doc.querySelector('[data-action="prev"]')
  const memo = { node: prev, id: '', action: 'prev', key: '', region: '#content', chain: ['.pages'] }
  keep('', memo, doc)
  assert.equal(doc.activeElement, doc.querySelector('[data-action="next"]'))
})

test('a control inside a closed panel hands focus to the control that opens it', () => {
  const doc = makeDoc(h => [h('main', { id: 'page', tabindex: '-1' }, h('div', { id: 'content' },
    h('button', { id: 'desk-history', 'aria-controls': 'rp-log' }),
    h('div', { id: 'rp-log', hidden: '' }, h('button', { 'data-action': 'next' }))))])
  const inside = doc.querySelector('[data-action="next"]')
  keep('', describe(inside), doc)
  assert.equal(doc.activeElement, doc.getElementById('desk-history'))
})

test('named targets win in order and skip ones that cannot take focus', () => {
  const doc = makeDoc(h => [h('main', { id: 'page', tabindex: '-1' }, h('div', { id: 'content' },
    h('button', { id: 'lab-apply', disabled: true }), h('button', { id: 'lab-probe' })))])
  settle(['lab-apply', 'lab-probe'], null, doc)
  assert.equal(doc.activeElement.id, 'lab-probe')
})

test('closing the drawer at desktop width skips the hidden menu button for the rail link of the current view', () => {
  const doc = makeDoc(h => [h('nav', { id: 'rail' }, h('a', { href: '#risk', 'aria-current': 'page' })),
    h('header', { id: 'topbar' }, h('button', { class: 'menu-button' })), h('main', { id: 'page', tabindex: '-1' })])
  const menuButton = doc.querySelector('.menu-button')
  menuButton.box = { width: 0, height: 0, left: 0, right: 0 }
  settle([menuButton, doc.querySelector('a[aria-current]')], null, doc)
  assert.equal(doc.activeElement.getAttribute('href'), '#risk')
})

test('keep leaves focus alone when it is already on a live control', () => {
  const doc = makeDoc(h => [h('main', { id: 'page', tabindex: '-1' }, h('div', { id: 'content' }, h('button', { id: 'a' }), h('button', { id: 'b' })))])
  doc.getElementById('b').focus()
  keep('', describe(doc.getElementById('a')), doc)
  assert.equal(doc.activeElement.id, 'b')
})

test('with nothing left to match, focus lands on the page rather than the body', () => {
  const doc = makeDoc(h => [h('main', { id: 'page', tabindex: '-1' }, h('div', { id: 'content' }))])
  settle(null, { node: null, id: 'gone', action: 'gone', key: '', region: '#content', chain: [] }, doc)
  assert.equal(doc.activeElement.id, 'page')
})

test('equivalent prefers the copy whose surroundings match', () => {
  const doc = makeDoc(h => [h('div', { id: 'content' },
    h('div', { class: 'a' }, h('button', { 'data-action': 'chart', 'data-key': 'net' })),
    h('div', { class: 'b' }, h('button', { 'data-action': 'chart', 'data-key': 'net' })))])
  const memo = { node: null, id: '', action: 'chart', key: 'net', region: '#content', chain: ['.b'] }
  assert.equal(equivalent(memo, doc).parentElement.className, 'b')
})
