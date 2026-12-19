import { listCases, getCase, saveCase, deleteCase, getSettings, saveSettings } from '../lib/store.js';
import { CLAIMS_KB, VERDICT_LABELS, KB_VERSION } from '../lib/claims-kb.js';
import { kbEntry } from '../lib/claims.js';
import { contactLeads } from '../lib/money.js';
import { buildPacketHtml } from '../lib/packet.js';
import { renderRecordList, renderRecording } from './recordings-view.js';
import { renderLedgerList, renderLedger } from './ledger-view.js';
import { mountResearch, investigate, researchAllowed, requestResearch } from './dossier-view.js';
import { applyDossier } from '../lib/investigate.js';
import { getLedgers, saveLedgers, summarizeLedger } from '../lib/ledger.js';
import { mountLookup, renderLookupSettings, apiLookup, apiLookupFresh } from './lookup-view.js';
import { getRecording } from '../lib/recordings.js';
import { fmtTime } from '../lib/media.js';
import {
  brandLetter, creatorLetter, ftcReport, fdaReport, platformReport,
  confirmedClaims, toneCheck, mailtoHref, REPORT_LINKS, platformHelp, affiliateReport, stateAgReport, boardReport, tinaReport, nadNote, isAnonymous, IDENTITY_NOTES } from '../lib/letters.js';

