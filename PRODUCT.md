---
name: ChatGPT Space Migrator
description: A local tool for everyday users to back up, filter, export and restore context from ChatGPT personal and team workspaces.
---

# Product definition

## Register

product

## Platform

web (Chrome / Edge Manifest V3 extension)

## Users

- Everyday users who need to back up chats from their ChatGPT personal workspace.
- Members who need to migrate their own chats in a Team / Business workspace.
- Users who want to pick only some chats, attachments or output formats out of a large history.

## Purpose

Turn scripts that had to be run in the DevTools (F12) console into a visual extension: connect to the signed-in ChatGPT, filter and export personal or team workspace chats, and restore compact JSON files one by one as separate new chats in a target workspace.

## Positioning

This is a local backup and context-restore tool, not an official OpenAI migration service. Its priorities are: data never leaves the user, every step can be checked, and failures can be diagnosed.

## Core capabilities

- Switch between personal and Team / Business workspaces.
- Lists of regular, archived and project chats, with selection of specific chats.
- JSON, Markdown and Word formats in any combination.
- Optional export of user files, visible images and GPT-generated files.
- Citation marker cleanup, attachment diagnostic reports and progress control for large batches.
- JSON folder check, mandatory test import, batch restore with titles, and a result report.

## Product principles

1. Data only moves between the user's browser, local files and the current ChatGPT session.
2. Show a lightweight list first; read full chats and attachments only after selection.
3. Keep text export isolated from attachment failures; every failure reason must be traceable.
4. Never describe context restore as native history writing.
5. High-risk batch operations must first be verified on one real record.

## Personality

Restrained, direct, trustworthy. Like a reliable desktop backup tool, not a marketing page or a technical console.

## Directions not taken

- Don't make users copy a token or Workspace ID, or open DevTools.
- No third-party servers, telemetry, remote scripts or runtime CDN.
- No piles of decorative cards, gradients, glass effects or pointless motion.
- Don't hide real risks such as rate limits, expired attachments or overly long context.

## Accessibility

- Workspace, filters, selection and task controls all work from the keyboard.
- Body text contrast at least 4.5:1, aiming for 7:1 on main text.
- State never relies on color alone; it always has text plus an icon or symbol.
- Supports `prefers-reduced-motion`; focus styles are clearly visible.

## Product limits

- ChatGPT's internal web API and DOM can change at any time.
- Import only creates one new message holding the old Q&A as context; it cannot restore original message bubbles, message IDs, branches, model state or the exact timeline.
- Users can only export data the current account has access to.
