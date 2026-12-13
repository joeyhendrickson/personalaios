#!/usr/bin/env node
/**
 * Pre-build guard against regressions that caused Dec 2025 token spike.
 * See docs/internal/LESSONS_LEARNED_TOKEN_USE.md
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

let failed = false

function fail(msg) {
  console.error(`[verify:token-efficiency] ${msg}`)
  failed = true
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

function walk(dir, acc = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next') continue
      walk(full, acc)
    } else if (name.endsWith('.ts') || name.endsWith('.tsx')) {
      acc.push(full)
    }
  }
  return acc
}

// 1) Default model must be Luna
const modelIdSrc = read('src/lib/ai/openai-model-id.ts')
if (
  !modelIdSrc.includes('TOKEN_EFFICIENT_DEFAULT_MODEL_ID') ||
  !modelIdSrc.includes('gpt-6-luna')
) {
  fail('openai-model-id.ts must default to gpt-6-luna via token-efficiency-constants')
}

const constants = read('src/lib/ai/token-efficiency-constants.ts')
if (!constants.includes("'gpt-6-luna'")) {
  fail('token-efficiency-constants.ts must define gpt-6-luna as default')
}

// 2) Revenue Streamer analyze: no multi-pass pipeline
const analyzeRs = read('src/lib/revenue-streamer/analyze.ts')
const generateObjectCount = (analyzeRs.match(/generateObject\(/g) || []).length
if (generateObjectCount > 1) {
  fail(
    `revenue-streamer/analyze.ts must use at most one generateObject (found ${generateObjectCount})`
  )
}
if (!analyzeRs.includes('readAnalyzeCache')) {
  fail('revenue-streamer/analyze.ts must use session analyze cache')
}

// 3) RS RAG sync must debounce
const ragSync = read('src/lib/revenue-streamer/schedule-rag-sync.ts')
if (!ragSync.includes('scheduleDebouncedUserContextRefresh')) {
  fail('schedule-rag-sync.ts must use debounced context refresh')
}

// 4) Advisor RAG pass cap
const retrieve = read('src/lib/advisor-vector/retrieve.ts')
if (retrieve.includes('maxPasses: 3')) {
  fail('advisor-vector/retrieve.ts must not use maxPasses: 3')
}

// 5) No hardcoded premium defaults in src (allow comments/tests)
const srcFiles = walk(path.join(root, 'src'))
for (const file of srcFiles) {
  const rel = path.relative(root, file)
  if (rel.includes('.test.') || rel.includes('openai-sampling')) continue
  const text = fs.readFileSync(file, 'utf8')
  if (/\bgpt-6\.2-sol\b/.test(text)) {
    fail(`${rel} must not reference gpt-6.2-sol`)
  }
}

// 6) Forbidden: chained generateObject in revenue-streamer lib (except analyze single pass)
for (const file of srcFiles) {
  const rel = path.relative(root, file)
  if (!rel.startsWith('src/lib/revenue-streamer/') || rel.endsWith('analyze.ts')) continue
  const text = fs.readFileSync(file, 'utf8')
  const count = (text.match(/generateObject\(/g) || []).length
  if (count > 0) {
    fail(`${rel}: prefer generateText + schema or single generateObject with session cache`)
  }
}

// 7) Advisor chat output cap
const chatRoute = read('src/app/api/chat/route.ts')
if (!chatRoute.includes('maxOutputTokens')) {
  fail('api/chat/route.ts must set maxOutputTokens on streamText')
}

// 8) Lessons doc present
if (!fs.existsSync(path.join(root, 'docs/internal/LESSONS_LEARNED_TOKEN_USE.md'))) {
  fail('Missing docs/internal/LESSONS_LEARNED_TOKEN_USE.md')
}

if (failed) {
  process.exit(1)
}

console.log('[verify:token-efficiency] OK')
