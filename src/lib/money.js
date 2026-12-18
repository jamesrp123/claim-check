// Money trail: brand, affiliate network, discount code, disclosure status.
// Works only on text and links the user captured.

const LINK_HUBS = {
  'linktr.ee': 'Linktree', 'beacons.ai': 'Beacons', 'stan.store': 'Stan', 'lnk.bio': 'lnk.bio',
  'linkin.bio': 'Later Linkin.bio', 'campsite.bio': 'Campsite', 'hoo.be': 'hoo.be', 'msha.ke': 'Milkshake',
  'solo.to': 'solo.to', 'koji.to': 'Koji', 'withkoji.com': 'Koji', 'bio.link': 'bio.link', 'tap.bio': 'Tap Bio'
};

const AFFILIATE_HOSTS = [
  [/(^|\.)liketoknow\.it$|(^|\.)shopltk\.com$|(^|\.)ltk\.app$/, 'LTK (rewardStyle)'],
  [/(^|\.)shopmy\.us$|(^|\.)shopmy\.com$/, 'ShopMy'],
  [/(^|\.)amzn\.to$/, 'Amazon Associates (short link)'],
  [/(^|\.)sjv\.io$|(^|\.)pxf\.io$|(^|\.)ojrq\.net$|(^|\.)evyy\.net$|(^|\.)7eer\.net$|(^|\.)impact\.com$/, 'Impact'],
  [/(^|\.)shareasale\.com$|(^|\.)shrsl\.com$/, 'ShareASale'],
  [/(^|\.)fullscript\.com$/, 'Fullscript (supplement dispensary)'],
  [/(^|\.)thrivecart\.com$/, 'ThriveCart'],
  [/(^|\.)rfrl\.co$/, 'referral short link'],
  [/(^|\.)linksynergy\.com$/, 'Rakuten Advertising'],
  [/(^|\.)(anrdoezrs|dpbolvw|jdoqocy|kqzyfj|tkqlhce|emjcd)\.(net|com)$/, 'CJ Affiliate'],
  [/(^|\.)awin1\.com$/, 'Awin'],
  [/(^|\.)refersion\.com$/, 'Refersion'],
  [/(^|\.)goaffpro\.com$/, 'GoAffPro'],
  [/(^|\.)skimresources\.com$|(^|\.)go\.skimresources\.com$/, 'Skimlinks'],
  [/(^|\.)howl\.(me|link)$/, 'Howl'],
  [/(^|\.)geni\.us$/, 'Geniuslink']
];

const AFFILIATE_PARAMS = [
  ['tag', 'Amazon Associates tag'], ['ref', 'referral'], ['aff', 'affiliate'], ['affiliate', 'affiliate'],
  ['aff_id', 'affiliate'], ['affid', 'affiliate'], ['irclickid', 'Impact click ID'], ['irgwc', 'Impact'],
  ['rfsn', 'Refersion'], ['sca_ref', 'UpPromote/Secomapp'], ['ranmid', 'Rakuten'], ['ranSiteID', 'Rakuten'],
  ['clickid', 'click ID'], ['discount', 'discount code'], ['code', 'discount code'], ['promo', 'promo code'],
  ['coupon', 'coupon'], ['sscid', 'ShareASale click ID'], ['afmc', 'Affiliatly'],
  ['_ef_transaction_id', 'Everflow'], ['Click', 'affiliate click ID'], ['utm_source', 'campaign tracking'], ['utm_campaign', 'campaign tracking'], ['utm_medium', 'campaign tracking']
];

const SOCIAL = /(^|\.)(instagram|facebook|fb|tiktok|youtube|youtu|twitter|x|threads|pinterest|reddit|linkedin|snapchat|google|apple|spotify)\.(com|be|net|ly|co)$/;

