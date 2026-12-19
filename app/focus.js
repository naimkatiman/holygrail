// Keeps keyboard focus on a live control when a screen is rebuilt, a list is paged or a dialog closes.
// Focus never falls to the document body: it moves to the named control, the rebuilt copy of the
// control that had it, the control that opens the hidden panel it sat in, its nearest neighbour,
// and as a last resort the page itself.
const FOCUSABLE='button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])'
const REGIONS=['dialog','#topbar','#rail','#tools','#heading','#content']

function drawn(node) {
  if(!node?.isConnected||node.closest('[hidden]'))return false
  const view=node.ownerDocument.defaultView
  const box=node.getBoundingClientRect()
  if(!box.width&&!box.height)return false
  if(box.right<=0||box.left>=view.innerWidth)return false
  return view.getComputedStyle(node).visibility!=='hidden'
}
export function usable(node) {
  return Boolean(node)&&typeof node.focus==='function'&&!node.disabled&&!node.closest('[inert]')&&drawn(node)
}
function token(node) {
  if(node.id)return '#'+node.id
  const rp=node.getAttribute('data-rp')
  if(rp)return '[data-rp="'+rp+'"]'
  const name=typeof node.className==='string'?node.className.trim().split(/\s+/)[0]:''
  return name?'.'+name:node.tagName.toLowerCase()
}
function chain(node) {
  const out=[]
  for(let p=node.parentElement;p&&out.length<4;p=p.parentElement) {
    if(REGIONS.some(s=>p.matches(s)))break
    out.push(token(p))
  }
  return out
}
// A record of a focused control that survives the control being rebuilt.
export function describe(node) {
  if(!node?.tagName||['BODY','HTML'].includes(node.tagName))return null
  return {
    node,id:node.id,action:node.getAttribute('data-action')||'',key:node.getAttribute('data-key')||'',
    region:REGIONS.find(s=>node.closest(s))||'',chain:chain(node)
  }
}
export function equivalent(memo,doc) {
  if(!memo)return null
  if(memo.node?.isConnected)return memo.node
  if(memo.id&&doc.getElementById(memo.id))return doc.getElementById(memo.id)
  if(!memo.action)return null
  const root=(memo.region&&doc.querySelector(memo.region))||doc
  const query='[data-action="'+memo.action+'"]'+(memo.key?'[data-key="'+memo.key+'"]':'')
  let best=null,score=-1
  for(const node of root.querySelectorAll(query)) {
    const mine=chain(node),hits=memo.chain.filter((t,i)=>mine[i]===t).length
    if(hits>score){best=node;score=hits}
  }
  return best
}
// The visible control that opens a hidden panel holding the node (aria-controls).
function controller(node,doc) {
  for(let p=node;p&&p!==doc.body;p=p.parentElement) {
    if(!p.id)continue
    const open=doc.querySelector('[aria-controls~="'+p.id+'"]')
    if(usable(open))return open
  }
  return null
}
// The closest usable control around a node, preferring the one just before it.
export function nearest(node) {
  for(let box=node.parentElement;box;box=box.parentElement) {
    const list=Array.from(box.querySelectorAll(FOCUSABLE)).filter(n=>n!==node&&usable(n))
    if(!list.length)continue
    return list.filter(n=>n.compareDocumentPosition(node)&4).at(-1)||list[0]
  }
  return null
}
function land(node) {
  node.focus({preventScroll:true})
  return node
}
// targets: an id, an element, or a list of them in order of preference. memo: describe() of what had focus.
export function settle(targets,memo,doc=document) {
  const named=[targets].flat().filter(Boolean).map(t=>typeof t==='string'?doc.getElementById(t):t)
  const pick=named.find(usable)
  if(pick)return land(pick)
  const copy=equivalent(memo,doc)
  if(usable(copy))return land(copy)
  for(const anchor of [...named,copy].filter(n=>n?.isConnected)) {
    const next=drawn(anchor)?nearest(anchor)||controller(anchor,doc):controller(anchor,doc)||nearest(anchor)
    if(next)return land(next)
  }
  const page=doc.getElementById('page')
  return page?land(page):null
}
// After a rebuild: honour a named target, otherwise only repair focus that was lost.
export function keep(targets,memo,doc=document) {
  if([targets].flat().filter(Boolean).length)return settle(targets,memo,doc)
  const now=doc.activeElement
  if(!memo||memo.region==='dialog'||(now&&now!==doc.body&&usable(now)))return now
  return settle(null,memo,doc)
}
// Remember the control that opened the dialog and return focus there, or to a stated fallback, on close.
export function guardDialog(dialog,doc=document) {
  let last=null,opener=null,open=false
  doc.addEventListener('focusin',event=>{
    if(!dialog.contains(event.target))last=describe(event.target)
  },true)
  new MutationObserver(()=>{
    if(dialog.open&&!open)opener=last
    open=dialog.open
  }).observe(dialog,{attributes:true,attributeFilter:['open']})
  dialog.addEventListener('close',()=>{
    if(dialog.open)return
    const memo=opener
    opener=null
    const now=doc.activeElement
    if(now&&now!==doc.body&&!dialog.contains(now)&&usable(now))return
    settle(null,memo,doc)
  })
}
