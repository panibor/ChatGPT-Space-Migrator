# v1 pre-release review

> Date: 2026-09-07  
> Scope: all first-party extension source  
> Mode: review from both architecture and implementation angles

## Conclusion

No unresolved P0/P1 issues found. This version can be delivered as a local trial candidate, but real export, attachment download and chat creation while signed in to ChatGPT still need an end-to-end run on an account.

## Fixed findings

| Level | Finding | Fix |
| --- | --- | --- |
| P1 | ZIP/Word libraries loaded with every ChatGPT page | Injected on demand via `scripting` when an export starts |
| P1 | Attachment download only checked the URL in metadata, not the final response | Added a final-URL allowlist and disabled automatic redirects |
| P1 | Two detail workers could download attachments in parallel | Drop to a single worker when attachments are enabled; text-only keeps two |
| P2 | Attachment scan could include abandoned conversation branches | Uses the same current visible branch as the text |
| P2 | Repeated project cursors could cause endless paging | De-duplicate cursors for the project list and project chats, and stop |
| P2 | Clicking stop during page navigation in batch import could still send the current item | Check the stop state again after reconnecting |

## Risk score

| Dimension | Score | Reason |
| --- | --- | --- |
| Blast radius | 2/2 | Cross-boundary work between the extension, the ChatGPT page and internal APIs |
| Complexity | 2/2 | Paging, concurrency, attachments, compression and the import state machine |
| Boundary risk | 2/2 | Depends on non-public web APIs and DOM |
| Data consistency | 1/2 | Import creates new chats and restores titles, but has a test-import gate and failure isolation |
| Verification | 1/2 | Automated tests and isolated browser pass; no writes run on a real signed-in account |
| High-risk extras | +0 | No payments, system permissions or third-party server data |
| **Total** | **8/10** | **High risk comes from external API stability and no signed-in real-world test** |

## Verification

Verified:

- 9 core and DOCX automated tests.
- Manifest V3, permissions, host scope, UTF-8, dependencies and token boundaries.
- Syntax of 9 first-party JavaScript files.
- JSON folder check and not-signed-in gate.
- Runtime gates for exporting with no format or no chat selected.
- ZIP/Word libraries not loaded at startup and injectable on demand during export.
- Desktop and 680px narrow layouts; tool page console 0 errors, 0 warnings.

Not yet verified:

- Full paged results on a real signed-in personal and Team/Business workspace.
- Real download and diagnostic coverage of valid/expired attachments.
- Test import and batch import on a real user account.
- API and DOM compatibility after future ChatGPT updates.

## Recommendation

First pick one short chat in an unimportant personal workspace and check all three formats plus one attachment; then test-import one JSON. Once that passes, do a small trial run in a Team/Business workspace.
