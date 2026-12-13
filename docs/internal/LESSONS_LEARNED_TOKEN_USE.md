# Lessons learned: token use & API cost (LifeStacks)

**Incident:** Dec 2025 — ~169M tokens / 700+ completions in a few days; Revenue Streamer **4× premium `generateObject` passes** per analyze click; Advisor **large cached system prompts**; saves triggering **full context rebuilds**; **`ai_usage_logs` not writing** on Vercel.

## Non-negotiables for new stacks & API routes

1. **Default model:** `gpt-6-luna` via `OPENAI_DEFAULT_CHAT_MODEL_ID` / `resolveOpenAIModelId()`. Premium Sol models only with explicit env override and a comment why.
2. **One structured pass:** Prefer a single `generateObject` / `generateText` with a tight schema. No extract→verify→rename chains unless each step is cached independently.
3. **Session cache always:** Hash stable inputs → store in module session row (`context_snapshot`, or module-specific table). Honor `forceRefresh` in the API body. Return `{ fromCache: true }` when skipped.
4. **Caps:** Set `maxOutputTokens` on every generative call. Cap prompt attachments (write-up, transactions, JSON blobs).
5. **Persist before side effects:** Validate input → optional cache hit → **save user data** → then AI (or AI then save atomically). Failed DB writes must not invite paid retries for the same hash.
6. **No surprise full refresh:** Never call `refreshUserContextCache` on every module save. Use `forceIfOlderThanMinutes` (see `token-efficiency-constants.ts`).
7. **Log every call:** `logAfterVercelSdkCall` / `logAIUsage` with module, action, route, model. Verify `SUPABASE_SERVICE_ROLE_KEY` in production.
8. **Advisor context:** Use `assembleAIContext` with topic filter; respect `MAX_ADVISOR_SYSTEM_CONTEXT_CHARS`. RAG ≤ `ADVISOR_RAG_MAX_PASSES` passes.

## Revenue Streamer checklist

- Analyze: **1×** strategic pass, `analyze_cache` on write-up hash (v3).
- Stream plan / roadmap / detailed plan: `session_ai_cache` in `context_snapshot`.
- Archive/save: **debounced** advisor refresh only (30 min), not immediate full rebuild.

## Before shipping to Vercel

Run:

```bash
npm run verify:token-efficiency
npm run type-check
```

Fix all failures. Review diff for: new loops calling OpenAI, missing cache, missing `maxOutputTokens`, `refreshUserContextCache` without debounce, hardcoded `gpt-6.1-sol` / `gpt-6.2-sol`.

## Advisor chat (`/api/chat`)

- Model: **`gpt-6-luna`** via `defaultOpenaiModel()`.
- **Stable system prefix** in `advisor-static-instructions.ts`; user context appended after (prompt-cache friendly).
- **Truncate history**: `truncateAdvisorMessages` (24 messages / 14k chars).
- **`maxOutputTokens`**: 900 default, 2000 when user asks for more detail.
- **Skip RAG** on trivial/short replies (`shouldSkipAdvisorRag`) — no embed/refine LLM.
- **Context cap**: `MAX_ADVISOR_SYSTEM_CONTEXT_CHARS` (36k). Multi-pass RAG ≤ 2 passes.
- Opening Advisor triggers context refresh at most **once per 24h** (`advisor_open`).
- Hidden cost: `runAboutMeAdvisorTurn` after each reply (rare extra LLM on Myers-Briggs unlock); dashboard `project-goal-alignment` is a separate LLM on load — cache client-side if re-fetching.

## References

- `src/lib/ai/token-efficiency-constants.ts`
- `src/lib/ai/session-cache.ts`
- `.cursor/rules/token-efficiency.mdc`
- `scripts/verify-token-efficiency.mjs`
