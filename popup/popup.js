document.getElementById("open-tool").addEventListener("click", async () => {
    await chrome.tabs.create({ url: chrome.runtime.getURL("tool/tool.html") });
    window.close();
});
