'use strict';
// Monthly archive: reads only approved, publicly deployed news metadata.
// Uses publication date only; never substitutes discovery/review timestamps.
(() => {
  const yearEl = document.querySelector('#yearFilter');
  const monthEl = document.querySelector('#monthFilter');
  const sortEl = document.querySelector('#archiveSort');
  const searchEl = document.querySelector('#archiveSearch');
  const resultsEl = document.querySelector('#archiveResults');
  const countEl = document.querySelector('#archiveCount');
  const updatedEl = document.querySelector('#archiveUpdated');
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  let archive = [];

  function dateFromArticle(article) {
    // For date-only values, parse in UTC to avoid timezone-induced month shifts.
    const value = article.published_at || article.publication_date;
    if (typeof value !== 'string' || !value.trim()) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(value);
    if (!match) return null;
    const y = Number(match[1]), m = Number(match[2]), d = Number(match[3]);
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m-1 || t.getUTCDate() !== d) return null;
    return t;
  }

function olderThan30Days(date) {
  if (!date) return true;

  const now = new Date();

  // First day of the previous calendar month
  const cutoff = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1
  );

  const cutoffUTC = Date.UTC(
    cutoff.getFullYear(),
    cutoff.getMonth(),
    1
  );

  return date.getTime() < cutoffUTC;
}

  function make(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  function safeUrl(value) {
    try { const u = new URL(value); return ['https:','http:'].includes(u.protocol) ? u.href : null; }
    catch { return null; }
  }
  function formattedDate(t) { return t ? `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}` : 'Publication date unknown'; }
  function articleSearch(a) {
    const fields = [a.title, a.source, a.source_country, a.incident_country, a.incident_state, a.category, a.species];
    return fields.map(v => Array.isArray(v) ? v.join(' ') : String(v || '')).join(' ').toLowerCase();
  }
  function category(a) { return a.category || 'Wildlife news'; }
  function fillYears() {
    const years = [...new Set(archive.map(x => x.date && x.date.getUTCFullYear()).filter(Boolean))].sort((a,b)=>b-a);
    years.forEach(y => {const opt = make('option',null,y);opt.value=String(y);yearEl.append(opt);});
    if (archive.some(x => !x.date)) { const opt=make('option',null,'Date unknown');opt.value='unknown';yearEl.append(opt); }
  }
  function render() {
    const y = yearEl.value, m = monthEl.value, q = searchEl.value.toLowerCase().trim();
    let filtered = archive.filter(x => {
      if (y === 'unknown' && x.date) return false;
      if (y !== 'all' && y !== 'unknown' && (!x.date || String(x.date.getUTCFullYear()) !== y)) return false;
      if (m !== 'all' && (!x.date || String(x.date.getUTCMonth()+1) !== m)) return false;
      return !q || articleSearch(x.article).includes(q);
    });
    filtered.sort((a,b) => {
      const da=a.date?a.date.getTime():-Infinity, db=b.date?b.date.getTime():-Infinity;
      return sortEl.value==='asc'? da-db : db-da;
    });
    countEl.textContent = `${filtered.length} archived ${filtered.length === 1 ? 'report' : 'reports'} · ${archive.length} total`;
    resultsEl.replaceChildren();
    if (!filtered.length) {
      resultsEl.append(make('p','archive-empty',archive.length ? 'No reports match these filters. Try All years and All months.' : 'No archived reports yet. New approved reports will appear here once they are older than 30 days.'));
      return;
    }
    const groups = new Map();
    filtered.forEach(x => {
      const key = x.date ? `${x.date.getUTCFullYear()}-${String(x.date.getUTCMonth()+1).padStart(2,'0')}` : 'unknown';
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(x);
    });
    for (const [key, rows] of groups) {
      const section=make('section','archive-month');
      const heading=make('h2');
      if(key==='unknown') heading.append(document.createTextNode('Date unknown'));
      else {const [year,month]=key.split('-');heading.append(document.createTextNode(`${MONTHS[Number(month)-1]} ${year}`));}
      heading.append(make('span',null,`${rows.length} ${rows.length===1?'report':'reports'}`));
      section.append(heading);
      const grid=make('div','archive-list');
      rows.forEach(({article:a,date}) => {
        const card=make('article','archive-entry');
        
const country = String(a.incident_country || '').trim();
const state = String(a.incident_state || '').trim();

const location = country
  ? country + (
      country.toLowerCase() === 'india' && state
        ? ' · ' + state
        : ''
    )
  : 'Location not verified';

card.append(
  make('div', 'country-label', location.toUpperCase())
);

        card.append(make('span','archive-category',category(a)));
        card.append(make('h3',null,a.title || 'Untitled report'));
        const info = [a.source || 'News source',formattedDate(date)];
        if(a.incident_country) info.push(a.incident_country);
        if(a.incident_state) info.push(a.incident_state);
        card.append(make('div','archive-meta',info.join(' · ')));
        const url=safeUrl(a.url);
        if(url) {const link=make('a',null,'Read original report ↗');link.href=url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
        grid.append(card);
      });
      section.append(grid);resultsEl.append(section);
    }
  }
  [yearEl,monthEl,sortEl,searchEl].forEach(el=>el.addEventListener(el===searchEl?'input':'change',render));
  document.querySelector('#clearFilters').addEventListener('click',()=>{
    yearEl.value='all'; monthEl.value='all'; sortEl.value='desc'; searchEl.value=''; render();
  });
  fetch('data/published.json',{cache:'no-store'}).then(r => {if(!r.ok) throw new Error(`HTTP ${r.status}`);return r.json();}).then(rows=>{
    if (!Array.isArray(rows)) throw new Error('Expected an array of articles');
    archive=rows.filter(a=>a && ['published','approved'].includes(String(a.status).toLowerCase()))
      .map(article=>({article,date:dateFromArticle(article)}))
      .filter(x=>olderThan30Days(x.date));
    fillYears();render();updatedEl.textContent=`Data loaded ${new Date().toLocaleString('en-IN')}`;
  }).catch(err=>{
    countEl.textContent='Archive unavailable';resultsEl.replaceChildren(make('p','archive-empty',
      'Could not load approved reports. Confirm that data/published.json is included in the GitHub Pages deployment.'));
    updatedEl.textContent=err.message;
  });
})();
