# v0.3.4: Auto-reformat and title UI fallback

## Status

Done; ready to release.

## Requirements

- After each history context receives "Restored", automatically send "Please reformat the content above and output it again."
- The next JSON may only be handled after the second ChatGPT reply has fully generated.
- Improve handling of HTTP 400 from title restore, so a technical error doesn't overshadow a content restore that already finished.

## Implementation

- Record the number of assistant nodes before the first send, and only match a "Restored" reply added by this send.
- Record the node count again before the second send; wait for a new reply, for the stop-generating button to disappear, for the send button to come back, and for the text to stay stable.
- When `IMPORT_ONE` finishes it returns `contextRestored`, `reformatted`, `titleRestored`, `titleMethod`, `warning` and `warningDetails`.
- When the title PATCH hits a definite failure such as 400, the same request is not repeated; instead it falls back to inline rename in the current ChatGPT sidebar.
- If both the API and the page rename fail, the UI only suggests a manual rename; the HTTP status and response summary are kept in the downloadable report.
- Reformatting and title are post-creation steps; if they fail, `success_with_warning` is recorded and the chat is excluded from re-import.

## Acceptance contract

- Three JSON files produce six sends in total, each strictly "history context → reformat request".
- The next history context is sent only after the previous reformatted reply has fully finished.
- The first, test-imported file is not repeated in the batch stage.
- Each file gets its own unique conversation ID.
- After a title API 400, the report shows `titleMethod: ui` if the page rename succeeds; if it still fails, the content stays successful and an actionable hint is shown.
- The tool page log shows no HTTP technical noise; the report keeps the technical details.
- Automated tests, static checks, all JavaScript syntax, dependency audit and isolated browser regression pass.

## Effect on use

Each chat uses two model messages, and import usually takes longer than in v0.3.3. Processing is still one chat at a time, so several records generating at once can't mix up context or page navigation.
