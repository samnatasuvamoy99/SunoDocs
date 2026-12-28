# Multimodal RAG

## Architecture

```mermaid
flowchart LR
  PDF[Private Cloudinary PDF] --> DAI[Sarvam Document AI]
  DAI --> Pages[DocumentPage and layout tags]
  Pages --> Text[Existing page chunks, embeddings and FTS]
  Pages --> Select[Visual page selector]
  PDF --> Slice[One-page PDF slice]
  Select --> Slice --> Vision[Gemini vision]
  Vision --> Visuals[DocumentVisualElement description, box, page and optional chunk link]
  Visuals --> VSearch[Visual vector and FTS search]
  Text --> TSearch[Existing hybrid text search]
  TSearch --> Answer[Sarvam grounded answer]
  VSearch --> Answer
  Answer --> Verify[Server verifies cited chunk and visual IDs]
  Verify --> Chat[Chat cards and page links]
  PDF --> Browser[Authenticated PDF.js crop in browser]
  Browser --> Chat
```

Sarvam continues to extract page text and layout tags. Pages with image or layout cues, or explicit figure and table captions, enter visual processing. A one-page PDF slice is sent to the configured vision model. The model returns structured element descriptions and normalized page boxes. Descriptions are embedded with the existing 768-dimensional Sarvam model and stored with FTS and HNSW indexes. The original private PDF is the stable image source; the browser crops it locally after the existing authenticated PDF endpoint checks ownership.

Visual work has per-page `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, and `SKIPPED` states. The completion status request starts the first page after the response. The reader's chat panel requests `/api/documents/[documentId]/visuals` until visual work completes; each request starts at most one page. Claims use an atomic status and timestamp check, stale claims become retryable after two minutes, and each page has three automatic attempts. `POST` to the same endpoint with `{ "retry": true }` restarts failed pages. Vision errors do not change document text status.

Retrieval performs owner-scoped visual vector search and FTS, merges IDs using RRF with `k=60`, and includes page-specific results when a question names a page. Text retrieval remains unchanged. The Sarvam answer receives separate `CHUNK` and `VISUAL` evidence headers. The server accepts visual and text citation IDs only if they were in the retrieved set. Visual cards crop the authenticated PDF on the client and link to its original page.

## Setup

1. Apply `prisma/migrations/0005_multimodal_rag/migration.sql` with the normal Prisma migration workflow: `npx prisma migrate deploy`. Existing installations that use `prisma db push` can use `npx prisma db push` instead; do not mix the two workflows on one database without reconciling migration history.
2. Run `npx prisma generate`.
3. Set server-side `GEMINI_API_KEY` and optionally `GEMINI_VISION_MODEL` (default `gemini-3.1-flash-lite`) and `GEMINI_VISION_FALLBACK_MODELS` (default `gemini-3.5-flash-lite,gemini-2.5-flash`). Existing `SARVAM_API_KEY`, Cloudinary, and database credentials remain required.
4. Reopen a completed document in the Reader to begin visual processing of older pages. A failed page can be retried through the authenticated visuals endpoint.

## Current limits

- Visual selection depends on Document AI layout tags and caption cues. Unlabeled vector art can be missed.
- Bounding boxes are model estimates. Tiny labels, complex equations, and dense tables should be checked against the original PDF.
- Run `npm run worker:visuals` as a separate supervised process alongside the web app. It discovers queued extraction and visual work in PostgreSQL every ten seconds, rotates documents fairly, and requires no open browser. `npm run worker:visuals:once` runs one batch for a scheduled job. Use a process supervisor or container restart policy in production. `after()` remains an optional latency improvement.
- Each page slice is capped at 8 MB. Vision failures leave text-only RAG available.
- `npm run test:integration` creates dedicated database users and documents, mocks AI, and cleans up fixtures. It verifies owner isolation, persistence, vectors, retries, stale claims, FTS fallback and concurrent claims. It uses `DIRECT_URL` when configured.

## Model fallback

Visual analysis calls `getVisionModelChain()` in `src/lib/gemini/vision-config.ts`. It tries `GEMINI_VISION_MODEL` first, then the comma-separated `GEMINI_VISION_FALLBACK_MODELS` list. An explicitly empty list disables vision fallback. All configured models must accept PDF input and structured JSON. Production verification found overload/timeouts in the previous default pair; the default chain now tries `gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, then `gemini-2.5-flash`. Explicit environment overrides retain precedence.

HTTP 429, 503, 500, 502, 504 and 404, plus network failures and timeouts, advance to the next model. Authentication and bad-request failures stop. Each vision attempt has a 25-second limit, with a 60-second total budget. The same PDF slice and schema are sent to every attempt, and the successful model is saved as `modelUsed`. If every attempt fails, the existing per-page retry workflow handles the failure and text RAG remains available.

For Study Chat answers, `createStudyChatCompletion()` in `src/lib/gemini/study-chat.ts` tries Sarvam once with a 20-second limit. Transient errors switch to the existing `GEMINI_MODEL` / `GEMINI_FALLBACK_MODELS` chain, with a 25-second total fallback budget. The complete evidence and citation instructions are preserved. Both providers use the same server-side verification of `citedChunkIds` and `citedVisualIds`.

