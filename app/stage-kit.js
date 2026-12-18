import { WebGLRenderer, PerspectiveCamera, Scene, Color, Vector2, Vector3, Raycaster, DirectionalLight, HemisphereLight, PMREMGenerator, Mesh, SphereGeometry, PlaneGeometry, MeshBasicMaterial, BackSide, DoubleSide, VSMShadowMap, NeutralToneMapping, WebGLRenderTarget, HalfFloatType, EffectComposer, RenderPass, GTAOPass, BokehPass, OutputPass, BufferGeometry, Float32BufferAttribute, Fog } from '../lib/three.js'
import { studioLight } from './studio-light.js'

// One WebGL context serves every view. A view borrows it with createStage()
// and returns it with dispose(). Nothing is drawn unless something moved.
let gpu=null
let owner=null
const POST_AT_REST=1,POST_ALWAYS=2

function device(){
  if(gpu)return gpu.lost?null:gpu
  const canvas=document.createElement('canvas')
  let context=null
  try{context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'})}catch{}
  if(!context)return null
  const renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true})
  renderer.toneMapping=NeutralToneMapping
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=VSMShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.setClearColor(0,0)
  // A software rasteriser gets the lean path from the first frame.
  const info=context.getExtension('WEBGL_debug_renderer_info')
  const soft=/swiftshader|llvmpipe|software|basic render/i.test(info?String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)):'')
  gpu={canvas,renderer,soft,lost:false,rooms:new Map(),studios:new Map(),composer:null,passes:null,tier:POST_AT_REST,proven:false,capped:false,revive:null}
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    gpu.lost=true
    gpu.revive=owner?.revive||null
    owner?.stage.fail()
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    for(const map of gpu.rooms.values())map.dispose()
    gpu.rooms.clear()
    for(const made of gpu.studios.values())made.then(target=>target.dispose(),()=>{})
    gpu.studios.clear()
    gpu.lost=false
    const back=gpu.revive
    gpu.revive=null
    back?.()
  })
  return gpu
}

// A daylight studio for reflections and fill: a graded dome, a large soft
// window on the sun side and a cool strip opposite. Rendered once per look.
function room(g,look){
  const key=JSON.stringify(look)
  if(g.rooms.has(key))return g.rooms.get(key)
  const world=new Scene(),made=[]
  const dome=new SphereGeometry(40,32,16)
  const top=new Color(look.sky),mid=new Color(look.horizon),low=new Color(look.ground),tint=new Color(),colors=[]
  const at=dome.getAttribute('position')
  for(let i=0;i<at.count;i++){
    const y=at.getY(i)/40
    tint.copy(mid).lerp(y>0?top:low,Math.min(1,Math.abs(y)*1.6))
    colors.push(tint.r,tint.g,tint.b)
  }
  dome.setAttribute('color',new Float32BufferAttribute(colors,3))
  const shell=new MeshBasicMaterial({vertexColors:true,side:BackSide})
  world.add(new Mesh(dome,shell))
  made.push(dome,shell)
  for(const [direction,width,height,color,power] of look.panels){
    const geometry=new PlaneGeometry(width,height)
    const material=new MeshBasicMaterial({color:new Color(color).multiplyScalar(power),side:DoubleSide})
    const panel=new Mesh(geometry,material)
    panel.position.set(direction[0],direction[1],direction[2]).normalize().multiplyScalar(24)
    panel.lookAt(0,0,0)
    world.add(panel)
    made.push(geometry,material)
  }
  const pmrem=new PMREMGenerator(g.renderer)
  const map=pmrem.fromScene(world,.035).texture
  pmrem.dispose()
  for(const item of made)item.dispose()
  g.rooms.set(key,map)
  return map
}

// A Blender-rendered studio, prefiltered once per page. Until it is ready
// the procedural room lights the scene, so the first frame is never dark.
function studio(g,name){
  if(!g.studios.has(name))g.studios.set(name,studioLight(g.renderer,name))
  return g.studios.get(name)
}

