# Mac registry client — 2026-10-24

`RemoteRegistryClient` implements the existing Mac device-token operations:
read own pairings, record/remove a pairing, update device metadata and unregister
the Mac. Account-cookie registration remains desktop main's responsibility; no
account credential is acquired or forwarded by this server-side client.

The configured API origin must use HTTPS (or loopback HTTP for development),
with no URL credentials, query, fragment or path prefix. Requests use the device
Bearer header and omit cookies. Redirects are not followed. GET pairings requires
the declared JSON response shape and status 200; mutations require 204. Wrong
status, invalid JSON/schema, invalid device id, HTTP failure, cancellation and
network failure remain explicit errors. Error messages do not include server
response bodies, credentials or invalid input. HTTP error bodies are cancelled.
There is no retry policy or added request timer; the owner supplies cancellation.

`bun run --cwd apps/server test src/remoteLink/registry.test.ts
--testTimeout=5000`: **14 passed**, no skipped tests, against real local HTTP
fixtures. Covers all methods/routes and exact request bodies, device-only auth,
missing cookies, unsafe origins, invalid ids before I/O, 401/403/302/503 without
retry or redirect, malformed/extra response fields, cancellation during a pending
request and rejection of a body-bearing 200 for a 204 mutation.

Workspace formatting, focused formatting after follow-ups, lint (zero errors;
advisory warnings remain), typecheck (11 tasks) and diff check passed. These are
source-only client checks, not registration/reconciliation lifecycle, deployed
backend or native-phone end-to-end validation.
