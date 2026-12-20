// Where every piece of the Checkup model sits, in model units, for the 3D
// stage and the flat chart alike. Pure: no DOM, no three.js.
//
// The plinth's top edge is break-even. Each bucket owns one equal slot along
// it, so the axis stays even and linear: a gain stands on the plate, a loss
// hangs from the plate's front edge, set into the face and standing PROUD
// of it (HANG deep in all), both on one
// scale per lens. Under the deepest loss a lip
// names the buckets. Under the lip a tray holds the trades of the selected
// bucket in two rows, wins over losses, each trade a tile whose length is its
// amount on one tray scale per lens. Both rows start at the same edge, so the
// longer row is the side that won, by exactly the bucket's net.
export const ROOF=.03,FRONT=.55,BACK=-2.3,WALL=-1.1,FACE=FRONT-.12,DEEP=.96,HANG=.3,PROUD=.08
export const LIP=.7,ROW=.4,GAP=.1,BASE=.2,CUT=.22
export const CHANNEL=ROW*2+GAP*3
// A wide plinth for a desk, a short one in the hand. share: block width per
// slot; most: the tallest the value scale may get, in model units; tray: the
// share of a tray row the longest row of the lens may take, so its caption fits.
export const wide={length:13,block:1.45,share:.56,most:6.4,margin:.34,cap:.36,tray:.6,narrow:false}
export const slim={length:7.2,block:.9,share:.6,most:7.6,margin:.1,cap:.14,tray:.42,narrow:true}
export const side=form=>form.length/2+form.margin+form.cap

// The levels of one lens: the highest gain and the deepest loss among bucket
// totals, and the larger gross side of any one bucket for the tray scale.
export function level(values,gross){
  let up=0,down=0,most=0
  for(const v of values){if(v===null)continue;up=Math.max(up,v);down=Math.max(down,-v)}
  for(const g of gross)most=Math.max(most,g.up,g.down)
  return {up,down,most}
}

// One linear scale for a lens: model units per account-currency unit. The
// span from the deepest loss to the highest gain takes the budget the screen
// leaves. The niche is as deep as the deepest loss plus room for its label,
// so no well stands empty below the data. room is that label room in model units.
export function measure(lv,form,budget,room=.45){
  const total=lv.up+lv.down,scale=total>0?budget/total:1
  const high=lv.up*scale,low=lv.down*scale
  return {scale,high,low,pit:Math.max(.42,low+room),peak:high+room,room}
}
// Model units of value height the screen leaves once the fixed parts (lip,
// tray, base and the label rooms) are paid for. unit is CSS px per model unit
// at the width the plinth spans.
export function budget(view,inset,form){
  const unit=Math.max(40,view.width-inset.left-inset.right)/(side(form)*2)
  const fixed=LIP+CHANNEL+BASE
  const free=(view.height-inset.top-inset.bottom)/unit-fixed-2*(26/unit)
  return {unit,value:Math.max(1.6,Math.min(form.most,free))}
}
export const bottom=size=>-(size.pit+LIP+CHANNEL+BASE)

// Equal slots: centre, block width and the slot's own span.
export function slots(n,form){
  const u=form.length/Math.max(1,n),w=Math.min(u*form.share,form.block)
  return Array.from({length:n},(_,i)=>{const x0=-form.length/2+i*u;return {x:x0+u/2,x0,x1:x0+u,w}})
}
// A block's signed height. A non-zero value never vanishes: it keeps a sliver.
export const tall=(v,size)=>v===null?0:v===0?0:Math.sign(v)*Math.max(Math.abs(v)*size.scale,.05)
// Index of the slot under model x.
export function slotAt(list,x){
  for(let i=0;i<list.length;i++)if(x<list[i].x1)return i
  return list.length-1
}

// The two tray rows, wins (row 1) over losses (row -1).
export function rows(size){
  const top=-(size.pit+LIP)
  return {top,low:top-CHANNEL,win:top-GAP-ROW/2,loss:top-GAP*2-ROW*1.5}
}
// Tiles of the selected bucket. split: {up, upAt, down, downAt} with amounts
// largest first. Each tile spans its cumulative share of the row; the gap
// between tiles is carved out of the tiles, so a row always ends exactly at
// its total on the tray scale. Returns tiles and the end of each row.
// A row holds at most most tiles: past that the smallest trades share one
// last tile (at -1, not pickable), so the row still ends at its total.
// from: where the rows would like to start (the selected slot's left edge), so
// the trades sit in front of their block; they shift left only as far as the
// longer row needs to end inside the tray.
export function tray(split,lv,form,size,most=90,from=null){
  const r=rows(size),left=-form.length/2+.14,reach=form.length-.28
  const per=lv.most>0?form.tray*reach/lv.most:0
  const sum=list=>list.reduce((a,b)=>a+Math.abs(b),0)*per
  const longest=split?Math.max(sum(split.up),sum(split.down)):0
  const start=from===null?left:Math.max(left,Math.min(from,left+reach-longest))
  const tiles=[],ends={win:start,loss:start}
  const lay=(list,at,row,y)=>{
    let x=start
    const put=(v,rank)=>{
      const len=Math.abs(v)*per,cut=Math.min(.028,len*.3)
      tiles.push({x0:x+cut/2,x1:Math.max(x+cut/2+.012,x+len-cut/2),y,row,v,at:rank})
      x+=len
    }
    const shown=list.length>most?most-1:list.length
    for(let k=0;k<shown;k++)put(list[k],at[k])
    if(shown<list.length)put(list.slice(shown).reduce((a,b)=>a+b,0),-1)
    return x
  }
  if(split){
    ends.win=lay(split.up,split.upAt,1,r.win)
    ends.loss=lay(split.down,split.downAt,-1,r.loss)
  }
  return {tiles,ends,start,per,rows:r}
}
// The tile under a model point on the tray's face, or -1.
export function tileAt(t,x,y){
  const r=t.rows,half=ROW/2+GAP/2
  const row=Math.abs(y-r.win)<=half?1:Math.abs(y-r.loss)<=half?-1:0
  if(!row)return -1
  for(let k=0;k<t.tiles.length;k++){
    const tile=t.tiles[k]
    if(tile.row===row&&x>=tile.x0-.02&&x<=tile.x1+.02)return tile.at<0?-1:k
  }
  return -1
}
