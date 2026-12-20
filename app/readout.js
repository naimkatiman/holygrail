import { chipAt } from '../lib/gesture.js'
import { polarity } from '../lib/levels.js'

// The finger-held reading. One chip for the page: while a finger or pointer
// is down on a scrub it sits above the contact point with up to three lines
// the view supplies (what, value, money), grows a little while pressed and
// settles on release. It stays inside the viewport, the safe area and clear
// of the shell bars: a fixed, invisible box measured once per press tells it
// where that is. Screen readers hear it from a polite status line that
// changes only when the reading settles, never on every frame.
let shared=null

export function readout(){
  if(!shared||!shared.chip.isConnected)shared=make()
  return shared.api
}

function make(){
  const chip=document.createElement('div')
  chip.className='stage-chip'
  chip.setAttribute('aria-hidden','true')
  chip.innerHTML='<span></span><b></b><strong></strong>'
  const [what,value,money]=chip.children
  const live=document.createElement('div')
  live.className='stage-live'
  live.setAttribute('role','status')
  live.setAttribute('aria-live','polite')
  const safe=document.createElement('div')
  safe.className='stage-safe'
  safe.setAttribute('aria-hidden','true')
  document.body.append(chip,live,safe)
  let box=null,size=[0,0],timer=0,said=''
  function write(lines){
    what.textContent=lines.what||''
    value.textContent=lines.value||''
    money.textContent=lines.money||''
    const tone=polarity(lines.sign||0).tone
    if(chip.dataset.tone!==tone)chip.dataset.tone=tone
  }
  function at(x,y){
    const p=chipAt(x,y,size[0],size[1],box)
    chip.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y)+'px)'
    if(chip.dataset.side!==p.side)chip.dataset.side=p.side
  }
  const api={
    // A press began: measure once, then never read layout until release.
    hold(lines,x,y){
      if(!lines)return
      clearTimeout(timer)
      write(lines)
      chip.dataset.state='held'
      box=safe.getBoundingClientRect()
      size=[chip.offsetWidth*1.08,chip.offsetHeight*1.08]
      at(x,y)
    },
    move(lines,x,y){
      if(!box||chip.dataset.state!=='held')return
      if(lines)write(lines)
      at(x,y)
    },
    // Release: back to size, announce once, fade after a moment.
    settle(lines){
      if(!box)return
      if(lines)write(lines)
      chip.dataset.state='settled'
      api.say(lines)
      clearTimeout(timer)
      timer=setTimeout(api.hide,1600)
    },
    say(lines){
      if(!lines)return
      const text=[lines.what,lines.value,lines.money].filter(Boolean).join(', ')
      if(text&&text!==said){said=text;live.textContent=text}
    },
    hide(){
      clearTimeout(timer)
      box=null
      delete chip.dataset.state
    },
    get held(){return chip.dataset.state==='held'}
  }
  return {chip,api}
}
