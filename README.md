# ChatGPT Space Migrator

> English translation of [Huangjiaming95/ChatGPT-Space-Migrator](https://github.com/Huangjiaming95/ChatGPT-Space-Migrator). The UI, messages, restore prompt, tests and docs are translated; behaviour is unchanged.

A Chrome / Edge Manifest V3 extension for everyday users. It backs up chats from your ChatGPT personal workspace and Team / Business workspaces locally in the browser, and restores history from compact JSON as context you can keep chatting with.

No need to open DevTools (F12), no need to copy an access token by hand, and chat content is never sent to third-party servers.

[![Version](https://img.shields.io/badge/Version-v0.3.5-C17A00)](https://github.com/Huangjiaming95/ChatGPT-Space-Migrator/releases/tag/v0.3.5)
[![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?logo=googlechrome&logoColor=white)](#browser-requirements)
[![Edge](https://img.shields.io/badge/Edge-Supported-0078D7?logo=microsoftedge&logoColor=white)](#browser-requirements)
[![Runs](https://img.shields.io/badge/Runs-Locally_in_browser-2E7D32)](#permissions-and-privacy)
[![License](https://img.shields.io/badge/License-No_redistribution_license-lightgrey)](#license)

> [!IMPORTANT]
> This project works through ChatGPT's internal web API and is not an official OpenAI migration tool. Import means "restore old Q&A as context in a separate new chat"; it does not write the original messages back into ChatGPT's database.

![ChatGPT Space Migrator export screen](docs/images/export-success.png)

## Quick links

- [Features](#features)
- [Installation](#installation)
- [Exporting chats](#exporting-chats)
- [Importing chats](#importing-chats)
- [Permissions and privacy](#permissions-and-privacy)
- [FAQ](#faq)
- [Local development and testing](#local-development-and-testing)

## What it can do

| Need | Support | Notes |
| --- | --- | --- |
| Back up personal workspace | Yes | Regular, archived and project chats load together |
| Back up Team / Business workspace | Yes | Uses the real workspace name; no need to type a Workspace ID |
| Export selected chats | Yes | Filter by title, project, status and date |
| JSON / Markdown / Word | Yes | Any combination of the three formats |
| Attachments, images and GPT files | Optional | Downloaded one by one; failures produce a diagnostic report |
| Batch restore as separate new chats | Yes | Each valid JSON creates one new chat, processed strictly one at a time |
| Restore original title | Best effort | Falls back to sidebar rename if the API fails; still failing is noted in the report |
| Restore original message bubbles and branches | No | ChatGPT has no public API for writing history messages |

## Features

- Supports the ChatGPT personal workspace and multiple Team / Business workspaces.
- Team workspaces are shown by their real names; the Workspace ID is only used in internal requests.
- Loads regular, archived and project chats together.
- Filter by title, project name, conversation ID, scope, archive status and date.
- Export only some chats, or select all filtered results.
- JSON, Markdown and Word formats, in any combination.
- Optional download of user-uploaded files, visible images and GPT-generated files.
- Produces attachment diagnostic reports in both JSON and Markdown.
- Automatically strips search parameters, thinking metadata, hidden messages and private citation markers.
- Keeps only user input and ChatGPT's final visible replies.
- Large chat lists use paged loading, render 100 rows at a time, fetch details with low concurrency and back off on HTTP 429.
- Import from a folder of compact JSON files; each JSON creates one separate new chat.
- Import requires a test import of one chat first; batch import unlocks only after it passes.
- After the history context is restored, it automatically sends "Please reformat the content above and output it again." and waits for the full reply before handling the next file.
- Stop button, failure isolation and import result report. If reformatting or title restore fails, it is downgraded to a warning and the chat is not created twice.

## Important notes

### Export is a local backup

The extension reads the ChatGPT page you are already signed in to, and fetches chats through the same API the ChatGPT web app uses. JSON, Markdown, Word and ZIP files are all generated locally in the browser.

### Import is a context restore

ChatGPT has no public API that lets third-party tools insert old assistant messages. So this extension cannot restore old records as the original individual message bubbles.

On import, one old Q&A is packed into compact history context and sent to a new chat. Once ChatGPT replies "Restored" and finishes generating, the extension automatically sends "Please reformat the content above and output it again.", waits for the full reformatted reply, and then tries to rename the new chat back to the original title. A failure in reformatting or renaming does not undo the context restore; the report marks that record as "success with warnings". You can keep asking questions in the restored chat, but the following cannot be restored as they were:

- original message bubbles and message IDs;
- original branch structure;
- exact message timeline;
- the model state, tool state and temporary runtime environment used at the time.

This project is not an official OpenAI migration tool.

## Browser requirements

- Google Chrome or Microsoft Edge;
- a recent version with Manifest V3 support;
- signed in to `https://chatgpt.com/`;
- the extension is allowed to access ChatGPT pages.

Firefox, Safari and mobile browsers are not supported at the moment.

| Environment | Status |
| --- | --- |
| Google Chrome desktop | Supported |
| Microsoft Edge desktop | Supported |
| ChatGPT personal workspace | Supported |
| ChatGPT Team / Business workspace | Supported, if the current account has access |
| Firefox / Safari | Not adapted |
| Phone and tablet browsers | Not adapted |

## Installation

### From the release ZIP

1. Download `ChatGPT-Space-Migrator-v0.3.5.zip` from [GitHub Releases](https://github.com/Huangjiaming95/ChatGPT-Space-Migrator/releases/latest).
2. Unzip it into a folder that will stay put. Do not select the ZIP file itself.
3. In Chrome open `chrome://extensions/`; in Edge open `edge://extensions/`.
4. Turn on "Developer mode".
5. Click "Load unpacked".
6. Select the unzipped folder that contains `manifest.json`.
7. Open ChatGPT, sign in, and refresh the ChatGPT page once.
8. Click the extension icon and choose "Open migration tool".

Note: the release ZIP linked above is the original Chinese version. For this English version, install from source (below).

Use the SHA-256 shown on the matching GitHub Release page as the reference checksum; it changes every time the package is rebuilt.

### From source

Clone or download this repository, then load the repository root folder on the extensions page. Running the extension does not require `npm install`; `node_modules` is only used for development tests.

When upgrading from an older version, remove the old one or reload the new folder on the extensions page, then refresh every open ChatGPT page. Pages that are already open do not swap out extension code that is already running.

## Exporting chats

1. Keep a signed-in ChatGPT tab open.
2. Open the migration tool and click "Connect ChatGPT" at the top right.
3. Under "Source workspace", choose the personal workspace or a team workspace name.
4. Click "Load chats". Only lightweight summaries are read at this point; full text and attachments are not downloaded.
5. Narrow the list with search, scope, archive status and date.
6. Tick the chats to export, or click "Select all filtered".
7. Choose at least one export format.
8. Tick attachment types if needed; all attachment types are off by default.
9. Click "Export selected".
10. Wait until the tool says the download has started, then confirm the ZIP was saved in the browser's downloads.

Since v0.3.0 the ZIP is generated inside the ChatGPT page and downloaded from that same page, the same way local DevTools scripts and the reference exporter do it, so the browser does not block a cross-page Blob URL. Once the tool says the download has started, check Chrome / Edge downloads to confirm the file was saved.

## Filter rules

| Filter | Description |
| --- | --- |
| Search | Matches chat title, project name or conversation ID |
| Scope | All, outside projects, in projects |
| Status | All, not archived, archived |
| Date field | Use created time or updated time |
| Dates | Start date and end date; either can be used alone |

The list renders 100 results at a time. "Select all filtered" selects every chat that matches, not just the 100 currently shown.

## Export formats

| Format | Use | Contents |
| --- | --- | --- |
| JSON | Later import, structured backup | Title, source ID, times, workspace, project, compact messages and attachment index |
| Markdown | Reading, knowledge base, version control | Title, roles, times, text and attachment links |
| Word | Reading, archiving, printing | Title, user questions, ChatGPT replies, times and attachment list |

All three formats come from the same normalized message model, so citation cleanup, junk-message filtering and role order are consistent.

### Compact JSON example

```json
{
  "format": "chatgpt-team-conversation-v1",
  "version": 1,
  "source": "chatgpt-space-migrator",
  "sourceConversationId": "conversation-id",
  "title": "Example chat",
  "scope": "workspace",
  "workspaceId": "internal-workspace-id",
  "archived": false,
  "projectId": null,
  "projectTitle": null,
  "messages": [
    {
      "role": "user",
      "content": "The user's question"
    },
    {
      "role": "assistant",
      "content": "ChatGPT's final visible reply"
    }
  ],
  "attachments": []
}
```

The importer only accepts compact JSON whose `format` is `chatgpt-team-conversation-v1`. Export reports, attachment reports and other JSON files are skipped and the reason is logged.

## ZIP layout

```text
chatgpt_team_selected_2026-09-07.zip
├─ Chats/
│  └─ 2026-09-07_Regular chat title/
│     ├─ 2026-09-07_Regular chat title.json
│     ├─ 2026-09-07_Regular chat title.md
│     ├─ 2026-09-07_Regular chat title.docx
│     └─ Attachments/
│        └─ notes.pdf
├─ Projects/
│  └─ Project name/
│     └─ 2026-09-07_Project chat title/
├─ attachment-report.json
├─ attachment-report.md
└─ export-result.json
```

The attachment diagnostic reports are only created when at least one attachment type is enabled.

## Content cleanup rules

The extension reads messages along the currently visible branch, keeps only the `user` and `assistant` roles, and filters out:

- system and tool messages;
- `thoughts`, analysis and reasoning recaps;
- messages the page marks as hidden;
- search parameters and internal call text;
- analysis metadata such as `source_analysis_msg_id`;
- status text such as "Thought for a few seconds";
- ChatGPT's private citation markers.

Structured web citations are converted to plain Markdown links where possible. Attachments and text use the same current branch, so abandoned side branches don't leak into the export.

## Attachments

Attachment types are off by default to cut down on requests and export time.

| Type | Usual source |
| --- | --- |
| User-uploaded files | Attachment metadata on user messages |
| Visible images | Image asset pointers in messages, generated images |
| GPT-generated files | Download links from the ChatGPT sandbox or code interpreter |

Attachments are downloaded one at a time. A failed attachment does not stop the chat text from exporting; the reason goes into the diagnostic report, including conversation ID, message ID, file name, type, HTTP status and error code.

Cross-origin attachments are only allowed from HTTPS ChatGPT, OpenAI and `oaiusercontent.com` domains. The access token is never sent to cross-origin attachment URLs.

## Importing chats

1. In ChatGPT, switch to the target personal or Team / Business workspace first.
2. Go back to the migration tool and click "Connect ChatGPT" again.
3. Open "Import chats" and check that "Target workspace" has automatically picked the current ChatGPT workspace.
4. Choose the folder with the JSON files exported by this extension. You can pick the whole unzipped export folder.
5. Check the number of valid chats, messages, text characters and ignored files.
6. Click "Test-import first chat".
7. Check that the new chat received "Restored" and that a second user message, "Please reformat the content above and output it again.", was sent automatically.
8. Wait for the full reformatted reply to finish. Only then does the extension restore the original title and mark the record as done.
9. Once the test import passes, click "Continue batch import".
10. When the task ends, download the import report.

Each JSON file creates its own new chat. The first, test-imported file is automatically removed from the batch queue so it isn't created twice.

Import really creates chats. Each record uses two model messages (history restore and reformatting), so time and model usage are usually about twice the old flow. Try a few unimportant records first to check the target workspace and the result.

## Performance and failure handling

- The list API is read page by page, keeping only summaries.
- Full text is read only for selected chats.
- Without attachments, two detail workers are used.
- With attachments, a single worker is used so attachments download one after another.
- HTTP 429 and server 5xx errors are retried with backoff.
- Project cursors are de-duplicated, so a misbehaving API returning repeated cursors can't cause endless paging.
- A failed chat or attachment goes into the report; the rest keep going.
- After you click Stop, no new chat tasks start; results already finished are still packed.

The ZIP and Word libraries are injected into the ChatGPT page only when an export starts; they are not loaded with the page normally.

## Permissions and privacy

### Extension permissions

| Permission | Purpose |
| --- | --- |
| `tabs` | Find ChatGPT tabs you already have open; open a new chat page before importing each record |
| `scripting` | Load the bundled ZIP and Word libraries on demand when an export starts |

Host permissions are limited to:

```text
https://chatgpt.com/*
https://*.chatgpt.com/*
https://chat.openai.com/*
```

### Data boundaries

- No telemetry;
- no third-party analytics;
- chat content is never sent to the author's servers;
- no runtime CDN;
- the access token is kept only in the ChatGPT page's memory, never written to extension storage or local files;
- the token is never passed back to the tool page through extension messages;
- output files are only saved to the browser's download folder.

## FAQ

### The dropdown only shows "Untitled workspace"

Refresh the ChatGPT page first, then reconnect. The extension reads names from the sign-in session, the page's account state and ChatGPT's account API, in that order. If ChatGPT returns no name, the extension does not pass off the Workspace ID as a name; it shows "Untitled workspace N" instead.

### "Connect ChatGPT" doesn't work

Check that:

1. `chatgpt.com` is open and you are signed in;
2. you refreshed the ChatGPT page after installing or updating the extension;
3. the page is not a sign-in check, CAPTCHA or network error page;
4. you are not in an Incognito / InPrivate window, or you have allowed the extension to run there.

### I can't find the ZIP after exporting

Since v0.3.0 the download is started from the ChatGPT page itself (same origin). Open `chrome://downloads/` or `edge://downloads/` and check whether:

- a browser policy blocked the download;
- the default download folder still exists;
- there is enough disk space;
- automatic downloads from the ChatGPT site are blocked by browser policy;
- security software quarantined the ZIP.

If the tool says the download started but nothing appears in downloads, refresh the ChatGPT page, reconnect and try again. When opening an issue, include the error text, browser version and export options.

### The chat list is incomplete

Project, archived and regular chats come from different APIs and may load at different speeds. Wait until the list has finished loading before filtering. With many chats, HTTP 429 errors trigger automatic backoff; if it still fails, wait a few minutes and try again.

### No Word file was created

Make sure Word is ticked. The Word library loads only when the export starts; if the browser or a security policy blocks script injection, the tool shows "Word export library not loaded" or a related permission error.

### Attachments are missing

Temporary URLs for old attachments can expire, and some generated files may have been cleaned up on the server. The chat text is still exported; see `attachment-report.json` or `attachment-report.md` for the exact failure reasons.

### Why is there only one context message after import?

This is a design limit, not lost data. The extension sends the full old Q&A as history context and cannot write old assistant bubbles through a public API. All old Q&A is still in the sent context and in the local JSON.

### Team workspace import says the workspace doesn't match

Switch to the target team workspace manually in the ChatGPT page, then click "Connect ChatGPT" again in the tool. To avoid writing company records into the wrong workspace, the extension does not skip this check.

### Content was restored, but it says to rename the title manually

The extension first calls the title API used by the current ChatGPT web app; if that is rejected, it tries inline editing in the sidebar. If both fail, the chat content and reformatted reply are kept and the chat won't be imported again. Rename it manually in the ChatGPT sidebar using the original title from the report. Technical details such as HTTP status go only into the import report, so they don't clutter the progress log.

## Architecture

```text
Popup
  └─ Opens the standalone tool page
       ├─ Chat summaries, filters, task state
       ├─ Chat selection and task state
       └─ Chrome Port RPC
            ↓
Isolated-world content script
            ↓ window.postMessage
ChatGPT page main-world runtime
       ├─ Current sign-in state and workspace directory
       ├─ ChatGPT web API
       ├─ Message cleanup and attachment download
       ├─ JSON / Markdown / Word
       └─ JSZip builds the ZIP and starts a same-origin download
```

The token, the ZIP and binary attachments are never passed back to the tool page through the extension message chain. The page runtime builds the ZIP inside the ChatGPT page, starts one download with a same-origin Blob URL, and releases the URL after a delay.

## Web API endpoints used

These endpoints are used by the ChatGPT web app and are not a stable public API:

```text
GET /api/auth/session?unstable_client=true
GET /backend-api/accounts
GET /backend-api/accounts/check/v4-2023-04-27
GET /backend-api/accounts/check
GET /backend-api/conversations
GET /backend-api/conversation/{conversationId}
GET /backend-api/gizmos/snorlax/sidebar
GET /backend-api/gizmos/{projectId}/conversations
GET /backend-api/files/download/{fileId}
GET /backend-api/conversation/{conversationId}/interpreter/download
PATCH /backend-api/conversation/{conversationId}
```

When ChatGPT changes its web app, API or DOM, the extension may need an update. Don't rely on it as your only backup; keep several copies of important data.

## Project structure

```text
├─ manifest.json
├─ popup/                 # Extension popup
├─ tool/                  # Export and import tool page
├─ content/               # Isolated-world message bridge
├─ page/                  # ChatGPT page runtime
├─ shared/                # Message cleanup and shared model
├─ vendor/                # JSZip, docx and their licenses
├─ tests/                 # Node tests and fixtures
├─ scripts/               # Static project checks
├─ docs/                  # Design, version and API docs
└─ release/               # Locally built release packages
```

## Local development and testing

Node.js 20 or newer is recommended.

```powershell
npm install
npm test
npm run check
```

The tests cover:

- current conversation branch extraction;
- hidden message and junk content filtering;
- citation cleanup;
- compact JSON check and restore prompt;
- chat filtering;
- Markdown generation;
- attachment URL allowlist;
- team workspace name extraction and de-duplication;
- real packing and unpacking of the browser DOCX build;
- manifest, permissions, host scope, UTF-8, dependencies and token boundaries.

Before a release, also export one chat as JSON in an isolated browser profile and check the browser download state and the ZIP contents.

## Changelog

### v0.3.4

- After each chat receives "Restored", automatically sends the reformat request.
- Moves on to the next JSON only after the second assistant reply has appeared, stopped generating and its text is stable.
- After an HTTP 400 from the title API, falls back to inline rename in the ChatGPT sidebar; if that still fails, shows a manual rename hint.
- Import report gains context restore, reformatting, title restore, title method and technical warning details.

### v0.3.5

- Export button shows matching text and state animation while loading, exporting, packing, and on success, failure and stop.
- Import buttons give immediate feedback during check, test import, batch import and stop, and show the remaining count or report count when done.
- Task area gains idle, working, done, warning, failed and stopped states; the progress bar updates its readable description in sync.
- Main actions get double-click protection, stable button width, success/failure icons and `aria-busy` / `aria-live` accessibility state.
- Adds UI interaction state contract tests; reduced-motion support is kept.

### v0.3.3

- Fixes a false "test import failed" when the chat content was restored and only the title API returned HTTP 400.
- Title restore becomes a downgradable post-step: after a successful content import it logs a warning, keeps the conversation ID and prevents re-import.
- Supports `items[].id/name` from the new account directory, so the team workspace dropdown shows real names.
- Adds a short delay and limited retries for the title request, keeping the original path when title restore succeeds.

### v0.3.2

- Fixes the import target wrongly defaulting to "Personal workspace" after connecting to a team workspace.
- The target workspace is pinned when an import task starts; refreshing the ChatGPT page or reconnecting no longer resets it to the personal workspace.
- Restores the correct workspace selection and connection state after reconnecting, avoiding false workspace-mismatch errors during the test import.

### v0.3.1

- Fixes the `Invalid time value` export error when the new chat list returns ISO time strings.
- Accepts second timestamps, millisecond timestamps, numeric strings, ISO time strings and the new time field names.
- Invalid or out-of-range times fall back safely instead of stopping the whole export.

### v0.3.0

- Fixes empty exports after the old chat detail API stopped working, by adding a fallback to the new paged detail API.
- Supports the new detail API's `messages` array and several message shapes.
- The ZIP download now starts inside the ChatGPT page (same origin), fixing Blob URLs from the extension page that could not be saved.
- Access token gains page-state and two session-API fallbacks.
- If the project or archive API fails, already loaded regular chats are kept and a partial-failure notice is shown.
- Removes the no-longer-needed `downloads` permission.

### v0.2.0

- The team workspace dropdown shows real names instead of truncated Workspace IDs.
- The export ZIP is saved by the browser download manager, which the tool waits on.
- A failed or interrupted download shows a clear error instead of a false success.
- Adds tests for misidentified account objects and a full browser download check.
- Rewrites the GitHub project description.

### v0.1.0

- Personal and team workspace chat lists, filters and selective export.
- JSON, Markdown, Word, attachment diagnostics and context-restore import.

## Reference projects and third-party licenses

- [huhusmang/ChatGPT-Exporter](https://github.com/huhusmang/ChatGPT-Exporter): referenced for Manifest V3, workspace list, chat selection, attachment discovery and diagnostics ideas. When checked, no standard license was found in its repository root, so none of its source code was copied.
- [buraste/chatgpt-migration](https://github.com/buraste/chatgpt-migration): MIT; referenced for one JSON per chat, time ordering and file-name sanitizing ideas.
- [JSZip 3.10.1](https://stuk.github.io/jszip/): MIT or GPL-3.0-or-later; used here under the MIT terms.
- [docx 9.7.1](https://docx.js.org/): MIT.

Copies of the third-party licenses are in `vendor/`.

## License

This project currently has no open-source license. A public repository only means the source can be viewed; it does not grant permission to copy, modify, distribute or use it commercially. Third-party components remain under their own licenses; copies are in `vendor/`.

## Reporting issues

When opening an issue, please include:

- Chrome / Edge version;
- extension version;
- personal or Team / Business workspace;
- whether archived chats, projects or attachments were included;
- the export formats chosen;
- the error text shown in the tool;
- the error code from `export-result.json` or the diagnostic report.

Remove company names, conversation IDs, Workspace IDs, file names and other sensitive information from reports before uploading them to a public issue.
