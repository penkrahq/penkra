# P27: WAL and snapshot observations (2026-10-28)

Read-only investigation; no checkpoint, live database modification, or cleanup was performed.

At approximately 05:58 MDT, the Production database file was 4,016,795,648 bytes and its WAL was 3,920,039,952 bytes. `lsof` reported the Production server process (PID 61223) holding both files; it did not identify an individual transaction or prove which reader holds a WAL snapshot. File size alone does not establish how many WAL frames are uncheckpointed: SQLite can retain allocated WAL space for reuse. The cause of the large WAL remains unproven. Do not infer a stuck reader or truncate it on this evidence.

The already-existing offline v214-to-v215 migration snapshot was inspected via `mode=ro&immutable=1`; its `PRAGMA quick_check` returned `ok`. It is a historical snapshot from 2026-10-26, not a current Production copy and does not include subsequent writes. Its `dbstat` accounting was:

| Object | Bytes |
| --- | ---: |
| thread_items | 3,398,561,792 |
| thread_items_search_data | 249,171,968 |
| sqlite_autoindex_thread_items_2 | 74,067,968 |
| idx_thread_items_turn_seq | 71,467,008 |
| sqlite_autoindex_thread_items_1 | 40,316,928 |
| idx_thread_items_thread_seq | 40,316,928 |
| idx_thread_items_turn_text | 8,069,120 |

The snapshot page size was 4,096 bytes, page count 951,459, and freelist count zero. These figures identify the largest historical objects; they do not establish current database composition or authorize deleting rows. The plan still requires an appropriately consistent current copy and evidence that identifies the checkpoint/reader behavior.

A full `thread_items` scan of that same snapshot grouped by `kind` counted 638,394 tool rows with 2,616,766,877 bytes of `data` and 52,485,702 bytes of `text`; 92,088 text rows with 52,673,540 bytes of `text` and 6,666,228 bytes of `data`; and 31,639 user rows with 35,651,476 bytes of `text` and 2,184,139 bytes of `data`. These are SQLite `length()` values, not physical page accounting, and do not distinguish retained output from other tool metadata. No row content was exported or deleted. The remaining kinds were notice 6,763, turn 43,302 and question 252. The scan supports investigating tool data composition on a current consistent copy; it does not show what can safely be removed.

## Follow-up: what file size and logs establish

The inspected source configures `locking_mode=EXCLUSIVE` and WAL on the application connection (`apps/server/src/persistence/Layers/Sqlite.ts`). In the 2026-10-28 live observation, `lsof` showed PID 61223 holding the database and WAL; there was no `state.sqlite-shm` pathname in the directory. This is consistent with the configured exclusive mode, but it is not a measurement of outstanding frames or proof of the installed binary's exact connection state.

A disposable local SQLite fixture using exclusive locking, WAL, and the SQLite default 1,000-frame autocheckpoint grew its WAL to 4,128,272 bytes. A passive checkpoint returned `(busy=0, log=438, checkpointed=438)`, yet the WAL remained 4,128,272 bytes after that checkpoint and after the next write. This demonstrates on a separate fixture that physical WAL size can persist after all reported frames are checkpointed. It does not measure Production's checkpoint progress.

The current Production `server.log` records completed connection holds on 2026-10-28 at 09:02:30–09:02:37 UTC (6,521 ms) and 10:00:25–10:00:32 UTC (6,404 ms). The logger emits on release, so those records establish that those transactions ended; they cannot rule out another currently open transaction, identify the responsible operation, or establish a checkpoint failure. The surrounding lifecycle messages are temporal context, not proof of causation. Older log records likewise do not establish the current cause. More direct instrumentation of checkpoint results and transaction lifetime in a controlled environment is needed before changing the plan or Production.

An exploratory sample of the first 5,000 non-null tool `data` rows in the historical snapshot was not randomized and must not be generalized to the whole database. All 5,000 were JSON objects with a `payload.data` object. Serialized values under `payload.data.item` appeared in 4,534 rows and totaled about 12.0 MB; `payload.data.rawOutput` appeared in 2,530 and totaled about 4.7 MB. These field-level sizes were computed by serializing parsed JSON, so they are approximate and can overlap conceptually; no content was exported. This directs a future full, current-copy analysis toward the structure and retention of tool payloads, without assuming that these values are redundant or disposable.
