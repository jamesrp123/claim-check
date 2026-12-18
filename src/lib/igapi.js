// Official, terms-compliant lookup: Instagram Graph API "Business Discovery".
// Needs the person's own Instagram professional account linked to a Facebook Page and a
// Meta app token (instagram_basic, instagram_manage_insights, pages_read_engagement).
// Works for target accounts that are Business or Creator accounts (most sponsored creators).
// Instagram's "Paid partnership" label is not exposed by the API; captions, bio and website are.
const GRAPH = 'https://graph.facebook.com/v25.0';

async function getJson(url, fetchJson) {
  const j = await fetchJson(url);
  if (j?.error) throw new Error(j.error.message || 'Graph API error');
  return j;
}

const defaultFetchJson = async (url) => (await fetch(url, { credentials: 'omit' })).json();

// Find the person's IG professional account id from their token.
export async function connect(token, { fetchJson = defaultFetchJson } = {}) {
  const j = await getJson(`${GRAPH}/me/accounts?fields=name,instagram_business_account{id,username}&access_token=${encodeURIComponent(token)}`, fetchJson);
  const page = (j.data || []).find((p) => p.instagram_business_account);
  if (!page) throw new Error('No Instagram professional account is linked to a Facebook Page on this token.');
  return { igUserId: page.instagram_business_account.id, username: page.instagram_business_account.username, page: page.name };
}

export async function discover(handle, { token, igUserId, maxPosts = 50, fetchJson = defaultFetchJson } = {}) {
  handle = handle.replace(/^@/, '');
  const mediaFields = 'caption,permalink,timestamp,media_type,like_count,comments_count';
  const userFields = `username,name,biography,website,followers_count,media_count`;
  let after = '';
  const media = [];
  let profile = null;
  for (let page = 0; page < 4 && media.length < maxPosts; page++) {
    const edge = `media${after ? `.after(${after})` : ''}.limit(25){${mediaFields}}`;
    const url = `${GRAPH}/${igUserId}?fields=business_discovery.username(${encodeURIComponent(handle)}){${userFields},${edge}}&access_token=${encodeURIComponent(token)}`;
    const j = await getJson(url, fetchJson);
    const bd = j.business_discovery;
    if (!bd) throw new Error(`@${handle} was not found, or is not a Business/Creator account.`);
    profile ??= { username: bd.username, name: bd.name, biography: bd.biography || '', website: bd.website || '', followers: bd.followers_count, mediaCount: bd.media_count };
    media.push(...(bd.media?.data || []));
    after = bd.media?.paging?.cursors?.after;
    if (!after || !bd.media?.paging?.next) break;
  }
  return { profile, media: media.slice(0, maxPosts) };
}

const CODE_RE = /\b(?:use|with|enter)?\s*(?:my\s+)?(?:code|promo(?:\s*code)?|coupon)\s*[:\-"“]?\s*([A-Z0-9][A-Z0-9_-]{2,24})\b/gi;
const DISCLOSURE_RE = /(#ad\b|#sponsored\b|#paidpartnership\b|\bpaid partnership\b|\bsponsored by\b|\b#?[a-z]+partner\b|\b#?[a-z]+ambassador\b|\bgifted\b)/i;

// Convert API results into the same ledger observations the on-screen modes produce.
export function toObservations(handle, { profile, media }) {
  const now = new Date().toISOString();
  const obs = [];
  const bioLinks = [];
  if (profile?.website) bioLinks.push(profile.website);
  for (const m of (profile?.biography || '').matchAll(/https?:\/\/\S+|\b[a-z0-9-]+\.(?:com|co|ee|ai|store|bio|shop|net|org)\/?\S*/gi)) bioLinks.push(/^https?:/.test(m[0]) ? m[0] : 'https://' + m[0]);
  obs.push({ kind: 'bio', seenAt: now, data: { links: [...new Set(bioLinks)], bio: profile?.biography || '' }, via: 'api' });
  for (const p of media) {
    const caption = p.caption || '';
    const mentions = [...new Set([...caption.matchAll(/(^|[\s(])@([A-Za-z0-9_.]{2,30})/g)].map((x) => x[2].replace(/\.$/, '')))].filter((x) => x.toLowerCase() !== handle.toLowerCase());
    const codes = [...new Set([...caption.matchAll(CODE_RE)].map((x) => x[1].toUpperCase()))].filter((c) => !/^(THE|AND|FOR|YOUR|MY|OFF|LINK|BIO|HERE|IN)$/.test(c));
    const disclosed = DISCLOSURE_RE.test(caption);
    obs.push({ kind: 'post', postUrl: p.permalink, seenAt: now, via: 'api', data: {
      paidPartnership: false, partner: '', captionDisclosure: disclosed, mentions, codes, links: [], collaborators: [], postedAt: p.timestamp || '', caption: caption.slice(0, 600) } });
  }
  return obs;
}