function post(g,scene,camera,look){
  if(!g.composer){
    const target=new WebGLRenderTarget(4,4,{type:HalfFloatType,samples:4})
    const composer=new EffectComposer(g.renderer,target)
    const render=new RenderPass(scene,camera)
    const shade=new GTAOPass(scene,camera,4,4)
    const lens=new BokehPass(scene,camera,{focus:10,aperture:0,maxblur:0})
    composer.addPass(render)
    composer.addPass(shade)
    composer.addPass(lens)
    composer.addPass(new OutputPass())
    g.composer=composer
    g.passes={render,shade,lens}
  }
  const {render,shade,lens}=g.passes
  render.scene=shade.scene=lens.scene=scene
  render.camera=shade.camera=lens.camera=camera
  shade.enabled=look.occlusion>0
  shade.blendIntensity=look.occlusion
  shade.updateGtaoMaterial({radius:look.occlusionRadius,distanceExponent:1.4,thickness:.7,scale:1,samples:16,distanceFallOff:1,screenSpaceRadius:false})
  shade.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:10,radiusExponent:2,rings:4,samples:24})
  lens.enabled=look.aperture>0
  lens.uniforms.aperture.value=look.aperture
  lens.uniforms.maxblur.value=look.blur
  lens.uniforms.nearClip.value=camera.near
  lens.uniforms.farClip.value=camera.far
  return g.composer
}

const defaults={
  fov:30,near:.5,far:300,background:'#e9edf3',exposure:1,
  sky:'#cfdcf2',horizon:'#f4f6fa',ground:'#dfe4ec',
  panels:[[[-.55,.62,.56],26,18,'#fff8ee',7],[[.8,.25,-.5],6,20,'#d5e4ff',1.6]],
  environment:.5,sun:'#fff7ec',sunPower:2.3,sunFrom:[-.55,.62,.56],softness:5,shadowSize:2048,shadowSamples:14,shadowBias:-.0002,shadowLift:.02,
  fill:'#dbe6ff',bounce:'#f1efea',fillPower:.9,
  occlusion:.85,occlusionRadius:.45,aperture:0,blur:0,haze:null,studio:null,studioPower:1,studioTurn:0,shadowDepth:1,
  orbit:{azimuth:.5,elevation:.22,rest:.9},drift:0
}