// Redirect/short links hide the real destination; research resolves them.
const SHORTENERS = /(^|\.)(bit\.ly|tinyurl\.com|lddy\.no|glnk\.io|rebrand\.ly|t\.co|ow\.ly|buff\.ly|shorturl\.at|cutt\.ly|tidd\.ly|tiny\.cc|is\.gd|crrnt\.app)$/;
const HEALTH_WORDS = /(supplement|vitamin|nutrition|health|wellness|elderberr|colostrum|shilajit|herb|tonic|remed|detox|probiotic|biome|essential.?oil|oils?\b|naturo|homeopath|immun|mineral|collagen|organic|clean|nontox|lowtox|apothec|medic|clinic|thrive|frequency|ozone|sauna|red.?light|grounding|structured.?water|somavedic|electrolyte|lmnt|pharm|rx\b)/i;
const COMMON_SEGS = /^(shop|shops|store|products?|collections?|pages|explore|welcome|promo|discount|code|blog|home|about|links?|sales?|courses?|cart|account|join)$/;
export const isHealthish = (s) => HEALTH_WORDS.test(s || '');

// Creator-name tokens, for links whose path is the creator's own code or storefront.
export function creatorTokens(creator) {
  const list = Array.isArray(creator) ? creator : [creator];
  return [...new Set(list.map((c) => (c || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9]/g, '')).filter((h) => h.length >= 4))];
}

export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

