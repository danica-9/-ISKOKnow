# Ask ISKO — fast hybrid AI upgrade

## Run the upgraded project on your Mac

1. Stop the old development server with Ctrl+C.
2. Extract the enhanced ZIP into a new folder. Open that folder in VS Code (the folder containing the root package.json).
3. If your original project has `apps/web/.env.local`, copy that file into the new project's `apps/web/`. Do not share API keys. If it does not exist, run `cp apps/web/.env.example apps/web/.env.local` and set your own admin password if needed.
4. Run `pnpm install` and then `pnpm dev`. Open http://localhost:3000/ask (or the port shown in the terminal).
5. Add or update these settings in `apps/web/.env.local` if the original file explicitly enabled heavy retrieval:

```dotenv
KMS_GENERAL=on
KMS_SEMANTIC=off
KMS_RERANK=off
KMS_REWRITE_AI=off
KMS_VERIFY_LLM=off
KMS_AI_TIMEOUT_MS=12000
```

Restart the server after changing environment variables.

## Enable broader general knowledge

No new model training is required. General questions use a configured language model, while institutional questions use the existing knowledge base. Basic arithmetic and simple greetings work without a model.

### Option A — existing cloud AI (recommended if you already have a working API key)

Keep your real `KMS_AI_KEY`, `GRADKNOW_AI_KEY` or `ANTHROPIC_API_KEY` in `apps/web/.env.local`. The existing Anthropic provider is retained. If your existing model is valid, keep its configuration. An API subscription/key and internet connection may be needed; clouds can charge for usage. General requests use only recent chat messages, not the complete institutional corpus.

### Option B — local general AI (no cloud API key)

Install Ollama from https://ollama.com/download, then start the Ollama app. In a terminal:

```bash
ollama pull llama3.2:3b
ollama run llama3.2:3b
```

Test it, then exit its interactive prompt with `/bye`. Keep Ollama running on the same machine as the Next.js server. Add:

```dotenv
KMS_OLLAMA_MODEL=llama3.2:3b
KMS_AI_TIMEOUT_MS=30000
```

Restart `pnpm dev`. General AI now prefers the local Ollama provider; school answers still use stored records (and the existing Claude provider when configured). Local inference speed and Filipino/Taglish quality depend on hardware and model choice. If it times out, try a shorter question, a smaller model such as llama3.2:1b (with corresponding environment setting), or the cloud provider. To switch back, remove KMS_OLLAMA_MODEL and restart. See https://docs.ollama.com/api/chat and https://ollama.com/library/llama3.2.

## What changed

- Local tuition FAQ takes its content directly from the current enrollment guide and knowledge documents, caches against the knowledge version, and reports conflicting doctorate amounts rather than silently resolving them.
- The current files disagree: Enrollment Guide states PhP 1,000.00 per unit for Doctorate, while Tuition and Fees states PhP 250.00 per unit. Verify with the Program Chair/Registrar and update the relevant source through Admin. No source data was changed by this upgrade.
- General knowledge uses one model request. Official answers retain the old citation and numeric checks, with immediate source-excerpt fallback instead of retrying generation. The old evaluation can still run in institution-only mode.
- Local keyword retrieval is the default, heavy semantic/rerank models are opt-in; when enabled, interactive retrieval has a short waiting budget. Model work already started can continue in the background.
- Standalone questions no longer need a model rewrite. Context-dependent follow-ups use lightweight history rules by default; optional model rewriting can be enabled with KMS_REWRITE_AI=on.
- Official and general answer types are labeled separately. A waiting indicator displays elapsed time; Stop waiting cancels the browser wait, not necessarily provider computation. General responses are returned when complete, not token-streamed.
- General chat is not written to the existing school-inquiry logs. If using cloud AI, the selected query and recent history are still sent to the configured provider.
- Source text remains unchanged, and the original design, routes, branding, admin and document content remain intact.

## Test it

From the project root:

```bash
pnpm --filter web selftest
pnpm --filter web hybridtest
pnpm typecheck
pnpm lint
```

Try these in Ask ISKO:

| Message | Expected behavior |
| --- | --- |
| Tuition | Local answer with conflicting doctorate rates clearly flagged, and source names |
| What is 7*8? | 56 without any AI provider |
| What is the capital of France? | General knowledge answer if a provider is working |
| Explain artificial intelligence in simple words. | General knowledge answer |
| Who is the program chair? | School-source answer |
| How about the email? | Uses the previous context |
| What is the cafeteria menu today? | No invented school data |

To compare the original neural approach, opt in to both KMS_SEMANTIC=on and KMS_RERANK=on; run the original eval after the models download. This can be significantly slower on a laptop; the full evaluation waits for models, unlike the interactive request.

## Validation and limitations

The original 24 offline engine checks and 68 hybrid checks passed in the supplied project using Node's TypeScript loader, simulated provider responses and stand-in retrieval models. All 52 existing in-scope golden questions routed to the school branch. The full Next.js build, typecheck, browser rendering, live Claude and actual Ollama were not validated in the restricted environment because the package dependency installation could not finish and no model/API credentials were supplied. Run the above commands locally; the local tuition benchmark is not a guarantee of end-to-end browser response time. The lightweight classifier and citation guards are heuristic, not guarantees of factual accuracy; confirm critical institutional content with the program. No new model weights were trained.
