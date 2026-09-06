#!/usr/bin/env python3
"""Generate LifeStacks Security Partner Review Pack as Word document."""

from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt

OUTPUT = Path("/opt/cursor/artifacts/LifeStacks_Security_Partner_Review_Pack.docx")


def add_heading(doc, text, level=1):
    doc.add_heading(text, level=level)


def add_para(doc, text, bold=False):
    p = doc.add_paragraph()
    run = p.add_run(text)
    if bold:
        run.bold = True
    return p


def add_bullets(doc, items):
    for item in items:
        doc.add_paragraph(item, style="List Bullet")


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    hdr = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = h
    for row in rows:
        cells = table.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = str(val)
    doc.add_paragraph()


def build_document():
    doc = Document()
    today = date.today().strftime("%B %d, %Y")

    # Title page
    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = title.add_run("LifeStacks (Lifestacks.ai)\n")
    run.bold = True
    run.font.size = Pt(24)
    run2 = title.add_run("Security Code Review & Platform Update Package\n")
    run2.font.size = Pt(18)
    run3 = title.add_run(f"Prepared for security partner review\n{today}\n")
    run3.font.size = Pt(12)
    run4 = title.add_run("CONFIDENTIAL — NO SECRETS INCLUDED")
    run4.bold = True
    run4.font.size = Pt(11)

    doc.add_page_break()

    add_heading(doc, "1. Document Purpose")
    add_para(
        doc,
        "This package provides a technical security-oriented overview of the LifeStacks "
        "platform (repository: personalaios; production URL: https://lifestacks.ai) for an "
        "external security partner evaluating architecture, controls, data flows, and residual "
        "risk. It is derived from codebase review and internal engineering documentation. "
        "No credentials, API keys, tokens, customer data, or environment variable values are "
        "included."
    )
    add_bullets(
        doc,
        [
            "Intended audience: CISO, security architect, penetration tester, or compliance reviewer.",
            "Scope: Application layer, Supabase data layer, third-party integrations, deployment on Vercel.",
            "Out of scope for this document: Formal SOC 2 report, prior third-party pentest deliverables (none found in repository).",
        ],
    )

    add_heading(doc, "2. Executive Summary")
    add_para(
        doc,
        "LifeStacks is a multi-module personal productivity and life-management platform built "
        "as a Next.js application with Supabase (PostgreSQL + Auth + Storage) as the primary "
        "backend. Users authenticate via Supabase Auth (email/password, cookie-based sessions). "
        "Row-Level Security (RLS) is the primary tenant isolation mechanism across 100+ database "
        "migrations. Sensitive third-party tokens (Plaid, Google OAuth, BYOK keys) are encrypted "
        "at rest using AES-256-GCM when TOKEN_ENCRYPTION_KEY is configured."
    )
    add_para(
        doc,
        "The platform integrates with numerous external services: OpenAI (generative AI, embeddings, "
        "realtime voice), Pinecone (Advisor RAG vector search), PayPal (subscriptions), Plaid "
        "(bank linking), Google (Calendar, Health, Drive/Project Plan Builder), Twilio (SMS), "
        "Resend (email), ElevenLabs (TTS), and market-data APIs for optional modules."
    )
    add_para(doc, "Key security strengths:", bold=True)
    add_bullets(
        doc,
        [
            "Pervasive Supabase RLS with auth.uid() = user_id pattern on user-owned tables.",
            "Server-side API routes validate Supabase sessions before data access.",
            "PayPal webhooks verified via PayPal signature API; Twilio webhooks validated with auth token.",
            "OAuth and Plaid access tokens encrypted at rest (AES-256-GCM).",
            "Content-Security-Policy headers applied globally via next.config.ts.",
            "Production deployments restricted to main branch (vercel.json ignoreCommand).",
            "Internal Week 5 hardening program documented error handling, RLS, cron auth, audit logs.",
        ],
    )
    add_para(doc, "Priority review areas (residual risk):", bold=True)
    add_bullets(
        doc,
        [
            "No application-layer HTTP rate limiting identified.",
            "Plaid webhook endpoint does not verify Plaid JWT/signature.",
            "Service role Supabase client used on multiple routes — route-level auth must remain correct.",
            "Some RLS policies use permissive WITH CHECK (true) on system insert paths.",
            "CSP includes unsafe-inline and unsafe-eval for script-src.",
            "Cron authentication varies by route; some allow unauthenticated access when CRON_SECRET unset.",
            "No formal external security assessment artifacts found in repository.",
        ],
    )

    add_heading(doc, "3. Platform Overview")
    add_table(
        doc,
        ["Attribute", "Detail"],
        [
            ["Product", "LifeStacks / Lifestacks.ai — Personal AI OS for goals, habits, finance, relationships, fitness, coaching"],
            ["Primary URL", "https://lifestacks.ai"],
            ["Hosting", "Vercel (Next.js App Router, serverless API routes)"],
            ["Database", "Supabase PostgreSQL"],
            ["Identity", "Supabase Auth (email/password)"],
            ["Object storage", "Supabase Storage (module uploads)"],
            ["Language", "TypeScript / React 19 / Next.js 16"],
            ["Validation", "Zod schemas (partial coverage across API routes)"],
        ],
    )

    add_heading(doc, "4. Architecture & Trust Boundaries")
    add_para(
        doc,
        "Trust boundaries: (1) Browser client — receives only NEXT_PUBLIC_* variables and session "
        "cookies; (2) Vercel serverless functions — hold service credentials, perform auth checks, "
        "call third parties; (3) Supabase — enforces RLS for anon/authenticated clients, bypassed "
        "only by service role key on server; (4) Third-party APIs — receive user-derived context "
        "only through server-mediated calls."
    )
    add_para(doc, "High-level data flow:", bold=True)
    add_bullets(
        doc,
        [
            "User → HTTPS → Vercel Next.js → middleware.ts (session refresh, dashboard access gate)",
            "API routes → supabase.auth.getUser() → 401 if unauthenticated",
            "Data reads/writes → Supabase client (RLS) or service role (webhooks/admin)",
            "AI features → OpenAI API with user context assembled server-side",
            "Advisor RAG → embeddings stored in Pinecone per-user namespace + ledger in Postgres",
            "Payments → PayPal checkout + webhook → subscriptions table",
            "Bank data → Plaid Link → encrypted token storage → transaction sync",
        ],
    )

    add_heading(doc, "5. Authentication & Session Management")
    add_bullets(
        doc,
        [
            "Supabase Auth with @supabase/ssr cookie transport (src/lib/supabase/server.ts, client.ts).",
            "Middleware (src/middleware.ts) refreshes session on matched routes; redirects unauthenticated page requests to /login.",
            "API routes are NOT redirected by middleware — they return 401 at route level.",
            "Dashboard access gated by checkUserAccess() — trial, subscription, admin-disabled states.",
            "Admin access: admin_users table lookup by authenticated email (not JWT custom claims).",
            "Password reset, signup, trial signup via dedicated API routes under src/app/api/auth/.",
        ],
    )

    add_heading(doc, "6. Authorization & Row-Level Security")
    add_para(
        doc,
        "RLS is enabled across core and module tables via supabase/migrations/. Dominant pattern:"
    )
    add_para(doc, "USING (auth.uid() = user_id) / WITH CHECK (auth.uid() = user_id)")
    add_para(doc, "Notable policy variants:", bold=True)
    add_bullets(
        doc,
        [
            "Admin read policies: EXISTS (SELECT 1 FROM admin_users WHERE email = auth.jwt() ->> 'email').",
            "Shared reference data: USING (true) for read-only catalogs (e.g., exercises).",
            "Advisor vector index (091_advisor_vector_index.sql): users read-only; writes via service role only.",
            "Audit logs: users can read own logs; system insert policies for triggers.",
        ],
    )
    add_para(
        doc,
        "Reference migrations: 003_rls_policies.sql (foundational), 013_create_admin_system.sql, "
        "015_create_budget_system.sql (financial), 091_advisor_vector_index.sql (RAG)."
    )

    add_heading(doc, "7. API Security Patterns")
    add_table(
        doc,
        ["Control", "Implementation", "Notes"],
        [
            ["Authentication", "supabase.auth.getUser() per route", "Standard pattern; not centralized middleware for APIs"],
            ["Authorization", "RLS + explicit ownership checks", "Relationship uploads verify relationship ownership"],
            ["Input validation", "Zod in some routes; manual checks elsewhere", "Inconsistent — review high-risk endpoints"],
            ["Rate limiting", "Not implemented at edge/app layer", "OpenAI rate limits handled in error taxonomy only"],
            ["Cron jobs", "Bearer CRON_SECRET and/or Vercel Cron user-agent", "Behavior varies by route — see Section 12"],
            ["Error handling", "src/lib/error-handling.ts", "User-friendly messages; avoids leaking stack traces"],
            ["Env validation", "src/lib/env.ts (Zod)", "Separates server vs client env schemas"],
        ],
    )

    add_heading(doc, "8. Third-Party Integrations & Data Flows")
    add_table(
        doc,
        ["Integration", "Purpose", "Data sent (categories)", "Storage / notes"],
        [
            ["Supabase", "Auth, DB, Storage", "All user account data", "Primary data store; RLS enforced"],
            ["OpenAI", "Chat, Advisor, Dream Catcher, fitness, budget AI", "User context, messages, images (vision)", "Usage logged (ai_usage_logs); no training claim in privacy policy"],
            ["Pinecone", "Advisor RAG retrieval", "Embeddings of user context", "Per-user namespace isolation"],
            ["PayPal", "Subscriptions, workshops", "Payment metadata, subscription IDs", "Webhook signature verified"],
            ["Plaid", "Bank linking (Budget module)", "Transactions, account metadata", "Access tokens encrypted at rest"],
            ["Google OAuth", "Calendar, Health, Drive", "OAuth tokens, calendar/health data", "Tokens encrypted at rest"],
            ["Twilio", "Relationship Manager SMS", "Phone numbers, message content", "Webhook signature validated"],
            ["Resend", "Transactional email", "Email addresses, notification content", "Server-only API key"],
            ["ElevenLabs", "Voice/TTS", "Text for synthesis", "Optional module"],
            ["Fitbit", "Fitness sync", "OAuth fitness metrics", "Provider connection table"],
            ["Market data APIs", "Day trader module", "Symbol queries", "Optional; API keys server-side"],
        ],
    )
    add_para(
        doc,
        "Privacy policy (PRIVACY_POLICY.md, last updated April 2026) states data is not sold for "
        "third-party marketing and describes service-provider sharing under confidentiality."
    )

    add_heading(doc, "9. Encryption & Secrets Management")
    add_bullets(
        doc,
        [
            "Algorithm: AES-256-GCM (src/lib/crypto.ts) for Plaid tokens, Google OAuth tokens, BYOK keys.",
            "Key source: TOKEN_ENCRYPTION_KEY or ENCRYPTION_KEY environment variable (names only — values never documented here).",
            "Warning logged if default development key used in NODE_ENV=production.",
            "Encryption functions throw if invoked in browser context.",
            "All third-party API keys stored as Vercel environment variables — not in repository.",
            ".env.local.example contains placeholder names only (Pinecone).",
        ],
    )
    add_para(doc, "Environment variable inventory (names only):", bold=True)
    add_bullets(
        doc,
        [
            "Supabase: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY",
            "Auth/App: CRON_SECRET, NEXT_PUBLIC_APP_URL, NEXTAUTH_SECRET, NEXTAUTH_URL",
            "OpenAI/AI: OPENAI_API_KEY, OPENAI_MODEL, PINECONE_API_KEY, PINECONE_INDEX_NAME, ADVISOR_RAG_ENABLED",
            "PayPal: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID, PAYPAL_MODE, NEXT_PUBLIC_PAYPAL_*",
            "Plaid: PLAID_CLIENT_ID, PLAID_SECRET*, PLAID_ENV, PLAID_WEBHOOK_URL, PLAID_REDIRECT_URI",
            "Google: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALENDAR_*, GOOGLE_HEALTH_*, GOOGLE_PLACES_API_KEY",
            "Twilio: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER",
            "Email: RESEND_API_KEY, RESEND_FROM_EMAIL, BUG_REPORT_EMAIL",
            "Encryption: TOKEN_ENCRYPTION_KEY, ENCRYPTION_KEY",
            "Optional: ELEVENLABS_API_KEY, FITBIT_*, SERPAPI_KEY, EVENTBRITE_*, market data keys, SENTRY_DSN",
        ],
    )

    add_heading(doc, "10. Payment & Subscription Security")
    add_para(doc, "Documented in USER_ROLES_AND_ACCESS_RULES.md. Summary:")
    add_table(
        doc,
        ["Role", "Billing", "Access control"],
        [
            ["Trial", "Free 7 days", "trial_subscriptions table; expires → upgrade required"],
            ["Standard", "PayPal $50/mo", "Grace period 7 days on payment failure"],
            ["Premium", "Admin-managed invoicing", "Access codes; no PayPal automation"],
            ["Admin", "None", "admin_users table; cannot have trials (DB constraint)"],
        ],
    )
    add_bullets(
        doc,
        [
            "PayPal webhook: signature verification via PayPal /v1/notifications/verify-webhook-signature.",
            "Server-side order verification before recording payments.",
            "Access codes: service role validation with expiry, email binding, usage limits.",
            "Grace period system documented in create-payment-grace-period-system.sql.",
        ],
    )

    add_heading(doc, "11. File Upload Security")
    add_bullets(
        doc,
        [
            "Fitness photos: 15MB limit, auth required, user-scoped paths (src/app/api/fitness/upload-photo/route.ts).",
            "Relationship Manager: MIME allowlist (jpeg/png/webp/gif), 15MB, zip bomb limits, magic-byte detection.",
            "Dating manager, grocery receipts, focus enhancer: auth + ownership patterns.",
            "Filename sanitization via safeFileSegment() in relationship-manager storage helper.",
            "Review note: fitness bucket may be created as public via admin fallback — verify bucket ACLs in Supabase console.",
        ],
    )

    add_heading(doc, "12. AI, Advisor RAG & Voice")
    add_bullets(
        doc,
        [
            "Generative text: OpenAI via Vercel AI SDK; model IDs centralized in src/lib/ai/openai-model-id.ts.",
            "Realtime voice: OpenAI Realtime WebRTC session API; server creates ephemeral sessions.",
            "Advisor RAG: User context embedded → Pinecone namespace per user UUID; ledger in user_vector_index table.",
            "Users cannot write to vector index directly (RLS denies writes); reindex via admin/cron routes.",
            "Dream Catcher onboarding sends assessment data to OpenAI for plan generation; committed via authenticated autofill API.",
            "AI usage tracked in ai_usage_logs for cost/admin monitoring.",
        ],
    )

    add_heading(doc, "13. Content Security Policy & HTTP Headers")
    add_para(
        doc,
        "Global CSP configured in next.config.ts (applied to /:path*). Key directives:"
    )
    add_bullets(
        doc,
        [
            "default-src 'self'",
            "script-src includes 'unsafe-eval', 'unsafe-inline' plus Plaid, Google, PayPal, Vercel Live",
            "connect-src includes Supabase, Plaid, Google APIs, OpenAI, ElevenLabs, PayPal",
            "frame-src for Plaid Link, PayPal checkout, Vercel Live",
            "frame-ancestors 'self'",
        ],
    )
    add_para(
        doc,
        "Not currently set in next.config.ts: Strict-Transport-Security, X-Content-Type-Options, "
        "X-Frame-Options (CSP frame-ancestors partially covers framing)."
    )

    add_heading(doc, "14. Deployment & Infrastructure")
    add_bullets(
        doc,
        [
            "Vercel serverless deployment; production builds only from main branch (vercel.json).",
            "Preview deployments exist but production URL serves main only per deploy policy.",
            "Cron routes under src/app/api/cron/ for trials, maintenance, AI context refresh, biometrics, relationships.",
            "CI: GitHub Actions (lint, typecheck, build) on pull requests and main.",
            "Database migrations: 102+ files in supabase/migrations/ — apply via Supabase CLI or SQL editor.",
        ],
    )

    add_heading(doc, "15. Logging, Audit & Admin")
    add_bullets(
        doc,
        [
            "Audit logs: supabase/migrations/004_audit_logs_and_cron.sql; user-visible via audit-log-viewer component.",
            "User activity: user_activity_logs table (admin analytics); distinct from legacy activity_logs references in some routes.",
            "Admin dashboard: src/app/admin/ — user management, trials, access codes, AI usage, advisor RAG health, billing.",
            "Admin APIs under src/app/api/admin/* — each checks admin_users by session email.",
        ],
    )

    add_heading(doc, "16. Privacy & Compliance Posture")
    add_bullets(
        doc,
        [
            "Published privacy policy: PRIVACY_POLICY.md and /privacy-policy page.",
            "Covers Relationship Manager uploads, AI provider usage, Supabase/Vercel hosting.",
            "User deletion and data retention described at policy level — verify implementation in account deletion flows.",
            "No SOC 2 Type II, ISO 27001, or HIPAA attestation found in repository.",
            "No prior penetration test report included in codebase.",
        ],
    )

    add_heading(doc, "17. Internal Hardening History (Prior Assessments)")
    add_para(
        doc,
        "No external third-party assessment deliverables were found. Internal engineering assessments include:"
    )
    add_table(
        doc,
        ["Document / initiative", "Focus", "Location"],
        [
            ["Week 5 Hardening", "Error handling, RLS, cron auth, audit logs, empty states", "WEEK5_HARDENING_README.md"],
            ["User Roles & Access Rules", "Role model, payment flows, DB constraints, security test scenarios", "USER_ROLES_AND_ACCESS_RULES.md"],
            ["Admin Login README", "Admin setup and access controls", "ADMIN_LOGIN_README.md"],
            ["RAID Monitoring README", "BYOK encryption, RLS, audit trail", "RAID_MONITORING_README.md"],
            ["PayPal Webhook Setup", "Signature verification, subscription security", "PAYPAL_WEBHOOK_SETUP.md"],
            ["Plaid Setup docs", "Production Plaid configuration", "PLAID_PRODUCTION_SETUP.md"],
            ["Access Codes Setup", "Premium onboarding security", "ACCESS-CODES-SETUP.md"],
            ["Advisor RAG setup", "Pinecone namespace isolation", "docs/advisor-rag-pinecone-setup.md"],
        ],
    )

    add_heading(doc, "18. Recommended Security Partner Review Scope")
    add_para(doc, "Suggested assessment workstreams:", bold=True)
    add_bullets(
        doc,
        [
            "Authentication & session: Supabase cookie handling, middleware bypass paths, API 401 consistency.",
            "Authorization: RLS policy audit per sensitive table (financial, health, relationships, vectors).",
            "IDOR testing: All /api/* routes with UUID path parameters.",
            "Webhook security: PayPal (verified), Plaid (unverified signature — priority), Twilio (verified).",
            "Service role usage: Inventory routes using SUPABASE_SERVICE_ROLE_KEY; confirm auth gates.",
            "File upload: Bucket ACL review in Supabase; MIME bypass, path traversal, SSRF via URLs.",
            "AI data handling: Prompt injection, cross-user RAG namespace isolation, PII in logs.",
            "Secrets: Vercel env segregation; confirm OPENAI_API_KEY never bundled client-side.",
            "CSP / XSS: Test with unsafe-inline/eval present; React server components boundary.",
            "Rate limiting & abuse: Login, signup, password reset, AI endpoints, access code brute force.",
            "Dependency scan: npm audit, Supabase/postgres extensions, third-party SDK versions.",
        ],
    )

    add_heading(doc, "19. Code Review Findings Summary")
    add_table(
        doc,
        ["ID", "Severity", "Finding", "Recommendation"],
        [
            ["F-01", "High", "Plaid webhook lacks signature verification", "Implement Plaid JWT verification per Plaid docs"],
            ["F-02", "Medium", "No HTTP rate limiting", "Add edge or Upstash rate limits on auth and AI routes"],
            ["F-03", "Medium", "Service role bypasses RLS on multiple routes", "Minimize usage; audit each route; prefer user-scoped client"],
            ["F-04", "Medium", "Permissive RLS WITH CHECK (true) on some system tables", "Restrict to service role or SECURITY DEFINER functions"],
            ["F-05", "Medium", "CSP allows unsafe-inline and unsafe-eval", "Tighten script-src; use nonces where feasible"],
            ["F-06", "Medium", "Cron auth inconsistent; dev bypass when CRON_SECRET unset", "Require CRON_SECRET in production; uniform Bearer check"],
            ["F-07", "Low", "Some routes reference activity_logs vs user_activity_logs", "Normalize logging table; non-blocking failures"],
            ["F-08", "Low", "Default encryption key fallback in crypto.ts", "Fail closed in production if TOKEN_ENCRYPTION_KEY missing"],
            ["F-09", "Info", "No formal external pentest/SOC2 artifacts in repo", "Commission assessment; store executive summary securely"],
            ["F-10", "Info", "OPENAI_API_KEY in client env schema (env.ts)", "Verify never exposed to browser bundle"],
        ],
    )

    add_heading(doc, "20. Key Repository Paths (Appendix)")
    add_bullets(
        doc,
        [
            "src/middleware.ts — Session refresh, dashboard access gate",
            "src/lib/access-control.ts — Trial/subscription access logic",
            "src/lib/supabase/server.ts, client.ts, supabaseAdmin.ts — Supabase clients",
            "src/lib/crypto.ts — Token encryption",
            "src/lib/env.ts — Environment validation",
            "next.config.ts — CSP headers",
            "vercel.json — Production-only deploy policy",
            "supabase/migrations/ — Database schema and RLS (102+ files)",
            "src/app/api/webhooks/ — PayPal, Twilio, Plaid webhooks",
            "src/app/api/admin/ — Admin APIs",
            "src/app/api/cron/ — Scheduled jobs",
            "src/lib/advisor-vector/ — Pinecone RAG pipeline",
            "PRIVACY_POLICY.md — Privacy commitments",
            "USER_ROLES_AND_ACCESS_RULES.md — Authorization model",
            "WEEK5_HARDENING_README.md — Internal hardening notes",
        ],
    )

    add_heading(doc, "21. Document Control")
    add_table(
        doc,
        ["Field", "Value"],
        [
            ["Version", "1.0"],
            ["Date", today],
            ["Classification", "Confidential — technical overview, no secrets"],
            ["Prepared by", "LifeStacks engineering (AI-assisted codebase review)"],
            ["Repository", "github.com/joeyhendrickson/personalaios"],
            ["Production", "https://lifestacks.ai"],
        ],
    )

    add_para(
        doc,
        "End of document. This package is intended to accelerate a security partner's onboarding. "
        "A live walkthrough, Supabase dashboard access (read-only), and Vercel environment "
        "configuration review should be scheduled separately under NDA. No credentials are "
        "included in this export."
    )

    return doc


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    doc = build_document()
    doc.save(str(OUTPUT))
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
