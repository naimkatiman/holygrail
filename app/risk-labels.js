// Chips that name places on the risk model: the worst moment, the recovery,
// a cash flow, the equity edge and the hovered snapshot. Each chip sits on
// the first side of its anchor that is free of the frame and of the chips
// placed before it, and a short leader joins the two. Sizes are measured only
// when a chip's text changes (measure), so placing never reads layout and
// only writes a transform when a chip actually moves.
const NS='http://www.w3.org/2000/svg'
const GAP=9

export function tagLayer(ties){
  const sizes=new Map(),moved=new Map(),seen=new Map()
  const line=document.createElementNS(NS,'path'),dots=document.createElementNS(NS,'path')
  dots.setAttribute('class','vault-dot')
  ties.replaceChildren(line,dots)
  let drawn='',dotted=''
  const box=(side,x,y,w,h)=>side==='below'?[x-w/2,y+GAP]:side==='above'?[x-w/2,y-GAP-h]:side==='right'?[x+GAP,y-h/2]:[x-GAP-w,y-h/2]
  const clash=(a,b)=>a[0]<b[0]+b[2]+6&&a[0]+a[2]+6>b[0]&&a[1]<b[1]+b[3]+4&&a[1]+a[3]+4>b[1]
  function show(node,on){
    if(seen.get(node)===on)return
    seen.set(node,on)
    node.style.visibility=on?'':'hidden'
  }
  return {
    // Text or state changed: read each size once, outside any frame.
    measure(nodes){for(const node of nodes)sizes.set(node,[node.offsetWidth,node.offsetHeight])},
    // items: [{node, at:[x,y] or null, sides:['below','right',...], dot}]
    // frame: {left, top, right, bottom} in host px; avoid: boxes [x,y,w,h] already taken.
    place(items,frame,avoid=[]){
      const taken=avoid.slice()
      let path='',marks=''
      for(const item of items){
        const size=sizes.get(item.node)
        if(!item.at||!size||!size[0]){show(item.node,false);continue}
        const [w,h]=size,[x,y]=item.at
        let spot=null
        for(const side of item.sides){
          let [bx,by]=box(side,x,y,w,h)
          if(side==='below'||side==='above')bx=Math.max(frame.left,Math.min(frame.right-w,bx))
          else by=Math.max(frame.top,Math.min(frame.bottom-h,by))
          const b=[bx,by,w,h]
          if(bx<frame.left-.5||by<frame.top-.5||bx+w>frame.right+.5||by+h>frame.bottom+.5)continue
          if(taken.some(t=>clash(b,t)))continue
          spot=b
          break
        }
        if(!spot){show(item.node,false);continue}
        taken.push(spot)
        const key=Math.round(spot[0]*2)/2+'px,'+Math.round(spot[1]*2)/2+'px'
        if(moved.get(item.node)!==key){moved.set(item.node,key);item.node.style.transform='translate('+key+')'}
        show(item.node,true)
        // The leader runs from the anchor to the nearest point of the chip.
        const ex=Math.max(spot[0]+4,Math.min(spot[0]+w-4,x)),ey=Math.max(spot[1],Math.min(spot[1]+h,y))
        if(Math.hypot(ex-x,ey-y)>3)path+='M'+x.toFixed(1)+' '+y.toFixed(1)+'L'+ex.toFixed(1)+' '+ey.toFixed(1)
        if(item.dot)marks+='M'+(x-2.5).toFixed(1)+' '+y.toFixed(1)+'a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0'
      }
      if(path!==drawn){drawn=path;line.setAttribute('d',path)}
      if(marks!==dotted){dotted=marks;dots.setAttribute('d',marks)}
    },
    release(){ties.replaceChildren();sizes.clear();moved.clear();seen.clear()}
  }
}
