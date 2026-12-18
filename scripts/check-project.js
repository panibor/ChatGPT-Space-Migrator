const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const failures = [];

if (manifest.manifest_version !== 3) failures.push("manifest_version must be 3");

const allowedPermissions = new Set(["tabs", "scripting"]);
for (const permission of manifest.permissions || []) {
    if (!allowedPermissions.has(permission)) failures.push(`Unapproved permission found: ${permission}`);
}
for (const permission of allowedPermissions) {
    if (!(manifest.permissions || []).includes(permission)) failures.push(`Missing required permission: ${permission}`);
}

const packageFile = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
if (manifest.version !== packageFile.version) failures.push("manifest.json and package.json versions differ");

for (const host of manifest.host_permissions || []) {
    if (!/^https:\/\/(?:\*\.)?(?:chatgpt\.com|chat\.openai\.com)\/\*$/.test(host)) {
        failures.push(`Out-of-scope host permission found: ${host}`);
    }
}

const ignored = new Set(["node_modules", ".git", ".playwright-cli", "output", "release"]);
function walk(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        if (ignored.has(entry.name)) return [];
        const fullPath = path.join(directory, entry.name);
        return entry.isDirectory() ? walk(fullPath) : [fullPath];
    });
}

const files = walk(root);
for (const file of files) {
    const relative = path.relative(root, file);
    const extension = path.extname(file).toLowerCase();
    if (![".js", ".json", ".html", ".css", ".md", ".txt"].includes(extension)) continue;
    const content = fs.readFileSync(file);
    if (content.length >= 3 && content[0] === 0xef && content[1] === 0xbb && content[2] === 0xbf) {
        failures.push(`UTF-8 BOM: ${relative}`);
    }
}

const runtime = fs.readFileSync(path.join(root, "page", "page-runtime.js"), "utf8");
if (/localStorage\.setItem\([^)]*(token|authorization)/i.test(runtime)) failures.push("Page runtime appears to persist the token");
if (/postMessage\([^)]*(accessToken|Authorization)/i.test(runtime)) failures.push("Page runtime appears to send the token via messages");
if (!/link\.download\s*=\s*filename/.test(runtime) || !/document\.body\.appendChild\(link\)/.test(runtime) || !/link\.click\(\)/.test(runtime)) {
    failures.push("Page runtime is missing same-origin Blob download logic");
}
if (!/backend-api\/conversations\/\$\{encodeURIComponent\(conversationId\)\}/.test(runtime)) failures.push("Missing fallback for the new paged chat detail API");
if (!/extractWorkspaceDirectoryItems/.test(runtime) || !/accounts\/check\/v4-2023-04-27/.test(runtime)) {
    failures.push("Account directory does not handle the new items names or the old check endpoint");
}
if (!/titleRestored/.test(runtime) || !/Title was not restored automatically/.test(runtime)) {
    failures.push("Missing fallback result when the title is not restored after import");
}
if (!/REFORMAT_PROMPT/.test(runtime) || !/waitForAssistantCompletion/.test(runtime) || !/reformatted/.test(runtime)) {
    failures.push("Import flow is missing auto-reformat or waiting for the full reply");
}
if (!/renameConversationFromUi/.test(runtime) || !/titleMethod/.test(runtime)) {
    failures.push("Missing UI rename fallback when the title API fails");
}

const startupScripts = (manifest.content_scripts || []).flatMap(item => item.js || []);
for (const vendor of ["vendor/jszip.min.js", "vendor/docx.iife.js"]) {
    if (startupScripts.includes(vendor)) failures.push(`Large export library should not load at page start: ${vendor}`);
}

const tool = fs.readFileSync(path.join(root, "tool", "tool.js"), "utf8");
if (!/chrome\.scripting\.executeScript/.test(tool)) failures.push("Missing on-demand injection of export libraries");
if (!/renderSpaces\(true\)/.test(tool)) failures.push("The current ChatGPT workspace is not selected by default after connecting");
if (!/await prepareImportTab\(workspaceId\)/.test(tool) || !/await reconnectExistingTab\(tabId, workspaceId\)/.test(tool)) {
    failures.push("Target workspace is not pinned during import navigation");
}
if (!/success_with_warning/.test(tool) || !/state\.importedPaths\.add\(item\.path\)/.test(tool)) {
    failures.push("Successful content import is not kept when title restore fails");
}
if (!/contextRestored/.test(tool) || !/reformatted/.test(tool) || !/warningDetails/.test(tool)) {
    failures.push("Import report is missing context, reformat or warning detail fields");
}
if (!/function setButtonVisual\(/.test(tool) || !/function setTaskState\(/.test(tool) || !/Stop requested/.test(tool)) {
    failures.push("Import/export actions are missing button state, task state or stop feedback");
}
const toolHtml = fs.readFileSync(path.join(root, "tool", "tool.html"), "utf8");
const toolCss = fs.readFileSync(path.join(root, "tool", "tool.css"), "utf8");
if (!/id="export-task"[^>]*data-state="idle"/.test(toolHtml) || !/id="import-task"[^>]*data-state="idle"/.test(toolHtml)) {
    failures.push("Import/export task areas are missing the initial state marker");
}
if (!/\.button\.is-busy::before/.test(toolCss) || !/\[data-state="running"\]/.test(toolCss)) {
    failures.push("Import/export tasks are missing in-progress visual feedback");
}

const required = [
    "popup/popup.html",
    "tool/tool.html",
    "content/content-script.js",
    "page/page-runtime.js",
    "shared/core.js",
    "vendor/jszip.min.js",
    "vendor/docx.iife.js",
    "vendor/JSZip-LICENSE.md",
    "vendor/docx-LICENSE.txt"
];
required.forEach(file => {
    if (!fs.existsSync(path.join(root, file))) failures.push(`Missing file: ${file}`);
});

if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
}

console.log(`Checks passed: Manifest V3, permissions, host scope, UTF-8 without BOM, dependencies and token boundaries (${files.length} files)`);
