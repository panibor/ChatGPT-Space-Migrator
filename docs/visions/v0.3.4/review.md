# v0.3.4 release review

> Generated: 2026-09-07  
> Scope: two-stage import, reply completion detection, title restore fallback, result report  
> Mode: two-angle diff review with the v0.3.3 release folder as baseline

## 1. Findings

No release-blocking P0/P1 issues found.

### [P2] Inline page rename still depends on the ChatGPT DOM

- File: `page/page-runtime.js`
- Angle: architecture and implementation
- Note: after the title API fails, inline editing is entered through the current chat's sidebar link. The isolated browser covered both success and the failure downgrade, but existing chat titles in the user's real account were not changed, to avoid damaging user data.
- Handling: keep the fast API path, short timeouts, a strict input scope and the manual rename downgrade; the report keeps the failure details.
- Status: accepted; an inherent risk of integrating with a non-public web app.

### [P2] Stopping during post-processing can leave a partly finished state

- Files: `page/page-runtime.js`, `tool/tool.js`
- Angle: implementation
- Note: if the user stops during the reformat or title wait, the chat may already have been created, but the current item ends with a stop error. Check the report and the ChatGPT sidebar before starting it again manually.
- Handling: the UI already explains that finished results are kept after stopping; this version does not widen the stop semantics, to avoid reporting an unfinished reformat as a full success.
- Status: accepted; a separate `stopped_after_create` state can be added later.

## 2. Risk score

| Dimension | Score | Basis |
| --- | --- | --- |
| Blast radius | 1/2 | Changes the page runtime, tool page and RPC report fields |
| Complexity | 2/2 | Two generations, DOM stability detection and serial state |
| Boundary risk | 0/2 | RPC only adds fields; input format, permissions and token boundaries unchanged |
| Data consistency | 1/2 | Creates real chats; post-processing failures are de-duplicated, but a user stop still has partial-state risk |
| Verification | 0/2 | Automated, static, syntax, dependency and isolated three-file browser regression all pass |
| High-risk extras | +0 | No changes to auth, permissions, deletion or third-party transfer |
| **Total** | **4/10** | **Medium risk, coming from the non-public web DOM** |

## 3. Impact analysis

- Modules: page runtime, tool page, version and API docs.
- RPC: `IMPORT_ONE` adds context, reformat, title method and technical warning fields; old consumers can still read the original fields.
- Data: the export JSON structure is unchanged; each imported record adds one user message and one assistant reply.
- Performance: still one at a time, no added concurrency; model messages and typical time per chat roughly double.
- Security: permissions, host allowlist, token storage and third-party transfer all unchanged.

## 4. Verification

### Verified

- `npm test`: 13/13 pass.
- `npm run check`: pass, 44 project files checked.
- `npm audit --audit-level=high`: 0 vulnerabilities.
- All 10 project JavaScript files pass `node --check`.
- Isolated browser, three files: 6 sends in total, three unique conversation IDs, test import not repeated, and the next file is sent only after the reformatted reply has finished.
- All three paths pass: title API success; page rename success after an API 400; manual downgrade after both API and page fail.
- Tool page and mock ChatGPT page consoles both show 0 errors, 0 warnings.
- The 15 runtime files in the release folder match the source by hash; the ZIP contains no development folders.

### Not verified

- No renames or test messages were sent on the user's real ChatGPT chats, to avoid changing user data and using model quota.
- DOM compatibility after future ChatGPT page updates can only be maintained as those versions ship.

## 5. Recommendation

| Item | Conclusion |
| --- | --- |
| Release conclusion | v0.3.4 can be released |
| Must fix | None |
| Watch | ChatGPT sidebar structure changes; partly finished state after a user stop |

## 6. Summary

Two-stage import is now the complete boundary of a single RPC, and a batch task won't move on to the next file before the reformatted reply finishes. A title HTTP 400 no longer repeats requests or clutters the user's log, and if the page fallback fails, the finished content and the technical report are still kept.
