# Production disk ownership observations, 2026-10-22

This records read-only measurements and source inspection. No Production files
were deleted, moved, copied, or opened as SQLite databases. The registered local
`/status` endpoint reported version `0.14.4` and migration status `ok` (backend
PID 8023). These measurements are not an atomic snapshot: Production was live.

## Allocated storage

One `du -sk` invocation measured the roots below together, with profiles before
native state, so shared hard-linked files contribute once rather than to both.
Values are allocated KiB, not logical file sizes or independently additive
measurements from separate scans.

| Root below `~/Penkra/.penkra/userdata` | Allocated KiB | Directory count |
| -------------------------------------- | ------------: | --------------: |
| provider-connections                   |    53,596,580 |              13 |
| provider-native-state                  |    31,205,588 |             524 |
| thread-workspaces                      |    20,590,292 |             253 |
| provider-runtimes                      |    15,757,972 |     65 versions |
| attachments                            |       502,000 |     not counted |
| logs                                   |       450,416 |     not counted |
| tool-results                           |        88,016 |     not counted |

Runtime version counts: Claude 26, Codex 25, OpenCode 11, Pi 3. The backup
directory's allocated total was zero at this observation. The current database
file's filesystem logical size was 3,659,689,984 bytes; its contents were not
inspected. Available filesystem capacity was approximately 92 GiB.

Across the two Connection-profile Codex session trees, 448 rollout files occupy
26,650,517,504 allocated bytes. Of these, 152 have a single hard link and occupy
2,605,297,664 allocated bytes. A single link is not proof of an orphan: it says
only that no second hard link currently adopts that inode. No rollout is marked
safe to delete from this measurement.

## Source ownership findings

| Data                       | Writer / owner                                                                  | Current deletion behavior inspected                                                                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime installations      | `managedProviderArtifactInstaller`, activated by `ensurePinnedProviderRuntimes` | Startup installation/activation does not prune all versions except current/previous. The activation record already distinguishes active and previous.                                                               |
| Durable thread workspace   | `ensureDurableThreadWorkspace` in `scratchWorkspaces.ts`                        | The canonical `ThreadLifecycle` delete path does not remove this directory. Its current native-state deletion is not workspace deletion.                                                                            |
| Native thread directory    | `ProviderLaunchResolver`, `ProviderNativeStateMaterializer`                     | Canonical thread deletion removes the exact `native_state_id` directory before marking the row deleted. Retention uses that same lifecycle path.                                                                    |
| Connection Codex rollout   | Native Codex, then `adoptManagedCodexRollout` hard-link adoption                | Removing the thread directory does not remove its remaining profile link.                                                                                                                                           |
| Penkra spilled tool result | `storeToolResult` in `packages/shared/src/toolResults.ts`                       | Files are grouped by thread ID. Canonical thread deletion does not remove that group.                                                                                                                               |
| Managed attachment         | Managed attachment store/repository                                             | A repository operation `markCleanupByThread` exists, but its inspected production call sites do not wire it into canonical thread deletion. The cleanup service separately handles jobs already marked for cleanup. |
| Provider caches            | Connection environment from `providerConnectionManifests.ts`                    | Each profile receives its own `xdg-cache`. Credential-free eligibility for a shared cache has not been established by this inspection.                                                                              |
| Migration backup           | `MigrationBackup.ts`                                                            | Existing source already sets `MIGRATION_BACKUP_RETENTION = 1` and calls the prune path. This cannot be described as having no retention. Release-scoped policy still needs comparison to the approved requirement.  |

## Evidence limits

No complete live-plus-archived thread/native-session ownership inventory was
obtained from a registered API in this observation. Consequently this document
does not certify any directory, rollout, workspace, or runtime version as an
orphan, and contains no approved deletion list. Cache credential safety has not
been established. Those limitations prevent treating the storage measurements
as a completed P27 deletion audit or implementing destructive cleanup from them.

### Additional read-only owner comparison, 2026-10-27

