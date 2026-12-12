import { Effect } from "effect";
import { RemoteRelayConnection } from "./relayConnection";
import { RelayFrameType } from "./relayProtocol";
import { makeRelaySessionStart } from "./relaySessionStart";
import { RelaySessions } from "./relaySessions";
import type { RelaySocketEvent } from "./relaySocket";
import type { RelayReconnectState } from "./reconnect";

/** A connection owns exactly one router; reconnect joins it before replacing it. */
export function makeSessionRelay(
  input: Parameters<typeof makeRelaySessionStart>[0] & {
    url: string;
    deviceToken: string;
    signal: AbortSignal;
    observeSocket: (event: RelaySocketEvent) => void;
    observeReconnect: (state: RelayReconnectState) => void;
    observeFailure: (error: unknown) => void;
  },
) {
  return Effect.gen(function* () {
    const start = yield* makeRelaySessionStart(input);
    const run = Effect.runPromiseWith(yield* Effect.context<never>());
    let owner: RelaySessions | undefined;
    return new RemoteRelayConnection({
      url: input.url,
      deviceToken: input.deviceToken,
      signal: input.signal,
      observe: input.observeSocket,
      observeReconnect: input.observeReconnect,
      onFrame: (frame) => {
        owner?.receive(frame);
        return undefined;
      },
      onOpen: (socket) => {
        const reconciliation = new AbortController();
        let reconcilePending = true;
        const reconciled = run(input.registry.reconcile, { signal: reconciliation.signal }).catch(
          (error) => {
            if (!reconciliation.signal.aborted) {
              try {
                input.observeFailure(error);
              } catch {
                /* Diagnostics do not own work. */
              }
            }
          },
        ).finally(() => {
          reconcilePending = false;
        });
        const sessions = new RelaySessions({
          start: start(socket),
          closePeer: (sessionId, peerId) =>
            socket.send({
              type: RelayFrameType.CLOSE,
              sessionId,
              peerId,
              payload: new Uint8Array(),
            }),
          observeFailure: input.observeFailure,
        });
        owner = sessions;
        return async () => {
          if (owner === sessions) owner = undefined;
          reconciliation.abort();
          const startedAt = Date.now();
          // A teardown that never settles keeps the reconnect loop from retrying,
          // so report what it is still waiting on.
          const stall = setInterval(() => {
            try {
              input.observeFailure(
                new RelayTeardownStalled({
                  elapsedMs: Date.now() - startedAt,
                  pendingSessions: sessions.pending(),
                  reconcilePending,
                }),
              );
            } catch {
              /* Diagnostics do not own teardown. */
            }
          }, RELAY_TEARDOWN_STALL_MS);
          try {
            await Promise.all([sessions.close(), reconciled]);
          } finally {
            clearInterval(stall);
          }
        };
      },
    });
  });
}

export const RELAY_TEARDOWN_STALL_MS = 10_000;

export class RelayTeardownStalled extends Error {
  override readonly name = "RelayTeardownStalled";
  constructor(
    readonly detail: {
      elapsedMs: number;
      pendingSessions: string[];
      reconcilePending: boolean;
    },
  ) {
    super(
      `Relay teardown still waiting after ${detail.elapsedMs}ms: ` +
        `${detail.pendingSessions.length} session(s) [${detail.pendingSessions.join(", ")}], ` +
        `reconcile ${detail.reconcilePending ? "pending" : "done"}`,
    );
  }
}
