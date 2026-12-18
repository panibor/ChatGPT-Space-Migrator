---
name: ChatGPT Space Migrator
description: A dense, low-distraction interface for a local backup tool.
colors:
  background: oklch(1 0 0)
  surface: oklch(0.975 0.006 75)
  ink: oklch(0.19 0.015 255)
  muted: oklch(0.46 0.018 255)
  primary: oklch(0.62 0.155 74.6)
  accent: oklch(0.32 0.09 255)
  success: oklch(0.49 0.13 150)
  warning: oklch(0.63 0.14 75)
  danger: oklch(0.53 0.18 28)
typography:
  family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
  baseSize: 15px
rounded:
  control: 8px
  panel: 12px
spacing:
  unit: 4px
---

# Visual guidelines

## Setting

Users review large amounts of private chats, attachments and failures in a daytime office setting. The interface should feel like a steady backup console: clear, quiet, with moderate information density.

## Color rules

Restrained strategy. Pure white is the main background, with a faint honey-tinted neutral surface for the tool areas. Honey orange is used only for the primary button, the current selection and key progress. Deep ink blue is for links and informational states; success, warning and failure colors express only their meaning.

Filled primary buttons use near-white text. Secondary buttons use a solid border with no shadow. Panels use a border or a light surface color, never with a large shadow on top.

## Information architecture

```text
Top bar: product name / ChatGPT connection status / reconnect
Left nav: Export chats / Import chats / How to use
Main area:
  Export: workspace → list and filters → formats and attachments → progress and report
  Import: target workspace → folder check → test import → batch → report
Bottom status: current task, succeeded, skipped, failed, stopped
```

Wide screens use a fixed narrow sidebar and a fluid main area; narrow screens turn the nav into top tabs and stack the filters vertically. The list is one real data region; individual chats are not turned into separate cards.

## Components

- Top status bar: shows connection status, current domain and workspace; never shows the token.
- Workspace picker: the personal workspace is always available; detected Team / Business workspaces are listed by ID.
- Chat list: checkbox, title, project, archive status, updated time; supports search, scope, status and date filters.
- Format picker: three checkboxes for JSON, Markdown and Word; at least one must stay on.
- Attachment picker: three separate checkboxes for user files, visible images and GPT files; all off by default.
- Task progress: determinate progress bar, current chat, succeeded/skipped/failed counts and a stop button.
- Import gate: until the test import passes, the batch import button stays disabled and explains why.

## States

- First run: explain to open and sign in to ChatGPT first, then click connect.
- Loading: skeleton list rows, keeping the filter area in place to avoid layout shift.
- Empty: say the current filter has no results and offer an action to clear filters.
- Error: give the stage where it happened, the HTTP status or selector problem, and the next step.
- Success: show the output file name, chat count, attachment counts and a link to the report.
- Stopped: keep finished results and mark items not started as unprocessed.

## Motion

Use 160–220 ms fades or color transitions only for tab switches, progress updates and status notices. In reduced-motion mode, drop the transitions; content is always visible by default.

## Copy

Use actions and outcomes: `Load chats`, `Export selected`, `Test-import first chat`, `Continue batch import`, `Stop task`. Avoid claims that can't be proven, such as "smart migration" or "perfect restore".
