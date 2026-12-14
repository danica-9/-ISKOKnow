import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { cfg } from "./config";
import { claude } from "./llm";
import { legacySearch } from "./legacy";
import { rewriteQuery, sanitizeHistory } from "./memory";
import { modelStatus, answer, retrieve, type Opts } from "./pipeline";
import { warmModels } from "./models";
import { getIndex } from "./index";

export type Golden = { id: string; lang: string; q: string; expectDocs?: string[]; expectText?: string[]; expectNoAnswer?: boolean; history?: { role: string; content: string }[] };
type Row = { id: string; lang: string; docRank: number | null; textHit: boolean | null; abstained: boolean; oos: boolean };
export type VariantReport = {
  name: string; available: boolean; n: number; hit1: number; hit3: number; hit5: number; mrr: number; textHit5: number;
  abstainCorrect: number | null; falseAbstain: number | null; byLang: Record<string, { n: number; hit3: number }>; failures: string[];
};
export type EvalReport = {
  at: string; questions: number; inScope: number; outOfScope: number;
  models: { embeddings: string; reranker: string }; rewrite: "claude" | "rule-based";
  variants: VariantReport[];
  answers?: { n: number; citationValid: number; grounded: number; correctAbstain: number | null; containsExpected: number | null; faithful: number | null; fallbackRate: number };
};

const GOLDEN = path.join(process.cwd(), "content", "eval", "golden.json");
const REPORT = path.join(process.cwd(), "content", "logs", "eval-latest.json");
const pct = (a: number, n: number) => (n ? Math.round((a / n) * 1000) / 10 : 0);

export async function loadGolden(): Promise<Golden[]> { return JSON.parse(await fs.readFile(GOLDEN, "utf8")).questions; }
export async function latestReport(): Promise<EvalReport | null> { try { return JSON.parse(await fs.readFile(REPORT, "utf8")); } catch { return null; } }

type Finder = (g: Golden, q: string) => Promise<{ docs: string[]; texts: string[]; abstain: boolean; available: boolean }>;

async function runVariant(name: string, gs: Golden[], find: Finder, rewrite: boolean): Promise<VariantReport> {
  const rows: Row[] = []; const failures: string[] = []; let available = true;
  for (const g of gs) {
    const q = rewrite ? await rewriteQuery(g.q, sanitizeHistory(g.history)) : g.q;
    const r = await find(g, q);
    if (!r.available) available = false;
    const oos = !!g.expectNoAnswer;
    let docRank: number | null = null, textHit: boolean | null = null;
    if (!oos) {
      const i = r.docs.findIndex((d) => g.expectDocs!.includes(d));
      docRank = i < 0 ? null : i + 1;
      if (g.expectText?.length) textHit = r.texts.slice(0, 5).some((t) => g.expectText!.some((x) => t.toLowerCase().includes(x.toLowerCase())));
      if (!docRank || docRank > 3) failures.push(`${g.id}: "${g.q}" -> ${r.abstain ? "abstained" : r.docs.slice(0, 3).join(", ") || "nothing"}`);
    } else if (!r.abstain) failures.push(`${g.id}: "${g.q}" should be declined but retrieved ${r.docs[0] || "?"}`);
    rows.push({ id: g.id, lang: g.lang, docRank, textHit, abstained: r.abstain, oos });
  }
  const ins = rows.filter((r) => !r.oos), oos = rows.filter((r) => r.oos);
  const at = (k: number) => ins.filter((r) => r.docRank && r.docRank <= k).length;
  const byLang: VariantReport["byLang"] = {};
  for (const r of ins) { const b = (byLang[r.lang] ||= { n: 0, hit3: 0 }); b.n++; if (r.docRank && r.docRank <= 3) b.hit3++; }
  for (const k of Object.keys(byLang)) byLang[k].hit3 = pct(byLang[k].hit3, byLang[k].n);
  const withText = ins.filter((r) => r.textHit !== null);
  return {
    name, available, n: ins.length, hit1: pct(at(1), ins.length), hit3: pct(at(3), ins.length), hit5: pct(at(5), ins.length),
    mrr: Math.round((ins.reduce((a, r) => a + (r.docRank ? 1 / r.docRank : 0), 0) / Math.max(ins.length, 1)) * 1000) / 1000,
    textHit5: pct(withText.filter((r) => r.textHit).length, withText.length),
    abstainCorrect: oos.length ? pct(oos.filter((r) => r.abstained).length, oos.length) : null,
    falseAbstain: ins.length ? pct(ins.filter((r) => r.abstained).length, ins.length) : null,
    byLang, failures,
  };
}

const hitsToFind = (o: Opts, wantSemantic: boolean, wantRerank: boolean): Finder => async (_g, q) => {
  const r = await retrieve(q, o);
  const available = (!wantSemantic || r.used.semantic) && (!wantRerank || r.used.rerank);
  return { docs: [...new Set(r.hits.map((h) => h.chunk.doc))], texts: r.hits.map((h) => h.chunk.text), abstain: !r.confident, available };
};

