# Local models — findings

Machine: M1 Max, 64 GB. Harness: `run.ts` (10 tasks: 5 basic, 5 full). Temperature 0.2, 3 runs each.

## Qwen3.5-4B (Q4), MLX (mlx-lm 0.32.2) vs llama.cpp (llama-server, -fa on)

| | MLX | llama.cpp |
|---|---|---|
| Basic | 15/15 | 15/15 |
| Full | 11/15 | 14/15 |
| debug-from-error | 0/3 | 2/3 |
| Invalid tool calls | 0 | 0 |
| Decode tok/s (median per task) | ~75–160 | ~47–131 |
| First-token latency, short tasks | ~1–3.7 s | ~2.6–4.8 s |
| 60k-token lookup | 453 s | 530 s |
| Memory (phys_footprint) | 3.6 GB after 60k ctx, grows on demand | 12 GB with 131k ctx preallocated |

- MLX is faster and lighter; llama.cpp solved more agent tasks. The gap is concentrated in
  multi-step debugging — investigate whether it is sampling defaults or the chat/tool template in
  mlx_lm.server before choosing.
- Prompt processing is ~150–170 tok/s on M1 Max for both: a 60k-token first turn takes minutes.
  The provider must keep context small and reuse the server's prompt cache across turns.
- Qwen3.5-4B is a viable 8–16 GB tier model: all basic tasks, most full tasks.
