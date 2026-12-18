const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "tool", "tool.html"), "utf8");
const css = fs.readFileSync(path.join(root, "tool", "tool.css"), "utf8");
const script = fs.readFileSync(path.join(root, "tool", "tool.js"), "utf8");

test("main import/export actions have visible state and accessibility hooks", () => {
    for (const id of ["start-export", "stop-export", "test-import", "batch-import"]) {
        assert.match(html, new RegExp(`id=\"${id}\"[^>]*aria-busy=\"false\"`));
    }
    assert.match(html, /id="export-task"[^>]*data-state="idle"/);
    assert.match(html, /id="import-task"[^>]*data-state="idle"/);
    assert.match(html, /id="export-task-title"[^>]*aria-live="polite"/);
    assert.match(html, /id="import-task-detail"[^>]*aria-live="polite"/);
    assert.match(css, /\.button\.is-busy::before/);
    assert.match(css, /\[data-state="running"\]/);
    assert.match(css, /prefers-reduced-motion/);
    assert.match(script, /function setButtonVisual\(/);
    assert.match(script, /function setTaskState\(/);
    assert.match(script, /Stop requested/);
    assert.match(script, /Checking/);
});
