# Agent instructions — NFT Radar

Read `PROJECT_SPEC.md` before changing code. It is the product and engineering specification, including prioritized implementation prompts. Read the current source and tests; do not assume planned features exist. The latest implementation is v0.4.0. Older README sections are historical.

- Product: private, read-only Telegram collectible-gift research bot. TypeScript, Node.js >=22.13, SQLite, Docker. Keep runtime lightweight; justify new dependencies. English-only bot UI, short messages, inline buttons, pagination and edit-in-place navigation. Never flood the chat.
- Never fabricate market data, credentials, APIs, fills, probabilities, tests or profitability. Label demo data; never alert from it. Missing required data must suppress signals. Distinguish missing from zero and asking price from actual sale/bid.
- No automatic buying, wallet signing, seed phrases or private keys. Owner-only private chat authorization for commands and callbacks. Secrets only in environment variables; redact logs. No bypass of provider access controls or terms.
- Work in small vertical slices. Inspect existing modules, preserve working behavior, add tests and update README plus the status section of PROJECT_SPEC.md. Prefer documented APIs and explicit provider contracts. Do not add a provider merely by guessing its endpoints.
- Run `npm test` and, after installing dev dependencies if available, TypeScript type checking. Report actual outputs and blockers; do not claim live integration without a real authorized test. Add deterministic fixtures and temporal leakage tests for all research changes. No network-dependent unit tests.
- Do not silently change strategy assumptions, fee schedules, currency conversion, or risk limits. Make them versioned, configurable and documented. Never describe an opportunity score as probability of profit.
- Git: intended repository `https://github.com/its-hesam/NFT-RADAR`. Verify remote and branch; do not force-push or publish secrets. Commit focused changes; push only when requested and authorized. Previous connector writes returned 403; local authenticated git may be used when available.

Start by following Prompt 0 in PROJECT_SPEC.md, then select the highest-priority unfinished milestone. Report concise progress, changed files, tests and remaining blockers.
