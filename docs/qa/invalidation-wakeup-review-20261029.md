# Invalidation wake-up review, 2026-10-29

The current `apps/server/src/cleanCore/invalidationHub.ts` waits for an event, not a timer. Each subscriber owns a one-element sliding Effect `PubSub` and a map of pending values keyed by `keyOf`. `publish` updates that map and calls `PubSub.publishUnsafe`; the stream waits in `PubSub.take`, then drains the pending map. A burst can coalesce values for the same key through the configured merge function, while one wake-up is sufficient to prompt a drain of all pending keys. The optional initial marker is emitted only after the subscriber is registered. Closing the hub or releasing the stream shuts down the subscriber's PubSub.

There is no sleep, interval, debounce deadline, or polling loop in this hub. This is a source review of the shared invalidation mechanism used by the thread store, provider catalog and usage services; it is not a live stress test or an assertion that callers cannot schedule their own work separately.
