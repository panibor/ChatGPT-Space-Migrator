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

test("browser Word library produces a valid DOCX document structure", async () => {
    const docx = loadDocxBrowserBundle();
    const documentFile = new docx.Document({
        creator: "ChatGPT Space Migrator",
        title: "Test chat",
        sections: [{
            properties: {},
            children: [
                new docx.Paragraph({ text: "Test chat", heading: docx.HeadingLevel.TITLE }),
                new docx.Paragraph({ text: "User", heading: docx.HeadingLevel.HEADING_1 }),
                new docx.Paragraph({ text: "How do I export?" }),
                new docx.Paragraph({ text: "ChatGPT", heading: docx.HeadingLevel.HEADING_1 }),
                new docx.Paragraph({ text: "This is the answer." })
            ]
        }]
    });

    const buffer = await docx.Packer.toBuffer(documentFile);
    const archive = await JSZip.loadAsync(buffer);
    assert.ok(archive.file("[Content_Types].xml"));
    assert.ok(archive.file("word/document.xml"));

    const documentXml = await archive.file("word/document.xml").async("string");
    assert.match(documentXml, /Test chat/);
    assert.match(documentXml, /How do I export\?/);
    assert.match(documentXml, /This is the answer\./);
});
