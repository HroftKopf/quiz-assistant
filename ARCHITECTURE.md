# Architecture and project handoff

Version: **0.17.0**. Runtime: Chrome/Chromium Manifest V3, ES modules, no third-party runtime packages. UI and messages are primarily Russian. This document describes the existing implementation, not a promise that every site is supported.

## Data flow

```text
Toolbar Q / activeTab grant
  -> background.js opens the side panel
  -> panel.html + panel.js -> src/sidepanel/controller.js
  -> browser-context.js injects snapshot.bundle.js into accessible frames
  -> normalizer.js selects/deduplicates structured candidates
  -> queue.js validates and queues eligible questions
  -> providers/index.js (API adapters) or providers/bank.js (offline)
  -> answer-check.js cross-checks model option IDs and exact text
  -> controller validates, caches and renders recommendations
  -> highlight.js matches exact question/options to live DOM nodes
```

The toolbar action grants access to the active HTTP/HTTPS tab; the extension does not require unrestricted background access to arbitrary pages.

## Source map

| Path | Responsibility |
|---|---|
| `manifest.json`, `background.js` | MV3 permissions, service worker, action and side panel |
| `panel.html`, `panel.css`, `panel.js` | Side-panel UI and entrypoint |
| `src/sidepanel/controller.js` | Settings, scans, automatic queue, manual requests, cancellation, caching, painting and UI |
| `src/content/legacy-reader.js` | Native form-control candidates |
| `src/content/dom-reader.js` | Custom/ARIA controls and open shadow roots |
| `src/content/task-reader.js` | Explicitly structured task cards, including text and true/false |
| `src/content/math-text.js`, `question-text.js`, `text-reader.js` | Preserve visible math and question text; exclude hidden/private text and generated hints |
| `src/content/snapshot.js` | Assemble candidates and retain live highlight targets in the isolated world |
| `src/content/snapshot.bundle.js` | Generated injected script; rebuild after editing its source modules |
| `src/content/observe.js`, `highlight.js` | Track DOM changes, map exact signatures to live controls, paint or clear recommendations without changing input values |
| `src/engine/browser-context.js` | Active-tab scoping, frame injection, aggregate results, paint calls |
| `src/engine/normalizer.js` | Candidate normalization, exact signatures, deduplication, viewport selection |
| `src/engine/queue.js`, `answer-check.js` | Eligible questions, index/answer validation, conservative consistency checks |
| `src/providers/index.js` | Provider presets, endpoint validation, request/response protocols, timeouts |
| `src/providers/bank.js` | Exact offline bank matching; no API requests |
| `src/providers/deepseek.js` | Older standalone DeepSeek adapter used by tests; main integration is providers/index.js |
| `src/storage/settings.js`, `src/diagnostics/format.js` | Local settings and diagnostics formatting |
| `tests/` | Mocked API/controller/unit tests and synthetic real-Chromium DOM scenarios |
| `scripts/build.mjs` | Deterministic concatenation of injected content modules |

## Contracts and state

The provider question payload is `{ kind, question, options }`. `kind` is normally `single`, `multiple`, or `text`; a fallback `unknown` requires review. A candidate also has metadata for scoring, source, geometry and automatic eligibility. The signature is `JSON.stringify([kind, question, options])`; options are ordered. Browser-side DOM node references stay in the isolated world, not in serialized provider data.

The model response includes `explanation`, one-based `indices`, `selectedOptions`, `answer`, and `uncertain`. The offline bank returns the same relevant recommendation fields or an explicit missing outcome. Invalid indices, ambiguous matches and mismatched option text must not be interpreted as certainty. Text hints are rendered beside fields without writing to them.

The controller owns page scope (tab ID, origin, URL), generation counters, a queue with a single active batch request, cancellation, cache, per-page recommendations and painting generation. It waits for a stable candidate set, retries a malformed response once, limits each automatic session to 100 attempts, and stops on provider/access errors. Changing page scope or configuration invalidates pending work. A low-frequency scan complements mutation, scroll and navigation events.

## Providers and boundaries

- OpenAI-compatible: DeepSeek, OpenAI, OpenRouter, Gemini-compatible endpoint, Ollama, custom.
- Anthropic Messages: separate request and response format.
- Offline bank: local JSON array of records with question, answers, and optional explanation. Exact normalized match; no guessing.
- Official DeepSeek configuration currently uses thinking enabled, reasoning_effort high, max_tokens 10000 and 240-second timeout. Other adapters use their own defaults.
- API endpoints must use HTTPS except HTTP loopback; reject embedded credentials, query strings, fragments and redirects. Keys use chrome.storage.local and are not encrypted by the extension itself. Cloud providers receive the selected question and choices and can charge money.

## Known limitations and likely regression areas

The DOM heuristics are not universal: inaccessible/closed frames, closed Shadow DOM, canvas/image-only text without supported markup and unusual page structures can fail. The extension cannot guarantee model correctness or independently verify every subject. No live paid API or third-party practice site is needed to run tests.

Common change locations:
- Missed/mis-grouped questions: relevant content-reader source + browser regression fixture.
- Stale/missing/incorrect colors: snapshot target mapping, controller scope/generation, highlight.js; test DOM mutation and cleanup.
- Provider errors: providers/index.js, settings/controller and mocked API tests.
- Math formatting: math-text.js and fixtures covering Unicode, signs, superscripts and fractions.

For the user-facing history see [README.txt](README.txt).
