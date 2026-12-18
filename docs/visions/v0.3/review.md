# v0.3.0 release review

> Generated: 2026-09-07
> Scope: real chat list, chat detail, three-format export and ZIP download pipeline
> Method: architecture and implementation angles

## 1. Findings and fixes

### [P1] All chats fail to export when the old detail API stops working

- File: `page/page-runtime.js`
- Angle: architecture and implementation
- Problem: v0.2 only requested `/backend-api/conversation/{id}`. Once the real page switched APIs, every detail request failed and the final ZIP held only reports, no chats.
- Fix: after the old API fails, call `/backend-api/conversations/{id}`, read every page via the `before` cursor, then merge and de-duplicate by message ID.
- Status: fixed and verified.

### [P1] Cross-context Blob URL download is unreliable

- Files: `page/page-runtime.js`, `tool/tool.js`, `manifest.json`
- Angle: architecture and implementation
- Problem: v0.2 created the Blob URL in the ChatGPT page but had the extension tool page call the download API. In real Chrome, Blob URLs are bound to their creating origin and storage partition and may not be readable.
- Fix: as with local DevTools scripts and the reference exporter, create the Blob URL inside the ChatGPT page and start a same-origin download; remove the `downloads` permission and the cross-context URL RPC.
- Status: fixed and verified.

### [P1] New message shape not recognized by the cleaner

- File: `shared/core.js`
- Angle: implementation
- Problem: v0.2 only walked `mapping` nodes and only accepted `author.role + content.parts`; the new detail format's `messages[]`, outer `message`, `role` and `content.text` could all be ignored.
- Fix: support both `mapping` and `messages[]`, plus common role, text and time fields, while still filtering analysis, commentary, tool and internal content types.
- Status: fixed and verified.

### [P2] Token and some list APIs lack fallbacks

- File: `page/page-runtime.js`
- Angle: implementation
- Problem: depended on a single session URL; a failing project or archive API made already loaded regular chats fail as a whole.
- Fix: three-level token lookup (page state, session with parameters, session without parameters); if the project or archive API fails, keep existing chats and show a warning.
- Status: fixed and verified.

### [P1] All details failing could still produce a fake-success empty package

- File: `page/page-runtime.js`
- Angle: implementation
- Problem: each failed detail was isolated, but when all of them failed, a ZIP with only `export-result.json` could still be downloaded.
- Fix: if more than zero items were selected and zero succeeded, return `EXPORT_ALL_FAILED` directly without creating a new ZIP.
- Status: fixed and verified.

## 2. Risk score

| Dimension | Score | Reason |
| --- | ---: | --- |
| Blast radius | 1/2 | Changes the page runtime, shared cleaner, tool page and manifest |
| Implementation complexity | 1/2 | Async paging, API fallbacks and browser download |
| Boundary risk | 0/2 | Token still lives only in the ChatGPT page's memory |
| Data consistency | 0/2 | Read-only export; server chats are not modified |
| Verification completeness | 0/2 | Both success and all-fail paths verified in the browser |
| High-risk extras | +0 | No new remote services or persistence of sensitive data |
| **Total** | **2/10** | **Low risk** |

## 3. Verification evidence

- Forced the old detail API to return HTTP 404.
- The new detail API returned four Q&A messages over two pages; the extension correctly merged them into four alternating user/ChatGPT messages.
- An analysis message inserted into the new detail did not appear in the JSON, Markdown or Word output.
- With the project API returning HTTP 503, already loaded regular chats could still be shown, selected and exported.
- The same-origin page download produced a real ZIP that exists on disk and unpacks.
- The ZIP contained valid JSON, Markdown, DOCX and the export report; the DOCX contains the standard `word/document.xml`.
- With both old and new detail APIs forced to HTTP 404, the UI showed "All chats failed to export" and no new ZIP was created or overwritten.
- Tool page console: 0 errors, 0 warnings.

## 4. Remaining limits

- Verification used an isolated browser and controlled ChatGPT API responses; no real user chats were read.
- ChatGPT's internal API has no stability promise; if the response shape changes again, the program shows a clear error rather than claiming success.
- The page saying the download has started only means the download was triggered; check the browser's downloads for whether the file was actually saved.

## 5. Release conclusion

No unresolved P0/P1; v0.3.0 can be released. v0.2 is marked as superseded and should not be used.
