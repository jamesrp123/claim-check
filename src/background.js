import { buildCase, isSupplementalCapture, findCaseForSupplement, attachSupplement } from './lib/case.js';
import { saveCase, listCases } from './lib/store.js';
import { addObservation, getLedgers, saveLedgers } from './lib/ledger.js';
import { runScan, cancelScan } from './lib/scanner.js';
import { getSettings } from './lib/store.js';

const api = globalThis.browser ?? globalThis.chrome;

api.runtime.onInstalled.addListener(() => {
  api.contextMenus.removeAll(() => {
    api.contextMenus.create({ id: 'flag-selection', title: 'Flag selected health claim', contexts: ['selection'] });
    api.contextMenus.create({ id: 'flag-page', title: 'Flag this post (Claim Check)', contexts: ['page', 'image', 'video', 'link'] });
    api.contextMenus.create({ id: 'ledger-toggle', title: 'Start / stop sponsor ledger on this tab', contexts: ['page', 'link', 'image'], documentUrlPatterns: ['https://www.instagram.com/*'] });
    api.contextMenus.create({ id: 'ledger-toggle-action', title: 'Start / stop sponsor ledger on this tab', contexts: ['action'] });
    api.contextMenus.create({ id: 'open-record', title: 'Screen-record a post', contexts: ['action'] });
    api.contextMenus.create({ id: 'open-cases', title: 'Open Claim Check cases', contexts: ['action'] });
  });
});

api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'open-cases') return openApp();
  if (info.menuItemId === 'open-record') return openApp('#record');
  if (String(info.menuItemId).startsWith('ledger-toggle')) return toggleLedger(tab);
  flag(tab);
});
api.action.onClicked.addListener((tab) => flag(tab));

function openApp(hash = '') {
  return api.tabs.create({ url: api.runtime.getURL('src/app/app.html') + hash });
}

// Ledger writes are serialized so rapid observations don't overwrite each other.
let ledgerQueue = Promise.resolve();
function recordObservation(target, obs) {
  ledgerQueue = ledgerQueue.then(async () => {
    const ledgers = await getLedgers();
    addObservation(ledgers, target, obs);
    await saveLedgers(ledgers);
  }).catch((e) => console.error('ledger', e));
  return ledgerQueue;
}

async function startBrowseScan(handle) {
  const settings = await getSettings();
  return { ok: false, error: 'Auto-browse is not included in the public build.' }; // eslint-disable-line no-unreachable
  const granted = await api.permissions.contains({ origins: ['https://*/*'] });
  if (!granted) return { ok: false, error: 'Turn on automatic sponsor research first (it grants the page access this needs).' };
  runScan(handle, {
    onPost: async (cap) => { cap.platform = cap.platform || null; ledgerFromCapture(cap, 'browse'); },
    onDone: async () => {
      const ledgers = await getLedgers();
      const L = ledgers[handle.replace(/^@/, '').toLowerCase()];
      if (L) { L.needsResearch = true; await saveLedgers(ledgers); }
    }
  }).catch((e) => console.error(e));
  return { ok: true };
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'scan-start') { startBrowseScan(msg.handle).then(sendResponse); return true; }
  if (msg?.type === 'scan-cancel') { cancelScan(); sendResponse({ ok: true }); return; }
  if (msg?.type === 'ledger-observation' && sender.tab) recordObservation(msg.target, msg.obs);
  if (msg?.type === 'ledger-stopped' && sender.tab) api.action.setBadgeText({ tabId: sender.tab.id, text: '' });
});

async function toggleLedger(tab) {
  if (!tab?.id || !/^https:\/\/www\.instagram\.com\//.test(tab.url || '')) return openApp('#error=' + encodeURIComponent('The sponsor ledger works on instagram.com. Open the creator\'s profile or one of their posts first.'));
  const [res] = await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/ledger.js'] });
  const r = String(res?.result || '');
  if (r === 'no-creator') return openApp('#error=' + encodeURIComponent('Open the creator\'s profile page (or one of their posts), then start the ledger.'));
  api.action.setBadgeText({ tabId: tab.id, text: r.startsWith('started') ? 'REC' : '' });
  api.action.setBadgeBackgroundColor?.({ color: '#1f5fbf' });
}

function ledgerFromCapture(capture, via = 'flag') {
  const p = capture.platform;
  if (!p?.author) return;
  if (p.type === 'link-hub') return recordObservation(p.author, { kind: 'hub', seenAt: capture.capturedAt, data: { url: capture.url, links: capture.links.map((l) => l.href) } });
  if (p.name !== 'instagram') return;
  if (p.type === 'profile') return recordObservation(p.author, { kind: 'bio', via, data: { links: (p.bioLinks || []).map((l) => l.href), bio: p.bioText || '' }, seenAt: capture.capturedAt });
  const caption = p.caption || capture.selection || '';
  recordObservation(p.author, { kind: 'post', via, postUrl: capture.url.split('?')[0], seenAt: capture.capturedAt, data: {
    paidPartnership: !!p.paidPartnership?.present, partner: p.paidPartnership?.partner || '',
    mentions: [...caption.matchAll(/(^|[\s(])@([A-Za-z0-9_.]{2,30})/g)].map((m) => m[2]).filter((m) => m.toLowerCase() !== p.author.toLowerCase()),
    codes: [], links: capture.links.map((l) => l.href).filter((h) => h.includes('l.instagram.com')),
    collaborators: p.collaborators || [], postedAt: p.postedAt || '', caption: caption.slice(0, 400) } });
}

async function flag(tab) {
  if (!tab?.id || !/^https?:/.test(tab.url || '')) return openApp('#error=unsupported-page');
  try {
    // Screenshot first, while the user's tab is still the visible one.
    let screenshot = null;
    try { screenshot = await api.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 70 }); } catch (e) { console.warn('screenshot failed', e); }
    const [res] = await api.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/capture.js'] });
    const capture = res?.result;
    if (!capture) throw new Error('Nothing captured');
    ledgerFromCapture(capture);
    // A creator's profile or link-in-bio page adds links to that creator's latest case.
    if (isSupplementalCapture(capture)) {
      const existing = findCaseForSupplement(await listCases(), capture);
      if (existing) {
        await saveCase(attachSupplement(existing, capture, screenshot));
        return openApp('#case=' + existing.id);
      }
    }
    const c = await buildCase(capture, screenshot);
    await saveCase(c);
    await openApp('#case=' + c.id);
    // Optional hands-off creator lookup by auto-browse (the official-API lookup runs from the case page).
    const settings = await getSettings();
    // Public build: no auto-browse.
  } catch (e) {
    console.error(e);
    await openApp('#error=' + encodeURIComponent(String(e.message || e)));
  }
}
