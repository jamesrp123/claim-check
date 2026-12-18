import { kbEntry } from './claims.js';
import { VERDICT_LABELS } from './claims-kb.js';

export const REPORT_LINKS = {
  ftc: { label: 'FTC: ReportFraud.ftc.gov', url: 'https://reportfraud.ftc.gov/' },
  ftcGuides: { label: "FTC Endorsement Guides: What People Are Asking", url: 'https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking' },
  fdaOnline: { label: 'FDA: Reporting Unlawful Sales of Medical Products on the Internet', url: 'https://www.fda.gov/safety/report-problem/reporting-unlawful-sales-medical-products-internet' },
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

function signature(settings) {
  const s = settings || {};
  const lines = [[s.name, s.credentials].filter(Boolean).join(', ') || '[Your name, credentials]'];
  if (s.affiliation) lines.push(s.affiliation);
  if (s.email) lines.push(s.email);
  if (s.disclaimer !== false) lines.push('', 'The views here are my own and do not represent my employer.');
  return lines.join('\n');
}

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

export function brandLetter(c, settings) {
  const claims = confirmedClaims(c);
  const brand = c.brand?.name || '[Brand]';
  const archive = c.archiveUrl ? `\nAn archived copy of the post is available at ${c.archiveUrl}.` : '';
  const code = c.money?.codes?.length ? ` with the discount code ${c.money.codes.map((x) => x.code).join(', ')}` : '';
  return {
    to: c.brand?.contactEmail || '',
    subject: `Health claims in a post promoting ${brand}: request for review`,
    body:
`Dear ${brand} partnerships and compliance team,

I am ${[settings?.name, settings?.credentials].filter(Boolean).join(', ') || '[your name, credentials]'}${settings?.affiliation ? `, ${settings.affiliation}` : ''}. I am writing about ${postRef(c)}, which appears to promote ${brand}${code}.

The post makes the following health claims. I have listed each with the current evidence:

${claimBlock(claims)}
${disclosureSentence(c)}${archive}

I would be grateful if you could review whether this content is consistent with your company's own standards for sponsored health content, and with the FTC's Health Products Compliance Guidance (https://www.ftc.gov/business-guidance/resources/health-products-compliance-guidance). I would also appreciate knowing what steps, if any, you plan to take.

Thank you for your time.

Sincerely,
${signature(settings)}`
  };
}

export function creatorLetter(c, settings) {
  const claims = confirmedClaims(c);
  return {
    to: '',
    subject: 'A note on the evidence behind a recent health post',
    body:
`Hi ${c.creator || 'there'},

I'm ${[settings?.name, settings?.credentials].filter(Boolean).join(', ') || '[your name, credentials]'}. I saw your post (${c.capture.url}) and wanted to share the evidence on a few of the claims in it, in case it is useful:

${claimBlock(claims)}
${disclosureSentence(c)}
I'd be glad to answer questions or point you to more sources. Thanks for reading.

Best,
${signature(settings)}`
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
