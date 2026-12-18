import { getSettings, saveSettings } from '../lib/store.js';
import { getLedgers, saveLedgers, addObservation } from '../lib/ledger.js';
import { connect, discover, toObservations } from '../lib/igapi.js';

const api = globalThis.browser ?? globalThis.chrome;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export async function apiLookup(handle, onProgress = () => {}) {
  const s = await getSettings();
  if (!s.ig?.token || !s.ig?.igUserId) throw new Error('Official API is not connected (Settings).');
  onProgress(`Looking up @${handle} with the official Instagram API…`);
  const r = await discover(handle, { token: s.ig.token, igUserId: s.ig.igUserId });
  const ledgers = await getLedgers();
  for (const o of toObservations(handle, r)) addObservation(ledgers, handle, o);
  const L = ledgers[handle.toLowerCase()];
  L.profile = r.profile;
  await saveLedgers(ledgers);
  onProgress(`Read ${r.media.length} recent posts and the bio of @${handle}.`);
  return L;
}

export async function apiLookupFresh(handle) {
  const L = (await getLedgers())[handle.toLowerCase()];
  const t = L?.sources?.api;
  return t && Date.now() - new Date(t).getTime() < 24 * 3600 * 1000;
}

// Panel offering the three ways to look at a creator's account.
export async function mountLookup(el, handle, { onDone } = {}) {
  handle = handle.replace(/^@/, '').toLowerCase();
  const s = await getSettings();
  const L = (await getLedgers())[handle];
  const draw = async (msg = '') => {
    const { scanStatus } = await api.storage.local.get('scanStatus');
    const running = scanStatus && scanStatus.handle === handle && !['finished', 'stopped', 'cancelled'].includes(scanStatus.state);
    el.innerHTML = `
      <table>
        <tr><th>Official Instagram API <small>(automatic, within Instagram's terms)</small></th><td>${s.ig?.token ? `<button id="lk-api">Look up @${esc(handle)}</button> <small>${L?.sources?.api ? 'last run ' + esc(new Date(L.sources.api).toLocaleString()) : ''}</small>` : '<a href="#settings">Set up once in Settings</a> <small>(needs your Instagram professional account and a Meta app token)</small>'}</td></tr>
        <tr><th>On screen <small>(manual)</small></th><td><small>On their profile, right-click → <b>Start / stop sponsor ledger on this tab</b>, then browse.</small></td></tr>
      </table>
      <p class="muted" id="lk-msg">${esc(msg)}</p>`;
    el.querySelector('#lk-api')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { await apiLookup(handle, (m) => { el.querySelector('#lk-msg').textContent = m; }); await onDone?.('api'); draw('Done.'); }
      catch (err) { draw('Lookup failed: ' + err.message); }
    });
    el.querySelector('#lk-browse')?.addEventListener('click', async () => {
      const r = await api.runtime.sendMessage({ type: 'scan-start', handle });
      draw(r?.ok ? 'Started. A background tab is visiting their recent posts slowly; this takes 2 to 3 minutes.' : (r?.error || 'Could not start.'));
    });
    el.querySelector('#lk-cancel')?.addEventListener('click', async () => { await api.runtime.sendMessage({ type: 'scan-cancel' }); draw('Stopping…'); });
    if (running) setTimeout(() => el.isConnected && draw(), 2000);
    else if (scanStatus?.handle === handle && scanStatus.state === 'finished' && !el.dataset.finishedSeen) { el.dataset.finishedSeen = 1; onDone?.('browse'); }
  };
  draw();
}

export async function renderLookupSettings(el) {
  const s = await getSettings();
  el.innerHTML = `
    <h3 style="font-size:1rem">Official Instagram API (recommended for hands-off use)</h3>
    <p><small>Uses Instagram's Business Discovery API to read a creator's bio, website and recent captions. Allowed by Instagram's terms. Works on Business and Creator accounts. It can't see the "Paid partnership" label, but it does read #ad, codes and tags in captions. One-time setup is in the README ("Official Instagram API setup").</small></p>
    <p class="row"><label>Access token <input type="text" id="ig-token" value="${esc(s.ig?.token || '')}" placeholder="EAAG…" style="min-width:420px"></label> <button id="ig-connect">Connect</button></p>
    <p id="ig-status" class="muted">${s.ig?.igUserId ? `Connected as @${esc(s.ig.username)} (Page: ${esc(s.ig.page)}).` : 'Not connected.'}</p>
    <h3 style="font-size:1rem">When I flag a post</h3>
    <p><select id="ig-auto">
      <option value="">Don't look at the creator's account automatically</option>
      <option value="api" ${s.autoLookup === 'api' ? 'selected' : ''}>Look them up with the official API, then research sponsors</option>
    </select></p>`;
  const save = async (patch) => { const cur = await getSettings(); await saveSettings({ ...cur, ...patch }); };
  el.querySelector('#ig-connect').onclick = async () => {
    const token = el.querySelector('#ig-token').value.trim();
    const st = el.querySelector('#ig-status');
    try {
      const ok = await api.permissions.request({ origins: ['https://*/*'] });
      if (!ok) throw new Error('Chrome permission was not granted.');
      st.textContent = 'Checking…';
      const me = await connect(token);
      await save({ ig: { token, ...me } });
      st.textContent = `Connected as @${me.username} (Page: ${me.page}).`;
    } catch (e) { st.textContent = 'Could not connect: ' + e.message; }
  };
  el.querySelector('#ig-auto').onchange = (e) => save({ autoLookup: e.target.value });
}
