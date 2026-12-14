/** Hybrid routing and fast-path regression checks. No real model weights, API keys or network calls. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { answer } from "../../src/lib/rag/pipeline";
import { scope } from "../../src/lib/rag/scope";
import { sanitizeHistory } from "../../src/lib/rag/memory";

async function main() {
  process.env.KMS_GENERAL = "on";
  process.env.KMS_SEMANTIC = "off";
  process.env.KMS_RERANK = "off";
  process.env.KMS_REWRITE_AI = "off";
  delete process.env.KMS_OLLAMA_MODEL;
  for (const key of ["KMS_AI_KEY", "GRADKNOW_AI_KEY", "ANTHROPIC_API_KEY"]) delete process.env[key];
  let checks = 0;
  const check = (name: string, condition: unknown) => { assert.ok(condition, name); checks++; console.log("PASS " + name); };
  const golden = JSON.parse(await fs.readFile("content/eval/golden.json", "utf8")).questions;
  for (const g of golden) if (!g.expectNoAnswer) check("school route: " + g.id, scope(g.q, sanitizeHistory(g.history)) === "official");
  for (const q of ["What is the capital of France?", "Explain artificial intelligence.", "Can you write a Python script?", "Magkano ang bitcoin ngayon?", "What is a thesis?", "What is 7*8?"]) {
    check("general route: " + q, scope(q, []) === "general");
  }
  const start = performance.now();
  let a = await answer("How much is the doctorate tuition?");
  check("Tuition answers without external AI and flags conflicting rates", a.mode === "official" && a.sources.length >= 2 && a.answer.includes("different doctorate tuition rates") && a.answer.includes("250.00") && a.answer.includes("1,000.00"));
  console.log("Local tuition path: " + (performance.now() - start).toFixed(1) + " ms (test environment, not a deployment benchmark)");
  a = await answer("how much is master degree of computer engineering in pup?");
  check("reported screenshot regression: direct master's cost and tuition-only estimate", a.mode === "official" && a.answer.includes("750.00") && a.answer.includes("31,500.00") && a.answer.includes("not an official total bill") && !a.answer.includes("specializations:"));
  a = await answer("Tuition");
  check("default tuition prioritizes master's, not doctorate", a.answer.includes("750.00") && !a.answer.includes("1,000.00"));
  a = await answer("Magkano ang masteral sa PUP?");
  check("Taglish masters tuition works", a.answer.includes("750.00"));
  a = await answer("What about the doctorate?", [{role:"user",content:"Tuition"}]);
  check("degree-switch follow-up retrieves doctorate fee conflict", a.answer.includes("1,000.00") && a.answer.includes("250.00"));
  a = await answer("What about admission requirements?", [{role:"user",content:"Tuition"}]);
  check("new topic after tuition answers master's admission", a.answer.includes("Transcript of Records") && !a.answer.includes("Doctorate: requirements"));
  a = await answer("How much is the entrance exam fee?");
  check("entrance exam fee separate from tuition", a.answer.includes("500.00") && !a.answer.includes("750.00"));
  a = await answer("What is 7*8?");
  check("offline arithmetic", a.mode === "general" && a.answer.includes("56"));
  a = await answer("10/0");
  check("division by zero", a.answer.includes("undefined"));
  a = await answer("What is the capital of France?");
  check("offline unknown general question is honest", a.mode === "unavailable" && !a.hit);
  const real = globalThis.fetch;
  let requests: { url: string; body: Record<string, unknown> }[] = [];
  let reply = "Paris is the capital of France.";
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)); requests.push({ url, body });
    return new Response(JSON.stringify(url.includes("11434") ? { message: { content: reply } } : { content: [{ type: "text", text: reply }] }), { status: 200 });
  }) as typeof fetch;
  try {
    process.env.KMS_AI_KEY = "fake-key";
    a = await answer("What is the capital of France?");
    check("general AI uses exactly one provider call; no official sources", a.mode === "general" && a.sources.length === 0 && requests.length === 1 && a.answer.includes("Paris"));
    requests = []; reply = "A variable is a named value.";
    a = await answer("What is a variable in Python?", [{ role: "user", content: "Tuition" }, { role: "assistant", content: "School fees" }]);
    check("independent general question skips school rewrite and retrieval despite history", a.mode === "general" && requests.length === 1);
    requests = []; reply = "NO_ANSWER";
    a = await answer("What is the parking fee on campus?");
    check("unsupported school facts never sent to general answering", a.mode === "official" && !a.hit && requests.every((r) => String(r.body.system).includes("ONLY the numbered sources")));
    requests = []; reply = "PhP 999.00 [1].";
    a = await answer("How many copies of the dissertation must be submitted before the pre-oral defense?");
    check("invalid amount blocked with one provider request, no unrelated excerpt", a.mode === "official" && !a.answer.includes("999") && !a.hit && a.sources.length === 0 && requests.length === 1);
    process.env.KMS_OLLAMA_MODEL = "llama3.2:3b";
    requests = []; reply = "An algorithm is a series of steps.";
    a = await answer("What is an algorithm?");
    check("optional local provider supports general chat", a.answer.includes("algorithm") && requests.length === 1 && requests[0].url === "http://127.0.0.1:11434/api/chat");
    delete process.env.KMS_AI_KEY;
    requests = []; reply = "The form concerns a leave of absence [1].";
    a = await answer("How do I apply for a leave of absence?");
    check("school questions invoke configured local model even without cloud key", requests.length === 1 && requests[0].url.includes("11434") && JSON.stringify(requests[0].body).includes("Answer the exact question FIRST") && a.mode === "official" && a.sources.length > 0);
    requests = []; reply = "NO_ANSWER";
    a = await answer("How many copies of the dissertation must be submitted before the pre-oral defense?");
    check("local model abstains rather than showing unrelated excerpt", !a.hit && a.sources.length === 0 && !a.answer.includes("Related excerpt"));
    globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
    a = await answer("Why is the sky blue?");
    check("provider errors return readable fallback", a.mode === "unavailable" && !a.hit);
  } finally { globalThis.fetch = real; delete process.env.KMS_AI_KEY; delete process.env.KMS_OLLAMA_MODEL; }
  console.log(`\n${checks} hybrid checks passed.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
