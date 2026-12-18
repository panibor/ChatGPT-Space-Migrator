# System map

> Last updated: 2026-09-07
> Scope: local Chrome / Edge extension

## Modules

| Module | Responsibility | Depends on |
| --- | --- | --- |
| Popup | Opens the standalone tool page | Chrome Tabs API |
| Tool page | User settings, filters, file check and task progress | Content script RPC |
| Content script | Controlled message bridge between the extension and the page's main world | Runtime, DOM `postMessage` |
| Page runtime | Sign-in state, internal API, data cleanup, export, same-origin download and single-chat import | Current ChatGPT session, JSZip, docx |
| Vendor | Local ZIP and DOCX generation | JSZip 3.10.1, docx 9.7.1 |

## Dependency direction

```text
Popup -> tool page -> content script -> page runtime -> ChatGPT internal API
                                           -> Vendor -> same-origin page download
```

## Boundaries

- The access token exists only in the page runtime's memory.
- The tool page never receives the token and never calls third-party services.
- The page runtime builds and downloads the ZIP inside the ChatGPT page; Blob URLs and binary files are never passed across contexts.
- The page runtime only accepts a fixed version, a fixed channel and allowlisted actions.
- Cross-origin attachment URLs must pass an HTTPS host allowlist.

## To confirm

- ChatGPT's internal API and DOM come with no public stability promise and need checking in a real signed-in environment.
