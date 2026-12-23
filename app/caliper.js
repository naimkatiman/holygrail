// The caliper is the one mark every tool shares. It spans two values on a
// chart at their true distance and names what the distance is. left, top and
// height carry their own unit, so it fits pixel and percent layouts alike.
export function caliper({left,top,height,label='',side='right',tone=''}) {
  return `<span class="caliper ${side} ${tone}" aria-hidden="true" style="left:${left};top:${top};height:${height}">${label?`<b>${label}</b>`:''}</span>`
}

// The same mark between two heights in pixels, whichever is higher.
export const between=(x,a,b,rest={})=>caliper({left:x.toFixed(1)+'px',top:Math.min(a,b).toFixed(1)+'px',height:Math.abs(a-b).toFixed(1)+'px',...rest})
