# Quiz Assistant — development instructions

This is the canonical project brief for **all** maintainers and coding assistants (including IDE and chat-based assistants). Read this file, [ARCHITECTURE.md](ARCHITECTURE.md), [CONTRIBUTING.md](CONTRIBUTING.md), and the relevant code before proposing a change. The repository and tests are the source of truth; no private conversation history is required.

## Goal and scope

Quiz Assistant v0.17.0 is a Manifest V3 side-panel extension for Chrome/Chromium 116+. It recommends answers on authorized practice pages using visible questions, selectable AI providers, or an offline JSON answer bank. It has no third-party runtime dependencies. Keep it installable as an unpacked extension without Node.js, Python, Git, or an API account (offline bank mode).

## Invariants

- Support varied page structures using generic, visible DOM and accessibility semantics; do not make a fix depend on one site's URL, CSS, or private markup. Add sanitized synthetic regression fixtures.
- Preserve question grouping, ordered options, mathematical notation, and exact question signatures when matching recommendations. Re-evaluate the DOM when it changes. Reject stale or ambiguous targets; never highlight a different question by guessing.
- Green means a recommendation, not guaranteed correctness; amber means uncertain. Invalid or unmappable answers remain unmarked. Do not select, fill, click, submit, or navigate quiz controls automatically.
- Support single/multiple choice, true/false, text/command recommendations, native and custom controls, accessible frames, and open Shadow DOM where available. Do not read hidden solutions, sensitive fields, closed Shadow DOM, or inaccessible frames.
- Preserve configurable providers and the offline bank. Only official DeepSeek Chat Completions currently uses thinking, high reasoning effort, 10,000 maximum output tokens and a 240-second timeout. Do not impose provider-specific parameters on other APIs without evidence.
- Keep API keys in the browser's local extension settings (never log, export, hardcode or commit them). Do not send raw page snapshots, credentials or private diagnostics to providers; send only the reviewed/structured question payload. Keep host permissions narrow and user-granted.
- Maintain cancellation and page/configuration scoping, cache correctness, request limits, deduplication and conservative error handling. Do not create unattended repeated paid requests.
- Changes must remain suitable for authorized practice contexts. Do not claim universal site compatibility or guaranteed AI accuracy.

## Workflow

1. Inspect relevant source and tests; describe the smallest safe change and identify regressions to guard against.
2. Work in a separate branch/fork. Prefer a focused diff over rewriting entire files. Keep names and UI language consistent with existing code.
3. Edit original content-reader modules, not the generated `src/content/snapshot.bundle.js`. Regenerate with `npm run build` and commit the regenerated file if it changes.
4. Run `npm test` and relevant synthetic browser tests as described in CONTRIBUTING.md. Do not call real paid APIs in tests. Report checks you could not run.
5. Update documentation for changed behavior; do not bump release versions or publish releases without maintainer approval.
6. Summarize changed files, behavior, tests, limitations and any manual verification required. Open a Pull Request against upstream `main`.

When using a chat-only assistant, supply the source archive or relevant files plus these instructions. Ask it to return a patch/diff, not to assume access to this repository or execute commands on your machine.
