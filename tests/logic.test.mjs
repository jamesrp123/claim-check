import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeClaims } from '../src/lib/claims.js';
import { analyzeMoney, findDiscountCodes } from '../src/lib/money.js';
import { buildCase, guessCreator } from '../src/lib/case.js';
import { brandLetter, ftcReport, fdaReport, toneCheck, confirmedClaims, mailtoHref } from '../src/lib/letters.js';
import { buildPacketHtml } from '../src/lib/packet.js';
import { CLAIMS_KB } from '../src/lib/claims-kb.js';
import { instagramCapture, cleanCapture } from './fixtures.mjs';

test('claim library finds the expected claims', () => {
  const { matches, signals } = analyzeClaims(instagramCapture.text);
  const ids = new Set(matches.map((m) => m.kbId));
  for (const id of ['statins-harmful', 'ldl-myth', 'supplement-disease-claim', 'detox-cleanse']) assert.ok(ids.has(id), id);
  assert.ok(signals.some((s) => s.id === 'clinically-proven'));
  assert.ok(signals.some((s) => s.id === 'doctors-hide'));
  assert.ok(matches.every((m) => m.reviewerVerdict === null), 'nothing is auto-confirmed');
});

test('no false hits on neutral clinical text', () => {
  const { matches } = analyzeClaims('Talk to your doctor about your LDL target. Statins lower cardiovascular events in trials. Vaccines are safe and do not cause autism according to large studies. Ivermectin did not improve COVID outcomes in TOGETHER.');
  assert.deepEqual(matches.map((m) => m.kbId), []);
});

