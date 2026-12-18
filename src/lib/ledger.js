import { analyzeLinks } from './money.js';
import { analyzeClaims } from './claims.js';

const api = globalThis.browser ?? globalThis.chrome;

export function addObservation(ledgers, target, obs) {
  const t = target.toLowerCase();
  const L = ledgers[t] ??= { handle: t, createdAt: new Date().toISOString(), updatedAt: '', posts: {}, bio: null, hubs: [] };
  L.updatedAt = new Date().toISOString();
  if (obs.kind === 'bio') L.bio = { links: [...new Set([...(L.bio?.links || []), ...obs.data.links])], text: obs.data.bio || L.bio?.text || '', seenAt: obs.seenAt };
  if (obs.via) (L.sources ??= {})[obs.via] = obs.seenAt;
  if (obs.kind === 'hub') {
    L.hubs = L.hubs.filter((h) => h.url !== obs.data.url);
    L.hubs.push({ url: obs.data.url, links: obs.data.links, seenAt: obs.seenAt });
  }
  if (obs.kind === 'post') {
    const key = obs.postUrl || obs.data.caption.slice(0, 60);
    const prev = L.posts[key] || {};
    L.posts[key] = { ...prev, ...obs.data, url: obs.postUrl || prev.url || '', seenAt: obs.seenAt,
      mentions: [...new Set([...(prev.mentions || []), ...obs.data.mentions])],
      codes: [...new Set([...(prev.codes || []), ...obs.data.codes])],
      links: [...new Set([...(prev.links || []), ...obs.data.links])] };
  }
  return L;
}

const baseName = (host) => {
  const parts = host.split('.');
  const sld = parts.length > 2 && /^(co|com|org|net|gov|ac)$/.test(parts[parts.length - 2]) ? 3 : 2;
  return parts[parts.length - sld] || host;
};

// Rank likely sponsors. Strength: Paid partnership label > affiliate/discount link > tag.
export function summarizeLedger(L) {
  const S = new Map();
  const add = (name, pts, evidence, domain = '') => {
    if (!name) return;
    const k = name.toLowerCase().replace(/^@/, '').replace(/[._]?(official|us|usa|hq|shop)$/, '');
    const s = S.get(k) || { name: name.replace(/^@/, ''), domain: '', score: 0, evidence: [] };
    s.score += pts; s.evidence.push(evidence); if (domain && !s.domain) s.domain = domain;
    S.set(k, s);
  };
  const linkInfo = (hrefs) => analyzeLinks(hrefs.map((href) => ({ href, text: '' })));
  for (const p of Object.values(L.posts)) {
    const where = { url: p.url, postedAt: p.postedAt };
    if (p.paidPartnership) add(p.partner || 'Unnamed paid partner', 3, { ...where, type: 'Paid partnership label' });
    for (const l of linkInfo(p.links || [])) if (l.kind !== 'link-in-bio') add(baseName(l.host), 2, { ...where, type: `${l.kind} link (${l.network || l.host})` }, l.host);
    for (const m of p.mentions || []) add(m, p.captionDisclosure ? 2 : 1, { ...where, type: p.captionDisclosure ? 'tagged in a post marked #ad/sponsored' : 'tagged in caption' });
    for (const c of p.collaborators || []) add(c, 1, { ...where, type: 'collaborator on post' });
  }
  const bioAndHubs = [...(L.bio?.links || []).map((h) => [h, 'link in bio']), ...L.hubs.flatMap((h) => h.links.map((x) => [x, `link-in-bio page (${new URL(h.url).hostname})`]))];
  for (const [href, type] of bioAndHubs) {
    for (const l of linkInfo([href])) {
      if (l.kind === 'link-in-bio' || l.kind === null) continue;
      add(baseName(l.host), l.kind === 'affiliate' ? 2 : 1, { url: href, type: `${type}${l.network ? ', ' + l.network : ''}` }, l.host);
    }
  }
  const codes = [...new Set(Object.values(L.posts).flatMap((p) => p.codes || []))];
  const claimHits = Object.values(L.posts).flatMap((p) => analyzeClaims(p.caption || '').matches.map((m) => ({ ...m, url: p.url, postedAt: p.postedAt })));
  const hubLinks = linkInfo(L.bio?.links || []).filter((l) => l.kind === 'link-in-bio');
  return { sponsors: [...S.values()].sort((a, b) => b.score - a.score), codes, postCount: Object.keys(L.posts).length, hubLinks, claimHits };
}

export async function getLedgers() {
  const { ledgers = {} } = await api.storage.local.get('ledgers');
  return ledgers;
}
export async function saveLedgers(ledgers) {
  await api.storage.local.set({ ledgers });
}
