# ADR 0031: Publication Analytics And Audit Retention Implementation Status

Status: Accepted (records repository state; does not change policy)

Date: 2026-12-12

Extends: [ADR 0007](0007-publication-analytics-and-audit-retention.md) (implementation
status). Related: [ADR 0016](0016-account-data-retention-and-deletion.md) and
[ADR 0019](0019-test-user-and-staff-account-flags.md).

## Context

ADR 0007's checked items describe policy and contract definitions. They do not
establish that view counting, aggregation, or time-based retention is operational.
A repository review for issue #297 distinguished the existing metadata surfaces
from work still required to enforce the policy.

## Decision

Keep the retention windows and access boundaries in ADR 0007 unchanged. Track the
implemented and unverified parts separately:

| Area | Verified in the repository |
| --- | --- |
| Public link views | [The platform stats RPC](../../supabase/migrations/20260711000000_profile_test_and_staff_flags.sql) sums `resume_public_links.view_count`. No current public route updates that count; the historical increment RPC used a separate legacy table. The dashboard total is not a verified measure of traffic. |
| Route telemetry, 30 days | No repository-managed job or configuration was found that enforces the window. Provider retention settings were not checked. |
| Daily publication aggregates, 365 days | No repository-managed series or pruning job was found. The current stats RPC is a point-in-time query, not a daily history. |
| Administrative audit logs, 365-day minimum / 730-day target | [The audit API](../../app/api/admin/audit/route.ts) is role-gated and exposes filterable metadata. Date filters control reads, not deletion. No repository-managed time-based enforcement was found; external configuration was not checked. |

The [40-revision pruning migration](../../supabase/migrations/20260918000000_prune_resume_revisions_history.sql)
applies to Experience Base revisions. It does not enforce any of the analytics
or audit windows above.

## Consequences

Do not report operational view analytics or enforced retention from ADR 0007's
checklist alone. Verify the hosting/database configuration before asserting
retention is active or designing a duplicate job. An implementation must preserve
the metadata-only and role-gated requirements; it is outside this documentation update.

## Implementation Checklist

- [x] Verify the current statistics and audit read paths against the repository.
- [ ] Verify deployed retention settings and identify where each window is enforced.
- [ ] Implement and validate any missing view tracking, aggregation or retention
  with appropriate privacy and access review.
