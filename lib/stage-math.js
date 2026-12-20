// Pure numbers behind the stage kit: the sample plan for the converged
// picture at rest, frame pacing, the key light that keeps its shadow in the
// frame, thin geometry and the tap test shared by flat charts.

// Radical inverse of index in the given base (van der Corput). Halton
// sequences in coprime bases fill a square evenly at every prefix, so a
// picture that stops converging early is still balanced.
export function halton(index,base){
  let f=1,r=0,i=index
  while(i>0){f/=base;r+=f*(i%base);i=Math.floor(i/base)}
  return r
}

// Maps u in [0,1) to a tent filter of the given radius: offsets near the
// pixel centre are common, offsets at the edge rare. Edges come out smooth
// without the blur of a wide box.
export function tent(u,radius=1){
  return u<.5?radius*(Math.sqrt(2*u)-1):radius*(1-Math.sqrt(2-2*u))
}

// Area-preserving map from the unit square to the unit disc.
export function disc(u,v){
  const r=Math.sqrt(u),a=2*Math.PI*v
  return [r*Math.cos(a),r*Math.sin(a)]
}

// Sample k of the picture at rest. Sample 0 is the live frame exactly: no
// jitter, the sun at its centre. Later samples spread the camera over a pixel
// (in device pixels), the sun over its disc, the eye over the lens and turn
// the occlusion pattern, each driven by its own Halton dimension.
export function restSample(k,pixel=1){
  if(k<=0)return {x:0,y:0,sun:[0,0],lens:[0,0],turn:0}
  return {
    x:tent(halton(k,2),pixel),y:tent(halton(k,3),pixel),
    sun:disc(halton(k,5),halton(k,7)),
    lens:disc(halton(k,11),halton(k,13)),
    turn:(k*.6180339887)%1
  }
}

// Weight of sample k in a running mean: the first sample replaces, the
// tenth adds a tenth.
export function weight(k){return 1/(k+1)}

// How much of the converging picture is shown over the last live frame
// after k samples. A smooth ramp, so resting never pops.
export function reveal(k,steps=12){
  const t=Math.max(0,Math.min(1,k/steps))
  return t*t*(3-2*t)
}

// Samples to draw in the next frame. gap is the last frame interval in ms,
// now the count drawn last frame. Frame intervals snap to the display, so a
// sample that costs half an interval and one that costs a whole one look
// alike: the count grows by one while frames stay within two intervals and
// halves when one runs longer. A new interaction then waits behind at most
// about two intervals of queued samples. Never more than the samples still
// owed.
export function pace(now,gap,owed,most=4){
  const next=gap>40?Math.max(1,now>>1):Math.min(most,Math.max(1,now+1))
  return Math.max(0,Math.min(next,owed))
}

// Unit vector for a key light from an azimuth and elevation in radians.
// Azimuth 0 points at +z (the viewer side), positive turns toward +x.
export function toward(azimuth,elevation){
  return [Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation)]
}

// Azimuth and elevation of a direction, the inverse of toward().
export function bearing([x,y,z]){
  const length=Math.hypot(x,y,z)||1
  return [Math.atan2(x,z),Math.asin(Math.max(-1,Math.min(1,y/length)))]
}

// The direction tilted by (a,b) inside a cone of the given angular radius:
// a turns about the vertical, b about the horizontal axis across the light.
export function spread([x,y,z],a,b,radius){
  const l=Math.hypot(x,y,z)||1,lx=x/l,ly=y/l,lz=z/l
  // A light straight overhead has no horizontal side, so x stands in.
  let sx=lz,sz=-lx
  const s=Math.hypot(sx,sz)
  if(s<1e-9){sx=1;sz=0}else{sx/=s;sz/=s}
  const ux=ly*sz,uy=lz*sx-lx*sz,uz=-ly*sx
  const t=Math.tan(radius),dx=lx+(sx*a+ux*b)*t,dy=ly+uy*b*t,dz=lz+(sz*a+uz*b)*t,m=Math.hypot(dx,dy,dz)
  return [dx/m,dy/m,dz/m]
}

// Where the box's corners fall on the floor at level along the light. reach
// scales the run: a soft shadow is dense near its caster and faint at its
// tip, so reach .6 gives the part of the shadow a viewer reads as dark.
export function footprint(box,light,level,reach=1){
  const [a,b]=box,out=[]
  const ly=Math.max(1e-3,light[1])
  for(let i=0;i<8;i++){
    const x=i&1?b[0]:a[0],y=i&2?b[1]:a[1],z=i&4?b[2]:a[2],t=(y-level)/ly*reach
    out.push([x-light[0]*t,level,z-light[2]*t])
  }
  return out
}

// The requested light, or the nearest one whose shadow fits(direction)
// accepts. A key that comes from the camera reads as flat, so the light
// first rises in five degree steps up to most, keeping its side; only then
// does it swing toward the camera azimuth, and never closer to it than
// side radians, so faces keep their modelling and shadows stay visible.
// Returns the requested direction unchanged when it already fits, and the
// highest, most swung allowed light when nothing fits.
export function keepInFrame(light,fits,camera=null,most=1.05,side=.6){
  if(fits(light))return light
  const [azimuth,elevation]=bearing(light)
  for(let e=elevation+.087;e<most;e+=.087){
    const next=toward(azimuth,e)
    if(fits(next))return next
  }
  const high=Math.max(elevation,most)
  let swung=azimuth
  if(camera!==null){
    const turn=Math.atan2(Math.sin(camera-azimuth),Math.cos(camera-azimuth))
    const room=Math.max(0,Math.abs(turn)-side)*Math.sign(turn)
    for(const t of [.25,.5,.75,1]){
      swung=azimuth+room*t
      const next=toward(swung,high)
      if(fits(next))return next
    }
  }
  return toward(swung,high)
}

// World units covered by one CSS pixel at a distance from a perspective
// camera with the given vertical field of view (degrees) and canvas height.
export function worldPerPixel(distance,fov,height){
  return 2*distance*Math.tan(fov*Math.PI/360)/Math.max(1,height)
}

// Half width for a bar that stays at least `pixels` wide on screen.
export function minHalf(half,distance,fov,height,pixels=2.5){
  return Math.max(half,worldPerPixel(distance,fov,height)*pixels/2)
}

// Frame-rate independent approach of value to target at speed per second.
// The value lands on the target once it is within snap. snap is absolute, so
// the default stays far below anything a view eases: a sub-unit quote such as
// 1.08512 still glides through a one pip move. A view that eases large
// numbers passes its own tolerance rather than raising this one.
export function approach(value,target,dt,speed=11,snap=1e-4){
  return Math.abs(target-value)<snap?target:value+(target-value)*(1-Math.exp(-dt*speed))
}

// A touch that travels less than slop CSS pixels is a tap, however long the
// finger rested: a page scroll always travels, and a browser that takes the
// gesture over cancels the pointer instead of lifting it. hold optionally
// limits the press time. A mouse or pen press always counts as a tap. down
// and up are {x, y, t, type}.
export function tapped(down,up,slop=10,hold=Infinity){
  if(!down||!up)return false
  if(down.type&&down.type!=='touch')return true
  return Math.hypot(up.x-down.x,up.y-down.y)<slop&&up.t-down.t<hold
}
