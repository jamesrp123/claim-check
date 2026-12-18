// Leads from a screen recording: what was on screen (OCR of sampled frames) and what was said
// (Whisper transcript). Finds handles, links, discount codes, "Paid partnership" labels and
// comment-for-DM keywords, so sponsor research can start from a recording alone.
// Pure functions: no network, no DOM. Everything stays on this computer.
import { findDiscountCodes, findMentions, analyzeLinks, hostOf } from './money.js';

const TLDS = 'com|co|net|org|us|io|bio|me|ly|shop|store|health|life|care|app|link|to|ai|ee|be|gg|tv|info|biz|club|online|site|xyz|fit|uk|ca|au|nz';
const DOMAIN_RE = new RegExp(`\\b((?:https?:\\/\\/)?(?:[a-z0-9](?:[a-z0-9-]{0,40}[a-z0-9])?\\.)+(?:${TLDS}))(\\/[^\\s"'<>)\\]]{0,120})?`, 'gi');
// Words OCR often reads as domains: file names, version strings, UI text.
const NOT_DOMAINS = /^(e\.g|i\.e|etc|vs|no|mr|mrs|dr|st|u\.s|a\.m|p\.m)\.|\.(png|jpe?g|gif|mp4|mov|pdf|js|css)$/i;
const UI_HANDLES = /^(instagram|reels?|explore|home|search|profile|messages|notifications|you|follow|following|followers|stories|threads|meta|tiktok|youtube|share|send|reply|comment|comments|sponsored|audio|original|music|live)$/i;

const SPOKEN_TLD = { com: 'com', co: 'co', net: 'net', org: 'org', us: 'us', io: 'io', shop: 'shop', store: 'store', bio: 'bio' };

