# NFT Radar — Product specification and agent roadmap

Version baseline: v0.4.0 Alpha. This document is a handoff to Codex or another coding agent, not a claim that all requirements are implemented. English UI and documentation; user-facing reports should be compact. Primary goal: detect credible early demand for Telegram collectible gifts before price repricing, maximizing net risk-adjusted return rather than number of alerts or headline win rate. No guaranteed profits.

## 1. Current repository and status

| File | Responsibility / actual baseline |
|---|---|
| src/main.ts | Telegram polling, commands, callbacks, alerts and navigation |
| src/ui.ts | Compact UI helpers and pagination |
| src/engine.ts | Snapshot/Signal types and legacy scoring |
| src/alpha.ts | Active deterministic Alpha scoring, coverage and vetoes |
| src/replay.ts | Historical floor-based simulation, not executable fills |
| src/store.ts | SQLite persistence |
| src/feed.ts | Normalized external feed ingestion |
| src/portals.ts | Separate optional Portals market view, live unverified |
| src/advanced.ts | Manual rarity/net-return utilities and wallet-event aggregation |
| src/demo.ts | Fictional local demo |
| test/ | Existing unit tests |
| .env.example, Dockerfile, compose.yaml | Configuration and deployment |

Implemented baseline: ranking, watchlist, manual portfolio, alert throttling, compact menus, heuristic Alpha and replay. Not implemented/verified: comprehensive live market ingestion, item-level fair value, live wallet tracking, adaptive calibration, executable backtests, real Telegram integration tests. Existing README has chronological sections; v0.4 supersedes older scoring and alert assumptions. GitHub push previously blocked by 403. Do not claim those blockers resolved without evidence.

## 2. Product UX

Home: Trending / Early Signals / Market / Price Gaps / Watchlist / Portfolio / Backtest / Alerts / Status. Extend with Search, NFT Details, Settings and Signal History only when backed by working handlers. Show at most five entries per page. Prefer editing a single message; handle stale callbacks and unchanged edits gracefully. Buttons: Details, Best Price, Watch, Chart, Back, Next. Use concise English, currency labels, source and timestamp. Charts optional; provide text fallback. Example (fictional):

```
💎 Early trend · Example Gift
Score 84/100 · Data 91/100
Floor 12 TON · Sales +65%
Risk: Moderate · 24h demand rising
[Details] [Best Price] [Watch]
```

Details shows reason codes, warning flags, comparable sales, observed spread, fees, uncertainty, holding horizon and invalidation triggers. Distinguish WATCH, RESEARCH CANDIDATE, REJECTED and DATA UNAVAILABLE. Never call a candidate a guaranteed buy. Deduplicate across markets where possible; default max five alerts per rolling 24h, 24h cooldown, pause/resume, configurable budget and quiet hours. No signal is an acceptable outcome.

## 3. Data architecture and providers

Separate provider adapters from normalization, storage, feature computation, scoring, execution simulation and Telegram presentation. Suggested interfaces: capabilities(), health(), fetchCollections(), fetchListings(cursor), fetchSales(cursor), fetchTraits(), fetchBids() where documented. Return typed records with provenance, asOf, currency, event ID and capability flags. Optional capabilities must not silently return fabricated zeros. Use pagination, cursor persistence, bounded concurrency, timeout, exponential backoff with jitter, Retry-After, circuit breaker and idempotent upserts. No unauthorized scraping or private API workarounds. Prefer five-minute polling only within provider quotas; use incremental updates and avoid overlapping scans.

| Provider | Intended path / prerequisite |
|---|---|
| MarketApp | Verify official docs, token and actual endpoints; implement adapter |
| Portals | https://docs.portals.tg/developers/api/ ; Partner API key, separate GRAM market view currently |
| MRKT | Verify official authorized data access before coding |
| Tonnel | Verify official authorized data access before coding |
| Getgems | Verify documented marketplace API and on-chain coverage |
| Fragment | Authorized data and verifiable on-chain events; confirm sale semantics |
| Telegram Market | Official Telegram API documentation and authorized session if required; Bot API alone may be insufficient |
| Gates Market | Verify official authorized access |
| SalesTracker | Investigate licensed/authorized aggregator access; public website does not establish API permission |
| TON API | https://docs.tonconsole.com/tonapi/rest-api/nft/ ; on-chain events only; transfers are not necessarily sales |