/** Old vs new retrieval on identical questions, stage by stage. Add `answers: true` for the Claude answer-level checks (uses API credits). */
export async function runEval(opts: { answers?: boolean; warm?: boolean } = {}): Promise<EvalReport> {
  if (opts.warm !== false) { await getIndex().then((ix) => ix.semReady).catch(() => false); await warmModels(); }
  const gs = await loadGolden();
  const variants = [
    await runVariant("OLD  TF-IDF (previous engine, no memory)", gs, async (_g, q) => { const h = await legacySearch(q, 5); return { docs: [...new Set(h.map((x) => x.doc))], texts: h.map((x) => x.text), abstain: h.length === 0, available: true }; }, false),
    await runVariant("NEW  BM25 only", gs, hitsToFind({ semantic: false, rerank: false }, false, false), true),
    await runVariant("NEW  BM25 + semantic (RRF)", gs, hitsToFind({ semantic: true, rerank: false }, true, false), true),
    await runVariant("NEW  full: BM25 + semantic + RRF + rerank", gs, hitsToFind({}, true, true), true),
  ];
  const report: EvalReport = {
    at: new Date().toISOString(), questions: gs.length, inScope: gs.filter((g) => !g.expectNoAnswer).length, outOfScope: gs.filter((g) => g.expectNoAnswer).length,
    models: { embeddings: modelStatus.embed.state, reranker: modelStatus.rerank.state }, rewrite: cfg.aiKey() && cfg.rewriteOn() ? "claude" : "rule-based", variants,
  };
  if (opts.answers && cfg.aiKey()) report.answers = await answerLevel(gs);
  await fs.mkdir(path.dirname(REPORT), { recursive: true });
  await fs.writeFile(REPORT, JSON.stringify(report, null, 2), "utf8").catch(() => {});
  return report;
}

async function answerLevel(gs: Golden[]) {
  let citationValid = 0, grounded = 0, fallback = 0, n = 0, expOk = 0, expN = 0, abOk = 0, abN = 0, faith = 0, faithN = 0;
  for (const g of gs) {
    const a = await answer(g.q, g.history || [], { institutionOnly: true });
    n++;
    if (g.expectNoAnswer) { abN++; if (!a.hit) abOk++; continue; }
    if (!a.hit) continue;
    const g1 = a.trace?.guard || "";
    if (g1 === "pass") { citationValid++; grounded++; } else if (g1) fallback++;
    if (g.expectText?.length) { expN++; if (g.expectText.some((x) => a.answer.toLowerCase().includes(x.toLowerCase()))) expOk++; }
    try {
      const ctx = (await retrieve(a.trace?.query || g.q)).hits.map((h) => h.chunk.text).join("\n---\n");
      const v = await claude({ max: 10, system: "You are a strict grader. Reply FAITHFUL only if every factual claim in ANSWER is supported by SOURCES; otherwise reply UNFAITHFUL.", messages: [{ role: "user", content: `SOURCES:\n${ctx}\n\nANSWER:\n${a.answer}` }] });
      faithN++; if (/^FAITHFUL/i.test(v)) faith++;
    } catch { /* judge unavailable */ }
  }
  const inN = gs.filter((g) => !g.expectNoAnswer).length;
  return { n, citationValid: pct(citationValid, inN), grounded: pct(grounded, inN), correctAbstain: abN ? pct(abOk, abN) : null, containsExpected: expN ? pct(expOk, expN) : null, faithful: faithN ? pct(faith, faithN) : null, fallbackRate: pct(fallback, inN) };
}

export function formatReport(r: EvalReport) {
  const L: string[] = [`Evaluation ${r.at}  (${r.questions} questions: ${r.inScope} in scope, ${r.outOfScope} out of scope)`, `Models: embeddings=${r.models.embeddings}, reranker=${r.models.reranker}; query rewriting=${r.rewrite}`, ""];
  L.push("variant".padEnd(46) + "Hit@1  Hit@3  Hit@5   MRR  Text@5  Declines-OOS  FalseDecline");
  for (const v of r.variants) L.push((v.name + (v.available ? "" : "  [UNAVAILABLE: model not loaded]")).padEnd(46).slice(0, v.available ? 46 : 80) + `${v.hit1}`.padStart(5) + `${v.hit3}`.padStart(7) + `${v.hit5}`.padStart(7) + `${v.mrr}`.padStart(7) + `${v.textHit5}`.padStart(8) + `${v.abstainCorrect ?? "-"}`.padStart(11) + `${v.falseAbstain ?? "-"}`.padStart(13));
  L.push("", "Hit@3 by language (%): " + r.variants.map((v) => `${v.name.split(" ").slice(0, 2).join(" ")}: ` + Object.entries(v.byLang).map(([k, b]) => `${k} ${b.hit3}`).join(" / ")).join("  |  "));
  if (r.answers) L.push("", `Answers (Claude): citations valid ${r.answers.citationValid}%, grounded ${r.answers.grounded}%, extractive fallback ${r.answers.fallbackRate}%, contains expected fact ${r.answers.containsExpected}%, judged faithful ${r.answers.faithful}%, declines out-of-scope ${r.answers.correctAbstain}%`);
  return L.join("\n");
}
