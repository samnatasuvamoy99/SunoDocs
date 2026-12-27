# Performance changes

The runtime no longer forces modern Neon pooled connections into legacy `pgbouncer=true` mode. Explicit URL settings are respected and other poolers keep the previous compatibility behavior. Each process shares one Prisma client with a default pool of five connections. This follows the [Prisma v6 pooler guidance](https://www.prisma.io/docs/orm/v6/prisma-client/setup-and-configuration/databases-connections/pgbouncer); the live fixture benchmark verified prepared-statement support on this connected Neon endpoint.

Authentication enables Better Auth's [database join support](https://better-auth.com/docs/adapters/prisma#joins) and deduplicates session reads within a React server render. Cookie session caching remains disabled. Requests still validate sessions and document ownership against the database.

Chat shares one question embedding between text and visual retrieval. FTS runs concurrently with embedding/vector lookup, and conversation creation/history loading overlaps retrieval. Documents with no stored visuals skip visual queries. An embedding timeout falls back to FTS after six seconds rather than holding a question for thirty seconds. A complete turn is stored in one transaction; user/assistant ordering and rollback are covered by integration tests. Known simple circuit answers use the existing verified rules directly instead of paying an LLM to repeat a deterministic answer. Other answers retain model generation and citation verification.

Document status GET returns a database snapshot and schedules provider work with `after()`. Overlapping polls are coalesced within the process and browser polls do not overlap. Provider status/result reads use at most two concurrent requests. The completion transaction publishes FTS-ready chunks before setting `COMPLETED`, with a row lock to prevent duplicate publication. Embeddings enrich those same IDs afterward in two concurrent batches; successful embeddings are not regenerated. Stable IDs preserve saved citations and visual associations. This makes text study available before vector/visual enrichment finishes; the separate visual progress indicator remains relevant for diagram questions. The standalone worker is still needed for unattended processing, because `after()` is best effort.

Vision now defaults to `gemini-3.5-flash-lite` with `gemini-3.8-flash` as fallback. Explicit custom model settings are respected. This avoids leading every page with the model that returned repeated 503s in the earlier live checks. The same evidence schema and accuracy guards remain in use.

## Measurements

`scripts/benchmark-performance.cjs` uses dedicated temporary database fixtures, real password authentication and session verification, and mocked 100 ms AI responses. Fixtures are deleted afterward. Raw local reports are ignored under `artifacts/`.

| Check | Previous settings | Modern pooling and joins |
| --- | --- | --- |
| Sign-in | 4057 ms, 12 SQL statements | 1414 ms, 3 SQL statements |
| Two session checks | 2554 / 2537 ms, 8 statements each | 958 / 481 ms, 2 statements each |
| Chat with mocked AI | 8123 / 6613 ms | 5312 / 3802 ms |

The chat rows compare the same optimized chat pipeline under legacy versus modern pooling, not the entire original application. Embedding calls are now one per question, down from two in the previous implementation. These are small local samples against a remote database, not production percentile or load-test guarantees. Live model and document-parser time is additional and variable. No paid AI calls occur in the benchmark or automated tests.

Run `node --env-file=.env scripts/benchmark-performance.cjs current` for the current configuration. `--legacy-pooler` provides the controlled legacy comparison. Login and chat responses include `Server-Timing` headers for live browser diagnosis. Existing session, text-search GIN and vector HNSW indexes were checked and were already present.

Restart the app process after deploying these changes so the existing Prisma singleton uses the new connection settings. Run production with `npm run build` / `npm run start` rather than measuring development compilation time as website latency. If Prisma generation is blocked by a running Windows query-engine DLL, stop that app before regenerating; no schema migration is required by this performance update.
