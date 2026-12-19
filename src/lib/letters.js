import { kbEntry } from './claims.js';
import { VERDICT_LABELS } from './claims-kb.js';

export const REPORT_LINKS = {
  ftc: { label: 'FTC: ReportFraud.ftc.gov', url: 'https://reportfraud.ftc.gov/' },
  ftcGuides: { label: "FTC Endorsement Guides: What People Are Asking", url: 'https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking' },
  fdaOnline: { label: 'FDA: Report a problem (supplements are routed to the Safety Reporting Portal)', url: 'https://contact.fda.gov/report-problem' },
  tina: { label: 'Truth in Advertising (TINA.org): Report an Ad', url: 'https://truthinadvertising.org/report-an-ad/' },
  stateAg: { label: 'Find your state attorney general (NAAG)', url: 'https://www.naag.org/find-my-ag/' },
  amazonAssociates: { label: 'Amazon Associates: Contact us (report a policy violation)', url: 'https://affiliate-program.amazon.com/home/contact' },
  nad: { label: 'BBB National Programs: file an advertising challenge (NAD)', url: 'https://bbbprograms.org/programs/advertising/challenge' },
  nursingBoards: { label: 'NCSBN: contact a state board of nursing', url: 'https://www.ncsbn.org/membership/us-members/contact-bon.page' },
  medicalBoards: { label: 'FSMB: contact a state medical or osteopathic board', url: 'https://www.fsmb.org/link/e5880db5fb624b639c1b76714e80510c.aspx' },
  medwatch: { label: 'FDA MedWatch (only if a patient was harmed)', url: 'https://www.fda.gov/safety/medwatch-fda-safety-information-and-adverse-event-reporting-program' },
  wayback: (url) => ({ label: 'Save a public archive copy (Wayback Machine)', url: 'https://web.archive.org/save/' + url })
};

export function platformHelp(host) {
  if (/instagram|facebook|threads/.test(host)) return { label: 'Meta Help Center (then use ••• > Report > False information in the app)', url: 'https://help.instagram.com/' };
  if (/tiktok/.test(host)) return { label: 'TikTok Support (then use Share > Report > Misinformation in the app)', url: 'https://support.tiktok.com/' };
  if (/youtube|youtu\.be/.test(host)) return { label: 'YouTube Help (then use ••• > Report > Misinformation)', url: 'https://support.google.com/youtube/' };
  if (/(^|\.)x\.com|twitter/.test(host)) return { label: 'X Help Center', url: 'https://help.x.com/' };
  return { label: 'Use the platform\'s own Report option', url: '' };
}

// ---- Tone guard ----------------------------------------------------------
// "block": threatening or coercive language. Drafts containing it cannot be copied
// or opened in the email app until edited. "warn": accusatory or legal conclusions.
const TONE_RULES = [
  { level: 'block', re: /\b(expose|exposé|exposing)\b/i, why: 'Threatens exposure' },
  { level: 'block', re: /\bor else\b|\bunless you\b[^.]{0,60}\b(we|i) will\b|\blast chance\b|\bfinal warning\b|\byou have \d+ (hours|days)\b/i, why: 'Coercive ultimatum' },
  { level: 'block', re: /\b(boycott|go public|publicly name|name and shame|shame you|call you out|tell (all )?(my|our) followers)\b/i, why: 'Threatens public pressure' },
  { level: 'block', re: /\b(you|your company|your brand) (must|are) (also |therefore )?(be )?(unethical|complicit|liars?|criminals?|frauds?)\b/i, why: 'Accuses the recipient of bad character' },
  { level: 'warn', re: /\b(unethical|immoral|evil|disgusting|shameful|liar|lying|crook|criminal|scammer)\b/i, why: 'Character judgement; stick to documented facts' },
  { level: 'warn', re: /\b(illegal|unlawful|violat(es|ed|ion)|fraud(ulent)?|defraud)\b/i, why: 'Legal conclusion; prefer "appears inconsistent with" and cite the rule' },
  { level: 'warn', re: /\b(sue|lawsuit|legal action|attorney|lawyer)\b/i, why: 'Mentions litigation' },
  { level: 'warn', re: /\b(kill(s|ing)?|poison(ing)?|murder)\b/i, why: 'Inflammatory wording' }
];

