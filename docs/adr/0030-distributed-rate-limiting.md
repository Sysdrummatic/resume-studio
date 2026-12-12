# ADR 0030: Distributed API Rate Limiting

Status: Accepted (records existing repository behavior)

Date: 2026-12-12

Supersedes: [ADR 0010](0010-api-hardening-and-resource-protection.md), §3 (in-memory
storage). Extends its resource-protection decision; existing authentication and
authorization boundaries still apply.

## Context

An in-process counter is not shared across serverless instances and is lost on a
cold start. The API needs consistent enforcement across instances without adding a
new service. Callers also need a way to distinguish a reached quota from an outage
of the counter store.

## Decision

Use the existing Supabase Postgres instance as the shared counter store. The
[rate limiter](../../app/lib/rate-limit.ts) calls the server-side
`check_rate_limit` RPC from route handlers, with no in-memory fallback. The
[store migration](../../supabase/migrations/20260825000000_distributed_rate_limiting.sql)
updates and resets each counter atomically. The
[grant follow-up](../../supabase/migrations/20260825010000_fix_rate_limit_execute_grants.sql)
restricts RPC execution to the server role. Counter dimensions use hashed values
and logs include the action and dimension type, not the raw values.

| Protected route class | On counter-store error |
| --- | --- |
| Sign-in, sign-up, password reset and update, verification resend; admin operations; account deletion; limited draft, rollback, preset and publication operations; file import, private data transfer and PDF exports | Fail closed: return HTTP 503 with `rate_limit_unavailable` and `Retry-After`. |
| [Public YAML](../../app/api/resume/export/yaml/route.ts), [text](../../app/api/resume/export/text/route.ts), [CVAC](../../app/api/resume/export/cvac/route.ts) and [public API reads](../../app/api/public/opencv/v1/%5BpersonSlug%5D/%5BpublicId%5D/route.ts) | Fail open: continue the existing route checks and read path. |
| [Session refresh](../../app/api/auth/session/route.ts) | Fail open for the local limiter to preserve session continuity. The normal session checks and upstream Auth limits still apply. |

Fail closed is the default wherever the helper is used. A reached quota returns
HTTP 429 with `rate_limited` and `Retry-After` in every class; fail open is
an exception for counter-store errors only. The table describes callers of the
helper, not blanket rate-limit coverage for every API route.

## Consequences

- Counters are shared across serverless instances without a new dependency.
- The database adds a request-path dependency: a store outage makes protected
  operations temporarily unavailable. The explicitly listed exceptions preserve
  availability without changing who may access the data.
- Support and monitoring can distinguish quota responses from counter failures.
  This ADR records the code and migration contracts, not deployment health.

## Implementation Checklist

- [x] Use the shared database store and restrict access to server-side callers.
- [x] Document fail-closed defaults and the explicit fail-open call sites.
- [x] Cover shared-counter behavior, response codes and store errors with the
  [policy test](../../tests/rate-limit-policy.test.mjs) and check the migration
  contracts in the [migration test](../../tests/rate-limit-migration.test.js).
