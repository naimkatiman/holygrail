import { names, icon, button, note, small, escape, option, badge } from './ui.js'
import { detail } from './proof-view.js'
import { recordsForm } from './record-view.js'

export const fields = {
  prices:['Price history','Midpoint OHLC candles or bid/ask ticks. CSV, TSV or MT5 text.','.csv,.tsv,.txt'],
  signals:['Signal history','Single-target CSV or Telegram Desktop JSON. Requires prices.','.csv,.tsv,.txt,.json'],
  trades:['Closed positions','Single-currency CSV or English MT5 Positions HTML.','.csv,.txt,.tsv,.html,.htm'],
  equity:['Equity history','Balance, equity and any external cash flows. CSV or TSV.','.csv,.tsv,.txt']
}
export const requirements = {signals:'Add price history and signals for the same market.',lab:'Add candle history to test rules, or ticks and their signals.',journal:'Add an MT5 closed positions report or a trades CSV.',risk:'Add balance and equity observations with cash flows.',replay:'Add a price history file with at least two observations.'}

function importForm(view) {
  const inputs = Object.entries(fields).map(([key,[title,help,accept]])=>`
    <div class="file-input"><label for="file-${key}">${title}</label>
      <span><button data-action="template" data-key="${key}" type="button">CSV</button>${key==='prices'?' · <button data-action="template" data-key="ticks" type="button">Ticks</button>':''}</span>
      <small>${help}</small>
      <input id="file-${key}" name="${key}" type="file" accept="${accept}"></div>`).join('')
  return `<form id="import-form">
    <p>${requirements[view]} Files are read in this tab. Loading replaces the whole workspace and clears practice history.</p>
    ${inputs}
    <details class="file-options"><summary>${icon('settings',16)} Clock and price settings ${icon('down',16)}</summary>
      <div class="settings-grid">
        <label>Symbol if missing<input name="symbol" type="text" placeholder="XAUUSD" maxlength="24"></label>
        <label>Local offset in minutes<input type="number" name="offset" value="0" min="-840" max="840" step="1"></label>
        <label>Bar length in seconds<input type="number" name="interval" value="0" min="0" max="2678400"></label>
      </div>
      <p class="helper">Offset is minutes east of UTC. Use 480 for Kuala Lumpur. Explicit timezones take priority. A bar length of zero infers the interval. Supply fully populated tick rows. Convert bid-only bars to midpoints before importing.</p>
    </details>
    <details><summary>Telegram format and limitations ${icon('down',16)}</summary>
      <p>Use one exported chat with messages like <code>BUY XAUUSD @ 2500 SL 2490 TP 2520</code>. Limit and stop entries are supported. Replies, zones and multi-target posts are skipped. Edited signals stay unscored. An export cannot prove deleted posts or the time you saw a signal.</p>
    </details>
    <p class="helper">24 MiB per file. Use the CSV links for synthetic templates. Export sensitive work before replacing it.</p>
    <div id="problem" role="alert"></div>
    <div class="dialog-actions">${button('dismiss','Cancel')}<button type="submit" class="btn primary">Load workspace ${icon('arrow')}</button></div>
    </form>`
}

export function dialogContent(action,ctx,r,index) {
  switch(action) {
    case 'records':return ['Public records',recordsForm]
    case 'import':return ['Import data',importForm(ctx.view)]
    case 'detail':return ['Signal '+escape(r.rows[index].id),detail(r.rows[index])]
    case 'source':return ['Choose a dataset',`<p>Switching datasets clears the current files and practice session. Export a report first if you need a record.</p>
      <div class="choices">${['XAUUSD','BTCUSDT'].map((key,i)=>`<button data-action="sample" data-key="${key}">${icon(i?'btc':'gold',22)} <span>${key}<small>${i?'Bitcoin / Tether':'Gold / US dollar'} · Synthetic</small></span>${icon('right')}</button>`).join('')}
      ${button('import','Import your files','import')}</div>`]
    case 'patterns':return ['How we flag positions',`<p>Compare lots with the median of up to 20 positions in the same market closed before the next entry. At least five earlier positions are required.</p>
      <p>Double usual size means at least twice that median. A larger entry after loss needs at least 1.5 times the median and an entry within 15 minutes of a loss.</p>
      <p>No recorded stop means a supplied stop column is blank or zero. A missing column is unknown. These observations do not establish why someone traded.</p>`]
    case 'units':return ['Risk and costs',`<p>1R is the absolute distance between planned entry and stop. If entry is 100 and stop is 98, a favorable move of 3 is +1.5R before costs.</p>
      <p>Net R deducts spread, slippage and fees. A later entry can change the result. Summed R and drawdown describe a sequence of separate ideas, without account sizing or concurrent exposure.</p>
      <p>1 basis point (bp) = 0.01%. A market order uses the first available opening price after the eligibility time. Candles cannot identify an exact fill.</p>`]
    case 'export':return ['Export report',`<div class="row">${badge(names[ctx.view],'neutral')}${badge(ctx.data.demo?'Synthetic data':'Local files','neutral')}</div>
      <p>Save aggregate results and a SHA-256 fingerprint. The JSON omits individual trades and messages. Totals may still be sensitive.</p>
      <div class="choices">${button('save','Download JSON report','export')}
      ${['signals','lab'].includes(ctx.view)?button('rows','Download detailed CSV','table'):''}
      ${button('print','Print current view or save PDF','print')}</div>
      <p class="helper">The detailed CSV includes times and results. Printouts include visible rows. Review them before sharing.</p>
      <h3>Verify a report</h3><p>Use the original files, view and settings. A match checks reproducibility only. It cannot authenticate a broker or prove when a signal was published.</p>
      <input id="check-report" type="file" accept=".json" aria-label="Select report to verify">
      <div id="problem" role="status"></div>`]
    case 'clear':return ['Clear the workspace?',`<p>Remove your files and current practice session from the app. The synthetic gold example will return. Saved downloads stay on your device.</p>
      <div class="dialog-actions">${button('dismiss','Cancel')}${button('confirm-clear','Clear data','trash','btn primary')}</div>`]
    case 'reset-session':return ['Restart practice?',`<p>Clear practice orders and conceal the future again. Imported files stay loaded.</p>
      <label>Start at<select id="start-at">${[10,25,50,75].map(n=>option(n,n+'% through history',25)).join('')}</select></label>
      <div class="dialog-actions">${button('dismiss','Cancel')}${button('restart-confirm','Restart','reset','btn primary')}</div>`]
    case 'guide':return ['Research guide',`<p>Start with the synthetic example or import your own records. Synthetic data includes deliberate trends and losses and follows no exchange calendar.</p>
      ${Object.entries(names).map(([key,label])=>`<h3>${icon(key,17)} ${label}</h3><p>${requirements[key]}</p>`).join('')}
      <p>No broker account or keys are needed. The app stores no files after reload. Results are conditional simulations or summaries of user-supplied history. Past performance cannot predict future returns.</p>
      <a href="./docs/methodology.md" target="_blank" rel="noopener">Read the calculation methods ${icon('arrow',14)}</a>`]
    default:throw Error('Unknown dialog.')
  }
}

export function openDialog(el,action,ctx,r,index) {
  const [title,contents]=dialogContent(action,ctx,r,index)
  el.innerHTML='<header><h2 id="dialog-title">'+title+'</h2>'+small('dismiss','Close window','close')+'</header><div class="dialog-body">'+contents+'</div>'
  if (!el.open) el.showModal()
  el.scrollTop=0
  el.querySelector('.small').focus()
}
