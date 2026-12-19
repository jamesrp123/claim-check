import { kbEntry } from './claims.js';
import { VERDICT_LABELS, KB_VERSION } from './claims-kb.js';
import { dossierHtml } from './dossier-html.js';
import { isAnonymous } from './letters.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function capturedTextForHash(capture) {
  return JSON.stringify({ url: capture.url, capturedAt: capture.capturedAt, selection: capture.selection, text: capture.text, links: capture.links });
}

export function buildPacketHtml(c, settings) {
  const claims = (c.claims || []).filter((x) => x.reviewerVerdict);
  const d = c.money?.disclosure;
  const rows = claims.map((x) => {
    const kb = x.kbId ? kbEntry(x.kbId) : null;
    const sources = x.customSources?.length ? x.customSources : kb?.sources || [];
    const when = x.at != null ? `<br><small>at ${Math.floor(x.at / 60)}:${String(Math.floor(x.at % 60)).padStart(2, '0')} in the recording</small>` : '';
    const frame = x.frame ? `<br><img alt="frame" src="${x.frame}" style="max-width:240px">` : '';
    return `<tr><td>&ldquo;${esc(x.quote)}&rdquo;${when}${frame}</td><td><b>${esc(VERDICT_LABELS[x.reviewerVerdict])}</b>${x.suggestedVerdict && x.suggestedVerdict !== x.reviewerVerdict ? `<br><small>tool suggested: ${esc(VERDICT_LABELS[x.suggestedVerdict])}</small>` : ''}</td><td>${esc(x.customSummary || kb?.summary || '')}${x.reviewerNote ? `<p><i>Reviewer note:</i> ${esc(x.reviewerNote)}</p>` : ''}<ul>${sources.map((s) => `<li><a href="${esc(s.url)}">${esc(s.label)}</a>${s.date && s.date !== 'current' ? ` (${esc(s.date)})` : ''}</li>`).join('')}</ul></td></tr>`;
  }).join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Evidence packet: ${esc(c.creator || c.capture.title)}</title>
<style>body{font:15px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;color:#1b1b1b}h1{font-size:1.5rem}h2{font-size:1.15rem;margin-top:2rem;border-bottom:1px solid #ddd}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:.5rem;vertical-align:top;text-align:left}th{background:#f5f5f5}pre{white-space:pre-wrap;background:#f7f7f7;padding:.75rem;border-radius:6px;font-size:13px}img{max-width:100%;border:1px solid #ccc}small,.muted{color:#666}</style></head><body>
<h1>Evidence packet</h1>
<p class="muted">Prepared ${esc(new Date().toISOString())} by ${esc(isAnonymous(settings) ? ((settings?.background || '').trim() || 'a member of the public') : ([settings?.name, settings?.credentials].filter(Boolean).join(', ') || 'the reviewer'))} using Claim Check (evidence library ${esc(KB_VERSION)}). Every assessment below was reviewed and confirmed by a person.</p>
<h2>Post</h2>
<table><tr><th>URL</th><td><a href="${esc(c.capture.url)}">${esc(c.capture.url)}</a></td></tr>
<tr><th>Creator</th><td>${esc(c.creator || '')}</td></tr>
${c.capture.platform?.name === 'instagram' ? `<tr><th>Instagram</th><td>${esc(c.capture.platform.type)}${c.capture.platform.postedAt ? `, posted ${esc(c.capture.platform.postedAt)}` : ''}; "Paid partnership" label: ${c.capture.platform.paidPartnership?.present ? 'shown' + (c.capture.platform.paidPartnership.partner ? ` (with ${esc(c.capture.platform.paidPartnership.partner)})` : '') : 'not shown'}</td></tr>` : ''}
${(c.supplements || []).map((x) => `<tr><th>Attached ${esc(x.kind)}</th><td><a href="${esc(x.url)}">${esc(x.url)}</a> <small>captured ${esc(x.capturedAt)}</small></td></tr>`).join('')}
<tr><th>Captured</th><td>${esc(c.capture.capturedAt)}</td></tr>
${c.capture.platform?.name === 'recording' ? `<tr><th>Source</th><td>Screen recording (${Math.round((c.capture.platform.durationMs || 0) / 1000)} s). SHA-256 below is of the video file; keep the original recording.</td></tr>` : ''}
<tr><th>Capture SHA-256</th><td><code>${esc(c.captureHash || '')}</code><br><small>Hash of the captured URL, time, text and links, so later edits can be detected.</small></td></tr>
${c.archiveUrl ? `<tr><th>Public archive</th><td><a href="${esc(c.archiveUrl)}">${esc(c.archiveUrl)}</a></td></tr>` : ''}</table>
${c.screenshot ? `<h2>Screenshot at capture</h2><img alt="Screenshot of the post" src="${c.screenshot}">` : ''}
<h2>Claims and evidence</h2>
${rows ? `<table><tr><th>Claim (verbatim)</th><th>Assessment</th><th>Evidence</th></tr>${rows}</table>` : '<p>No claims reviewed yet.</p>'}
<h2>Commercial relationship</h2>
<table><tr><th>Brand</th><td>${esc(c.brand?.name || '')} ${c.brand?.domain ? `(${esc(c.brand.domain)})` : ''}</td></tr>
<tr><th>Discount codes</th><td>${esc((c.money?.codes || []).map((x) => x.code).join(', ') || 'none found')}</td></tr>
<tr><th>Affiliate / outbound links</th><td>${(c.money?.links || []).map((l) => `${esc(l.kind)}: ${esc(l.network || l.host)} <small>${esc(l.unwrapped || l.href)}</small>`).join('<br>') || 'none found'}</td></tr>
${c.ledgerEvidence?.length ? `<tr><th>Across the creator's account</th><td>${c.ledgerEvidence.map((e) => `${esc(e.type)}${e.url ? ` <small><a href="${esc(e.url)}">${esc(e.url)}</a></small>` : ''}${e.postedAt ? ` (${esc(e.postedAt.slice(0, 10))})` : ''}`).join('<br>')}<br><small>Observed on screen with the Claim Check sponsor ledger.</small></td></tr>` : ''}
<tr><th>Disclosure</th><td><b>${esc(d?.status || '')}</b>. ${esc(d?.note || '')}</td></tr></table>
${c.dossier ? `<h2>Sponsor research</h2><p class="muted">Collected automatically from public pages on ${esc(c.dossier.ranAt)}; each item links to its source.</p>${dossierHtml(c.dossier)}` : ''}
<h2>Captured text</h2>
<pre>${esc(c.capture.selection || c.capture.platform?.caption || c.capture.text)}</pre>
</body></html>`;
}
