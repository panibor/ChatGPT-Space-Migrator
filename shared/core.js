(function (root, factory) {
    const api = factory();

    if (typeof module === "object" && module.exports) {
        module.exports = api;
        return;
    }

    root.ChatMigrationCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
    "use strict";

    const ALLOWED_ROLES = new Set(["user", "assistant"]);
    const ALLOWED_CONTENT_TYPES = new Set(["", "text", "multimodal_text"]);
    const INTERNAL_CONTENT_TYPES = new Set([
        "thoughts",
        "reasoning_recap",
        "analysis",
        "tool_result",
        "tool_output",
        "computer_output",
        "computer_initialize_state",
        "tether_browsing_display",
        "tether_quote",
        "execution_output"
    ]);

    function cleanText(value) {
        return String(value ?? "")
            .replace(/\uE200cite(?:\uE202turn\d+(?:search|view)\d+)+\uE201/gi, "")
            .replace(/cite[^]*/g, "")
            .replace(/[^]*/g, "")
            .replace(/cite(?:turn\d+(?:search|view)\d+)+/gi, "")
            .replace(/\u0000/g, "")
            .trim();
    }

    function isGarbageAssistantText(text) {
        const value = cleanText(text);

        return (
            /^(?:fast|deep|browse)\|[\s\S]*\blength\|(?:short|medium|long)\s*$/i.test(value) ||
            /^(?:search|open_url|click|find|screenshot)\([\s\S]*\)\s*$/i.test(value) ||
            /^(?:content_type:\s*(?:thoughts|reasoning_recap|analysis)\s*)?(?:source_analysis_msg_id:\s*[a-z0-9-]+\s*)+$/i.test(value) ||
            // "Thought for N seconds" markers; Chinese-locale form kept as a fallback
            /^(?:思考了\s*(?:几秒|[一二两三四五六七八九十\d.]+\s*(?:秒|s))|thought for\s+(?:[\d.]+|a few)\s*seconds?)\s*[。.]*$/i.test(value)
        );
    }

    function referenceInfo(reference) {
        const item = Array.isArray(reference?.items) ? reference.items[0] : null;
        const url = item?.url || reference?.safe_urls?.[0] || "";
        const title = item?.title || "";
        const label = item?.attribution || title || url;
        return { url, title, label };
    }

    function cleanReferences(text, contentReferences) {
        let output = String(text ?? "");
        const references = Array.isArray(contentReferences)
            ? contentReferences.filter(item => typeof item?.matched_text === "string" && item.matched_text)
            : [];

        references
            .slice()
            .sort((left, right) => (right.start_idx ?? -1) - (left.start_idx ?? -1))
            .forEach(reference => {
                const info = referenceInfo(reference);
                const replacement = reference.type === "grouped_webpages" && info.url
                    ? `[${info.label || info.url}](${info.url})`
                    : (reference.alt || "");
                const start = reference.start_idx;
                const end = reference.end_idx;

                if (Number.isFinite(start) && Number.isFinite(end) && output.slice(start, end) === reference.matched_text) {
                    output = output.slice(0, start) + replacement + output.slice(end);
                    return;
                }

                output = output.split(reference.matched_text).join(replacement);
            });

        return cleanText(output);
    }

    function orderedNodes(conversation) {
        const mapping = conversation?.mapping || {};
        const currentNode = conversation?.current_node;

        if (currentNode && mapping[currentNode]) {
            const result = [];
            const visited = new Set();
            let nodeId = currentNode;

            while (nodeId && mapping[nodeId] && !visited.has(nodeId)) {
                visited.add(nodeId);
                result.push(mapping[nodeId]);
                nodeId = mapping[nodeId].parent;
            }

            return result.reverse();
        }

        const result = [];
        const visited = new Set();
        const rootId = Object.keys(mapping).find(id => !mapping[id]?.parent) || Object.keys(mapping)[0];

        function visit(nodeId) {
            if (!nodeId || visited.has(nodeId) || !mapping[nodeId]) return;
            visited.add(nodeId);
            result.push(mapping[nodeId]);
            (mapping[nodeId].children || []).forEach(visit);
        }

        visit(rootId);
        return result;
    }

    function extractPartText(part) {
        if (typeof part === "string") return part;
        if (typeof part === "number" || typeof part === "boolean") return String(part);
        if (typeof part?.text === "string") return part.text;
        if (typeof part?.content === "string") return part.content;
        if (Array.isArray(part?.content?.parts)) return part.content.parts.map(extractPartText).filter(Boolean).join("\n");
        if (part?.content_type === "audio_transcription") return part.text || part.transcript || "";
        return "";
    }

    function unwrapMessage(value) {
        return value?.message && typeof value.message === "object" ? value.message : value;
    }

    function orderedMessages(conversation) {
        if (conversation?.mapping && typeof conversation.mapping === "object") {
            return orderedNodes(conversation).map(node => node?.message).filter(Boolean);
        }

        if (Array.isArray(conversation?.messages)) {
            return conversation.messages.map(unwrapMessage).filter(Boolean);
        }

        return [];
    }

    function extractMessages(conversation) {
        const messages = [];

        for (const message of orderedMessages(conversation)) {
            const role = String(message?.author?.role || message?.role || message?.sender?.role || "").toLowerCase();
            const contentType = String(message?.content?.content_type || message?.content_type || message?.metadata?.content_type || "").toLowerCase();
            const metadata = message?.metadata || {};
            const channel = String(message?.channel || metadata.channel || "").toLowerCase();
            const recipient = String(message?.recipient || metadata.recipient || "").toLowerCase();

            if (!ALLOWED_ROLES.has(role)) continue;
            if (metadata.is_visually_hidden_from_conversation || metadata.is_contextual_answers_system_message) continue;
            if (role === "assistant" && (INTERNAL_CONTENT_TYPES.has(contentType) || ["analysis", "commentary", "tool"].includes(channel))) continue;
            if (role === "assistant" && recipient && recipient !== "all" && recipient !== "assistant") continue;
            if (!ALLOWED_CONTENT_TYPES.has(contentType)) continue;

            const content = message?.content;
            const rawText = typeof content === "string"
                ? content
                : typeof content?.text === "string"
                    ? content.text
                    : typeof content?.result === "string"
                        ? content.result
                        : Array.isArray(content?.parts)
                            ? content.parts.map(extractPartText).filter(Boolean).join("\n")
                            : extractPartText(content) || message?.text || "";
            const cleaned = cleanReferences(rawText, metadata.content_references);

            if (!cleaned || (role === "assistant" && isGarbageAssistantText(cleaned))) continue;

            const previous = messages[messages.length - 1];
            if (previous?.role === role) {
                previous.content += "\n\n" + cleaned;
                continue;
            }

            messages.push({
                role,
                content: cleaned,
                createTime: message.create_time || message.created_at || null,
                messageId: message.id || null
            });
        }

        return messages;
    }

    function normalizeConversation(conversation, summary, attachments) {
        const messages = extractMessages(conversation);
        return {
            format: "chatgpt-team-conversation-v1",
            version: 1,
            source: "chatgpt-space-migrator",
            sourceConversationId: conversation?.conversation_id || conversation?.id || summary?.id || null,
            title: cleanText(conversation?.title || summary?.title || "Untitled chat"),
            createTime: conversation?.create_time || summary?.createTime || null,
            updateTime: conversation?.update_time || summary?.updateTime || null,
            scope: summary?.workspaceId ? "workspace" : "personal",
            workspaceId: summary?.workspaceId || null,
            archived: Boolean(summary?.archived),
            projectId: summary?.projectId || null,
            projectTitle: summary?.projectTitle || null,
            messages,
            attachments: Array.isArray(attachments) ? attachments : []
        };
    }

    function normalizeImportMessages(messages) {
        const result = [];

        for (const item of Array.isArray(messages) ? messages : []) {
            const role = String(item?.role || item?.author?.role || "").toLowerCase();
            const content = cleanText(typeof item?.content === "string" ? item.content : item?.text);

            if (!ALLOWED_ROLES.has(role) || !content) continue;
            if (role === "assistant" && isGarbageAssistantText(content)) continue;

            const previous = result[result.length - 1];
            if (previous?.role === role) {
                previous.content += "\n\n" + content;
            } else {
                result.push({ role, content, createTime: item?.createTime || item?.create_time || null });
            }
        }

        return result;
    }

    function parseImportConversation(data, fallbackTitle) {
        if (!data || data.format !== "chatgpt-team-conversation-v1" || !Array.isArray(data.messages)) {
            throw new Error("Not a compact JSON file created by this extension");
        }

        const messages = normalizeImportMessages(data.messages);
        if (!messages.some(item => item.role === "user")) throw new Error("No user messages");
        if (!messages.some(item => item.role === "assistant")) throw new Error("No ChatGPT replies");

        return {
            sourceConversationId: data.sourceConversationId || null,
            title: (cleanText(data.title) || cleanText(fallbackTitle) || "Untitled chat").slice(0, 200),
            messages,
            characters: messages.reduce((sum, item) => sum + item.content.length, 0)
        };
    }

    function buildImportPrompt(conversation) {
        const transcript = conversation.messages.map(item => {
            const name = item.role === "user" ? "User" : "ChatGPT";
            return `# ${name}\n${item.content}`;
        }).join("\n\n");

        return [
            "Below is the full transcript of an earlier conversation between us. Treat it as history that has already happened in this chat.",
            "Do not summarize, rewrite, comment on or repeat it. Once you have read it, reply with exactly one word: Restored",
            "",
            transcript
        ].join("\n");
    }

    function sanitizeFilename(value, fallback) {
        const safe = cleanText(value)
            .replace(/[<>:\"/\\|?*\u0000-\u001F]/g, "_")
            .replace(/[. ]+$/g, "")
            .replace(/\s+/g, " ")
            .slice(0, 120);
        return safe || fallback || "Untitled chat";
    }

    function looksLikeWorkspaceId(value) {
        return typeof value === "string" && (
            /^ws-[a-z0-9-]{16,}$/i.test(value) ||
            /^[a-f0-9]{8}-[a-f0-9-]{20,}$/i.test(value)
        );
    }

    function extractWorkspaceCandidates(value) {
        const found = new Map();
        const visited = new WeakSet();

        function add(id, name, plan) {
            if (!looksLikeWorkspaceId(id)) return;
            const current = found.get(id) || { id, name: "", plan: "" };
            current.name ||= cleanText(name);
            current.plan ||= cleanText(plan);
            found.set(id, current);
        }

        function scan(object, depth) {
            if (!object || typeof object !== "object" || depth > 6 || visited.has(object)) return;
            visited.add(object);

            if (Array.isArray(object)) {
                object.forEach(item => scan(item, depth + 1));
                return;
            }

            const account = object.account && typeof object.account === "object" ? object.account : object;
            const id = account.account_id || account.workspace_id || account.id || object.account_id || object.workspace_id || "";
            const name = account.name || account.display_name || account.displayName || object.name || object.display_name || object.displayName || "";
            const plan = account.plan_type || account.planType || object.plan_type || object.planType || "";
            const accountLike = object.account || account.plan_type || account.planType || object.account_id || object.workspace_id;
            if (accountLike) add(id, name, plan);

            Object.values(object).forEach(item => scan(item, depth + 1));
        }

        scan(value, 0);
        return Array.from(found.values());
    }

    function extractWorkspaceDirectoryItems(value) {
        const found = new Map();

        function add(candidate) {
            const id = candidate?.id || candidate?.account_id || candidate?.workspace_id || "";
            if (!looksLikeWorkspaceId(id)) return;
            const current = found.get(id) || { id, name: "", plan: "" };
            current.name ||= cleanText(candidate?.name || candidate?.display_name || candidate?.displayName);
            current.plan ||= cleanText(candidate?.plan_type || candidate?.planType || candidate?.plan?.type);
            found.set(id, current);
        }

        if (Array.isArray(value?.items)) value.items.forEach(add);
        extractWorkspaceCandidates(value).forEach(add);
        return Array.from(found.values());
    }

    function workspaceLabel(workspace, index) {
        const name = cleanText(workspace?.name);
        const fallback = `Untitled workspace ${Number(index || 0) + 1}`;
        return `Team workspace · ${name && name !== workspace?.id ? name : fallback}`;
    }

    function timeMilliseconds(value) {
        if (value === null || value === undefined || value === "") return null;

        const numeric = typeof value === "number"
            ? value
            : typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim())
                ? Number(value)
                : null;
        const milliseconds = numeric === null
            ? new Date(value).getTime()
            : Math.abs(numeric) < 1000000000000 ? numeric * 1000 : numeric;

        if (!Number.isFinite(milliseconds)) return null;
        return Number.isFinite(new Date(milliseconds).getTime()) ? milliseconds : null;
    }

    function timeSeconds(value) {
        const milliseconds = timeMilliseconds(value);
        return milliseconds === null ? 0 : milliseconds / 1000;
    }

    function dateStamp(value) {
        const milliseconds = timeMilliseconds(value);
        return milliseconds === null ? "" : new Date(milliseconds).toISOString().slice(0, 10);
    }

    function formatTime(value) {
        const milliseconds = timeMilliseconds(value);
        return milliseconds === null ? "" : new Date(milliseconds).toLocaleString("en-GB", { hour12: false });
    }

    function allowedDownloadUrl(value, baseUrl) {
        const parsed = new URL(value, baseUrl || "https://chatgpt.com/");
        const host = parsed.hostname.toLowerCase();
        const allowed = parsed.protocol === "https:" && (
            host === "chatgpt.com" || host.endsWith(".chatgpt.com") ||
            host === "openai.com" || host.endsWith(".openai.com") ||
            host === "oaiusercontent.com" || host.endsWith(".oaiusercontent.com")
        );

        if (!allowed) throw new Error(`Blocked non-OpenAI attachment URL: ${host}`);
        return parsed.href;
    }

    function toMarkdown(conversation) {
        const lines = [`# ${conversation.title}`, ""];
        const metadata = [
            conversation.projectTitle ? `Project: ${conversation.projectTitle}` : "",
            conversation.createTime ? `Created: ${formatTime(conversation.createTime)}` : "",
            conversation.updateTime ? `Updated: ${formatTime(conversation.updateTime)}` : ""
        ].filter(Boolean);

        if (metadata.length) lines.push(metadata.join("  \n"), "", "---", "");

        for (const message of conversation.messages) {
            lines.push(`## ${message.role === "user" ? "User" : "ChatGPT"}`);
            if (message.createTime) lines.push("", formatTime(message.createTime));
            lines.push("", message.content, "");
        }

        if (conversation.attachments?.length) {
            lines.push("## Attachments", "");
            conversation.attachments.forEach(item => {
                const label = item.name || "Attachment";
                lines.push(item.path ? `- [${label}](${item.path})` : `- ${label}`);
            });
            lines.push("");
        }

        return lines.join("\n").trim() + "\n";
    }

    function filterConversations(items, filters) {
        const query = cleanText(filters?.query).toLocaleLowerCase("en");
        const scope = filters?.scope || "all";
        const archived = filters?.archived || "all";
        const start = filters?.startDate ? new Date(filters.startDate + "T00:00:00").getTime() / 1000 : null;
        const end = filters?.endDate ? new Date(filters.endDate + "T23:59:59").getTime() / 1000 : null;
        const timeField = filters?.timeField === "create" ? "createTime" : "updateTime";

        return (Array.isArray(items) ? items : []).filter(item => {
            const haystack = [item.title, item.projectTitle, item.id].filter(Boolean).join(" ").toLocaleLowerCase("en");
            const timestamp = Number(item[timeField] || 0);
            if (query && !haystack.includes(query)) return false;
            if (scope === "project" && !item.projectId) return false;
            if (scope === "root" && item.projectId) return false;
            if (archived === "active" && item.archived) return false;
            if (archived === "archived" && !item.archived) return false;
            if (start && timestamp < start) return false;
            if (end && timestamp > end) return false;
            return true;
        });
    }

    return {
        cleanText,
        isGarbageAssistantText,
        cleanReferences,
        orderedNodes,
        orderedMessages,
        extractMessages,
        normalizeConversation,
        parseImportConversation,
        buildImportPrompt,
        sanitizeFilename,
        looksLikeWorkspaceId,
        extractWorkspaceCandidates,
        extractWorkspaceDirectoryItems,
        workspaceLabel,
        timeMilliseconds,
        timeSeconds,
        dateStamp,
        formatTime,
        allowedDownloadUrl,
        toMarkdown,
        filterConversations
    };
});
