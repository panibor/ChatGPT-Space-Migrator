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
        setConnection("connecting", "Looking for ChatGPT…");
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
                setConnection("connected", `Connected: ${new URL(context.href).hostname}`);
                setExportNotice("success", "Connected. Choose the source workspace and load chats.");
                return true;
            } catch {}
        }

        state.tabId = null;
        state.context = null;
        renderSpaces();
        setConnection("error", "No ChatGPT tab available");
        setExportNotice("error", "Open ChatGPT and sign in, refresh that page, then connect again.");
        if (openWhenMissing) await chrome.tabs.create({ url: "https://chatgpt.com/" });
        return false;
    }

    function disconnectPort() {
        const port = state.port;
        state.port = null;
        if (port) {
            try { port.disconnect(); } catch {}
        }
        state.pending.forEach(item => item.reject(new Error("Connection to ChatGPT lost")));
        state.pending.clear();
    }

    function onPortDisconnect(port) {
        if (state.port !== port) return;
        state.port = null;
        state.tabId = null;
        state.context = null;
        setConnection("error", "Connection to ChatGPT lost");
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
            const error = new Error(message.error?.message || "ChatGPT action failed");
            Object.assign(error, message.error || {});
            pending.reject(error);
        }
    }

    function rpc(action, payload, onEvent, timeout) {
        if (!state.port) return Promise.reject(new Error("Not connected to ChatGPT yet"));
        const requestId = crypto.randomUUID();
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                state.pending.delete(requestId);
                reject(new Error("Timed out waiting for the ChatGPT page to respond"));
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
            { id: "", label: "Personal workspace" },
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
        elements["conversation-summary"].textContent = "Loading summaries…";
        setExportNotice("", "Loading chat summaries page by page. Full text and attachments are not downloaded at this stage.");
        updateExportButtons();

        try {
            const result = await rpc("LIST_CONVERSATIONS", {
                workspaceId: elements["export-space"].value || null,
                includeArchived: true,
                includeProjects: true
            }, onListEvent, 30 * 60 * 1000);
            state.conversations = dedupeSummaries(result.items || state.conversations);
            applyFilters();
            const warning = result.warnings?.length ? ` ${result.warnings.join("; ")}` : "";
            setExportNotice(result.warnings?.length ? "error" : "success", `List loaded: ${state.conversations.length} chats.${warning}`);
        } catch (error) {
            setExportNotice("error", error.message);
            if (!state.conversations.length) elements["conversation-list"].innerHTML = emptyRow("No chats loaded. Check the workspace and sign-in status, or try again later.");
        } finally {
            state.listLoading = false;
            setConversationControls(state.conversations.length > 0);
            updateExportButtons();
        }
    }

    function onListEvent(event, data) {
        if (event === "list-page") {
            state.conversations = dedupeSummaries([...state.conversations, ...(data.items || [])]);
            elements["conversation-summary"].textContent = `Loaded ${data.loaded || state.conversations.length} · ${phaseLabel(data.phase)}`;
            if (state.conversations.length <= PAGE_SIZE) {
                state.filtered = state.conversations.slice();
                renderConversationList();
            }
        }
        if (event === "list-progress") elements["conversation-summary"].textContent = `Reading projects · ${data.loaded || 0} found`;
        if (event === "list-warning") setExportNotice("error", data.message || "Some chat lists were not loaded");
    }

    function phaseLabel(phase) {
        return ({ active: "Regular chats", archived: "Archived chats", project: "Project chats", projects: "Project list" })[phase] || "Loading";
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
            elements["conversation-list"].innerHTML = emptyRow(state.conversations.length ? "No results for the current filter. Clear or change it." : "Connect, then load the chat list");
        } else {
            elements["conversation-list"].replaceChildren(...visible.map(item => conversationRow(item)));
        }
        elements["load-more"].hidden = state.visibleCount >= state.filtered.length;
        elements["load-more"].textContent = `Show more (${Math.max(0, state.filtered.length - state.visibleCount)} left)`;
        elements["conversation-summary"].textContent = state.conversations.length
            ? `${state.conversations.length} total · ${state.filtered.length} filtered · ${state.selected.size} selected`
            : "Not loaded yet";
        elements["select-filtered"].disabled = state.filtered.length === 0;
        elements["clear-selection"].disabled = state.selected.size === 0;
    }

    function conversationRow(item) {
        const row = document.createElement("tr");
        const checked = state.selected.has(item.id);
        row.innerHTML = `
            <td class="check-cell"><input type="checkbox" data-conversation-id="${escapeHtml(item.id)}" ${checked ? "checked" : ""} aria-label="Select ${escapeHtml(item.title)}"></td>
            <td class="title-cell"><strong title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</strong><small>${escapeHtml(shortId(item.id))}</small></td>
            <td class="project-cell" title="${escapeHtml(item.projectTitle || "")}">${escapeHtml(item.projectTitle || "—")}</td>
            <td><span class="badge ${item.archived ? "archived" : ""}">${item.archived ? "Archived" : "Active"}</span></td>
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
        return Array.from({ length: 7 }, () => '<tr><td colspan="5" class="empty-cell">Loading…</td></tr>').join("");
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
            ? state.exportButtonLabel || "Preparing export…"
            : canRepeat
                ? `Export again (${state.selected.size})`
                : state.exportOutcome === "error"
                    ? `Retry export (${state.selected.size})`
                    : `Export selected (${state.selected.size})`;
        const startResult = state.exportOutcome === "error" ? "error" : state.exportOutcome === "warning" ? "warning" : canRepeat ? "success" : "";
        setButtonVisual(elements["start-export"], startLabel, state.exportRunning, startResult);
        elements["start-export"].disabled = !ready;

        setButtonVisual(elements["stop-export"], state.exportStopRequested ? "Stopping…" : "Stop", state.exportStopRequested, "");
        elements["stop-export"].disabled = !state.exportRunning || state.exportStopRequested;

        setButtonVisual(elements["load-conversations"], state.listLoading ? "Loading…" : state.conversations.length ? "Reload" : "Load chats", state.listLoading, "");
        elements["load-conversations"].disabled = !state.context || state.exportRunning || state.listLoading;
        elements["export-space"].disabled = !state.context || state.exportRunning;
    }

    async function startExport() {
        const formats = selectedFormats();
        if (!formats.length) return showToast("Select at least one export format");
        const entries = state.conversations.filter(item => state.selected.has(item.id));
        if (!entries.length) return;
        state.exportRunning = true;
        state.exportJobId = crypto.randomUUID();
        state.exportOutcome = "running";
        state.exportStopRequested = false;
        state.exportButtonLabel = "Preparing export…";
        setProgress("export-progress", 0, "Preparing export", true);
        setTaskState("export-task", "export-state-label", "running", "Working");
        elements["export-task-title"].textContent = "Preparing export";
        elements["export-task-detail"].textContent = `${entries.length} chats`;
        updateExportButtons();
        showToast(`Started exporting ${entries.length} chats`);

        try {
            elements["export-task-title"].textContent = "Loading export libraries";
            state.exportButtonLabel = "Loading libraries…";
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
            elements["export-task-title"].textContent = "Starting ZIP download";
            elements["export-task-detail"].textContent = result.filename;
            if (!result.downloadStarted) throw new Error("Export data was created, but the ChatGPT page did not start the download");
            setProgress("export-progress", 100, result.stopped ? "Export stopped; finished items saved" : "Export complete");
            elements["export-task-title"].textContent = result.stopped ? "Export stopped" : "Export complete";
            elements["export-task-detail"].textContent = `${result.filename} · exported ${result.exported} · failed ${result.failed}${attachmentSummary(result.attachments)}`;
            state.exportOutcome = result.stopped ? "stopped" : result.failed ? "warning" : "success";
            setTaskState("export-task", "export-state-label", state.exportOutcome, result.stopped ? "Stopped" : result.failed ? "Done, with failures" : "Done");
            setExportNotice(result.failed ? "error" : "success", result.stopped
                ? "Created a ZIP with the items finished so far and started the browser download."
                : "The ChatGPT page started the ZIP download. Check your browser's downloads.");
            showToast(result.stopped ? "Export stopped; finished items saved" : "Export complete; ZIP download started");
        } catch (error) {
            state.exportOutcome = "error";
            setProgress("export-progress", elements["export-progress"].value, "Export failed");
            setTaskState("export-task", "export-state-label", "error", "Export failed");
            elements["export-task-title"].textContent = "Export failed";
            elements["export-task-detail"].textContent = error.message;
            setExportNotice("error", error.message);
            showToast("Export failed; see the task details");
        } finally {
            state.exportRunning = false;
            state.exportJobId = null;
            state.exportStopRequested = false;
            state.exportButtonLabel = "";
            updateExportButtons();
        }
    }

    async function loadExportLibraries(formats) {
        if (!state.tabId) throw new Error("Not connected to ChatGPT yet");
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
        return ` · attachments downloaded ${attachments.downloaded} / failed ${attachments.failed}`;
    }

    function onExportEvent(event, data) {
        if (event === "export-progress") {
            const percent = data.total ? Math.round((data.current || 0) / data.total * 92) : 0;
            const currentPercent = elements["export-progress"].hasAttribute("value") ? elements["export-progress"].value : 0;
            setProgress("export-progress", Math.max(currentPercent, percent), `Processed ${data.current || 0}/${data.total || 0}`);
            elements["export-task-title"].textContent = data.phase === "attachment" ? "Downloading attachments" : "Exporting chats";
            elements["export-task-detail"].textContent = data.attachment
                ? `${data.title} · ${data.attachment}`
                : `${data.current || 0}/${data.total || 0}${data.title ? ` · ${data.title}` : ""}`;
            state.exportButtonLabel = data.phase === "attachment"
                ? `Downloading attachments ${data.current || 0}/${data.total || 0}`
                : `Exporting ${data.current || 0}/${data.total || 0}`;
            updateExportButtons();
        }
        if (event === "zip-progress") {
            setProgress("export-progress", 92 + Math.round((data.percent || 0) * 0.08), `Compressing, ${data.percent || 0}%`);
            elements["export-task-title"].textContent = "Creating ZIP";
            elements["export-task-detail"].textContent = `Compression ${data.percent || 0}%`;
            state.exportButtonLabel = `Packing ${data.percent || 0}%`;
            updateExportButtons();
        }
    }

    async function stopExport() {
        if (!state.exportJobId || state.exportStopRequested) return;
        state.exportStopRequested = true;
        updateExportButtons();
        elements["export-task-detail"].textContent = "Stop requested; finished items will be saved after the current request ends.";
        showToast("Stop requested");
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
        elements["import-file-label"].textContent = "Checking…";
        setTaskState("import-task", "import-state-label", "running", "Checking");
        setProgress("import-progress", 0, "Checking files", true);
        logImport("Checking files…", true);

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
            `Valid chats: ${state.importItems.length}`,
            `Messages: ${messages}`,
            `Text characters: ${characters}`,
            `Ignored files: ${state.invalidFiles.length}`,
            characters > 1000000 ? "Tip: this is a lot of content; consider importing in batches." : ""
        ].filter(Boolean).join("\n");
        const hasItems = state.importItems.length > 0;
        state.importOutcome = hasItems ? "ready" : "error";
        setTaskState("import-task", "import-state-label", state.importOutcome, hasItems ? "Ready for test import" : "No valid files");
        setProgress("import-progress", 0, hasItems ? "Check complete; ready for test import" : "Check complete; no valid files");
        elements["import-task-detail"].textContent = hasItems ? `Check complete · ${state.importItems.length} chats can be imported` : "Check complete · no valid chats found";
        elements["import-file-picker"].classList.remove("is-busy");
        elements["import-file-picker"].setAttribute("aria-busy", "false");
        elements["import-file-label"].textContent = hasItems ? "Choose folder again" : "Choose another folder";
        logImport(hasItems ? "Check complete. Test-import the first chat first." : "No importable compact JSON found.", true);
        updateImportButtons();
        showToast(hasItems ? `Check complete: found ${state.importItems.length} chats` : "No importable compact JSON found");
    }

    function updateImportButtons() {
        const connected = Boolean(state.context);
        const hasItems = state.importItems.length > 0;
        const remaining = Math.max(0, state.importItems.length - state.importedPaths.size);
        elements["import-space"].disabled = !connected || state.importRunning;
        elements["import-files"].disabled = state.importRunning;

        const testBusy = state.importRunning && state.importMode === "test";
        const testLabel = testBusy
            ? state.importButtonLabel || "Test importing…"
            : state.testPassed
                ? "Test import passed"
                : state.importOutcome === "error" && state.importResults.length
                    ? "Test-import first chat again"
                    : "Test-import first chat";
        setButtonVisual(elements["test-import"], testLabel, testBusy, state.testPassed ? "success" : state.importOutcome === "error" && state.importResults.length ? "error" : "");
        elements["test-import"].disabled = !connected || !hasItems || state.importRunning || state.testPassed;

        const batchBusy = state.importRunning && state.importMode === "batch";
        const batchLabel = batchBusy
            ? state.importButtonLabel || `Importing (${state.importCurrent}/${state.importTotal})`
            : state.testPassed && remaining === 0
                ? "Batch import complete"
                : `Continue batch import${state.testPassed ? ` (${remaining})` : ""}`;
        setButtonVisual(elements["batch-import"], batchLabel, batchBusy, state.testPassed && remaining === 0 ? "success" : "");
        elements["batch-import"].disabled = !connected || !state.testPassed || state.importRunning || state.importedPaths.size >= state.importItems.length;

        setButtonVisual(elements["stop-import"], state.importStopRequested ? "Stopping…" : "Stop task", state.importStopRequested, "");
        elements["stop-import"].disabled = !state.importRunning;
        if (state.importStopRequested) elements["stop-import"].disabled = true;

        elements["download-import-report"].textContent = state.importResults.length ? `Download report (${state.importResults.length})` : "Download report";
        elements["download-import-report"].disabled = !state.importResults.length || state.importRunning;
        elements["batch-lock-note"].textContent = state.testPassed
            ? remaining ? `Test import passed; ${remaining} left.` : "All chats have been processed."
            : "Waiting for the test import to pass.";
    }

    async function runTestImport() {
        if (!state.importItems.length) return;
        state.importMode = "test";
        state.importOutcome = "running";
        state.importButtonLabel = "Test importing…";
        setTaskState("import-task", "import-state-label", "running", "Test importing");
        showToast("Test import started; wait for ChatGPT to finish two replies");
        const item = state.importItems[0];
        const success = await runImportItem(item, true, 1, 1);
        state.testPassed = success;
        state.importMode = null;
        state.importButtonLabel = "";
        if (success) {
            const warning = state.importResults.at(-1)?.status === "success_with_warning";
            state.importOutcome = warning ? "warning" : "success";
            setTaskState("import-task", "import-state-label", state.importOutcome, warning ? "Test import passed, with warnings" : "Test import passed");
            logImport("Test import passed; batch import is now available.");
            showToast("Test import passed; you can continue with batch import");
        } else {
            state.importOutcome = "error";
            setTaskState("import-task", "import-state-label", "error", "Test import failed");
            logImport("Test import failed; batch import stays locked.");
            showToast("Test import failed; see import progress");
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
        state.importButtonLabel = `Importing (1/${remaining.length})`;
        setTaskState("import-task", "import-state-label", "running", "Batch importing");
        updateImportButtons();
        showToast(`Batch import started: ${remaining.length} chats`);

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
            elements["import-task-detail"].textContent = state.importCancelled ? "Task stopped" : "Batch import finished";
            logImport(state.importCancelled ? "Task stopped; finished results are kept." : "Batch import finished; you can download the report.");
            const batchResults = state.importResults.slice(-remaining.length);
            const hasFailed = batchResults.some(item => item.status === "failed");
            const hasWarning = batchResults.some(item => item.status === "success_with_warning");
            state.importOutcome = state.importCancelled ? "stopped" : hasFailed || hasWarning ? "warning" : "success";
            setTaskState("import-task", "import-state-label", state.importOutcome, state.importCancelled ? "Stopped" : hasFailed ? "Done, with failures" : hasWarning ? "Done, with warnings" : "All done");
            setProgress("import-progress", elements["import-progress"].value, state.importCancelled ? "Batch import stopped" : "Batch import finished");
            updateImportButtons();
            showToast(state.importCancelled ? "Import stopped; finished items kept" : hasFailed ? "Batch import finished with failures" : "Batch import complete");
        }
    }

    async function runImportItem(item, test, current, total) {
        state.importRunning = true;
        state.importCancelled = false;
        state.importJobId ||= crypto.randomUUID();
        state.importCurrent = current;
        state.importTotal = total;
        state.importButtonLabel = test ? "Test importing (1/1)" : `Importing (${current}/${total})`;
        updateImportButtons();
        elements["import-task-detail"].textContent = `${current}/${total} · ${item.title}`;
        setProgress("import-progress", total ? Math.round((current - 1) / total * 100) : 0, `Processing ${current}/${total}`);
        logImport(`[${current}/${total}] ${item.title}`);

        try {
            const workspaceId = elements["import-space"].value;
            await prepareImportTab(workspaceId);
            if (state.importCancelled) throw new Error("Task stopped");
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
            setProgress("import-progress", Math.round(current / total * 100), `Finished ${current}/${total}`);
            if (hasWarning) {
                logImport(result.reformatted === false ? "✓ Chat history restored" : "✓ Content restored and reformatted");
                logImport(`⚠ ${result.warning || "Some automatic steps did not finish"}; this chat will not be imported again`);
            } else {
                logImport("✓ Content restored, reformatted and title restored");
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
        if (!state.tabId) throw new Error("Not connected to ChatGPT yet");
        const tabId = state.tabId;
        const currentWorkspaceId = state.context?.currentWorkspaceId || null;
        if ((workspaceId || null) !== currentWorkspaceId) {
            throw new Error("In the ChatGPT tab, switch to the selected target workspace first, then click \"Connect ChatGPT\" to refresh the connection");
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
                setConnection("connected", `Connected: ${new URL(state.context.href).hostname}`);
                return;
            } catch {
                await delay(500);
            }
        }
        throw new Error("New chat page timed out loading; check sign-in or a verification page");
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
            "waiting-composer": "Waiting for input box",
            "waiting-conversation": "Sent; waiting for the chat to be created",
            "waiting-reply": "Waiting for ChatGPT to confirm the context",
            "sending-reformat": "Requesting reformatting",
            "waiting-reformat": "Waiting for the reformatted reply",
            "renaming": "Restoring original title"
        };
        const phase = labels[data.phase] || data.phase;
        elements["import-task-detail"].textContent = `${phase} · ${data.title || ""}`;
        state.importButtonLabel = state.importMode === "test"
            ? `Test import: ${phase}`
            : `${state.importCurrent}/${state.importTotal} · ${phase}`;
        updateImportButtons();
    }

    async function stopImport() {
        if (!state.importRunning || state.importStopRequested) return;
        state.importCancelled = true;
        state.importStopRequested = true;
        updateImportButtons();
        elements["import-task-detail"].textContent = "Stop requested; will stop after the current request ends.";
        showToast("Stop requested");
        if (state.importJobId) await rpc("STOP_JOB", { jobId: state.importJobId }, null, 10000).catch(() => null);
        logImport("Stopping after the current request ends.", false);
    }

    function logImport(message, replace) {
        if (replace) state.logs = [];
        state.logs.push(`${new Date().toLocaleTimeString("en-GB", { hour12: false })}  ${message}`);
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
