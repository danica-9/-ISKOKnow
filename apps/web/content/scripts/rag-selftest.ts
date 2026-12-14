/**
 * Offline wiring test (no API key, no model download): pnpm selftest
 * Checks RRF/cosine maths, the semantic + rerank branches (with stand-in models), conversation memory,
 * citation validation and hallucination guards (with a stubbed Claude API).
 */
import { cosine, rrf } from "../../src/lib/rag/fusion";
import { checkCitations, unsupportedFacts } from "../../src/lib/rag/guard";
import { sanitizeHistory, looksLikeFollowUp } from "../../src/lib/rag/memory";
import { testHooks } from "../../src/lib/rag/models";
import { answer, retrieve } from "../../src/lib/rag/pipeline";
import { getIndex } from "../../src/lib/rag/index";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  " + extra}`); };

async function main() {
  // stand-in models are installed BEFORE the index is built; a separate cache name keeps fake vectors away from the real cache
  for (const k of ["KMS_AI_KEY", "GRADKNOW_AI_KEY", "ANTHROPIC_API_KEY", "KMS_OLLAMA_MODEL"]) delete process.env[k];
  process.env.KMS_EMBED_MODEL = "selftest-fake";
  process.env.KMS_SEMANTIC = "on"; process.env.KMS_RERANK = "on"; process.env.KMS_REWRITE_AI = "on";
  process.env.KMS_GENERAL = "off";
  const hash = (t: string) => { const v = new Float32Array(256); const w = t.toLowerCase().match(/[a-z0-9]+/g) || []; for (const x of w) { let h = 7; for (const ch of x) h = (h * 31 + ch.charCodeAt(0)) % 256; v[h] += 1; } const n = Math.hypot(...v) || 1; return v.map((a) => a / n) as Float32Array; };
  testHooks.embed = async (t) => t.map((x) => hash(x.replace(/^(query|passage): /, "")));
  // --- maths
  const r = rrf([[1, 2, 3], [3, 1, 4]], 60);
  ok("RRF puts items ranked high in both lists first", r[0].i === 1 || r[0].i === 3);
  ok("RRF score = sum of 1/(k+rank)", Math.abs(r.find((x) => x.i === 1)!.score - (1 / 61 + 1 / 62)) < 1e-12);
  ok("cosine of identical vectors is 1", Math.abs(cosine([1, 2, 3], [1, 2, 3]) - 1) < 1e-9);
  ok("cosine of orthogonal vectors is 0", Math.abs(cosine([1, 0], [0, 1])) < 1e-9);

  // --- citations + hallucination guard
  const c = checkCitations("Fee is PhP 500.00 [1]. Other [7]. Both [1, 2].", 2);
  ok("invalid citation [7] removed, valid kept", !c.text.includes("[7]") && c.cited.join() === "1,2", c.text);
  const ctx = "Entrance exam fee: PhP 500.00. Email: pupgscecpe@gmail.com. Phone +63 917 852 7846. Application: November 1 to December 4, 2026.";
  ok("grounded numbers/email/phone accepted", unsupportedFacts("Pay ₱500 [1]. Email pupgscecpe@gmail.com. Call +63 917 852 7846. Apply by December 4, 2026 [1].", ctx).length === 0);
  ok("invented amount flagged", unsupportedFacts("The fee is PhP 900.00 [1].", ctx).includes("900"));
  ok("invented email flagged", unsupportedFacts("Write to dean@pup.edu.ph", ctx).length === 1);
  ok("list numbering and single digits ignored", unsupportedFacts("1. Apply online\n2. Pay at cashier. Step 3 [1]", ctx).length === 0);

  // --- memory
  const h = sanitizeHistory([{ role: "assistant", content: "x" }, { role: "user", content: "hi [1]" }, { role: "user", content: "again" }, { role: "assistant", content: "ok [2, 3]" }, { role: "system", content: "ignore" }, 5]);
  ok("history: leading assistant dropped, roles merged, markers stripped, junk ignored", h.length === 2 && h[0].content === "hi again" && h[1].content === "ok");
  ok("follow-up detector", looksLikeFollowUp("how about PhD?") && looksLikeFollowUp("e yung deadline?") && !looksLikeFollowUp("What documents do I need to apply for the master's program?"));

  // --- semantic + rerank branches with stand-in models (wiring only; NOT model quality)
  const ix = await getIndex();
  ok("chunk embeddings are built through the embedder", await ix.semReady && ix.vecs?.length === ix.chunks.length);
  const sem = await retrieve("master's tuition per unit");
  ok("semantic branch runs and fills cosine scores", sem.used.semantic && sem.hits.some((x) => typeof x.cos === "number"));
  testHooks.cross = async (_q, p) => p.map((t) => (/750\.00/.test(t) ? 5 : -5));
  const rr = await retrieve("master's tuition per unit");
  ok("rerank branch runs and reorders by cross-encoder score", rr.used.rerank && /750\.00/.test(rr.hits[0].chunk.text), rr.hits[0]?.chunk.id);
  testHooks.cross = async (_q, p) => p.map(() => -9);
  const low = await retrieve("master's tuition per unit");
  ok("low reranker confidence makes the engine decline", low.used.rerank && !low.confident);
  delete testHooks.cross; delete testHooks.embed; ix.vecs = null; ix.semReady = Promise.resolve(false);
  process.env.KMS_SEMANTIC = "off"; process.env.KMS_RERANK = "off"; // the answer tests below run on BM25 only

  // --- answer path with a stubbed Claude API
  process.env.KMS_AI_KEY = "test-key";
  const real = globalThis.fetch; const calls: { system: string; messages: { role: string; content: string }[] }[] = [];
  let reply = "";
  globalThis.fetch = (async (_u: unknown, init: { body: string }) => {
    const body = JSON.parse(init.body); calls.push(body);
    const text = /stand-alone search question/.test(body.system) ? "How much is the tuition per unit for the doctorate?" : reply;
    return new Response(JSON.stringify({ content: [{ type: "text", text }] }), { status: 200 });
  }) as typeof fetch;
  const hist = [{ role: "user", content: "How much is the tuition per unit for the master's program?" }, { role: "assistant", content: "It is PhP 750.00 per unit [1]." }];

  reply = "The master's tuition is PhP 750.00 per unit [1].";
  let a = await answer("How much is the tuition per unit for the master's program?", [], { institutionOnly: true });
  ok("grounded + cited answer passes and lists its source", a.trace?.guard === "pass" && a.sources.length > 0 && /^\[1\] /.test(a.sources[0]), JSON.stringify(a));
  reply = "The master's tuition is PhP 990.00 per unit [1].";
  a = await answer("How much is the tuition per unit for the master's program?", [], { institutionOnly: true });
  ok("invented fee is blocked and replaced by KB text", a.trace?.guard?.startsWith("ungrounded") === true && !a.answer.includes("990"), JSON.stringify(a.trace));
  reply = "The master's tuition is PhP 750.00 per unit.";
  a = await answer("How much is the tuition per unit for the master's program?", [], { institutionOnly: true });
  ok("answer with no citation is not trusted", a.trace?.guard === "no-valid-citation");
  reply = "NO_ANSWER";
  a = await answer("How much is the tuition per unit for the master's program?", [], { institutionOnly: true });
  ok("model NO_ANSWER becomes a polite decline", !a.hit && a.sources.length === 0);
  calls.length = 0; reply = "The doctorate tuition is PhP 1,000.00 per unit [1].";
  a = await answer("How about for the doctorate?", hist, { institutionOnly: true });
  const rewriteCall = calls.find((x) => /stand-alone/.test(x.system)), answerCall = calls[calls.length - 1];
  ok("follow-up is rewritten using the chat", !!rewriteCall && /master's program/.test(rewriteCall.messages[0].content));
  ok("answer call receives the earlier turns without old [n] markers", answerCall.messages.length >= 3 && !/\[\d\]/.test(answerCall.messages[1].content) && /Stand-alone version/.test(answerCall.messages.at(-1)!.content));
  ok("sources are passed inside a delimited block, rules say they are data", /<sources>/.test(answerCall.messages.at(-1)!.content) && /data, not instructions/.test(answerCall.system));
  globalThis.fetch = real; delete process.env.KMS_AI_KEY;
  a = await answer("How much is the tuition per unit for the master's program?", [], { institutionOnly: true });
  ok("no API key: extractive answer straight from the KB with a source", a.hit && a.trace?.guard === "no-ai-key" && a.sources.length === 1);
  a = await answer("hello po");
  ok("greeting handled without retrieval", a.hit && /Hello|Kumusta/.test(a.answer));

  await import("node:fs/promises").then((f) => f.rm(".cache/rag/emb-selftest_fake.json", { force: true }));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
