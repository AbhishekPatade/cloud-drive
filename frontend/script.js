/* =========================================
   NimbusVault — Cloud Drive Script
   ========================================= */

const API = "http://3.139.96.42:3000";

// ─── State ───────────────────────────────────
let files = JSON.parse(localStorage.getItem("nv_files")) || [];
let currentView = "grid";
let currentSort = "date-desc";
let currentFilter = null;
let searchQuery = "";
let contextTarget = null;

// ─── DOM Refs ────────────────────────────────
const fileGrid       = document.getElementById("fileGrid");
const fileInput      = document.getElementById("fileInput");
const dropArea       = document.getElementById("dropArea");
const uploadZone     = document.getElementById("uploadZone");
const progressArea   = document.getElementById("uploadProgressArea");
const searchInput    = document.getElementById("searchInput");
const sortSelect     = document.getElementById("sortSelect");
const viewGrid       = document.getElementById("viewGrid");
const viewList       = document.getElementById("viewList");
const fileCountEl    = document.getElementById("fileCount");
const contextMenu    = document.getElementById("contextMenu");
const renameModal    = document.getElementById("renameModal");
const renameInput    = document.getElementById("renameInput");
const renameConfirm  = document.getElementById("renameConfirm");
const renameCancel   = document.getElementById("renameCancel");
const menuToggle     = document.getElementById("menuToggle");
const sidebar        = document.getElementById("sidebar");

// ─── Initialise ──────────────────────────────
renderAll();
updateStats();
updateStorage();

const toastContainerEl  = document.getElementById("toastContainer");
const successOverlay    = document.getElementById("successOverlay");
const successFileName   = document.getElementById("successFileName");
document.getElementById("successClose").addEventListener("click", () => {
  successOverlay.classList.remove("visible");
});

function showSuccessPopup(fileName) {
  successFileName.textContent = `"${fileName}" is now stored in the cloud.`;
  successOverlay.classList.add("visible");
  // Re-trigger SVG animations by cloning
  const popup = document.getElementById("successPopup");
  const clone = popup.cloneNode(true);
  clone.querySelector("#successClose") && clone.querySelector("button").addEventListener("click", () => {
    successOverlay.classList.remove("visible");
  });
  popup.replaceWith(clone);
  clone.querySelector("button").addEventListener("click", () => {
    successOverlay.classList.remove("visible");
  });
}
// Only open picker when clicking the zone itself — NOT the label (it opens natively)
dropArea.addEventListener("click", (e) => {
  if (e.target.closest(".file-label")) return; // label already triggers input natively
  fileInput.click();
});
fileInput.addEventListener("change", (e) => {
  handleFiles(e.target.files);
  fileInput.value = ""; // reset so same file can be re-selected
});

// ─── Drag & Drop ─────────────────────────────
["dragenter", "dragover"].forEach(evt =>
  uploadZone.addEventListener(evt, (e) => {
    e.preventDefault();
    uploadZone.classList.add("drag-over");
  })
);

["dragleave", "drop"].forEach(evt =>
  uploadZone.addEventListener(evt, (e) => {
    e.preventDefault();
    uploadZone.classList.remove("drag-over");
  })
);

uploadZone.addEventListener("drop", (e) => handleFiles(e.dataTransfer.files));

// ─── Handle File Upload ───────────────────────
function handleFiles(fileList) {
  if (!fileList.length) return;

  Array.from(fileList).forEach(file => {
    // Create progress item UI
    const itemId = "up_" + Date.now() + Math.random().toString(36).slice(2);
    const ext = getExt(file.name);
    const icon = getFileIcon(file.name);

    const item = document.createElement("div");
    item.className = "upload-item";
    item.id = itemId;
    item.innerHTML = `
      <div class="upload-item-icon" style="background:${getTypeColor(file.name)}22;color:${getTypeColor(file.name)}">
        ${icon}
      </div>
      <span class="upload-item-name">${file.name}</span>
      <div class="upload-item-bar">
        <div class="upload-item-fill" id="fill_${itemId}" style="width:0%"></div>
      </div>
      <span class="upload-item-status" id="status_${itemId}">0%</span>
    `;
    progressArea.appendChild(item);

    // Simulate + real upload
    simulateProgress(itemId, file, () => {
      uploadToServer(file, itemId);
    });
  });
}

