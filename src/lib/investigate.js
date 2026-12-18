// Automatic sponsor research. Runs from the extension page after the person turns it on
// (one Chrome permission prompt). It reads public pages only: link-in-bio pages, the
// brand's own website, openFDA recalls and the NIH Dietary Supplement Label Database.
// It never logs in anywhere, never contacts anyone, and never touches Instagram.
import { analyzeLinks, hostOf, creatorTokens, isHealthish, findDiscountCodes } from './money.js';
import { analyzeClaims } from './claims.js';

const SKIP_HOSTS = /(^|\.)(instagram|facebook|fb|threads|tiktok|youtube|youtu|twitter|x|pinterest|reddit|linkedin|snapchat|spotify|apple|google|goo|bit|tinyurl|linktr|beacons|stan|lnk|linkin|campsite|hoo|bio|solo|msha|tap|cash|venmo|paypal|patreon|substack|gmail|wa|whatsapp|t)\.(com|be|net|ly|co|me|ee|ai|store|bio|to|gl|app)$/;
const MARKETPLACES = /(^|\.)(amazon|amzn|walmart|target|iherb|ulta|sephora|cvs|walgreens|costco|etsy|ebay)\.(com|to|ca|co\.uk)$/;
const PAGE_HINT = /(contact|about|partner|affiliate|ambassador|influencer|creator|collab|wholesale|press|media|terms|privacy|legal|faq|our-story|team)/i;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi;
const ENTITY_RE = /(?:©|&copy;|copyright)\s*(?:\d{4}(?:\s*[-–]\s*\d{4})?\s*,?\s*)?([A-Z][A-Za-z0-9&.,'’ -]{1,70}?\b(?:LLC|L\.L\.C\.|Inc\.?|Incorporated|Corp\.?|Corporation|Ltd\.?|Limited|Co\.|Company|GmbH|PBC|LP|LLP))/g;
const OPERATED_RE = /(?:operated|owned|distributed|manufactured)\s+(?:by|for)\s*:?\s*([A-Z][A-Za-z0-9&.,'’ -]{2,70}?\b(?:LLC|L\.L\.C\.|Inc\.?|Corp\.?|Corporation|Ltd\.?|Co\.|Company|PBC|LP))/g;
const AFFILIATE_PLATFORMS = [
  [/refersion/i, 'Refersion'], [/impact\.com|impactradius|sjv\.io/i, 'Impact'], [/goaffpro/i, 'GoAffPro'],
  [/uppromote|secomapp/i, 'UpPromote'], [/shopify\.com\/collabs|collabs\.shopify/i, 'Shopify Collabs'], [/grin\.co/i, 'GRIN'],
  [/aspireiq|aspire\.io/i, 'Aspire'], [/socialsnowball/i, 'Social Snowball'], [/levanta/i, 'Levanta'], [/shareasale/i, 'ShareASale'],
  [/awin/i, 'Awin'], [/rakuten|linksynergy/i, 'Rakuten'], [/cj\.com|commission junction/i, 'CJ'], [/partnerstack/i, 'PartnerStack'], [/tapfiliate/i, 'Tapfiliate']
];

export function emailKind(email) {
  const local = email.split('@')[0].toLowerCase();
  if (/partner|collab|influenc|affiliat|ambassador|creator|brand|marketing|pr$|press|media|social/.test(local)) return 'partnerships';
  if (/legal|complian|privacy|counsel|dmca|regulator/.test(local)) return 'legal';
  if (/support|help|hello|info|care|contact|service|team|hi$|customer/.test(local)) return 'general';
  return 'other';
}

const stripTags = (html) => html
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<\/(p|div|h[1-6]|li|tr|section|footer|header|title|article)>|<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&copy;/g, '©')
  .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n');

export function parsePage(html, baseUrl) {
  const links = [];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try { links.push({ href: new URL(m[1].replace(/&amp;/g, '&'), baseUrl).href, text: stripTags(m[2]).trim().slice(0, 120) }); } catch {}
  }
  // Link-in-bio hubs often embed their links as JSON.
  for (const m of html.matchAll(/"url"\s*:\s*"(https?:[^"]+)"/g)) links.push({ href: m[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/'), text: '' });
  const text = stripTags(html);
  const emails = new Set();
  for (const m of html.matchAll(/mailto:([^"'?>\s]+)/gi)) emails.add(decodeURIComponent(m[1]).toLowerCase());
  for (const m of text.matchAll(EMAIL_RE)) emails.add(m[0].toLowerCase());
  const cleanEmails = [...emails].filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !/(example|sentry|wixpress|domain)\./.test(e));
  const entities = new Set();
  for (const re of [ENTITY_RE, OPERATED_RE]) for (const m of text.matchAll(re)) entities.add(m[1].replace(/\s+/g, ' ').replace(/^(the|by)\s+/i, '').trim());
  const platforms = AFFILIATE_PLATFORMS.filter(([re]) => re.test(html)).map(([, n]) => n);
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
  return { links, text: text.slice(0, 60000), emails: cleanEmails, entities: [...entities], platforms, title, shopify: /cdn\.shopify\.com/.test(html) };
}

async function defaultFetchText(url, { timeoutMs = 12000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return { url: res.url || url, text: text.slice(0, 2_000_000) };
  } finally { clearTimeout(t); }
}

async function defaultFetchJson(url) {
  const r = await defaultFetchText(url);
  return JSON.parse(r.text);
}

// Which brand websites to research, from the case and (optionally) the creator's ledger.
export function seedDomains({ caseData, ledgerSummary } = {}) {
  const seeds = new Map();
  const add = (domain, name, why) => {
    if (!domain) return;
    domain = domain.replace(/^www\./, '').toLowerCase();
    if (SKIP_HOSTS.test(domain) || MARKETPLACES.test(domain)) return;
    const s = seeds.get(domain) || { domain, name: name || domain.split('.')[0], why: [] };
    s.why.push(why);
    seeds.set(domain, s);
  };
  if (caseData?.brand?.domain) add(caseData.brand.domain, caseData.brand.name, 'brand on this case');
  for (const l of caseData?.money?.links || []) if (l.kind === 'affiliate' || l.kind === 'external') add(l.host, '', `${l.kind} link in post`);
  for (const s of ledgerSummary?.sponsors || []) if (s.domain) add(s.domain, s.name, `sponsor ledger (${s.score >= 3 ? 'strong' : s.score === 2 ? 'likely' : 'possible'})`);
  return [...seeds.values()];
}

// Who the creator is: handle plus display name, used to spot their own site and personal links.
export function creatorNames({ caseData, ledger } = {}) {
  const c = caseData || {};
  const og = c.capture?.meta?.ogTitle || '';
  const display = og.match(/^(.+?)\s*\(@[A-Za-z0-9_.]+\)/)?.[1] || '';
  return [c.creator, c.capture?.platform?.author, ledger?.handle, display].filter(Boolean).map((x) => String(x).replace(/^@/, ''));
}

const STOREFRONT = /^(ShopMy|LTK \(rewardStyle\)|Amazon Influencer storefront)$/;
// Pages to read for sponsor links: link-in-bio hubs, creator storefronts (ShopMy, LTK, Amazon)
// and the creator's own website.
export function hubUrls({ caseData, ledger } = {}) {
  const tokens = creatorTokens(creatorNames({ caseData, ledger }));
  const all = [
    ...(caseData?.money?.links || []),
    ...analyzeLinks((ledger?.bio?.links || []).map((href) => ({ href })))
  ];
  const hrefs = [];
  for (const l of all) {
    const href = l.unwrapped || l.href;
    const own = tokens.some((t) => l.host.replace(/[^a-z0-9]/g, '').includes(t));
    if (l.kind === 'link-in-bio' || STOREFRONT.test(l.network || '') || own) hrefs.push(own ? new URL(href).origin + "/" : href);
  }
  return [...new Set(hrefs)].slice(0, 5);
}

const LINK_PAGE = /(link|code|discount|favorite|favourite|shop|resource|partner|brand|affiliat|recommend|swap|essentials)/i;
async function readHub(url, { fetchText, fetchRendered, tokens, log }) {
  let r = await fetchText(url);
  let p = parsePage(r.text, r.url);
  const host = hostOf(r.url);
  const external = (pp) => [...new Map(pp.links.filter((l) => /^https?:/.test(l.href) && !hostOf(l.href).endsWith(host) && !/(^|\.)(instagram|facebook|threads)\.(com|net)$/.test(hostOf(l.href))).map((l) => [l.href, l])).values()];
  // Script-built pages (ShopMy, many site builders) have almost no links in their HTML; render them.
  if (external(p).length < 5 && fetchRendered) {
    try { log(`Rendering ${host} (page builds its links with scripts)…`); const rr = await fetchRendered(url); const rp = parsePage(rr.text, rr.url); p = { ...rp, links: [...p.links, ...rp.links] }; } catch (e) { log(`Could not render ${host}: ${e.message}`); }
  }
  const pages = [{ url: r.url, links: external(p) }];
  // The creator's own site: also read its "links & codes"-type pages.
  if (tokens.some((t) => host.replace(/[^a-z0-9]/g, '').includes(t))) {
    const sub = [...new Set(p.links.map((l) => l.href.split('#')[0]).filter((h) => hostOf(h) === host && LINK_PAGE.test(new URL(h).pathname)))].slice(0, 4);
    for (const u of sub) {
      try {
        let rr = await fetchText(u); let pp = parsePage(rr.text, rr.url);
        if (external(pp).length < 5 && fetchRendered) { const r2 = await fetchRendered(u); const p2 = parsePage(r2.text, r2.url); pp = { ...p2, links: [...pp.links, ...p2.links] }; }
        pages.push({ url: rr.url, links: external(pp) });
      } catch { /* skip */ }
    }
  }
  return pages;
}

// Handle-only sponsors (e.g. "Paid partnership with cardioclear") get a guessed domain,
// accepted only if the site's title or text names the brand.
export function domainGuesses(handle) {
  const h = handle.toLowerCase().replace(/^@/, '').replace(/[._](official|us|usa|hq|shop|store)$/, '').replace(/[._]/g, '');
  return h.length >= 3 ? [`${h}.com`, `shop${h}.com`, `get${h}.com`, `${h}.co`] : [];
}

async function researchSite(seed, { fetchText, fetchRendered = null, maxPages = 8, log }) {
  const out = { ...seed, pages: [], emails: [], entities: [], platforms: [], siteClaims: [], shopify: false, error: '' };
  let home;
  try { home = await fetchText(`https://${seed.domain}/`); } catch (e) { out.error = `Could not load ${seed.domain}: ${e.message}`; return out; }
  const first = parsePage(home.text, home.url);
  if (seed.mustMention && !new RegExp(seed.mustMention, 'i').test(first.title + ' ' + first.text.slice(0, 5000))) { out.error = 'Guessed site does not mention the brand'; out.rejected = true; return out; }
  const pages = [{ url: home.url, ...first }];
  const host = hostOf(home.url);
  const candidates = [...new Map(first.links.filter((l) => hostOf(l.href) === host && PAGE_HINT.test(l.href + ' ' + l.text)).map((l) => [l.href.split('#')[0], l])).values()];
  for (const path of ['/pages/contact', '/contact', '/pages/affiliates', '/pages/ambassador', '/policies/terms-of-service', '/pages/about-us']) {
    const u = `https://${host}${path}`;
    if (!candidates.some((c) => c.href === u)) candidates.push({ href: u, text: '' });
  }
  for (const c of candidates.slice(0, maxPages)) {
    try { const r = await fetchText(c.href); pages.push({ url: r.url, ...parsePage(r.text, r.url) }); } catch { /* missing page */ }
  }
  // Some sites (e.g. drinklmnt.com) only show their email once scripts run: render the contact/privacy page.
  if (fetchRendered && !pages.some((p) => p.emails.length)) {
    const targets = pages.filter((p) => /contact|privacy/i.test(p.url)).map((p) => p.url).slice(0, 2);
    for (const u of targets) { try { const r = await fetchRendered(u); pages.push({ url: r.url, ...parsePage(r.text, r.url) }); } catch { /* skip */ } }
  }
  log?.(`${seed.domain}: read ${pages.length} page(s)`);
  const emails = new Map(), entities = new Map(), platforms = new Map(), claims = new Map();
  for (const p of pages) {
    out.pages.push({ url: p.url, title: p.title });
    out.shopify ||= p.shopify;
    for (const e of p.emails) if (!emails.has(e)) emails.set(e, { email: e, kind: emailKind(e), source: p.url, ownDomain: e.endsWith('@' + host) || e.endsWith('.' + host) });
    for (const n of p.entities) if (!entities.has(n)) entities.set(n, { name: n, source: p.url });
    for (const n of p.platforms) if (!platforms.has(n)) platforms.set(n, { platform: n, source: p.url });
    const affiliatePage = /affiliat|ambassador|influencer|creator|partner/i.test(p.url) ? p.url : '';
    if (affiliatePage && !platforms.has('program page')) platforms.set('program page', { platform: 'Affiliate/ambassador program page', source: affiliatePage });
    for (const m of analyzeClaims(p.text).matches) {
      const k = m.kbId + m.quote.slice(0, 60);
      if (!claims.has(k)) claims.set(k, { kbId: m.kbId, quote: m.quote, suggestedVerdict: m.suggestedVerdict, source: p.url });
    }
  }
  out.emails = [...emails.values()].sort((a, b) => ['partnerships', 'legal', 'general', 'other'].indexOf(a.kind) - ['partnerships', 'legal', 'general', 'other'].indexOf(b.kind));
  out.entities = [...entities.values()];
  out.platforms = [...platforms.values()];
  out.siteClaims = [...claims.values()].slice(0, 15);
  return out;
}

async function openFdaRecalls(names, { fetchJson }) {
  const results = [];
  for (const kind of ['food', 'drug']) {
    for (const name of names) {
      const q = `recalling_firm:"${name.replace(/"/g, '')}"`;
      const url = `https://api.fda.gov/${kind}/enforcement.json?search=${encodeURIComponent(q)}&limit=10`;
      try {
        const j = await fetchJson(url);
        for (const r of j.results || []) results.push({ kind, firm: r.recalling_firm, date: String(r.recall_initiation_date || '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'), classification: r.classification, reason: (r.reason_for_recall || '').slice(0, 300), product: (r.product_description || '').slice(0, 200), status: r.status, source: url });
      } catch { /* 404 = no matches */ }
    }
  }
  return results;
}

async function dsldLookup(brand, { fetchJson }) {
  const base = 'https://api.ods.od.nih.gov/dsld/v9';
  try {
    const j = await fetchJson(`${base}/search-filter?q=${encodeURIComponent(brand)}&size=25`);
    const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const hits = (j.hits || []).filter((h) => norm(h._source?.brandName).includes(norm(brand)) || norm(brand).includes(norm(h._source?.brandName)));
    const products = hits.slice(0, 10).map((h) => ({ id: h._id, name: h._source.fullName, brand: h._source.brandName, offMarket: !!h._source.offMarket, url: `https://dsld.od.nih.gov/label/${h._id}` }));
    const contacts = [];
    for (const p of products.slice(0, 2)) {
      try {
        const label = await fetchJson(`${base}/label/${p.id}`);
        for (const c of label.contacts || []) {
          const d = c.contactDetails || {};
          contacts.push({ role: (c.types || []).join(', ') || 'contact', name: d.name || '', place: [d.city, d.state, d.country].filter(Boolean).join(', '), web: d.webAddress || '', text: (c.text || '').slice(0, 200), source: p.url });
        }
        const disease = (label.statements || []).filter((s) => /disease|cure|treat|prevent/i.test(s.notes || '')).map((s) => s.notes.slice(0, 200));
        if (disease.length) p.labelStatements = disease;
      } catch {}
    }
    return { products, contacts: [...new Map(contacts.map((c) => [c.name + c.role, c])).values()] };
  } catch (e) { return { products: [], contacts: [], error: e.message }; }
}

export function manualLinks(name) {
  const q = encodeURIComponent(name);
  return [
    { label: 'FDA warning letters mentioning this brand', url: `https://www.fda.gov/inspections-compliance-enforcement-and-criminal-investigations/compliance-actions-and-activities/warning-letters?search_api_fulltext=${q}` },
    { label: 'FTC cases and press releases', url: `https://www.ftc.gov/search?search_api_fulltext=${q}` },
    { label: 'Business registrations (OpenCorporates)', url: `https://opencorporates.com/companies?q=${q}` },
    { label: 'Better Business Bureau', url: `https://www.bbb.org/search?find_text=${q}` }
  ];
}

export async function investigate({ caseData = null, ledger = null, ledgerSummary = null, fetchText = defaultFetchText, fetchJson = defaultFetchJson, fetchRendered = null, maxBrands = 12, onProgress = () => {} } = {}) {
  const log = (m) => onProgress(m);
  const dossier = { ranAt: new Date().toISOString(), hubs: [], brands: [], sponsorLinks: [], notes: [] };
  const names = creatorNames({ caseData, ledger });
  const tokens = creatorTokens(names);

  // 1. Link-in-bio pages, creator storefronts and the creator's own site.
  const hubLinks = [];
  const queue = hubUrls({ caseData, ledger });
  const readHosts = new Set();
  const isOwn = (h) => tokens.some((t) => hostOf(h).replace(/[^a-z0-9]/g, '').includes(t));
  const isStore = (h) => /(^|\.)(shopmy\.us|shopltk\.com|liketoknow\.it)$/.test(hostOf(h));
  for (let i = 0; i < queue.length && i < 6; i++) {
    const url = queue[i];
    if (readHosts.has(hostOf(url))) continue;
    readHosts.add(hostOf(url));
    try {
      log(`Reading ${hostOf(url)}…`);
      for (const pg of await readHub(url, { fetchText, fetchRendered, tokens, log })) {
        dossier.hubs.push(pg);
        hubLinks.push(...pg.links.map((l) => ({ href: l.href, text: l.text || '', source: pg.url })));
        // A link-in-bio page usually points on to the creator's own site and storefronts: read those too.
        for (const l of pg.links) if ((isOwn(l.href) || isStore(l.href)) && !readHosts.has(hostOf(l.href)) && !queue.some((q) => hostOf(q) === hostOf(l.href))) queue.push(isOwn(l.href) ? new URL(l.href).origin + '/' : l.href);
      }
    } catch (e) { dossier.notes.push(`${url} could not be read (${e.message}).`); }
  }
  // Short links (bit.ly etc.) hide the brand: follow the redirect once.
  for (const l of hubLinks.filter((x) => /(^|\.)(bit\.ly|tinyurl\.com|lddy\.no|glnk\.io|rebrand\.ly|ow\.ly|cutt\.ly|tidd\.ly|pin\.it|crrnt\.app|rfrl\.co|shrsl\.com|sjv\.io)$/.test(hostOf(x.href))).slice(0, 15)) {
    try { const r = await fetchText(l.href, { timeoutMs: 8000 }); if (r.url && hostOf(r.url) !== hostOf(l.href)) { l.resolved = r.url; } } catch { /* leave as is */ }
  }
  const sourceOf = new Map(hubLinks.map((l) => [l.href, l]));
  const hubAnalyzed = analyzeLinks(hubLinks, { creator: names }).map((l) => {
    const src = sourceOf.get(l.href) || {};
    if (src.resolved) { l.resolvedTo = src.resolved; l.host = hostOf(src.resolved); }
    // Hubs often print the code next to the link: "BRAND | JANEDOE for 15% off".
    if (!l.code && src.text) { const c = findDiscountCodes(src.text.replace(/\|/g, ' ') + ' ')[0] || findDiscountCodes('code ' + (src.text.match(/\b([A-Z][A-Z0-9]{2,24})\s+(?:for|=)\s+\d{1,2}\s*%/)?.[1] || '') + ' off')[0]; if (c) l.code = c.code.toUpperCase(); }
    return { ...l, label: src.text || '', source: src.source || '' };
  });
  const STORE_HOSTS = /(^|\.)(shopmy\.us|shopltk\.com|liketoknow\.it|amazon\.com|fullscript\.com|thrivecart\.com)$/;
  dossier.sponsorLinks = hubAnalyzed.filter((l) => l.kind !== 'link-in-bio' && !SKIP_HOSTS.test(l.host) && !isOwn(l.href)).map((l) => ({
    host: l.host, href: l.href, resolvedTo: l.resolvedTo || '', network: l.network || l.params.find((p) => !p.param.startsWith('utm_') || p.label === 'creator campaign')?.label || '',
    code: l.code || '', label: (l.label || '').slice(0, 80), tracked: l.kind === 'affiliate' || !!l.code, health: isHealthish(l.host + ' ' + (() => { try { return new URL(l.resolvedTo || l.href).pathname; } catch { return ''; } })() + ' ' + (l.label || '')), source: l.source
  })).sort((a, b) => (b.health - a.health) || (b.tracked - a.tracked));

  // 2. Brand websites.
  const STORE_HOSTS_SEED = /(^|\.)(shopmy\.us|shopltk\.com|liketoknow\.it|fullscript\.com|thrivecart\.com)$/;
  const seeds = seedDomains({ caseData, ledgerSummary }).filter((sd) => !STORE_HOSTS_SEED.test(sd.domain) && !tokens.some((t) => sd.domain.replace(/[^a-z0-9]/g, '').includes(t)));
  for (const l of dossier.sponsorLinks) {
    const d = l.host.replace(/^www\./, '');
    if (SKIP_HOSTS.test(d) || MARKETPLACES.test(d) || STORE_HOSTS.test(d) || seeds.some((s) => s.domain === d)) continue;
    if (/(^|\.)(bit\.ly|tinyurl\.com|lddy\.no|glnk\.io|rebrand\.ly|ow\.ly|cutt\.ly|tidd\.ly|pin\.it|crrnt\.app|rfrl\.co|shrsl\.com|sjv\.io|shareasale\.com)$/.test(d)) continue; // unresolved redirect
    if (tokens.some((t) => d.replace(/[^a-z0-9]/g, '').includes(t))) continue; // the creator's own site
    seeds.push({ domain: d, name: d.split('.')[0], why: [`creator's links page${l.code ? ` (code ${l.code})` : l.tracked ? ' (tracked link)' : ''}`], health: l.health, tracked: l.tracked });
  }
  // Health products first: that is where claims carry risk.
  seeds.sort((a, b) => (!!b.health - !!a.health) || (!!b.tracked - !!a.tracked));
  // Handle-only sponsors: try likely domains.
  // Recordings: @tags read on screen or heard, which may be sponsors.
  const recTags = caseData?.capture?.platform?.name === 'recording' ? (caseData.capture.platform.collaborators || []).slice(0, 5) : [];
  const handles = [caseData?.capture?.platform?.paidPartnership?.partner, ...(ledgerSummary?.sponsors || []).filter((s) => !s.domain && s.score >= 2).map((s) => s.name), ...recTags].filter((h) => h && !tokens.some((t) => h.toLowerCase().replace(/[^a-z0-9]/g, '').includes(t)));
  for (const h of [...new Set(handles)]) {
    if (seeds.some((s) => s.name.toLowerCase().replace(/[^a-z0-9]/g, '') === h.toLowerCase().replace(/[^a-z0-9]/g, ''))) continue;
    for (const d of domainGuesses(h)) seeds.push({ domain: d, name: h, why: [`guessed from @${h}`], guessed: true, mustMention: h.replace(/[._]/g, '[ ._-]?') });
  }
  const done = new Set();
  for (const seed of seeds.slice(0, maxBrands)) {
    if (seed.guessed && done.has(seed.name)) continue;
    log(`Researching ${seed.domain}…`);
    const site = await researchSite(seed, { fetchText, fetchRendered, log });
    if (site.rejected || (seed.guessed && site.error)) continue;
    done.add(seed.name);
    const names = [...new Set([site.name, ...site.entities.map((e) => e.name.replace(/,?\s*(LLC|L\.L\.C\.|Inc\.?|Corp\.?|Corporation|Ltd\.?|Co\.|Company|PBC|LP)$/i, ''))])].filter((n) => n && n.length > 2).slice(0, 3);
    log(`Checking FDA recalls and supplement labels for ${site.name}…`);
    site.recalls = await openFdaRecalls(names, { fetchJson });
    site.dsld = await dsldLookup(site.name, { fetchJson });
    site.manual = manualLinks(site.entities[0]?.name || site.name);
    dossier.brands.push(site);
  }
  if (seeds.length > maxBrands) dossier.notes.push(`${seeds.length} brands found; researched the first ${maxBrands} (health products first). All links are listed under Sponsor links.`);
  if (!dossier.brands.length) dossier.notes.push('No brand website was found. Flag the creator\'s profile or link-in-bio page, or type the brand\'s website on the case.');
  log('Done.');
  return dossier;
}

// Fill in the case from the dossier where the person hasn't already.
export function applyDossier(c, dossier) {
  c.dossier = dossier;
  const primary = dossier.brands.find((b) => b.domain === (c.brand.domain || '').replace(/^www\./, '')) || dossier.brands[0];
  if (!primary) return c;
  if (!c.brand.domain) c.brand.domain = primary.domain;
  if (!c.brand.name) c.brand.name = primary.entities[0]?.name || primary.name;
  if (!c.brand.contactEmail) {
    const best = primary.emails.find((e) => e.kind === 'partnerships' && e.ownDomain) || primary.emails.find((e) => e.kind === 'legal' && e.ownDomain) || primary.emails.find((e) => e.ownDomain);
    if (best) { c.brand.contactEmail = best.email; c.brand.contactSource = best.source; c.brand.contactVerified = true; }
  }
  c.log.push({ at: new Date().toISOString(), event: `sponsor research: ${dossier.brands.length} brand(s), ${dossier.brands.reduce((n, b) => n + b.emails.length, 0)} contact(s)` });
  return c;
}
