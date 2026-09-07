const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../shared/core.js");

test("只提取当前分支的用户和可见 ChatGPT 回答", () => {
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
                    content: { content_type: "text", parts: ["怎么导出？"] },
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
                    content: { content_type: "text", parts: ["不应导出的旧分支"] },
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
                    content: { content_type: "text", parts: ["这是最终回答。citeturn0search1"] },
                    create_time: 2,
                    metadata: {}
                }
            }
        }
    };

    assert.deepEqual(core.extractMessages(conversation), [
        { role: "user", content: "怎么导出？", createTime: 1, messageId: "u1" },
        { role: "assistant", content: "这是最终回答。", createTime: 2, messageId: "a2" }
    ]);
});

test("当前分支节点不包含已经放弃的旁支", () => {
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

test("排除隐藏消息、工具消息和思考元数据", () => {
    const conversation = {
        mapping: {
            root: { parent: null, children: ["u1"] },
            u1: {
                parent: "root",
                children: ["tool", "hidden", "thought", "answer"],
                message: { id: "u1", author: { role: "user" }, content: { content_type: "text", parts: ["问题"] }, metadata: {} }
            },
            tool: {
                parent: "u1",
                children: [],
                message: { id: "tool", author: { role: "tool" }, content: { content_type: "text", parts: ["工具输出"] }, metadata: {} }
            },
            hidden: {
                parent: "u1",
                children: [],
                message: { id: "hidden", author: { role: "assistant" }, content: { content_type: "text", parts: ["隐藏"] }, metadata: { is_visually_hidden_from_conversation: true } }
            },
            thought: {
                parent: "u1",
                children: [],
                message: { id: "thought", author: { role: "assistant" }, content: { content_type: "thoughts", parts: ["思考"] }, metadata: {} }
            },
            answer: {
                parent: "u1",
                children: [],
                message: { id: "answer", author: { role: "assistant" }, content: { content_type: "text", parts: ["回答"] }, metadata: {} }
            }
        }
    };

    assert.deepEqual(core.extractMessages(conversation).map(item => item.content), ["问题", "回答"]);
});

test("结构化引用变为干净链接，普通单词不受影响", () => {
    const raw = "参考来源，同时保留 recite 这个词。";
    const cleaned = core.cleanReferences(raw, [{
        type: "grouped_webpages",
        matched_text: "参考来源",
        start_idx: 0,
        end_idx: 4,
        items: [{ url: "https://example.com/a", title: "示例", attribution: "example.com" }]
    }]);

    assert.equal(cleaned, "[example.com](https://example.com/a)，同时保留 recite 这个词。");
});

test("精简 JSON 可预检并生成紧凑恢复提示词", () => {
    const parsed = core.parseImportConversation({
        format: "chatgpt-team-conversation-v1",
        title: "测试聊天",
        messages: [
            { role: "user", content: "第一个问题" },
            { role: "assistant", content: "第一个回答" },
            { role: "assistant", content: "思考了几秒" },
            { role: "user", content: "第二个问题" },
            { role: "assistant", content: "第二个回答" }
        ]
    });
    const prompt = core.buildImportPrompt(parsed);

    assert.equal(parsed.messages.length, 4);
    assert.match(prompt, /# 用户\n第一个问题/);
    assert.match(prompt, /# ChatGPT\n第二个回答/);
    assert.doesNotMatch(prompt, /思考了几秒/);
});

test("筛选支持标题、项目、归档和日期", () => {
    const items = [
        { id: "1", title: "普通聊天", projectId: null, archived: false, updateTime: 1760000000 },
        { id: "2", title: "项目记录", projectId: "p1", projectTitle: "迁移项目", archived: true, updateTime: 1761000000 }
    ];

    assert.deepEqual(core.filterConversations(items, { query: "迁移", scope: "project", archived: "archived" }).map(item => item.id), ["2"]);
    assert.deepEqual(core.filterConversations(items, { scope: "root", archived: "active" }).map(item => item.id), ["1"]);
});

test("Markdown 包含标题、角色和附件路径", () => {
    const markdown = core.toMarkdown({
        title: "示例",
        messages: [{ role: "user", content: "你好" }, { role: "assistant", content: "你好！" }],
        attachments: [{ name: "资料.pdf", path: "附件/资料.pdf" }]
    });

    assert.match(markdown, /^# 示例/);
    assert.match(markdown, /## 用户/);
    assert.match(markdown, /\[资料\.pdf\]\(附件\/资料\.pdf\)/);
});

test("附件地址只允许 ChatGPT、OpenAI 和 oaiusercontent 的 HTTPS 域名", () => {
    assert.equal(
        core.allowedDownloadUrl("https://files.oaiusercontent.com/file-1", "https://chatgpt.com/"),
        "https://files.oaiusercontent.com/file-1"
    );
    assert.equal(
        core.allowedDownloadUrl("/backend-api/files/download/file-1", "https://chatgpt.com/"),
        "https://chatgpt.com/backend-api/files/download/file-1"
    );
    assert.throws(() => core.allowedDownloadUrl("https://openai.com.evil.example/file", "https://chatgpt.com/"), /已阻止/);
    assert.throws(() => core.allowedDownloadUrl("http://chatgpt.com/file", "https://chatgpt.com/"), /已阻止/);
});

test("从不同账号结构中提取团队空间名称并按 ID 去重", () => {
    const id = "e7fb7e41-1111-2222-3333-2b665d123456";
    const workspaces = core.extractWorkspaceCandidates({
        user: {
            accounts: {
                first: { account: { id, name: "研发团队", plan_type: "team" } },
                duplicate: { account_id: id, display_name: "不会覆盖已有名称" },
                second: { workspace_id: "ws-1234567890abcdef", displayName: "产品空间", planType: "business" }
            }
        },
        unrelated: { id: "fc362245-1111-2222-3333-444444444444", name: "普通对象" }
    });

    assert.deepEqual(workspaces, [
        { id, name: "研发团队", plan: "team" },
        { id: "ws-1234567890abcdef", name: "产品空间", plan: "business" }
    ]);
    assert.equal(core.workspaceLabel(workspaces[0], 0), "团队空间 · 研发团队");
    assert.equal(core.workspaceLabel({ id, name: "" }, 1), "团队空间 · 未命名空间 2");
    assert.doesNotMatch(core.workspaceLabel({ id, name: "" }, 1), new RegExp(id));
});

test("从新版账号目录 items 中读取真实团队空间名称", () => {
    const firstId = "e7fb7e41-1111-2222-3333-2b665d123456";
    const secondId = "a8fc8f52-4444-5555-6666-3c776e234567";
    const workspaces = core.extractWorkspaceDirectoryItems({
        items: [
            { id: firstId, name: "JACK.3207", plan: { type: "team" } },
            { id: secondId, name: "ZHOUDAN", plan_type: "business" }
        ],
        unrelated: { id: "fc362245-1111-2222-3333-444444444444", name: "普通聊天" }
    });

    assert.deepEqual(workspaces, [
        { id: firstId, name: "JACK.3207", plan: "team" },
        { id: secondId, name: "ZHOUDAN", plan: "business" }
    ]);
    assert.deepEqual(workspaces.map(core.workspaceLabel), [
        "团队空间 · JACK.3207",
        "团队空间 · ZHOUDAN"
    ]);
});

test("兼容新版详情接口 messages 数组并过滤内部分析消息", () => {
    const conversation = {
        id: "new-api-conversation",
        messages: [
            {
                id: "u1",
                role: "user",
                created_at: 10,
                content: { content_type: "multimodal_text", parts: [{ text: "新版用户问题" }] }
            },
            {
                id: "analysis",
                role: "assistant",
                channel: "analysis",
                content: { content_type: "text", parts: ["内部分析"] }
            },
            {
                message: {
                    id: "a1",
                    author: { role: "assistant" },
                    created_at: 11,
                    content: { content_type: "text", parts: [{ content: "新版最终回答" }] }
                }
            }
        ]
    };

    assert.deepEqual(core.extractMessages(conversation), [
        { role: "user", content: "新版用户问题", createTime: 10, messageId: "u1" },
        { role: "assistant", content: "新版最终回答", createTime: 11, messageId: "a1" }
    ]);
    assert.equal(core.orderedMessages(conversation).length, 3);
});

test("兼容秒、毫秒、数字字符串和 ISO 时间，拒绝无效时间", () => {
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
