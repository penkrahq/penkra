# OpenCode 2 spike (2026-12-07), evidence only

`steer-spike.mjs <dir> <steer|queue|interrupt>` starts a downloaded `opencode` v2.4.5 binary (`<dir>/bin/opencode`, with `home/` and `work/` beside it) against a mock OpenAI-compatible model and drives the new `/api` surface: create a session, prompt, a second prompt with `delivery: "steer"` or `"queue"`, or `interrupt`, while it prints the `/api/event` stream. It is not a test and nothing imports it; the provider contract tests replace it when the adapter moves to OpenCode 2.

Observed with a 12-word, one-step mock turn: both deliveries land after the running step ends, as the next model request (`users=["FIRST","SECOND"]`); `interrupt` answers `{"interrupted":true}` and emits `session.execution.interrupted`. A multi-step (tool) turn is still needed to tell steer from queue.
