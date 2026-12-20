// Pure choices behind numbered axes and gain and loss marks: round levels
// that always include zero, labels that never overlap, and a sign, direction
// and shape for every value so colour is never the only cue.

const NICE=[1,2,2.5,5,10]

// The smallest round step (1, 2, 2.5 or 5 times a power of ten) at least raw.
function round(raw){
  const power=10**Math.floor(Math.log10(raw))
  for(const n of NICE)if(n*power>=raw*(1-1e-9))return n*power
  return 10*power
}

// Round levels for a value axis from min to max, ascending. Zero is always
// one of them: a range that does not reach zero is extended to it. Between
// three and most+1 levels, all inside the (extended) range.
export function levels(min,max,most=5){
  const a=Math.min(min,max,0),b=Math.max(min,max,0)
  if(!(b-a>0))return [-1,0,1]
  let step=round((b-a)/Math.max(1,most-1))
  const make=s=>{
    const out=[]
    for(let k=Math.ceil(a/s-1e-9);k<=Math.floor(b/s+1e-9);k++)out.push(Number((k*s).toPrecision(12))||0)
    return out
  }
  let out=make(step)
  // Too few: the next finer round step.
  for(let i=0;out.length<3&&i<4;i++){step=round(step/2.01);out=make(step)}
  return out
}

// Indexes of the boxes {x,y,w,h} to keep, in priority order: a box is kept
// unless it comes within gap px of one already kept. Missing boxes are skipped.
export function thin(boxes,gap=4){
  const kept=[]
  boxes.forEach((a,i)=>{
    if(!a)return
    const clash=kept.some(k=>{const b=boxes[k];return a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y})
    if(!clash)kept.push(i)
  })
  return kept
}

// How a value reads without colour: its sign, its direction from zero and a
// shape. Views use tone for the class and name for spoken text.
export function polarity(value){
  if(value>0)return {tone:'gain',sign:'+',direction:'up',shape:'▲',name:'gain'}
  if(value<0)return {tone:'loss',sign:'−',direction:'down',shape:'▼',name:'loss'}
  return {tone:'flat',sign:'',direction:'none',shape:'●',name:'no change'}
}
