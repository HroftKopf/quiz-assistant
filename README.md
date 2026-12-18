# Quiz Assistant

A Chrome/Chromium Manifest V3 extension for permitted practice quizzes. It reads visible questions, connects to configurable AI providers or a local answer bank, and displays recommendations on the page and in the side panel.

**Version:** 0.17.0 · JavaScript ES modules

## Install (Windows, Linux, macOS)

1. On GitHub, click **Code → Download ZIP** (or [download the main branch ZIP](https://github.com/HroftKopf/quiz-assistant/archive/refs/heads/main.zip)) and extract it to a permanent folder. The source includes the prebuilt bundle and can be installed directly.
2. Open `chrome://extensions/` in Chrome/Chromium 116 or later.
3. Enable **Developer mode**, click **Load unpacked**, and select the extracted folder containing `manifest.json`.
4. Open Quiz Assistant (Q), configure your own API provider, model and key, and save. Allow access to the selected API endpoint if prompted.
5. Open an authorized practice page and click Q. Automatic analysis is enabled by default with a configured provider; disable it if you do not want paid requests.

No Node.js, Python, terminal commands or build required for installation. Do not delete the extracted folder. To update, replace its contents and reload the extension in `chrome://extensions/`.

## Features

- Single and multiple choice, true/false, text and command questions.
- Visible DOM/text extraction, accessible frames, open Shadow DOM and supported mathematical notation.
- DeepSeek, OpenAI, Anthropic, Gemini (OpenAI-compatible), OpenRouter, Ollama and custom compatible endpoints.
- Optional offline JSON answer bank (`bank-example.json`).
- Green/amber recommendations, automatic analysis queue, caching and diagnostics.

## Development

```sh
npm run build
npm test
```

Browser tests require Python, Playwright and Chromium (`python tests/test_browser.py`). See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and testing. The prebuilt content bundle is included.

## Contributing / Для разработчиков

Use a fork and Pull Request; direct write access to upstream is not required. The repository is self-contained: start with [AGENTS.md](AGENTS.md) (all coding assistants), [ARCHITECTURE.md](ARCHITECTURE.md) (project context), and [CONTRIBUTING.md](CONTRIBUTING.md) (development, tests, and an AI-assistant prompt).

Для правок с Claude, ChatGPT или другим ИИ достаточно исходников и этой документации. Старый чат не нужен. Русская инструкция для разработчиков — в конце CONTRIBUTING.md.

## Privacy and limitations

Cloud providers receive extracted question text and options; requests may cost money. API keys are stored in the browser profile without extension-level encryption. Do not share keys or commit private answer banks. Green highlighting is not a guarantee of correctness. The extension does not submit answers or fill text fields automatically. Use only where external assistance is allowed. No OCR or access to inaccessible frames or closed Shadow DOM.

See [README.txt](README.txt) for Russian documentation and changelog.