const $view = document.getElementById('view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pill = (v) => v ? `<span class="pill v-${v}">${esc(VERDICT_LABELS[v])}</span>` : '';
const fmt = (iso) => new Date(iso).toLocaleString();

window.addEventListener('hashchange', route);
route();

async function route() {
  const h = location.hash.slice(1);
  const params = new URLSearchParams(h.includes('=') ? h : '');
  if (params.get('case')) return renderCase(params.get('case'));
  if (params.get('rec')) return renderRecording($view, params.get('rec'));
  if (h === 'record') return renderRecordList($view);
  if (params.get('ledger')) return renderLedger($view, params.get('ledger'));
  if (h === 'ledger') return renderLedgerList($view);
  if (params.get('error')) return renderError(params.get('error'));
  if (h === 'settings') return renderSettings();
  if (h === 'about') return renderAbout();
  return renderList();
}

// ---------------------------------------------------------------- list
async function renderList() {
  const cases = await listCases();
  const settings = await getSettings();
  $view.innerHTML = `
    ${!isAnonymous(settings) && !settings.name ? `<div class="notice">You chose to sign drafts with your name. Add it in <a href="#settings">Settings</a>.</div>` : ''}
    <section class="card">
      <h2>Cases</h2>
      <p class="muted">To flag a post: open it, select the caption text (optional), then click the Claim Check toolbar button or right-click and choose <b>Flag selected health claim</b>.</p>
      <div class="list">${cases.length ? cases.map((c) => `
        <a class="case" href="#case=${c.id}">
          <b>${esc(c.creator || c.capture.title || c.capture.url)}</b>
          ${c.brand?.name ? ` · ${esc(c.brand.name)}` : ''}
          <br><small>${esc(fmt(c.createdAt))} · ${c.claims.length} claim(s), ${confirmedClaims(c).length} confirmed · ${esc(c.status)}</small>
        </a>`).join('') : '<p class="muted">No cases yet.</p>'}
      </div>
    </section>`;
}

function renderError(msg) {
  const map = { 'unsupported-page': 'Claim Check can only flag regular web pages (http/https).' };
  $view.innerHTML = `<section class="card"><h2>Could not flag that page</h2><p>${esc(map[msg] || msg)}</p><p><a href="#">Back to cases</a></p></section>`;
}

// ---------------------------------------------------------------- settings
async function renderSettings() {
  const s = await getSettings();
  $view.innerHTML = `
    <section class="card"><h2>How drafts identify you</h2>
      <p class="muted">Stored only in this browser. Nothing is sent anywhere by Claim Check. You don't need any medical or professional background to use it.</p>
      <p><label><input type="radio" name="s-identity" value="anonymous" ${isAnonymous(s) ? 'checked' : ''}> <b>Anonymous</b> (default). Drafts carry no name, credentials, workplace or email. Each report tab says whether that place accepts anonymous reports.</label></p>
      <p><label><input type="radio" name="s-identity" value="named" ${isAnonymous(s) ? '' : 'checked'}> <b>Sign with my name.</b> You can still switch any single letter to anonymous.</label></p>
      <p><label>About you (optional, used even on anonymous drafts)<br><input type="text" id="s-bg" style="width:100%;max-width:34rem" placeholder="e.g. a parent, a teacher, a registered nurse, a physician" value="${esc(s.background)}"></label><br><small>Leave blank and drafts say "a member of the public".</small></p>
      <h3 style="font-size:1rem">Only used when you sign</h3>
      <p><label>Name<br><input type="text" id="s-name" value="${esc(s.name)}"></label></p>
      <p><label>Credentials (optional, e.g. RN, PharmD, MD)<br><input type="text" id="s-cred" value="${esc(s.credentials)}"></label></p>
      <p><label>Workplace or organization (optional)<br><input type="text" id="s-aff" value="${esc(s.affiliation)}"></label></p>
      <p><label>Reply-to email (optional)<br><input type="email" id="s-email" value="${esc(s.email)}"></label></p>
      <p><label><input type="checkbox" id="s-disc" ${s.disclaimer === false ? '' : 'checked'}> Add "views are my own, not my employer's" line (only if a workplace is filled in)</label></p>
      <button class="primary" id="s-save">Save</button> <span id="s-ok" class="muted"></span>
    </section>
    <section class="card"><h2>Automatic sponsor research</h2>
      <p id="s-research"></p>
    </section>
    <section class="card"><h2>Looking at the creator's account</h2>
      <div id="s-lookup"></div>
    </section>`;
  renderLookupSettings(document.getElementById('s-lookup'));
  const drawResearch = async () => {
    const on = await researchAllowed();
    document.getElementById('s-research').innerHTML = on ? 'On. Each new case researches its sponsors automatically.' : '<button class="primary" id="s-allow">Turn on</button> <small>Lets Claim Check read public web pages (link-in-bio pages, brand sites, openFDA, NIH DSLD).</small>';
    document.getElementById('s-allow')?.addEventListener('click', async () => { await requestResearch(); drawResearch(); });
  };
  drawResearch();
  document.getElementById('s-save').onclick = async () => {
    await saveSettings({
      ...(await getSettings()),
      identity: document.querySelector('input[name="s-identity"]:checked')?.value || 'anonymous',
      background: val('s-bg'),
      name: val('s-name'), credentials: val('s-cred'), affiliation: val('s-aff'), email: val('s-email'),
      disclaimer: document.getElementById('s-disc').checked
    });
    document.getElementById('s-ok').textContent = 'Saved.';
  };
}
const val = (id) => document.getElementById(id).value.trim();

function renderAbout() {
  $view.innerHTML = `<section class="card"><h2>How Claim Check works</h2>
  <ol>
    <li><b>You flag a post.</b> Claim Check reads only the tab you flag, only when you click. It does not scroll, browse feeds or collect anything in the background.</li>
    <li><b>Suggested matches.</b> Text is matched against a curated evidence library (version ${esc(KB_VERSION)}, ${CLAIMS_KB.length} claim patterns) with sources from USPSTF, FDA, FTC, NIH, Cochrane and major trials. These are suggestions; you confirm or reject each one.</li>
    <li><b>Money trail.</b> Discount codes, affiliate links and link-in-bio hubs are extracted from what you captured, and an FTC disclosure check is run.</li>
    <li><b>Evidence packet.</b> A screenshot, verbatim text, a SHA-256 hash of the capture and your reviewed assessments, exportable as one HTML file.</li>
    <li><b>Drafts, never sends.</b> Letters and report text are drafted only from claims you confirmed. A tone check blocks threats and ultimatums. You copy the text or open it in your own email app, and you press send.</li>
  </ol>
  <p class="muted">Everything is stored locally in this browser profile.</p></section>`;
}

// ---------------------------------------------------------------- case
let current = null;
let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveCase(current), 300);
}
function log(event) {
  current.log.push({ at: new Date().toISOString(), event });
  persist();
}