A single `du -sk` invocation over the four roots, in the order shown, reported
29,392,800 KiB for provider connections, 46,982,944 KiB for native state,
62,858,084 KiB for thread workspaces and 16,015,192 KiB for provider runtimes
(155,249,020 KiB combined, approximately 148 GiB). A shared hard link is
counted only at its first occurrence in this invocation; individual root
figures therefore depend on the order. Production was active, so this is not
an atomic measurement. The workspace figure is substantially higher than the
2026-10-22 observation; these totals do not establish what caused the increase
or what can be deleted.

A subsequent, separate workspace scan found two dominant directories. The
workspace matching the live, running `App` thread
(`agent-ed372a7c0ac95dcf8d4f315f305b0ccd`) measured 41,539,228 KiB;
its `evidence` subtree measured 29,595,696 KiB and its hidden `.build-cache`
10,278,500 KiB. The workspace matching the live, idle `Atferd voice receptionist
— implement ROADMAP` thread (`agent-2b894c86c885d898744ba445bce636f0`)
measured 17,442,684 KiB, with multiple web project directories. These were
separate scans, not additive to the earlier hard-link-aware scan, and the
database snapshot and running filesystem were not atomic. Both owners are
live in the inspected snapshot; names such as `evidence` or `.build-cache`
alone do not authorize deletion or establish whether their contents are in use.

The live database was read using the plan's `mode=ro&immutable=1` URI and the
directory names were compared with the current source's SHA-256 native-state
and thread-workspace naming rules. The immutable read may omit uncheckpointed
WAL changes; the filesystem and database were not captured atomically. These
are diagnostic matches, not a deletion inventory.

| Directory | Total | Matches a live or archived thread | Matches only a deleted thread | No current thread match |
| --- | ---: | ---: | ---: | ---: |
| provider-native-state | 540 | 270 | 182 | 88 |
| thread-workspaces | 257 | 253 | 1 | 3 |

No-match does not prove an orphan: a previous native generation or an exported
conversation may still refer to files there, and the database snapshot may be
stale. The workspace names were matched using the full source naming algorithm,
not just their visible prefixes. No files were deleted or marked for deletion.

The same read-only inspection counted 66 provider version directories:
Claude 27, Codex 25, OpenCode 11 and Pi 3. The runtime activation files
respectively name active/previous versions 2.1.307/2.1.308,
0.163.0/0.162.1, 1.19.3/1.19.2 and 0.84.1/0.84.0. The first previous version
being numerically newer is a reminder that rollback ownership cannot be
inferred by sorting version numbers. Process arguments showed the active
Claude, Codex and OpenCode executable versions; this is not a complete
open-file or in-use check. The database snapshot showed one active installation
for each of those three providers; its retired rows are not a deletion list.

### Cache-sharing research, 2026-10-27

The current `providerChildEnvironment.ts` sets each managed Connection's
`XDG_CACHE_HOME` separately. This alone does not establish that every tool
uses that location or that cached data is non-sensitive.

- [uv's authentication documentation](https://docs.astral.sh/uv/concepts/authentication/http/)
  places its credential store in its state/data directory, separate from the
  dependency cache, and describes URL-embedded credentials in direct
  dependencies. Its [cache documentation](https://docs.astral.sh/uv/concepts/cache/)
  says cached entries include downloaded and locally built dependencies.
- [pip's cache documentation](https://pip.pypa.io/en/stable/topics/caching/)
  describes cached HTTP responses and locally built wheels.
- [Bun's cache documentation](https://bun.com/docs/pm/global-cache) says its
  cache contains downloaded packages and metadata and can be overridden
  separately from XDG cache configuration.
- [pnpm's configuration documentation](https://pnpm.io/settings) separates
  authorization configuration from package-store configuration.

These facts do not prove existing caches are credential-free or that all
cached package contents are public. Private packages, build outputs, or
registry responses can themselves be sensitive even where tool authentication
state is stored elsewhere. No cache contents were inspected or moved. A single
shared cache has not been established as safe under the plan's stated
credential-free condition; do not implement it on this evidence alone.

The pinned OpenCode contract independently proves that native export/import
preserves absolute source paths for spilled tool-output files without copying
their contents. See `provider-runtime-inventory.md`, section 15. Removing an old
native directory after import therefore requires a defined preservation rule;
successful JSON import alone is not evidence that every referenced file moved.
