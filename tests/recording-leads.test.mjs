import test from 'node:test';
import assert from 'node:assert/strict';
import { extractLeads, leadsToCapture, spokenToText, cleanOcr, frameChanged } from '../src/lib/recording-leads.js';
import { buildCaseFromRecording } from '../src/lib/case.js';
import { hubUrls } from '../src/lib/investigate.js';

const ocr = [
  { t: 0.2, text: 'janedoewellness__\nPaid partnership with vitaboost' },
  { t: 2.2, text: 'Use code JANEDOEWELLNESS at checkout' },
  { t: 3.2, text: 'shopmy . us / janedoewellness\ncampsite.bio/janedoewellness' },
  { t: 4.2, text: '@ ranchcolostrum  @Instagram' },
  { t: 5.2, text: 'Comment LINKS for my codes - Jane RN' },
  { t: 6.0, text: 'We skipped the vitamin K shot' }
];
const transcript = [
  { start: 1, end: 4, text: 'Use my code jane at drink L-M-N-T dot com slash jane.' },
  { start: 4, end: 7, text: 'Everything is linked in my bio.' }
];

test('spoken and OCR normalisation', () => {
  assert.equal(spokenToText('go to drink l m n t dot com slash jane'), 'go to drinklmnt.com/jane');
  assert.match(cleanOcr('shopmy . us / jane and @ vitaboost'), /shopmy\.us\/jane and @vitaboost/);
  assert.equal(frameChanged(null, new Uint8Array(4)), true);
  assert.equal(frameChanged(new Uint8Array([1, 1, 1, 1]), new Uint8Array([1, 1, 1, 2])), false);
});

test('leads from screen text and speech', () => {
  const L = extractLeads({ ocr, transcript, creator: 'janedoewellness__' });
  assert.deepEqual(L.partners.map((p) => p.partner), ['vitaboost']);
  assert.deepEqual(L.codes.map((c) => c.code).sort(), ['JANE', 'JANEDOEWELLNESS']);
  const hrefs = L.urls.map((u) => u.href);
  assert.ok(hrefs.includes('https://shopmy.us/janedoewellness'), hrefs.join(' '));
  assert.ok(hrefs.includes('https://campsite.bio/janedoewellness'));
  assert.ok(hrefs.includes('https://drinklmnt.com/jane'));
  assert.deepEqual(L.handles.map((h) => h.handle), ['ranchcolostrum']); // UI words dropped
  assert.equal(L.dmKeywords[0].keyword, 'LINKS');
  assert.equal(L.credentials[0].credential, 'RN');
  assert.ok(L.linkInBio);
  const shop = L.urls.find((u) => u.host === 'shopmy.us');
  assert.equal(shop.network, 'ShopMy');
  assert.equal(L.urls.find((u) => u.host === 'campsite.bio').kind, 'link-in-bio');
});

test('recording case carries leads into money trail, claims and research hubs', async () => {
  const leads = extractLeads({ ocr, transcript, creator: 'janedoewellness__' });
  const rec = { id: 'rec_x', createdAt: '2026-12-18T00:00:00Z', label: 'tab', durationMs: 7000, sha256: 'b'.repeat(64), transcript: { chunks: transcript }, ocr: { frames: ocr }, leads, marks: [] };
  const c = await buildCaseFromRecording(rec, { creator: 'janedoewellness__' });
  assert.equal(c.capture.platform.paidPartnership.partner, 'vitaboost');
  assert.ok(c.money.codes.some((x) => x.code.toUpperCase() === 'JANEDOEWELLNESS'));
  assert.ok(c.money.links.some((l) => l.host === 'shopmy.us'));
  assert.equal(c.money.disclosure.platformLabel, true);
  const osc = c.claims.find((m) => m.kbId === 'newborn-vitamin-k');
  assert.ok(osc, 'on-screen claim matched');
  assert.equal(osc.at, 6.0);
  const hubs = hubUrls({ caseData: c });
  assert.ok(hubs.some((h) => h.includes('campsite.bio')), hubs.join(' '));
  assert.ok(hubs.some((h) => h.includes('shopmy.us')), hubs.join(' '));
  assert.deepEqual(leadsToCapture(leads).credentials, ['RN']);
});

import { affiliateReport, stateAgReport, boardReport, tinaReport, nadNote, toneCheck, creatorCredentials, affiliateNetworks } from '../src/lib/letters.js';
test('more reporting avenues: drafts are factual and pass the tone check', async () => {
  const leads = extractLeads({ ocr, transcript, creator: 'janedoewellness__' });
  const rec = { id: 'rec_y', createdAt: '2026-12-18T00:00:00Z', label: 'tab', durationMs: 7000, sha256: 'c'.repeat(64), transcript: { chunks: transcript }, ocr: { frames: ocr }, leads, marks: [] };
  const c = await buildCaseFromRecording(rec, { creator: 'janedoewellness__' });
  for (const m of c.claims) m.reviewerVerdict = m.suggestedVerdict || 'false';
  c.dossier = { brands: [{ name: 'vitaboost', domain: 'tryvitaboost.com', entities: [{ name: 'Example Biosciences, Inc.' }], siteClaims: [] }], sponsorLinks: [{ host: 'amazon.com', href: 'https://www.amazon.com/dp/X?tag=jane-20', network: 'Amazon Associates tag', tracked: true, code: '' }] };
  assert.deepEqual(creatorCredentials(c), ['RN']);
  assert.ok(affiliateNetworks(c).some((n) => n.network === 'ShopMy'));
  const drafts = [affiliateReport(c), stateAgReport(c), boardReport(c), tinaReport(c), nadNote(c)];
  assert.equal(drafts[0].applicable, true);
  assert.match(drafts[0].body, /qualifying purchases/);
  assert.equal(drafts[2].applicable, true);
  assert.match(drafts[2].note, /Confirm the license/);
  for (const d of drafts) {
    const t = toneCheck(d.subject + '\n' + d.body);
    assert.equal(t.blocked, false, d.subject);
    assert.ok(!t.issues.some((i) => /illegal|unlawful|fraud/i.test(i.match)), d.subject + ' ' + JSON.stringify(t.issues));
  }
});