async function renderCase(id) {
  current = await getCase(id);
  const settings = await getSettings();
  if (!current) { $view.innerHTML = '<section class="card">Case not found. <a href="#">Back</a></section>'; return; }
  const c = current;
  const host = (() => { try { return new URL(c.capture.url).hostname; } catch { return ''; } })();
  $view.innerHTML = `
    <section class="card">
      <div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(c.creator || c.capture.title)}</h2><a href="#">All cases</a></div>
      <p><a href="${esc(c.capture.url)}" target="_blank" rel="noopener">${esc(c.capture.url)}</a><br>
      <small>Captured ${esc(fmt(c.capture.capturedAt))} · SHA-256 <code>${esc(c.captureHash.slice(0, 16))}…</code></small></p>
      <p class="row"><label>Creator <input type="text" id="creator" value="${esc(c.creator)}"></label></p>
      ${platformPanel(c)}
      ${c.capture.platform?.name === 'recording' ? `<video id="case-video" controls style="width:100%;max-height:420px;background:#000;border-radius:8px"></video><p><small>From a screen recording. <a href="#rec=${esc(c.capture.platform.recordingId)}">Open recording</a></small></p>` : ''}
      ${c.screenshot ? `<img class="shot" alt="Screenshot at capture" src="${c.screenshot}">` : '<p class="muted">No screenshot (the browser refused). Take one manually if needed.</p>'}
      <details><summary>Captured text</summary><pre class="captured">${esc(c.capture.selection || c.capture.platform?.caption || c.capture.text)}</pre></details>
      <div class="row" style="margin-top:.75rem">
        <a class="btn" target="_blank" rel="noopener" href="${esc(REPORT_LINKS.wayback(c.capture.url).url)}">Save public archive copy</a>
        <label>Archive URL <input type="text" id="archive" placeholder="https://web.archive.org/web/…" value="${esc(c.archiveUrl)}"></label>
      </div>
      <small>Some platforms block archiving when you're logged out. The screenshot and hash in the packet are your fallback.</small>
    </section>

    <section class="card"><h2>1. Claims <small>(suggested by the evidence library; you decide)</small></h2>
      <div id="claims"></div>
      ${c.signals?.length ? `<p><b>Other signals:</b></p><ul>${c.signals.map((s) => `<li>${esc(s.label)}: <i>"${esc(s.quote)}"</i></li>`).join('')}</ul>` : ''}
      <details><summary>Add a claim the library missed</summary>
        <p><textarea id="new-quote" style="min-height:70px" placeholder="Paste the exact sentence from the post"></textarea></p>
        <p class="row"><label>Matches <select id="new-kb"><option value="">Custom (add my own source)</option>${CLAIMS_KB.map((k) => `<option value="${k.id}">${esc(k.topic)}: ${esc(k.title)}</option>`).join('')}</select></label></p>
        <div id="custom-fields">
          <p><label>Evidence summary<br><textarea id="new-summary" style="min-height:60px"></textarea></label></p>
          <p class="row"><label>Source title <input type="text" id="new-src-label"></label><label>Source URL <input type="text" id="new-src-url"></label></p>
        </div>
        <button id="add-claim">Add claim</button>
      </details>
    </section>

    <section class="card"><h2>2. Money trail</h2>
      <div id="money"></div>
    </section>

    <section class="card"><h2>Sponsor research <small>(automatic)</small></h2>
      ${c.creator ? `<details ${settings.autoLookup ? '' : 'open'}><summary><b>Creator's account</b> <small>(${esc(c.creator)}: <a href="#ledger=${esc(c.creator.replace(/^@/, '').toLowerCase())}">sponsor ledger</a>)</small></summary><div id="lookup"></div></details>` : ''}
      <div id="research"></div>
    </section>

    <section class="card"><h2>3. Outreach and reports <small>(drafts only; you send)</small></h2>
      <div id="outreach"></div>
    </section>

    <section class="card"><h2>4. Evidence packet</h2>
      <div class="row">
        <button class="primary" id="dl-packet">Download evidence packet (HTML)</button>
        <button id="dl-json">Download case data (JSON)</button>
        <label>Status <select id="status">${['review', 'ready', 'sent', 'closed'].map((s) => `<option ${c.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <button class="danger" id="del">Delete case</button>
      </div>
      <details><summary>Activity log</summary><ul>${c.log.map((l) => `<li><small>${esc(fmt(l.at))}</small> ${esc(l.event)}</li>`).join('')}</ul></details>
    </section>`;

  bind('creator', 'input', (e) => { c.creator = e.target.value; persist(); });
  bind('archive', 'change', (e) => { c.archiveUrl = e.target.value.trim(); log('archive URL set'); });
  bind('status', 'change', (e) => { c.status = e.target.value; log('status: ' + c.status); });
  bind('del', 'click', async () => { if (confirmDelete()) { await deleteCase(c.id); location.hash = ''; } });
  bind('dl-packet', 'click', () => { download(`evidence-${slug(c)}.html`, buildPacketHtml(c, settings), 'text/html'); log('packet exported'); });
  bind('dl-json', 'click', () => download(`case-${slug(c)}.json`, JSON.stringify(c, null, 2), 'application/json'));
  bind('new-kb', 'change', (e) => { document.getElementById('custom-fields').style.display = e.target.value ? 'none' : ''; });
  bind('add-claim', 'click', () => {
    const quote = val('new-quote'); if (!quote) return;
    const kbId = val('new-kb') || null;
    const claim = { id: 'm-' + Date.now(), kbId, quote, suggestedVerdict: kbId ? kbEntry(kbId).verdict : null, reviewerVerdict: null, reviewerNote: '', manual: true };
    if (!kbId) {
      claim.customSummary = val('new-summary');
      const url = val('new-src-url');
      claim.customSources = url ? [{ label: val('new-src-label') || url, url }] : [];
    }
    c.claims.push(claim); log('claim added manually'); renderCase(c.id);
  });

  if (c.capture.platform?.name === 'recording') {
    getRecording(c.capture.platform.recordingId).then((r) => { if (r) document.getElementById('case-video').src = URL.createObjectURL(r.blob); });
  }
  renderClaims();
  renderMoney(host);
  renderOutreach(settings, host);
  const handleNow = (c.creator || '').replace(/^@/, '').toLowerCase();
  const ledgerNow = handleNow ? (await getLedgers())[handleNow] : null;
  const researchEl = document.getElementById('research');
  const startResearch = (force) => mountResearch(researchEl, {
    getDossier: () => (force ? null : current.dossier),
    run: async (onProgress) => {
      force = false;
      const handle = (current.creator || '').replace(/^@/, '').toLowerCase();
      const st = await getSettings();
      if (handle && st.autoLookup === 'api' && st.ig?.token && !(await apiLookupFresh(handle))) {
        try { await apiLookup(handle, onProgress); } catch (e) { onProgress('Official API lookup failed: ' + e.message); }
      }
      const ledgers = await getLedgers();
      const ledger = handle ? ledgers[handle] : null;
      if (ledger?.needsResearch) { ledger.needsResearch = false; await saveLedgers(ledgers); }
      const d = await investigate({ caseData: current, ledger, ledgerSummary: ledger ? summarizeLedger(ledger) : null, onProgress });
      applyDossier(current, d);
      await saveCase(current);
      renderMoney(); renderOutreach();
    }
  });
  startResearch(!!ledgerNow?.needsResearch);
  if (handleNow && document.getElementById('lookup')) mountLookup(document.getElementById('lookup'), handleNow, { onDone: () => startResearch(true) });
}

function platformPanel(c) {
  const p = c.capture.platform;
  if (!p || p.name !== 'instagram') return '';
  const handle = (c.creator || '').replace(/^@/, '');
  const bits = [];
  bits.push(`<b>Instagram ${esc(p.type)}</b>${p.postedAt ? ` · posted ${esc(new Date(p.postedAt).toLocaleDateString())}` : ''}`);
  if (p.paidPartnership?.present) bits.push(`<span class="pill v-ok">Paid partnership label</span>${p.paidPartnership.partner ? ` with <b>${esc(p.paidPartnership.partner)}</b>` : ''}`);
  else bits.push('<span class="muted">No "Paid partnership" label in the post header</span>');
  if (p.collaborators?.length) bits.push('Collaborators: ' + p.collaborators.map((h) => '@' + esc(h)).join(', '));
  const warn = [];
  if (p.truncated) warn.push('The caption was cut off at "… more". Tap "more" on the post, then flag it again, or open the post on its own page.');
  if (!p.caption && !c.capture.selection) warn.push('No caption was found. Select the caption text and use right-click → Flag selected health claim.');
  const sup = c.supplements || [];
  const next = sup.length
    ? `<p><small>Attached: ${sup.map((x) => `${esc(x.kind)} <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url)}</a>`).join(', ')}</small></p>`
    : handle ? `<p><small>Next: open <a href="https://www.instagram.com/${encodeURIComponent(handle)}/" target="_blank" rel="noopener">@${esc(handle)}'s profile</a> (and their link-in-bio page) and click Claim Check there. The bio links are added to this case.</small></p>` : '';
  return `<p>${bits.join('<br>')}</p>${warn.map((w) => `<p class="notice">${esc(w)}</p>`).join('')}${next}`;
}