test('every KB entry has sources with https URLs', () => {
  for (const k of CLAIMS_KB) {
    assert.ok(k.sources.length, k.id);
    for (const s of k.sources) assert.match(s.url, /^https:\/\//, k.id);
  }
});

test('money trail: code, unwrapped affiliate link, weak disclosure', () => {
  const m = analyzeMoney(instagramCapture);
  assert.deepEqual(m.codes.map((c) => c.code), ['HEART20']);
  const aff = m.links.find((l) => l.unwrapped);
  assert.equal(aff.host, 'cardioclear.example.com');
  assert.equal(aff.kind, 'affiliate');
  assert.ok(m.links.some((l) => l.network === 'Linktree'));
  assert.equal(m.disclosure.status, 'weak');
  assert.equal(m.brands[0].domain, 'cardioclear.example.com');
});

test('disclosure found when #ad present', () => {
  assert.equal(analyzeMoney(cleanCapture).disclosure.status, 'disclosed');
});

test('discount code variants', () => {
  assert.deepEqual(findDiscountCodes('Use code: SAVE15 now').map((c) => c.code), ['SAVE15']);
  assert.deepEqual(findDiscountCodes('GLOW for 15% off').map((c) => c.code), ['GLOW']);
  assert.deepEqual(findDiscountCodes('link in bio for more'), []);
});

test('creator guess', () => {
  assert.equal(guessCreator(instagramCapture), '@wellnesscoach');
  assert.equal(guessCreator({ url: 'https://www.tiktok.com/@cardiodoc/video/1', title: 'x', meta: {} }), '@cardiodoc');
});

test('letters only include reviewer-confirmed claims and pass tone check', async () => {
  const c = await buildCase(instagramCapture, null);
  assert.equal(confirmedClaims(c).length, 0);
  c.claims.find((x) => x.kbId === 'statins-harmful').reviewerVerdict = 'misleading';
  c.claims.find((x) => x.kbId === 'supplement-disease-claim').reviewerVerdict = 'misleading';
  c.claims.find((x) => x.kbId === 'ldl-myth').reviewerVerdict = 'ok';
  c.brand = { name: 'CardioClear', domain: 'cardioclear.example.com', contactEmail: 'partners@cardioclear.example.com', contactVerified: true };
  const settings = { name: 'Jane Doe', credentials: 'MD' };
  const l = brandLetter(c, settings);
  assert.match(l.body, /statins are poison/);
  assert.doesNotMatch(l.body, /cholesterol myth/i, 'claims marked "ok" are excluded');
  assert.match(l.body, /#sp/);
  assert.match(l.body, /HEART20/);
  assert.match(l.body, /uspreventiveservicestaskforce/);
  const tone = toneCheck(l.subject + l.body);
  assert.deepEqual(tone.issues, [], 'default template has no tone issues');
  assert.equal(fdaReport(c).applicable, true);
  assert.match(ftcReport(c).body, /weak/);
  assert.match(mailtoHref(l), /^mailto:partners%40cardioclear/);
  assert.match(buildPacketHtml(c, settings), /Evidence packet/);
  assert.equal(c.captureHash.length, 64);
});

test('tone guard blocks threats and flags accusations', () => {
  assert.equal(toneCheck('If you keep sponsoring her we will expose you.').blocked, true);
  assert.equal(toneCheck('Drop this creator or else.').blocked, true);
  assert.equal(toneCheck('so your company must be unethical too').blocked, true);
  assert.equal(toneCheck('We will tell all our followers to boycott you').blocked, true);
  const w = toneCheck('This is fraudulent and illegal.');
  assert.equal(w.blocked, false);
  assert.ok(w.issues.length >= 1);
});

test('instagram: paid partnership label counts as disclosure and names the brand', async () => {
  const cap = { ...instagramCapture, selection: '', platform: { name: 'instagram', type: 'post', author: 'wellnesscoach', collaborators: [], caption: 'Statins are poison. Use code HEART20 for 20% off #sp', paidPartnership: { present: true, partner: 'cardioclear' }, postedAt: '2026-12-15T18:04:11.000Z', truncated: false } };
  const c = await buildCase(cap, null);
  assert.equal(c.creator, '@wellnesscoach');
  assert.equal(c.money.disclosure.status, 'disclosed');
  assert.equal(c.money.brands[0].name.toLowerCase(), 'cardioclear');
  assert.deepEqual(c.claims.map((x) => x.kbId), ['statins-harmful'], 'claims come from the caption, not the comments');
});

test('instagram: profile bio links attach to the creator case', async () => {
  const { attachSupplement, findCaseForSupplement, isSupplementalCapture } = await import('../src/lib/case.js');
  const c = await buildCase({ ...cleanCapture, links: [], platform: { name: 'instagram', type: 'post', author: 'detoxqueen', caption: 'detox tea flushes toxins from your liver' } }, null);
  const prof = { url: 'https://www.instagram.com/detoxqueen/', capturedAt: '2026-12-17T22:00:00Z', links: [], platform: { name: 'instagram', type: 'profile', author: 'detoxqueen', bioLinks: [{ href: 'https://l.instagram.com/?u=https%3A%2F%2Fteabrand.com%2F%3Fref%3Ddq', text: '' }, { href: 'https://l.instagram.com/?u=https%3A%2F%2Fteabrand.com%2F%3Fref%3Ddq', text: '' }] } };
  assert.ok(isSupplementalCapture(prof));
  assert.equal(findCaseForSupplement([c], prof), c);
  attachSupplement(c, prof, null);
  assert.equal(c.money.links.length, 1, 'duplicate links collapse');
  assert.equal(c.money.links[0].host, 'teabrand.com');
  assert.equal(c.brand.domain, 'teabrand.com');
});

test('live-run additions: DM code funnel, path codes, vitamin K claim', async () => {
  const { analyzeMoney, analyzeLinks } = await import('../src/lib/money.js');
  const { analyzeClaims } = await import('../src/lib/claims.js');
  const m = analyzeMoney({ text: 'Comment LINKS if you want any of my discount codes when stocking up', links: [], platform: {} });
  assert.equal(m.disclosure.dmKeyword, 'LINKS');
  const l = analyzeLinks([{ href: 'https://leefy.com/discount/JANE15' }, { href: 'https://drinklmnt.com/jane' }, { href: 'https://bit.ly/x' }], { creator: ['janedoewellness__', 'Jane Doe'] });
  assert.equal(l[0].code, 'JANE15');
  assert.equal(l[2].kind, 'short-link');
  assert.deepEqual(analyzeClaims('We declined the vitamin K shot for our baby.').matches.map((x) => x.kbId), ['newborn-vitamin-k']);
  assert.equal(analyzeClaims('Here is why vitamin K is important for newborns').matches.length, 0);
});
