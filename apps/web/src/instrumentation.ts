/** Starts loading the retrieval models in the background when the server boots, so the first student question is fast. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getIndex } = await import("@/lib/rag/index");
  const { warmModels } = await import("@/lib/rag/models");
  void getIndex().then(() => warmModels()).catch((e) => console.warn("[rag] warm-up skipped:", (e as Error).message));
}