function confirmDelete() {
  // Inline two-step confirm to avoid a blocking dialog.
  const b = document.getElementById('del');
  if (b.dataset.armed) return true;
  b.dataset.armed = '1'; b.textContent = 'Click again to delete';
  setTimeout(() => { delete b.dataset.armed; b.textContent = 'Delete case'; }, 4000);
  return false;
}

function renderClaims() {
  const c = current;
  const el = document.getElementById('claims');
  if (!c.claims.length) { el.innerHTML = '<p class="muted">No library matches in the captured text. Add claims manually below, or re-flag with the caption text selected.</p>'; return; }
  el.innerHTML = c.claims.map((cl, i) => {
    const kb = cl.kbId ? kbEntry(cl.kbId) : null;
    const sources = cl.customSources?.length ? cl.customSources : kb?.sources || [];
    return `<div class="claim" data-i="${i}">
      <div class="row"><b>${esc(kb ? kb.title : 'Custom claim')}</b> ${cl.suggestedVerdict ? `<small>suggested:</small> ${pill(cl.suggestedVerdict)}` : ''} ${cl.reviewerVerdict ? `<small>you:</small> ${pill(cl.reviewerVerdict)}` : ''}</div>
      ${cl.at != null ? `<div class="row"><button class="seek-at" data-t="${cl.at}">▶ ${fmtTime(cl.at)}</button>${cl.frame ? `<img src="${cl.frame}" alt="frame" style="height:90px;border-radius:4px">` : ''}</div>` : ''}
      <blockquote>${esc(cl.quote)}</blockquote>
      <div class="muted">${esc(cl.customSummary || kb?.summary || '')}</div>
      <ul>${sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>${s.date && s.date !== 'current' ? ` <small>(${esc(s.date)})</small>` : ''}</li>`).join('')}</ul>
      <div class="row">
        <label>Your assessment <select class="verdict"><option value="">Not reviewed</option>${['false', 'misleading', 'unproven', 'ok'].map((v) => `<option value="${v}" ${cl.reviewerVerdict === v ? 'selected' : ''}>${VERDICT_LABELS[v]}</option>`).join('')}</select></label>
        <label>Note <input type="text" class="note" value="${esc(cl.reviewerNote)}" placeholder="optional context for the letter"></label>
        <button class="remove">Remove</button>
      </div></div>`;
  }).join('');
  el.querySelectorAll('.claim').forEach((row) => {
    const i = +row.dataset.i;
    row.querySelector('.verdict').onchange = (e) => { c.claims[i].reviewerVerdict = e.target.value || null; log(`claim ${i + 1} assessed: ${e.target.value || 'cleared'}`); renderClaims(); renderOutreach(); };
    row.querySelector('.note').oninput = (e) => { c.claims[i].reviewerNote = e.target.value; persist(); };
    row.querySelector('.seek-at')?.addEventListener('click', (e) => { const v = document.getElementById('case-video'); if (v) { v.currentTime = +e.currentTarget.dataset.t; v.play(); v.scrollIntoView({ block: 'center' }); } });
    row.querySelector('.remove').onclick = () => { c.claims.splice(i, 1); log('claim removed'); renderClaims(); renderOutreach(); };
  });
}

function renderMoney() {
  const c = current; const m = c.money; const d = m.disclosure;
  const el = document.getElementById('money');
  const statusText = { disclosed: 'Disclosure found', weak: 'Weak disclosure', missing: 'No disclosure found', 'no-signal': 'No commercial signal found' }[d.status];
  el.innerHTML = `
    <p><b>FTC disclosure check:</b> <span class="pill ${d.status === 'missing' ? 'v-false' : d.status === 'weak' ? 'v-misleading' : 'v-ok'}">${statusText}</span><br><small>${esc(d.note)}</small>
      <br><small><a href="${REPORT_LINKS.ftcGuides.url}" target="_blank" rel="noopener">${REPORT_LINKS.ftcGuides.label}</a></small></p>
    <table>
      <tr><th>Discount codes</th><td>${m.codes.map((x) => `<b>${esc(x.code)}</b> <small>"${esc(x.context)}"</small>`).join('<br>') || '<span class="muted">none found</span>'}</td></tr>
      <tr><th>Links</th><td>${m.links.map((l) => `${esc(l.kind)}${l.network ? ` · <b>${esc(l.network)}</b>` : ''} · <a href="${esc(l.unwrapped || l.href)}" target="_blank" rel="noopener">${esc(l.host)}</a>${l.params.filter((p) => !p.param.startsWith('utm_')).map((p) => ` <small>${esc(p.param)}=${esc(p.value)}</small>`).join('')}`).join('<br>') || '<span class="muted">none in the captured area. Open the creator\'s link-in-bio page and flag it too.</span>'}</td></tr>
      <tr><th>Tagged accounts</th><td>${m.mentions.map((x) => '@' + esc(x)).join(', ') || '<span class="muted">none</span>'}</td></tr>
      <tr><th>Brand guesses</th><td>${m.brands.map((b, i) => `<button class="use-brand" data-i="${i}">${esc(b.name)}${b.domain ? ` (${esc(b.domain)})` : ''}</button> <small>${esc(b.why.join(', '))}</small>`).join('<br>') || '<span class="muted">none</span>'}</td></tr>
    </table>
    ${c.creator ? `<p><small><a href="#ledger=${esc(c.creator.replace(/^@/, '').toLowerCase())}">Open ${esc(c.creator)}'s sponsor ledger</a> to see sponsors across their other posts.</small></p>` : ''}
    <h3 style="font-size:1rem">Brand / sponsor (confirm by hand)</h3>
    <div class="row">
      <label>Brand <input type="text" id="b-name" value="${esc(c.brand.name)}"></label>
      <label>Website domain <input type="text" id="b-domain" value="${esc(c.brand.domain)}"></label>
    </div>
    <div id="leads"></div>
    <div class="row" style="margin-top:.5rem">
      <label>Contact email <input type="email" id="b-email" value="${esc(c.brand.contactEmail)}" placeholder="from the brand's own site"></label>
      <label><input type="checkbox" id="b-verified" ${c.brand.contactVerified ? 'checked' : ''}> Address is from the brand's own website or filings</label>
      ${c.brand.contactSource ? `<small>Found automatically on <a href="${esc(c.brand.contactSource)}" target="_blank" rel="noopener">${esc(c.brand.contactSource)}</a></small>` : ''}
    </div>`;
  const leads = () => {
    document.getElementById('leads').innerHTML = c.brand.domain ? `<p><small>Where to look for the right contact (opens a search; nothing is contacted):</small></p><ul>${contactLeads(c.brand.domain).map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a></li>`).join('')}</ul>` : '';
  };
  leads();
  el.querySelectorAll('.use-brand').forEach((b) => b.onclick = () => {
    const g = m.brands[+b.dataset.i]; c.brand.name = g.name; c.brand.domain = g.domain || c.brand.domain; log('brand set: ' + g.name); renderMoney(); renderOutreach();
  });
  bind('b-name', 'input', (e) => { c.brand.name = e.target.value; persist(); });
  bind('b-name', 'change', () => renderOutreach());
  bind('b-domain', 'change', (e) => { c.brand.domain = e.target.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); persist(); leads(); renderOutreach(); });
  bind('b-email', 'change', (e) => { c.brand.contactEmail = e.target.value.trim(); persist(); renderOutreach(); });
  bind('b-verified', 'change', (e) => { c.brand.contactVerified = e.target.checked; log('contact verified: ' + e.target.checked); renderOutreach(); });
}

