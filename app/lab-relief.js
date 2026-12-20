// Shape of the cost map between its measured scenarios. Every scenario keeps
// its own average. Between neighbours the form is a smooth Catmull-Rom patch
// through the same nodes, used to place and shade things, never to state a
// value: a stated value is always an exact replay (lab-reading.js). In a cell
// whose four results share a sign the patch never crosses zero: it is held to
// at least half the straight blend of those results. Where the results change
// sign it is the patch itself, so break-even runs only through such cells and
// stays one clean curve.
export function relief(cells,cols,rows){
  const known=cells.map(cell=>cell.n>0&&Number.isFinite(cell.avg))
  const value=cells.map((cell,k)=>known[k]?cell.avg:0)
  const scored=value.filter((_,k)=>known[k])
  const low=Math.min(0,...scored),high=Math.max(0,...scored)
  const clamp=(n,most)=>Math.min(most,Math.max(0,n))
  const weight=known.map(Number)
  function blend(list,u,v){
    const i=Math.min(cols-2,Math.floor(clamp(u,cols-1))),j=Math.min(rows-2,Math.floor(clamp(v,rows-1)))
    const a=clamp(u,cols-1)-i,b=clamp(v,rows-1)-j,k=j*cols+i
    return (list[k]*(1-a)+list[k+1]*a)*(1-b)+(list[k+cols]*(1-a)+list[k+cols+1]*a)*b
  }
  const node=(i,j)=>value[clamp(j,rows-1)*cols+clamp(i,cols-1)]
  const spline=(p0,p1,p2,p3,t)=>.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t)
  // The last column and row are read at t=0, so every node is met exactly.
  function soft(u,v){
    const i=Math.floor(clamp(u,cols-1)),j=Math.floor(clamp(v,rows-1))
    const a=clamp(u,cols-1)-i,b=clamp(v,rows-1)-j
    const row=n=>spline(node(i-1,j+n),node(i,j+n),node(i+1,j+n),node(i+2,j+n),a)
    return spline(row(-1),row(0),row(1),row(2),b)
  }
  function at(u,v){
    const s=soft(u,v)
    const i=Math.min(cols-2,Math.floor(clamp(u,cols-1))),j=Math.min(rows-2,Math.floor(clamp(v,rows-1))),k=j*cols+i
    const corners=[value[k],value[k+1],value[k+cols],value[k+cols+1]]
    if(corners.every(n=>n>0))return Math.max(s,blend(value,u,v)/2)
    if(corners.every(n=>n<0))return Math.min(s,blend(value,u,v)/2)
    return s
  }
  return {
    cols,rows,value,known,low,high,
    scored:scored.length,
    at,
    trust:(u,v)=>blend(weight,u,v)
  }
}

// Where the surface meets level, as short segments [u0,v0,u1,v1] in grid
// units, on a lattice of steps by steps squares per cell. A segment is kept
// only inside cells whose four scenarios were all scored: an unscored cell
// has no measured sign, so no break-even line may run through it.
export function shore(field,steps=4,level=0){
  const out=[],{cols,rows}=field
  const nu=(cols-1)*steps,nv=(rows-1)*steps
  const h=(a,b)=>field.at(a/steps,b/steps)-level
  const cut=(a,b)=>{const t=a[2]/(a[2]-b[2]);return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}
  const whole=(i,j)=>[0,1,cols,cols+1].every(d=>field.known[j*cols+i+d])
  for(let b=0;b<nv;b++)for(let a=0;a<nu;a++){
    if(!whole(Math.floor(a/steps),Math.floor(b/steps)))continue
    const p=[[a,b,h(a,b)],[a+1,b,h(a+1,b)],[a+1,b+1,h(a+1,b+1)],[a,b+1,h(a,b+1)]]
    for(const [x,y,z] of [[p[0],p[1],p[2]],[p[0],p[2],p[3]]]){
      const ends=[]
      for(const [m,n] of [[x,y],[y,z],[z,x]])if((m[2]>0)!==(n[2]>0))ends.push(cut(m,n))
      if(ends.length===2)out.push([ends[0][0]/steps,ends[0][1]/steps,ends[1][0]/steps,ends[1][1]/steps])
    }
  }
  return out
}

// Where the break-even line leaves the map, so it can be named outside the
// surface: the back edge first, then the left, the right and the front.
// gain says which side of that point makes money: 'before' is toward a lower
// cost (back and front edges) or a shorter delay (left and right edges).
export function exitOf(field,segments){
  const {cols,rows}=field,e=1e-6,ends={back:[],left:[],right:[],front:[]}
  for(const s of segments)for(const [u,v] of [[s[0],s[1]],[s[2],s[3]]]){
    if(v>=rows-1-e)ends.back.push({u,v:rows-1})
    else if(u<=e)ends.left.push({u:0,v})
    else if(u>=cols-1-e)ends.right.push({u:cols-1,v})
    else if(v<=e)ends.front.push({u,v:0})
  }
  for(const edge of ['back','left','right','front']){
    const list=ends[edge]
    if(!list.length)continue
    const across=edge==='back'||edge==='front'
    list.sort((a,b)=>across?a.u-b.u:a.v-b.v)
    const p=list[list.length>>1],d=.35
    const before=across?field.at(p.u-d,p.v):field.at(p.u,p.v-d)
    return {u:p.u,v:p.v,edge,gain:before>0?'before':'after'}
  }
  return null
}

// A step for contour lines that gives about four to eight levels over the span.
export function bandStep(span){
  for(const base of [.01,.02,.025,.05,.1,.2,.25,.5,1,2,5,10,20,50])if(span/base<=7)return base
  return 100
}

export const delayUnit=rows=>rows.every(n=>n%60===0)?'min':'s'