// Only the writer's own words are checked: quoted post text, source lines and URLs are skipped.
export function ownWords(text) {
  return (text || '')
    .split('\n').filter((l) => !/^\s*(Source|Evidence|Archive):/i.test(l)).join('\n')
    .replace(/"[^"\n]*"|“[^”\n]*”/g, '""')
    .replace(/https?:\/\/\S+/g, '');
}

export function toneCheck(text) {
  const issues = [];
  const own = ownWords(text);
  for (const r of TONE_RULES) {
    const m = own.match(r.re);
    if (m) issues.push({ level: r.level, match: m[0], why: r.why });
  }
  return { issues, blocked: issues.some((i) => i.level === 'block') };
}

// ---- Drafts ---------------------------------------------------------------
export function confirmedClaims(caseData) {
  return (caseData.claims || []).filter((c) => c.reviewerVerdict && c.reviewerVerdict !== 'ok');
}

function fmtDate(iso) {
  try { return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); } catch { return iso; }
}

function claimBlock(claims, { withSources = true } = {}) {
  return claims.map((c, i) => {
    const kb = c.kbId ? kbEntry(c.kbId) : null;
    const summary = c.customSummary || kb?.summary || '';
    const sources = c.customSources?.length ? c.customSources : (kb?.sources || []);
    const lines = [`${i + 1}. "${c.quote}"`, `   Assessment: ${VERDICT_LABELS[c.reviewerVerdict]}. ${summary}`.trimEnd()];
    if (c.reviewerNote) lines.push(`   Note: ${c.reviewerNote}`);
    if (withSources) for (const s of sources) lines.push(`   Source: ${s.label}${s.date && s.date !== 'current' ? ` (${s.date})` : ''}. ${s.url}`);
    return lines.join('\n');
  }).join('\n\n');
}

// ---- Who is speaking -------------------------------------------------------
// Drafts are anonymous unless the user chooses "Sign with my name" in Settings or on a draft.
// Anonymous drafts carry no name, credentials, affiliation or email. They may say who the
// sender is in general terms ("a parent", "a nurse") if the user fills in "About you".
// Nothing assumes the user is a clinician.
export function isAnonymous(settings, signed) {
  if (signed === true) return false;
  if (signed === false) return true;
  return (settings?.identity || 'anonymous') !== 'named';
}
function nameLine(s) {
  return [s?.name, s?.credentials].filter(Boolean).join(', ') || '[your name]';
}
function introAs(s) {
  return (s?.background || '').trim() || 'a member of the public';
}
function signature(settings, anon) {
  const s = settings || {};
  if (anon) return 'A member of the public';
  const lines = [nameLine(s)];
  if (s.affiliation) lines.push(s.affiliation);
  if (s.email) lines.push(s.email);
  if (s.affiliation && s.disclaimer !== false) lines.push('', 'The views here are my own and do not represent my employer.');
  return lines.join('\n');
}

// How each destination handles the sender's identity. Shown beside each draft.
export const IDENTITY_NOTES = {
  email: 'This goes from your own email account, so the recipient sees your address even if the letter is unsigned. Use a separate address if that matters.',
  brand: 'Brands may forward letters to the creator.',
  ftc: 'Can be anonymous. ReportFraud.ftc.gov lets you leave your name and contact details blank.',
  fda: 'Leave any contact field that is not marked required blank.',
  platform: 'In-app reports do not show the creator who reported them.',
  ag: 'Usually not anonymous. Many state forms require your name and address and ask permission to send the complaint to the business (California\'s requires both). If that is a problem, the FTC report covers the same conduct and can be anonymous.',
  board: 'Depends on the state. Some boards take anonymous complaints (the North Carolina Medical Board does, but warns the licensee may guess who filed); others require a named, signed complaint. Check the board\'s form before filing.',
  tina: 'TINA.org\'s form asks for your contact details and whether it may share them with journalists and with regulators. Answer No to both to keep your name with TINA.org only.',
  nad: 'NAD challenges are filed by companies and organizations, not individuals.'
};

