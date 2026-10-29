# Streaming find results, 2026-10-29

P42 replaces the previous coordinator timeout and its timeout UI with progressive results. A standalone diagnostic using the actual `FindCoordinator` registered a two-match surface and a surface whose promise remained unresolved. The first surface became active, the state kept `pending: true`, and `next()` advanced to the second match. Changing the query started a new generation with two one-match surfaces; resolving the old outstanding search afterward did not alter the new count. Clearing the query reset the state. This exercises coordinator behavior with controlled surfaces, not a mounted App tab or the rendered spinner.

The coordinator and PDF-specific timeout were removed; the planner's counter and spinner are in `ChatSearchBar.tsx`. The planned check with an actual App tab that never answers and visible transcript navigation remains unverified.
