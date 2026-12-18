# v0.3: Real export pipeline compatibility fixes

## Status

Done; ready to release.

## Root causes

- v0.2 only called the old chat detail API; when it returned 404, every chat failed to export.
- v0.2 handed a Blob URL created by the ChatGPT page to the extension's tool page for download, and cross-context access is unreliable.
- The token depended on a single session URL, without covering the new page state or the parameter-less session fallback.
- A failing project API made the whole list error out, even with regular chats already loaded.

## Fix scope

- If the old detail API fails, switch to the new paged detail API automatically, then merge and de-duplicate all pages of messages.
- Support both `mapping` and `messages[]` detail shapes, still filtering analysis, tool and hidden messages.
- Build the ZIP inside the ChatGPT page and start a same-origin download, without passing the Blob URL across the message chain.
- Get the token from page state, the session URL with parameters, and the session URL without parameters, in that order.
- If the project or archive list fails, keep the regular chats already loaded and show a warning.

## Acceptance

- With the old detail API forced to 404, a two-page chat from the new API still exports.
- The exported JSON contains all four Q&A messages and no internal analysis messages.
- With the project API returning 503, regular chats can still be selected and exported.
- The browser produces a real ZIP file that can be unpacked and its chat JSON read.
- Automated tests, static checks, syntax checks and dependency audit all pass.

Full review and verification evidence: [review.md](review.md).
