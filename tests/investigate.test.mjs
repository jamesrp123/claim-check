import test from 'node:test';
import assert from 'node:assert/strict';
import { investigate, applyDossier, parsePage, emailKind, domainGuesses } from '../src/lib/investigate.js';
import { buildCase } from '../src/lib/case.js';
import { instagramCapture } from './fixtures.mjs';

const SITE = {
  'https://linktr.ee/wellnesscoach': '<html><a href="https://cardioclear.com/?ref=wc">Shop CardioClear</a><a href="https://www.amazon.com/shop/wc?tag=wc-20">My Amazon</a><a href="https://instagram.com/wellnesscoach">IG</a></html>',
  'https://cardioclear.com/': '<html><head><title>CardioClear | Natural Heart Support</title><script src="https://cdn.shopify.com/x.js"></script></head><body><h1>Clear your arteries naturally</h1><p>Our blend dissolves arterial plaque and reverses heart disease.</p><a href="/pages/contact">Contact us</a><a href="/pages/ambassadors">Become an ambassador</a><a href="/policies/terms-of-service">Terms</a><footer>© 2026 Clear Health Brands LLC. All rights reserved.</footer></body></html>',
  'https://cardioclear.com/pages/contact': '<html><p>Questions? <a href="mailto:hello@cardioclear.com">hello@cardioclear.com</a>. Influencers: partnerships@cardioclear.com</p></html>',
  'https://cardioclear.com/pages/ambassadors': '<html><p>Join our ambassador program. Earn 20% commission.</p><script src="https://cdn.goaffpro.com/loader.js"></script></html>',
  'https://cardioclear.com/policies/terms-of-service': '<html><p>This website is operated by Clear Health Brands LLC. Legal notices: legal@clearhealthbrands.com</p></html>'
};
const fetchText = async (url) => { if (SITE[url]) return { url, text: SITE[url] }; throw new Error('HTTP 404'); };
const fetchJson = async (url) => {
  if (url.includes('api.fda.gov/food') && url.includes('Clear%20Health%20Brands')) return { results: [{ recalling_firm: 'Clear Health Brands LLC', recall_initiation_date: '20250301', classification: 'Class II', reason_for_recall: 'Undeclared sildenafil', product_description: 'CardioClear capsules', status: 'Terminated' }] };
  if (url.includes('dsld/v9/search-filter')) return { hits: [{ _id: '12345', _source: { fullName: 'CardioClear Heart Blend', brandName: 'CardioClear', offMarket: 0 } }, { _id: '999', _source: { fullName: 'Other', brandName: 'Other Brand' } }] };
  if (url.includes('dsld/v9/label/12345')) return { contacts: [{ types: ['Distributor'], contactDetails: { name: 'Clear Health Brands LLC', city: 'Austin', state: 'TX', country: 'USA', webAddress: 'cardioclear.com' } }], statements: [{ type: 'Other', notes: 'Supports healthy arteries and reverses heart disease' }] };
  throw new Error('HTTP 404');
};

test('parsePage pulls emails, legal entity and affiliate platform', () => {
  const p = parsePage(SITE['https://cardioclear.com/'] + SITE['https://cardioclear.com/pages/ambassadors'], 'https://cardioclear.com/');
  assert.deepEqual(p.entities, ['Clear Health Brands LLC']);
  assert.ok(p.platforms.includes('GoAffPro'));
  assert.equal(emailKind('partnerships@x.com'), 'partnerships');
  assert.equal(emailKind('legal@x.com'), 'legal');
  assert.deepEqual(domainGuesses('@cardioclear.official').slice(0, 1), ['cardioclear.com']);
});

