# Contributing

Contributions are welcome via fork and pull request. Read [AGENTS.md](AGENTS.md) for shared project rules and [ARCHITECTURE.md](ARCHITECTURE.md) for the code map. Maintainers review changes before merging to `main`.

## Start a contribution

1. Sign in to GitHub and fork [HroftKopf/quiz-assistant](https://github.com/HroftKopf/quiz-assistant).
2. Clone your fork and create a feature branch (replace YOUR-USERNAME):

```sh
git clone https://github.com/YOUR-USERNAME/quiz-assistant.git
cd quiz-assistant
git switch -c fix/describe-the-change
```

3. Make the smallest change that solves the issue. Run the tests below.
4. Commit, push your branch to your fork, then open a Pull Request to `HroftKopf/quiz-assistant:main`.

```sh
git add -A
git commit -m "Fix: describe the change"
git push -u origin fix/describe-the-change
```

Never commit a real API key, browser storage, user data, paid service credentials, private answer banks or copies of logged-in pages. Check `git diff --cached` before committing. If you want commits linked to your GitHub profile without exposing your personal email, use the GitHub-provided noreply commit address in your local Git config.

## Development and testing

Node.js 22+ is recommended; the project has no npm dependencies.

```sh
npm run build
npm test
```

The build produces `src/content/snapshot.bundle.js`. Fix original modules, regenerate the bundle and include it in the diff. If you only change documentation, the bundle should not change.

The optional browser regression suite uses local synthetic pages and Python 3 + Playwright + Chromium. With a Linux system Chromium available at `/usr/bin/chromium`:

```sh
python3 -m pip install playwright
python3 tests/test_browser.py
```

Or use a virtual environment and Playwright's browser (on Linux/macOS, may require additional OS libraries):

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
CHROMIUM="$(python -c 'from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()')" python tests/test_browser.py
```

On other platforms set the `CHROMIUM` environment variable to the browser executable path. The Python suite checks DOM parsing and highlighting on synthetic pages, not full installed-extension E2E behavior. All automated checks avoid live paid APIs; manual tests should use the offline bank or a mocked/local provider on an authorized practice page.

## AI-assisted development (any assistant)

**Claude Code / Codex / IDE assistants:** open the repository folder; ask the assistant to read AGENTS.md and ARCHITECTURE.md before making changes. CLAUDE.md and the Copilot instructions point back to the same project brief.

**Claude / ChatGPT / other chat clients:** download the repository ZIP from GitHub or upload only the relevant source files, along with AGENTS.md and ARCHITECTURE.md. Some chat clients cannot open arbitrary repository URLs or exceed upload/context limits; in that case send the files named in the architecture map, plus the failing test/diagnostic. Do not provide API keys or private pages.

Suggested request:

> Read AGENTS.md and ARCHITECTURE.md first. I want to change [describe the problem and expected behavior]. Find the responsible modules, propose a minimal patch, explain how to test it, and preserve the existing privacy, provider and highlighting contracts. If you do not have file-editing access, return a unified diff.

Review generated changes yourself before applying/pushing. The repository is authoritative; old chat history is not required.

## Pull Request checklist

- Explain the issue, expected behavior, and changes.
- Add a regression test for behavior changes when possible.
- Report test results and checks you could not run.
- Include updated generated bundle if applicable.
- Redact private data from screenshots/diagnostics and verify the diff.
- Do not merge your own change directly into upstream main.

## Со стороны друга (быстрый старт)

Сделай Fork репозитория, скачай исходники своего форка и передай в Claude или любой другой ассистент папку проекта либо ZIP и файлы AGENTS.md / ARCHITECTURE.md. Опиши конкретную проблему и попроси подготовить минимальный патч с тестами. Применённые правки отправь в отдельную ветку своего форка и открой Pull Request. Владелец проверит изменения и решит, сливать ли их в main. Старый чат не нужен.
