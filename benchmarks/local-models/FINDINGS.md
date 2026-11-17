# Local models — findings

Machine: M1 Max, 64 GB. Harness: `run.ts` (10 tasks: 5 basic, 5 full). Temperature 0.2, 3 runs each.

## Qwen3.5-4B (Q4), MLX (mlx-lm 0.32.2) vs llama.cpp (llama-server, -fa on)

| | MLX | llama.cpp |
|---|---|---|
| Basic | 15/15 | 15/15 |
| Full | 14/15 (11/15 before the max_tokens fix) | 14/15 |
| debug-from-error | 2/3 | 2/3 |
| Invalid tool calls | 0 | 0 |
| Decode tok/s (median per task) | ~75–160 | ~47–131 |
| First-token latency, short tasks | ~1–3.7 s | ~2.6–4.8 s |
| 60k-token lookup | 453 s | 530 s |
| Memory (phys_footprint) | 8.4–9.2 GB peak at 60k ctx, grows on demand | 12 GB with 131k ctx preallocated |

- **Decision: MLX.** Same task quality, faster decode and first token, memory grows only with use.
- The earlier MLX gap was the harness: mlx_lm.server caps replies at 512 tokens unless the request
  sets max_tokens, which truncated Qwen3.5's reasoning. The provider must always send max_tokens.
- Prompt processing is ~150–170 tok/s on M1 Max for both: a 60k-token first turn takes minutes.
  The provider must keep context small and reuse the server's prompt cache across turns.
- Qwen3.5-4B is a viable 8–16 GB tier model: all basic tasks, nearly all full tasks.

## Qwen3.8-27B (MLX 4-bit, 16.1 GB) — 2026-11-17, M1 Max 64 GB

| Runs | Basic | Full | Peak memory | Decode tok/s | 60k lookup |
|---|---|---|---|---|---|
| 3 | 15/15 | 15/15 | 26–27 GB | ~8–30 (median ~11) | ~2310–2450 s |

Perfect score, but slow: decode ~11 tok/s and a 60k-token first turn takes ~40 min on M1 Max.
Fits the 32 GB+ tier on memory; usable only with compact context and prompt-cache reuse.
