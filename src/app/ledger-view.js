import { getLedgers, saveLedgers, summarizeLedger, addObservation } from '../lib/ledger.js';
import { listCases, saveCase } from '../lib/store.js';
import { mountResearch, investigate } from './dossier-view.js';
import { applyDossier } from '../lib/investigate.js';
import { mountLookup } from './lookup-view.js';
import { kbEntry } from '../lib/claims.js';
import { VERDICT_LABELS } from '../lib/claims-kb.js';

const api = globalThis.browser ?? globalThis.chrome;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const $ = (id) => document.getElementById(id);

export async function renderLedgerList($view) {
  const ledgers = Object.values(await getLedgers()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  $view.innerHTML = `<section class="card"><h2>Sponsor ledger</h2>
    <p>Builds a picture of who pays a creator from what you see on their account.</p>
    <ol>
      <li>Open the creator's Instagram profile.</li>
      <li>Right-click the page (or the Claim Check button) → <b>Start / stop sponsor ledger on this tab</b>. A blue badge shows it is on.</li>
      <li>Browse as you normally would: scroll their grid, open posts and reels. Every post you look at is checked for the <b>Paid partnership</b> label, discount codes, affiliate links, tags and collaborators. Their bio links are read too.</li>
      <li>Click the badge to stop (it also stops by itself after 30 minutes).</li>
    </ol>
    <p class="row"><input type="text" id="l-new" placeholder="@creator"> <button id="l-go" class="primary">Look up a creator</button></p>
    <p class="muted"><small>The on-screen mode only reads what is on your screen. It does not scroll, open posts or load pages by itself; automated browsing breaks Instagram's terms and gets accounts blocked. Posts you flag are added to the ledger automatically.</small></p>
    ${ledgers.length ? `<table>${ledgers.map((L) => { const s = summarizeLedger(L); return `<tr><td><a href="#ledger=${esc(L.handle)}">@${esc(L.handle)}</a></td><td>${s.postCount} post(s) · top: ${s.sponsors.slice(0, 3).map((x) => esc(x.name)).join(', ') || '<span class="muted">none yet</span>'}</td><td><small>${esc(new Date(L.updatedAt).toLocaleString())}</small></td></tr>`; }).join('')}</table>` : '<p class="muted">No ledgers yet.</p>'}
  </section>`;
  $('l-go').onclick = () => { const h = $('l-new').value.trim().replace(/^@/, '').toLowerCase(); if (h) location.hash = 'ledger=' + encodeURIComponent(h); };
}

async function readHub(href) {
  // Unwrap Instagram's redirect, then fetch the public link-in-bio page once.
  let url = href;
  try { const u = new URL(href); if (/l\.instagram\.com$/.test(u.hostname) && u.searchParams.get('u')) url = u.searchParams.get('u'); } catch {}
  const origin = new URL(url).origin + '/*';
  const ok = await api.permissions.request({ origins: [origin] });
  if (!ok) throw new Error('Permission to read ' + new URL(url).hostname + ' was not granted.');
  const res = await fetch(url, { credentials: 'omit' });
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const links = new Set([...doc.querySelectorAll('a[href]')].map((a) => { try { return new URL(a.getAttribute('href'), url).href; } catch { return ''; } }));
  // Many hubs render from embedded JSON (e.g. Linktree's __NEXT_DATA__).
  for (const m of html.matchAll(/"url"\s*:\s*"(https?:[^"]+)"/g)) links.add(m[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/'));
  const host = new URL(url).hostname;
  return { url, links: [...links].filter((l) => l && /^https?:/.test(l) && !l.includes(host) && !/(instagram|facebook|tiktok|youtube|twitter|x)\.com\/?$/.test(l)) };
}

export async function renderLedger($view, handle) {
  const ledgers = await getLedgers();
  const L = ledgers[handle];
  if (!L) {
    ledgers[handle] = { handle, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), posts: {}, bio: null, hubs: [] };
    await saveLedgers(ledgers);
    return renderLedger($view, handle);
  }
  const s = summarizeLedger(L);
  const posts = Object.values(L.posts).sort((a, b) => (b.postedAt || '').localeCompare(a.postedAt || ''));
  $view.innerHTML = `
    <section class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Sponsor ledger: @${esc(L.handle)}</h2><a href="#ledger">All ledgers</a></div>
      <p><small>${s.postCount} post(s) seen · updated ${esc(new Date(L.updatedAt).toLocaleString())} · <a href="https://www.instagram.com/${encodeURIComponent(L.handle)}/" target="_blank" rel="noopener">open profile</a></small></p>
      ${s.codes.length ? `<p><b>Discount codes seen:</b> ${s.codes.map(esc).join(', ')}</p>` : ''}
      <h3 style="font-size:1rem">Likely sponsors</h3>
      ${s.sponsors.length ? `<table><tr><th>Brand</th><th>Strength</th><th>Evidence</th><th></th></tr>${s.sponsors.map((x, i) => `<tr><td><b>${esc(x.name)}</b>${x.domain ? `<br><small>${esc(x.domain)}</small>` : ''}</td><td>${x.score >= 3 ? '<span class="pill v-false">Strong</span>' : x.score === 2 ? '<span class="pill v-misleading">Likely</span>' : '<span class="pill v-unproven">Possible</span>'}</td><td><small>${x.evidence.slice(0, 6).map((e) => `${esc(e.type)}${e.url ? ` · <a href="${esc(e.url)}" target="_blank" rel="noopener">${/\/(p|reel)\//.test(e.url) ? 'post' : 'link'}</a>` : ''}${e.postedAt ? ` (${esc(e.postedAt.slice(0, 10))})` : ''}`).join('<br>')}${x.evidence.length > 6 ? `<br>+${x.evidence.length - 6} more` : ''}</small></td><td><button class="to-case" data-i="${i}">Use in case</button></td></tr>`).join('')}</table>` : '<p class="muted">No sponsor signals yet. Start the ledger on their profile and open a few posts.</p>'}
      <p><small>Strong = Instagram "Paid partnership" label. Likely = affiliate or discount link. Possible = tag or collaborator only; a tag alone does not prove payment.</small></p>
      <span id="l-msg" class="muted"></span>
    </section>
    <section class="card"><h2>Look at the account</h2><div id="lookup"></div></section>
    ${s.claimHits.length ? `<section class="card"><h2>Health claims across their posts</h2><table>${s.claimHits.map((h) => `<tr><td><i>"${esc(h.quote)}"</i><br><small>${esc(kbEntry(h.kbId)?.title || '')} · suggested <b>${esc(VERDICT_LABELS[h.suggestedVerdict])}</b>${h.url ? ` · <a href="${esc(h.url)}" target="_blank" rel="noopener">post</a>` : ''}${h.postedAt ? ` (${esc(h.postedAt.slice(0, 10))})` : ''}</small></td></tr>`).join('')}</table><p><small>Open a post and click Claim Check to make it a case.</small></p></section>` : ''}
    <section class="card"><h2>Sponsor research <small>(automatic)</small></h2><div id="research"></div></section>
    <section class="card"><h2>Link-in-bio pages</h2>
      ${s.hubLinks.length ? s.hubLinks.map((h, i) => `<p>${esc(h.network)} · <a href="${esc(h.unwrapped || h.href)}" target="_blank" rel="noopener">${esc(h.unwrapped || h.href)}</a> <button class="read-hub" data-i="${i}">Read this page</button></p>`).join('') : '<p class="muted">No link-in-bio hub found in their bio yet.</p>'}
      ${L.hubs.map((h) => `<p><small>Read ${esc(new Date(h.seenAt).toLocaleString())}: ${h.links.length} outbound link(s) from ${esc(h.url)}</small></p>`).join('')}
      <p><small>"Read this page" fetches that one public page once (Chrome asks your permission for the site). If it finds nothing, open the page and click Claim Check there.</small></p>
    </section>
    <section class="card"><h2>Posts seen</h2>
      ${posts.length ? `<table>${posts.map((p) => `<tr><td><small>${esc((p.postedAt || '').slice(0, 10))}</small></td><td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">post</a>` : ''} ${p.paidPartnership ? `<span class="pill v-ok">Paid partnership${p.partner ? ': ' + esc(p.partner) : ''}</span>` : ''}<br><small>${esc(p.caption)}</small></td><td><small>${[...(p.codes || []).map((c) => 'code ' + c), ...(p.mentions || []).map((m) => '@' + m)].map(esc).join(', ')}</small></td></tr>`).join('')}</table>` : '<p class="muted">None yet.</p>'}
      <button class="danger" id="l-del">Delete ledger</button>
    </section>`;

  mountLookup($('lookup'), L.handle, { onDone: async () => { const all = await getLedgers(); all[L.handle].needsResearch = true; await saveLedgers(all); renderLedger($view, handle); } });
  let force = !!L.needsResearch;
  mountResearch($('research'), {
    getDossier: () => (force ? null : L.dossier),
    auto: s.sponsors.length > 0 || s.hubLinks.length > 0,
    run: async (onProgress) => {
      force = false;
      const d = await investigate({ ledger: L, ledgerSummary: s, onProgress });
      const all = await getLedgers();
      all[L.handle].dossier = d; all[L.handle].needsResearch = false; L.dossier = d;
      await saveLedgers(all);
      const c = (await listCases()).find((k) => (k.creator || '').toLowerCase() === '@' + L.handle);
      if (c && !c.dossier) { applyDossier(c, d); await saveCase(c); }
    }
  });
  $view.querySelectorAll('.read-hub').forEach((b) => b.onclick = async () => {
    const h = s.hubLinks[+b.dataset.i];
    b.disabled = true; b.textContent = 'Reading…';
    try {
      const r = await readHub(h.href);
      const all = await getLedgers();
      addObservation(all, L.handle, { kind: 'hub', seenAt: new Date().toISOString(), data: r });
      await saveLedgers(all);
      renderLedger($view, handle);
    } catch (e) { b.textContent = 'Failed: ' + e.message; }
  });
  $view.querySelectorAll('.to-case').forEach((b) => b.onclick = async () => {
    const x = s.sponsors[+b.dataset.i];
    const c = (await listCases()).find((k) => (k.creator || '').toLowerCase() === '@' + L.handle);
    if (!c) { $('l-msg').textContent = `No case for @${L.handle} yet. Flag one of their posts first.`; return; }
    c.brand = { ...c.brand, name: x.name, domain: x.domain || c.brand.domain };
    c.ledgerEvidence = x.evidence;
    c.log.push({ at: new Date().toISOString(), event: `brand set from sponsor ledger: ${x.name}` });
    await saveCase(c);
    location.hash = 'case=' + c.id;
  });
  $('l-del').onclick = async (e) => {
    if (!e.target.dataset.armed) { e.target.dataset.armed = 1; e.target.textContent = 'Click again to delete'; return; }
    const all = await getLedgers(); delete all[handle]; await saveLedgers(all); location.hash = 'ledger';
  };
}
