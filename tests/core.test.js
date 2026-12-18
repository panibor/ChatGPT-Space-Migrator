const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../shared/core.js");

test("extracts only the current branch's user messages and visible ChatGPT replies", () => {
    const conversation = {
        current_node: "a2",
        mapping: {
            root: { parent: null, children: ["u1"] },
            u1: {
                parent: "root",
                children: ["hidden", "a1"],
                message: {
                    id: "u1",
                    author: { role: "user" },
                    content: { content_type: "text", parts: ["How do I export?"] },
                    create_time: 1,
                    metadata: {}
                }
            },
            hidden: {
                parent: "u1",
                children: [],
                message: {
                    id: "hidden",
                    author: { role: "assistant" },
                    content: { content_type: "text", parts: ["Old branch that should not be exported"] },
                    metadata: {}
                }
            },
            a1: {
                parent: "u1",
                children: ["a2"],
                message: {
                    id: "a1",
                    author: { role: "assistant" },
                    content: { content_type: "text", parts: ["fast|site:example.com search|30|example.com\nlength|medium"] },
                    metadata: {}
                }
            },
            a2: {
                parent: "a1",
                children: [],
                message: {
                    id: "a2",
                    author: { role: "assistant" },
                    content: { content_type: "text", parts: ["This is the final answer.citeturn0search1"] },
                    create_time: 2,
                    metadata: {}
                }
            }
        }
    };

    assert.deepEqual(core.extractMessages(conversation), [
        { role: "user", content: "How do I export?", createTime: 1, messageId: "u1" },
        { role: "assistant", content: "This is the final answer.", createTime: 2, messageId: "a2" }
    ]);
});

test("current branch nodes exclude abandoned side branches", () => {
    const conversation = {
        current_node: "answer",
        mapping: {
            root: { parent: null },
            user: { parent: "root" },
            abandoned: { parent: "user" },
            answer: { parent: "user" }
        }
    };

    assert.deepEqual(core.orderedNodes(conversation), [
        conversation.mapping.root,
        conversation.mapping.user,
        conversation.mapping.answer
    ]);
});

test("excludes hidden messages, tool messages and thinking metadata", () => {
    const conversation = {
        mapping: {
            root: { parent: null, children: ["u1"] },
            u1: {
                parent: "root",
                children: ["tool", "hidden", "thought", "answer"],
                message: { id: "u1", author: { role: "user" }, content: { content_type: "text", parts: ["Question"] }, metadata: {} }
            },
            tool: {
                parent: "u1",
                children: [],
                message: { id: "tool", author: { role: "tool" }, content: { content_type: "text", parts: ["Tool output"] }, metadata: {} }
            },
            hidden: {
                parent: "u1",
                children: [],
                message: { id: "hidden", author: { role: "assistant" }, content: { content_type: "text", parts: ["Hidden"] }, metadata: { is_visually_hidden_from_conversation: true } }
            },
            thought: {
                parent: "u1",
                children: [],
                message: { id: "thought", author: { role: "assistant" }, content: { content_type: "thoughts", parts: ["Thinking"] }, metadata: {} }
            },
            answer: {
                parent: "u1",
                children: [],
                message: { id: "answer", author: { role: "assistant" }, content: { content_type: "text", parts: ["Answer"] }, metadata: {} }
            }
        }
    };

    assert.deepEqual(core.extractMessages(conversation).map(item => item.content), ["Question", "Answer"]);
});

test("structured citations become clean links and ordinary words are untouched", () => {
    const raw = "Reference source, while keeping the word recite.";
    const cleaned = core.cleanReferences(raw, [{
        type: "grouped_webpages",
        matched_text: "Reference source",
        start_idx: 0,
        end_idx: 4,
        items: [{ url: "https://example.com/a", title: "Example", attribution: "example.com" }]
    }]);

    assert.equal(cleaned, "[example.com](https://example.com/a), while keeping the word recite.");
});

