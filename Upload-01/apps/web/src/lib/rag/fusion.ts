import { cfg } from "./config";

/** Reciprocal Rank Fusion: score(d) = sum over rankings of 1 / (k + rank). Inputs are ranked lists of chunk indexes. */
export function rrf(lists: number[][], k = cfg.rrfK): { i: number; score: number }[] {
  const s = new Map<number, number>();
  for (const list of lists) list.forEach((i, r) => s.set(i, (s.get(i) || 0) + 1 / (k + r + 1)));
  return [...s].map(([i, score]) => ({ i, score })).sort((a, b) => b.score - a.score);
}
/** Cosine similarity. Embeddings are L2-normalised, so this is a dot product; the full formula is kept so it is safe for any vector. */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? d / Math.sqrt(x * y) : 0;
}
