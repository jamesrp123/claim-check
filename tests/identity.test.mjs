import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCase } from '../src/lib/case.js';
import { brandLetter, creatorLetter, isAnonymous, IDENTITY_NOTES, toneCheck } from '../src/lib/letters.js';
import { buildPacketHtml } from '../src/lib/packet.js';
import { instagramCapture } from './fixtures.mjs';

async function confirmedCase() {
  const c = await buildCase(instagramCapture, null);
  c.claims.find((x) => x.kbId === 'statins-harmful').reviewerVerdict = 'misleading';
  c.brand = { name: 'CardioClear', contactEmail: 'p@cardioclear.example.com', contactVerified: true };
  return c;
}
const me = { name: 'Jane Doe', credentials: 'MD', affiliation: 'Example Hospital', email: 'jane@example.com' };

test('drafts are anonymous by default, even when a name is saved', async () => {
  const c = await confirmedCase();
  assert.equal(isAnonymous({}), true);
  assert.equal(isAnonymous(me), true);
  for (const l of [brandLetter(c, me), creatorLetter(c, me)]) {
    assert.doesNotMatch(l.body, /Jane|Doe|MD\b|Example Hospital|jane@|employer|\[your name/);
    assert.deepEqual(toneCheck(l.subject + l.body).issues, []);
  }
  assert.match(brandLetter(c, {}).body, /writing as a member of the public/);
  assert.match(brandLetter(c, { background: 'a parent' }).body, /writing as a parent about/);
  assert.match(creatorLetter(c, { background: 'a nurse' }).body, /I'm a nurse, and I saw your post/);
  assert.doesNotMatch(buildPacketHtml(c, me), /Jane Doe/);
});

test('signing is opt-in, globally or per draft, and needs no credential', async () => {
  const c = await confirmedCase();
  const named = { ...me, identity: 'named' };
  assert.match(brandLetter(c, named).body, /I am Jane Doe, MD, Example Hospital\./);
  assert.match(brandLetter(c, named).body, /employer/);
  assert.match(brandLetter(c, me, { signed: true }).body, /Jane Doe, MD/);
  assert.doesNotMatch(brandLetter(c, named, { signed: false }).body, /Jane/);
  const lay = brandLetter(c, { identity: 'named', name: 'Sam Lee' }).body;
  assert.match(lay, /I am Sam Lee\. I am writing/);
  assert.doesNotMatch(lay, /credential|employer/);
  assert.match(brandLetter(c, { identity: 'named' }).body, /\[your name\]/);
});

test('report tabs that are not anonymous say so', () => {
  assert.match(IDENTITY_NOTES.ag, /not anonymous/);
  assert.match(IDENTITY_NOTES.board, /named, signed/);
  assert.match(IDENTITY_NOTES.ftc, /anonymous/);
});