// Normalise OCR quirks before matching: "@ name", "www .brand. com", "shopmy . us / jane".
export function cleanOcr(text) {
  return (text || '')
    .replace(/[|]/g, ' ')
    .replace(/@\s+(?=[A-Za-z0-9_])/g, '@')
    .replace(/(\w)\s*\.\s*(com|co|net|org|us|io|bio|me|ly|shop|store|health|app|link|to)\b/gi, '$1.$2')
    .replace(/(\.(?:com|co|net|org|us|io|bio|me|ly|shop|store))\s*\/\s*(\w)/gi, '$1/$2')
    .replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

// Speech: "drink l m n t dot com slash jane" -> drinklmnt.com/jane ; "use code jane" stays for code finder.
export function spokenToText(text) {
  return (text || '')
    .replace(/\b((?:[A-Za-z]-){2,}[A-Za-z])\b/g, (m) => m.replace(/-/g, ''))
    .replace(/\b((?:[a-z]\s){2,}[a-z])\b/gi, (m) => m.replace(/\s/g, ''))
    .replace(/\b([a-z0-9-]+(?:\s+[a-z0-9-]+)?)\s+dot\s+(com|co|net|org|us|io|shop|store|bio)\b(?:\s+(?:slash|forward slash)\s+([a-z0-9-]+))?/gi,
      (_, name, tld, path) => `${name.replace(/\s+/g, '')}.${SPOKEN_TLD[tld.toLowerCase()]}${path ? '/' + path : ''}`)
    .replace(/\bat\s+sign\s+([a-z0-9_.]+)/gi, '@$1');
}

function domains(text) {
  const out = [];
  for (const m of text.matchAll(DOMAIN_RE)) {
    let host = m[1].replace(/^https?:\/\//i, '').toLowerCase();
    if (NOT_DOMAINS.test(host) || host.split('.')[0].length < 2) continue;
    if (/^\d+(\.\d+)+$/.test(host)) continue;
    const path = (m[2] || '').replace(/[.,;:!?]+$/, '');
    out.push({ href: `https://${host}${path}`, raw: m[0] });
  }
  return out;
}

const PARTNER_RE = /paid\s+partnership(?:\s+with)?\s*@?([A-Za-z0-9_.]{2,30})?/i;
const SPONSORED_RE = /^\s*sponsored\s*$/im;
const DM_RE = /\b(?:comment|reply|dm me|type)\s+["']?([A-Z][A-Z0-9]{2,15})["']?\b[^.!?\n]{0,80}\b(links?|codes?|discount|guide|shop|swaps?|list|products?)\b/i;
const LINK_IN_BIO_RE = /\blink(?:s)?\s+(?:is\s+)?in\s+(?:my\s+)?bio\b|\bin\s+my\s+bio\b/i;
const CREDENTIAL_RE = /\b(RN|BSN|MSN|NP|FNP(?:-C)?|APRN|CRNA|LPN|MD|DO|PA-C|DC|ND|NMD|RD|RDN|PharmD|DPT|LAc|DNP|IBCLC|CNM)\b|\b(registered nurse|nurse practitioner|naturopath(?:ic)? doctor|chiropractor|dietitian|pharmacist|physician|midwife|lactation consultant)\b/;

/**
 * @param {object} p
 * @param {{t:number,text:string}[]} p.ocr  text read from sampled frames, with time in seconds
 * @param {{start:number,text:string}[]} p.transcript  Whisper chunks
 * @param {string|string[]} p.creator  known handle(s), excluded from sponsor handles
 */
export function extractLeads({ ocr = [], transcript = [], creator = '' } = {}) {
  const creators = (Array.isArray(creator) ? creator : [creator]).map((c) => (c || '').replace(/^@/, '').toLowerCase()).filter(Boolean);
  const sources = [
    ...ocr.map((f) => ({ t: f.t, kind: 'screen', text: cleanOcr(f.text) })),
    ...transcript.map((c) => ({ t: c.start, kind: 'speech', text: spokenToText(c.text) }))
  ];
  const handles = new Map(), urls = new Map(), codes = new Map(), partners = new Map(), dm = new Map(), creds = new Map();
  let linkInBio = null, sponsoredAd = null;
  const first = (map, key, val) => { if (!map.has(key)) map.set(key, val); else map.get(key).count = (map.get(key).count || 1) + 1; };

  for (const s of sources) {
    for (const h of findMentions(s.text)) {
      const k = h.toLowerCase();
      if (UI_HANDLES.test(k) || k.length < 3 || /^\d+$/.test(k)) continue;
      first(handles, k, { handle: h, t: s.t, source: s.kind, creator: creators.includes(k), count: 1 });
    }
    for (const d of domains(s.text)) {
      const host = hostOf(d.href);
      if (!host || /(^|\.)(instagram|facebook|threads|tiktok)\.(com|net)$/.test(host) && !/\/(p|reel)\//.test(d.href)) continue;
      first(urls, d.href.toLowerCase(), { href: d.href, t: s.t, source: s.kind, count: 1 });
    }
    // Codes: speech is lower case, so the finder's case-insensitive "use code X" pattern does the work.
    for (const c of findDiscountCodes(s.text)) {
      const k = c.code.toUpperCase();
      if (/^(IN|IS|AT|ON|BELOW|ABOVE|LINK|BIO|THE|TO|AND)$/.test(k)) continue;
      first(codes, k, { code: k, context: c.context, t: s.t, source: s.kind, count: 1 });
    }
    const pm = s.kind === 'screen' && s.text.match(PARTNER_RE);
    if (pm) {
      const name = (pm[1] || '').replace(/\.$/, '');
      const ok = name && !/^(with|and|the)$/i.test(name);
      first(partners, ok ? name.toLowerCase() : '(label only)', { partner: ok ? name : '', t: s.t, source: 'screen', count: 1 });
    }
    if (s.kind === 'screen' && SPONSORED_RE.test(s.text) && !sponsoredAd) sponsoredAd = { t: s.t };
    const dmm = s.text.match(DM_RE);
    if (dmm) first(dm, dmm[1].toUpperCase(), { keyword: dmm[1].toUpperCase(), quote: dmm[0].slice(0, 140), t: s.t, source: s.kind, count: 1 });
    if (!linkInBio && LINK_IN_BIO_RE.test(s.text)) linkInBio = { t: s.t, source: s.kind };
    const cm = s.text.match(CREDENTIAL_RE);
    if (cm) first(creds, (cm[1] || cm[2]).toLowerCase(), { credential: cm[1] || cm[2], t: s.t, source: s.kind, quote: s.text.slice(Math.max(0, cm.index - 40), cm.index + 60).replace(/\s+/g, ' '), count: 1 });
  }

  const urlList = [...urls.values()];
  const analyzed = analyzeLinks(urlList.map((u) => ({ href: u.href })), { creator: creators });
  const byHref = new Map(analyzed.map((a) => [a.href, a]));
  for (const u of urlList) { const a = byHref.get(u.href); if (a) Object.assign(u, { kind: a.kind, network: a.network || '', host: a.host, code: a.code || '' }); }

  // Handles seen more often rank first; a single sighting is kept but ranked last.
  const handleList = [...handles.values()].filter((h) => !h.creator);
  return {
    handles: handleList.sort((a, b) => b.count - a.count),
    creatorHandles: [...handles.values()].filter((h) => h.creator),
    urls: urlList,
    codes: [...codes.values()],
    partners: [...partners.values()],
    dmKeywords: [...dm.values()],
    credentials: [...creds.values()],
    linkInBio,
    sponsoredAd,
    counts: { frames: ocr.length, speechChunks: transcript.length }
  };
}

// Turn leads into the capture fields the rest of the tool already understands.
export function leadsToCapture(leads) {
  const partner = leads.partners.find((p) => p.partner) || leads.partners[0];
  const lines = [];
  if (partner) lines.push(`Paid partnership${partner.partner ? ' with @' + partner.partner : ''} (seen on screen at ${Math.round(partner.t)}s)`);
  for (const c of leads.codes) lines.push(`Code ${c.code}: "${c.context}" (${c.source} at ${Math.round(c.t)}s)`);
  for (const d of leads.dmKeywords) lines.push(`"${d.quote}" (${d.source} at ${Math.round(d.t)}s)`);
  for (const h of leads.handles) lines.push(`@${h.handle} (${h.source})`);
  return {
    links: leads.urls.map((u) => ({ href: u.href, text: `${u.source} at ${Math.round(u.t)}s` })),
    text: lines.join('\n'),
    paidPartnership: partner ? { present: true, partner: partner.partner || '' } : null,
    collaborators: leads.handles.map((h) => h.handle).slice(0, 10),
    credentials: leads.credentials.map((c) => c.credential)
  };
}

// Frame sampling helper: skip frames whose thumbnail barely changed (pure, for testing).
export function frameChanged(prev, next, threshold = 12) {
  if (!prev) return true;
  let diff = 0;
  for (let i = 0; i < next.length; i++) diff += Math.abs(next[i] - prev[i]);
  return diff / next.length > threshold;
}
