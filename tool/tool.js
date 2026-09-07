(function () {
    "use strict";

    const CHANNEL = "CHATGPT_SPACE_MIGRATOR";
    const VERSION = 1;
    const PAGE_SIZE = 100;
    const core = window.ChatMigrationCore;
    const state = {
        tabId: null,
        port: null,
        context: null,
        conversations: [],
        filtered: [],
        selected: new Set(),
        visibleCount: PAGE_SIZE,
        listLoading: false,
        exportRunning: false,
        exportJobId: null,
        exportOutcome: "idle",
        exportStopRequested: false,
        exportButtonLabel: "",
        importItems: [],
        invalidFiles: [],
        importedPaths: new Set(),
        importResults: [],
        importRunning: false,
        importJobId: null,
        importCancelled: false,
        importMode: null,
        importOutcome: "idle",
        importStopRequested: false,
        importButtonLabel: "",
        importCurrent: 0,
        importTotal: 0,
        testPassed: false,
        pending: new Map(),
        logs: [],
        debounce: null
    };

    const elements = {};

    document.addEventListener("DOMContentLoaded", init);

    async function init() {
        cacheElements();
        bindEvents();
        showView(location.hash === "#import" ? "import" : "export");
        await connectToChatGPT(false);
    }

    function cacheElements() {
        const ids = [
            "connection-dot", "connection-text", "reconnect", "export-space", "load-conversations",
            "export-notice", "conversation-summary", "select-filtered", "clear-selection",
            "conversation-search", "filter-scope", "filter-archived", "filter-time-field",
            "filter-start", "filter-end", "conversation-list", "load-more", "start-export",
            "stop-export", "export-task", "export-state-label", "export-task-title", "export-task-detail", "export-progress", "import-space",
            "import-files", "import-summary", "test-import", "batch-import", "stop-import",
            "download-import-report", "batch-lock-note", "import-task-detail", "import-progress",
            "import-task", "import-state-label", "import-file-picker", "import-file-label", "import-log", "toast"
        ];
        ids.forEach(id => { elements[id] = document.getElementById(id); });
    }

    function bindEvents() {
        document.querySelectorAll(".nav-item").forEach(button => {
            button.addEventListener("click", () => showView(button.dataset.view));
        });
        elements.reconnect.addEventListener("click", () => connectToChatGPT(true));
        elements["load-conversations"].addEventListener("click", loadConversations);
        elements["select-filtered"].addEventListener("click", selectFiltered);
        elements["clear-selection"].addEventListener("click", clearSelection);
        elements["load-more"].addEventListener("click", () => {
            state.visibleCount += PAGE_SIZE;
            renderConversationList();
        });
        elements["conversation-list"].addEventListener("change", onConversationChecked);
        elements["conversation-search"].addEventListener("input", () => {
            clearTimeout(state.debounce);
            state.debounce = setTimeout(applyFilters, 120);
        });
        ["filter-scope", "filter-archived", "filter-time-field", "filter-start", "filter-end"].forEach(id => {
            elements[id].addEventListener("change", applyFilters);
        });
        document.querySelectorAll("input[name='format']").forEach(input => input.addEventListener("change", updateExportButtons));
        elements["start-export"].addEventListener("click", startExport);
        elements["stop-export"].addEventListener("click", stopExport);
        elements["import-files"].addEventListener("change", inspectImportFiles);
        elements["test-import"].addEventListener("click", runTestImport);
        elements["batch-import"].addEventListener("click", runBatchImport);
        elements["stop-import"].addEventListener("click", stopImport);
        elements["download-import-report"].addEventListener("click", downloadImportReport);
    }

    function showView(name) {
        document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === name));
        document.querySelectorAll(".view").forEach(view => {
            const active = view.id === `view-${name}`;
            view.classList.toggle("active", active);
            view.hidden = !active;
        });
        location.hash = name;
    }

    async function connectToChatGPT(openWhenMissing) {
        setConnection("connecting", "正在查找 ChatGPT…");
        disconnectPort();

        const tabs = await chrome.tabs.query({ url: ["https://chatgpt.com/*", "https://*.chatgpt.com/*", "https://chat.openai.com/*"] });
        const candidates = tabs.sort((left, right) => Number(right.active) - Number(left.active));

        for (const tab of candidates) {
            if (!tab.id) continue;
            try {
                await chrome.tabs.sendMessage(tab.id, { type: "CHATGPT_SPACE_MIGRATOR_PING" });
                state.tabId = tab.id;
                const port = chrome.tabs.connect(tab.id, { name: "chatgpt-space-migrator" });
                state.port = port;
                port.onMessage.addListener(onPortMessage);
                port.onDisconnect.addListener(() => onPortDisconnect(port));
                const context = await rpc("GET_CONTEXT", {}, null, 20000);
                state.context = context;
                renderSpaces(true);
                setConnection("connected", `已连接：${new URL(context.href).hostname}`);
                setExportNotice("success", "连接成功。请选择来源空间并加载聊天。");
                return true;
            } catch {}
        }

        state.tabId = null;
        state.context = null;
        renderSpaces();
        setConnection("error", "没有可用的 ChatGPT 标签页");
        setExportNotice("error", "请打开并登录 ChatGPT，刷新该页面后再连接。");
        if (openWhenMissing) await chrome.tabs.create({ url: "https://chatgpt.com/" });
        return false;
    }

    function disconnectPort() {
        const port = state.port;
        state.port = null;
        if (port) {
            try { port.disconnect(); } catch {}
        }
        state.pending.forEach(item => item.reject(new Error("ChatGPT 连接已断开")));
        state.pending.clear();
    }

    function onPortDisconnect(port) {
        if (state.port !== port) return;
        state.port = null;
        state.tabId = null;
        state.context = null;
        setConnection("error", "ChatGPT 连接已断开");
        renderSpaces();
    }

    function onPortMessage(message) {
        if (message?.channel !== CHANNEL || message?.version !== VERSION || message?.direction !== "from-page") return;
        const pending = state.pending.get(message.requestId);
        if (!pending) return;

        if (message.type === "event") {
            pending.onEvent?.(message.event, message.data || {});
            return;
        }

        clearTimeout(pending.timer);
        state.pending.delete(message.requestId);
        if (message.ok) {
            pending.resolve(message.result);
        } else {
            const error = new Error(message.error?.message || "ChatGPT 操作失败");
            Object.assign(error, message.error || {});
            pending.reject(error);
        }
    }

    function rpc(action, payload, onEvent, timeout) {
        if (!state.port) return Promise.reject(new Error("尚未连接 ChatGPT"));
        const requestId = crypto.randomUUID();
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                state.pending.delete(requestId);
                reject(new Error("等待 ChatGPT 页面响应超时"));
            }, timeout || 20 * 60 * 1000);
            state.pending.set(requestId, { resolve, reject, onEvent, timer });
            state.port.postMessage({ channel: CHANNEL, version: VERSION, direction: "to-content", requestId, action, payload });
        });
    }

    function setConnection(status, text) {
        elements["connection-dot"].className = `status-dot ${status === "connected" ? "connected" : status === "error" ? "error" : ""}`;
        elements["connection-text"].textContent = text;
    }

    function renderSpaces(selectCurrentWorkspace) {
        const spaces = [
            { id: "", label: "个人空间" },
            ...(state.context?.workspaces || []).map((item, index) => {
                return {
                    id: item.id,
                    label: core.workspaceLabel(item, index)
                };
            })
        ];
        for (const id of ["export-space", "import-space"]) {
            const select = elements[id];
            const previous = select.value;
            select.replaceChildren(...spaces.map(space => {
                const option = document.createElement("option");
                option.value = space.id;
                option.textContent = space.label;
                return option;
            }));
            const preferred = selectCurrentWorkspace
                ? state.context?.currentWorkspaceId || ""
                : previous;
            if (spaces.some(space => space.id === preferred)) select.value = preferred;
            select.disabled = !state.context;
        }
        elements["load-conversations"].disabled = !state.context || state.exportRunning;
        updateImportButtons();
    }

    function shortId(value) {
        if (!value) return "";
        return value.length > 18 ? `${value.slice(0, 9)}…${value.slice(-6)}` : value;
    }

    function setExportNotice(type, text) {
        elements["export-notice"].className = `notice ${type || ""}`;
        elements["export-notice"].textContent = text;
    }

    function setButtonVisual(button, label, busy, result) {
        button.textContent = label;
        button.classList.toggle("is-busy", Boolean(busy));
        button.setAttribute("aria-busy", String(Boolean(busy)));
        if (result) button.dataset.result = result;
        else delete button.dataset.result;
    }

    function setTaskState(taskId, labelId, status, label) {
        const task = elements[taskId];
        task.dataset.state = status;
        task.setAttribute("aria-busy", String(status === "running"));
        elements[labelId].textContent = label;
    }

    function setProgress(id, value, text, indeterminate) {
        const progress = elements[id];
        if (indeterminate) progress.removeAttribute("value");
        else progress.value = Math.max(0, Math.min(100, Number(value) || 0));
        progress.setAttribute("aria-valuetext", text);
    }

    function setConversationControls(enabled) {
        ["conversation-search", "filter-scope", "filter-archived", "filter-time-field", "filter-start", "filter-end"].forEach(id => {
            elements[id].disabled = !enabled;
        });
        elements["select-filtered"].disabled = !enabled || state.filtered.length === 0;
        elements["clear-selection"].disabled = !enabled || state.selected.size === 0;
    }

    async function loadConversations() {
        if (!state.context || state.exportRunning || state.listLoading) return;
        state.listLoading = true;
        state.conversations = [];
        state.filtered = [];
        state.selected.clear();
        state.visibleCount = PAGE_SIZE;
        setConversationControls(false);
        elements["load-conversations"].disabled = true;
        elements["conversation-list"].innerHTML = skeletonRows();
        elements["conversation-summary"].textContent = "正在加载摘要…";
        setExportNotice("", "正在分页加载聊天摘要。完整正文和附件此时不会下载。");
        updateExportButtons();

        try {
            const result = await rpc("LIST_CONVERSATIONS", {
                workspaceId: elements["export-space"].value || null,
                includeArchived: true,
                includeProjects: true
            }, onListEvent, 30 * 60 * 1000);
            state.conversations = dedupeSummaries(result.items || state.conversations);
            applyFilters();
            const warning = result.warnings?.length ? ` ${result.warnings.join("；")}` : "";
            setExportNotice(result.warnings?.length ? "error" : "success", `列表加载完成，共 ${state.conversations.length} 条聊天。${warning}`);
        } catch (error) {
            setExportNotice("error", error.message);
            if (!state.conversations.length) elements["conversation-list"].innerHTML = emptyRow("没有加载到聊天。请确认空间、登录状态或稍后重试。");
        } finally {
            state.listLoading = false;
            setConversationControls(state.conversations.length > 0);
            updateExportButtons();
        }
    }

    function onListEvent(event, data) {
        if (event === "list-page") {
            state.conversations = dedupeSummaries([...state.conversations, ...(data.items || [])]);
            elements["conversation-summary"].textContent = `已加载 ${data.loaded || state.conversations.length} 条 · ${phaseLabel(data.phase)}`;
            if (state.conversations.length <= PAGE_SIZE) {
                state.filtered = state.conversations.slice();
                renderConversationList();
            }
        }
        if (event === "list-progress") elements["conversation-summary"].textContent = `正在读取项目 · 已发现 ${data.loaded || 0} 个`;
        if (event === "list-warning") setExportNotice("error", data.message || "部分聊天列表未加载");
    }

    function phaseLabel(phase) {
        return ({ active: "普通聊天", archived: "归档聊天", project: "项目聊天", projects: "项目列表" })[phase] || "加载中";
    }

    function dedupeSummaries(items) {
        const map = new Map();
        items.forEach(item => {
            if (!item?.id) return;
            const current = map.get(item.id);
            if (!current) {
                map.set(item.id, { ...item });
                return;
            }
            current.archived ||= item.archived;
            current.projectId ||= item.projectId;
            current.projectTitle ||= item.projectTitle;
            current.updateTime = Math.max(current.updateTime || 0, item.updateTime || 0);
        });
        return Array.from(map.values()).sort((left, right) => (right.updateTime || 0) - (left.updateTime || 0));
    }

    function applyFilters() {
        state.visibleCount = PAGE_SIZE;
        state.filtered = core.filterConversations(state.conversations, {
            query: elements["conversation-search"].value,
            scope: elements["filter-scope"].value,
            archived: elements["filter-archived"].value,
            timeField: elements["filter-time-field"].value,
            startDate: elements["filter-start"].value,
            endDate: elements["filter-end"].value
        });
        renderConversationList();
        updateExportButtons();
    }

    function renderConversationList() {
        const visible = state.filtered.slice(0, state.visibleCount);
        if (!visible.length) {
            elements["conversation-list"].innerHTML = emptyRow(state.conversations.length ? "当前筛选没有结果，请清空或修改筛选条件。" : "连接后加载聊天列表");
        } else {
            elements["conversation-list"].replaceChildren(...visible.map(item => conversationRow(item)));
        }
        elements["load-more"].hidden = state.visibleCount >= state.filtered.length;
        elements["load-more"].textContent = `显示更多（还有 ${Math.max(0, state.filtered.length - state.visibleCount)} 条）`;
        elements["conversation-summary"].textContent = state.conversations.length
            ? `共 ${state.conversations.length} 条 · 筛选 ${state.filtered.length} 条 · 已选 ${state.selected.size} 条`
            : "尚未加载";
        elements["select-filtered"].disabled = state.filtered.length === 0;
        elements["clear-selection"].disabled = state.selected.size === 0;
    }

    function conversationRow(item) {
        const row = document.createElement("tr");
        const checked = state.selected.has(item.id);
        row.innerHTML = `
            <td class="check-cell"><input type="checkbox" data-conversation-id="${escapeHtml(item.id)}" ${checked ? "checked" : ""} aria-label="选择 ${escapeHtml(item.title)}"></td>
            <td class="title-cell"><strong title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</strong><small>${escapeHtml(shortId(item.id))}</small></td>
            <td class="project-cell" title="${escapeHtml(item.projectTitle || "")}">${escapeHtml(item.projectTitle || "—")}</td>
            <td><span class="badge ${item.archived ? "archived" : ""}">${item.archived ? "已归档" : "正常"}</span></td>
            <td>${escapeHtml(core.formatTime(item.updateTime) || "—")}</td>
        `;
        return row;
    }

    function escapeHtml(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function skeletonRows() {
        return Array.from({ length: 7 }, () => '<tr><td colspan="5" class="empty-cell">正在加载…</td></tr>').join("");
    }

    function emptyRow(message) {
        return `<tr><td colspan="5" class="empty-cell">${escapeHtml(message)}</td></tr>`;
    }

    function onConversationChecked(event) {
        const checkbox = event.target.closest("input[data-conversation-id]");
        if (!checkbox) return;
        if (checkbox.checked) state.selected.add(checkbox.dataset.conversationId);
        else state.selected.delete(checkbox.dataset.conversationId);
        renderConversationList();
        updateExportButtons();
    }

    function selectFiltered() {
        state.filtered.forEach(item => state.selected.add(item.id));
        renderConversationList();
        updateExportButtons();
    }

    function clearSelection() {
        state.selected.clear();
        renderConversationList();
        updateExportButtons();
    }

    function selectedFormats() {
        return Array.from(document.querySelectorAll("input[name='format']:checked"), input => input.value);
    }

    function attachmentChoices() {
        return Object.fromEntries(Array.from(document.querySelectorAll("input[name='attachment']"), input => [input.value, input.checked]));
    }

    function updateExportButtons() {
        const ready = Boolean(state.context && state.selected.size && selectedFormats().length && !state.exportRunning);
        const canRepeat = ["success", "warning", "stopped"].includes(state.exportOutcome);
        const startLabel = state.exportRunning
            ? state.exportButtonLabel || "正在准备导出…"
            : canRepeat
                ? `再次导出（${state.selected.size}）`
                : state.exportOutcome === "error"
                    ? `重试导出（${state.selected.size}）`
                    : `导出选中项（${state.selected.size}）`;
        const startResult = state.exportOutcome === "error" ? "error" : state.exportOutcome === "warning" ? "warning" : canRepeat ? "success" : "";
        setButtonVisual(elements["start-export"], startLabel, state.exportRunning, startResult);
        elements["start-export"].disabled = !ready;

        setButtonVisual(elements["stop-export"], state.exportStopRequested ? "正在停止…" : "停止", state.exportStopRequested, "");
        elements["stop-export"].disabled = !state.exportRunning || state.exportStopRequested;

        setButtonVisual(elements["load-conversations"], state.listLoading ? "正在加载…" : state.conversations.length ? "重新加载" : "加载聊天", state.listLoading, "");
        elements["load-conversations"].disabled = !state.context || state.exportRunning || state.listLoading;
        elements["export-space"].disabled = !state.context || state.exportRunning;
    }

    async function startExport() {
        const formats = selectedFormats();
        if (!formats.length) return showToast("请至少选择一种导出格式");
        const entries = state.conversations.filter(item => state.selected.has(item.id));
        if (!entries.length) return;
        state.exportRunning = true;
        state.exportJobId = crypto.randomUUID();
        state.exportOutcome = "running";
        state.exportStopRequested = false;
        state.exportButtonLabel = "正在准备导出…";
        setProgress("export-progress", 0, "正在准备导出", true);
        setTaskState("export-task", "export-state-label", "running", "正在处理");
        elements["export-task-title"].textContent = "正在准备导出";
        elements["export-task-detail"].textContent = `共 ${entries.length} 条聊天`;
        updateExportButtons();
        showToast(`已开始导出 ${entries.length} 条聊天`);

        try {
            elements["export-task-title"].textContent = "正在加载导出组件";
            state.exportButtonLabel = "正在加载组件…";
            updateExportButtons();
            await loadExportLibraries(formats);
            const result = await rpc("START_EXPORT", {
                jobId: state.exportJobId,
                workspaceId: elements["export-space"].value || null,
                entries,
                formats,
                attachmentKinds: attachmentChoices(),
                selection: state.selected.size === state.conversations.length ? "all" : "selected"
            }, onExportEvent, 60 * 60 * 1000);
            elements["export-task-title"].textContent = "正在触发 ZIP 下载";
            elements["export-task-detail"].textContent = result.filename;
            if (!result.downloadStarted) throw new Error("导出数据已生成，但 ChatGPT 页面没有触发下载");
            setProgress("export-progress", 100, result.stopped ? "导出已停止，已保存完成项" : "导出完成");
            elements["export-task-title"].textContent = result.stopped ? "导出已停止" : "导出完成";
            elements["export-task-detail"].textContent = `${result.filename} · 成功 ${result.exported} · 失败 ${result.failed}${attachmentSummary(result.attachments)}`;
            state.exportOutcome = result.stopped ? "stopped" : result.failed ? "warning" : "success";
            setTaskState("export-task", "export-state-label", state.exportOutcome, result.stopped ? "已停止" : result.failed ? "完成，有失败项" : "已完成");
            setExportNotice(result.failed ? "error" : "success", result.stopped
                ? "已生成包含当前完成项的 ZIP，并触发浏览器下载。"
                : "ZIP 已由 ChatGPT 页面触发下载，请在浏览器下载记录中确认。");
            showToast(result.stopped ? "导出已停止，完成项已保存" : "导出完成，ZIP 下载已触发");
        } catch (error) {
            state.exportOutcome = "error";
            setProgress("export-progress", elements["export-progress"].value, "导出失败");
            setTaskState("export-task", "export-state-label", "error", "导出失败");
            elements["export-task-title"].textContent = "导出失败";
            elements["export-task-detail"].textContent = error.message;
            setExportNotice("error", error.message);
            showToast("导出失败，请查看任务说明");
        } finally {
            state.exportRunning = false;
            state.exportJobId = null;
            state.exportStopRequested = false;
            state.exportButtonLabel = "";
            updateExportButtons();
        }
    }

    async function loadExportLibraries(formats) {
        if (!state.tabId) throw new Error("尚未连接 ChatGPT");
        const files = ["vendor/jszip.min.js"];
        if (formats.includes("word")) files.push("vendor/docx.iife.js");
        await chrome.scripting.executeScript({
            target: { tabId: state.tabId },
            world: "MAIN",
            files
        });
    }

    function attachmentSummary(attachments) {
        if (!attachments) return "";
        return ` · 附件成功 ${attachments.downloaded} / 失败 ${attachments.failed}`;
    }

    function onExportEvent(event, data) {
        if (event === "export-progress") {
            const percent = data.total ? Math.round((data.current || 0) / data.total * 92) : 0;
            const currentPercent = elements["export-progress"].hasAttribute("value") ? elements["export-progress"].value : 0;
            setProgress("export-progress", Math.max(currentPercent, percent), `已处理 ${data.current || 0}/${data.total || 0}`);
            elements["export-task-title"].textContent = data.phase === "attachment" ? "正在下载附件" : "正在导出聊天";
            elements["export-task-detail"].textContent = data.attachment
                ? `${data.title} · ${data.attachment}`
                : `${data.current || 0}/${data.total || 0}${data.title ? ` · ${data.title}` : ""}`;
            state.exportButtonLabel = data.phase === "attachment"
                ? `正在下载附件 ${data.current || 0}/${data.total || 0}`
                : `正在导出 ${data.current || 0}/${data.total || 0}`;
            updateExportButtons();
        }
        if (event === "zip-progress") {
            setProgress("export-progress", 92 + Math.round((data.percent || 0) * 0.08), `正在压缩，${data.percent || 0}%`);
            elements["export-task-title"].textContent = "正在生成 ZIP";
            elements["export-task-detail"].textContent = `压缩进度 ${data.percent || 0}%`;
            state.exportButtonLabel = `正在打包 ${data.percent || 0}%`;
            updateExportButtons();
        }
    }

    async function stopExport() {
        if (!state.exportJobId || state.exportStopRequested) return;
        state.exportStopRequested = true;
        updateExportButtons();
        elements["export-task-detail"].textContent = "停止请求已收到；当前请求结束后会保存已完成项。";
        showToast("停止请求已收到");
        await rpc("STOP_JOB", { jobId: state.exportJobId }, null, 10000).catch(() => null);
    }

    async function inspectImportFiles() {
        const files = Array.from(elements["import-files"].files || []).filter(file => /\.json$/i.test(file.name));
        state.importItems = [];
        state.invalidFiles = [];
        state.importedPaths.clear();
        state.importResults = [];
        state.testPassed = false;
        state.importOutcome = "running";
        state.logs = [];
        elements["import-file-picker"].classList.add("is-busy");
        elements["import-file-picker"].setAttribute("aria-busy", "true");
        elements["import-file-label"].textContent = "正在预检…";
        setTaskState("import-task", "import-state-label", "running", "正在预检");
        setProgress("import-progress", 0, "正在预检文件", true);
        logImport("正在预检文件…", true);

        for (const file of files) {
            const path = file.webkitRelativePath || file.name;
            try {
                const data = JSON.parse(await file.text());
                if (data.format === "chatgpt-space-export-report-v1" || data.format === "chatgpt-space-attachment-report-v1") continue;
                const conversation = core.parseImportConversation(data, file.name.replace(/\.json$/i, ""));
                state.importItems.push({ ...conversation, path, prompt: core.buildImportPrompt(conversation) });
            } catch (error) {
                state.invalidFiles.push({ file: path, error: error.message });
            }
        }

        const messages = state.importItems.reduce((sum, item) => sum + item.messages.length, 0);
        const characters = state.importItems.reduce((sum, item) => sum + item.characters, 0);
        elements["import-summary"].textContent = [
            `有效聊天：${state.importItems.length}`,
            `问答消息：${messages}`,
            `正文字符：${characters}`,
            `忽略文件：${state.invalidFiles.length}`,
            characters > 1000000 ? "提示：内容较多，建议分批导入。" : ""
        ].filter(Boolean).join("\n");
        const hasItems = state.importItems.length > 0;
        state.importOutcome = hasItems ? "ready" : "error";
        setTaskState("import-task", "import-state-label", state.importOutcome, hasItems ? "可以试导" : "没有有效文件");
        setProgress("import-progress", 0, hasItems ? "预检完成，可以试导" : "预检完成，没有有效文件");
        elements["import-task-detail"].textContent = hasItems ? `预检完成 · ${state.importItems.length} 条聊天可以导入` : "预检完成 · 没有找到有效聊天";
        elements["import-file-picker"].classList.remove("is-busy");
        elements["import-file-picker"].setAttribute("aria-busy", "false");
        elements["import-file-label"].textContent = hasItems ? "重新选择文件夹" : "选择其他文件夹";
        logImport(hasItems ? "预检完成。请先试导第一条。" : "没有找到可导入的精简 JSON。", true);
        updateImportButtons();
        showToast(hasItems ? `预检完成：找到 ${state.importItems.length} 条聊天` : "没有找到可导入的精简 JSON");
    }

    function updateImportButtons() {
        const connected = Boolean(state.context);
        const hasItems = state.importItems.length > 0;
        const remaining = Math.max(0, state.importItems.length - state.importedPaths.size);
        elements["import-space"].disabled = !connected || state.importRunning;
        elements["import-files"].disabled = state.importRunning;

        const testBusy = state.importRunning && state.importMode === "test";
        const testLabel = testBusy
            ? state.importButtonLabel || "正在试导…"
            : state.testPassed
                ? "试导已通过"
                : state.importOutcome === "error" && state.importResults.length
                    ? "重新试导第一条"
                    : "试导第一条";
        setButtonVisual(elements["test-import"], testLabel, testBusy, state.testPassed ? "success" : state.importOutcome === "error" && state.importResults.length ? "error" : "");
        elements["test-import"].disabled = !connected || !hasItems || state.importRunning || state.testPassed;

        const batchBusy = state.importRunning && state.importMode === "batch";
        const batchLabel = batchBusy
            ? state.importButtonLabel || `正在导入（${state.importCurrent}/${state.importTotal}）`
            : state.testPassed && remaining === 0
                ? "批量导入已完成"
                : `继续批量导入${state.testPassed ? `（${remaining}）` : ""}`;
        setButtonVisual(elements["batch-import"], batchLabel, batchBusy, state.testPassed && remaining === 0 ? "success" : "");
        elements["batch-import"].disabled = !connected || !state.testPassed || state.importRunning || state.importedPaths.size >= state.importItems.length;

        setButtonVisual(elements["stop-import"], state.importStopRequested ? "正在停止…" : "停止任务", state.importStopRequested, "");
        elements["stop-import"].disabled = !state.importRunning;
        if (state.importStopRequested) elements["stop-import"].disabled = true;

        elements["download-import-report"].textContent = state.importResults.length ? `下载报告（${state.importResults.length}）` : "下载报告";
        elements["download-import-report"].disabled = !state.importResults.length || state.importRunning;
        elements["batch-lock-note"].textContent = state.testPassed
            ? remaining ? `试导已通过，还剩 ${remaining} 条。` : "全部聊天已经处理完成。"
            : "等待试导通过。";
    }

    async function runTestImport() {
        if (!state.importItems.length) return;
        state.importMode = "test";
        state.importOutcome = "running";
        state.importButtonLabel = "正在试导…";
        setTaskState("import-task", "import-state-label", "running", "正在试导");
        showToast("试导已开始，请等待 ChatGPT 完成两次回答");
        const item = state.importItems[0];
        const success = await runImportItem(item, true, 1, 1);
        state.testPassed = success;
        state.importMode = null;
        state.importButtonLabel = "";
        if (success) {
            const warning = state.importResults.at(-1)?.status === "success_with_warning";
            state.importOutcome = warning ? "warning" : "success";
            setTaskState("import-task", "import-state-label", state.importOutcome, warning ? "试导通过，有提醒" : "试导通过");
            logImport("试导通过，已开放批量导入。");
            showToast("试导通过，可以继续批量导入");
        } else {
            state.importOutcome = "error";
            setTaskState("import-task", "import-state-label", "error", "试导失败");
            logImport("试导未通过，不会开放批量导入。");
            showToast("试导失败，请查看导入进度");
        }
        updateImportButtons();
    }

    async function runBatchImport() {
        const remaining = state.importItems.filter(item => !state.importedPaths.has(item.path));
        if (!remaining.length || !state.testPassed) return;
        state.importRunning = true;
        state.importCancelled = false;
        state.importJobId = crypto.randomUUID();
        state.importMode = "batch";
        state.importOutcome = "running";
        state.importStopRequested = false;
        state.importCurrent = 1;
        state.importTotal = remaining.length;
        state.importButtonLabel = `正在导入（1/${remaining.length}）`;
        setTaskState("import-task", "import-state-label", "running", "正在批量导入");
        updateImportButtons();
        showToast(`批量导入已开始，共 ${remaining.length} 条`);

        try {
            for (let index = 0; index < remaining.length; index++) {
                if (state.importCancelled) break;
                await runImportItem(remaining[index], false, index + 1, remaining.length);
                await delay(900);
            }
        } finally {
            state.importRunning = false;
            state.importJobId = null;
            state.importMode = null;
            state.importStopRequested = false;
            state.importButtonLabel = "";
            elements["import-task-detail"].textContent = state.importCancelled ? "任务已停止" : "批量导入已结束";
            logImport(state.importCancelled ? "任务已停止，已完成结果仍然保留。" : "批量导入结束，可下载结果报告。");
            const batchResults = state.importResults.slice(-remaining.length);
            const hasFailed = batchResults.some(item => item.status === "failed");
            const hasWarning = batchResults.some(item => item.status === "success_with_warning");
            state.importOutcome = state.importCancelled ? "stopped" : hasFailed || hasWarning ? "warning" : "success";
            setTaskState("import-task", "import-state-label", state.importOutcome, state.importCancelled ? "已停止" : hasFailed ? "完成，有失败项" : hasWarning ? "完成，有提醒" : "全部完成");
            setProgress("import-progress", elements["import-progress"].value, state.importCancelled ? "批量导入已停止" : "批量导入已结束");
            updateImportButtons();
            showToast(state.importCancelled ? "导入已停止，完成项已保留" : hasFailed ? "批量导入结束，存在失败项" : "批量导入完成");
        }
    }

    async function runImportItem(item, test, current, total) {
        state.importRunning = true;
        state.importCancelled = false;
        state.importJobId ||= crypto.randomUUID();
        state.importCurrent = current;
        state.importTotal = total;
        state.importButtonLabel = test ? "正在试导（1/1）" : `正在导入（${current}/${total}）`;
        updateImportButtons();
        elements["import-task-detail"].textContent = `${current}/${total} · ${item.title}`;
        setProgress("import-progress", total ? Math.round((current - 1) / total * 100) : 0, `正在处理 ${current}/${total}`);
        logImport(`[${current}/${total}] ${item.title}`);

        try {
            const workspaceId = elements["import-space"].value;
            await prepareImportTab(workspaceId);
            if (state.importCancelled) throw new Error("任务已停止");
            const result = await rpc("IMPORT_ONE", {
                jobId: state.importJobId,
                workspaceId: workspaceId || null,
                title: item.title,
                prompt: item.prompt
            }, onImportEvent, 12 * 60 * 1000);
            state.importedPaths.add(item.path);
            const hasWarning = result.reformatted === false || result.titleRestored === false;
            const status = hasWarning ? "success_with_warning" : "success";
            state.importResults.push({
                file: item.path,
                title: item.title,
                status,
                conversationId: result.conversationId,
                contextRestored: result.contextRestored !== false,
                reformatted: result.reformatted !== false,
                titleRestored: result.titleRestored !== false,
                titleMethod: result.titleMethod || null,
                warning: result.warning || null,
                warningDetails: result.warningDetails || null
            });
            setProgress("import-progress", Math.round(current / total * 100), `已完成 ${current}/${total}`);
            if (hasWarning) {
                logImport(result.reformatted === false ? "✓ 历史上下文已恢复" : "✓ 内容已恢复并重新整理完成");
                logImport(`⚠ ${result.warning || "部分自动处理未完成"}；该聊天不会重复导入`);
            } else {
                logImport("✓ 内容恢复、重新整理和标题恢复完成");
            }
            return true;
        } catch (error) {
            state.importResults.push({ file: item.path, title: item.title, status: "failed", code: error.code || null, error: error.message });
            logImport(`✗ ${error.message}`);
            return false;
        } finally {
            if (test) {
                state.importRunning = false;
                state.importJobId = null;
                state.importStopRequested = false;
            }
            updateImportButtons();
        }
    }

    async function prepareImportTab(workspaceId) {
        if (!state.tabId) throw new Error("尚未连接 ChatGPT");
        const tabId = state.tabId;
        const currentWorkspaceId = state.context?.currentWorkspaceId || null;
        if ((workspaceId || null) !== currentWorkspaceId) {
            throw new Error("请先在 ChatGPT 标签页中切换到所选目标空间，再点击“连接 ChatGPT”刷新连接状态");
        }
        await chrome.tabs.update(tabId, { active: true, url: "https://chatgpt.com/" });
        await delay(1800);
        await reconnectExistingTab(tabId, workspaceId);
    }

    async function reconnectExistingTab(tabId, importWorkspaceId) {
        for (let attempt = 0; attempt < 30; attempt++) {
            try {
                await chrome.tabs.sendMessage(tabId, { type: "CHATGPT_SPACE_MIGRATOR_PING" });
                disconnectPort();
                state.tabId = tabId;
                const port = chrome.tabs.connect(tabId, { name: "chatgpt-space-migrator" });
                state.port = port;
                port.onMessage.addListener(onPortMessage);
                port.onDisconnect.addListener(() => onPortDisconnect(port));
                state.context = await rpc("GET_CONTEXT", {}, null, 15000);
                renderSpacesPreservingImport(importWorkspaceId);
                setConnection("connected", `已连接：${new URL(state.context.href).hostname}`);
                return;
            } catch {
                await delay(500);
            }
        }
        throw new Error("新聊天页面加载超时，请检查登录或验证页面");
    }

    function renderSpacesPreservingImport(importWorkspaceId) {
        const selectedImport = importWorkspaceId ?? elements["import-space"].value;
        const selectedExport = elements["export-space"].value;
        renderSpaces();
        if (Array.from(elements["import-space"].options).some(option => option.value === selectedImport)) elements["import-space"].value = selectedImport;
        if (Array.from(elements["export-space"].options).some(option => option.value === selectedExport)) elements["export-space"].value = selectedExport;
    }

    function onImportEvent(event, data) {
        if (event !== "import-progress") return;
        const labels = {
            "waiting-composer": "等待输入框",
            "waiting-conversation": "已发送，等待创建聊天",
            "waiting-reply": "等待 ChatGPT 确认上下文",
            "sending-reformat": "正在请求重新整理内容",
            "waiting-reformat": "正在等待整理后的回答",
            "renaming": "正在恢复原标题"
        };
        const phase = labels[data.phase] || data.phase;
        elements["import-task-detail"].textContent = `${phase} · ${data.title || ""}`;
        state.importButtonLabel = state.importMode === "test"
            ? `试导：${phase}`
            : `${state.importCurrent}/${state.importTotal} · ${phase}`;
        updateImportButtons();
    }

    async function stopImport() {
        if (!state.importRunning || state.importStopRequested) return;
        state.importCancelled = true;
        state.importStopRequested = true;
        updateImportButtons();
        elements["import-task-detail"].textContent = "停止请求已收到；当前请求结束后退出。";
        showToast("停止请求已收到");
        if (state.importJobId) await rpc("STOP_JOB", { jobId: state.importJobId }, null, 10000).catch(() => null);
        logImport("正在停止，当前请求结束后退出。", false);
    }

    function logImport(message, replace) {
        if (replace) state.logs = [];
        state.logs.push(`${new Date().toLocaleTimeString("zh-CN", { hour12: false })}  ${message}`);
        state.logs = state.logs.slice(-80);
        elements["import-log"].textContent = state.logs.join("\n");
        elements["import-log"].scrollTop = elements["import-log"].scrollHeight;
    }

    function downloadImportReport() {
        const report = {
            format: "chatgpt-team-import-report-v1",
            generatedAt: new Date().toISOString(),
            workspaceId: elements["import-space"].value || null,
            validFiles: state.importItems.length,
            ignoredFiles: state.invalidFiles,
            results: state.importResults
        };
        const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `chatgpt_import_report_${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
    }

    function showToast(message) {
        elements.toast.textContent = message;
        elements.toast.hidden = false;
        clearTimeout(showToast.timer);
        showToast.timer = setTimeout(() => { elements.toast.hidden = true; }, 3200);
    }

    function delay(milliseconds) {
        return new Promise(resolve => setTimeout(resolve, milliseconds));
    }
})();
