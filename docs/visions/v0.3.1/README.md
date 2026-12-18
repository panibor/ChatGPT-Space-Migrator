# v0.3.1: Chat time format compatibility fix

## Status

Done; ready to release.

## Root cause

ChatGPT's new chat summaries may use `created_at` and `updated_at` and return ISO time strings. The old code multiplied the time value by 1000 and then called `toISOString()`; arithmetic on a string gives `NaN`, which finally threw `Invalid time value` and stopped the whole export.

## Fix scope

- Parse second timestamps, millisecond timestamps, numeric strings and ISO time strings in one place.
- Support old and new time field names, including camelCase names.
- List display, date filters and export folders all use the normalized second timestamp.
- Invalid or out-of-range values fall back to the current export date instead of throwing.

## Acceptance

- Summaries with ISO times load normally, and the updated time shows in local time.
- Selected chats produce a real ZIP with no more `Invalid time value`.
- The ZIP contains JSON, Markdown and Word.
- Both JSON and Word contain the test user question and ChatGPT reply.
- The DOCX contains the standard `word/document.xml`.
- Browser console: 0 errors, 0 warnings.
- Automated tests, static checks, syntax checks and dependency audit pass.

Full review and verification evidence: [review.md](review.md).