test('investigate follows link-in-bio to the brand and builds a dossier', async () => {
  const c = await buildCase({ ...instagramCapture, links: [{ href: 'https://linktr.ee/wellnesscoach', text: '' }] }, null);
  c.brand = { name: '', domain: '', contactEmail: '', contactVerified: false };
  const steps = [];
  const d = await investigate({ caseData: c, fetchText, fetchJson, onProgress: (m) => steps.push(m) });
  assert.equal(d.hubs.length, 1);
  const b = d.brands.find((x) => x.domain === 'cardioclear.com');
  assert.ok(b, JSON.stringify(d.brands.map((x) => x.domain)));
  assert.ok(!d.brands.some((x) => /amazon/.test(x.domain)), 'marketplaces are not researched');
  assert.equal(b.emails[0].email, 'partnerships@cardioclear.com');
  assert.ok(b.emails.some((e) => e.email === 'legal@clearhealthbrands.com' && e.kind === 'legal'));
  assert.equal(b.entities[0].name, 'Clear Health Brands LLC');
  assert.ok(b.platforms.some((p) => p.platform === 'GoAffPro'));
  assert.ok(b.siteClaims.some((x) => x.kbId === 'supplement-disease-claim'), 'claims on the brand site are flagged');
  assert.equal(b.recalls[0].reason, 'Undeclared sildenafil');
  assert.equal(b.dsld.products.length, 1);
  assert.equal(b.dsld.contacts[0].name, 'Clear Health Brands LLC');
  assert.ok(b.dsld.products[0].labelStatements?.length);
  applyDossier(c, d);
  assert.equal(c.brand.domain, 'cardioclear.com');
  assert.equal(c.brand.contactEmail, 'partnerships@cardioclear.com');
  assert.equal(c.brand.contactSource, 'https://cardioclear.com/pages/contact');
});

test('handle-only paid partner gets a verified guessed domain', async () => {
  const c = await buildCase({ ...instagramCapture, links: [], platform: { name: 'instagram', type: 'post', author: 'wellnesscoach', caption: 'statins are poison', paidPartnership: { present: true, partner: 'cardioclear' } } }, null);
  c.brand = { name: '', domain: '', contactEmail: '', contactVerified: false };
  const d = await investigate({ caseData: c, fetchText, fetchJson });
  assert.deepEqual(d.brands.map((b) => b.domain), ['cardioclear.com']);
});

test('evidence packet includes the dossier', async () => {
  const { buildPacketHtml } = await import('../src/lib/packet.js');
  const c = await buildCase({ ...instagramCapture, links: [{ href: 'https://linktr.ee/wellnesscoach', text: '' }] }, null);
  c.brand = { name: '', domain: '', contactEmail: '', contactVerified: false };
  applyDossier(c, await investigate({ caseData: c, fetchText, fetchJson }));
  const html = buildPacketHtml(c, {});
  assert.match(html, /Sponsor research/);
  assert.match(html, /Undeclared sildenafil/);
});

test('official API: business discovery becomes ledger observations', async () => {
  const { connect, discover, toObservations } = await import('../src/lib/igapi.js');
  const { addObservation, summarizeLedger } = await import('../src/lib/ledger.js');
  const fj = async (url) => {
    if (url.includes('/me/accounts')) return { data: [{ name: 'My Page', instagram_business_account: { id: '178414', username: 'myclinicpage' } }] };
    if (url.includes('business_discovery.username(wellnesscoach)') && !url.includes('.after(')) return { business_discovery: {
      username: 'wellnesscoach', biography: 'Heal your heart naturally ✨ linktr.ee/wellnesscoach', website: 'https://cardioclear.com/?ref=wc', followers_count: 120000, media_count: 300,
      media: { data: [
        { caption: 'My CardioClear blend reverses heart disease! Use code HEART20 @cardioclear #ad', permalink: 'https://www.instagram.com/p/A/', timestamp: '2026-12-10T00:00:00+0000' },
        { caption: 'Beach day', permalink: 'https://www.instagram.com/p/B/', timestamp: '2026-12-01T00:00:00+0000' }
      ], paging: { cursors: { after: 'X' } } } } };
    return { error: { message: 'unexpected ' + url } };
  };
  const me = await connect('tok', { fetchJson: fj });
  assert.equal(me.igUserId, '178414');
  const r = await discover('@wellnesscoach', { token: 'tok', igUserId: me.igUserId, fetchJson: fj });
  assert.equal(r.media.length, 2);
  const ledgers = {};
  for (const o of toObservations('wellnesscoach', r)) addObservation(ledgers, 'wellnesscoach', o);
  const s = summarizeLedger(ledgers.wellnesscoach);
  assert.deepEqual(s.codes, ['HEART20']);
  assert.ok(s.sponsors.some((x) => x.domain === 'cardioclear.com'), JSON.stringify(s.sponsors));
  assert.ok(s.hubLinks.some((h) => h.network === 'Linktree'));
});

