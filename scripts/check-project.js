const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const failures = [];

if (manifest.manifest_version !== 3) failures.push("manifest_version 必须为 3");

const allowedPermissions = new Set(["tabs", "scripting"]);
for (const permission of manifest.permissions || []) {
    if (!allowedPermissions.has(permission)) failures.push(`发现未批准权限：${permission}`);
}
for (const permission of allowedPermissions) {
    if (!(manifest.permissions || []).includes(permission)) failures.push(`缺少必要权限：${permission}`);
}

const packageFile = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
if (manifest.version !== packageFile.version) failures.push("manifest.json 与 package.json 版本不一致");

for (const host of manifest.host_permissions || []) {
    if (!/^https:\/\/(?:\*\.)?(?:chatgpt\.com|chat\.openai\.com)\/\*$/.test(host)) {
        failures.push(`发现超出范围的主机权限：${host}`);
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
        failures.push(`UTF-8 BOM：${relative}`);
    }
}

const runtime = fs.readFileSync(path.join(root, "page", "page-runtime.js"), "utf8");
if (/localStorage\.setItem\([^)]*(token|authorization)/i.test(runtime)) failures.push("页面 Runtime 疑似持久化令牌");
if (/postMessage\([^)]*(accessToken|Authorization)/i.test(runtime)) failures.push("页面 Runtime 疑似通过消息发送令牌");
if (!/link\.download\s*=\s*filename/.test(runtime) || !/document\.body\.appendChild\(link\)/.test(runtime) || !/link\.click\(\)/.test(runtime)) {
    failures.push("页面 Runtime 缺少同源 Blob 下载逻辑");
}
if (!/backend-api\/conversations\/\$\{encodeURIComponent\(conversationId\)\}/.test(runtime)) failures.push("缺少新版聊天详情分页接口回退");
if (!/extractWorkspaceDirectoryItems/.test(runtime) || !/accounts\/check\/v4-2023-04-27/.test(runtime)) {
    failures.push("账号目录没有兼容新版 items 名称或旧版检查接口");
}
if (!/titleRestored/.test(runtime) || !/标题未自动恢复/.test(runtime)) {
    failures.push("导入成功后缺少标题恢复降级结果");
}
if (!/REFORMAT_PROMPT/.test(runtime) || !/waitForAssistantCompletion/.test(runtime) || !/reformatted/.test(runtime)) {
    failures.push("导入流程缺少自动整理或完整回答等待");
}
if (!/renameConversationFromUi/.test(runtime) || !/titleMethod/.test(runtime)) {
    failures.push("标题接口失败后缺少页面重命名兜底");
}

const startupScripts = (manifest.content_scripts || []).flatMap(item => item.js || []);
for (const vendor of ["vendor/jszip.min.js", "vendor/docx.iife.js"]) {
    if (startupScripts.includes(vendor)) failures.push(`大体积导出组件不应随页面启动加载：${vendor}`);
}

const tool = fs.readFileSync(path.join(root, "tool", "tool.js"), "utf8");
if (!/chrome\.scripting\.executeScript/.test(tool)) failures.push("缺少导出组件按需注入逻辑");
if (!/renderSpaces\(true\)/.test(tool)) failures.push("连接后未默认选中 ChatGPT 当前空间");
if (!/await prepareImportTab\(workspaceId\)/.test(tool) || !/await reconnectExistingTab\(tabId, workspaceId\)/.test(tool)) {
    failures.push("导入导航期间没有固定目标空间");
}
if (!/success_with_warning/.test(tool) || !/state\.importedPaths\.add\(item\.path\)/.test(tool)) {
    failures.push("标题恢复失败时没有保留正文导入成功状态");
}
if (!/contextRestored/.test(tool) || !/reformatted/.test(tool) || !/warningDetails/.test(tool)) {
    failures.push("导入报告缺少上下文、整理或警告详情字段");
}
if (!/function setButtonVisual\(/.test(tool) || !/function setTaskState\(/.test(tool) || !/停止请求已收到/.test(tool)) {
    failures.push("导入导出操作缺少按钮状态、任务状态或停止反馈");
}
const toolHtml = fs.readFileSync(path.join(root, "tool", "tool.html"), "utf8");
const toolCss = fs.readFileSync(path.join(root, "tool", "tool.css"), "utf8");
if (!/id="export-task"[^>]*data-state="idle"/.test(toolHtml) || !/id="import-task"[^>]*data-state="idle"/.test(toolHtml)) {
    failures.push("导入导出任务区域缺少初始状态标记");
}
if (!/\.button\.is-busy::before/.test(toolCss) || !/\[data-state="running"\]/.test(toolCss)) {
    failures.push("导入导出任务缺少处理中视觉反馈");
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
    if (!fs.existsSync(path.join(root, file))) failures.push(`缺少文件：${file}`);
});

if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
}

console.log(`检查通过：Manifest V3、权限、主机范围、UTF-8 无 BOM、依赖与令牌边界（${files.length} 个文件）`);
