// Runs inside every web page.
// - Shows a "Save highlight" button when you select text
// - Saves the highlight to chrome.storage.local
// - Re-paints saved highlights when you come back to the page
// - Removes the paint when a highlight is deleted from the popup

(() => {
  if (window.__hsLoaded) return;
  window.__hsLoaded = true;

  const pageUrl = () => location.href.split("#")[0];
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT"]);
  let saveBtn = null;

  // When the extension is reloaded or updated, scripts already running in open
  // tabs lose their connection to it and every chrome.* call throws
  // "Extension context invalidated". This tells us whether we're still connected.
  const isAlive = () => {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  };

  // ---------- storage helpers ----------
  async function getHighlights() {
    if (!isAlive()) throw new Error("context-invalidated");
    const { highlights = [] } = await chrome.storage.local.get("highlights");
    return highlights;
  }

  async function addHighlight(h) {
    const highlights = await getHighlights();
    highlights.push(h);
    await chrome.storage.local.set({ highlights });
  }

  // ---------- finding text on the page ----------
  // Builds a whitespace-collapsed copy of the page text with a map from each
  // character back to (textNode, offset), so a saved string can be found even
  // when it spans several elements.
  function buildTextIndex() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p || SKIP_TAGS.has(p.tagName) || p.closest("#hs-save-btn, #hs-toast")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const chars = [];
    const map = [];
    let lastWasSpace = true;
    let node;
    while ((node = walker.nextNode())) {
      const t = node.nodeValue;
      for (let i = 0; i < t.length; i++) {
        const isSpace = /\s/.test(t[i]);
        if (isSpace && lastWasSpace) continue;
        chars.push(isSpace ? " " : t[i]);
        map.push({ node, offset: i });
        lastWasSpace = isSpace;
      }
    }
    return { text: chars.join(""), map };
  }

  const normalize = (s) => s.replace(/\s+/g, " ").trim();

  function paintHighlight(h) {
    if (document.querySelector(`mark.hs-mark[data-hs-id="${h.id}"]`)) return true;
    const needle = normalize(h.text);
    if (!needle) return false;
    const { text, map } = buildTextIndex();
    const idx = text.indexOf(needle);
    if (idx === -1) return false;

    const start = map[idx];
    const end = map[idx + needle.length - 1];

    // Collect the text nodes between start and end, with the slice of each.
    const pieces = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    walker.currentNode = start.node;
    let node = start.node;
    while (node) {
      const from = node === start.node ? start.offset : 0;
      const to = node === end.node ? end.offset + 1 : node.nodeValue.length;
      if (node.nodeValue.slice(from, to).trim()) pieces.push({ node, from, to });
      if (node === end.node) break;
      node = walker.nextNode();
    }

    for (const { node: n, from, to } of pieces) {
      let target = n;
      if (from > 0) target = target.splitText(from);
      if (to - from < target.nodeValue.length) target.splitText(to - from);
      const mark = document.createElement("mark");
      mark.className = "hs-mark";
      mark.dataset.hsId = h.id;
      mark.title = "Saved highlight";
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
    }
    return pieces.length > 0;
  }

  function unpaint(id) {
    document.querySelectorAll(`mark.hs-mark[data-hs-id="${id}"]`).forEach((mark) => {
      const parent = mark.parentNode;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
      parent.normalize();
    });
  }

  // ---------- saving ----------
  async function saveSelection() {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : "";
    hideButton();
    if (!text) {
      toast("Select some text first");
      return;
    }
    const h = {
      id: crypto.randomUUID(),
      text,
      url: pageUrl(),
      title: document.title || pageUrl(),
      createdAt: Date.now()
    };
    try {
      await addHighlight(h);
    } catch {
      toast("Highlight Saver was updated. Refresh this page to save highlights.");
      return;
    }
    sel.removeAllRanges();
    paintHighlight(h);
    toast("Highlight saved");
  }

  // ---------- floating button ----------
  function hideButton() {
    if (saveBtn) {
      saveBtn.remove();
      saveBtn = null;
    }
  }

  function showButton(rect) {
    hideButton();
    saveBtn = document.createElement("button");
    saveBtn.id = "hs-save-btn";
    saveBtn.textContent = "Save highlight";
    saveBtn.style.top = `${rect.bottom + window.scrollY + 6}px`;
    saveBtn.style.left = `${Math.max(4, rect.left + window.scrollX)}px`;
    // mousedown + preventDefault keeps the text selected when clicking.
    saveBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      saveSelection();
    });
    document.body.appendChild(saveBtn);
  }

  document.addEventListener("mouseup", (e) => {
    if (e.target.closest && e.target.closest("#hs-save-btn")) return;
    setTimeout(() => {
      if (!isAlive()) return; // stale script after an extension reload
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        hideButton();
        return;
      }
      const active = document.activeElement;
      if (active && (active.isContentEditable || ["INPUT", "TEXTAREA"].includes(active.tagName))) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (rect.width || rect.height) showButton(rect);
    }, 10);
  });

  document.addEventListener("mousedown", (e) => {
    if (!(e.target.closest && e.target.closest("#hs-save-btn"))) hideButton();
  });

  // ---------- toast ----------
  let toastTimer;
  function toast(msg) {
    let el = document.getElementById("hs-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "hs-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 1800);
  }

  // ---------- messages from background (context menu / shortcut) ----------
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "SAVE_SELECTION") {
      saveSelection().then(() => sendResponse({ ok: true }));
      return true;
    }
  });

  // ---------- keep page in sync with storage ----------
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.highlights) return;
    const oldList = changes.highlights.oldValue || [];
    const newIds = new Set((changes.highlights.newValue || []).map((h) => h.id));
    oldList.filter((h) => !newIds.has(h.id)).forEach((h) => unpaint(h.id));
  });

  // ---------- restore on load ----------
  async function restore() {
    let all;
    try {
      all = await getHighlights();
    } catch {
      return; // extension was reloaded; nothing to restore from this old script
    }
    const mine = all.filter((h) => h.url === pageUrl());
    const missing = mine.filter((h) => !paintHighlight(h));
    // Pages that load content late get one more try.
    if (missing.length) setTimeout(() => missing.forEach(paintHighlight), 2000);
  }
  restore();
})();
