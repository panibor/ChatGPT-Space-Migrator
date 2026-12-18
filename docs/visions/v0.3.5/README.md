# v0.3.5: Import/export action feedback

## Status

Done; ready to release.

## Goals

- Show clear feedback right after clicking export, import, test import, batch and stop.
- Make the current stage, progress and result of long tasks visible on both the button and the task area.
- Prevent double clicks, and keep task state understandable from the keyboard and to screen readers.

## Implementation

- The export button updates its own label through the prepare, library loading, text, attachments, ZIP packing and finish stages, and shows a busy animation.
- The import folder check shows "Checking" and then the number of valid chats; the test-import and batch buttons show the current stage and count.
- The stop button immediately changes to "Stopping…" after a click, locks against repeated requests, and confirms the request with a toast and the task details.
- The export task area and the import progress area share the `idle`, `ready`, `running`, `success`, `warning`, `error` and `stopped` states.
- Main actions get `aria-busy`, `aria-live`, progress `aria-valuetext` and success/failure semantics.

## Acceptance

- Automated tests 14/14 pass.
- `npm run check` passes; manifest and package versions are both 0.3.5.
- `tool/tool.js` passes the Node.js syntax check.
- UI contract tests cover button state hooks, task state markers, stop feedback and reduced-motion rules.
- No import or export clicks were run on the user's real ChatGPT account, to avoid creating chats, using model quota or causing download side effects.

## Impact

- While a task runs, the main button shows the stage label, and its width is fixed to reduce layout shift.
- After finishing you can export again straight away; the import report button shows the number of finished results.
- Business APIs, the export JSON structure and the import protocol are unchanged.
