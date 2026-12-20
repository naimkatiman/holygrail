import { BoxGeometry, ExtrudeGeometry, Shape } from '../lib/three.js'

// Proportions of the exposure frame, in world units. The frame is a shallow
// porcelain slab seen straight on. Its window holds two fields that share one
// value scale: on the left every window stands in the slot of its last day,
// on the right the same windows stand ranked from best to worst, so the limit
// cuts the ranked row where the losses begin to count. The bottom lip carries
// a bracket over the shown window's days. A phone shows the same frame with
// thicker details, so nothing shrinks to a hair.
export function sizes(mode,aspect=0){
  const compact=mode==='compact'
  const s=compact
    ?{mode,compact,L:16,S:4.6,gap:.8,H:12,mx:.24,mt:.16,mb:.16,bw:.34,lip:.6,zb:-5,zf:.3,bevel:.12,deck:.14,depth:1.3,rod:.07,line:.06,sheet:.14,grid:.035,lift:.5,caret:.3}
    :{mode,compact,L:16,S:3.8,gap:.6,H:6,mx:.22,mt:.1,mb:.1,bw:.24,lip:.32,zb:-1.7,zf:.26,bevel:.08,deck:.065,depth:.56,rod:.028,line:.026,sheet:.07,grid:.016,lift:.3,caret:.14}
  if(mode==='short'){s.lip=.44;s.S=4.2}
  // A portrait phone's frame is drawn at half scale, so the long lens can
  // frame its tall field from a camera distance the stage can reach.
  if(compact)for(const key of ['L','S','gap','H','mx','mt','mb','bw','lip','zb','zf','bevel','deck','depth','rod','line','sheet','grid','lift','caret'])s[key]*=.5
  // The field takes the height the screen offers: tall on a portrait phone,
  // low on a landscape one, in quarter steps so a small resize keeps the set.
  if(aspect>0){
    const [low,high]=compact?[4,20]:mode==='short'?[3.4,14]:[4.2,18]
    const want=(s.L+s.gap+s.S+2*(s.mx+s.bw))/aspect-(s.mt+s.mb+s.bw+s.lip)
    s.H=Math.round(Math.max(low,Math.min(high,want))*(compact?8:4))/(compact?8:4)
  }
  s.t0=-(s.L+s.gap+s.S)/2;s.t1=s.t0+s.L
  s.r0=s.t1+s.gap;s.r1=s.r0+s.S
  s.in0=s.t0-s.mx;s.in1=s.r1+s.mx
  s.x0=s.in0-s.bw;s.x1=s.in1+s.bw
  s.top=s.H+s.mt
  s.yb=-s.mb-s.lip;s.yt=s.top+s.bw
  // Bars stand a little behind the face of the frame; the cursor and the
  // gridlines are wires just behind the bars, so a level reads at a bar's
  // tip from the camera's slight height (a groove on the back panel would
  // sit visibly lower than the tip it names).
  s.barZ=s.zf-.08-s.depth/2
  s.rodZ=s.barZ-s.depth/2-s.rod*2
  s.wireZ=s.barZ-s.depth/2-s.grid*1.5
  // The camera looks down a little, so the deck, the limit glass and the
  // bar tops show as surfaces; equal values stay equal through a long lens.
  s.tilt=compact?.34:mode==='short'?.26:.3
  return s
}

// Where data sits: slot t of n across the dated field, rank k of m across
// the ranked field, and a change v (a fraction) on one linear scale from lo
// to hi with zero at y0. pad keeps room above the highest and below the
// lowest value for the chips that name them.
export function field(d,slots,lo,hi,pad=0){
  const u=d.L/Math.max(1,slots),span=Math.max(1e-9,hi-lo),room=Math.max(d.H*.4,d.H-2*pad),K=room/span,y0=(d.H-room)/2-lo*K
  return {u,K,y0,x:t=>d.t0+(t+.5)*u,y:v=>y0+v*K,rank:(k,m)=>d.r0+(k+.5)*d.S/Math.max(1,m),pitch:m=>d.S/Math.max(1,m)}
}

