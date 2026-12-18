// Equal-width bins, open on the left. A loss exactly at the threshold
// belongs to the same side of the boundary as in the exported report.
export function distribution(host, periods, limit, onLimit, onSelect) {
  const change = periods.map(p => p.change * 100)
  const hit = value => value <= -limit + 1e-10
  const count = change.filter(hit).length
  const worst = change.indexOf(Math.min(...change))
  const date = i => new Date(periods[i].end + 'T00:00Z')
    .toLocaleDateString('en-GB', { day:'numeric', month:'short', timeZone:'UTC' })
  const pct = v => +v.toFixed(3) + '%'
  const lo = Math.min(0, ...change), hi = Math.max(0, ...change)
  const width = Math.max(.05, Math.ceil((hi - lo) / 16 * 20) / 20)
  const bucket = n => Math.ceil((n + limit - 1e-10) / width)
  const first = bucket(lo), last = bucket(hi)
  const bins = Array.from({length:last-first+1}, () => [])
  change.forEach((value,i) => bins[bucket(value)-first].push(i))
  const peak = Math.max(1, ...bins.map(bin => bin.length))
  const edge = k => (first+k-1)*width-limit
  const zero = -edge(0) / (bins.length*width)
  const cut = (1-first) / bins.length

  host.classList.add('fx-dist')
  host.innerHTML = `
    <div class="dist-head">
      <label for="fx-limit">Loss of at least
        <select id="fx-limit">${[.5,1,2].map(n=>`<option value="${n}" ${n===limit?'selected':''}>${n}%</option>`).join('')}</select>
      </label>
      ${count ? `<button type="button" class="dist-worst" aria-label="View largest percentage loss, window ending ${date(worst)}">Worst · ${date(worst)}
        <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 12 4M4 4h8v8"/></svg>
      </button>` : ''}
    </div>
    <div class="dist-body">
      <div class="dist-stat" role="status" aria-atomic="true">
        <strong>${(100*count/Math.max(1,change.length)).toFixed(1)}%</strong>
        <span id="fx-hit">${count} of ${periods.length} windows</span>
      </div>
      <div class="dist-chart" role="group" aria-label="Change by window. Use the arrow keys to browse ranges. Select a bar to inspect its latest window.">
        <div class="dist-bars">
          ${bins.map((bin,i) => {
            if (!bin.length) return '<i aria-hidden="true"></i>'
            const latest=bin.at(-1)
            const title=`${pct(edge(i))} to ${pct(edge(i+1))} · ${bin.length} window${bin.length===1?'':'s'}`
            return `<button type="button" data-bin="${i}" tabindex="-1" data-caption="${title}" aria-label="${title}. View latest ending ${date(latest)}" class="${hit(change[latest])?'breach':''}" style="--size:${100*bin.length/peak}%"></button>`
          }).join('')}
          ${cut>0&&cut<1?`<span class="dist-cut" style="left:${cut*100}%" aria-hidden="true"></span>`:''}
        </div>
        <div class="dist-scale" aria-hidden="true">
          <span>${pct(edge(0))}</span>
          ${zero>.22&&zero<.78?`<span style="left:${zero*100}%">0%</span>`:''}
          <span>${pct(edge(bins.length))}</span>
        </div>
        <span class="dist-hint" aria-hidden="true" hidden></span>
      </div>
    </div>`

  const select = host.querySelector('#fx-limit')
  select.onchange = () => {
    onLimit(+select.value)
    host.querySelector('#fx-limit')?.focus({preventScroll:true})
  }
  const jump = host.querySelector('.dist-worst')
  if (jump) jump.onclick = () => onSelect(worst)
  const buttons = [...host.querySelectorAll('[data-bin]')]
  const hint = host.querySelector('.dist-hint')
  if (buttons.length) buttons[0].tabIndex = 0
  buttons.forEach((button,i) => {
    const show = () => {hint.textContent=button.dataset.caption; hint.hidden=false}
    button.onpointerenter = show
    button.onpointerleave = button.onblur = () => {hint.hidden=true}
    button.onfocus = () => {
      buttons.forEach(b => {b.tabIndex = b===button ? 0 : -1})
      show()
    }
    button.onclick = () => onSelect(bins[+button.dataset.bin].at(-1))
    button.onkeydown = e => {
      const next = {ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:buttons.length-1}
      if (!Object.hasOwn(next,e.key)) return
      e.preventDefault()
      buttons[next[e.key]]?.focus()
    }
  })
}