function postRef(c) {
  const creator = c.creator || 'the creator';
  return `${creator}'s post at ${c.capture.url} (viewed ${fmtDate(c.capture.capturedAt)})`;
}

function disclosureSentence(c) {
  const d = c.money?.disclosure;
  if (!d || !d.material.length) return '';
  if (d.status === 'missing') return `\nThe post includes ${d.material.join(' and ')}, but I could not find a clear disclosure of the commercial relationship. The FTC's Endorsement Guides (16 CFR Part 255) call for clear and conspicuous disclosure of material connections.\n`;
  if (d.status === 'weak') return `\nThe post includes ${d.material.join(' and ')}, and the only disclosure I found was "${d.weakTag}", which FTC guidance describes as unclear to consumers.\n`;
  return '';
}

export function brandLetter(c, settings, opts = {}) {
  const anon = isAnonymous(settings, opts.signed);
  const claims = confirmedClaims(c);
  const brand = c.brand?.name || '[Brand]';
  const archive = c.archiveUrl ? `\nAn archived copy of the post is available at ${c.archiveUrl}.` : '';
  const code = c.money?.codes?.length ? ` with the discount code ${c.money.codes.map((x) => x.code).join(', ')}` : '';
  return {
    to: c.brand?.contactEmail || '',
    subject: `Health claims in a post promoting ${brand}: request for review`,
    body:
`Dear ${brand} partnerships and compliance team,

${anon ? `I am writing as ${introAs(settings)} about` : `I am ${nameLine(settings)}${settings?.affiliation ? `, ${settings.affiliation}` : ''}. I am writing about`} ${postRef(c)}, which appears to promote ${brand}${code}.

The post makes the following health claims. I have listed each with the current evidence:

${claimBlock(claims)}
${disclosureSentence(c)}${archive}

I would be grateful if you could review whether this content is consistent with your company's own standards for sponsored health content, and with the FTC's Health Products Compliance Guidance (https://www.ftc.gov/business-guidance/resources/health-products-compliance-guidance). I would also appreciate knowing what steps, if any, you plan to take.

Thank you for your time.

Sincerely,
${signature(settings, anon)}`
  };
}

export function creatorLetter(c, settings, opts = {}) {
  const anon = isAnonymous(settings, opts.signed);
  const claims = confirmedClaims(c);
  return {
    to: '',
    subject: 'A note on the evidence behind a recent health post',
    body:
`Hi ${c.creator || 'there'},

${anon ? (settings?.background?.trim() ? `I'm ${settings.background.trim()}, and I saw` : 'I saw') : `I'm ${nameLine(settings)}. I saw`} your post (${c.capture.url}) and wanted to share the evidence on a few of the claims in it, in case it is useful:

${claimBlock(claims)}
${disclosureSentence(c)}
I'd be glad to answer questions or point you to more sources. Thanks for reading.

Best,
${signature(settings, anon)}`
  };
}

export function ftcReport(c) {
  const claims = confirmedClaims(c);
  const d = c.money?.disclosure;
  return {
    subject: 'FTC report summary (paste into ReportFraud.ftc.gov)',
    body:
`Company/product: ${c.brand?.name || '[Brand]'}${c.brand?.domain ? ` (${c.brand.domain})` : ''}
Where seen: ${c.capture.url}
Date seen: ${fmtDate(c.capture.capturedAt)}
Endorser: ${c.creator || '[creator handle]'}
Commercial signals: ${d?.material?.length ? d.material.join('; ') : 'none found'}
Disclosure: ${d ? d.status : 'not assessed'}${d?.weakTag ? ` (${d.weakTag})` : ''}

Health claims and evidence:
${claimBlock(claims)}
${c.archiveUrl ? `\nArchive: ${c.archiveUrl}` : ''}`
  };
}

