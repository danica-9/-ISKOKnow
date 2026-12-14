import { cfg } from "./config";

export type Turn = { role: "user" | "assistant"; content: string };

/** One call to the Anthropic Messages API. The key is read on the server only. */
export async function claude(opts: { system: string; messages: Turn[]; max?: number; model?: string; temperature?: number; timeoutMs?: number }): Promise<string> {
  const key = cfg.aiKey();
  if (!key) throw new Error("no AI key");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: opts.model || cfg.aiModel(), max_tokens: opts.max ?? 1000, system: opts.system, messages: opts.messages,
      ...(opts.temperature === undefined ? {} : { temperature: opts.temperature }),
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? cfg.aiTimeoutMs()),
  });
  if (!r.ok) {
    throw new Error(`AI provider HTTP ${r.status}`);
  }
  const j = await r.json();
  return (Array.isArray(j.content) ? j.content.filter((b: { type: string }) => b.type === "text").map((b: { text?: string }) => b.text || "").join("\n") : "").trim();
}

/** Optional local general assistant. The endpoint is deliberately loopback-only. */
export async function generalChat(opts: { system: string; messages: Turn[]; max?: number }): Promise<string> {
  if (!cfg.ollamaModel()) return claude(opts);
  const r = await fetch("http://127.0.0.1:11434/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: cfg.ollamaModel(), stream: false, keep_alive: "5m",
      messages: [{ role: "system", content: opts.system }, ...opts.messages],
      options: { num_predict: Math.min(opts.max || 300, 300) },
    }),
    signal: AbortSignal.timeout(cfg.aiTimeoutMs()),
  });
  if (!r.ok) throw new Error(`Local AI HTTP ${r.status}`);
  const data = await r.json();
  return typeof data.message?.content === "string" ? data.message.content.trim() : "";
}