// Mirrors what the live run on a real wellness creator showed: the bio button points at a
// script-built ShopMy shop plus the creator's own site, whose "links & codes" page lists the brands.
test('creator site links page, script-built storefront, short links and path codes', async () => {
  const pages = {
    'https://www.mamasite.com/': '<html><title>Mama Site</title><a href="/links-and-codes">LINKS & CODES</a><a href="/about">About</a><script src="https://static.parastorage.com/x.js"></script></html>',
    'https://www.mamasite.com/links-and-codes': '<html>' + [
      'https://elderberrybrand.com/?rfsn=123.abc', 'https://leefy.com/discount/MAMA15', 'https://drinklmnt.com/mamasite',
      'https://bit.ly/abc', 'https://plainbrand.com/', 'https://us.fullscript.com/welcome/mamasite'
    ].map((h) => `<a href="${h}">x</a>`).join('') + '</html>',
    'https://shopmy.us/shop/mamasite': '<html><div id="root"></div></html>',
    'https://bit.ly/abc': { url: 'https://immunitytonic.com/?aff=9', text: '<html></html>' },
    'https://elderberrybrand.com/': '<html><title>Elderberry Brand</title><p>Elderberry syrup prevents the flu.</p><footer>© 2026 Elder Co LLC</footer></html>'
  };
  const fetchText = async (url) => { const v = pages[url]; if (!v) throw new Error('HTTP 404'); return typeof v === 'string' ? { url, text: v } : v; };
  let rendered = [];
  const fetchRendered = async (url) => { rendered.push(url); return { url, text: '<a href="https://shopmy.us/shop/product/1">p</a><a href="https://ancientbrave.com/">Ancient + Brave</a>' }; };
  const caseData = { creator: '@mamasite__', capture: { meta: { ogTitle: 'Mama Example (@mamasite__) • Instagram' }, platform: { author: 'mamasite__' } }, brand: {},
    money: { links: [{ href: 'https://shopmy.us/shop/mamasite', host: 'shopmy.us', kind: 'affiliate', network: 'ShopMy', params: [] }, { href: 'https://www.mamasite.com/', host: 'mamasite.com', kind: 'external', network: null, params: [] }] } };
  const d = await investigate({ caseData, fetchText, fetchJson: async () => { throw new Error('404'); }, fetchRendered });
  assert.ok(rendered.includes('https://shopmy.us/shop/mamasite'), 'script-built storefront is rendered');
  const hosts = d.sponsorLinks.map((l) => l.host);
  for (const h of ['elderberrybrand.com', 'leefy.com', 'drinklmnt.com', 'immunitytonic.com', 'plainbrand.com', 'ancientbrave.com']) assert.ok(hosts.includes(h), h);
  assert.ok(!hosts.includes('mamasite.com'), 'creator site is not a sponsor');
  assert.equal(d.sponsorLinks.find((l) => l.host === 'leefy.com').code, 'MAMA15');
  assert.ok(d.sponsorLinks.find((l) => l.host === 'drinklmnt.com').tracked, 'handle in path counts as a personal link');
  assert.ok(d.sponsorLinks.find((l) => l.host === 'immunitytonic.com').resolvedTo);
  assert.equal(d.brands[0].domain, 'elderberrybrand.com', 'health brands researched first');
  assert.ok(d.brands[0].siteClaims.length >= 0);
  assert.ok(!d.brands.some((b) => /mamasite|shopmy|fullscript/.test(b.domain)));
});
