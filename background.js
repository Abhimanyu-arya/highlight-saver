// Background service worker: right-click menu + keyboard shortcut.
// Both just ask the content script in the current tab to save the selection,
// so the text also gets highlighted on the page.

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "save-highlight",
    title: "Save highlight",
    contexts: ["selection"]
  });
});

async function saveFromTab(tab, fallbackText) {
  if (!tab || !tab.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "SAVE_SELECTION" });
  } catch (e) {
    // Content script not available (e.g. page loaded before the extension was
    // installed). Save the text directly so nothing is lost.
    if (!fallbackText) return;
    const { highlights = [] } = await chrome.storage.local.get("highlights");
    highlights.push({
      id: crypto.randomUUID(),
      text: fallbackText.trim(),
      url: (tab.url || "").split("#")[0],
      title: tab.title || tab.url || "",
      createdAt: Date.now()
    });
    await chrome.storage.local.set({ highlights });
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "save-highlight") saveFromTab(tab, info.selectionText);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "save-highlight") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  saveFromTab(tab);
});
