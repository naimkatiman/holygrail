import { checkArchive, checkCosts } from '../lib/records.js'
import { escape, button, multiple, note } from './ui.js'

export const recordsForm = `<form id="records-form" hidden>
  <h3>Check an existing export</h3>
  <p>Use a Clasig root and all its archive pages, or one TradeClaw cost export with provenance. Files stay on this device.</p>
  <label>JSON files<input id="records-files" name="records" type="file" accept=".json" multiple required></label>
  <div class="settings-grid">
    <label>TradeClaw pair, optional<input name="pair" type="text" placeholder="XAUUSD" maxlength="24"></label>
    <label>UTC month, optional<input type="month" name="month"></label>
  </div>
  <details><summary>How to get the data</summary>
    <p>Use the public TradeClaw cost-field endpoint with <code>include=provenance</code>. For Clasig, save <code>root.json</code> and all <code>archive.json</code> pages with the same root. The command-line checks can fetch these directly with the explicit <code>--live</code> option.</p>
    <a href="./docs/methodology.md" target="_blank" rel="noopener">Read the source instructions</a>
  </details>
  <div class="dialog-actions">${button('dismiss','Close')}<button class="btn primary" type="submit">Check files</button></div>
  <div id="problem" role="alert"></div>
  <section id="verification" aria-live="polite"></section>
</form>`

export async function checkFiles(files, pair, month) {
  if (files.length===1) return checkCosts(files[0],{pair,month})
  if (pair||month) throw Error('Remove the pair and month to verify the entire Clasig archive.')
  const roots=files.filter(x=>x?.scenarioCount!=null&&!x.records)
  if (roots.length!==1) throw Error('Select one root and every archive page.')
  return checkArchive(roots[0],files.filter(x=>x!==roots[0]))
}

export function verificationResult(r) {
  const rows=r.source==='Clasig'?[
    ['Scenarios',r.records],['Events checked',r.events],['Scored',r.counts.evaluated??0],
    ['Unresolved',r.counts.unresolved??0],['Publication overlap',r.unresolved.publication_overlap??0],
    ['Source revisions',r.unresolved.source_revision??0],['Published root',r.root]
  ]:[
    ['Market',r.pair],['Period',r.month],['Scored ideas',r.n],
    ['Positive before costs',r.positivesBefore],['Positive after costs',r.positivesAfter],
    ['Mean before costs',multiple(r.grossMeanR)],['Mean modeled cost',multiple(r.costMeanR,false)],
    ['Mean after costs',multiple(r.netMeanR)],['Potentially truncated',r.possiblyTruncated?'Yes':'No']
  ]
  const archive=r.source==='Clasig'
  const total=archive?r.records:r.n
  const primary=archive?r.counts.evaluated??0:r.positivesAfter
  const secondary=archive?r.counts.unresolved??0:0
  const bar=total?`<div class="verify-strip" aria-hidden="true">
    <i style="width:${primary/total*100}%"></i><i style="width:${secondary/total*100}%"></i>
    </div><div class="verify-key"><span>${archive?'Scored':'Positive after costs'} ${primary}</span>
    ${archive?'<span>Unresolved '+secondary+'</span>':''}<span>Other ${total-primary-secondary}</span></div>`:''
  return '<h3>'+r.source+' · '+(r.source==='Clasig'?'Archive matches root':'Cost arithmetic matches')+'</h3>'+bar+'<dl>'+
    rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+escape(v)+'</dd></div>').join('')+'</dl>'+note(r.limitation)
}