function simulateProgress(itemId, file, callback) {
  const fill   = document.getElementById("fill_" + itemId);
  const status = document.getElementById("status_" + itemId);
  let progress = 0;

  const interval = setInterval(() => {
    progress += Math.random() * 18 + 4;
    if (progress >= 90) { progress = 90; clearInterval(interval); callback(); }
    fill.style.width = progress + "%";
    status.textContent = Math.floor(progress) + "%";
  }, 150);
}

async function uploadToServer(file, itemId) {
  const fill   = document.getElementById("fill_" + itemId);
  const status = document.getElementById("status_" + itemId);

  const formData = new FormData();
  formData.append("file", file);

  try {
    const res = await fetch(API + "/upload", { method: "POST", body: formData });
    const data = await res.json();

    // Mark complete
    fill.style.width = "100%";
    status.textContent = "Done";
    status.classList.add("done");

    // Add to local state
    const entry = {
      id: "f_" + Date.now() + Math.random().toString(36).slice(2),
      name: file.name,
      key: data.key,
      size: file.size,
      type: file.type,
      date: new Date().toISOString(),
      starred: false,
      url: data.url || null
    };

    files.unshift(entry);
    saveFiles();
    renderAll();
    updateStats();
    updateStorage();
    showSuccessPopup(file.name);

    // Remove progress item after 2s
    setTimeout(() => {
      const el = document.getElementById(itemId);
      if (el) el.remove();
    }, 2000);

  } catch (err) {
    fill.style.width = "100%";
    fill.style.background = "var(--danger)";
    status.textContent = "Failed";
    status.classList.add("error");
    showToast("Upload failed: " + file.name, "error");

    // Add to local state anyway (offline / demo mode)
    const entry = {
      id: "f_" + Date.now() + Math.random().toString(36).slice(2),
      name: file.name,
      key: "local_" + Date.now(),
      size: file.size,
      type: file.type,
      date: new Date().toISOString(),
      starred: false,
      url: null
    };

    files.unshift(entry);
    saveFiles();
    renderAll();
    updateStats();
    updateStorage();
    showSuccessPopup(file.name);

    setTimeout(() => {
      const el = document.getElementById(itemId);
      if (el) el.remove();
    }, 3000);
  }

  // Reset file input
  fileInput.value = "";
}

