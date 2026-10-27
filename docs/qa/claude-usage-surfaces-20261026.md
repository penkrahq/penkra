# Claude usage surfaces: pinned-version research

Research date: 2026-10-26. This records inspected contracts and code, not a
runtime usage measurement or a completed implementation of P28.

## Version boundary

`providerRuntimes.json` pins Claude Code 2.1.307. Both the server and scripts
packages pin `@anthropic-ai/claude-agent-sdk` 0.3.307. The installed declarations
were inspected at that exact version. Anthropic's [SDK changelog](https://github.com/anthropics/claude-agent-sdk-typescript/blob/main/CHANGELOG.md)
also associates SDK 0.3.307 with CLI 2.1.307. Newer changelog entries are not
evidence of support in Penkra's pinned runtime; no version was changed.

## Surfaces actually exposed

| Surface                                                           | What it reports                                                                                | Stability evidence                                                                                                  |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET` | Session totals and subscription quota windows where available                                  | Explicitly unstable in the pinned declaration; may change or disappear without notice                               |
| `rate_limit_event` / `SDKRateLimitInfo`                           | Limit status, optional reset, optional utilization, and overage/credit information             | Public event/type, not marked experimental there; this is not a guarantee that optional fields are always populated |
| Result `usage`, `modelUsage`, `total_cost_usd`                    | Token and cost accounting for the query or turn, with different documented accumulation scopes | Public result fields; not a subscription quota reading                                                              |
| `Query.getContextUsage`                                           | Current context-window accounting                                                              | Public control method, not an account quota reading                                                                 |

The usage-control response has `rate_limits_available` and nullable
`rate_limits`. Its documented unavailable cases include API-key, Bedrock and
Vertex sessions. Absence of subscription quota is not itself an auth failure.

For available quota, windows include five-hour, seven-day, OAuth-app, Opus,
Sonnet and model-scoped entries. A window can have nullable `utilization` and
`resets_at`. The control-response declaration explicitly defines utilization
as percentage used, 0–100. Extra usage has separately denominated credit and
currency fields; it is not another percentage.

`skipBehaviors: true` skips the local-transcript behavior scan. It does not
stabilize the experimental API or eliminate its remote failure paths.

## Correction to the P28 factual premise

The pinned `SDKRateLimitInfo` includes **optional `utilization?: number`**.
Consequently, “rate_limit_event carries no percentage” is not a complete
description of the declared contract. An observed event may omit utilization;
that does not establish that every event omits it.

Other fields include status (`allowed`, `allowed_warning`, `rejected`),
`resetsAt`, `rateLimitType`, overage status/reset/disabled reason and flags,
`surpassedThreshold`, `limitScope`, `errorCode`, and credit-purchase/payment
method flags. The optional event utilization field has no unit comment in
the inspected declaration. Its units must not be inferred from the distinct
control-response type or from whether a number happens to exceed one.

Before the 2026-10-27 correction, Penkra made that magnitude inference in
`apps/server/src/providerUsage/runtimeFacts.ts`: utilization at or below one
was multiplied by 100, otherwise retained. A controlled test reproduced 0.23
being displayed as 23% without a documented unit. The parser no longer reads
that ambiguous event field as a percentage; the same test now preserves its
reset time without inventing a percentage. The separate usage-control response
still provides its documented percentage values.

## Current Penkra path

- `ClaudeAdapter.readUsage` invokes the experimental method with
  `skipBehaviors: true` on the existing query belonging to the requesting
  Thread and Connection. It does not start or close a query for usage.
- The adapter already forwards `rate_limit_event` as
  `account.rate-limits.updated`.
- `providerUsage/nativeUsage.ts` normalizes the usage-control response.
- No distinct stable subscription-quota read method was identified in the
  inspected pinned `Query` interface. Neither result token totals nor context
  usage is a substitute.

The experimental upstream method is not a stable contract. Focused automated
checks cover account isolation, absence of an extra process, timeout without
closing the query, preserving prior readings, and refresh coalescing. A live
account comparison and integrated Dev validation remain open. No Production
installation was changed for this work. Provider and runtime-ended errors are
typed; an explicit sign-in error classification remains unverified and is not
guessed from error text.

## Primary evidence locations

- `apps/server/node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`:
  `Query`, `SDKControlGetUsageResponse`, `SDKRateLimitEvent`,
  `SDKRateLimitInfo`, result declarations.
- `providerRuntimes.json` and `apps/server/package.json`: committed pins.
- [Anthropic SDK changelog](https://github.com/anthropics/claude-agent-sdk-typescript/blob/main/CHANGELOG.md):
  version mapping and evolution of the usage-control response.

Online documentation can advance beyond the installed version; the local
pinned declarations are the version-specific evidence above. Field presence
in a declaration is not proof of what a particular live event contained.
