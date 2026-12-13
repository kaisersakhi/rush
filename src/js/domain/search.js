const WORD_BOUNDARY = /[\s./\-_:]/;

/**
 * Scores how well `query` matches `text`: whole substrings beat scattered
 * letters, and matches at word starts beat matches mid-word. -1 means no match.
 */
export function fuzzyScore(query, text) {
  if (!text) return -1;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  const lengthPenalty = t.length * 0.1;

  const at = t.indexOf(q);
  if (at === 0) return 100 - lengthPenalty;
  if (at > 0) return (WORD_BOUNDARY.test(t[at - 1]) ? 70 : 50) - lengthPenalty;

  let score = 0;
  let from = 0;
  let previous = -2;
  for (const ch of q) {
    const i = t.indexOf(ch, from);
    if (i < 0) return -1;
    score += i === previous + 1 ? 3 : 1;
    if (i === 0 || WORD_BOUNDARY.test(t[i - 1])) score += 2;
    previous = i;
    from = i + 1;
  }
  return score - lengthPenalty / 2;
}
