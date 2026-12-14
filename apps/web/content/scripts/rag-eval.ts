/**
 * Automated AI evaluation. Run from the repo root:
 *   pnpm eval               retrieval: old engine vs new engine, same questions
 *   pnpm eval --answers     also grade Claude's answers (needs an API key, uses credits)
 *   pnpm eval --warmup      only download/load the local models, then exit
 *   pnpm eval --failures    also list every missed question
 */
import { formatReport, runEval } from "../../src/lib/rag/eval";
import { warmModels } from "../../src/lib/rag/models";
import { getIndex } from "../../src/lib/rag/index";

const args = new Set(process.argv.slice(2));

async function main() {
  if (args.has("--warmup")) {
    const ix = await getIndex();
    console.log(`Indexed ${ix.chunks.length} chunks from ${ix.docs.length} documents. Loading models (first run downloads them)...`);
    console.log(await warmModels(), "embeddings ready:", await ix.semReady);
  } else {
    const report = await runEval({ answers: args.has("--answers") });
    console.log(formatReport(report));
    if (args.has("--failures")) for (const v of report.variants) { console.log(`\n--- misses: ${v.name}`); v.failures.forEach((f) => console.log("  " + f)); }
    console.log("\nSaved to content/logs/eval-latest.json");
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
