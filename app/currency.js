// Inline vector roundels keep the pair picker usable offline.
const marks={
  EUR:'<rect width="30" height="30" fill="#224fb5"/>'+Array.from({length:12},(_,i)=>'<circle cx="15" cy="6.6" r="1.15" fill="#ffda51" transform="rotate('+30*i+' 15 15)"/>').join(''),
  USD:'<path stroke="#d94b55" stroke-width="2.4" d="M0 1h30M0 6h30M0 11h30M0 16h30M0 21h30M0 26h30M0 30h30"/><path fill="#244780" d="M0 0h16v16H0z"/><path stroke="#fff" stroke-width="1.7" stroke-dasharray="1.5 2.5" d="M1 4h14M3 8h12M1 12h14"/>',
  MYR:'<path stroke="#d94b55" stroke-width="2" d="M0 1h30M0 5h30M0 9h30M0 13h30M0 17h30M0 21h30M0 25h30M0 29h30"/><path fill="#203873" d="M0 0h19v17H0z"/><path fill="#ffdc44" d="M12 4a5.5 5.5 0 1 0 0 10 5 5 0 1 1 0-10M14 6l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>',
  JPY:'<circle cx="15" cy="15" r="8" fill="#d82c4b"/>',
  GBP:'<rect width="30" height="30" fill="#203873"/><path stroke="white" stroke-width="6" d="M0 0l30 30M0 30L30 0"/><path stroke="#de3651" stroke-width="2" d="M0 0l30 30M0 30L30 0"/><path stroke="white" stroke-width="9" d="M15 0v30M0 15h30"/><path stroke="#de3651" stroke-width="5" d="M15 0v30M0 15h30"/>'
}
export function flags(pair){
  return pair.split('/').map(c=>'<svg viewBox="0 0 30 30" aria-hidden="true">'+marks[c]+'</svg>').join('')
}
