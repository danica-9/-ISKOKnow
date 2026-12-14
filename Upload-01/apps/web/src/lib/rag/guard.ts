import { claude } from "./llm";

const CITE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

/** Keeps only citations that point to a source that was actually provided. Returns the cleaned text and the cited numbers. */
export function checkCitations(text: string, n: number) {
  const cited = new Set<number>();
  const clean = text.replace(CITE, (_m, g: string) => {
    const ok = g.split(",").map((x) => +x.trim()).filter((k) => k >= 1 && k <= n);
    ok.forEach((k) => cited.add(k));
    return ok.length ? `[${ok.join(", ")}]` : "";
  }).replace(/[ \t]+([.,;:!?])/g, "$1").replace(/ {2,}/g, " ").trim();
  return { text: clean, cited: [...cited].sort((a, b) => a - b) };
}

const norm = (s: string) => s.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/(\d)\.00\b/g, "$1").replace(/[₱]|php\s*/g, "");
/** Numbers, amounts, dates, e-mails, links and phone numbers are the facts a student would act on. Each must exist in the sources. */
export function unsupportedFacts(answer: string, context: string): string[] {
  const a = norm(answer.replace(CITE, " ").replace(/^\s*\d+[.)]\s+/gm, ""));
  const ctx = norm(context).replace(/\s+/g, " ");
  const ctxDigits = ctx.replace(/[^0-9]/g, "");
  const found = new Set<string>();
  for (const m of a.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|https?:\/\/[^\s)]+|\d[\d.,:/-]*\d|\d{2,}/g) || []) found.add(m.replace(/[.,:;)]+$/, ""));
  const bad: string[] = [];
  for (const f of found) {
    if (/^\d$/.test(f)) continue;
    if (ctx.includes(f)) continue;
    if (/^[\d\s.,:/-]+$/.test(f) && ctxDigits.includes(f.replace(/[^0-9]/g, ""))) continue; // same digits, different punctuation (phone numbers)
    bad.push(f);
  }
  return bad;
}

/** Optional second opinion from Claude (KMS_VERIFY_LLM=on). Fails open on API errors. */
export async function llmSupports(answer: string, context: string): Promise<boolean> {
  try {
    const out = await claude({
      max: 10,
      system: "You are a strict fact checker. Reply SUPPORTED only if every factual claim in the ANSWER is stated in the SOURCES. Otherwise reply UNSUPPORTED. One word.",
      messages: [{ role: "user", content: `SOURCES:\n${context}\n\nANSWER:\n${answer}` }],
    });
    return !/UNSUPPORTED/i.test(out);
  } catch { return true; }
}