// options.home({width,height}) returns the resting camera:
// {azimuth, elevation, box:[[x,y,z],[x,y,z]], inset:{top,right,bottom,left}}.
// The box is fitted into the canvas minus the insets, so the HUD of a view
// can claim space without covering the subject.
export function createStage(host,options={}){
  const g=device()
  if(!g)return null
  owner?.stage.dispose()
  const look={...defaults,...options.look}
  const {renderer,canvas}=g
  const scene=new Scene()
  const camera=new PerspectiveCamera(look.fov,1,look.near,look.far)
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const updaters=new Set(),anchors=new Set(),owned=new Set()
  const ray=new Raycaster(),ndc=new Vector2(),spot=new Vector3(),centre=new Vector3(),focusPoint=new Vector3()
  const pose={azimuth:0,elevation:.3,distance:0,shiftX:0,shiftY:0,target:new Vector3()}
  const turn={azimuth:0,elevation:0,va:0,ve:0,held:false,rest:0,drift:look.drift,age:0}
  let want=null,width=0,height=0,frame=0,dead=false,gone=false,shadowsDue=true,owed=false,lean=false,polished=false,last=0,streak=0,pace=0,heavy=0,began=0,hasFocus=false
  scene.background=new Color(look.background)
  if(look.haze)scene.fog=new Fog(look.background,1,1000)
  scene.environment=room(g,{sky:look.sky,horizon:look.horizon,ground:look.ground,panels:look.panels})
  scene.environmentIntensity=look.environment
  renderer.toneMappingExposure=look.exposure
  const sun=new DirectionalLight(look.sun,look.sunPower)
  sun.castShadow=true
  sun.shadow.mapSize.set(look.shadowSize,look.shadowSize)
  sun.shadow.radius=look.softness
  sun.shadow.blurSamples=look.shadowSamples
  sun.shadow.bias=look.shadowBias
  sun.shadow.normalBias=look.shadowLift
  sun.shadow.intensity=look.shadowDepth
  const sky=new HemisphereLight(look.fill,look.bounce,look.fillPower)
  scene.add(sun,sun.target,sky)
  const composer=post(g,scene,camera,look)
  host.prepend(canvas)
  if(look.studio)studio(g,look.studio).then(target=>{
    if(gone||gpu.lost)return
    scene.environment=target.texture
    scene.environmentRotation.y=look.studioTurn
    scene.environmentIntensity=look.studioPower
    invalidate(false)
  },()=>{})

  // The shadow camera covers one sphere, so texels are spent on the subject.
  function cover(point,radius){
    centre.set(point[0],point[1],point[2])
    sun.target.position.copy(centre)
    sun.position.set(look.sunFrom[0],look.sunFrom[1],look.sunFrom[2]).normalize().multiplyScalar(radius*2.5).add(centre)
    const lens=sun.shadow.camera
    lens.left=lens.bottom=-radius
    lens.right=lens.top=radius
    lens.near=radius*.4
    lens.far=radius*5
    lens.updateProjectionMatrix()
    shadowsDue=true
  }
  function aim(){
    const azimuth=pose.azimuth+turn.azimuth,elevation=pose.elevation+turn.elevation
    const flat=Math.cos(elevation)*pose.distance
    camera.position.set(pose.target.x+Math.sin(azimuth)*flat,pose.target.y+Math.sin(elevation)*pose.distance,pose.target.z+Math.cos(azimuth)*flat)
    camera.lookAt(pose.target)
    camera.updateMatrixWorld()
    if(hasFocus)g.passes.lens.uniforms.focus.value=spot.copy(focusPoint).applyMatrix4(camera.matrixWorldInverse).z*-1
  }
  // Fit the home box into the canvas minus the insets. The first fit and
  // every resize land at once; later calls glide there (the camera follows).
  function rest(glide){
    if(!width||!height||!options.home)return
    const home=options.home({width,height})
    const inset={top:0,right:0,bottom:0,left:0,...home.inset}
    const [a,b]=home.box
    const keep={azimuth:pose.azimuth,elevation:pose.elevation,distance:pose.distance,x:pose.target.x,y:pose.target.y,z:pose.target.z,shiftX:pose.shiftX,shiftY:pose.shiftY}
    pose.azimuth=home.azimuth
    pose.elevation=home.elevation
    pose.target.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
    camera.clearViewOffset()
    camera.aspect=width/height
    camera.updateProjectionMatrix()
    const roomW=Math.max(40,width-inset.left-inset.right),roomH=Math.max(40,height-inset.top-inset.bottom)
    const tan=Math.tan(camera.fov*Math.PI/360)
    const saved=[turn.azimuth,turn.elevation]
    turn.azimuth=turn.elevation=0
    let low=1,high=400,bounds
    const measure=distance=>{
      pose.distance=distance
      aim()
      let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9
      for(let i=0;i<8;i++){
        spot.set(i&1?b[0]:a[0],i&2?b[1]:a[1],i&4?b[2]:a[2]).applyMatrix4(camera.matrixWorldInverse)
        const depth=Math.max(.01,-spot.z)
        x0=Math.min(x0,spot.x/depth);x1=Math.max(x1,spot.x/depth)
        y0=Math.min(y0,spot.y/depth);y1=Math.max(y1,spot.y/depth)
      }
      return [x0,x1,y0,y1]
    }
    for(let i=0;i<28;i++){
      const middle=(low+high)/2
      bounds=measure(middle)
      const fits=(bounds[1]-bounds[0])*height/(2*tan)<=roomW&&(bounds[3]-bounds[2])*height/(2*tan)<=roomH
      if(fits)high=middle
      else low=middle
    }
    bounds=measure(high)
    const scale=height/(2*tan)
    ;[turn.azimuth,turn.elevation]=saved
    want={azimuth:home.azimuth,elevation:home.elevation,distance:high,x:pose.target.x,y:pose.target.y,z:pose.target.z,
      shiftX:inset.left+roomW/2-(width/2+(bounds[0]+bounds[1])/2*scale),shiftY:inset.top+roomH/2-(height/2-(bounds[2]+bounds[3])/2*scale)}
    if(glide&&!motion.matches&&keep.distance){
      Object.assign(pose,{azimuth:keep.azimuth,elevation:keep.elevation,distance:keep.distance,shiftX:keep.shiftX,shiftY:keep.shiftY})
      pose.target.set(keep.x,keep.y,keep.z)
    }else settlePose(want)
    seat()
  }
  function settlePose(to){
    Object.assign(pose,{azimuth:to.azimuth,elevation:to.elevation,distance:to.distance,shiftX:to.shiftX,shiftY:to.shiftY})
    pose.target.set(to.x,to.y,to.z)
    want=null
  }
  function seat(){
    // Depth is spent where the subject is, so far cameras keep clean occlusion.
    camera.near=Math.max(look.near,pose.distance*.2)
    g.passes.lens.uniforms.nearClip.value=camera.near
    camera.setViewOffset(width,height,-pose.shiftX,-pose.shiftY,width,height)
    if(scene.fog){scene.fog.near=pose.distance*look.haze[0];scene.fog.far=pose.distance*look.haze[1]}
    aim()
  }
  function follow(dt){
    if(!want)return false
    let far=0
    for(const key of ['azimuth','elevation','distance','shiftX','shiftY']){
      pose[key]=ease(pose[key],want[key],dt,6.5)
      far=Math.max(far,Math.abs(pose[key]-want[key])/(key.startsWith('shift')?40:key==='distance'?4:.1))
    }
    for(const key of ['x','y','z']){
      pose.target[key]=ease(pose.target[key],want[key],dt,6.5)
      far=Math.max(far,Math.abs(pose.target[key]-want[key])*2)
    }
    if(far<.004)settlePose(want)
    seat()
    return Boolean(want)
  }
  function place(anchor){
    let shown=anchor.at(spot)!==false,edge=''
    spot.applyMatrix4(camera.matrixWorldInverse)
    const behind=spot.z>-camera.near,side=spot.x
    spot.applyMatrix4(camera.projectionMatrix)
    let x=(spot.x+1)*width/2,y=(1-spot.y)*height/2
    if(anchor.pad){
      const [top,right,bottom,left]=anchor.pad()
      if(behind){x=side<0?-1:width+1;y=height/2}
      if(x<left){x=left;edge='left'}else if(x>width-right){x=width-right;edge='right'}
      y=Math.max(top,Math.min(height-bottom,y))
    }else if(behind)shown=false
    if(anchor.shown!==shown){anchor.node.style.visibility=shown?'':'hidden';anchor.shown=shown}
    if(anchor.edge!==edge){anchor.node.dataset.edge=edge;anchor.edge=edge}
    if(shown)anchor.node.style.transform='translate('+Math.round(x*2)/2+'px,'+Math.round(y*2)/2+'px)'
  }
  function draw(fine){
    if(shadowsDue){renderer.shadowMap.needsUpdate=true;shadowsDue=false}
    if(fine)composer.render()
    else renderer.render(scene,camera)
    polished=fine||lean
    for(const anchor of anchors)place(anchor)
    options.drawn?.()
  }
  // Orbit: velocity while held, glide on release, then a spring to rest.
  function swing(dt){
    const limit=look.orbit
    if(turn.drift&&!turn.held&&!motion.matches&&!stage.slow){
      turn.age+=dt
      const fade=Math.min(1,turn.age/2)*Math.max(0,Math.min(1,(14-turn.age)/3))
      turn.azimuth=Math.sin(turn.age*.45)*turn.drift*fade
      if(turn.age>=14)turn.drift=0
      return true
    }
    if(turn.held)return false
    if(!turn.azimuth&&!turn.elevation&&!turn.va&&!turn.ve)return false
    if(motion.matches){turn.azimuth=turn.elevation=turn.va=turn.ve=0;return false}
    turn.rest+=dt
    const pull=turn.rest>limit.rest?52:0,damp=turn.rest>limit.rest?14:4.5
    turn.va+=(-pull*turn.azimuth-damp*turn.va)*dt
    turn.ve+=(-pull*turn.elevation-damp*turn.ve)*dt
    turn.azimuth=Math.max(-limit.azimuth,Math.min(limit.azimuth,turn.azimuth+turn.va*dt))
    turn.elevation=Math.max(-limit.elevation,Math.min(limit.elevation,turn.elevation+turn.ve*dt))
    if(pull&&Math.abs(turn.azimuth)<.0004&&Math.abs(turn.elevation)<.0004&&Math.abs(turn.va)<.002&&Math.abs(turn.ve)<.002){
      turn.azimuth=turn.elevation=turn.va=turn.ve=0
    }
    return true
  }
  function tick(now){
    frame=0
    if(dead||gpu.lost)return
    const gap=last?now-last:16.7
    const dt=Math.min(.25,gap/1000)
    last=now
    let moving=false
    for(const update of updaters)if(update(dt,now)===true)moving=owed=true
    if(swing(dt))moving=true
    if(follow(dt))moving=true
    aim()
    // The lean path redraws shadows once things stop, not on every frame.
    if(owed&&!(lean&&moving)){shadowsDue=true;owed=false}
    const fine=!lean&&(g.tier===POST_ALWAYS||!moving)
    if(!moving&&polished&&!shadowsDue&&!stage.stale){streak=0;last=0;return}
    stage.stale=false
    draw(fine)
    // Judge speed only on consecutive moving frames.
    if(moving){
      streak++
      if(streak>2){
        pace=pace?pace*.85+gap*.15:gap
        // Start-up hitches are not a slow device: judge steady frames only.
        began||=now
        heavy=now-began>900&&gap>60?heavy+1:0
        if(!lean&&heavy>3)degrade()
        if(g.tier===POST_AT_REST&&!g.capped&&!lean&&streak>24&&pace<19){g.tier=POST_ALWAYS;streak=3}
        else if(g.tier===POST_ALWAYS&&!g.proven&&streak>18){
          if(pace>23){g.tier=POST_AT_REST;g.capped=true}
          else g.proven=true
        }
      }
      frame=requestAnimationFrame(tick)
    }else{
      streak=0
      pace=0
      if(!polished)frame=requestAnimationFrame(tick)
      else last=0
    }
  }
  // Lean path for slow devices: no post, a smaller and cheaper shadow, fewer pixels.
  function degrade(){
    if(lean)return
    lean=stage.slow=true
    sun.shadow.mapSize.set(1024,1024)
    sun.shadow.blurSamples=4
    sun.shadow.radius=Math.min(look.softness,3)
    sun.shadow.map?.dispose()
    sun.shadow.map=null
    shadowsDue=true
    if(width){width=0;resize()}
  }
  function invalidate(shadows=true){
    if(shadows)shadowsDue=true
    stage.stale=true
    if(!frame&&!dead)frame=requestAnimationFrame(tick)
  }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(dead||!w||!h||(w===width&&h===height))return
    width=w;height=h
    const ratio=Math.min(devicePixelRatio||1,lean?1.25:w*h>900000?1.5:2)
    renderer.setPixelRatio(ratio)
    renderer.setSize(w,h,false)
    composer.setPixelRatio(ratio)
    composer.setSize(w,h)
    g.passes.lens.uniforms.aspect.value=w/h
    stage.width=w;stage.height=h
    rest(false)
    invalidate()
  }
  const watch=new ResizeObserver(resize)
  watch.observe(host)

  // Pointer: a view supplies hit(ray). A press on a hit drags the view's own
  // selection, a press on empty space turns the camera.
  let grip=null
  const seen={x:NaN,y:NaN}
  const cast=event=>{
    const box=canvas.getBoundingClientRect()
    ndc.set((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2)
    ray.setFromCamera(ndc,camera)
    return ray.ray
  }
  function down(event){
    if(dead||!event.isPrimary||event.button>0||!options.pointer)return
    turn.drift=0
    const hit=options.pointer.hit(cast(event),event)
    // A finger may be starting a page scroll, so its press waits for a tap or a sideways drag.
    grip={id:event.pointerId,x:event.clientX,y:event.clientY,hit,moved:false,wait:hit!==null&&event.pointerType==='touch',time:event.timeStamp}
    try{host.setPointerCapture(event.pointerId)}catch{}
    if(hit===null){turn.held=true;turn.va=turn.ve=0}
    else if(!grip.wait)options.pointer.press?.(hit,event)
  }
  function move(event){
    if(dead||!options.pointer)return
    if(grip&&event.pointerId===grip.id){
      const dx=event.clientX-grip.x,dy=event.clientY-grip.y
      if(!grip.moved){
        if(Math.hypot(dx,dy)<4||(grip.wait&&Math.abs(dx)<=Math.abs(dy)))return
        grip.moved=true
        if(grip.wait){grip.wait=false;options.pointer.press?.(grip.hit,event)}
      }
      if(grip.hit!==null){options.pointer.drag?.(cast(event),event);return}
      const dt=Math.max(.004,(event.timeStamp-grip.time)/1000),limit=look.orbit
      const before=turn.azimuth,above=turn.elevation
      turn.azimuth=Math.max(-limit.azimuth,Math.min(limit.azimuth,turn.azimuth-dx*.0042))
      if(event.pointerType!=='touch')turn.elevation=Math.max(-limit.elevation,Math.min(limit.elevation,turn.elevation+dy*.003))
      turn.va=(turn.azimuth-before)/dt*.5
      turn.ve=(turn.elevation-above)/dt*.5
      grip.x=event.clientX;grip.y=event.clientY;grip.time=event.timeStamp
      invalidate(false)
      return
    }
    if(event.pointerType!=='mouse'||!moved(event,seen))return
    turn.drift=0
    options.pointer.hover?.(options.pointer.hit(cast(event),event),event)
  }
  function up(event){
    if(!grip||event.pointerId!==grip.id)return
    const held=grip
    grip=null
    turn.held=false
    turn.rest=0
    if(held.wait&&event.type==='pointerup')options.pointer.press?.(held.hit,event)
    if(!held.moved&&held.hit===null&&event.type==='pointerup')options.pointer.miss?.(event)
    if(held.hit!==null)options.pointer.release?.(event)
    invalidate(false)
  }
  const leave=event=>{if(!dead&&event.pointerType==='mouse'&&!grip)options.pointer?.hover?.(null,event)}
  host.addEventListener('pointerdown',down)
  host.addEventListener('pointermove',move)
  host.addEventListener('pointerup',up)
  host.addEventListener('pointercancel',up)
  host.addEventListener('pointerleave',leave)
  const calm=()=>{invalidate(false)}
  motion.addEventListener('change',calm)

  const stage={
    scene,camera,renderer,sun,sky,width:0,height:0,slow:false,stale:true,
    get still(){return motion.matches},
    get turning(){return turn.held},
    add(...items){scene.add(...items);invalidate();return items[0]},
    own(...items){for(const item of items)owned.add(item);return items[0]},
    cover,invalidate,
    animate(update){updaters.add(update);invalidate();return ()=>updaters.delete(update)},
    anchor(node,at,pad){const anchor={node,at,pad,shown:null,edge:null};anchors.add(anchor);invalidate(false);return anchor},
    focus(point){focusPoint.set(point[0],point[1],point[2]);hasFocus=true},
    // Canvas pixel position of a world point, or null when it is behind the camera.
    project(x,y,z,out=[0,0]){
      spot.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
      if(spot.z>-camera.near)return null
      spot.applyMatrix4(camera.projectionMatrix)
      out[0]=(spot.x+1)*width/2;out[1]=(1-spot.y)*height/2
      return out
    },
    pick(event,items){cast(event);return ray.intersectObjects(items,true)[0]||null},
    refit(glide=true){rest(glide);invalidate(false)},
    settle(){turn.drift=0},
    fail(){dead=true;cancelAnimationFrame(frame);options.lost?.()},
    dispose(){
      if(gone)return
      gone=dead=true
      if(gpu.revive===options.restored)gpu.revive=null
      cancelAnimationFrame(frame)
      watch.disconnect()
      motion.removeEventListener('change',calm)
      host.removeEventListener('pointerdown',down)
      host.removeEventListener('pointermove',move)
      host.removeEventListener('pointerup',up)
      host.removeEventListener('pointercancel',up)
      host.removeEventListener('pointerleave',leave)
      sun.shadow.map?.dispose()
      sun.dispose()
      sky.dispose()
      for(const item of owned)item.dispose()
      owned.clear();updaters.clear();anchors.clear()
      if(canvas.parentNode===host)canvas.remove()
      if(owner?.stage===stage)owner=null
    }
  }
  owner={stage,revive:options.restored}
  if(g.soft)degrade()
  resize()
  return stage
}

