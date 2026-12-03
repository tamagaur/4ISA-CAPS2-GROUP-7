// A long text in short paragraphs (2026-12-03, Kelvin's brief for the Reference Guide: "headings and short sections,
// same content"): split after a full stop that ends a sentence (followed by a capital, a peso sign, a quote or a
// bracket), then joined back into paragraphs of about two sentences. The words are unchanged: joining the paragraphs
// with a single space gives the text back (shortParagraphs.test.js).
export function shortParagraphs(text, limit = 260) {
  const sentences = String(text || '').split(/(?<=[.!?])\s+(?=[A-Z₱"“(])/);
  const out = [];
  for (const s of sentences) {
    if (out.length && out[out.length - 1].length + s.length + 1 <= limit) out[out.length - 1] += ` ${s}`;
    else out.push(s);
  }
  return out.filter(Boolean);
}
