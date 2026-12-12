# Beta feedback operations

Companion to [Phase G](../../phases/phase-g-community-beta-testing.md),
[#99](https://github.com/Sysdrummatic/resume-studio/issues/99) through
[#102](https://github.com/Sysdrummatic/resume-studio/issues/102). This is a setup
and triage kit; it does not provision accounts or authorize external beta access.

## Set up intake before inviting anyone

- Confirm the Phase G entry gate against the actual beta environment. Assign a
  coordinator and backup. Record approved test dates and distribute links
  privately, not in this repository.
- Configure a private feedback form and one private support channel. Use the
  [tester guide](TESTER_README.md) in the invite. Submit a fictional response
  and test access with a non-staff account before sending this to testers.
- Track sanitized work items in a GitHub Project view with **Feedback**,
  **Triaged**, **In Review**, and **Backlog**. A private board does not hide the
  contents of issues in a public repo. Keep raw comments, account identifiers,
  CV data, and attachments in restricted intake. File public issues only from
  sanitized summaries with fictional examples.
- Check existing repository labels before creating more. Map bug/feature
  feedback to existing `type: *` labels and use the canonical `priority: *`
  label and Project field from the
  [GitHub workflow](../development/git-workflow.md). Use one sentiment label
  (`sentiment:positive`, `sentiment:neutral`, `sentiment:negative`) or leave it
  unset if no score was given; use `beta-tested` only for beta-verified work.

### Copy-ready form fields

| Prompt | Input |
| --- | --- |
| Which scenario did you try? | 1–6, or Other |
| What was the outcome? | Completed / Completed with a workaround / Blocked / Not attempted |
| How easy was it? | 1–5, anchored as in the tester guide; skip if not attempted |
| What did you do, and what should have happened? | Short text |
| What happened instead? | Short text |
| Which browser and device did you use? | Browser/version and device type |
| What would have made this easier? | Optional text |

Do not require names, actual CV files, or a public LiveCV link. If follow-up is
needed, use the existing private support channel and keep that identity out of
public issues.

## Triage and review

Check intake daily during the active window. Combine clear duplicates into
one work item and record the count in the private tracker. Tag severity by
impact, not by survey score: a blocked core journey or possible data exposure
goes directly to the coordinator; don't wait for the weekly summary.

Map valid scores 1–2 to negative, 3 to neutral, and 4–5 to positive. Report the
number of valid ratings alongside the mean and distribution (counts for each
score). Exclude missing and **Not attempted** scores, rather than treating them
as zero. Tabulate scenario completions and blockages separately. Keep the
weekly top three issues linked to their sanitized work items.

At the end of the window, record test coverage, rating distribution, recurring
issues, and release blockers. Leave launch readiness to the owner. Never copy
testimonials into a release artifact without separate permission.
