import { kbEntry } from './claims.js';
import { VERDICT_LABELS } from './claims-kb.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function dossierHtml(d) {
  if (!d) return '';
  const brand = (b) => `
    <div class="claim">
      <h3 style="font-size:1rem;margin:.25rem 0">${esc(b.entities[0]?.name || b.name)} <small>· <a href="https://${esc(b.domain)}" target="_blank" rel="noopener">${esc(b.domain)}</a> · found via ${esc(b.why.join(', '))}${b.guessed ? ' (domain guessed from the Instagram handle and confirmed on the site)' : ''}</small></h3>
      ${b.error ? `<p class="muted">${esc(b.error)}</p>` : ''}
      <table>
        <tr><th>Company</th><td>${b.entities.map((e) => `${esc(e.name)} <small><a href="${esc(e.source)}" target="_blank" rel="noopener">source</a></small>`).join('<br>') || '<span class="muted">not stated on the pages read</span>'}${b.dsld?.contacts?.length ? '<br>' + b.dsld.contacts.map((c) => `${esc(c.role)}: ${esc(c.name)}${c.place ? `, ${esc(c.place)}` : ''} <small>(NIH supplement label)</small>`).join('<br>') : ''}</td></tr>
        <tr><th>Contacts</th><td>${b.emails.map((e) => `<b>${esc(e.email)}</b> <span class="pill">${esc(e.kind)}</span>${e.ownDomain ? '' : ' <small>(different domain)</small>'} <small><a href="${esc(e.source)}" target="_blank" rel="noopener">source</a></small>`).join('<br>') || '<span class="muted">no email on the pages read; check the contact form</span>'}</td></tr>
        <tr><th>Creator / affiliate program</th><td>${b.platforms.map((p) => `${esc(p.platform)} <small><a href="${esc(p.source)}" target="_blank" rel="noopener">source</a></small>`).join('<br>') || '<span class="muted">none found</span>'}</td></tr>
        <tr><th>Health claims on the brand's own site</th><td>${b.siteClaims.map((x) => `<i>"${esc(x.quote)}"</i><br><small>${esc(kbEntry(x.kbId)?.title || '')} · suggested ${esc(VERDICT_LABELS[x.suggestedVerdict])} · <a href="${esc(x.source)}" target="_blank" rel="noopener">page</a></small>`).join('<br>') || '<span class="muted">no library matches</span>'}</td></tr>
        <tr><th>FDA recalls (openFDA)</th><td>${(b.recalls || []).map((r) => `${esc(r.date)} · ${esc(r.classification)} · ${esc(r.kind)} · ${esc(r.reason)} <small>(${esc(r.firm)})</small>`).join('<br>') || '<span class="muted">none found</span>'}</td></tr>
        <tr><th>Supplement labels (NIH DSLD)</th><td>${(b.dsld?.products || []).map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>${p.offMarket ? ' <small>(off market)</small>' : ''}${p.labelStatements ? `<br><small>Label says: ${p.labelStatements.map(esc).join('; ')}</small>` : ''}`).join('<br>') || '<span class="muted">none found</span>'}</td></tr>
        <tr><th>Check by hand</th><td>${(b.manual || []).map((m) => `<a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.label)}</a>`).join(' · ')}</td></tr>
      </table>
      <details><summary><small>${b.pages.length} page(s) read</small></summary><small>${b.pages.map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a>`).join('<br>')}</small></details>
    </div>`;
  return `
    <p><small>Researched ${esc(new Date(d.ranAt).toLocaleString())}. ${d.hubs.map((h) => `Read <a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.url)}</a> (${h.links.length} links).`).join(' ')}</small></p>
    ${sponsorTable(d.sponsorLinks || [])}
    ${d.brands.map(brand).join('') || ''}
    ${d.notes.map((n) => `<p class="notice">${esc(n)}</p>`).join('')}`;
}


// Every brand link found on the creator's pages, health products first.
function sponsorTable(list) {
  if (!list.length) return '';
  const row = (l) => `<tr><td><a href="${esc(l.resolvedTo || l.href)}" target="_blank" rel="noopener">${esc(l.host)}</a>${l.health ? ' <span class="pill">health</span>' : ''}</td><td>${l.code ? `<b>${esc(l.code)}</b>` : ''}</td><td>${l.tracked ? esc(l.network || 'tracked link') : '<span class="muted">plain link</span>'}</td><td><small><a href="${esc(l.source)}" target="_blank" rel="noopener">${esc((l.source || '').replace(/^https?:\/\//, '').slice(0, 40))}</a></small></td></tr>`;
  const tracked = list.filter((l) => l.tracked).length, health = list.filter((l) => l.health).length;
  return `<details open><summary><b>Sponsor links: ${list.length} brands</b> <small>(${tracked} with a code or tracked link · ${health} health-related)</small></summary>
    <p><small>"Tracked" means the link carries the creator's code, affiliate ID or a personal path, so purchases are credited to them. A plain link on a "links & codes" page is still a likely commercial relationship, but not proven.</small></p>
    <table><tr><th>Brand site</th><th>Code</th><th>How it pays</th><th>Found on</th></tr>${list.map(row).join('')}</table></details>`;
}
