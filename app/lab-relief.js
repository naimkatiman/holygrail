// Shape of the cost landscape between its measured scenarios. Every scenario
// keeps its own average. The surface between neighbours is a straight blend
// used to place things, never to state a value.
export function relief(cells,cols,rows){
  const known=cells.map(cell=>cell.n>0&&Number.isFinite(cell.avg))
  const value=cells.map((cell,k)=>known[k]?cell.avg:0)
  const scored=value.filter((_,k)=>known[k])
  const low=Math.min(0,...scored),high=Math.max(0,...scored)
  const clamp=(n,most)=>Math.min(most,Math.max(0,n))
  function blend(list,u,v){
    const i=Math.min(cols-2,Math.floor(clamp(u,cols-1))),j=Math.min(rows-2,Math.floor(clamp(v,rows-1)))
    const a=clamp(u,cols-1)-i,b=clamp(v,rows-1)-j,k=j*cols+i
    return (list[k]*(1-a)+list[k+1]*a)*(1-b)+(list[k+cols]*(1-a)+list[k+cols+1]*a)*b
  }
  const weight=known.map(Number)
  // Smooth copy for shading only: a Catmull-Rom patch through the same nodes.
  const node=(i,j)=>value[clamp(j,rows-1)*cols+clamp(i,cols-1)]
  const spline=(p0,p1,p2,p3,t)=>.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t)
  function soft(u,v){
    const i=Math.min(cols-2,Math.floor(clamp(u,cols-1))),j=Math.min(rows-2,Math.floor(clamp(v,rows-1)))
    const a=clamp(u,cols-1)-i,b=clamp(v,rows-1)-j
    const row=n=>spline(node(i-1,j+n),node(i,j+n),node(i+1,j+n),node(i+2,j+n),a)
    return spline(row(-1),row(0),row(1),row(2),b)
  }
  return {
    cols,rows,value,known,low,high,
    best:scored.length?value.reduce((most,n,k)=>known[k]&&(most<0||n>value[most])?k:most,-1):-1,
    worst:scored.length?value.reduce((least,n,k)=>known[k]&&(least<0||n<value[least])?k:least,-1):-1,
    above:value.filter((n,k)=>known[k]&&n>0).length,
    scored:scored.length,
    at:(u,v)=>blend(value,u,v),
    trust:(u,v)=>blend(weight,u,v),
    soft
  }
}

// Where the blended surface meets level, as short segments [u0,v0,u1,v1] in
// grid units. Each cell is cut into steps x steps squares of two triangles.
export function shore(field,steps=4,level=0){
  const out=[],{cols,rows}=field
  const nu=(cols-1)*steps,nv=(rows-1)*steps
  const h=(a,b)=>field.at(a/steps,b/steps)-level
  const cut=(a,b)=>{const t=a[2]/(a[2]-b[2]);return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]}
  for(let b=0;b<nv;b++)for(let a=0;a<nu;a++){
    const p=[[a,b,h(a,b)],[a+1,b,h(a+1,b)],[a+1,b+1,h(a+1,b+1)],[a,b+1,h(a,b+1)]]
    for(const [x,y,z] of [[p[0],p[1],p[2]],[p[0],p[2],p[3]]]){
      const ends=[]
      for(const [m,n] of [[x,y],[y,z],[z,x]])if((m[2]>0)!==(n[2]>0))ends.push(cut(m,n))
      if(ends.length===2)out.push([ends[0][0]/steps,ends[0][1]/steps,ends[1][0]/steps,ends[1][1]/steps])
    }
  }
  return out
}

// A step for height bands that gives about eight bands over the span.
export function bandStep(span){
  for(const base of [.01,.02,.05,.1,.2,.5,1,2,5,10,20,50])if(span/base<=9)return base
  return 100
}

export const delayUnit=rows=>rows.every(n=>n%60===0)?'min':'s'
export const delayText=n=>n%60===0?n/60+' min':n+' s'