let activeTab = 'brand';
let cachedSettings = null;
let cachedHost = '';
function renderOutreach(settings, host) {
  if (settings) cachedSettings = settings;
  if (host !== undefined) cachedHost = host;
  const c = current; const el = document.getElementById('outreach');
  const confirmed = confirmedClaims(c);
  if (!confirmed.length) {
    el.innerHTML = '<p class="notice">Drafts unlock after you confirm at least one claim as False, Misleading or Unproven in section 1.</p>';
    return;
  }
  c.drafts ??= {};
  const makers = {
    brand: { name: 'Letter to brand', make: () => brandLetter(c, cachedSettings, { signed: c.signed?.brand }), email: true, signable: true, links: [] },
    creator: { name: 'Note to creator', make: () => creatorLetter(c, cachedSettings, { signed: c.signed?.creator }), email: true, signable: true, links: [] },
    ftc: { name: 'FTC report', make: () => ftcReport(c), links: [REPORT_LINKS.ftc, REPORT_LINKS.ftcGuides] },
    fda: { name: 'FDA report', make: () => fdaReport(c), links: [REPORT_LINKS.fdaOnline, REPORT_LINKS.medwatch] },
    platform: { name: 'Platform report', make: () => platformReport(c), links: [platformHelp(cachedHost)].filter((l) => l.url) },
    affiliate: { name: 'Affiliate programs', make: () => affiliateReport(c), links: [REPORT_LINKS.amazonAssociates] },
    ag: { name: 'State attorney general', make: () => stateAgReport(c), links: [REPORT_LINKS.stateAg] },
    board: { name: 'Licensing board', make: () => boardReport(c), links: [REPORT_LINKS.nursingBoards, REPORT_LINKS.medicalBoards] },
    tina: { name: 'TINA.org', make: () => tinaReport(c), links: [REPORT_LINKS.tina] },
    nad: { name: 'Ad industry (NAD)', make: () => nadNote(c), links: [REPORT_LINKS.nad] }
  };
  const m = makers[activeTab];
  const tmpl = m.make();
  // Unedited drafts follow the template, so they pick up new claims or brand details.
  const stored = c.drafts[activeTab];
  const draft = stored?.edited ? stored : {
    to: stored?.to || tmpl.to || '', subject: tmpl.subject, body: tmpl.body, edited: false,
    reviewed: !!stored?.reviewed && stored.body === tmpl.body
  };
  el.innerHTML = `
    <div class="tabs">${Object.entries(makers).map(([k, v]) => `<button data-k="${k}" class="${k === activeTab ? 'active' : ''}">${v.name}</button>`).join('')}</div>
    ${activeTab === 'fda' && !tmpl.applicable ? '<p class="notice">None of the confirmed claims is a supplement disease claim, "FDA approved" claim or unapproved-drug claim, so an FDA report may not apply.</p>' : ''}
    ${tmpl.note ? `<p class="${tmpl.applicable === false && activeTab !== 'nad' ? 'notice' : 'muted'}">${esc(tmpl.note)}</p>` : ''}
    ${activeTab === 'brand' && !c.brand.contactVerified ? '<p class="notice">Confirm the brand contact address in section 2 before sending.</p>' : ''}
    ${identityLine(activeTab, m, c, cachedSettings, draft.edited)}
    ${m.email ? `<p class="row"><label>To <input type="email" id="d-to" value="${esc(draft.to)}"></label></p>` : ''}
    <p><label>Subject<br><input type="text" id="d-subject" style="width:100%" value="${esc(draft.subject)}"></label></p>
    <textarea id="d-body">${esc(draft.body)}</textarea>
    <div id="tone"></div>
    <p><label><input type="checkbox" id="d-reviewed" ${draft.reviewed ? 'checked' : ''}> I have read this draft, checked every quote against the post, and checked each cited source.</label></p>
    <div class="row">
      <button id="d-copy" class="primary">Copy text</button>
      ${m.email ? '<a class="btn" id="d-mail" href="#">Open in my email app</a>' : ''}
      ${m.links.map((l) => `<a class="btn" target="_blank" rel="noopener" href="${esc(l.url)}">${esc(l.label)}</a>`).join('')}
      <button id="d-regen">Reset to template</button>
      <button id="d-sent">I sent this</button>
      <span id="d-msg" class="muted"></span>
    </div>
    <small>Claim Check never sends anything. "Open in my email app" fills a new message in your own mail app; long letters may be cut off by some mail apps, so use Copy if that happens.</small>`;

  const state = () => ({
    to: document.getElementById('d-to')?.value.trim() || '',
    subject: document.getElementById('d-subject').value,
    body: document.getElementById('d-body').value,
    reviewed: document.getElementById('d-reviewed').checked
  });
  const refresh = () => {
    const s = state();
    const t = toneCheck(s.subject + '\n' + s.body);
    document.getElementById('tone').innerHTML = t.issues.map((i) => `<div class="tone ${i.level}">${i.level === 'block' ? '<b>Blocked:</b>' : '<b>Check:</b>'} "${esc(i.match)}": ${esc(i.why)}.</div>`).join('');
    const ok = s.reviewed && !t.blocked;
    document.getElementById('d-copy').disabled = !ok;
    const mail = document.getElementById('d-mail');
    if (mail) {
      const canMail = ok && (activeTab !== 'brand' || c.brand.contactVerified);
      mail.classList.toggle('disabled', !canMail);
      mail.href = canMail ? mailtoHref(s) : '#';
    }
    c.drafts[activeTab] = { ...s, edited: s.body !== tmpl.body };
    persist();
  };
  el.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { activeTab = b.dataset.k; renderOutreach(); });
  ['d-to', 'd-subject', 'd-body'].forEach((id) => document.getElementById(id)?.addEventListener('input', () => {
    // Any edit requires re-review.
    document.getElementById('d-reviewed').checked = false; refresh();
  }));
  bind('d-reviewed', 'change', refresh);
  bind('d-copy', 'click', async () => {
    const s = state();
    await navigator.clipboard.writeText(`${s.subject}\n\n${s.body}`);
    document.getElementById('d-msg').textContent = 'Copied.';
    log(`${m.name}: copied`);
  });
  document.getElementById('d-mail')?.addEventListener('click', () => log(`${m.name}: opened in email app`));
  bind('d-sign', 'change', (e) => { c.signed ??= {}; c.signed[activeTab] = e.target.checked; persist(); renderOutreach(); });
  bind('d-regen', 'click', () => { delete c.drafts[activeTab]; persist(); renderOutreach(); });
  bind('d-sent', 'click', () => { log(`${m.name}: marked sent by user`); document.getElementById('d-msg').textContent = 'Logged.'; });
  refresh();
}

