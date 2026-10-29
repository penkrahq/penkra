# Draft selection review, 2026-10-29

Plan item A remains open. The web draft actions store model and connection picks in `modelSelectionByProvider` and `connectionSelectionByProvider` (`apps/web/src/composerDraftActions.ts:881-934`); draft persistence serializes those maps (`apps/web/src/composerDraftPersistence.ts:876-914`). Server selection resolution chooses an explicit requested selection first, then the draft, then the thread's existing selection (`apps/server/src/cleanCore/threadDraft.ts:115-145`).

At turn admission, `ProviderThreadSwitchCoordinator.ts:289-309` calls `commitThreadTurnSelection` inside a transaction when the delivery is not a native steer. Its single SQL update assigns `connection_id`, `model`, and `native_state_id` together (`threadTurnSelection.ts:35-44`). `threadFixtures.ts:65-70` also contains writes to selection columns, but it is fixture code; a source search found no non-test imports of that file. These observations support parts of item A but do not prove the runtime behaviors.

Still unverified: pick without send and reload against a running app, preservation of a running turn when a pick changes, interruption and delivery on a different account for “now,” and a comprehensive inventory of writes outside cleanCore. No provider turn or production state was changed during this review.