Do not assume market names, currency units, availability, fees or API versions remain current. Check documentation at implementation time. Build one working adapter first, add others independently, and expose coverage per source in /status. No promise of full market coverage. User must supply authorized keys locally. For off-chain venues without unique buyer identities, mark breadth unknown; never invent it. Preserve v0.4 hard gate until an independently validated alternative model is introduced.

Current normalized feed: HTTPS JSON array of `{collection, market, floor, volume24h, sales24h, buyers24h?, timestamp}` in TON; timestamp Unix milliseconds. Optional FEED_TOKEN. Do not sum overlapping rolling 24h windows. Extend with canonical collection ID, item ID / gift serial, chain address if available, model/backdrop/symbol IDs, original currency, amount in integer smallest units, completed sale status, event time, observed time, source ID, buyer/seller only when legitimately available, listing/bid status, fee schedule version, raw provenance. Deduplicate canonical sale events across providers, never conflate identical price/time with proof of identity. Use exact arithmetic for money. Keep original units; TON, GRAM, Stars and fiat are not interchangeable; conversion requires timestamped verifiable rate and documented uncertainty. Never infer executed sales from asking prices or transfers. Validate freshness, timestamps, finite values, integer counts, consistent traits, duplicate IDs and impossible quantities. Preserve gaps and outliers for audit; quarantine suspect records.

## 4. Alpha research strategy

Baseline in `src/alpha.ts` (source of truth): demand 28%, historical baseline acceleration 22%, restrained price movement 18%, buyer breadth 17%, liquidity 15%. Compare rolling 24h values with approximately 24h prior and median of daily observations from up to 14 days. Coverage separately incorporates history, buyers, 4h snapshot, peer quote and recent samples. Defaults: score >=75, coverage >=75, >=15 current sales, >=7 baseline days, known buyers, 4h history, positive volume and sales growth. Veto price increase >18%/24h or >12%/4h, decline >10%/24h, buyers/sales <0.35, extreme volume-sales divergence, peer premium >15%, over budget. Assumed costs 2% entry, 5% exit and 0.1 TON transfer are placeholders, not official fees. Inspect tests and code before modifying.

Target feature groups:
- Demand acceleration: robust log growth, sale count and distinct buyer change, compare 1h/4h/24h/7d/30d where nonoverlapping events exist; robust median/MAD, seasonality-aware baselines; distinguish a few expensive trades from broad demand.
- Supply pressure: active listings, new listings, delistings, sale/listing ratio, floor depth, inventory concentration, unlocks and supply changes. Delisting is not a sale.
- Liquidity: completed sales, verified executable bids, depth, spread, turnover, estimated time to exit and probability of fill derived only from valid observations; thin markets require abstention.
- Fair value: hierarchical robust comparable-sale model, collection + trait effects + interactions where support exists; shrink rare traits toward collection baseline; use recency and comparable sample counts; report prediction intervals. Rarity percentages are marginal, not joint probabilities or proof of higher price.
- Manipulation risk: concentration, repeated counterparties, circular trades, abrupt floor changes, stale listings and cross-market divergence. Flag suspicious patterns, not accusations. Missing identities limit detection.
- Smart money: use verified on-chain sales, deduplicate events, follow broad accumulation and wallet cohorts defined using past data only; do not equate wallet address with a person or infer off-chain ownership.
- Market regime and seasonal effects: broad market liquidity/returns and TON exposure, historical holiday windows; require out-of-sample evidence, not calendar hype.
- Cross-market opportunities: match exact NFT or comparable traits, verify transferable inventory and executable exit; subtract marketplace fees, royalties, gas, transfers, currency spread, slippage and latency. Asking-floor gap alone is not arbitrage.

Target model: interpretable robust baseline first; compare regularized logistic or tree-based models only after adequate labelled data. Define labels using next observable entry, executable exit where available, fixed 24h/72h/7d horizons, net return after all costs and unresolved/censored cases. Separate expected net return, downside, data confidence and calibrated probability (only if calibration validated). Rank by conservative expected net return and liquidity subject to risk limits, not by raw rarity. Version features, model, thresholds and fee assumptions. Never fit or tune on final holdout. Prefer no candidate when evidence is inadequate. Adaptive weights must be bounded, validated offline and promoted only when beating baseline; retain rollback. No live self-modification based on a few wins.

## 5. Risk, evaluation and operations

Manual research only. Add configurable per-item and total budget, maximum concurrent paper positions, correlated collection exposure, max holding horizon, loss limits and liquidity threshold. Exit evaluation: thesis deterioration, time expiry, target/stop policy and executable price where observed; illiquid NFT stop losses cannot guarantee execution. Record each emitted and rejected candidate with feature snapshot, model version, reason, fees and future outcomes. Separate TON returns from fiat returns.

