# ISKOKnow — Graduate School applicant assistant update

Apply this ZIP over the latest ISKOKnow enhanced (or Answer Fix) project. This does not overwrite admin data, PDF/DOCX uploads, .env.local, package dependencies, logos, or any other page.

## Install in your existing project
Stop the dev server with Ctrl+C. Keep Ollama running. From your project root in the VS Code terminal:

```bash
unzip -o ~/Downloads/ISKOKnow_PUPGS_Applicant_AI.zip -d .
pnpm dev
```

If using Codespaces or Windows, upload/extract the ZIP into the root of the existing project. Preserve the folder hierarchy. Open /ask and refresh. The changes affect the existing Ask page.

## What changed
- English questions use English; Filipino/Taglish questions request Filipino replies. Common fees, enrollment steps, and original admission records have offline Filipino translations. Exact translations are keyed to unchanged records so admin edits cannot accidentally reuse obsolete amounts. Newly edited English records remain original unless translated through the model.
- Actual downloadable PDFs/DOCX are selected from the admin knowledge catalog and checked against public/files. Document requests, exact GSR form numbers, the full downloadable catalog, and cited document links are supported. Verify the issuing office/edition: several uploaded forms are CBA Graduate Studies forms.
- Applicant navigation links are from the official PUP Graduate School, iApply GSEE, GSEE procedure, and admissions program requirements pages; no live scraping or account access is added. Current instructions must be confirmed on iApply, especially because the saved application guide refers to a specific date range.
- Detailed stored program records are Computer Engineering (MS CpE/PhD CpE). Other named degree inquiries are directed to the official listings instead of silently applying CpE rates. General assistance remains separately labeled; school-specific model replies require knowledge-base citations and pass the existing heuristic factual guard.
- The model uses retrieval, not training or live browsing. Keep uploaded files and their text current in the admin document library. A configured Ollama or Anthropic provider is necessary for more complex language generation. The offline language detector is heuristic, and generative translation may vary by model.

## Test
The original 24 regression checks, 76 hybrid tests, and 12 new applicant checks passed using Node with a local server-only shim and mock provider. To run in your installation:
```bash
pnpm --filter web selftest
pnpm --filter web hybridtest
pnpm --filter web exec tsx --conditions=react-server content/scripts/applicant-selftest.ts
pnpm --filter web typecheck
```

No real model, browser, or production Next.js build was verified in the patch environment.

Official references:
https://www.pup.edu.ph/gs/
https://www.pup.edu.ph/iapply/GSEE
https://www.pup.edu.ph/iapply/procedure/gsee
https://www.pup.edu.ph/applicants/requirements
