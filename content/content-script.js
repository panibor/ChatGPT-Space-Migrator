(function () {
    "use strict";

    if (globalThis.__CHATGPT_SPACE_MIGRATOR_CONTENT__) return;
    globalThis.__CHATGPT_SPACE_MIGRATOR_CONTENT__ = true;

    const CHANNEL = "CHATGPT_SPACE_MIGRATOR";
    const VERSION = 1;
    const ports = new Set();

    window.addEventListener("message", event => {
        if (event.source !== window || event.origin !== location.origin) return;
        const message = event.data;
        if (message?.channel !== CHANNEL || message?.version !== VERSION || message?.direction !== "from-page") return;

        for (const port of ports) {
            try {
                port.postMessage(message);
            } catch {
                ports.delete(port);
            }
        }
    });

    chrome.runtime.onConnect.addListener(port => {
        if (port.name !== "chatgpt-space-migrator") return;
        ports.add(port);

        port.onMessage.addListener(message => {
            if (message?.channel !== CHANNEL || message?.version !== VERSION || message?.direction !== "to-content") return;
            window.postMessage({ ...message, direction: "to-page" }, location.origin);
        });

        port.onDisconnect.addListener(() => ports.delete(port));
    });

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message?.type !== "CHATGPT_SPACE_MIGRATOR_PING") return false;
        sendResponse({ ready: true });
        return true;
    });
})();