test("compact JSON passes the check and builds a compact restore prompt", () => {
    const parsed = core.parseImportConversation({
        format: "chatgpt-team-conversation-v1",
        title: "Test chat",
        messages: [
            { role: "user", content: "First question" },
            { role: "assistant", content: "First answer" },
            { role: "assistant", content: "Thought for a few seconds" },
            { role: "user", content: "Second question" },
            { role: "assistant", content: "Second answer" }
        ]
    });
    const prompt = core.buildImportPrompt(parsed);

    assert.equal(parsed.messages.length, 4);
    assert.match(prompt, /# User\nFirst question/);
    assert.match(prompt, /# ChatGPT\nSecond answer/);
    assert.doesNotMatch(prompt, /Thought for a few seconds/);
});

test("filters support title, project, archive status and date", () => {
    const items = [
        { id: "1", title: "Regular chat", projectId: null, archived: false, updateTime: 1760000000 },
        { id: "2", title: "Project notes", projectId: "p1", projectTitle: "Migration project", archived: true, updateTime: 1761000000 }
    ];

    assert.deepEqual(core.filterConversations(items, { query: "migration", scope: "project", archived: "archived" }).map(item => item.id), ["2"]);
    assert.deepEqual(core.filterConversations(items, { scope: "root", archived: "active" }).map(item => item.id), ["1"]);
});

test("Markdown includes title, roles and attachment paths", () => {
    const markdown = core.toMarkdown({
        title: "Example",
        messages: [{ role: "user", content: "Hello" }, { role: "assistant", content: "Hello!" }],
        attachments: [{ name: "notes.pdf", path: "Attachments/notes.pdf" }]
    });

    assert.match(markdown, /^# Example/);
    assert.match(markdown, /## User/);
    assert.match(markdown, /\[notes\.pdf\]\(Attachments\/notes\.pdf\)/);
});

test("attachment URLs allow only HTTPS ChatGPT, OpenAI and oaiusercontent domains", () => {
    assert.equal(
        core.allowedDownloadUrl("https://files.oaiusercontent.com/file-1", "https://chatgpt.com/"),
        "https://files.oaiusercontent.com/file-1"
    );
    assert.equal(
        core.allowedDownloadUrl("/backend-api/files/download/file-1", "https://chatgpt.com/"),
        "https://chatgpt.com/backend-api/files/download/file-1"
    );
    assert.throws(() => core.allowedDownloadUrl("https://openai.com.evil.example/file", "https://chatgpt.com/"), /Blocked/);
    assert.throws(() => core.allowedDownloadUrl("http://chatgpt.com/file", "https://chatgpt.com/"), /Blocked/);
});

test("extracts team workspace names from different account shapes and dedupes by ID", () => {
    const id = "e7fb7e41-1111-2222-3333-2b665d123456";
    const workspaces = core.extractWorkspaceCandidates({
        user: {
            accounts: {
                first: { account: { id, name: "R&D team", plan_type: "team" } },
                duplicate: { account_id: id, display_name: "Does not overwrite existing name" },
                second: { workspace_id: "ws-1234567890abcdef", displayName: "Product workspace", planType: "business" }
            }
        },
        unrelated: { id: "fc362245-1111-2222-3333-444444444444", name: "Plain object" }
    });

    assert.deepEqual(workspaces, [
        { id, name: "R&D team", plan: "team" },
        { id: "ws-1234567890abcdef", name: "Product workspace", plan: "business" }
    ]);
    assert.equal(core.workspaceLabel(workspaces[0], 0), "Team workspace · R&D team");
    assert.equal(core.workspaceLabel({ id, name: "" }, 1), "Team workspace · Untitled workspace 2");
    assert.doesNotMatch(core.workspaceLabel({ id, name: "" }, 1), new RegExp(id));
});

test("reads real team workspace names from the new account directory items", () => {
    const firstId = "e7fb7e41-1111-2222-3333-2b665d123456";
    const secondId = "a8fc8f52-4444-5555-6666-3c776e234567";
    const workspaces = core.extractWorkspaceDirectoryItems({
        items: [
            { id: firstId, name: "JACK.3207", plan: { type: "team" } },
            { id: secondId, name: "ZHOUDAN", plan_type: "business" }
        ],
        unrelated: { id: "fc362245-1111-2222-3333-444444444444", name: "Regular chat" }
    });

    assert.deepEqual(workspaces, [
        { id: firstId, name: "JACK.3207", plan: "team" },
        { id: secondId, name: "ZHOUDAN", plan: "business" }
    ]);
    assert.deepEqual(workspaces.map(core.workspaceLabel), [
        "Team workspace · JACK.3207",
        "Team workspace · ZHOUDAN"
    ]);
});

test("handles the new detail API messages array and filters internal analysis messages", () => {
    const conversation = {
        id: "new-api-conversation",
        messages: [
            {
                id: "u1",
                role: "user",
                created_at: 10,
                content: { content_type: "multimodal_text", parts: [{ text: "New-format user question" }] }
            },
            {
                id: "analysis",
                role: "assistant",
                channel: "analysis",
                content: { content_type: "text", parts: ["Internal analysis"] }
            },
            {
                message: {
                    id: "a1",
                    author: { role: "assistant" },
                    created_at: 11,
                    content: { content_type: "text", parts: [{ content: "New-format final answer" }] }
                }
            }
        ]
    };

    assert.deepEqual(core.extractMessages(conversation), [
        { role: "user", content: "New-format user question", createTime: 10, messageId: "u1" },
        { role: "assistant", content: "New-format final answer", createTime: 11, messageId: "a1" }
    ]);
    assert.equal(core.orderedMessages(conversation).length, 3);
});

test("accepts seconds, milliseconds, numeric strings and ISO times, and rejects invalid times", () => {
    assert.equal(core.dateStamp(1788741060), "2026-09-07");
    assert.equal(core.dateStamp(1788741060000), "2026-09-07");
    assert.equal(core.dateStamp("1788741060"), "2026-09-07");
    assert.equal(core.dateStamp("2026-09-07T01:31:00.000Z"), "2026-09-07");
    assert.equal(core.dateStamp("not-a-time"), "");
    assert.equal(core.dateStamp(Number.MAX_VALUE), "");
    assert.equal(core.timeSeconds("2026-09-07T01:31:00.000Z"), 1788744660);
    assert.ok(core.formatTime("2026-09-07T01:31:00.000Z"));
    assert.equal(core.formatTime("not-a-time"), "");
});
