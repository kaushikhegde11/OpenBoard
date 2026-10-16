// Small fuzzy matcher for search: forgiving about typos, word order, separators and partial words.
// Every query word must match somewhere; the item's score is the sum of each word's best match.

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // accents
    .replace(/[_\-./\\]+/g, ' ');

const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);

// Edit distance with an early exit once it exceeds `max` (adjacent swaps count as one edit).
function within(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return false;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length] <= max;
}

// Letters of `q` appear in order in `w` ("hlftn" in "halftone").
function subsequence(q, w) {
  let i = 0;
  for (const ch of w) if (ch === q[i]) i++;
  return i === q.length;
}

// How well one query word matches one word of the text. 0 means no match.
function wordScore(q, w) {
  if (w === q) return 10;
  if (w.startsWith(q)) return 8;
  if (w.includes(q)) return 6;
  if (q.length >= 3 && subsequence(q, w)) return 4;
  const typos = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
  if (typos && within(q, w.slice(0, q.length + typos), typos)) return 3; // typo near the start of a word
  if (typos && within(q, w, typos)) return 3;
  return 0;
}

// fields: [{ text, weight }]. Returns 0 when any query word has no match.
export function fuzzyScore(query, fields) {
  const qs = words(query);
  if (!qs.length) return 1;
  const prepared = fields.map((f) => ({ words: words(f.text), joined: norm(f.text).replace(/\s+/g, ''), weight: f.weight ?? 1 }));
  let total = 0;
  for (const q of qs) {
    let best = 0;
    for (const f of prepared) {
      for (const w of f.words) best = Math.max(best, wordScore(q, w) * f.weight);
      if (q.length >= 3 && f.joined.includes(q)) best = Math.max(best, 5 * f.weight); // across word breaks: "moviere" in "Movie recc"
    }
    if (!best) return 0;
    total += best;
  }
  return total;
}