export function fdaReport(c) {
  const claims = confirmedClaims(c).filter((x) => ['supplement-disease-claim', 'fda-approved-supplement', 'compounded-glp1', 'mms-bleach', 'chelation-arteries', 'ivermectin-covid'].includes(x.kbId) || x.customRegulatory);
  return {
    subject: 'FDA report summary (unlawful online sale / disease claim)',
    applicable: claims.length > 0,
    body:
`Product: ${c.brand?.name || '[Product/brand]'}
Seller website: ${c.brand?.domain || '[domain]'}
Promoted at: ${c.capture.url} (viewed ${fmtDate(c.capture.capturedAt)})

Claims that appear to present the product as treating, curing or preventing disease, or as FDA approved:
${claimBlock(claims, { withSources: false })}
${c.archiveUrl ? `\nArchive: ${c.archiveUrl}` : ''}`
  };
}

export function platformReport(c) {
  const claims = confirmedClaims(c);
  return {
    subject: 'Platform report text',
    body:
`This post makes health claims that conflict with current evidence and may lead viewers to stop effective treatment or buy an unproven product:

${claims.map((x, i) => `${i + 1}. "${x.quote}" (${VERDICT_LABELS[x.reviewerVerdict]})`).join('\n')}

Evidence: ${[...new Set(claims.flatMap((x) => (x.customSources?.length ? x.customSources : kbEntry(x.kbId)?.sources || []).map((s) => s.url)))].join(' ')}`
  };
}

export function mailtoHref({ to, subject, body }) {
  return `mailto:${encodeURIComponent(to || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}


// ---- More avenues ----------------------------------------------------------
// Each returns { subject, body, applicable, note }. All are drafts: the person files them.

function evidenceUrls(claims) {
  return [...new Set(claims.flatMap((x) => (x.customSources?.length ? x.customSources : kbEntry(x.kbId)?.sources || []).map((s) => s.url)))];
}
function codesLine(c) {
  const codes = [...new Set([...(c.money?.codes || []).map((x) => x.code.toUpperCase()), ...(c.dossier?.sponsorLinks || []).filter((l) => l.code).map((l) => l.code)])];
  return codes.length ? codes.join(', ') : '';
}
function brandsLine(c) {
  const names = [...new Set([c.brand?.name, ...(c.dossier?.brands || []).map((b) => b.entities?.[0]?.name || b.name)].filter(Boolean))];
  return names.slice(0, 8).join(', ');
}

// Affiliate networks and storefronts the creator is paid through.
export function affiliateNetworks(c) {
  const seen = new Map();
  const add = (network, host, href, code) => {
    if (!network) return;
    const k = network.replace(/\s*\(.*\)$/, '');
    const cur = seen.get(k) || { network: k, examples: [] };
    if (cur.examples.length < 3) cur.examples.push({ host, href, code });
    seen.set(k, cur);
  };
  for (const l of c.money?.links || []) if (l.kind === 'affiliate') add(l.network || (l.params || []).find((p) => !p.param.startsWith('utm_'))?.label, l.host, l.href, l.code);
  for (const l of c.dossier?.sponsorLinks || []) if (l.tracked) add(l.network, l.host, l.href, l.code);
  return [...seen.values()];
}

const NETWORK_NOTES = {
  'Amazon Associates': 'Amazon\'s Associates Operating Agreement requires associates to disclose that they earn from qualifying purchases.',
  'Amazon Associates tag': 'Amazon\'s Associates Operating Agreement requires associates to disclose that they earn from qualifying purchases.',
  'Amazon Influencer storefront': 'Amazon\'s Associates Operating Agreement requires associates to disclose that they earn from qualifying purchases.'
};

export function affiliateReport(c) {
  const nets = affiliateNetworks(c);
  const claims = confirmedClaims(c);
  const d = c.money?.disclosure;
  return {
    subject: `Undisclosed affiliate promotion of health products by ${c.creator || '[creator]'}`,
    applicable: nets.length > 0,
    note: nets.length ? `Networks found: ${nets.map((n) => n.network).join(', ')}. Send one copy to each network's support or compliance contact. Brand-run programs (Refersion, UpPromote, Everflow, a brand's own code) are covered by the letter to the brand.` : 'No affiliate network was found on this case. Run sponsor research first.',
    body:
`Hello,