export function analyzeLinks(links, { creator = '' } = {}) {
  const tokens = creatorTokens(creator);
  const out = [];
  const seen = new Set();
  for (const { href, text } of links || []) {
    if (seen.has(href)) continue;
    seen.add(href);
    let u; try { u = new URL(href); } catch { continue; }
    const item = { href, text: text || '', host: u.hostname.replace(/^www\./, '').toLowerCase(), kind: null, network: null, params: [] };
    // Platforms wrap outbound links (l.instagram.com/?u=..., l.facebook.com/l.php?u=...). Analyze the target.
    const wrapped = /^(l|lm)\.(instagram|facebook)\.com$/.test(u.hostname) ? u.searchParams.get('u')
      : /(^|\.)youtube\.com$/.test(u.hostname) && u.pathname === '/redirect' ? u.searchParams.get('q')
      : /(^|\.)tiktok\.com$/.test(u.hostname) && u.pathname.startsWith('/link') ? u.searchParams.get('target') : null;
    if (wrapped) {
      try { u = new URL(wrapped); item.unwrapped = u.href; item.host = u.hostname.replace(/^www\./, '').toLowerCase(); } catch {}
    }
    const host = item.host;
    if (LINK_HUBS[host]) { item.kind = 'link-in-bio'; item.network = LINK_HUBS[host]; }
    for (const [re, name] of AFFILIATE_HOSTS) if (re.test(host)) { item.kind = 'affiliate'; item.network = name; }
    for (const [p, label] of AFFILIATE_PARAMS) {
      const v = u.searchParams.get(p);
      if (v) item.params.push({ param: p, value: v.slice(0, 80), label });
    }
    // Shopify-style /discount/CODE and /promo/CODE paths carry the code in the URL.
    const pathCode = u.pathname.match(/\/(?:discount|promo|coupon|code)\/([A-Za-z0-9_-]{3,30})/i)?.[1];
    if (pathCode) { item.code = pathCode.toUpperCase(); item.params.push({ param: 'path', value: pathCode, label: 'discount code in link' }); }
    const medium = (u.searchParams.get('utm_medium') || '').toLowerCase();
    if (/affiliate|influencer|partner|ambassador/.test(medium)) item.params.push({ param: 'utm_medium', value: medium, label: 'creator campaign' });
    // A path segment that is the creator's handle (brand.com/jane, brand.com/JANE) is a personal link.
    const segs = u.pathname.split('/').filter(Boolean).map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const sub = u.hostname.split('.')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (tokens.some((t) => segs.some((g) => g.includes(t) || (g.length >= 4 && !COMMON_SEGS.test(g) && (t.startsWith(g) || t.endsWith(g)))) || sub.includes(t))) {
      item.params.push({ param: 'path', value: u.pathname.slice(0, 60), label: 'creator-specific link' });
    }
    if (SHORTENERS.test(host)) { item.kind = item.kind || 'short-link'; item.needsResolve = true; }
    if (/(^|\.)amazon\.[a-z.]+$/.test(host) && /^\/shop\//.test(u.pathname)) { item.kind = 'affiliate'; item.network = 'Amazon Influencer storefront'; }
    if ((!item.kind || item.kind === 'short-link') && item.params.some((p) => !p.param.startsWith('utm_') || p.label === 'creator campaign')) item.kind = 'affiliate';
    if (!item.kind && !SOCIAL.test(host)) item.kind = 'external';
    if (item.kind) out.push(item);
  }
  return out;
}

export function findDiscountCodes(text) {
  const codes = new Map();
  const res = [
    /\b(?:use|with|enter|apply)\s+(?:my\s+|the\s+)?(?:code|promo(?:\s*code)?|coupon)\s*[:\-"“]?\s*([A-Z0-9][A-Z0-9_-]{2,24})\b/gi,
    /\b(?:code|promo\s*code|coupon(?:\s*code)?|discount\s*code)\s*[:\-"“]\s*([A-Z0-9][A-Z0-9_-]{2,24})\b/gi,
    /\bcode\s+([A-Z][A-Z0-9_-]{2,24})\b(?=[^.!?\n]{0,40}\b(off|save|discount|%))/g,
    /\b([A-Z][A-Z0-9]{2,24})\s+(?:for|to get|gets you)\s+\d{1,2}\s*%\s*off/g
  ];
  for (const re of res) {
    for (const m of (text || '').matchAll(re)) {
      const c = m[1].replace(/["”]/g, '');
      if (/^(THE|AND|FOR|YOUR|MY|OFF|LINK|BIO|HERE)$/i.test(c)) continue;
      codes.set(c.toUpperCase(), { code: c, context: m[0].slice(0, 160) });
    }
  }
  return [...codes.values()];
}

export function findMentions(text) {
  const set = new Set();
  for (const m of (text || '').matchAll(/(^|[\s(])@([A-Za-z0-9_.]{2,30})/g)) set.add(m[2].replace(/\.$/, ''));
  return [...set];
}

// FTC: material connections must be disclosed clearly and conspicuously.
const CLEAR_DISCLOSURE = /(#ad\b|#advertisement\b|#sponsored\b|#paidpartnership\b|\bpaid partnership\b|\bsponsored by\b|\badvertisement\b|\b(i|we) (earn|get|receive) (a )?commission\b|\baffiliate link\b|\b#?[a-z]+partner\b|\b#?[a-z]+ambassador\b|\bgifted\b|\bthanks to [^.!?\n]{1,40} for sponsoring\b)/i;
const WEAK_DISCLOSURE = /(#sp\b|#spon\b|#collab\b|#thanks\b|#partner\b|#ambassador\b|\bsp\b$)/i;

export function disclosureCheck(text, { codes, links, platformLabel }) {
  const labelled = !!platformLabel?.present;
  const hasClear = labelled || CLEAR_DISCLOSURE.test(text || '');
  const weak = (text || '').match(WEAK_DISCLOSURE);
  const material = [];
  if (codes.length) material.push(`discount code${codes.length > 1 ? 's' : ''} (${codes.map((c) => c.code).join(', ')})`);
  const aff = links.filter((l) => l.kind === 'affiliate');
  if (aff.length) material.push(`affiliate link${aff.length > 1 ? 's' : ''} (${[...new Set(aff.map((l) => l.network || l.host))].join(', ')})`);
  // "Comment LINKS and I'll send my codes": links and codes go out by automated DM, where no
  // disclosure is visible to anyone checking the post.
  const dm = (text || '').match(/\b(?:[Cc]omment|[Rr]eply|DM me|[Dd]m me|[Tt]ype)\s+["“']?([A-Z][A-Z0-9]{2,15})["”']?\b[^.!?\n]{0,80}\b(links?|codes?|discount|guide|shop|swaps?|list|products?)\b/);
  if (dm) material.push(`links/codes sent by DM when people comment "${dm[1]}"`);
  let status = 'no-signal';
  if (material.length && hasClear) status = 'disclosed';
  else if (material.length && weak) status = 'weak';
  else if (material.length) status = 'missing';
  else if (hasClear) status = 'disclosed';
  if (labelled && !material.length) material.push(`platform "Paid partnership" label${platformLabel.partner ? ` with ${platformLabel.partner}` : ''}`);
  return {
    status,
    platformLabel: labelled,
    material,
    weakTag: weak ? weak[0] : null,
    dmKeyword: dm ? dm[1] : null,
    note: {
      'disclosed': labelled ? 'Instagram\'s "Paid partnership" label is shown, which the FTC treats as a disclosure when it is clear. Check that the label is visible on the version viewers see (feed and reel).' : 'A disclosure phrase is present. Confirm it appears before the "more" cut-off and in the video/audio itself, not only in hashtags at the end.',
      'weak': `Only an ambiguous tag (${weak?.[0]}) was found. FTC guidance says terms like "#sp" or "#collab" are unclear.`,
      'missing': 'Signals of a material connection were found but no disclosure was found in the captured text. Check the platform\'s "Paid partnership" label on screen before concluding.' + (dm ? ` The post sends links or codes by DM when people comment "${dm[1]}"; the DM itself is where a disclosure would need to be, so comment the keyword from your own account and capture the reply if you want to check it.` : ''),
      'no-signal': 'No code or affiliate link was found in the captured text.'
    }[status]
  };
}

export function guessBrands({ links, codes, mentions, title, partner, collaborators = [] }) {
  const counts = new Map();
  const add = (name, why, domain) => {
    if (!name) return;
    const k = name.toLowerCase();
    const cur = counts.get(k) || { name, domain: domain || '', score: 0, why: [] };
    cur.score += 1; cur.why.push(why); if (domain && !cur.domain) cur.domain = domain;
    counts.set(k, cur);
  };
  for (const l of links) {
    if (l.kind === 'external' || (l.kind === 'affiliate' && l.unwrapped)) {
      const parts = l.host.split('.');
      const sld = /^(co|com|org|net|gov|ac)$/.test(parts[parts.length - 2]) && parts.length > 2 ? 3 : 2;
      const base = parts[parts.length - sld];
      add(base, `outbound link to ${l.host}`, l.host);
    }
  }
  if (partner) { add(partner, 'Instagram "Paid partnership" label'); add(partner, 'Instagram "Paid partnership" label'); }
  for (const h of collaborators) add(h, `collaborator @${h}`);
  for (const m of mentions) add(m, `tagged @${m}`);
  return [...counts.values()].sort((a, b) => b.score - a.score).slice(0, 8);
}

// Contact discovery: leads to check by hand, never auto-contacted.
export function contactLeads(domain) {
  if (!domain) return [];
  const d = domain.replace(/^www\./, '');
  const q = (s) => 'https://duckduckgo.com/?q=' + encodeURIComponent(s);
  return [
    { label: `Search: ${d} influencer / brand partnerships contact`, url: q(`site:${d} (influencer OR ambassador OR affiliate OR partnerships)`) },
    { label: `Search: ${d} legal / compliance contact`, url: q(`site:${d} (legal OR compliance OR "privacy@" OR "legal@")`) },
    { label: `Search: ${d} terms of service (often lists a legal notice address)`, url: q(`site:${d} terms`) },
    { label: `Search: ${d} manufacturer / distributor (supplement facts panel)`, url: q(`"${d}" "manufactured for" OR "distributed by"`) },
    { label: `ICANN registration lookup for ${d}`, url: 'https://lookup.icann.org/en/lookup?name=' + encodeURIComponent(d) }
  ];
}

export function analyzeMoney(capture) {
  const p = capture.platform || {};
  const text = [capture.selection, p.caption, capture.text, capture.meta?.ogDescription, capture.meta?.description].filter(Boolean).join('\n');
  const links = analyzeLinks(capture.links);
  const codes = findDiscountCodes(text);
  const mentions = findMentions(text).filter((m) => m.toLowerCase() !== (p.author || '').toLowerCase());
  const disclosure = disclosureCheck(text, { codes, links, platformLabel: p.paidPartnership });
  const brands = guessBrands({ links, codes, mentions, title: capture.title, partner: p.paidPartnership?.partner, collaborators: p.collaborators });
  return { links, codes, mentions, disclosure, brands };
}