// A seamless studio floor that curves up into its own backdrop.
export function cove({width=160,front=60,back=-9,radius=5,height=40,level=0}={}){
  const profile=[[front,level,0,1],[back+radius,level,0,1]]
  for(let i=1;i<=16;i++){
    const a=i/16*Math.PI/2
    profile.push([back+radius-Math.sin(a)*radius,level+radius-Math.cos(a)*radius,Math.sin(a),Math.cos(a)])
  }
  profile.push([back,level+height,1,0])
  // uv: x across the width, y along the sweep from the front edge to the top of the wall.
  const positions=[],normals=[],uvs=[],index=[],total=front-back-radius+Math.PI/2*radius+height-radius
  let run=0
  profile.forEach(([z,y,nz,ny],i)=>{
    if(i)run+=Math.hypot(z-profile[i-1][0],y-profile[i-1][1])
    positions.push(-width/2,y,z,width/2,y,z)
    normals.push(0,ny,nz,0,ny,nz)
    uvs.push(0,run/total,1,run/total)
    if(i)index.push(i*2-2,i*2-1,i*2,i*2-1,i*2+1,i*2)
  })
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2))
  geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
  geometry.setIndex(index)
  return geometry
}

// A layout change under a resting pointer fires a move with no travel.
// Only real travel counts as a hover.
export function moved(event,seen){
  const real=event.movementX!==0||event.movementY!==0||(!Number.isNaN(seen.x)&&(event.screenX!==seen.x||event.screenY!==seen.y))
  seen.x=event.screenX;seen.y=event.screenY
  return real
}

// Frame-rate independent approach to a target. Returns the new value.
export function ease(value,target,dt,speed=11){
  return Math.abs(target-value)<1e-4?target:value+(target-value)*(1-Math.exp(-dt*speed))
}