I am reporting a participant in your program. ${c.creator || '[creator]'} promotes health products through your tracked links or codes:
${nets.map((n) => `- ${n.network}: ${n.examples.map((e) => e.href + (e.code ? ` (code ${e.code})` : '')).join(' ; ')}`).join('\n') || '- [links]'}

Where seen: ${c.capture.url} (viewed ${fmtDate(c.capture.capturedAt)})
Disclosure: ${d?.status === 'missing' ? 'I could not find a disclosure of the commercial relationship' + (d.dmKeyword ? `; links and codes are sent by automated DM when people comment "${d.dmKeyword}"` : '') + '.' : d?.status === 'weak' ? `only an unclear tag (${d.weakTag}).` : '[describe]'}
${nets.map((n) => NETWORK_NOTES[n.network]).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join('\n')}
${claims.length ? `\nThe promotion includes these health claims, which conflict with current evidence:\n${claims.map((x, i) => `${i + 1}. "${x.quote}"`).join('\n')}\nEvidence: ${evidenceUrls(claims).join(' ')}\n` : ''}
I'd appreciate a review under your program's disclosure and acceptable-content terms.`
  };
}

export function stateAgReport(c) {
  const claims = confirmedClaims(c);
  const d = c.money?.disclosure;
  return {
    subject: `Consumer complaint: health product marketing by ${c.creator || '[creator]'}${brandsLine(c) ? ` for ${brandsLine(c)}` : ''}`,
    applicable: claims.length > 0,
    note: 'File with the consumer protection office of your own state (and, if different, the state where the brand is based; sponsor research lists the company and its location when it can). Most offices take online complaints.',
    body:
`Business(es): ${brandsLine(c) || '[brand names and websites]'}${c.brand?.domain ? ` (${c.brand.domain})` : ''}
Promoter: ${c.creator || '[creator]'}, ${c.capture.url}
Date seen: ${fmtDate(c.capture.capturedAt)}
${codesLine(c) ? `Discount codes / affiliate links: ${codesLine(c)}\n` : ''}Disclosure of payment: ${d?.status === 'missing' ? 'none found' : d?.status || 'not assessed'}

What was claimed, and the evidence:
${claimBlock(claims)}

I did not buy the product. I am reporting the marketing so the office can consider whether it is consistent with the state's consumer protection law.${c.archiveUrl ? `\n\nArchive: ${c.archiveUrl}` : ''}`
  };
}

const CRED_RE = /\b(RN|BSN|MSN|NP|FNP(?:-C)?|APRN|CRNA|LPN|MD|DO|PA-C|DC|ND|NMD|RD|RDN|PharmD|DNP|CNM)\b|\b(registered nurse|nurse practitioner|physician|pharmacist|dietitian|chiropractor|midwife)\b/;
export function creatorCredentials(c) {
  const found = new Set(c.capture?.platform?.credentials || []);
  const text = [c.capture?.platform?.bio, c.capture?.platform?.caption, c.capture?.text, c.capture?.meta?.ogTitle].filter(Boolean).join('\n');
  for (const m of text.matchAll(new RegExp(CRED_RE, 'g'))) found.add(m[1] || m[2]);
  return [...found];
}
const isNurse = (creds) => creds.some((x) => /^(RN|BSN|MSN|NP|FNP|APRN|CRNA|LPN|DNP|CNM)|nurse|midwife/i.test(x));

