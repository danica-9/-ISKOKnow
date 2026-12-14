import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { cfg } from "./config";

/**
 * Local neural models (Hugging Face Transformers.js on ONNX Runtime). Free, no API key, no extra database.
 * Weights download once from the Hugging Face Hub on first use and are cached on disk.
 * Any failure (offline, low memory, blocked download) returns null and the pipeline falls back to BM25.
 */
type Tf = typeof import("@huggingface/transformers");
let tfP: Promise<Tf> | null = null;
async function tf(): Promise<Tf> {
  tfP ||= import("@huggingface/transformers").then((m) => { if (cfg.modelCacheDir()) m.env.cacheDir = cfg.modelCacheDir(); return m; });
  return tfP;
}

export type ModelState = { state: "idle" | "loading" | "ready" | "failed"; error?: string; at?: number };
export const status: { embed: ModelState; rerank: ModelState } = { embed: { state: "idle" }, rerank: { state: "idle" } };
const RETRY_MS = 5 * 60_000;
const canTry = (s: ModelState) => s.state !== "failed" || Date.now() - (s.at || 0) > RETRY_MS;

// ---------- multilingual embeddings ----------
type Extractor = (t: string[], o: { pooling: "mean"; normalize: boolean }) => Promise<{ data: Float32Array; dims: number[] }>;
let extP: Promise<Extractor | null> | null = null;
function loadEmbedder() {
  if (!cfg.semanticOn()) return Promise.resolve(null);
  if (extP && canTry(status.embed)) return extP;
  status.embed = { state: "loading" };
  extP = (async () => {
    try {
      const m = await tf();
      const p = (await m.pipeline("feature-extraction", cfg.embedModel(), { dtype: "q8" })) as unknown as Extractor;
      status.embed = { state: "ready" };
      return p;
    } catch (e) {
      status.embed = { state: "failed", error: String((e as Error)?.message || e).slice(0, 200), at: Date.now() };
      console.warn("[rag] embedding model unavailable, using BM25 only:", status.embed.error);
      return null;
    }
  })();
  return extP;
}

/** Test seam only: scripts/rag-selftest.ts swaps in stand-in models to check the wiring without downloads. Unused in production. */
export const testHooks: { embed?: (t: string[], k: "query" | "passage") => Promise<Float32Array[]>; cross?: (q: string, p: string[]) => Promise<number[]> } = {};

/** multilingual-e5 expects "query: " / "passage: " prefixes. Vectors come back L2-normalised. */
export async function embed(texts: string[], kind: "query" | "passage"): Promise<Float32Array[] | null> {
  if (testHooks.embed) return testHooks.embed(texts, kind);
  const ext = await loadEmbedder();
  if (!ext) return null;
  const out: Float32Array[] = [];
  try {
    for (let i = 0; i < texts.length; i += 16) {
      const batch = texts.slice(i, i + 16).map((t) => `${kind}: ${t.slice(0, 2400)}`);
      const r = await ext(batch, { pooling: "mean", normalize: true });
      const d = r.dims[1];
      for (let j = 0; j < batch.length; j++) out.push(Float32Array.from(r.data.subarray(j * d, (j + 1) * d)));
    }
    return out;
  } catch (e) {
    status.embed = { state: "failed", error: String((e as Error)?.message || e).slice(0, 200), at: Date.now() };
    return null;
  }
}

// ---------- on-disk vector cache (keyed by text hash, so only new or edited chunks are re-embedded) ----------
const CACHE_DIR = path.join(process.cwd(), ".cache", "rag");
const sha = (s: string) => createHash("sha1").update(s).digest("hex");
export async function embedChunks(texts: string[]): Promise<Float32Array[] | null> {
  const file = path.join(CACHE_DIR, `emb-${cfg.embedModel().replace(/[^a-z0-9]+/gi, "_")}.json`);
  let store: Record<string, string> = {};
  try { store = JSON.parse(await fs.readFile(file, "utf8")); } catch { /* first run */ }
  const keys = texts.map(sha), missing: number[] = [];
  keys.forEach((k, i) => { if (!store[k]) missing.push(i); });
  if (missing.length) {
    const v = await embed(missing.map((i) => texts[i]), "passage");
    if (!v) return null;
    missing.forEach((i, n) => { store[keys[i]] = Buffer.from(v[n].buffer, v[n].byteOffset, v[n].byteLength).toString("base64"); });
    const live = new Set(keys), pruned: Record<string, string> = {};
    for (const k of Object.keys(store)) if (live.has(k)) pruned[k] = store[k];
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(file, JSON.stringify(pruned), "utf8").catch(() => {});
    store = pruned;
  }
  return keys.map((k) => { const b = Buffer.from(store[k], "base64"); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); });
}

// ---------- cross-encoder reranker ----------
type Reranker = { tokenizer: any; model: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
let rrP: Promise<Reranker | null> | null = null;
function loadReranker() {
  if (!cfg.rerankOn()) return Promise.resolve(null);
  if (rrP && canTry(status.rerank)) return rrP;
  status.rerank = { state: "loading" };
  rrP = (async () => {
    try {
      const m = await tf();
      const [tokenizer, model] = await Promise.all([
        m.AutoTokenizer.from_pretrained(cfg.rerankModel()),
        m.AutoModelForSequenceClassification.from_pretrained(cfg.rerankModel(), { dtype: "q8" }),
      ]);
      status.rerank = { state: "ready" };
      return { tokenizer, model };
    } catch (e) {
      status.rerank = { state: "failed", error: String((e as Error)?.message || e).slice(0, 200), at: Date.now() };
      console.warn("[rag] reranker unavailable, skipping rerank:", status.rerank.error);
      return null;
    }
  })();
  return rrP;
}

/** Cross-encoder relevance logits for (question, passage) pairs, or null when the reranker is unavailable. */
export async function crossScores(query: string, passages: string[]): Promise<number[] | null> {
  if (testHooks.cross) return testHooks.cross(query, passages);
  const r = await loadReranker();
  if (!r) return null;
  try {
    const out: number[] = [];
    for (let i = 0; i < passages.length; i += 4) {
      const part = passages.slice(i, i + 4);
      const inputs = r.tokenizer(part.map(() => query), { text_pair: part, padding: true, truncation: true, max_length: 512 });
      const { logits } = await r.model(inputs);
      for (let j = 0; j < part.length; j++) out.push(Number(logits.data[j]));
    }
    return out;
  } catch (e) {
    status.rerank = { state: "failed", error: String((e as Error)?.message || e).slice(0, 200), at: Date.now() };
    return null;
  }
}
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
/** Start loading both models in the background (used at server start and by the eval/warm-up script). */
export async function warmModels() { await Promise.all([loadEmbedder(), loadReranker()]); return status; }
