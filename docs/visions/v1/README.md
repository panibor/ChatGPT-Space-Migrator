# v1: Personal and team workspace migration extension

## Status

Candidate. Local and isolated-browser checks are done; waiting for a small trial run on a real signed-in account.

## Scope

- Manifest V3 Chrome / Edge extension.
- Personal, Team / Business, regular, archived and project chats.
- Chat selection and JSON / Markdown / Word formats.
- Three optional attachment types, citation cleanup and diagnostic reports.
- Compact JSON folder import, test-import gate, title restore and report.

## Acceptance

The acceptance contract in `task_plan.md` at the project root is authoritative.

## Risks

- ChatGPT's internal API and DOM may change.
- Attachment links may expire or lack metadata.
- Very large ZIP / DOCX files are limited by browser memory.
- Context restore is not native history writing.

## Verification and review

- Pre-release review: see [review.md](review.md).
- Automated tests, static checks, on-demand library injection and the responsive UI have all been verified.
- Writes to a real account were not performed, to avoid creating chats without confirmation.
