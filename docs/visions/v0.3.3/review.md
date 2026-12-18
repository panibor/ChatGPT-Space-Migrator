# v0.3.3 release review

> Generated: 2026-09-07  
> Scope: workspace directory parsing, import result boundaries, title post-processing  
> Mode: two-angle diff review against the v0.3.2 release folder

## 1. Conclusion

No release-blocking issues found. The success boundary between content import and title post-processing is now clearly separated, and workspace name parsing is extended only for trusted account directory responses, without loosening the generic scanner.

## 2. Change check

| Scenario | Result |
| --- | --- |
| New account directory `items[]` | Shows `JACK.3207` and `ZHOUDAN` instead of two untitled workspaces |
| Title PATCH 400 | Content recorded as success with warnings, added to the imported set, batch import unlocked |
| Title PATCH 200 | Keeps the normal "Chat created and title restored" success result |
| Content send or reply wait fails | Still treated as a real failure; not swallowed by the title downgrade logic |
| Import result report | Saves `success_with_warning`, conversation ID, title status and warnings |

## 3. Risk score

| Dimension | Score | Basis |
| --- | --- | --- |
| Blast radius | 1/2 | Changes three call chains: shared parsing, page runtime and tool page |
| Complexity | 1/2 | Async import stages and post-processing state boundaries |
| Boundary risk | 0/2 | RPC only adds backward-compatible fields; original success fields kept |
| Data consistency | 0/2 | Successful content is de-duplicated immediately, so user retries don't create duplicate chats |
| Verification | 0/2 | Unit, static, syntax and two browser paths all covered |
| High-risk extras | +0 | No changes to permissions, token persistence or deletion logic |
| **Total** | **2/10** | **Low risk** |

## 4. Verification evidence

- Automated tests: 13 pass.
- Project check: Manifest V3, permissions, host scope, UTF-8, dependencies and token boundaries pass.
- Controlled browser: new workspace names, title 400 downgrade, title 200 success, batch gate and report status all pass.
- Full three-file batch pipeline: after the first test import only the remaining two are processed; one click on the batch button completes them strictly in order; exactly three sends, three unique conversation IDs, zero remaining at the end.
- Browser console: 0 errors, 0 warnings.

## 5. Remaining risk

The ChatGPT web DOM and internal APIs have no public stability promise. If the title API keeps changing, content restore still completes with a clear warning, but automatic titles may need adapting again.

## 6. Release recommendation

v0.3.3 can be released. v0.3.2 wrongly reports a title API failure as a failed import of the whole chat and should no longer be the recommended version.
