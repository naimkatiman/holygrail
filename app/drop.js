// The result area and the bar under the ledger that asks for a file.
export const dropTargets='.stage,.drop-hint'

function isFileDrag(event) {
  return event.dataTransfer?.types.includes('Files')
}

// Every file drag is claimed while the view takes files, so a near miss never
// makes the browser open the file in place of the page.
export function connectDrop(target,{ready,receive}) {
  let lit=null
  const light=zone=>{
    if(zone===lit)return
    lit?.classList.remove('receiving')
    zone?.classList.add('receiving')
    lit=zone
  }
  const zoneOf=event=>event.target?.closest?.(dropTargets)??null
  target.addEventListener('dragover',event=>{
    if(!isFileDrag(event)||!ready())return
    event.preventDefault()
    const zone=zoneOf(event)
    light(zone)
    event.dataTransfer.dropEffect=zone?'copy':'none'
  })
  target.addEventListener('dragleave',event=>{
    if(!event.relatedTarget)light(null)
  })
  target.addEventListener('drop',event=>{
    if(!isFileDrag(event)||!ready())return
    event.preventDefault()
    const zone=zoneOf(event)
    light(null)
    if(zone)receive(Array.from(event.dataTransfer.files))
  })
}
