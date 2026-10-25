# P30 stop ownership investigation, 2026-10-25

Investigation only. No runtime behavior, installed app, live thread or Production
database was changed. P30 is not fixed by this evidence.

## Permanent stopping state reproduced

An isolated `ThreadRuntime` is first admitted with `lease.commit()`. Its adapter's
`stopSession` returns a controlled `ProviderAdapterProcessError`. Calling
`runtime.stop(..., () => runtime.dispose(...))` fails and leaves `state=stopping`.
The P30 assertion that it must become `none` fails for Codex, Claude and OpenCode.
The corresponding `ensure` refusal is present in the current source, independently
of any installed provider command or actual process failure.

Three temporary desired-behavior regression cases failed on exactly that state
assertion. No shipped code was modified to make them pass. Those unimplemented
cases were removed when the plan contradiction below was found; the existing
runtime test file is unchanged. Their essential reproduction is:

```ts
yield * runtime.ensure(thread, provider, (lease) => Effect.sync(lease.commit));
yield *
  Effect.result(
    runtime.stop(thread, "selection-change", () =>
      runtime.dispose(failingStopAdapter, thread, "selection-change"),
    ),
  );
expect(runtime.state(thread)).toBe("none"); // actual: stopping, for all 3 providers
```

## Existing generation check is not a sufficient replacement boundary

P30 assumes that detaching a failed shared-process session allows a replacement
to reuse its native conversation and that `observe` drops all its late events.
The current Codex route does not preserve the old generation at wire ingress.

`CodexAppServerManager.handleStdoutLine` calls `findContext` with the notification's
native conversation ID. `findContext` selects the presently attached context.
`handleServerNotification` then stamps that context's `lifecycleGeneration` on
the event. CodexAdapter's `runtimeEventBase` retains this stamp unchanged.

A bounded, in-memory diagnostic invoked those actual manager methods with a
delayed `turn/started` frame for `native-old` and the old turn ID, after attaching
a replacement context. It then passed the emitted generation/turn fields through
the exact `turn.started` shape used by the adapter to `ThreadRuntime.observe`.
No CLI or process was spawned. The controlled results were:

| Replacement native ID  | Emitted notifications | Stamp                            | Resulting owner state |
| ---------------------- | --------------------: | -------------------------------- | --------------------- |
| `native-old` (reused)  |                     1 | replacement's current generation | `running`, old turn   |
| `native-new` (control) |                     0 | none                             | `ready`               |

The manager also changes the replacement's own active native turn to the old turn
in the reused-ID case. Thus a comparison of Penkra generation strings cannot
reject this frame: it has already been labeled with the replacement's generation.
This is a controlled routing mechanism, not proof of a particular historical
Production occurrence, nor a reproduction of real CLI stop timing. The OpenCode
equivalent has not been established by this Codex diagnostic.

## Native cleanup facts

- Codex `stopSession` awaits interrupt/unsubscribe and a close notification. On
  failure it currently only deletes the close waiter; `finishThreadClose` may not
  run. Detached-state cleanup must be addressed, not only the owner enum.
- OpenCode deletes its session entry only after context stop completes. Scope
  cleanup and shared-process isolation must be retained on failures.
- Claude already has supervised TERM-to-KILL process-tree teardown with exit
  proof. If teardown cannot prove exit, its context remains so a replacement
  cannot overlap an unproven old process. Clearing the higher-level owner enum
  must not discard that OS resource ownership or pretend SIGKILL succeeded.

The scratch diagnostic was removed after capturing this evidence. The plan needs
to resolve the uncertain native-conversation boundary before implementation;
simply removing the refusal would not establish P30's promised isolation.

After removing the temporary probes, the unchanged `ThreadRuntime.test.ts`
baseline passed all 12 tests. `bun fmt`, `bun lint` (0 errors; 870 existing
advisory warnings), `bun typecheck` (11 tasks successful) and `git diff --check`
passed. These baseline checks do not assert the new P30 behavior is implemented.
