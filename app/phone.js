// Reuse the actual controls and their state in both phone orientations.
export function phoneControls(panel,theatre,pause,choose) {
  const portrait=matchMedia('(max-width: 530px) and (orientation: portrait)')
  const wide=matchMedia('(max-width: 960px) and (max-height: 520px) and (orientation: landscape)')
  const q=selector=>panel.querySelector(selector)
  const dock=document.createElement('div')
  dock.className='phone-dock'
  const glyph=path=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
  dock.innerHTML=`<div role="group" aria-label="Chart view">
    <button data-phone-view="depth">${glyph('m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5')}<span>Depth</span></button>
    <button data-phone-view="align">${glyph('M2 12h20M2 6l6 3 4-6 4 3 6-2M2 19l5-3 4 4 5-2 6 3')}Align</button>
    <button data-phone-view="bars">${glyph('M2 12h20M5 5v7M10 12v8M15 12v4M20 3v9')}Bars</button>
    </div><button id="phone-options" aria-label="Chart settings" aria-haspopup="dialog">${glyph('M2 7h4m6 0h10M2 17h10m6 0h4M6 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0')}View</button>`
  const sheet=document.createElement('dialog')
  sheet.id='phone-settings'
  sheet.setAttribute('aria-label','Chart settings')
  sheet.innerHTML='<header><strong>Chart settings</strong><button id="phone-done">Done</button></header>'
  const settings=dock.querySelector('#phone-options')
  const buttons=dock.querySelectorAll('[data-phone-view]')
  settings.onclick=()=>{pause();sheet.showModal()}
  sheet.onclick=e=>{
    if(e.target.closest('#phone-done,#fx-solo,.ridge-key,#tour-next')||
       (e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top))sheet.close()
  }
  for(const button of buttons)button.onclick=()=>choose(button.dataset.phoneView)
  const moved=[]
  function move(node,parent,before=null){
    const mark=document.createComment('portrait')
    node.before(mark)
    moved.push(()=>mark.replaceWith(node))
    parent.insertBefore(node,before)
  }
  function restore(){
    sheet.close()
    while(moved.length)moved.pop()()
    panel.classList.remove('fx-handheld')
    dock.remove()
    sheet.remove()
  }
  function sync(){
    if(!(portrait.matches||wide.matches)||!theatre.open)return restore()
    if(moved.length){
      sheet.close()
      return
    }
    panel.classList.add('fx-handheld')
    panel.append(dock,sheet)
    move(q('#fx-focus'),q('.screen-readout'))
    move(q('#fx-pin'),dock,settings)
    move(q('.fx-subline'),sheet)
    move(q('.loss-tour'),sheet)
  }
  portrait.addEventListener('change',sync)
  wide.addEventListener('change',sync)
  return {
    sync,
    state(flat,disabled,aligned,solo,all,home){
      const reset=!flat&&!aligned&&!home
      buttons[0].querySelector('span').textContent=reset?'Reset':solo?'Solo':all?'All 20':'Depth'
      buttons[0].setAttribute('aria-label',solo||all?'Restore four layers':reset?'Reset camera':'Depth')
      const view=flat?'bars':aligned?'align':'depth'
      for(const button of buttons){
        button.hidden=disabled&&button.dataset.phoneView!=='bars'
        button.setAttribute('aria-pressed',String(button.dataset.phoneView===view))
      }
    },
    destroy(){
      portrait.removeEventListener('change',sync)
      wide.removeEventListener('change',sync)
      restore()
    }
  }
}
