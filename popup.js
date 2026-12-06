// Popup: lists saved highlights, lets you search, delete, open and export them.

const listEl = document.getElementById("list");
const searchEl = document.getElementById("search");
const countEl = document.getElementById("count");
const tabPage = document.getElementById("tab-page");
const tabAll = document.getElementById("tab-all");

let mode = "page"; // "page" or "all"
let currentUrl = "";

async function getHighlights() {
  const { highlights = [] } = await chrome.storage.local.get("highlights");
  return highlights;
}

// Link that makes Chrome scroll to (and flash) the highlighted text.
function textFragmentUrl(h) {
  const enc = (s) => encodeURIComponent(s).replace(/-/g, "%2D").replace(/,/g, "%2C");
  const words = h.text.replace(/\s+/g, " ").trim().split(" ");
  let frag;
  if (words.length > 10) {
    frag = `${enc(words.slice(0, 5).join(" "))},${enc(words.slice(-5).join(" "))}`;
  } else {
    frag = enc(words.join(" "));
  }
  return `${h.url}#:~:text=${frag}`;
}

function openUrl(url) {
  chrome.tabs.create({ url });
}

async function deleteHighlight(id) {
  const highlights = (await getHighlights()).filter((h) => h.id !== id);
  await chrome.storage.local.set({ highlights });
  render();
}

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

async function render() {
  const query = searchEl.value.trim().toLowerCase();
  let items = await getHighlights();

  if (mode === "page") items = items.filter((h) => h.url === currentUrl);
  if (query) {
    items = items.filter(
      (h) => h.text.toLowerCase().includes(query) || (h.title || "").toLowerCase().includes(query)
    );
  }
  items.sort((a, b) => b.createdAt - a.createdAt);

  listEl.replaceChildren();
  countEl.textContent = `${items.length} highlight${items.length === 1 ? "" : "s"}`;

  if (!items.length) {
    const msg = query
      ? "No highlights match your search."
      : mode === "page"
        ? "No highlights on this page yet. Select text and click “Save highlight”."
        : "No highlights saved yet.";
    listEl.appendChild(el("div", "empty", msg));
    return;
  }

  // Group by page, newest page first.
  const groups = new Map();
  for (const h of items) {
    if (!groups.has(h.url)) groups.set(h.url, []);
    groups.get(h.url).push(h);
  }

  for (const [url, hs] of groups) {
    const group = el("div", "group");
    const title = el("a", "group-title", hs[0].title || url);
    title.title = url;
    title.addEventListener("click", () => openUrl(url));
    group.appendChild(title);

    for (const h of hs) {
      const item = el("div", "item");
      item.title = "Open page at this highlight";
      item.appendChild(el("div", "text", h.text));
      item.appendChild(el("div", "date", new Date(h.createdAt).toLocaleString()));

      const del = el("button", "delete", "×");
      del.title = "Delete highlight";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteHighlight(h.id);
      });
      item.appendChild(del);

      item.addEventListener("click", () => openUrl(textFragmentUrl(h)));
      group.appendChild(item);
    }
    listEl.appendChild(group);
  }
}

async function exportMarkdown() {
  const items = (await getHighlights()).sort((a, b) => a.createdAt - b.createdAt);
  if (!items.length) return;

  const groups = new Map();
  for (const h of items) {
    if (!groups.has(h.url)) groups.set(h.url, []);
    groups.get(h.url).push(h);
  }

  let md = `# Highlights\n\nExported ${new Date().toLocaleString()}\n`;
  for (const [url, hs] of groups) {
    md += `\n## [${hs[0].title || url}](${url})\n\n`;
    for (const h of hs) {
      md += `> ${h.text.replace(/\n+/g, "\n> ")}\n\n`;
    }
  }

  const blob = new Blob([md], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `highlights-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function setMode(m) {
  mode = m;
  tabPage.classList.toggle("active", m === "page");
  tabAll.classList.toggle("active", m === "all");
  render();
}

tabPage.addEventListener("click", () => setMode("page"));
tabAll.addEventListener("click", () => setMode("all"));
searchEl.addEventListener("input", render);
document.getElementById("export").addEventListener("click", exportMarkdown);

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentUrl = tab && tab.url ? tab.url.split("#")[0] : "";
  const all = await getHighlights();
  // Open on "All" if this page has nothing saved.
  setMode(all.some((h) => h.url === currentUrl) ? "page" : "all");
})();
