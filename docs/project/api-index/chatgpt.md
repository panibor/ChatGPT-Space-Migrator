# ChatGPT internal API index

> Last updated: 2026-09-07
> Note: these are non-public endpoints currently used by the web app, collected here as a single place to maintain them.

| Method and path | Purpose | Workspace header | Main errors |
| --- | --- | --- | --- |
| `GET /api/auth/session?unstable_client=true` | Get the current session access token | None | 401, no token |
| `GET /backend-api/accounts` | Fill in team workspace names from the new `items[].id/name` | None | 401, 404 |
| `GET /backend-api/accounts/check/v4-2023-04-27` | Support the old account directory shape | None | 401, 404 |
| `GET /backend-api/accounts/check` | Fallback source for team workspace names | None | 401, 404 |
| `GET /backend-api/conversations` | Paged summaries of regular/archived chats | Required for Team | 401, 403, 429 |
| `GET /backend-api/conversation/{id}` | Full conversation tree | Required for Team | 403, 404, 429 |
| `GET /backend-api/conversations/{id}` | Fallback to the new paged chat detail | Required for Team | 403, 404, 429 |
| `GET /backend-api/gizmos/snorlax/sidebar` | Project list | Required for Team | 403, 404, 429 |
| `GET /backend-api/gizmos/{id}/conversations` | Paged project chats | Required for Team | 403, 404, 429 |
| `GET /backend-api/files/download/{fileId}` | Download metadata or binary for user files/images | Required for Team | 403, 404, 410 |
| `GET /backend-api/conversation/{id}/interpreter/download` | GPT-generated files | Required for Team | 403, 404, 410 |
| `PATCH /backend-api/conversation/{id}` | Restore the new chat's title; on failure, try renaming in the web sidebar | Required for Team | 400, 403, 404, 429 |

## Request headers

- `Authorization: Bearer <session access token>`
- `oai-device-id: <current device id>` (when available)
- `ChatGPT-Account-Id: <workspace id>` (team workspaces)

## RPC contract

| Action | Input | Output |
| --- | --- | --- |
| `GET_CONTEXT` | None | Personal workspace, detected workspace names/IDs/plans, current page |
| `LIST_CONVERSATIONS` | `workspaceId/includeArchived/includeProjects` | Array of chat summaries |
| `START_EXPORT` | Selected summaries, formats, attachment types | Starts the ZIP download in the page; returns `jobId`, file name and result counts |
| `STOP_JOB` | `jobId` | Whether the job was marked as stopped |
| `IMPORT_ONE` | Title, compact history prompt, target workspace | New conversation ID, `contextRestored`, `reformatted`, `titleRestored`, `titleMethod` and optional warning details |

Every RPC carries `channel`, `version` and `requestId`; errors return a stable `code/message/details`.

`IMPORT_ONE` first sends the history context and waits for the "Restored" reply to finish completely, then sends "Please reformat the content above and output it again." A single task only returns after the second reply has stopped generating and its text is stable. The title PATCH is a non-public endpoint; if it fails, the page runtime tries inline rename in the current sidebar, and only asks for a manual rename if that fails too.
