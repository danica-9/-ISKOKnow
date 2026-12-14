# Ask ISKO — Master's-focused answer fix

This incremental patch is for the previously supplied enhanced project. It preserves your environment, dependencies, documents, design and admin data.

## Install

1. Stop the Next.js terminal with Control+C. Leave Ollama running.
2. Download ISKOKnow_AI_Answer_Fix.zip to Downloads.
3. In VS Code's terminal, while the project root (gscpe-kms-enhanced) is open, run:

```bash
unzip -o ~/Downloads/ISKOKnow_AI_Answer_Fix.zip -d .
pnpm dev
```

The ZIP only replaces the AI source files and associated offline tests and documentation. Do not delete or replace your existing .env.local. No extra dependencies are required.

4. Refresh http://localhost:3000/ask (or the port displayed in the terminal).
5. Ask the exact reported question, "how much is master degree of computer engineering in pup?".

## Correct behavior

MS CpE is the default when the user asks about tuition, admission requirements, courses and curriculum without specifying a degree. Explicit doctorate and comparisons remain supported. Tuition requests now recognize cost, amount, tuition, magkano and informal master's degree phrasing. They read structured fee records and curriculum units from the existing content, so the admin can update the records. The included tuition-only estimate is 42 listed units times PhP 750.00 = PhP 31,500.00. It is NOT an official total bill: the stored guide lists miscellaneous fees without a charging frequency, and rates can change. The conflicting doctorate rates are disclosed when requested.

Other school queries can use configured Ollama in a grounded, citation-checked generation path (not just in general chat). If there is no confirmed answer, the live UI abstains rather than displaying a remotely related document excerpt. The prior benchmark-only path remains available.

General questions remain enabled, and general responses are explicitly distinct from official knowledge. Neither model training nor new sources were added.

## Validation

24 original engine regression checks and 76 hybrid checks passed with mock model/provider responses. The actual reported question was verified against the supplied stored content without model access. Real Ollama responses, browser rendering, and a complete Next.js build are not verified in this environment. The citation and numeric guards are heuristic; confirm consequential administrative details with the Registrar.

To run locally: pnpm --filter web selftest; pnpm --filter web hybridtest; pnpm typecheck.
