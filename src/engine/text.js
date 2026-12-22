// Explainable text similarity: TF-IDF vectors + cosine, with the shared
// terms kept so every match can say *why* it matched.

const STOP = new Set(
  ('a an and are as at be by for from has have in into is it its of on or our so that the their them then there these this ' +
    'to was we were will with when where which who why how what can could should would not no yes all any each ' +
    'more most less very just also than too via per vs etc new add update fix make use using used get set need needs ' +
    'issue issues ticket tickets task tasks story epic bug work item items please team user users customer customers ' +
    // Goal-metric verbs say how much, not what about; "during"/"without" stem badly.
    'reduce cut grow increase improve raise lower fewer better during without within')
    .split(/\s+/)
);

// Light stemmer: enough to join "refunds"/"refunding"/"refunded" and
// "shipping"/"shipped"/"ships" without a dependency. Leaves "status", "speed",
// "analysis" alone.
const VOWEL = /[aeiouy]/;
const undouble = (w) => (/([^aeiouylsz])\1$/.test(w) ? w.slice(0, -1) : w);

export function stem(word) {
  let w = word;
  if (w.length > 5 && w.endsWith('ing') && VOWEL.test(w.slice(0, -3))) w = undouble(w.slice(0, -3));
  else if (w.length > 4 && (w.endsWith('ied') || w.endsWith('ies'))) w = w.slice(0, -3) + 'y';
  else if (w.length > 4 && w.endsWith('ed') && !w.endsWith('eed') && VOWEL.test(w.slice(0, -2))) w = undouble(w.slice(0, -2));
  else if (w.length > 3 && /(ss|sh|ch|x|z)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  return w;
}

export function tokenize(text) {
  if (!text) return [];
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((t) => t.length > 2 && !STOP.has(t) && !/^\d+$/.test(t))
    .map(stem)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

// A corpus over all documents, so rare, telling words weigh more than common ones.
export class Corpus {
  constructor() {
    this.docs = new Map(); // id -> Map(term -> count)
    this.vectors = null;
  }

  add(id, text) {
    const tf = new Map();
    for (const t of tokenize(text)) tf.set(t, (tf.get(t) || 0) + 1);
    this.docs.set(id, tf);
    this.vectors = null;
  }

  _build() {
    const df = new Map();
    for (const tf of this.docs.values()) for (const t of tf.keys()) df.set(t, (df.get(t) || 0) + 1);
    const n = this.docs.size || 1;
    this.vectors = new Map();
    for (const [id, tf] of this.docs) {
      const v = new Map();
      let norm = 0;
      for (const [t, c] of tf) {
        const w = (1 + Math.log(c)) * Math.log(1 + n / (df.get(t) || 1));
        v.set(t, w);
        norm += w * w;
      }
      this.vectors.set(id, { v, norm: Math.sqrt(norm) || 1 });
    }
  }

  // { score in [0,1], shared: terms ordered by how much they contributed }
  similarity(idA, idB) {
    if (!this.vectors) this._build();
    const a = this.vectors.get(idA);
    const b = this.vectors.get(idB);
    if (!a || !b) return { score: 0, shared: [] };
    const [small, large] = a.v.size <= b.v.size ? [a, b] : [b, a];
    let dot = 0;
    const contrib = [];
    for (const [t, w] of small.v) {
      const w2 = large.v.get(t);
      if (w2) {
        dot += w * w2;
        contrib.push([t, w * w2]);
      }
    }
    contrib.sort((x, y) => y[1] - x[1]);
    return { score: dot / (a.norm * b.norm), shared: contrib.map((c) => c[0]) };
  }
}
