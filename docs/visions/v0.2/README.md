# v0.2: Workspace names, reliable download and GitHub docs

## Status

Historical version, superseded by v0.3. In real use, the old detail API stopped working and cross-context Blob URL downloads failed; do not publish this version again.

## Scope

- Get team workspace names from the sign-in session, page state and account API.
- Replace the in-page async click download with the extension download manager taking over and waiting for completion.
- Rewrite a detailed README suitable for a GitHub project page.

## Acceptance

- The UI no longer shows a Workspace ID as the workspace name.
- An isolated browser actually generates a test ZIP, and its completion and contents can be confirmed in the downloads list.
- Existing core, DOCX, permission, token boundary and responsive UI tests keep passing.

## Verification results

- Automated tests 10/10 passed.
- Project static check and all JavaScript syntax checks passed.
- Dependency audit: 0 vulnerabilities.
- An isolated browser really started a ZIP download; unpacking and compact JSON content checks passed.
- Release review: see [review.md](review.md).
