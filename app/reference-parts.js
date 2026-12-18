import { BoxGeometry, BufferGeometry, BufferAttribute, DynamicDrawUsage, ExtrudeGeometry, Shape, CanvasTexture, SRGBColorSpace, Mesh, MeshBasicMaterial } from '../lib/three.js'

// Proportions of the exposure model. A phone shows the same model with a
// taller scale, a deeper lip and thicker details, so nothing shrinks to a hair.
export function sizes(compact){
  const s=compact
    ?{compact,L:16,rise:7.2,gut:1.9,lip:2.7,front:.8,back:-3.2,wall:-.16,margin:.16,cap:.3,post:1.1,bevel:.1,fillet:.045,line:.045,text:.56,knob:.3,sheet:.17,depth:.6,swell:4.2,reach:1.7,outline:.07,lift:.2,notch:.2}
    :{compact,L:16,rise:3.7,gut:.82,lip:1.14,front:.55,back:-2.1,wall:-.14,margin:.24,cap:.4,post:1.15,bevel:.075,fillet:.04,line:.02,text:.27,knob:.15,sheet:.1,depth:.42,swell:1.9,reach:1.4,outline:.028,lift:.1,notch:.09}
  s.plate=s.bevel*2.6
  s.out=Math.max(s.knob*1.25,s.sheet*2)
  s.drop=s.plate+s.rise+s.gut
  s.floor=-(s.drop+s.lip)
  s.face=s.front-.1
  s.x0=-(s.L/2+s.margin+s.post)
  s.x1=s.L/2+s.margin+s.cap
  s.rodX=s.x0+s.post*.5
  s.dateY=-s.drop-s.notch-s.text*.8
  s.beadTop=s.dateY-s.text*.8-s.line*2
  s.beadLow=s.floor+s.lip*.1
  s.pathHigh=s.beadTop-s.line*4
  s.pathLow=s.beadLow+s.line*4
  return s
}

// The plinth: one bevelled porcelain body with the niche cut through it and
// a back wall set into the niche. Two fine beads on the lip form the track
// the rate path runs in.
export function plinth(d){
  const outline=new Shape(),hole=new Shape()
  const round=(path,x0,y0,x1,y1,radius)=>{
    path.moveTo(x0+radius,y0)
    path.lineTo(x1-radius,y0);path.absarc(x1-radius,y0+radius,radius,-Math.PI/2,0,false)
    path.lineTo(x1,y1-radius);path.absarc(x1-radius,y1-radius,radius,0,Math.PI/2,false)
    path.lineTo(x0+radius,y1);path.absarc(x0+radius,y1-radius,radius,Math.PI/2,Math.PI,false)
    path.lineTo(x0,y0+radius);path.absarc(x0+radius,y0+radius,radius,Math.PI,Math.PI*1.5,false)
  }
  round(outline,d.x0,d.floor-.4,d.x1,0,d.bevel*1.6)
  round(hole,-(d.L/2+d.margin),-d.drop,d.L/2+d.margin,-d.plate,d.bevel*.7)
  outline.holes.push(hole)
  const frame=new ExtrudeGeometry(outline,{depth:d.front-d.back-d.bevel*2,bevelEnabled:true,bevelThickness:d.bevel,bevelSize:d.bevel,bevelOffset:-d.bevel,bevelSegments:6,curveSegments:12})
  frame.translate(0,0,d.back+d.bevel)
  const fill=new BoxGeometry(d.L+d.margin*2+.1,d.drop-d.plate+.02,d.wall-d.back-.1)
  fill.translate(0,-(d.drop+d.plate)/2,(d.wall+d.back+.1)/2)
  const beads=[d.beadTop,d.beadLow].map(y=>{
    const bead=new BoxGeometry(d.L+d.margin*2,d.line*1.4,d.line*1.6)
    bead.translate(0,y,d.front)
    return bead
  })
  return [frame,fill,...beads]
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
const dated=day=>new Date(day+'T00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
// Which slots carry a date: the first publication day of each month and the
// latest day. Marks too close to the latest day give way to it.
export function calendar(dates,compact){
  const marks=[],last=dates.length-1,clear=compact?13:6
  for(let t=3;t<last;t++)if(dates[t].slice(5,7)!==dates[t-1].slice(5,7)&&last-t>=clear)marks.push({slot:t,text:month(dates[t])})
  if(last>0)marks.push({slot:last,text:dated(dates[last]),end:true})
  return marks
}

// Dates pressed into the lip: one small textured plate per mark.
export function engrave(d,dates){
  const marks=calendar(dates,d.compact),cell=64,pad=10
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  const face=weight=>weight+' 42px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif'
  let width=0
  for(const mark of marks){
    c.font=face(mark.end?700:600)
    mark.w=Math.ceil(c.measureText(mark.text).width)+pad*2
    mark.u=width
    width+=mark.w
  }
  canvas.width=Math.max(4,width)
  canvas.height=cell
  c.textBaseline='middle'
  for(const mark of marks){
    c.font=face(mark.end?700:600)
    c.fillStyle='#ffffffd0'
    c.fillText(mark.text,mark.u+pad,cell/2+3.5)
    c.fillStyle=mark.end?'#131f38f2':'#3a4763e0'
    c.fillText(mark.text,mark.u+pad,cell/2+1.5)
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  const geometry=new BufferGeometry(),count=Math.max(1,marks.length)
  const position=new BufferAttribute(new Float32Array(count*12),3),normal=new BufferAttribute(new Float32Array(count*12),3),uv=new BufferAttribute(new Float32Array(count*8),2),index=[]
  for(let i=0;i<count*4;i++)normal.setXYZ(i,0,0,1)
  marks.forEach((mark,k)=>{
    const u0=mark.u/canvas.width,u1=(mark.u+mark.w)/canvas.width
    uv.set([u0,0,u1,0,u0,1,u1,1],k*8)
    index.push(k*4,k*4+1,k*4+2,k*4+1,k*4+3,k*4+2)
  })
  position.setUsage(DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('uv',uv)
  geometry.setIndex(index)
  const material=new MeshBasicMaterial({map,transparent:true,depthWrite:false,fog:false})
  const mesh=new Mesh(geometry,material)
  mesh.renderOrder=2
  mesh.release=()=>{material.dispose();map.dispose()}
  const tall=d.text*1.5,edge=d.L/2+d.margin-.06
  return {
    mesh,marks,
    place(centre){
      marks.forEach((mark,k)=>{
        const wide=mark.w/cell*tall,x=Math.max(-edge+wide/2,Math.min(edge-wide/2,centre[mark.slot])),y=d.dateY,z=d.front+.006
        position.set([x-wide/2,y-tall/2,z,x+wide/2,y-tall/2,z,x-wide/2,y+tall/2,z,x+wide/2,y+tall/2,z],k*12)
      })
      position.needsUpdate=true
    }
  }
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
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=vAt.y>0.?'+gloss[0].toFixed(2)+':'+gloss[1].toFixed(2)+';')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat rim=uEdge*smoothstep(uRim,0.,abs(vAt.y-uDip))*step(vAt.y,-.02);totalEmissiveRadiance+=vec3(1.,.78,.6)*rim*.9;')
  }
  material.customProgramCacheKey=()=>'fx-clay-'+gloss.join('-')
  return material
}
