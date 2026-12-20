import { polarity } from '../lib/levels.js'
import { lost } from './reference-windows.js'

const signed=(n,dp=2)=>n.toLocaleString('en-US',{signDisplay:'exceptZero',minimumFractionDigits:dp,maximumFractionDigits:dp}).replace('-','−')

// Every window of the chosen period as a plain table under the frame, newest
// first: the same numbers the bars, the headline and the CSV state, readable
// without the 3D, a pointer or a download.
export function windowTable(section){
  let rows=[],quote='USD',span=null
  function draw(limit){
    const body=rows.slice().reverse().map(p=>{
      const tone=polarity(p.pnl).tone,over=p.change*100<=-limit+1e-10
      return '<tr><th scope="row">'+span(p.start,p.end)+'</th><td class="tone" data-tone="'+tone+'">'+signed(p.change*100)+'%</td><td>'+signed(p.pnl)+'</td><td>'+(over?'<b>Yes</b>':'No')+'</td></tr>'
    }).join('')
    section.innerHTML='<h2 id="fx-below-title">Every window</h2><p>'+rows.length+' windows, newest first. A window counts when it '+lost(limit)+', a change of −'+limit+'% or lower.</p>'
      +'<div class="fx-scroll" tabindex="0" role="region" aria-label="Every window"><table><thead><tr><th scope="col">Window</th><th scope="col">Change</th><th scope="col">'+quote+'</th><th scope="col">L'+lost(limit).slice(1)+'</th></tr></thead><tbody>'+body+'</tbody></table></div>'
  }
  // A dragged limit redraws the table once the handle rests, not per frame.
  let shown=null,timer=0
  return {
    set(next,options){clearTimeout(timer);rows=next;quote=options.quote;span=options.span;shown=options.limit;draw(shown)},
    limit(value){
      if(value===shown||!rows.length)return
      shown=value
      clearTimeout(timer)
      timer=setTimeout(()=>draw(value),160)
    },
    release(){clearTimeout(timer)}
  }
}