The six suggested circuit/table/graph/equation/flowchart/comparison prompts are included as page-scope regression cases. These check page selection, not the correctness of answers against an unspecified PDF. Fallback tests use mocked HTTP failures and never incur AI provider charges.

## Visual evidence accuracy

`src/lib/visual/evidence.ts` defines Zod-validated observations: objects, visible labels, relationships, uncertainty, image/text conflicts, circuit topology and contacts, table headers/cells/units, graph axes/points/precision, and equation symbols. `vision.ts` requests those observations in the existing single-page call. The Gemini schema omits nested size constraints to avoid provider grammar-state limits; the full ranges, bounds and row alignment are enforced by Zod on the server. Output is capped at 8192 tokens. The server rejects new results that omit structured evidence.

The same `DocumentVisualElement.processingMetadata` JSON stores `evidenceVersion: 2` and the structured evidence. No new table, migration, embedding provider or retrieval index is required. `core.ts` and `retrieval.ts` carry validated metadata through the existing vector/FTS/RRF path. Chat loads a bounded amount of nearby page text, with ownership checks, to compare observations against OCR prose.

`src/lib/visual/grounding.ts` supplies the answer instructions, builds the evidence context and validates the structured response. It returns observations, text evidence, conclusions, assumptions, contradictions and uncertainties; these are concise final evidence summaries, not internal reasoning. Report references must resolve to retrieved IDs. Citations still take document IDs and page numbers from server records. The full report is returned as `evidenceReport`; the final explanation and per-source observations are saved through the existing message fields.

For a confirmed single series loop, an open switch or broken path produces a canonical zero steady-current statement. A complete single-source/single-resistor loop permits the ideal calculation I = V/R. Parallel circuits and uncertain connectivity do not produce a guessed total current. Arrows never prove current flow or polarity. The circuit formatter supports English, Bengali and Hindi, and explicitly surfaces same-page text claiming or assuming a closed switch when the depicted switch is open.

Graph checks identify constant regions only between observed vertices joined by straight segments; estimates remain approximate and do not extend beyond the displayed data. Tables preserve cell order and flag ambiguous keys. Equation checks accept the transcribed V = I × R form without silently repairing different signs; ambiguous equations block a numerical answer. The model still supplies the underlying image observations, so recognition can be wrong on unclear or complex drawings. These checks are not a general circuit simulator or mathematical theorem prover.

Older descriptions do not establish physical state. The chat header offers **Refresh visual evidence** for them; this queues the owned document's legacy pages using the existing workflow. Active worker claims are preserved. Refreshing causes live vision calls and should be used for the documents being checked.

Regression coverage includes all eight requested cases plus parallel branches, uncertain connectivity, forged IDs, legacy evidence, multilingual output, provider fallback and text-only behavior. A manual live check, `node --env-file=.env scripts/check-open-circuit.cjs`, uses a generated PDF with a 12 V battery, 6 ohm resistor, open switch, orange arrow, and a contradictory closed-switch instruction. It recognized all three critical component facts, the open circuit and the conflict; model fallback succeeded after a primary 503. This script is excluded from automated test commands because it uses a live provider. Results are saved in ignored `artifacts/open-circuit-check.json`.

Accuracy-update verification: 52 unit tests and 8 database integration tests passed. TypeScript and the Next.js production build passed. ESLint reports no errors and four existing warnings in the modernization runtime hook. `npm run build` encountered the existing Windows Prisma DLL lock; `npx next build` completed with the existing generated client. No database schema change or client regeneration is needed for the evidence metadata update.

## Live verification commands

`node --env-file=.env scripts/configure-vision.cjs` verifies model access and writes only the selected model to local `.env`.
`node --env-file=.env scripts/live-visual-smoke.cjs` creates a circuit PDF and a temporary account, uploads through the normal Sarvam/Cloudinary flow, runs the worker and checks a real Sarvam answer for a verified visual citation. This explicitly uses live paid providers. Local state and artifacts are ignored by Git.
With the app running on port 3100, `node scripts/check-visual-cards.cjs` uses Playwright to verify the persisted conversation and authenticated PDF crop. Install Chromium with `pnpm exec playwright install chromium` first. Finally, `node --env-file=.env scripts/live-visual-smoke.cjs --cleanup` removes the temporary account, document and assets.

Verification completed on 2026-12-27: the connected Neon schema is current through migration 0005; Gemini model discovery selected `gemini-3.8-flash`; 24 unit tests and 6 database integration tests passed. A generated circuit PDF passed real Sarvam extraction, Cloudinary private storage, Gemini analysis, worker persistence, retrieval and a Sarvam answer with a verified visual citation. Playwright verified desktop and mobile crops, page navigation, and unauthenticated PDF rejection. Lint, TypeScript and production build passed. Temporary live fixtures were removed. Local screenshots and answer evidence are under ignored `artifacts/`.
