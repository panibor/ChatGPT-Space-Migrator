# v0.3.1 release review

> Generated: 2026-09-07  
> Scope: chat summary time parsing and export folder dates  
> Mode: diff review against the v0.3.0 release folder

## 1. Conclusion

No release-blocking issues found. The fix only covers time normalization, summary field compatibility and export folder dates; it does not change ChatGPT request APIs, the message cleanup model or the import flow.

## 2. Root cause and fix check

| Item | Result |
| --- | --- |
| ISO time string | Converted to milliseconds, then normalized to seconds |
| Second timestamp | Multiplied by 1000 automatically |
| Millisecond timestamp | Kept as is |
| Numeric string | Treated as a numeric timestamp |
| Invalid or out-of-range time | Returns empty and uses a safe fallback date |
| Old and new fields | All six field names supported |

## 3. Risk score

| Dimension | Score | Basis |
| --- | --- | --- |
| Blast radius | 1/2 | Touches the shared time function and the page export runtime |
| Complexity | 0/2 | Linear format normalization, no async state changes |
| Boundary risk | 0/2 | No change to external API contracts |
| Data consistency | 0/2 | No user data written or migrated |
| Verification | 0/2 | Covered by automated tests and a real browser export |
| High-risk extras | +0 | No authentication, permissions, billing or data deletion |
| **Total** | **1/10** | **Low risk** |

## 4. Verification evidence

- `npm test`: 12/12 pass.
- `npm run check`: pass.
- `npm audit --audit-level=high`: 0 vulnerabilities.
- Project JavaScript `node --check`: pass.
- ISO time browser regression: chat updated time shows correctly.
- Real three-format ZIP: JSON, Markdown and DOCX all present.
- JSON and DOCX text: test Q&A present in both.
- DOCX structure: `word/document.xml` present.
- Browser console: 0 errors, 0 warnings.

## 5. Remaining risk

ChatGPT's internal API is not a public, stable API; if field names or the response shape change again, compatibility will need to be added based on the real responses. The current implementation falls back safely on unknown or invalid time values, so date parsing can no longer stop a whole export.

## 6. Release recommendation

v0.3.1 can be released. v0.3.0 did not support ISO time summaries and should no longer be the recommended download.
