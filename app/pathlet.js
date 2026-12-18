// For a short position, lower quotes produce a higher return.
export function holdingPath(rows,window,side){
  const at=rows.findIndex(r=>r.end===window.end)
  const start=rows.findIndex(r=>r.start===window.start)
  const samples=[0,...rows.slice(start,at+1).map(r=>side*(r.to-window.from)/window.from)]
  const min=Math.min(...samples),max=Math.max(...samples)
  const y=n=>max===min?30:50-40*(n-min)/(max-min)
  const nodes=samples.map((value,i)=>[4+292*i/(samples.length-1),y(value)])
  const line='M'+nodes.map(n=>n.join(',')).join('L')
  const last=nodes.at(-1)[1]
  return `<svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="trail-fill" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".23"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${line}V60H4Z" fill="url(#trail-fill)"/>
    <path d="M0 ${y(0)}H300" stroke="#ffffff44" stroke-dasharray="4 4"/>
    <path d="${line}" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${nodes.map(([x,v])=>`<circle cx="${x}" cy="${v}" r="2.5" fill="#15151e" stroke="currentColor" stroke-width="1.5"/>`).join('')}
    <circle cx="296" cy="${last}" r="4" fill="currentColor"/></svg>`
}
