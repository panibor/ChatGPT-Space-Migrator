# v0.2.0 release review

> Later correction: real failure-path testing for v0.3 found that the mock data used in this report did not cover the old detail API's 404 or the cross-context Blob URL restriction. v0.2 should not be published again.

> Generated: 2026-09-07
> Scope: team workspace names, export download pipeline, GitHub README and release package
> Method: architecture and implementation angles

## 1. Review conclusion

No unresolved P0 or P1 issues; v0.2.0 can be released.

### [P2] Account directory can't retry after its first failure

- File: `page/page-runtime.js`
- Angle: implementation
- Problem: the account directory was marked as loaded before the first API call; if both endpoints failed temporarily, later reconnects on the same page would not try to get team names again.
- Fix: the loaded flag is set only after at least one account endpoint succeeds.
- Status: fixed.

## 2. Risk score

| Dimension | Score | Reason |
| --- | ---: | --- |
| Blast radius | 1/2 | Touches the page runtime, tool page, manifest and docs |
| Implementation complexity | 1/2 | Includes async download state and Blob URL lifetime |
| Boundary risk | 0/2 | Token and binary data boundaries not loosened |
| Data consistency | 0/2 | Does not change server-side data structures |
| Verification completeness | 0/2 | Automated tests, static checks and isolated browser download all pass |
| High-risk extras | +0 | No new remote services, telemetry or persistence of sensitive data |
| **Total** | **2/10** | **Low risk** |

## 3. Impact analysis

- Workspace names come from the sign-in session, page account state and account API; the Workspace ID is only used in internal requests.
- The page runtime creates the ZIP Blob URL; the tool page calls the browser download manager and waits for completion or interruption.
- After the download ends, the tool page tells the page to release the Blob URL; there is also a 30-minute fallback cleanup.
- The manifest adds the `downloads` permission, with no new host scope.
- The README is updated for installation, permissions, troubleshooting, API boundaries and version notes.

## 4. Verification

### Verified

- `npm test`: all 10 tests pass.
- `npm run check`: 34 files pass the manifest, permission, UTF-8, dependency and token boundary checks.
- `npm audit --audit-level=high`: 0 vulnerabilities.
- 10 JavaScript files pass `node --check`.
- The isolated browser shows "Team workspace · R&D team" and does not show the Workspace ID.
- The isolated browser really fires the ZIP download event, and the UI shows the download as complete.
- The test ZIP unpacks successfully and contains one compact chat JSON plus the export report.
- JSON title, user question, ChatGPT reply and role order checked.
- Tool page console: 0 errors, 0 warnings.
- The release ZIP is v0.2.0, includes the `downloads` permission and the README screenshot, and leaves out development test folders.

### Not verified

- No real ChatGPT account data was read or written.
- ChatGPT's internal API has no stability promise; on real Team / Business accounts, export one unimportant chat first.

## 5. Release recommendation

| Item | Conclusion |
| --- | --- |
| Release decision | Pass |
| Must fix | None |
| Should fix | None |
| Watch after release | Changes to ChatGPT's account API and download policy |
