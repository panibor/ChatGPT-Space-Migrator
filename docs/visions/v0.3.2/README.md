# v0.3.2: Import target workspace and reconnect fixes

## Status

Done; ready to release.

## Root cause

After the import tool connected to a team workspace, the dropdown still defaulted to "Personal workspace". When the test import started, the program detected that the target workspace differed from the ChatGPT tab's actual workspace, and stopped before sending.

In addition, the test import navigates the ChatGPT tab to a new chat page. When the page refresh briefly dropped the connection, the old logic rebuilt the dropdown again and lost the original target; even if the right one was chosen at the start, it could become the personal workspace after reconnecting.

## Fix scope

- After the first connection, default to the ChatGPT tab's current real workspace.
- Pin the target workspace when each import task starts, instead of re-reading it from the refreshed UI.
- Explicitly restore the pinned target workspace when the page reconnects.
- Restore the "Connected" status as well after a successful reconnect.
- Keep the target workspace safety check: if the user manually picks a target different from ChatGPT's current workspace, sending is still blocked.

## User data check

In the folder `chatgpt_team_all_2026-09-07 (1)`:

- 28 chat JSON files;
- 27 contain user messages and ChatGPT replies and can be imported;
- 1 contains only user messages with no ChatGPT reply, and is skipped under the existing complete-Q&A rule;
- the check found 172 Q&A messages and 280,598 text characters in total.

## Acceptance

- After connecting to a team workspace, the import target automatically shows the current team workspace.
- Checking the user's real export folder finds 27 valid chats.
- Refreshing the ChatGPT page during the test import leaves the target workspace unchanged.
- The first chat is created as a separate new chat, receives "Restored" and gets its original title back.
- After the test import passes, the batch import button unlocks normally.
- Browser console: 0 errors, 0 warnings.

Full review and verification evidence: [review.md](review.md).
