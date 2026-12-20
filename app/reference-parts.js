import { BoxGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, ExtrudeGeometry, Shape } from '../lib/three.js'

// Proportions of the exposure frame, in world units. The frame is a shallow
// porcelain case seen almost straight on: its inner field holds one zero
// deck that gains rise from and losses hang below, the limit sheet and the
// other holding periods as fine cords; its lip carries the dates and the
// reference rate. A phone shows the same frame taller and with thicker
// details, so nothing shrinks to a hair; a landscape phone keeps it low.
export function sizes(mode,aspect=0){
  const compact=mode==='compact'
  const s=compact
    ?{mode,compact,L:16,H:12,mx:.22,mt:.5,mb:.4,bw:.3,lip:2.2,zb:-.78,zf:.42,bevel:.1,deck:.12,depth:.42,cord:.08,rod:.05,line:.05,sheet:.12,grid:.03,dot:.16,lift:.3}
    :{mode,compact,L:16,H:6,mx:.3,mt:.4,mb:.3,bw:.26,lip:.95,zb:-.7,zf:.34,bevel:.075,deck:.06,depth:.3,cord:.034,rod:.022,line:.022,sheet:.07,grid:.014,dot:.08,lift:.16}
  // A landscape phone's lip is taller in world units, so the months and the
  // rate keep their own rows at its small scale.
  if(mode==='short')s.lip=1.5
  // The field takes the height the screen offers: tall on a portrait phone,
  // low on a landscape one, in quarter steps so a small resize keeps the set.
  if(aspect>0){
    const [low,high]=compact?[9,24]:mode==='short'?[3.6,9]:[4.4,7.4]
    const want=(s.L+2*(s.mx+s.bw))/aspect-(s.mt+s.bw+s.mb+s.lip)
    s.H=Math.round(Math.max(low,Math.min(high,want))*4)/4
  }
  s.in0=-(s.L/2+s.mx);s.in1=-s.in0
  s.x0=s.in0-s.bw;s.x1=-s.x0
  s.top=s.H+s.mt
  s.yb=-s.mb-s.lip;s.yt=s.top+s.bw
  // Bars stand a little behind the face of the frame; cords, the cursor and
  // the gridlines lie in front of the back panel, behind the bars.
  s.barZ=s.zf-.1-s.depth/2
  s.cordZ=s.zb+.12
  s.rodZ=s.zb+.17
  s.dateY=-s.mb-s.lip*.04
  s.pathHigh=-s.mb-s.lip*.62
  s.pathLow=s.yb+s.lip*.12
  return s
}

// Where data sits in the field: slot t of n across the field's length, and
// a change v (a fraction) on one linear scale from lo to hi with zero at y0.
export function field(d,slots,lo,hi){
  const u=d.L/Math.max(1,slots),K=d.H/Math.max(1e-9,hi-lo),y0=-lo*K
  return {u,K,y0,x:t=>-d.L/2+(t+.5)*u,y:v=>y0+v*K}
}

// Which frame a screen gets: a landscape phone, a portrait phone or wider.
// The landscape phone matches the shell's: at most 959 by 610, wider than tall.
export function modeOf(size,screen=size){
  if(screen.height<=610&&screen.width<=959&&screen.width>screen.height)return 'short'
  return size.width<700?'compact':'wide'
}

// The case: one bevelled porcelain frame around the field, a back panel and
// an inlaid track in the lip for the rate path.
export function frame(d){
  const outline=new Shape(),hole=new Shape()
  const round=(path,x0,y0,x1,y1,radius)=>{
    path.moveTo(x0+radius,y0)
    path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
    path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
    path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
    path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
  }
  round(outline,d.x0,d.yb,d.x1,d.yt,d.bevel*2.2)
  round(hole,d.in0,-d.mb,d.in1,d.top,d.bevel*.8)
  outline.holes.push(hole)
  const back=d.zb-.12
  const case_=new ExtrudeGeometry(outline,{depth:d.zf-back-d.bevel*2,bevelEnabled:true,bevelThickness:d.bevel,bevelSize:d.bevel,bevelOffset:-d.bevel,bevelSegments:6,curveSegments:14})
  case_.translate(0,0,back+d.bevel)
  const panel=new BoxGeometry(d.in1-d.in0+.1,d.top+d.mb+.1,.1)
  panel.translate(0,(d.top-d.mb)/2,d.zb-.05)
  const track=new BoxGeometry(d.L+d.mx,d.pathHigh-d.pathLow+d.line*6,.014)
  track.translate(0,(d.pathHigh+d.pathLow)/2,d.zf)
  return {case:case_,panel,track,box:[d.x0,d.yb,back,d.x1,d.yt,d.zf]}
}

// A flat strip through a run of points, rewritten in place every frame.
export function ribbon(capacity){
  const geometry=new BufferGeometry()
  const position=new BufferAttribute(new Float32Array(capacity*6),3),normal=new BufferAttribute(new Float32Array(capacity*6),3),color=new BufferAttribute(new Float32Array(capacity*6).fill(1),3)
  const index=[]
  for(let i=0;i<capacity*2;i++)normal.setXYZ(i,0,0,1)
  for(let i=0;i<capacity-1;i++)index.push(i*2,i*2+2,i*2+1,i*2+1,i*2+2,i*2+3)
  position.setUsage(DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('color',color)
  geometry.setIndex(index)
  return {
    geometry,
    // count points from xOf(i), yOf(i); a point whose y is not finite
    // collapses onto its neighbour, so a series may start late.
    set(count,xOf,yOf,z,thick,tint){
      const p=position.array,c=color.array
      for(let i=0;i<count;i++){
        const a=Math.max(0,i-1),b=Math.min(count-1,i+1)
        let nx=yOf(a)-yOf(b),ny=xOf(b)-xOf(a)
        const reach=(Math.hypot(nx,ny)||1)*2/thick
        nx/=reach;ny/=reach
        const x=xOf(i),y=yOf(i),o=i*6
        p[o]=x-nx;p[o+1]=y-ny;p[o+2]=z;p[o+3]=x+nx;p[o+4]=y+ny;p[o+5]=z
        if(tint)for(let k=0;k<6;k+=3){c[o+k]=tint.r;c[o+k+1]=tint.g;c[o+k+2]=tint.b}
      }
      geometry.setDrawRange(0,Math.max(0,count-1)*6)
      position.needsUpdate=true
      if(tint)color.needsUpdate=true
    }
  }
}

const month=day=>new Date(day+'T00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'})
// Which slots carry a month name: the first publication day of each month,
// unless it is too close to either end of the field.
export function calendar(dates,compact){
  const marks=[],last=dates.length-1,clear=compact?6:3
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
