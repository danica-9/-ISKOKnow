import "server-only";
import { readable } from "./repo";
import { cfg } from "./rag/config";
import { claude } from "./rag/llm";
import { getIndex } from "./rag/index";
import { retrieve } from "./rag/pipeline";

/**
 * Public API of the AI engine (unchanged names, so routes and pages keep working).
 * The engine itself lives in ./rag: BM25 + multilingual embeddings -> RRF -> cross-encoder rerank
 * -> conversation-aware rewrite -> cited, grounded answer from Claude.
 */
export { answer } from "./rag/pipeline";
export { getIndex };
export const aiEnabled = () => !!cfg.aiKey();
/** Top matching chunks for a question (kept for compatibility). */
export async function search(q: string, k = 4) { return (await retrieve(q)).hits.slice(0, k).map((h) => h.chunk); }

const FIELD = /^\s*(.{2,70}?)\s*:\s*_{3,}\s*$/;

const sums = new Map<string, { v: number; s: string }>();
export async function summarize(id: string): Promise<string | null> {
  const ix = await getIndex(), d = ix.docs.find((x) => x.id === id);
  if (!d) return null;
  const hit = sums.get(id);
  if (hit && hit.v === ix.version) return hit.s;
  let s = d.summary.trim();
  if (!s && cfg.aiKey()) {
    try {
      s = await claude({ system: "Summarize the document in one short paragraph of 3 to 4 sentences for a graduate student. Explain what it is for and the key points or details it contains, in your own words. Plain text only, no lists, no preamble.",
        messages: [{ role: "user", content: `${d.title}\n\n${readable(d.text).slice(0, 6000)}` }], max: 300 });
    } catch (e) { console.error("AI engine error:", e); }
  }
  if (!s) s = localSummary(d.title, d.text);
  sums.set(id, { v: ix.version, s });
  return s;
}

/** Offline summarizer: lead sentences, step list, form fields. */
function localSummary(title: string, text: string) {
  const lines = readable(text).split("\n").map((l) => l.trim()).filter(Boolean);
  const fields: string[] = [], steps: string[] = [], prose: string[] = [];
  for (const l of lines) {
    const f = l.match(FIELD), st = l.match(/^step\s*\d+\s*[:.\-]\s*(.+)$/i);
    if (f) fields.push(f[1].toLowerCase()); else if (st) steps.push(st[1].split(/[.:]/)[0]); else prose.push(l);
  }
  const sents = prose.join(" ").replace(/\b(Sta|Dr|Prof|Mr|Mrs|Ms|St|No|Engr)\./g, "$1\u2024").split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/).map((s) => s.replace(/\u2024/g, ".")).filter((s) => s.length > 20);
  const out: string[] = [];
  if (sents.length) out.push(sents.slice(0, 3).join(" "));
  if (steps.length) out.push(`It is laid out in ${steps.length} step${steps.length > 1 ? "s" : ""}: ${steps.join(", ")}.`);
  if (fields.length) out.push(`The form asks you to fill in ${fields.slice(0, 8).join(", ")}${fields.length > 8 ? ", among other details" : ""}.`);
  const res = out.join(" ") || `${title} has no readable text yet. Download the file to see its full contents.`;
  return res.length > 700 ? res.slice(0, res.lastIndexOf(" ", 700)) + "…" : res;
}
