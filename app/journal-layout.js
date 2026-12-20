// Where every piece of the Checkup model sits, in model units, for the 3D
// stage and the flat chart alike. Pure: no DOM, no three.js.
//
// The plinth's top is break-even, one plane for every bucket. Each bucket
// owns one equal slot along it, so the axis stays even and linear. A gain
// stands on the top; a loss is sunk into it: a bar set into a pocket cut
// down from the top, as deep as the loss, open at the front so its depth
// reads, its front a little behind the plinth's face. Both on one scale per
// lens. Under the deepest pocket a lip names the buckets. Under the lip a tray
// holds the trades of the selected bucket in two rows, wins over losses, each
// trade a tile whose length is its share of the bucket. Both rows start at
// the same edge, so the longer row is the side that won.
export const FRONT=.55,FACE=FRONT-.16,DEEP=.9,BACK=FACE-DEEP-.02,GAP=.1,ROW=.4,LIP=.7,BASE=.2,CUT=.22
export const CHANNEL=ROW*2+GAP*3
// A loss bar sits in its pocket with this much clearance at the sides and the floor.
export const SEAT=.028
// A wide plinth for a desk, a short one in the hand. share: block width per
// slot; most: the tallest the value scale may get, in model units; tray: the
// share of the tray the longer row takes, the rest holds its caption.
export const wide={length:13,block:1.45,share:.56,most:6.4,margin:.34,cap:.36,tray:.7,narrow:false}
export const slim={length:7.2,block:.9,share:.6,most:7.6,margin:.1,cap:.14,tray:.62,narrow:true}
export const side=form=>form.length/2+form.margin+form.cap

// The levels of one lens: the highest gain and the deepest loss among bucket totals.
export function level(values){
  let up=0,down=0
  for(const v of values){if(v===null)continue;up=Math.max(up,v);down=Math.max(down,-v)}
  return {up,down}
}

// One linear scale for a lens: model units per account-currency unit. The
// span from the deepest loss to the highest gain takes the budget the screen
// leaves. The plinth is as deep as the deepest pocket plus room for its
// label, so no well stands empty below the data. room is that label room;
// least the shallowest a non-zero bucket may be drawn (a few pixels).
export function measure(lv,form,budget,room=.45,least=.05){
  const total=lv.up+lv.down,scale=total>0?budget/total:1
  const high=lv.up*scale,low=Math.max(lv.down?least:0,lv.down*scale)
  return {scale,high,low,pit:Math.max(.42,low+room),peak:high+room,room,least}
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
// A block's signed height. A non-zero value never vanishes: it keeps the
// scale's least height, so a small loss is still a pocket you can see.
export const tall=(v,size)=>v===null?0:v===0?0:Math.sign(v)*Math.max(Math.abs(v)*size.scale,size.least??.05)
// The pockets cut into the plinth's top for one lens: one per losing bucket,
// as wide as its bar plus the seat, as deep as its bar plus the seat.
export function pockets(values,form,size){
  const list=slots(values.length,form),out=[]
  values.forEach((v,i)=>{
    const h=tall(v,size)
    if(h<0)out.push({x0:list[i].x-list[i].w/2-SEAT,x1:list[i].x+list[i].w/2+SEAT,depth:-h+SEAT})
  })
  return out
}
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
// largest first. The longer row takes form.tray of the tray, both rows start
// at its left edge, so their ends compare the bucket's gains with its losses.
// Each tile spans its share of the row; the gap between tiles is carved out
// of the tiles, so a row always ends exactly at its total. A trade too short
// to touch (under least model units) is drawn as a fine rib at its true
// length, never picked (at -1): the sheet lists it. Past most tiles in a row
// the smallest trades share one last rib, so the row still ends at its total.
export function tray(split,form,size,least=0,most=90){
  const r=rows(size),start=-form.length/2+.14,reach=(form.length-.28)*form.tray
  const sum=list=>list.reduce((a,b)=>a+Math.abs(b),0)
  const longest=split?Math.max(sum(split.up),sum(split.down)):0
  const per=longest>0?reach/longest:0
  const tiles=[],ends={win:start,loss:start}
  const lay=(list,at,row,y)=>{
    let x=start
    const put=(v,rank,fine)=>{
      const len=Math.abs(v)*per,cut=fine?Math.min(.012,len*.25):Math.min(.028,len*.3)
      tiles.push({x0:x+cut/2,x1:Math.max(x+cut/2+.006,x+len-cut/2),y,row,v,at:fine?-1:rank,fine})
      x+=len
    }
    // Largest first: every trade from the first too-short one on is a rib.
    let shown=list.findIndex(v=>Math.abs(v)*per<least)
    if(shown<0)shown=list.length
    shown=Math.min(shown,most)
    for(let k=0;k<shown;k++)put(list[k],at[k],false)
    const ribs=list.slice(shown),room=most-shown
    if(ribs.length<=room)for(const v of ribs)put(v,-1,true)
    else{
      for(const v of ribs.slice(0,room-1))put(v,-1,true)
      put(ribs.slice(room-1).reduce((a,b)=>a+b,0),-1,true)
    }
    return x
  }
  if(split){
    ends.win=lay(split.up,split.upAt,1,r.win)
    ends.loss=lay(split.down,split.downAt,-1,r.loss)
  }
  return {tiles,ends,start,end:start+(form.length-.28),per,rows:r}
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