// The value range a period is drawn on: its own lowest and highest change,
// and always the loss limit, with a little air. Each period fits its own
// bars; the numbered levels say which scale is in use.
export function extent(values,limit){
  let low=-limit,high=0
  for(const v of values){if(v<low)low=v;if(v>high)high=v}
  const air=(high-low)*.03
  return {lo:low-air,hi:Math.max(high,(high-low)*.04)+air}
}

// Windows ranked from the best change to the worst; ties keep date order.
export function ranked(values){
  const order=values.map((v,i)=>i).sort((a,b)=>values[b]-values[a]||a-b)
  const rank=new Array(values.length)
  order.forEach((i,k)=>{rank[i]=k})
  return {order,rank}
}

// Which frame a screen gets: a landscape phone, a portrait phone or wider.
// The landscape phone matches the shell's: at most 959 by 610, wider than tall.
export function modeOf(size,screen=size){
  if(screen.height<=610&&screen.width<=959&&screen.width>screen.height)return 'short'
  return size.width<700?'compact':'wide'
}

// The case: one bevelled porcelain slab around both fields, a back panel, a
// rib between the dated and the ranked field.
export function frame(d){
  const outline=new Shape(),hole=new Shape()
  const round=(path,x0,y0,x1,y1,radius)=>{
    path.moveTo(x0+radius,y0)
    path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
    path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
    path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
    path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
  }
  round(outline,d.x0,d.yb,d.x1,d.yt,d.bevel*2.4)
  round(hole,d.in0,-d.mb,d.in1,d.top,d.bevel*.7)
  outline.holes.push(hole)
  const back=d.zb-.1
  const case_=new ExtrudeGeometry(outline,{depth:d.zf-back-d.bevel*2,bevelEnabled:true,bevelThickness:d.bevel,bevelSize:d.bevel,bevelOffset:-d.bevel,bevelSegments:8,curveSegments:16})
  case_.translate(0,0,back+d.bevel)
  const panel=new BoxGeometry(d.in1-d.in0+.1,d.top+d.mb+.1,.1)
  panel.translate(0,(d.top-d.mb)/2,d.zb-.05)
  const rib=new BoxGeometry(d.gap*.34,d.top+d.mb,d.zf-d.zb-.04)
  rib.translate((d.t1+d.r0)/2,(d.top-d.mb)/2,(d.zf+d.zb-.04)/2)
  return {case:case_,panel,rib,box:[d.x0,d.yb,back,d.x1,d.yt,d.zf]}
}

const month=day=>new Date(day+'T00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'})
// Which slots carry a month name: the first publication day of each month,
// unless it is too close to either end of the field.
export function calendar(dates,compact){
  const marks=[],last=dates.length-1,clear=compact?5:3
  for(let t=clear;t<=last-clear;t++)if(dates[t].slice(5,7)!==dates[t-1].slice(5,7))marks.push({slot:t,text:month(dates[t])})
  return marks
}

// Clay for the blocks. Everything below the limit sheet takes the deeper
// colour, the crossing itself catches light, and gains are a little glossier
// than losses, so the three states differ in surface as well as in colour.
export function clay(material,dip,wet,edge,band,gloss){
  material.onBeforeCompile=shader=>{
    shader.uniforms.uDip=dip
    shader.uniforms.uWet=wet
    shader.uniforms.uEdge=edge
    shader.uniforms.uRim=band
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAt=position;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 vAt;uniform float uDip;uniform vec3 uWet;uniform float uEdge;uniform float uRim;')
      .replace('#include <color_fragment>','#include <color_fragment>\nfloat under=smoothstep(.012,-.012,vAt.y-uDip);diffuseColor.rgb*=mix(vec3(1.),uWet,under);')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=diffuseColor.g>diffuseColor.r?'+gloss[0].toFixed(2)+':'+gloss[1].toFixed(2)+';')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat rim=uEdge*smoothstep(uRim,0.,abs(vAt.y-uDip))*step(vAt.y,uDip+uRim);totalEmissiveRadiance+=vec3(1.,.78,.6)*rim*.9;')
  }
  material.customProgramCacheKey=()=>'fx-clay-'+gloss.join('-')
  return material
}
