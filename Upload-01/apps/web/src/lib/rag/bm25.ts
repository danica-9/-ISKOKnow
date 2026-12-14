import { cfg } from "./config";
import { tok, type QTerm } from "./text";
import type { Chunk } from "./chunker";

/** Okapi BM25 over chunks. */
export class BM25 {
  private tf: Map<string, number>[] = [];
  private len: number[] = [];
  private df = new Map<string, number>();
  private avg = 1;
  constructor(private chunks: Chunk[]) {
    for (const c of chunks) {
      const m = new Map<string, number>(); let n = 0;
      // title and section are indexed twice so a question that names a form or a section finds it
      for (const w of tok(`${c.title} ${c.section} ${c.text}`)) { m.set(w, (m.get(w) || 0) + 1); n++; }
      for (const w of tok(`${c.title} ${c.section}`)) { m.set(w, (m.get(w) || 0) + 1); n++; }
      this.tf.push(m); this.len.push(n);
      m.forEach((_, w) => this.df.set(w, (this.df.get(w) || 0) + 1));
    }
    this.avg = this.len.reduce((a, b) => a + b, 0) / Math.max(this.len.length, 1) || 1;
  }
  idf(w: string) { const N = this.chunks.length, n = this.df.get(w) || 0; return Math.log(1 + (N - n + 0.5) / (n + 0.5)); }
  scoreAt(i: number, terms: QTerm[]) {
    const { k1, b } = cfg.bm25, tf = this.tf[i], L = this.len[i];
    let s = 0;
    for (const { t, w } of terms) { const f = tf.get(t); if (f) s += w * this.idf(t) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * L) / this.avg))); }
    return s;
  }
  search(terms: QTerm[], k: number) {
    const r: { i: number; score: number }[] = [];
    for (let i = 0; i < this.chunks.length; i++) { const score = this.scoreAt(i, terms); if (score > 0) r.push({ i, score }); }
    return r.sort((a, b) => b.score - a.score).slice(0, k);
  }
  /** Share of the question's weight (idf x term weight) that occurs in chunk i. 0..1 */
  coverage(i: number, terms: QTerm[]) {
    let hit = 0, all = 0; const tf = this.tf[i];
    for (const { t, w } of terms) { const x = w * this.idf(t); all += x; if (tf.has(t)) hit += x; }
    return all ? hit / all : 0;
  }
}