// ---------------------------------------------------------------- utils
function bind(id, ev, fn) { document.getElementById(id)?.addEventListener(ev, fn); }
function slug(c) { return (c.creator || 'post').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() + '-' + c.createdAt.slice(0, 10); }
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// One line under the draft tabs: whether this draft carries the user's identity, and how the
// destination treats it. Letters (sent from the user's email) get a per-draft "sign" switch.
function identityLine(tab, m, c, settings, edited) {
  const anon = isAnonymous(settings, c.signed?.[tab]);
  const notes = [m.email ? IDENTITY_NOTES.email : '', IDENTITY_NOTES[tab] || ''].filter(Boolean).join(' ');
  const sign = m.signable
    ? ` <label><input type="checkbox" id="d-sign" ${anon ? '' : 'checked'}> Sign this one with my name</label>${!anon && !settings?.name ? ' <small>(add your name in <a href="#settings">Settings</a>)</small>' : ''}${edited ? ' <small>(you edited this draft, so press Reset to template to apply)</small>' : ''}`
    : '';
  const head = !m.signable ? 'Your name and details are not in this text.' : anon ? 'Anonymous draft.' : 'Signed draft.';
  return `<p class="muted"><b>${head}</b>${sign}${notes ? `<br>${esc(notes)}` : ''}</p>`;
}
