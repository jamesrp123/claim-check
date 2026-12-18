import { investigate as runInvestigation } from '../lib/investigate.js';
import { dossierHtml } from '../lib/dossier-html.js';

const api = globalThis.browser ?? globalThis.chrome;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const RESEARCH_ORIGINS = ['https://*/*'];

export async function researchAllowed() {
  try { return await api.permissions.contains({ origins: RESEARCH_ORIGINS }); } catch { return false; }
}
export async function requestResearch() {
  return api.permissions.request({ origins: RESEARCH_ORIGINS });
}

// Renders the research block into `el`; runs automatically when allowed and not yet run.
export async function mountResearch(el, { getDossier, run, auto = true }) {
  const allowed = await researchAllowed();
  const d = getDossier();
  const draw = (status = '') => {
    el.innerHTML = `
      <div class="row">${allowed ? `<button id="rs-run">${getDossier() ? 'Research again' : 'Investigate sponsors'}</button>` : '<button class="primary" id="rs-allow">Turn on automatic sponsor research</button>'}<span class="muted" id="rs-status">${esc(status)}</span></div>
      ${allowed ? '' : '<p><small>One-time Chrome permission so Claim Check can read public web pages: link-in-bio pages, brand websites, openFDA and the NIH supplement label database. It never posts, logs in or contacts anyone, and it does not touch Instagram.</small></p>'}
      <div id="rs-out">${dossierHtml(getDossier())}</div>`;
    el.querySelector('#rs-run')?.addEventListener('click', go);
    el.querySelector('#rs-allow')?.addEventListener('click', async () => { if (await requestResearch()) { mountResearch(el, { getDossier, run, auto: true }); } });
  };
  async function go() {
    const btn = el.querySelector('#rs-run'); if (btn) btn.disabled = true;
    const status = el.querySelector('#rs-status');
    try {
      await run((m) => { status.textContent = m; });
      draw('Done.');
    } catch (e) { draw('Research failed: ' + e.message); }
  }
  draw();
  if (allowed && auto && !d) go();
}

// Some shop pages (ShopMy, Wix sites) build their links with scripts, so a plain fetch sees
// nothing. Open the page in a background tab (not focused), read the rendered page, close it.
// Never used on Instagram; no clicking, typing or scrolling beyond letting the page load.
export async function fetchRendered(url, { settleMs = 3500, timeoutMs = 25000 } = {}) {
  if (/(^|\.)(instagram|facebook|threads)\.(com|net)$/.test(new URL(url).hostname)) throw new Error('not used on Meta sites');
  const tab = await chrome.tabs.create({ url, active: false });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { chrome.tabs.onUpdated.removeListener(on); reject(new Error('timed out')); }, timeoutMs);
      function on(id, info) { if (id === tab.id && info.status === 'complete') { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(on); resolve(); } }
      chrome.tabs.onUpdated.addListener(on);
    });
    await new Promise((r) => setTimeout(r, settleMs));
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ url: location.href, text: document.documentElement.outerHTML }) });
    return res.result;
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}

export const investigate = (opts) => runInvestigation({ fetchRendered, ...opts });