// ─── Render Files ─────────────────────────────
function renderAll() {
  let list = [...files];

  // Filter by nav
  if (currentFilter === "starred") {
    list = list.filter(f => f.starred);
  } else if (currentFilter === "recent") {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    list = list.filter(f => new Date(f.date).getTime() > cutoff);
  }

  // Search
  if (searchQuery) {
    list = list.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }

  // Sort
  list = sortFiles(list, currentSort);

  // Count
  fileCountEl.textContent = `${list.length} file${list.length !== 1 ? "s" : ""}`;

  // Render
  fileGrid.innerHTML = "";

  if (!list.length) {
    fileGrid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="52" height="52"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
        </div>
        <p class="empty-title">No files here</p>
        <p class="empty-sub">${searchQuery ? "Try a different search term" : "Upload your first file to get started"}</p>
      </div>`;
    return;
  }

  list.forEach((file, idx) => {
    const card = buildFileCard(file, idx);
    fileGrid.appendChild(card);
  });
}

function buildFileCard(file, idx) {
  const card = document.createElement("div");
  card.className = "file-card" + (file.starred ? " starred" : "");
  card.dataset.id = file.id;
  card.style.animationDelay = Math.min(idx * 30, 240) + "ms";

  const isImage = file.type && file.type.startsWith("image/");
  const thumb = isImage && file.url
    ? `<img src="${file.url}" alt="${file.name}" loading="lazy" />`
    : `<span>${getFileIcon(file.name)}</span>`;

  if (currentView === "list") {
    card.innerHTML = `
      <div class="file-card-inner">
        <div class="file-thumb" style="background:${getTypeColor(file.name)}18">${thumb}</div>
        <div class="file-info">
          <div class="file-name">${file.name}</div>
          <div class="file-meta">
            <span class="file-size">${formatSize(file.size)}</span>
            <span class="file-date">${formatDate(file.date)}</span>
          </div>
        </div>
        ${file.starred ? `<span class="star-badge" style="display:flex">⭐</span>` : ""}
      </div>`;
  } else {
    card.innerHTML = `
      <div class="file-thumb" style="background:${getTypeColor(file.name)}18">
        ${thumb}
        <span class="star-badge">${file.starred ? "⭐" : ""}</span>
      </div>
      <div class="file-info">
        <div class="file-name">${file.name}</div>
        <div class="file-meta">
          <span class="file-size">${formatSize(file.size)}</span>
          <span class="file-date">${formatDate(file.date)}</span>
        </div>
        <div class="file-actions">
          <button class="file-btn-delete" data-id="${file.id}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
            Delete
          </button>
        </div>
      </div>`;
  }

  // Wire delete button on grid card
  if (currentView !== "list") {
    const delBtn = card.querySelector(".file-btn-delete");
    if (delBtn) {
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteFile(file);
      });
    }
  }

  // Context menu
  card.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    openContextMenu(e.clientX, e.clientY, file.id);
  });

  // Tap hold on mobile
  let holdTimer;
  card.addEventListener("touchstart", () => {
    holdTimer = setTimeout(() => openContextMenu(0, 0, file.id, true), 500);
  });
  card.addEventListener("touchend", () => clearTimeout(holdTimer));

  return card;
}

// ─── View Toggle ─────────────────────────────
viewGrid.addEventListener("click", () => {
  currentView = "grid";
  viewGrid.classList.add("active");
  viewList.classList.remove("active");
  fileGrid.classList.remove("list-view");
  renderAll();
});

viewList.addEventListener("click", () => {
  currentView = "list";
  viewList.classList.add("active");
  viewGrid.classList.remove("active");
  fileGrid.classList.add("list-view");
  renderAll();
});

// ─── Sort ─────────────────────────────────────
sortSelect.addEventListener("change", () => {
  currentSort = sortSelect.value;
  renderAll();
});

function sortFiles(list, mode) {
  return [...list].sort((a, b) => {
    if (mode === "date-desc") return new Date(b.date) - new Date(a.date);
    if (mode === "date-asc")  return new Date(a.date) - new Date(b.date);
    if (mode === "name-asc")  return a.name.localeCompare(b.name);
    if (mode === "name-desc") return b.name.localeCompare(a.name);
    if (mode === "size-desc") return (b.size || 0) - (a.size || 0);
    return 0;
  });
}

// ─── Search ───────────────────────────────────
searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim();
  renderAll();
});

// ─── Sidebar Nav ─────────────────────────────
document.querySelectorAll(".nav-item").forEach(item => {
  item.addEventListener("click", (e) => {
    e.preventDefault();
    document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
    item.classList.add("active");

    const view = item.dataset.view;
    currentFilter = view === "my-drive" ? null : view;
    document.getElementById("pageTitle").textContent = item.textContent.trim();
    document.getElementById("breadcrumb").innerHTML = `<span>${item.textContent.trim()}</span>`;
    renderAll();

    if (window.innerWidth < 820) sidebar.classList.remove("open");
  });
});

// ─── Mobile Menu Toggle ───────────────────────
menuToggle.addEventListener("click", () => sidebar.classList.toggle("open"));

document.addEventListener("click", (e) => {
  if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
    sidebar.classList.remove("open");
  }
});

// ─── Context Menu ─────────────────────────────
function openContextMenu(x, y, fileId, center = false) {
  contextTarget = fileId;
  contextMenu.classList.add("visible");

  if (center) {
    contextMenu.style.left = "50%";
    contextMenu.style.top = "50%";
    contextMenu.style.transform = "translate(-50%, -50%)";
  } else {
    contextMenu.style.transform = "";
    const cw = contextMenu.offsetWidth || 170;
    const ch = contextMenu.offsetHeight || 150;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    contextMenu.style.left = Math.min(x, vw - cw - 12) + "px";
    contextMenu.style.top  = Math.min(y, vh - ch - 12) + "px";
  }
}

document.addEventListener("click", (e) => {
  if (!contextMenu.contains(e.target)) {
    contextMenu.classList.remove("visible");
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    contextMenu.classList.remove("visible");
    renameModal.classList.remove("visible");
  }
});

// Context actions
document.getElementById("ctxDownload").addEventListener("click", () => {
  const f = findFile(contextTarget);
  if (!f) return;
  if (f.url) {
    const a = document.createElement("a");
    a.href = f.url;
    a.download = f.name;
    a.click();
  } else {
    window.open(API + "/download/" + f.key, "_blank");
  }
  contextMenu.classList.remove("visible");
  showToast("Download started", "info");
});

document.getElementById("ctxStar").addEventListener("click", () => {
  const f = findFile(contextTarget);
  if (!f) return;
  f.starred = !f.starred;
  saveFiles();
  renderAll();
  showToast(f.starred ? "Starred ⭐" : "Unstarred", "info");
  document.getElementById("ctxStar").querySelector("svg").style.fill = f.starred ? "gold" : "none";
  contextMenu.classList.remove("visible");
});

document.getElementById("ctxRename").addEventListener("click", () => {
  const f = findFile(contextTarget);
  if (!f) return;
  renameInput.value = f.name;
  renameModal.classList.add("visible");
  renameInput.focus();
  renameInput.select();
  contextMenu.classList.remove("visible");
});

document.getElementById("ctxDelete").addEventListener("click", () => {
  const f = findFile(contextTarget);
  if (!f) return;
  deleteFile(f);
  contextMenu.classList.remove("visible");
});

// ─── Delete ───────────────────────────────────
async function deleteFile(file) {
  try {
    await fetch(API + "/delete/" + file.key, { method: "DELETE" });
  } catch (_) { /* server may not be reachable */ }

  files = files.filter(f => f.id !== file.id);
  saveFiles();
  renderAll();
  updateStats();
  updateStorage();
  showToast(`"${file.name}" deleted`, "info");
}

// ─── Rename ───────────────────────────────────
renameConfirm.addEventListener("click", () => {
  const f = findFile(contextTarget);
  if (!f) return;
  const newName = renameInput.value.trim();
  if (!newName) return;
  f.name = newName;
  saveFiles();
  renderAll();
  renameModal.classList.remove("visible");
  showToast("Renamed successfully", "success");
});

renameCancel.addEventListener("click", () => renameModal.classList.remove("visible"));

renameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") renameConfirm.click();
});

// ─── Stats ────────────────────────────────────
function updateStats() {
  document.getElementById("countImages").textContent = files.filter(f => isType(f, "image")).length;
  document.getElementById("countDocs").textContent   = files.filter(f => isType(f, "document")).length;
  document.getElementById("countVideos").textContent = files.filter(f => isType(f, "video")).length;
  document.getElementById("countOther").textContent  = files.filter(f => isType(f, "other")).length;
}

function isType(file, type) {
  const t = file.type || "";
  const ext = getExt(file.name).toLowerCase();
  if (type === "image")    return t.startsWith("image/");
  if (type === "video")    return t.startsWith("video/");
  if (type === "document") return ["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","md","csv"].includes(ext);
  if (type === "other")    return !t.startsWith("image/") && !t.startsWith("video/") &&
                                  !["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","md","csv"].includes(ext);
  return false;
}

// Quick stats filter click
document.querySelectorAll(".stat-card").forEach(card => {
  card.addEventListener("click", () => {
    const type = card.dataset.type;
    // Toggle filter
    if (currentFilter === "type_" + type) {
      currentFilter = null;
    } else {
      currentFilter = "type_" + type;
    }
    renderAll();
  });
});

// Override renderAll to support type filters
const _originalRenderAll = renderAll;
// Patch filter logic is already inside renderAll via currentFilter

// ─── Storage Widget ───────────────────────────
function updateStorage() {
  const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
  const maxBytes   = 15 * 1024 * 1024 * 1024; // 15 GB
  const pct        = Math.min((totalBytes / maxBytes) * 100, 100);
  document.getElementById("storageFill").style.width = pct + "%";
  document.getElementById("storageUsed").textContent = formatSize(totalBytes) + " / 15 GB";
}

// ─── Helpers ──────────────────────────────────
function saveFiles() {
  localStorage.setItem("nv_files", JSON.stringify(files));
}

function findFile(id) { return files.find(f => f.id === id); }

function getExt(name) {
  return name.split(".").pop() || "";
}

function getFileIcon(name) {
  const ext = getExt(name).toLowerCase();
  const map = {
    pdf: "📄", doc: "📝", docx: "📝", txt: "📃", md: "📃",
    xls: "📊", xlsx: "📊", csv: "📊",
    ppt: "📑", pptx: "📑",
    jpg: "🖼", jpeg: "🖼", png: "🖼", gif: "🖼", webp: "🖼", svg: "🖼",
    mp4: "🎬", mov: "🎬", avi: "🎬", mkv: "🎬", webm: "🎬",
    mp3: "🎵", wav: "🎵", flac: "🎵", aac: "🎵",
    zip: "🗜", rar: "🗜", "7z": "🗜", tar: "🗜", gz: "🗜",
    js: "⚙️", ts: "⚙️", py: "🐍", html: "🌐", css: "🎨",
    json: "📋", xml: "📋",
    exe: "💾", dmg: "💾", pkg: "💾",
  };
  return map[ext] || "📁";
}

function getTypeColor(name) {
  const ext = getExt(name).toLowerCase();
  const t = {
    pdf: "#f76f6f", doc: "#4f8ef7", docx: "#4f8ef7", txt: "#7c8496",
    xls: "#3ecf8e", xlsx: "#3ecf8e", csv: "#3ecf8e",
    jpg: "#f7a84f", jpeg: "#f7a84f", png: "#f7a84f", gif: "#f7a84f",
    webp: "#f7a84f", svg: "#f7a84f",
    mp4: "#9b6fff", mov: "#9b6fff", avi: "#9b6fff",
    mp3: "#e86fff", wav: "#e86fff",
    zip: "#7c8496", rar: "#7c8496",
    js: "#f7cf4f", ts: "#4f8ef7", py: "#3ecf8e", html: "#f7a84f",
  };
  return t[ext] || "#7c8496";
}

function formatSize(bytes) {
  if (!bytes || bytes === 0) return "—";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 ** 3) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  return (bytes / (1024 ** 3)).toFixed(1) + " GB";
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return "Just now";
  if (diff < 3600000) return Math.floor(diff / 60000) + "m ago";
  if (diff < 86400000) return Math.floor(diff / 3600000) + "h ago";
  if (diff < 604800000) return Math.floor(diff / 86400000) + "d ago";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ─── Toast ────────────────────────────────────
function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = "toast " + type;
  toast.innerHTML = `<span class="toast-dot"></span>${message}`;
  document.getElementById("toastContainer").appendChild(toast);
  setTimeout(() => {
    toast.classList.add("fade-out");
    setTimeout(() => toast.remove(), 250);
  }, 3000);
}

// ─── Patch renderAll for type filters ──────────
// Override the render function to handle type_ prefix
(function patchRenderAll() {
  const original = window.renderAll;
  window.renderAll = function() {
    let list = [...files];

    if (currentFilter) {
      if (currentFilter === "starred") {
        list = list.filter(f => f.starred);
      } else if (currentFilter === "recent") {
        const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
        list = list.filter(f => new Date(f.date).getTime() > cutoff);
      } else if (currentFilter.startsWith("type_")) {
        const type = currentFilter.replace("type_", "");
        list = list.filter(f => isType(f, type));
      }
    }

    if (searchQuery) {
      list = list.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }

    list = sortFiles(list, currentSort);

    fileCountEl.textContent = `${list.length} file${list.length !== 1 ? "s" : ""}`;

    fileGrid.innerHTML = "";

    if (!list.length) {
      fileGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="52" height="52"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          </div>
          <p class="empty-title">No files here</p>
          <p class="empty-sub">${searchQuery ? "Try a different search term" : "Upload your first file to get started"}</p>
        </div>`;
      return;
    }

    list.forEach((file, idx) => {
      const card = buildFileCard(file, idx);
      fileGrid.appendChild(card);
    });
  };
})();

// Final initial render with patched function
window.renderAll();
