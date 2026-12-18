import { analyzeClaims } from './claims.js';
import { analyzeMoney } from './money.js';
import { leadsToCapture } from './recording-leads.js';
import { sha256Hex, capturedTextForHash } from './packet.js';

export function guessCreator(capture) {
  if (capture.platform?.author) return '@' + capture.platform.author;
  const t = [capture.meta?.ogTitle, capture.title].filter(Boolean).join(' ');
  const handle = t.match(/\(@([A-Za-z0-9_.]{2,30})\)/) || t.match(/(?:^|\s)@([A-Za-z0-9_.]{2,30})\b/);
  if (handle) return '@' + handle[1];
  try {
    const u = new URL(capture.url);
    const seg = u.pathname.split('/').filter(Boolean)[0] || '';
    if (/(tiktok|youtube)\.com$/.test(u.hostname) && seg.startsWith('@')) return seg;
    if (/instagram\.com$/.test(u.hostname) && seg && !['p', 'reel', 'reels', 'stories', 'explore', 'tv'].includes(seg)) return '@' + seg;
  } catch {}
  const named = t.match(/^(.{2,60}?)\s+on (Instagram|TikTok|Facebook|Threads)\b/i);
  if (named) return named[1].trim();
  return capture.meta?.author || '';
}

// Text the claim check runs on: the user's selection, else the platform caption, else the page text.
export function claimText(capture) {
  if (capture.selection) return capture.selection;
  if (capture.platform?.caption) return capture.platform.caption;
  return [capture.text, capture.meta?.ogDescription].filter(Boolean).join('\n');
}

// A profile page or link-in-bio hub is evidence for an existing case, not a new post.
export function isSupplementalCapture(capture) {
  return ['profile', 'link-hub'].includes(capture.platform?.type);
}

export function findCaseForSupplement(cases, capture) {
  const handle = ('@' + (capture.platform?.author || '')).toLowerCase();
  return cases.find((c) => (c.creator || '').toLowerCase() === handle) || null;
}

export function attachSupplement(c, capture, screenshot) {
  const p = capture.platform;
  const extraLinks = [...(p.bioLinks || []), ...capture.links];
  c.supplements ??= [];
  c.supplements.push({ kind: p.type, url: capture.url, capturedAt: capture.capturedAt, bioText: p.bioText || '', links: extraLinks, screenshot: screenshot || null });
  const all = { ...c.capture, links: [...c.capture.links, ...c.supplements.flatMap((x) => x.links)] };
  const before = new Set(c.money.links.map((l) => l.href));
  c.money = analyzeMoney(all);
  if (!c.brand.domain) {
    const top = c.money.brands[0];
    if (top) c.brand = { ...c.brand, name: c.brand.name || top.name, domain: top.domain };
  }
  const added = c.money.links.filter((l) => !before.has(l.href)).length;
  c.log.push({ at: new Date().toISOString(), event: `${p.type === 'profile' ? 'profile bio' : p.name + ' page'} attached (${added} new link${added === 1 ? '' : 's'})` });
  return c;
}

export async function buildCase(capture, screenshot) {
  const text = claimText(capture);
  const { matches, signals } = analyzeClaims(text);
  const money = analyzeMoney(capture);
  const top = money.brands[0];
  return {
    id: 'case_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    createdAt: new Date().toISOString(),
    status: 'review',
    capture,
    captureHash: await sha256Hex(capturedTextForHash(capture)),
    screenshot: screenshot || null,
    creator: guessCreator(capture),
    claims: matches,
    signals,
    money,
    brand: { name: top?.name || '', domain: top?.domain || '', contactEmail: '', contactVerified: false },
    archiveUrl: '',
    log: [{ at: new Date().toISOString(), event: 'captured' }]
  };
}

// ---- Recordings -----------------------------------------------------------
// chunks: [{start, end, text}] from Whisper; marks: [{at, quote, frame}] added by the person.
export function transcriptText(chunks) {
  return (chunks || []).map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
}

export function timeForQuote(chunks, quote) {
  const q = quote.toLowerCase().slice(0, 40);
  let acc = '';
  for (const c of chunks || []) {
    acc = (acc + ' ' + c.text.toLowerCase()).slice(-400);
    if (acc.includes(q.slice(0, Math.min(25, q.length)))) return c.start;
  }
  return null;
}

export async function buildCaseFromRecording(rec, { sourceUrl = '', creator = '' } = {}) {
  const chunks = rec.transcript?.chunks || [];
  const text = transcriptText(chunks);
  const marksText = (rec.marks || []).map((m) => m.quote).join('\n');
  // On-screen text (captions, overlays, labels) read from the video frames.
  const screenText = (rec.ocr?.frames || []).map((f) => f.text).join('\n');
  const lead = rec.leads ? leadsToCapture(rec.leads) : null;
  const capture = {
    url: sourceUrl || `recording:${rec.id}`,
    title: rec.label || 'Screen recording',
    selection: '',
    text: [text, screenText, marksText, lead?.text].filter(Boolean).join('\n'),
    meta: {},
    links: lead?.links || [],
    capturedAt: rec.createdAt,
    platform: {
      name: 'recording', type: 'recording', recordingId: rec.id, author: (creator || '').replace(/^@/, ''), durationMs: rec.durationMs, caption: '',
      ...(lead?.paidPartnership ? { paidPartnership: lead.paidPartnership } : {}),
      ...(lead?.collaborators?.length ? { collaborators: lead.collaborators } : {}),
      ...(lead?.credentials?.length ? { credentials: lead.credentials } : {})
    }
  };
  const { matches, signals } = analyzeClaims([text, screenText].filter(Boolean).join('\n'));
  for (const m of matches) {
    m.at = timeForQuote(chunks, m.quote);
    if (m.at == null) { const q = m.quote.toLowerCase().slice(0, 25); const f = (rec.ocr?.frames || []).find((x) => x.text.toLowerCase().replace(/\s+/g, ' ').includes(q)); if (f) { m.at = f.t; m.onScreen = true; } }
  }
  for (const [i, mk] of (rec.marks || []).entries()) {
    const auto = analyzeClaims(mk.quote).matches[0];
    matches.push({ id: `mark-${i}`, kbId: auto?.kbId || null, quote: mk.quote, at: mk.at, frame: mk.frame, suggestedVerdict: auto?.suggestedVerdict || null, reviewerVerdict: null, reviewerNote: '', manual: true });
  }
  const money = analyzeMoney(capture);
  const firstFrame = (rec.marks || []).find((m) => m.frame)?.frame || rec.poster || null;
  return {
    id: 'case_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    createdAt: new Date().toISOString(),
    status: 'review',
    capture,
    captureHash: rec.sha256 || await sha256Hex(capturedTextForHash(capture)),
    screenshot: firstFrame,
    creator: creator ? '@' + creator.replace(/^@/, '') : '',
    claims: matches,
    signals,
    money,
    brand: { name: money.brands[0]?.name || '', domain: money.brands[0]?.domain || '', contactEmail: '', contactVerified: false },
    archiveUrl: '',
    log: [{ at: new Date().toISOString(), event: 'created from screen recording' }]
  };
}
