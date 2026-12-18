import { CLAIMS_KB, SIGNALS } from './claims-kb.js';

export function splitSentences(text) {
  return (text || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+|\s*[\n•·|]\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

// Returns suggested matches. Nothing here is a final verdict.
export function analyzeClaims(text) {
  const raw = (text || '').replace(/\r/g, '');
  const sentences = splitSentences(raw.replace(/\n+/g, '. '));
  const matches = [];
  const seen = new Set();
  for (const entry of CLAIMS_KB) {
    if (entry.requiresContext && !entry.requiresContext.test(raw)) continue;
    for (const sentence of sentences) {
      if (entry.exclude && entry.exclude.test(sentence)) continue;
      if (entry.patterns.some((p) => p.test(sentence))) {
        const key = entry.id + '|' + sentence;
        if (seen.has(key)) continue;
        seen.add(key);
        matches.push({
          id: `${entry.id}-${matches.length}`,
          kbId: entry.id,
          quote: sentence.slice(0, 500),
          suggestedVerdict: entry.verdict,
          reviewerVerdict: null,
          reviewerNote: ''
        });
      }
    }
  }
  const signals = [];
  for (const s of SIGNALS) {
    const hit = sentences.find((x) => s.pattern.test(x));
    if (hit) signals.push({ id: s.id, label: s.label, quote: hit.slice(0, 300) });
  }
  return { matches, signals };
}

export function kbEntry(id) {
  return CLAIMS_KB.find((e) => e.id === id) || null;
}
