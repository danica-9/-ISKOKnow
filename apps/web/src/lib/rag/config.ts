/** Central, env-driven settings for the AI/retrieval engine. No product name is hard-coded here. */
const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(+v) ? +v : d);
const on = (v: string | undefined, d: boolean) => (v === undefined || v === "" ? d : !/^(0|off|false|no)$/i.test(v));

export const cfg = {
  /** Server-side only. Never sent to the browser. */
  aiKey: () => (process.env.KMS_AI_KEY || process.env.GRADKNOW_AI_KEY || process.env.ANTHROPIC_API_KEY || "").trim(),
  /** Primary answer-generation model (kept as Claude Sonnet 4.5). */
  aiModel: () => process.env.KMS_AI_MODEL || process.env.GRADKNOW_AI_MODEL || "claude-sonnet-4-5",
  /** Optional cheaper model for query rewriting only. Defaults to the primary model. */
  rewriteModel: () => process.env.KMS_REWRITE_MODEL || process.env.KMS_AI_MODEL || process.env.GRADKNOW_AI_MODEL || "claude-sonnet-4-5",

  /** Multilingual embedding model (English / Filipino / Taglish), runs locally, free. */
  embedModel: () => process.env.KMS_EMBED_MODEL || "Xenova/multilingual-e5-small",
  /** Multilingual cross-encoder reranker, runs locally, free. */
  rerankModel: () => process.env.KMS_RERANK_MODEL || "Xenova/bge-reranker-base",
  semanticOn: () => on(process.env.KMS_SEMANTIC, false),
  rerankOn: () => on(process.env.KMS_RERANK, false),
  ollamaModel: () => (process.env.KMS_OLLAMA_MODEL || "").trim(),
  generalOn: () => on(process.env.KMS_GENERAL, true),
  rewriteOn: () => on(process.env.KMS_REWRITE_AI, false),
  aiTimeoutMs: () => Math.max(1000, Math.min(30000, num(process.env.KMS_AI_TIMEOUT_MS, 12000))),
  retrievalBudgetMs: () => Math.max(0, Math.min(3000, num(process.env.KMS_RETRIEVAL_BUDGET_MS, 600))),
  verifyLlm: () => on(process.env.KMS_VERIFY_LLM, false),
  modelCacheDir: () => process.env.KMS_MODEL_CACHE_DIR || "",
  /** How long the first question may wait for the models to warm up before falling back to BM25-only. */
  warmWaitMs: () => Math.max(0, Math.min(2000, num(process.env.KMS_WARM_WAIT_MS, 100))),

  bm25: { k1: 1.2, b: 0.75 },
  rrfK: 60,
  /** candidates taken from each retriever before fusion / from fusion before reranking / passed to the LLM */
  perRetriever: 20, toRerank: 12, toLlm: 5,
  chunkWords: 150, chunkMaxWords: 230,
  /** sigmoid(reranker logit) below this = "not supported by the knowledge base". */
  rerankMin: () => num(process.env.KMS_RERANK_MIN, 0.02),
  /** share of the (weighted) question terms that must appear in the best chunk when no neural model is available. */
  lexicalCoverageMin: () => num(process.env.KMS_COVERAGE_MIN, 0.15),
  historyTurns: 6, historyChars: 700,
};