Backtesting: chronological walk-forward with purging/embargo for overlapping label windows; fit preprocessing only on train; compare against simple baselines and a no-trade benchmark. Include delisted/failed collections, realistic delays, availability, bid/ask, fees and uncertain fills. No future data, survivorship bias or repeated entry at the same quote. Unresolved positions reported separately, not wins. Baseline replay uses next quote, 72h hold and haircuts; it is not proof of real execution. Paper trading before any reliance on signals. Report sample size, win rate with uncertainty, net expectancy, median return, profit factor, drawdown, coverage, turnover, holding time, failed fills, fees and calibration metrics when appropriate. Use block bootstrap or scenario stress tests respecting dependence; do not overstate confidence. No target win percentage without evidence.

Store migrations, indexes, dedup constraints, transaction boundaries, backup/restore, retention and source health. Owner-only private chat, callback authorization, rate limit, sanitize provider strings, avoid secret logs, verify HTTPS, cap response size, validate external URL configuration. Run single instance per bot token unless architecture changes. Add structured logs, health status, last successful sync, lag, failed scans, counts and alert suppression reasons. Docker persistent volume and restart policy. No secrets in repository or test fixtures.

## 6. Copyable implementation prompts (execute in order)

### Prompt 0 — Audit and plan
Read AGENTS.md, PROJECT_SPEC.md, README and all source/tests. Run baseline tests. Identify actual vs intended capabilities, security issues and inconsistencies; create a prioritized checklist with dependencies. Fix critical correctness issues before adding features. Update status with evidence. Do not rewrite working modules wholesale.

### Prompt 1 — Reliable live data
Implement provider contracts and normalized event/listing/snapshot schemas, migrations, idempotency, provenance, exact currency units, freshness, retries and source health. Verify official MarketApp and Portals docs and implement one authorized end-to-end adapter at a time. Preserve separate currency views. Add fixture-based contract tests, malformed payload, pagination, timeout and rate-limit tests. If keys are unavailable, deliver tested adapters with explicit unverified status and exact setup instructions; do not invent endpoints.

### Prompt 2 — Expand market coverage
Evaluate MRKT, Tonnel, Getgems, Fragment, Telegram Market, Gates and SalesTracker documented access. Implement only supported capabilities. Add canonical collection/item mapping and cross-provider deduplication. Surface coverage and missing fields. Add TON API verified sale-event ingestion and tests distinguishing transfers and purchases. No credentials in code. Update provider matrix and README.

### Prompt 3 — Alpha features and valuation
Implement robust demand, supply, liquidity, fair-value, trait and manipulation modules as pure functions. Add explicit missing-data behavior and conservative confidence gates. Build wallet cohort aggregation from verified sale events only. Add exact-item/comparable filters and net price-gap analysis. Preserve legacy Alpha for benchmark. Test edge cases, rare traits, thin market, repeated trades, stale/future observations and currency mismatch. Do not claim profitability.

### Prompt 4 — Research validation and adaptive engine
Build event-time historical replay and paper ledger with realistic execution constraints and complete outcome tracking. Implement walk-forward/purged validation, baseline comparisons, uncertainty and risk metrics. Only train adaptive weights if adequate clean data exists; otherwise ship the evaluation infrastructure and abstain from model claims. Record model versions and rollback. Add deterministic leakage and cost tests.

### Prompt 5 — Telegram UX and risk controls
Integrate only working capabilities into concise English menus and paginated details. Add budget, alerts, watchlist, portfolio, paper trading, signal history and source status. Ensure callback authorization and deduplication, five-alert cap and cooldown. Make unsupported data explicit; no placeholder buttons that pretend to work. Test command/callback rendering, unauthorized access and long provider names.

### Prompt 6 — Production readiness and release
Audit security, dependency versions, migrations, CI, Docker, backup, retention, graceful shutdown and provider failures. Add typecheck and integration tests; run tests and document outputs. Validate live API and Telegram only with authorized local credentials. Update README and status, produce release notes and verify git diff for secrets. Commit and push to authorized repository only when requested; report exact commit or blocker.

## 7. Definition of done and handoff

A milestone is done only when its implementation, deterministic tests, documentation and actual verification status agree. Each agent response should be concise: changes, tests actually run, remaining blockers, next priority. Keep this file current, record decisions and distinguish planned / implemented / live verified / empirically validated. No claim of profitable trading until real out-of-sample evidence and costs support it.
