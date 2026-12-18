import test from 'node:test';
import assert from 'node:assert/strict';
import { addObservation, summarizeLedger } from '../src/lib/ledger.js';
import { buildCaseFromRecording, timeForQuote } from '../src/lib/case.js';

test('ledger ranks paid partnership above tags and reads bio/hub links', () => {
  const ledgers = {};
  const post = (url, data) => addObservation(ledgers, 'WellnessCoach', { kind: 'post', postUrl: url, seenAt: '2026-12-17T00:00:00Z', data: { paidPartnership: false, partner: '', mentions: [], codes: [], links: [], collaborators: [], postedAt: '', caption: '', ...data } });
  post('https://www.instagram.com/p/A/', { paidPartnership: true, partner: 'cardioclear', codes: ['HEART20'] });
  post('https://www.instagram.com/p/B/', { paidPartnership: true, partner: 'cardioclear' });
  post('https://www.instagram.com/p/C/', { mentions: ['randomcafe'] });
  post('https://www.instagram.com/p/C/', { mentions: ['otherbrand'] }); // same post seen again merges
  addObservation(ledgers, 'wellnesscoach', { kind: 'bio', seenAt: 'x', data: { links: ['https://l.instagram.com/?u=https%3A%2F%2Flinktr.ee%2Fwc', 'https://l.instagram.com/?u=https%3A%2F%2Fteabrand.com%2F%3Fref%3Dwc'], bio: '' } });
  addObservation(ledgers, 'wellnesscoach', { kind: 'hub', seenAt: 'x', data: { url: 'https://linktr.ee/wc', links: ['https://shop.supplementco.com/?aff=wc', 'https://www.instagram.com/'] } });
  const L = ledgers.wellnesscoach;
  assert.equal(Object.keys(L.posts).length, 3);
  assert.deepEqual(L.posts['https://www.instagram.com/p/C/'].mentions, ['randomcafe', 'otherbrand']);
  const s = summarizeLedger(L);
  assert.equal(s.sponsors[0].name, 'cardioclear');
  assert.equal(s.sponsors[0].score, 6);
  const names = s.sponsors.map((x) => x.name);
  assert.ok(names.includes('teabrand') && names.includes('supplementco'), names.join(','));
  assert.deepEqual(s.codes, ['HEART20']);
  assert.equal(s.hubLinks[0].network, 'Linktree');
});

test('case from recording keeps timestamps for library matches and marks', async () => {
  const rec = {
    id: 'rec_1', createdAt: '2026-12-17T22:00:00Z', label: 'Instagram tab', durationMs: 60000, sha256: 'a'.repeat(64),
    transcript: { chunks: [
      { start: 0, end: 6, text: 'Hey guys, welcome back.' },
      { start: 6, end: 12, text: 'Honestly statins are poison and you should quit statins.' },
      { start: 12, end: 18, text: 'Use code HEART20 for 20% off.' }
    ] },
    marks: [{ at: 20.5, quote: 'Text overlay: this blend reverses heart disease', frame: 'data:image/jpeg;base64,xx' }]
  };
  assert.equal(timeForQuote(rec.transcript.chunks, 'Honestly statins are poison and you should quit statins.'), 6);
  const c = await buildCaseFromRecording(rec, { creator: '@wellnesscoach', sourceUrl: 'https://www.instagram.com/reel/X/' });
  assert.equal(c.creator, '@wellnesscoach');
  const statin = c.claims.find((x) => x.kbId === 'statins-harmful' && !x.manual);
  assert.equal(statin.at, 6);
  const mark = c.claims.find((x) => x.manual);
  assert.equal(mark.at, 20.5);
  assert.equal(mark.kbId, 'supplement-disease-claim');
  assert.deepEqual(c.money.codes.map((x) => x.code), ['HEART20']);
  assert.equal(c.captureHash, 'a'.repeat(64));
});
