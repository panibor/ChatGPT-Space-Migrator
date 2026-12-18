(function () {
    "use strict";

    if (window.__CHATGPT_SPACE_MIGRATOR_PAGE__) return;
    window.__CHATGPT_SPACE_MIGRATOR_PAGE__ = true;

    const CHANNEL = "CHATGPT_SPACE_MIGRATOR";
    const VERSION = 1;
    const PAGE_LIMIT = 100;
    const PROJECT_LIMIT = 50;
    const REFORMAT_PROMPT = "Please reformat the content above and output it again.";
    const ASSISTANT_SELECTOR = "[data-message-author-role='assistant']";
    const core = window.ChatMigrationCore;
    const workspaces = new Map();
    const jobs = new Map();
    let accessToken = "";
    let workspaceDirectoryLoaded = false;

    capturePageCredentials();

    window.addEventListener("message", event => {
        if (event.source !== window || event.origin !== location.origin) return;
        const message = event.data;
        if (message?.channel !== CHANNEL || message?.version !== VERSION || message?.direction !== "to-page") return;

        handleRequest(message).catch(error => {
            respond(message.requestId, false, null, serializeError(error));
        });
    });

    async function handleRequest(message) {
        const actions = {
            PING: () => ({ ready: true, href: location.href }),
            GET_CONTEXT: getContext,
            LIST_CONVERSATIONS: payload => listConversations(payload, message.requestId),
            START_EXPORT: payload => startExport(payload, message.requestId),
            STOP_JOB: stopJob,
            IMPORT_ONE: payload => importOne(payload, message.requestId)
        };
        const action = actions[message.action];

        if (!action) throw createError("UNKNOWN_ACTION", "Unsupported extension action");
        const result = await action(message.payload || {});
        respond(message.requestId, true, result, null);
    }

    function respond(requestId, ok, result, error) {
        window.postMessage({
            channel: CHANNEL,
            version: VERSION,
            direction: "from-page",
            type: "response",
            requestId,
            ok,
            result,
            error
        }, location.origin);
    }

    function emit(requestId, event, data) {
        window.postMessage({
            channel: CHANNEL,
            version: VERSION,
            direction: "from-page",
            type: "event",
            requestId,
            event,
            data
        }, location.origin);
    }

    function createError(code, message, details) {
        const error = new Error(message);
        error.code = code;
        error.details = details || null;
        return error;
    }

    function serializeError(error) {
        return {
            code: error?.code || "UNEXPECTED_ERROR",
            message: error?.message || String(error),
            details: error?.details || null,
            status: error?.status || null
        };
    }

    function sleep(milliseconds) {
        return new Promise(resolve => setTimeout(resolve, milliseconds));
    }

    function getCookie(name) {
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const match = document.cookie.match(new RegExp("(?:^|;\\s*)" + escaped + "=([^;]*)"));
        if (!match) return "";

        try {
            return decodeURIComponent(match[1]);
        } catch {
            return match[1];
        }
    }

    function captureHeaders(headers) {
        if (!headers) return;
        const normalized = new Headers(headers);
        const authorization = normalized.get("Authorization") || "";
        const workspaceId = normalized.get("ChatGPT-Account-Id") || "";
        if (/^Bearer\s+\S+/i.test(authorization)) accessToken = authorization.replace(/^Bearer\s+/i, "");
        if (workspaceId) addWorkspace({ id: workspaceId });
    }

    function capturePageCredentials() {
        const rawFetch = window.fetch;
        window.fetch = function (resource, options) {
            try {
                captureHeaders(options?.headers || (resource instanceof Request ? resource.headers : null));
            } catch {}
            return rawFetch.apply(this, arguments);
        };

        const rawOpen = XMLHttpRequest.prototype.open;
        const rawSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
        XMLHttpRequest.prototype.open = function () {
            this.__spaceMigratorHeaders = {};
            return rawOpen.apply(this, arguments);
        };
        XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
            this.__spaceMigratorHeaders ||= {};
            this.__spaceMigratorHeaders[name] = value;
            captureHeaders(this.__spaceMigratorHeaders);
            return rawSetRequestHeader.apply(this, arguments);
        };
    }

    function validAccessToken(value) {
        return typeof value === "string" && value.length > 20 && value.toLowerCase() !== "dummy";
    }

    function embeddedAccessToken() {
        try {
            const value = window.__remixContext?.state?.loaderData?.root?.clientBootstrap?.session?.accessToken;
            return validAccessToken(value) ? value : "";
        } catch {
            return "";
        }
    }

    async function ensureAccessToken() {
        if (validAccessToken(accessToken)) return accessToken;
        accessToken = embeddedAccessToken();
        if (accessToken) return accessToken;

        let lastStatus = null;
        for (const endpoint of ["/api/auth/session?unstable_client=true", "/api/auth/session"]) {
            try {
                const response = await fetch(endpoint, { credentials: "include", cache: "no-store" });
                lastStatus = response.status;
                if (!response.ok) continue;
                const session = await response.json();
                collectWorkspaces(session);
                const token = session?.accessToken || session?.access_token || "";
                if (validAccessToken(token)) {
                    accessToken = token;
                    return accessToken;
                }
            } catch {}
        }

        const status = lastStatus ? ` (last HTTP ${lastStatus})` : "";
        throw createError("AUTH_FAILED", `Could not get a valid sign-in token${status}. Refresh ChatGPT or open any chat, then try again`);
    }

    function addWorkspace(candidate) {
        if (!core.looksLikeWorkspaceId(candidate?.id)) return;
        const current = workspaces.get(candidate.id) || { id: candidate.id, name: "", plan: "" };
        current.name ||= core.cleanText(candidate.name);
        current.plan ||= core.cleanText(candidate.plan);
        workspaces.set(candidate.id, current);
    }

    function collectWorkspaces(value) {
        core.extractWorkspaceCandidates(value).forEach(addWorkspace);
    }

    function detectWorkspaces() {
        const current = getCookie("_account");
        if (current) addWorkspace({ id: current });

        try {
            const nextData = document.getElementById("__NEXT_DATA__")?.textContent;
            if (nextData) collectWorkspaces(JSON.parse(nextData));
        } catch {}

        try { collectWorkspaces(window.__remixContext); } catch {}

        try {
            for (let index = 0; index < localStorage.length; index++) {
                const key = localStorage.key(index) || "";
                if (!/account|workspace/i.test(key)) continue;
                const value = (localStorage.getItem(key) || "").replace(/\"/g, "");
                const matches = value.match(/(?:ws-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/ig) || [];
                matches.forEach(id => addWorkspace({ id }));
            }
        } catch {}

        return Array.from(workspaces.values());
    }

    async function loadWorkspaceDirectory() {
        if (workspaceDirectoryLoaded) return;
        let loaded = false;

        for (const endpoint of [
            "/backend-api/accounts",
            "/backend-api/accounts/check/v4-2023-04-27",
            "/backend-api/accounts/check"
        ]) {
            try {
                const response = await fetch(endpoint, {
                    credentials: "include",
                    cache: "no-store",
                    headers: await requestHeaders(null, false)
                });
                if (!response.ok) continue;
                core.extractWorkspaceDirectoryItems(await response.json()).forEach(addWorkspace);
                loaded = true;
            } catch {}
        }

        workspaceDirectoryLoaded = loaded;
    }

    async function getContext() {
        await ensureAccessToken();
        detectWorkspaces();
        await loadWorkspaceDirectory();
        return {
            href: location.href,
            origin: location.origin,
            currentWorkspaceId: getCookie("_account") || null,
            workspaces: detectWorkspaces()
        };
    }

    async function requestHeaders(workspaceId, json) {
        const token = await ensureAccessToken();
        const headers = {
            Accept: "application/json",
            Authorization: `Bearer ${token}`
        };
        const deviceId = getCookie("oai-did");
        if (deviceId) headers["oai-device-id"] = deviceId;
        if (workspaceId) headers["ChatGPT-Account-Id"] = workspaceId;
        if (json) headers["Content-Type"] = "application/json";
        return headers;
    }

    async function fetchWithRetry(url, options, job, attempts) {
        const maxAttempts = attempts || 4;

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            if (job?.cancelled) throw createError("JOB_STOPPED", "Task stopped");
            const response = await fetch(url, { credentials: "include", ...options });
            if (response.ok) return response;

            if (response.status !== 429 && response.status < 500) {
                const body = await response.text().catch(() => "");
                const error = createError("API_ERROR", `ChatGPT API returned HTTP ${response.status}`, body.slice(0, 240));
                error.status = response.status;
                throw error;
            }

            if (attempt === maxAttempts - 1) {
                const error = createError("API_RETRY_EXHAUSTED", `Request still failing after several retries (HTTP ${response.status})`);
                error.status = response.status;
                throw error;
            }

            const retryAfter = Number(response.headers.get("retry-after"));
            const wait = Number.isFinite(retryAfter) && retryAfter > 0
                ? retryAfter * 1000
                : Math.min(12000, 900 * Math.pow(2, attempt)) + Math.round(Math.random() * 500);
            await sleep(wait);
        }
    }

    async function requestJson(url, workspaceId, job) {
        const response = await fetchWithRetry(url, { headers: await requestHeaders(workspaceId, false) }, job);
        return response.json();
    }

    async function fetchConversationNew(conversationId, workspaceId, job) {
        const pageGroups = [];
        const seenCursors = new Set();
        let firstPage = null;
        let before = "";

        while (true) {
            const query = new URLSearchParams({ include_has_versions: "true", num_turns: "100" });
            if (before) query.set("before", before);
            const data = await requestJson(`/backend-api/conversations/${encodeURIComponent(conversationId)}?${query}`, workspaceId, job);
            if (!Array.isArray(data?.messages)) throw createError("DETAIL_FORMAT_CHANGED", "The new chat detail API did not return a messages array");
            firstPage ||= data;
            pageGroups.unshift(data.messages);

            const pageInfo = data.page_info || {};
            const next = pageInfo.has_previous_page ? pageInfo.start_cursor : "";
            if (!next || seenCursors.has(next)) break;
            seenCursors.add(next);
            before = next;
        }

        const messages = [];
        const messageIds = new Set();
        pageGroups.flat().forEach(item => {
            const id = item?.id || item?.message?.id || "";
            if (id && messageIds.has(id)) return;
            if (id) messageIds.add(id);
            messages.push(item);
        });

        return {
            ...firstPage,
            conversation_id: firstPage?.conversation_id || firstPage?.id || conversationId,
            messages
        };
    }

    async function fetchConversation(conversationId, workspaceId, job) {
        try {
            const data = await requestJson(`/backend-api/conversation/${encodeURIComponent(conversationId)}`, workspaceId, job);
            if (data?.mapping || Array.isArray(data?.messages)) return data;
        } catch (error) {
            if (error?.code === "JOB_STOPPED") throw error;
        }

        return fetchConversationNew(conversationId, workspaceId, job);
    }

    function normalizeSummary(item, workspaceId, extra) {
        if (!item?.id) return null;
        const createTime = core.timeSeconds(item.create_time ?? item.created_at ?? item.createTime);
        const updateTime = core.timeSeconds(item.update_time ?? item.updated_at ?? item.updateTime) || createTime;
        return {
            id: item.id,
            title: core.cleanText(item.title || "Untitled chat"),
            createTime,
            updateTime,
            archived: Boolean(item.is_archived ?? extra?.archived),
            workspaceId: workspaceId || null,
            projectId: extra?.projectId || null,
            projectTitle: extra?.projectTitle || null
        };
    }

    function mergeSummary(map, item) {
        if (!item) return;
        const current = map.get(item.id);
        if (!current) {
            map.set(item.id, item);
            return;
        }

        current.archived ||= item.archived;
        current.projectId ||= item.projectId;
        current.projectTitle ||= item.projectTitle;
        current.createTime ||= item.createTime;
        current.updateTime = Math.max(current.updateTime || 0, item.updateTime || 0);
        if (current.title === "Untitled chat" && item.title) current.title = item.title;
    }

    function normalizeProject(item) {
        const gizmo = item?.gizmo?.gizmo || item?.gizmo || item;
        const id = gizmo?.id || item?.id;
        if (!id) return null;
        return {
            id,
            title: core.cleanText(gizmo?.display?.name || gizmo?.name || item?.display?.name || "Untitled project")
        };
    }

    async function listProjects(workspaceId, requestId, job) {
        const projects = new Map();
        const seenCursors = new Set();
        let cursor = "";

        do {
            const cursorKey = cursor || "__first__";
            if (seenCursors.has(cursorKey)) break;
            seenCursors.add(cursorKey);
            const query = new URLSearchParams({ limit: String(PROJECT_LIMIT), conversations_per_gizmo: "5", owned_only: "true" });
            if (cursor) query.set("cursor", cursor);
            let data;
            try {
                data = await requestJson(`/backend-api/gizmos/snorlax/sidebar?${query}`, workspaceId, job);
            } catch (error) {
                if (cursor) throw error;
                data = await requestJson("/backend-api/gizmos/snorlax/sidebar", workspaceId, job);
            }
            (data.items || []).forEach(item => {
                const project = normalizeProject(item);
                if (project) projects.set(project.id, project);
            });
            cursor = data.cursor || "";
            emit(requestId, "list-progress", { phase: "projects", loaded: projects.size });
        } while (cursor);

        return Array.from(projects.values());
    }

    async function listConversations(payload, requestId) {
        const workspaceId = payload.workspaceId || null;
        const jobId = payload.jobId || crypto.randomUUID();
        const job = { id: jobId, cancelled: false };
        const map = new Map();
        const warnings = [];
        jobs.set(jobId, job);

        try {
            const archiveStates = payload.includeArchived === false ? [false] : [false, true];

            for (const archived of archiveStates) {
                let offset = 0;
                let more = true;

                while (more) {
                    const query = new URLSearchParams({ offset: String(offset), limit: String(PAGE_LIMIT), order: "updated" });
                    if (archived) query.set("is_archived", "true");
                    let data;
                    try {
                        data = await requestJson(`/backend-api/conversations?${query}`, workspaceId, job);
                    } catch (error) {
                        if (!archived || map.size === 0) throw error;
                        warnings.push(`Archived chats not loaded: ${error.message}`);
                        emit(requestId, "list-warning", { message: warnings[warnings.length - 1] });
                        break;
                    }
                    const items = (data.items || []).map(item => normalizeSummary(item, workspaceId, { archived })).filter(Boolean);
                    items.forEach(item => mergeSummary(map, item));
                    emit(requestId, "list-page", { jobId, phase: archived ? "archived" : "active", items, loaded: map.size });
                    offset += items.length;
                    more = Boolean(data.has_more) || items.length === PAGE_LIMIT;
                    if (items.length === 0) more = false;
                }
            }

            if (payload.includeProjects !== false) {
                try {
                    const projects = await listProjects(workspaceId, requestId, job);
                    for (const project of projects) {
                        let cursor = "0";
                        const seenCursors = new Set();
                        do {
                            if (seenCursors.has(cursor)) break;
                            seenCursors.add(cursor);
                            const data = await requestJson(`/backend-api/gizmos/${encodeURIComponent(project.id)}/conversations?cursor=${encodeURIComponent(cursor)}`, workspaceId, job);
                            const items = (data.items || []).map(item => normalizeSummary(item, workspaceId, {
                                projectId: project.id,
                                projectTitle: project.title
                            })).filter(Boolean);
                            items.forEach(item => mergeSummary(map, item));
                            emit(requestId, "list-page", { jobId, phase: "project", projectTitle: project.title, items, loaded: map.size });
                            cursor = data.cursor || "";
                        } while (cursor);
                    }
                } catch (error) {
                    warnings.push(`Project chats not loaded: ${error.message}`);
                    emit(requestId, "list-warning", { message: warnings[warnings.length - 1] });
                }
            }

            const items = Array.from(map.values()).sort((left, right) => (right.updateTime || 0) - (left.updateTime || 0));
            return { jobId, items, warnings };
        } finally {
            jobs.delete(jobId);
        }
    }

    function stopJob(payload) {
        const job = jobs.get(payload.jobId);
        if (!job) return { stopped: false };
        job.cancelled = true;
        return { stopped: true };
    }

    function collectAttachments(conversation) {
        const found = new Map();

        function add(reference) {
            const key = reference.kind === "sandbox"
                ? `sandbox:${reference.messageId}:${reference.sandboxPath}`
                : `file:${reference.fileId}`;
            const current = found.get(key);
            if (current) {
                reference.categories.forEach(category => current.categories.add(category));
                return;
            }
            found.set(key, reference);
        }

        core.orderedMessages(conversation).forEach(message => {
            const role = message?.author?.role;
            if (!message || message.metadata?.is_visually_hidden_from_conversation) return;

            if (role === "user") {
                (message.metadata?.attachments || []).forEach(attachment => {
                    const fileId = attachment?.id || attachment?.file_id;
                    if (!fileId) return;
                    add({
                        kind: "file",
                        fileId,
                        messageId: message.id,
                        ownerRole: role,
                        name: attachment.name || fileId,
                        mimeType: attachment.mime_type || "",
                        categories: new Set(["userFiles"])
                    });
                });
            }

            (message.content?.parts || []).forEach(part => {
                if (part && typeof part === "object" && part.asset_pointer && /image|canvas|audio|video/i.test(part.content_type || "")) {
                    if (role === "tool" && !part.metadata?.dalle && !part.metadata?.generation) return;
                    const fileId = String(part.asset_pointer).match(/file[-_][a-z0-9]+/i)?.[0];
                    if (fileId) {
                        add({
                            kind: "file",
                            fileId,
                            messageId: message.id,
                            ownerRole: role,
                            name: /image/i.test(part.content_type || "") ? "Visible image" : fileId,
                            mimeType: "",
                            categories: new Set(["visibleImages"])
                        });
                    }
                }

                const text = typeof part === "string" ? part : part?.text;
                if (role !== "assistant" || typeof text !== "string") return;
                for (const match of text.matchAll(/\]\((sandbox:[^)]+)\)/gi)) {
                    const sandboxPath = match[1];
                    add({
                        kind: "sandbox",
                        sandboxPath,
                        messageId: message.id,
                        ownerRole: role,
                        name: sandboxPath.split("/").pop() || "GPT-generated file",
                        mimeType: "",
                        categories: new Set(["gptFiles"])
                    });
                }
            });
        });

        return Array.from(found.values()).map(item => ({ ...item, categories: Array.from(item.categories) }));
    }

    function attachmentSelected(reference, choices) {
        return reference.categories.some(category => Boolean(choices?.[category]));
    }

    function extensionFromMime(mimeType) {
        const known = {
            "image/png": ".png",
            "image/jpeg": ".jpg",
            "image/webp": ".webp",
            "image/gif": ".gif",
            "application/pdf": ".pdf",
            "application/json": ".json",
            "text/plain": ".txt",
            "text/csv": ".csv"
        };
        return known[String(mimeType).split(";")[0].toLowerCase()] || "";
    }

    function filenameFromDisposition(value) {
        const encoded = value?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
        if (encoded) {
            try { return decodeURIComponent(encoded); } catch {}
        }
        return value?.match(/filename="?([^";]+)"?/i)?.[1] || "";
    }

    async function downloadAttachment(reference, conversation, workspaceId, job) {
        let metadataUrl;
        if (reference.kind === "sandbox") {
            const conversationId = conversation?.conversation_id || conversation?.id;
            const query = new URLSearchParams({
                message_id: reference.messageId,
                sandbox_path: reference.sandboxPath.replace(/^sandbox:/i, "")
            });
            metadataUrl = `/backend-api/conversation/${encodeURIComponent(conversationId)}/interpreter/download?${query}`;
        } else {
            metadataUrl = `/backend-api/files/download/${encodeURIComponent(reference.fileId)}?inline=false`;
        }

        const metadataResponse = await fetchWithRetry(metadataUrl, {
            headers: await requestHeaders(workspaceId, false),
            redirect: "error"
        }, job, 3);
        const metadataType = metadataResponse.headers.get("content-type") || "";
        let response = metadataResponse;
        let suggestedName = reference.name;

        if (/json/i.test(metadataType)) {
            const metadata = await metadataResponse.json();
            const downloadUrl = metadata.download_url || metadata.url;
            if (!downloadUrl) throw createError("ATTACHMENT_URL_MISSING", "Attachment download URL is missing or expired");
            let safeUrl;
            try {
                safeUrl = core.allowedDownloadUrl(downloadUrl, location.origin);
            } catch (error) {
                throw createError("ATTACHMENT_HOST_BLOCKED", error.message);
            }
            const sameOrigin = new URL(safeUrl).origin === location.origin;
            response = await fetchWithRetry(safeUrl, {
                ...(sameOrigin ? { headers: await requestHeaders(workspaceId, false) } : {}),
                redirect: "error"
            }, job, 3);
            suggestedName = metadata.file_name || metadata.filename || suggestedName;
        }

        try {
            core.allowedDownloadUrl(response.url || metadataUrl, location.origin);
        } catch (error) {
            throw createError("ATTACHMENT_HOST_BLOCKED", error.message);
        }

        const mimeType = response.headers.get("content-type") || reference.mimeType || "application/octet-stream";
        const dispositionName = filenameFromDisposition(response.headers.get("content-disposition"));
        let name = core.sanitizeFilename(dispositionName || suggestedName, "attachment");
        if (!/\.[a-z0-9]{1,8}$/i.test(name)) name += extensionFromMime(mimeType);

        return {
            name,
            mimeType,
            size: Number(response.headers.get("content-length")) || null,
            data: new Uint8Array(await response.arrayBuffer())
        };
    }

    function uniqueName(name, used) {
        const dot = name.lastIndexOf(".");
        const stem = dot > 0 ? name.slice(0, dot) : name;
        const extension = dot > 0 ? name.slice(dot) : "";
        let candidate = name;
        let index = 2;
        while (used.has(candidate.toLocaleLowerCase())) candidate = `${stem} (${index++})${extension}`;
        used.add(candidate.toLocaleLowerCase());
        return candidate;
    }

    async function appendAttachments(folder, conversation, workspaceId, choices, job, report, requestId) {
        const references = collectAttachments(conversation);
        const selected = references.filter(item => attachmentSelected(item, choices));
        const files = [];
        const usedNames = new Set();

        references.filter(item => !attachmentSelected(item, choices)).forEach(item => {
            report.skipped.push({
                conversationId: conversation?.conversation_id || conversation?.id,
                messageId: item.messageId,
                name: item.name,
                categories: item.categories,
                reason: "Attachment type not selected by user"
            });
        });

        for (let index = 0; index < selected.length; index++) {
            const reference = selected[index];
            if (job.cancelled) throw createError("JOB_STOPPED", "Task stopped");
            emit(requestId, "export-progress", {
                jobId: job.id,
                phase: "attachment",
                current: index + 1,
                total: selected.length,
                title: conversation.title || "Untitled chat",
                attachment: reference.name
            });

            try {
                const downloaded = await downloadAttachment(reference, conversation, workspaceId, job);
                const name = uniqueName(downloaded.name, usedNames);
                folder.file(name, downloaded.data);
                const item = {
                    conversationId: conversation?.conversation_id || conversation?.id,
                    messageId: reference.messageId,
                    name,
                    path: encodeURI(name),
                    mimeType: downloaded.mimeType,
                    size: downloaded.size,
                    categories: reference.categories,
                    status: "success"
                };
                files.push(item);
                report.downloaded.push(item);
            } catch (error) {
                report.failed.push({
                    conversationId: conversation?.conversation_id || conversation?.id,
                    messageId: reference.messageId,
                    name: reference.name,
                    categories: reference.categories,
                    status: error?.status || null,
                    code: error?.code || "ATTACHMENT_FAILED",
                    error: error?.message || String(error)
                });
            }
            await sleep(120);
        }

        return { detected: references.length, files };
    }

    function reportMarkdown(report) {
        const lines = [
            "# Attachment diagnostic report",
            "",
            `Generated: ${report.generatedAt}`,
            `Found: ${report.detected}`,
            `Downloaded: ${report.downloaded.length}`,
            `Skipped: ${report.skipped.length}`,
            `Failed: ${report.failed.length}`,
            ""
        ];

        if (report.failed.length) {
            lines.push("## Failed", "");
            report.failed.forEach(item => lines.push(`- ${item.name}: ${item.error}`));
            lines.push("");
        }

        if (report.skipped.length) {
            lines.push("## Skipped", "");
            report.skipped.forEach(item => lines.push(`- ${item.name}: ${item.reason}`));
            lines.push("");
        }

        return lines.join("\n");
    }

    async function conversationDocx(conversation) {
        if (!window.docx) throw createError("DOCX_NOT_READY", "Word export library not loaded");
        const { Document, Packer, Paragraph, TextRun, HeadingLevel } = window.docx;
        const children = [
            new Paragraph({ text: conversation.title, heading: HeadingLevel.TITLE })
        ];

        for (const message of conversation.messages) {
            children.push(new Paragraph({
                text: message.role === "user" ? "User" : "ChatGPT",
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 260, after: 100 }
            }));
            if (message.createTime) {
                children.push(new Paragraph({
                    children: [new TextRun({ text: core.formatTime(message.createTime), color: "666666", size: 18 })]
                }));
            }
            String(message.content).split(/\n/).forEach(line => {
                children.push(new Paragraph({ text: line || " ", spacing: { after: 80 } }));
            });
        }

        if (conversation.attachments?.length) {
            children.push(new Paragraph({ text: "Attachments", heading: HeadingLevel.HEADING_1 }));
            conversation.attachments.forEach(item => children.push(new Paragraph({ text: `${item.name} — ${item.path}`, bullet: { level: 0 } })));
        }

        const documentFile = new Document({
            creator: "ChatGPT Space Migrator",
            title: conversation.title,
            sections: [{ properties: {}, children }]
        });
        return Packer.toBlob(documentFile);
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.style.display = "none";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
    }

    function dateStamp() {
        return new Date().toISOString().slice(0, 10);
    }

    async function startExport(payload, requestId) {
        if (!window.JSZip) throw createError("ZIP_NOT_READY", "ZIP library not loaded");
        const formats = Array.isArray(payload.formats) ? payload.formats.filter(item => ["json", "markdown", "word"].includes(item)) : [];
        const entries = Array.isArray(payload.entries) ? payload.entries.filter(item => item?.id) : [];
        if (!formats.length) throw createError("NO_FORMAT", "Select at least one export format");
        if (!entries.length) throw createError("NO_CONVERSATION", "No chats selected for export");

        const jobId = payload.jobId || crypto.randomUUID();
        const job = { id: jobId, cancelled: false };
        const zip = new window.JSZip();
        const usedBases = new Set();
        const attachmentChoices = payload.attachmentKinds || {};
        const attachmentEnabled = Object.values(attachmentChoices).some(Boolean);
        const report = {
            format: "chatgpt-space-attachment-report-v1",
            generatedAt: new Date().toISOString(),
            detected: 0,
            downloaded: [],
            skipped: [],
            failed: []
        };
        let nextIndex = 0;
        let completed = 0;
        let exported = 0;
        const failures = [];
        jobs.set(jobId, job);
        emit(requestId, "export-start", { jobId, total: entries.length });

        async function processEntry(entry, index) {
            emit(requestId, "export-progress", { jobId, phase: "conversation", current: completed + 1, total: entries.length, title: entry.title });
            const raw = await fetchConversation(entry.id, entry.workspaceId || payload.workspaceId || null, job);
            const conversationDate = core.dateStamp(entry.updateTime || entry.createTime) || dateStamp();
            let base = core.sanitizeFilename(`${conversationDate}_${entry.title}`, `chat_${index + 1}`);
            base = uniqueName(base, usedBases);
            const root = entry.projectTitle
                ? zip.folder(`Projects/${core.sanitizeFilename(entry.projectTitle, "Untitled project")}/${base}`)
                : zip.folder(`Chats/${base}`);
            let attachmentResult = { detected: 0, files: [] };
            if (attachmentEnabled) {
                attachmentResult = await appendAttachments(root.folder("Attachments"), raw, entry.workspaceId || null, attachmentChoices, job, report, requestId);
                report.detected += attachmentResult.detected;
            }
            const model = core.normalizeConversation(raw, entry, attachmentResult.files.map(item => ({ ...item, path: `Attachments/${item.path}` })));

            if (formats.includes("json")) root.file(`${base}.json`, JSON.stringify(model, null, 2));
            if (formats.includes("markdown")) root.file(`${base}.md`, core.toMarkdown(model));
            if (formats.includes("word")) root.file(`${base}.docx`, await conversationDocx(model));
            exported++;
        }

        async function worker() {
            while (true) {
                if (job.cancelled) return;
                const index = nextIndex++;
                if (index >= entries.length) return;
                try {
                    await processEntry(entries[index], index);
                } catch (error) {
                    if (error?.code === "JOB_STOPPED") return;
                    failures.push({ id: entries[index].id, title: entries[index].title, error: serializeError(error) });
                } finally {
                    completed++;
                    emit(requestId, "export-progress", {
                        jobId,
                        phase: "conversation-complete",
                        current: completed,
                        total: entries.length,
                        exported,
                        failed: failures.length
                    });
                }
            }
        }

        try {
            const workers = attachmentEnabled ? [worker()] : [worker(), worker()];
            await Promise.all(workers);
            if (exported === 0 && entries.length > 0) {
                const reason = failures[0]?.error?.message || "The chat detail API returned nothing exportable";
                throw createError("EXPORT_ALL_FAILED", `All chats failed to export: ${reason}`, failures);
            }
            if (attachmentEnabled) {
                zip.file("attachment-report.json", JSON.stringify(report, null, 2));
                zip.file("attachment-report.md", reportMarkdown(report));
            }
            zip.file("export-result.json", JSON.stringify({
                format: "chatgpt-space-export-report-v1",
                generatedAt: new Date().toISOString(),
                requested: entries.length,
                exported,
                stopped: job.cancelled,
                failures
            }, null, 2));

            emit(requestId, "export-progress", { jobId, phase: "compress", current: completed, total: entries.length });
            const blob = await zip.generateAsync(
                { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } },
                metadata => emit(requestId, "zip-progress", { jobId, percent: Math.round(metadata.percent || 0) })
            );
            const scope = payload.workspaceId ? "team" : "personal";
            const filename = `chatgpt_${scope}_${payload.selection === "all" ? "all" : "selected"}_${dateStamp()}.zip`;
            downloadBlob(blob, filename);
            return {
                jobId,
                filename,
                downloadStarted: true,
                requested: entries.length,
                exported,
                failed: failures.length,
                stopped: job.cancelled,
                attachments: attachmentEnabled ? {
                    detected: report.detected,
                    downloaded: report.downloaded.length,
                    skipped: report.skipped.length,
                    failed: report.failed.length
                } : null
            };
        } finally {
            jobs.delete(jobId);
        }
    }

    function findComposer() {
        return document.querySelector("#prompt-textarea") ||
            document.querySelector("textarea[data-testid='prompt-textarea']") ||
            document.querySelector("[contenteditable='true'][data-lexical-editor='true']");
    }

    function findSendButton() {
        return document.querySelector("button[data-testid='send-button']") ||
            document.querySelector("button[data-testid='fruitjuice-send-button']") ||
            document.querySelector("button[aria-label*='Send']") ||
            // Chinese-locale ChatGPT UI fallback
            document.querySelector("button[aria-label*='发送']");
    }

    function findStopButton() {
        return document.querySelector("button[data-testid='stop-button']") ||
            document.querySelector("button[aria-label*='Stop generating']") ||
            document.querySelector("button[aria-label*='Stop response']") ||
            // Chinese-locale ChatGPT UI fallbacks
            document.querySelector("button[aria-label*='停止生成']") ||
            document.querySelector("button[aria-label*='停止回答']");
    }

    function assistantMessages() {
        return Array.from(document.querySelectorAll(ASSISTANT_SELECTOR));
    }

    async function waitFor(check, timeout, job, message) {
        const started = Date.now();
        while (Date.now() - started < timeout) {
            if (job?.cancelled) throw createError("JOB_STOPPED", "Task stopped");
            try {
                const result = check();
                if (result) return result;
            } catch {}
            await sleep(350);
        }
        throw createError("WAIT_TIMEOUT", message);
    }

    function setComposerText(composer, text) {
        composer.focus();
        if (composer instanceof HTMLTextAreaElement) {
            const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
            setter?.call(composer, text);
            composer.dispatchEvent(new Event("input", { bubbles: true }));
            return Boolean(composer.value);
        }

        composer.replaceChildren();
        const inserted = document.execCommand("insertText", false, text);
        composer.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
        return inserted && Boolean(core.cleanText(composer.innerText));
    }

    async function sendComposerMessage(text, job, errorMessage) {
        const composer = await waitFor(findComposer, 60000, job, "ChatGPT input box not found; check that you are signed in and not on a verification page");
        if (!setComposerText(composer, text)) throw createError("COMPOSER_FAILED", errorMessage);
        const sendButton = await waitFor(() => {
            const button = findSendButton();
            return button && !button.disabled ? button : null;
        }, 15000, job, "No usable Send button found");
        sendButton.click();
    }

    async function waitForAssistantCompletion(previousCount, job, timeoutMessage) {
        let lastText = "";
        let stableChecks = 0;

        return waitFor(() => {
            const replies = assistantMessages();
            if (replies.length <= previousCount) return null;

            const text = core.cleanText(replies.at(-1)?.innerText);
            const sendButton = findSendButton();
            if (!text || findStopButton() || !sendButton || sendButton.disabled) {
                lastText = text;
                stableChecks = 0;
                return null;
            }

            if (text === lastText) stableChecks++;
            else {
                lastText = text;
                stableChecks = 0;
            }
            return stableChecks >= 3 ? text : null;
        }, 300000, job, timeoutMessage);
    }

    function currentConversationId() {
        return location.pathname.match(/\/c\/([a-z0-9-]+)/i)?.[1] || "";
    }

    function findConversationLink(conversationId) {
        return Array.from(document.querySelectorAll("a[href*='/c/']")).find(link => {
            try {
                return new URL(link.href, location.origin).pathname.endsWith(`/c/${conversationId}`);
            } catch {
                return false;
            }
        }) || null;
    }

    function isVisible(element) {
        if (!element) return false;
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function setTextInputValue(input, value) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        setter?.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    async function renameConversationFromUi(conversationId, title, job) {
        const link = await waitFor(() => findConversationLink(conversationId), 15000, job, "The new chat has not appeared in the sidebar yet");
        const container = link.closest("li") || link.parentElement?.parentElement || link.parentElement;
        link.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, view: window }));

        const input = await waitFor(() => {
            const scoped = container?.querySelector("input[type='text']");
            if (isVisible(scoped)) return scoped;
            return Array.from(document.querySelectorAll("input[type='text']"))
                .find(candidate => {
                    const marker = `${candidate.getAttribute("aria-label") || ""} ${candidate.dataset.testid || ""}`;
                    // Chinese-locale labels kept as fallbacks
                    return /(rename|title|conversation|重命名|标题)/i.test(marker) && isVisible(candidate);
                }) || null;
        }, 8000, job, "The sidebar did not enter title edit mode");

        input.focus();
        setTextInputValue(input, title);
        input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter", code: "Enter" }));
        input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, cancelable: true, key: "Enter", code: "Enter" }));

        const expected = core.cleanText(title);
        await waitFor(() => core.cleanText(findConversationLink(conversationId)?.innerText) === expected, 10000, job, "The sidebar title did not update after saving");
        return { method: "ui" };
    }

    async function renameConversation(conversationId, title, workspaceId, job) {
        await sleep(800);
        let lastStatus = null;
        let lastMessage = "";

        for (let attempt = 0; attempt < 3; attempt++) {
            if (job?.cancelled) throw createError("JOB_STOPPED", "Task stopped");
            try {
                const response = await fetch(`/backend-api/conversation/${encodeURIComponent(conversationId)}`, {
                    credentials: "include",
                    method: "PATCH",
                    headers: await requestHeaders(workspaceId, true),
                    body: JSON.stringify({ title })
                });
                if (response.ok) return { method: "api" };
                lastStatus = response.status;
                lastMessage = (await response.text().catch(() => "")).slice(0, 240);
                if (response.status !== 429 && response.status < 500) break;
            } catch (error) {
                lastMessage = error.message;
            }

            if (attempt < 2) await sleep(900 * (attempt + 1));
        }

        try {
            return await renameConversationFromUi(conversationId, title, job);
        } catch (uiError) {
            if (uiError.code === "JOB_STOPPED") throw uiError;
            const suffix = lastStatus ? ` (HTTP ${lastStatus})` : lastMessage ? `: ${lastMessage}` : "";
            const error = createError("RENAME_FAILED", `Failed to restore title${suffix}`, {
                apiResponse: lastMessage || null,
                uiError: uiError.message
            });
            error.status = lastStatus;
            throw error;
        }
    }

    async function importOne(payload, requestId) {
        const currentWorkspaceId = getCookie("_account") || null;
        const expectedWorkspaceId = payload.workspaceId || null;
        if (expectedWorkspaceId !== currentWorkspaceId) {
            throw createError("WORKSPACE_MISMATCH", "The current ChatGPT tab is not in the selected target workspace. Switch workspace in ChatGPT, then reconnect", {
                expectedWorkspaceId,
                currentWorkspaceId
            });
        }

        const jobId = payload.jobId || crypto.randomUUID();
        const job = jobs.get(jobId) || { id: jobId, cancelled: false };
        jobs.set(jobId, job);
        emit(requestId, "import-progress", { jobId, phase: "waiting-composer", title: payload.title });

        try {
            const firstReplyCount = assistantMessages().length;
            await sendComposerMessage(payload.prompt, job, "Could not put the chat history into the input box");
            emit(requestId, "import-progress", { jobId, phase: "waiting-conversation", title: payload.title });

            const conversationId = await waitFor(currentConversationId, 60000, job, "No new conversation ID after sending");
            emit(requestId, "import-progress", { jobId, phase: "waiting-reply", title: payload.title, conversationId });
            await waitFor(() => {
                return assistantMessages().slice(firstReplyCount)
                    .some(node => /^restored[.!]?$/i.test(core.cleanText(node.innerText)));
            }, 300000, job, "Timed out waiting for the \"Restored\" reply");
            await waitForAssistantCompletion(firstReplyCount, job, "Timed out waiting for the context confirmation reply to finish");

            let reformatted = true;
            let titleRestored = true;
            let titleMethod = null;
            const warnings = [];
            const warningDetails = {};

            try {
                const reformatReplyCount = assistantMessages().length;
                emit(requestId, "import-progress", { jobId, phase: "sending-reformat", title: payload.title, conversationId });
                await sendComposerMessage(REFORMAT_PROMPT, job, "Could not put the reformat request into the input box");
                emit(requestId, "import-progress", { jobId, phase: "waiting-reformat", title: payload.title, conversationId });
                await waitForAssistantCompletion(reformatReplyCount, job, "Timed out waiting for the reformatted reply to finish");
            } catch (error) {
                if (error.code === "JOB_STOPPED") throw error;
                reformatted = false;
                warnings.push("Content restored, but automatic reformatting did not finish");
                warningDetails.reformat = serializeError(error);
            }

            emit(requestId, "import-progress", { jobId, phase: "renaming", title: payload.title, conversationId });
            try {
                const renameResult = await renameConversation(conversationId, payload.title, expectedWorkspaceId, job);
                titleMethod = renameResult.method;
            } catch (error) {
                if (error.code === "JOB_STOPPED") throw error;
                titleRestored = false;
                warnings.push("Title was not restored automatically; rename it manually in the ChatGPT sidebar");
                warningDetails.title = serializeError(error);
            }
            return {
                jobId,
                conversationId,
                title: payload.title,
                contextRestored: true,
                reformatted,
                titleRestored,
                titleMethod,
                warning: warnings.length ? warnings.join("; ") : null,
                warningDetails: warnings.length ? warningDetails : null
            };
        } finally {
            jobs.delete(jobId);
        }
    }
})();
