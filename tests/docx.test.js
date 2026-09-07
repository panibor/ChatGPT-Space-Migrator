const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const JSZip = require("jszip");

function loadDocxBrowserBundle() {
    const context = {
        Blob,
        Buffer,
        TextDecoder,
        TextEncoder,
        URL,
        clearTimeout,
        console,
        crypto: globalThis.crypto,
        fetch,
        process,
        setTimeout,
        structuredClone
    };
    context.globalThis = context;
    context.window = context;
    vm.createContext(context);
    const source = fs.readFileSync(path.join(__dirname, "..", "vendor", "docx.iife.js"), "utf8");
    vm.runInContext(source, context);
    return context.docx;
}

test("浏览器版 Word 组件能生成有效 DOCX 文档结构", async () => {
    const docx = loadDocxBrowserBundle();
    const documentFile = new docx.Document({
        creator: "ChatGPT 空间迁移助手",
        title: "测试聊天",
        sections: [{
            properties: {},
            children: [
                new docx.Paragraph({ text: "测试聊天", heading: docx.HeadingLevel.TITLE }),
                new docx.Paragraph({ text: "用户", heading: docx.HeadingLevel.HEADING_1 }),
                new docx.Paragraph({ text: "怎么导出？" }),
                new docx.Paragraph({ text: "ChatGPT", heading: docx.HeadingLevel.HEADING_1 }),
                new docx.Paragraph({ text: "这是回答。" })
            ]
        }]
    });

    const buffer = await docx.Packer.toBuffer(documentFile);
    const archive = await JSZip.loadAsync(buffer);
    assert.ok(archive.file("[Content_Types].xml"));
    assert.ok(archive.file("word/document.xml"));

    const documentXml = await archive.file("word/document.xml").async("string");
    assert.match(documentXml, /测试聊天/);
    assert.match(documentXml, /怎么导出？/);
    assert.match(documentXml, /这是回答。/);
});
