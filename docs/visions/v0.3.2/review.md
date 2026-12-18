# v0.3.2 release review

> Generated: 2026-09-07  
> Scope: import target workspace selection, page navigation and reconnect  
> Mode: diff review against the v0.3.1 release folder

## 1. Conclusion

No release-blocking issues found. The changes are confined to the tool page's target workspace state management; export formats, the import JSON contract, ChatGPT request APIs and permission scope are unchanged.

## 2. Fix check

| Scenario | Result |
| --- | --- |
| First connection to a team workspace | Defaults to the current team workspace instead of wrongly picking the personal one |
| ChatGPT page refresh during test import | Target is pinned at task start and unaffected by the disconnect event |
| Page reconnect | Restores the pinned target and the connected state |
| User picks the wrong workspace | Still blocked before sending, so chats aren't written to the wrong workspace |
| User's real export folder | 27 complete chats pass the check; first test import passes |

## 3. Risk score

| Dimension | Score | Basis |
| --- | --- | --- |
| Blast radius | 1/2 | Changes tool page connection and import state |
| Complexity | 1/2 | Async disconnect and reconnect caused by page navigation |
| Boundary risk | 0/2 | RPC inputs and ChatGPT APIs unchanged |
| Data consistency | 0/2 | Target workspace is still checked before sending |
| Verification | 0/2 | User folder check and full test-import pipeline both covered |
| High-risk extras | +0 | No changes to auth token, permissions or data deletion logic |
| **Total** | **2/10** | **Low risk** |

## 4. Verification evidence

- User folder check: 27 valid chats, 172 Q&A messages, 280,598 text characters.
- Full test import: chat created, "Restored" detected, title restored and batch import unlocked, all successfully.
- Target workspace before and after navigation: same team workspace throughout.
- Browser connection status: shows connected after reconnecting.
- Browser console: 0 errors, 0 warnings.
- Automated tests, project check, JavaScript syntax check and dependency audit: pass.

## 5. Remaining risk

The ChatGPT web DOM and internal APIs have no public stability promise. If the input box, send button, reply nodes or title API change again, import will need updating to match the real page. Batch import already keeps per-chat failure isolation and a result report, so one failure doesn't lose the other results.

## 6. Release recommendation

v0.3.2 can be released. The export fixes in v0.3.1 still hold, but its import target workspace issue is solved in this version, so v0.3.1 should no longer be the recommended download.