export function boardReport(c) {
  const creds = creatorCredentials(c);
  const claims = confirmedClaims(c);
  const nurse = isNurse(creds);
  return {
    subject: `Information for the board: public health claims by a licensee (${c.creator || '[creator]'})`,
    applicable: creds.length > 0 && claims.length > 0,
    note: creds.length
      ? `Credential shown: ${creds.join(', ')}. Confirm the license and state first (${nurse ? 'Nursys or the board\'s lookup' : 'the board\'s license lookup'}); file only if a current license matches. Boards act on professional conduct, so keep to what was said and sold.${nurse ? ' NCSBN and other nursing organizations said in 2021 that nurses who spread misinformation may face board action.' : ''}`
      : 'No professional credential was found in the captured text. A board complaint applies only if the creator holds a license.',
    body:
`Licensee: ${c.creator || '[name]'}${creds.length ? `, presenting as ${creds.join(', ')}` : ''}; license number and state: [confirm via license lookup]
Where: ${c.capture.url} (viewed ${fmtDate(c.capture.capturedAt)})

The licensee uses the credential while promoting products${codesLine(c) ? ` with personal discount codes or affiliate links (${codesLine(c)})` : ''}${brandsLine(c) ? ` from ${brandsLine(c)}` : ''}, and makes these health claims to the public:

${claimBlock(claims)}
${c.money?.disclosure?.status === 'missing' ? '\nI could not find any disclosure that the licensee is paid for these promotions.\n' : ''}
I am submitting this so the board can review whether it is consistent with the professional standards that apply to the licensee.${nurse ? '\n\nReference: NCSBN news release on the joint nursing-organization policy brief about nurses spreading misinformation (2021): https://www.ncsbn.org/news/leading-nursing-organizations-issue-policy-brief-regarding-nurses-spreading-misinformation-about-covid19' : ''}`
  };
}

export function tinaReport(c) {
  const claims = confirmedClaims(c);
  const d = c.money?.disclosure;
  return {
    subject: `${c.creator || 'Creator'}: ${d?.status === 'missing' ? 'undisclosed affiliate codes and ' : ''}health claims for ${brandsLine(c) || '[products]'}`,
    applicable: claims.length > 0,
    note: 'TINA.org is a nonprofit that investigates deceptive marketing and can take tips to the FTC and FDA or publish them. Its form asks whether it may share your contact details with journalists and with regulators; you choose.',
    body:
`Where and when: ${c.capture.url}, viewed ${fmtDate(c.capture.capturedAt)}${c.archiveUrl ? ` (archive: ${c.archiveUrl})` : ''}.
Promoter: ${c.creator || '[creator]'}${creatorCredentials(c).length ? `, presenting as ${creatorCredentials(c).join(', ')}` : ''}.
Brands: ${brandsLine(c) || '[brands]'}.${codesLine(c) ? ` Codes/links: ${codesLine(c)}.` : ''}
Disclosure: ${d?.material?.length ? `${d.material.join('; ')}; disclosure ${d.status}.` : 'not assessed.'}

Claims and evidence:
${claimBlock(claims)}`
  };
}

export function nadNote(c) {
  return {
    subject: `National advertising concern: ${brandsLine(c) || '[brand]'}`,
    applicable: false,
    note: 'BBB National Programs\' National Advertising Division (NAD) takes challenges from companies and organizations (competitors, trade groups, nonprofits). An individual usually gets further through TINA.org, a professional society, or a competing brand. This draft is for passing to one of them.',
    body:
`Advertiser(s): ${brandsLine(c) || '[brand]'}${c.brand?.domain ? ` (${c.brand.domain})` : ''}
Advertising: influencer promotion by ${c.creator || '[creator]'} (${c.capture.url}) and the brand's own site claims found by research${(c.dossier?.brands || []).some((b) => b.siteClaims?.length) ? ':\n' + c.dossier.brands.flatMap((b) => (b.siteClaims || []).slice(0, 3).map((x) => `- ${b.domain}: "${x.quote}" (${x.source})`)).join('\n') : '.'}

Claims at issue:
${claimBlock(confirmedClaims(c))}`
  };
}
