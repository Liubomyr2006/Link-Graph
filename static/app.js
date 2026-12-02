const cy = cytoscape({
  container: document.getElementById("cy"),
  elements: [],
  style: [
    {
      selector: "node",
      style: {
        label: "data(label)",
        "text-wrap": "ellipsis",
        "text-max-width": "100px",
        "text-valign": "bottom",
        "text-halign": "center",
        "text-margin-y": 7,
        "background-color": "#6978ff",
        width: 32,
        height: 32,
        color: "#edf2ff",
        "font-size": 11,
        "border-width": 1,
        "border-color": "#aab3ff"
      }
    },
    { selector: "node[type = 'email']", style: { "background-color": "#f59e0b" } },
    { selector: "node[type = 'domain']", style: { "background-color": "#10b981" } },
    { selector: "node[type = 'dns']", style: { "background-color": "#06b6d4" } },
    { selector: "node[type = 'repository']", style: { "background-color": "#ec4899" } },
    { selector: "node[type = 'link']", style: { "background-color": "#60a5fa", shape: "diamond" } },
    { selector: "node[type = 'file']", style: { "background-color": "#f97316", shape: "rectangle" } },
    { selector: "node[type = 'image']", style: { "background-color": "#a855f7", shape: "round-rectangle" } },
    { selector: "node[type = 'folder']", style: { "background-color": "#14b8a6", shape: "round-rectangle" } },
    { selector: "node.matched", style: { "border-width": 4, "border-color": "#f8fafc", "z-index": 10 } },
    { selector: "node.dimmed", style: { opacity: 0.18 } },
    { selector: "node.link-source", style: { "border-width": 6, "border-color": "#22c55e" } },
    { selector: "node.link-target", style: { "border-width": 6, "border-color": "#facc15" } },
    { selector: "node[status = 'verified']", style: { "border-width": 4, "border-color": "#22c55e" } },
    { selector: "node[status = 'suspicious']", style: { "border-width": 4, "border-color": "#ef4444" } },
    { selector: "node[status = 'resolved']", style: { "border-width": 4, "border-color": "#8b5cf6" } },
    { selector: "node[status = 'new']", style: { "border-width": 4, "border-color": "#facc15" } },
    { selector: "edge[relation = 'supports']", style: { "line-color": "#22c55e", "target-arrow-color": "#22c55e", "source-arrow-color": "#22c55e", width: 3 } },
    { selector: "edge[relation = 'contradicts']", style: { "line-color": "#ef4444", "target-arrow-color": "#ef4444", "source-arrow-color": "#ef4444", width: 3, "line-style": "dashed" } },
    { selector: "edge[relation = 'possible']", style: { "line-color": "#f59e0b", "target-arrow-color": "#f59e0b", "source-arrow-color": "#f59e0b", width: 3, "line-style": "dotted" } },
    { selector: "edge[relation = 'owns']", style: { "line-color": "#a855f7", "target-arrow-color": "#a855f7", "source-arrow-color": "#a855f7", width: 3 } },
    { selector: "edge[relation = 'related']", style: { "line-color": "#60a5fa", "target-arrow-color": "#60a5fa", "source-arrow-color": "#60a5fa", width: 2 } },
    { selector: "edge[bidirectional = 'true']", style: { "source-arrow-shape": "triangle" } },
    { selector: "edge.selected-edge", style: { width: 5, "line-style": "solid", "overlay-opacity": 0.18 } },
    {
      selector: "edge",
      style: {
        width: 2,
        "line-color": "#3d4657",
        "target-arrow-color": "#3d4657",
        "target-arrow-shape": "triangle",
        "curve-style": "bezier",
        label: "data(label)",
        "font-size": 9,
        "text-rotation": "autorotate",
        "text-background-opacity": 0.8,
        "text-background-color": "#090b10",
        color: "#aab3c3"
      }
    }
  ],
  layout: { name: "cose", animate: true }
});

const status = document.getElementById("status");
const details = document.getElementById("details");
let selectedNodeId = null;
let evidenceLoaded = false;
let projectNotes = {};
let activeCaseId = localStorage.getItem("link-graph-active-case") || null;
let selectedEdgeId = null;

function setStatus(text) {
  status.textContent = text;
}

const inspector = document.getElementById("inspector");
const inspectorTitle = document.getElementById("inspector-title");
const inspectorContent = document.getElementById("inspector-content");

function openInspector() {
  inspector.classList.add("open");
}

function closeInspector() {
  inspector.classList.remove("open");
}

document.getElementById("inspector-toggle").addEventListener("click", () => inspector.classList.toggle("open"));
document.getElementById("inspector-close").addEventListener("click", closeInspector);
document.getElementById("toolbar-fit").addEventListener("click", () => cy.fit(undefined, 50));
document.getElementById("toolbar-link").addEventListener("click", () => {
  if (!selectedNodeId) {
    setStatus(t("selectSource"));
    return;
  }
  enableLinkMode();
  openInspector();
});

function showNodeInspector(node) {
  const data = node.data();
  inspectorTitle.textContent = t("node");
  inspectorContent.innerHTML = `
    <div class="inspector-meta">
      <div class="inspector-meta-row"><strong>${escapeHtml(data.label)}</strong></div>
      <div class="inspector-meta-row">${escapeHtml(t("nodeType"))}: ${escapeHtml(data.type)}</div>
      <div class="inspector-meta-row">${escapeHtml(projectNotes[data.id] || t("nodeHint"))}</div>
    </div>
  `;
  openInspector();
}

function showEdgeInspector(edge) {
  selectedEdgeId = edge.id();
  cy.edges().removeClass("selected-edge");
  edge.addClass("selected-edge");
  inspectorTitle.textContent = t("editEdge");
  inspectorContent.innerHTML = `
    <div class="inspector-meta">
      <div class="inspector-meta-row">${escapeHtml(edge.source().data("label"))} → ${escapeHtml(edge.target().data("label"))}</div>
      <label>${escapeHtml(t("relationType"))}</label>
      <select id="inspector-edge-type">
        ${["related","supports","contradicts","possible","owns"].map(type => `<option value="${type}" ${edge.data("relation") === type ? "selected" : ""}>${escapeHtml(type)}</option>`).join("")}
      </select>
      <input id="inspector-edge-label" value="${escapeHtml(edge.data("label") || "")}" />
      <label class="inspector-check"><input id="inspector-edge-both" type="checkbox" ${edge.data("bidirectional") === "true" ? "checked" : ""} /> Двонапрямлена</label>
      <button id="inspector-edge-save" type="button">${escapeHtml(t("save"))}</button>
      <button id="inspector-edge-delete" class="menu-danger" type="button">${escapeHtml(t("deleteEdge"))}</button>
    </div>
  `;
  document.getElementById("inspector-edge-save").addEventListener("click", () => {
    snapshotGraph();
    edge.data("relation", document.getElementById("inspector-edge-type").value);
    edge.data("label", document.getElementById("inspector-edge-label").value.trim());
    edge.data("bidirectional", String(document.getElementById("inspector-edge-both").checked));
    scheduleAutosave();
    setStatus(t("projectSaved"));
  });
  document.getElementById("inspector-edge-delete").addEventListener("click", () => {
    snapshotGraph();
    edge.remove();
    selectedEdgeId = null;
    cy.edges().removeClass("selected-edge");
    inspectorContent.innerHTML = `<p class="muted">${escapeHtml(t("deleteEdge"))}</p>`;
    scheduleAutosave();
  });
  openInspector();
}

function runLayout(name = "cose") {
  cy.layout({ name, animate: true, padding: 50 }).run();
}

function renderGraph(graph) {
  cy.elements().remove();
  cy.add([
    ...graph.nodes.map(node => ({
      data: { id: node.id, label: node.label, type: node.type, ...node.data }
    })),
    ...graph.edges.map(edge => ({
      data: { id: edge.id, source: edge.source, target: edge.target, label: edge.label, relation: edge.relation || "related", bidirectional: String(edge.bidirectional || false) }
    }))
  ]);
  runLayout();
  setStatus(`${graph.nodes.length} вузлів`);
}

function mergeGraph(graph) {
  const existing = new Set(cy.nodes().map(item => item.id()));
  graph.nodes.forEach(node => {
    if (!existing.has(node.id)) {
      cy.add({ data: { id: node.id, label: node.label, type: node.type, ...node.data } });
    }
  });
  graph.edges.forEach(edge => {
    if (!cy.getElementById(edge.id).length) {
      cy.add({ data: { id: edge.id, source: edge.source, target: edge.target, label: edge.label, relation: edge.relation || "related", bidirectional: String(edge.bidirectional || false) } });
    }
  });
  setStatus(`${cy.nodes().length} вузлів`);
}

async function loadEvidence() {
  if (evidenceLoaded) return;
  try {
    const response = await fetch("/api/evidence");
    if (response.ok) mergeGraph(await response.json());
  } finally {
    evidenceLoaded = true;
  }
}

async function loadProject() {
  try {
    const response = await fetch("/api/project");
    if (!response.ok) return;
    const project = await response.json();
    projectNotes = project.notes || {};
    document.getElementById("active-case-title").textContent = project.name || caseId;
    if (project.nodes?.length) mergeGraph(project);
  } catch (error) {
    setStatus(error.message);
  }
}

async function search(query) {
  setStatus(t("searching"));
  const response = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query })
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || t("search"));
  }
  return response.json();
}

async function expandNode(data) {
  if (!["username", "domain"].includes(data.type)) {
    setStatus(t("expandUnsupported"));
    return;
  }
  setStatus(t("expanding"));
  try {
    const response = await fetch("/api/expand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ node_id: data.label, node_type: data.type })
    });
    if (!response.ok) throw new Error((await response.json()).detail);
    mergeGraph(await response.json());
    runLayout();
    setStatus(t("expanded"));
  } catch (error) {
    setStatus(error.message);
  }
}

document.getElementById("search-form").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    renderGraph(await search(document.getElementById("query").value.trim()));
  } catch (error) {
    setStatus(error.message);
  }
});

cy.on("tap", "node", async event => {
  const data = event.target.data();
  selectedNodeId = data.id;
  showNodeInspector(event.target);
  document.getElementById("node-note").value = projectNotes[data.id] || "";
  details.innerHTML =
    `<h2>${escapeHtml(t("node"))}</h2><strong>${escapeHtml(data.label)}</strong>` +
    `<br><small>${escapeHtml(data.type)}</small>`;

  if (/^https?:\/\//.test(data.label)) {
    details.innerHTML +=
      `<p><a href="${escapeHtml(data.label)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t("openSource"))}</a></p>`;
  }
  if (data.path) {
    details.innerHTML +=
      `<p><a href="${escapeHtml(data.path)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t("openEvidence"))}</a></p>`;
  }

  if (["username", "domain"].includes(data.type)) {
    await expandNode(data);
  }
  await refreshComments();
});

document.querySelectorAll("[data-layout]").forEach(button => {
  button.addEventListener("click", () => runLayout(button.dataset.layout));
});

document.getElementById("add-evidence").addEventListener("click", async () => {
  if (!selectedNodeId) {
    setStatus(t("selectNodeFirst"));
    return;
  }

  const link = document.getElementById("evidence-link").value.trim();
  const fileInput = document.getElementById("evidence-files");
  const folderInput = document.getElementById("evidence-folder");
  const hasFolder = folderInput.files.length > 0;
  const selectedFiles = hasFolder ? folderInput.files : fileInput.files;

  if (!link && selectedFiles.length === 0) {
    setStatus(t("addEvidenceHint"));
    return;
  }

  const form = new FormData();
  form.append("source_node_id", selectedNodeId);
  form.append("relation", document.getElementById("evidence-relation").value.trim() || t("evidenceRelation"));
  if (link) form.append("link", link);

  const relativePaths = [];
  if (hasFolder) {
    for (const file of selectedFiles) {
      relativePaths.push(file.webkitRelativePath || file.name);
    }
    form.append("folder_name", relativePaths[0]?.split("/")[0] || "folder");
  }
  for (const file of selectedFiles) {
    form.append("files", file);
  }
  form.append("relative_paths", JSON.stringify(relativePaths));

  setStatus(t("loading"));
  try {
    const response = await fetch("/api/evidence", { method: "POST", body: form });
    if (!response.ok) throw new Error((await response.json()).detail || t("uploadError"));
    evidenceLoaded = false;
    mergeGraph(await response.json());
    evidenceLoaded = true;
    document.getElementById("evidence-link").value = "";
    fileInput.value = "";
    folderInput.value = "";
    runLayout();
    setStatus(t("evidenceAdded"));
  } catch (error) {
    setStatus(error.message);
  }
});

document.getElementById("add-manual").addEventListener("click", async () => {
  const label = document.getElementById("manual-label").value.trim();
  if (!label) {
    setStatus(t("enterManualName"));
    return;
  }
  try {
    const response = await fetch("/api/nodes/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label,
        type: document.getElementById("manual-type").value,
        source_node_id: selectedNodeId,
        relation: document.getElementById("manual-relation").value.trim() || t("relationship")
      })
    });
    if (!response.ok) throw new Error((await response.json()).detail);
    mergeGraph(await response.json());
    document.getElementById("manual-label").value = "";
    runLayout();
    setStatus(t("manualAdded"));
  } catch (error) {
    setStatus(error.message);
  }
});

document.getElementById("save-note").addEventListener("click", async () => {
  if (!selectedNodeId) {
    setStatus(t("selectNodeFirst"));
    return;
  }
  const note = document.getElementById("node-note").value;
  try {
    const response = await fetch("/api/nodes/note", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ node_id: selectedNodeId, note })
    });
    if (!response.ok) throw new Error((await response.json()).detail);
    projectNotes[selectedNodeId] = note.trim();
    setStatus(t("noteSaved"));
  } catch (error) {
    setStatus(error.message);
  }
});

function graphJson() {
  return {
    nodes: cy.nodes().map(node => ({
      id: node.id(),
      label: node.data("label"),
      type: node.data("type"),
      data: Object.fromEntries(Object.entries(node.data()).filter(([key]) => !["id", "label", "type"].includes(key)))
    })),
    edges: cy.edges().map(edge => ({
      id: edge.id(),
      source: edge.source().id(),
      target: edge.target().id(),
      label: edge.data("label"),
      relation: edge.data("relation") || "related",
      bidirectional: edge.data("bidirectional") === "true"
    })),
    notes: projectNotes
  };
}

document.getElementById("save-project").addEventListener("click", async () => {
  try {
    const response = await fetch("/api/project", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(graphJson())
    });
    if (!response.ok) throw new Error(t("projectSaveError"));
    setStatus(t("projectSaved"));
  } catch (error) {
    setStatus(error.message);
  }
});

document.getElementById("load-project").addEventListener("click", async () => {
  cy.elements().remove();
  await loadProject();
  if (cy.nodes().length) runLayout();
  setStatus(t("projectLoaded"));
});

let autosaveTimer = null;

async function saveProjectSilently() {
  if (!document.getElementById("autosave").checked) return;
  await fetch("/api/project", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(graphJson())
  });
  if (activeCaseId) {
    await fetch(`/api/cases/${encodeURIComponent(activeCaseId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(graphJson())
    });
  }
  setStatus(t("autosaved"));
}

function scheduleAutosave() {
  if (!document.getElementById("autosave").checked) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(saveProjectSilently, 3000);
  setStatus(t("autosavePending"));
}

document.getElementById("save-case").addEventListener("click", async () => {
  const name = document.getElementById("case-name").value.trim();
  if (!name) {
    setStatus(t("enterCaseName"));
    return;
  }
  try {
    const response = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, graph: graphJson() })
    });
    if (!response.ok) throw new Error((await response.json()).detail);
    const saved = await response.json();
    activeCaseId = saved.id;
    localStorage.setItem("link-graph-active-case", activeCaseId);
    document.getElementById("active-case-title").textContent = saved.name || name;
    await refreshCases();
    setStatus(t("caseSaved"));
  } catch (error) {
    setStatus(error.message);
  }
});

async function refreshCases() {
  const response = await fetch("/api/cases");
  if (!response.ok) return;
  const cases = await response.json();
  const list = document.getElementById("cases-list");
  const tabs = document.getElementById("case-tabs");
  list.replaceChildren();
  tabs.replaceChildren();
  cases.forEach(caseItem => {
    const row = document.createElement("div");
    row.className = "case-row";
    const open = document.createElement("button");
    open.type = "button";
    open.textContent = `${caseItem.name} (${caseItem.node_count})`;
    open.addEventListener("click", () => openCase(caseItem.id));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "case-delete";
    remove.textContent = "×";
    remove.addEventListener("click", () => deleteCase(caseItem.id));
    row.append(open, remove);
    list.append(row);

    const tab = document.createElement("div");
    tab.className = `case-tab${caseItem.id === activeCaseId ? " active" : ""}`;
    const tabOpen = document.createElement("button");
    tabOpen.type = "button";
    tabOpen.className = "case-tab-open";
    tabOpen.textContent = caseItem.name;
    tabOpen.addEventListener("click", () => openCase(caseItem.id));
    const tabClose = document.createElement("button");
    tabClose.type = "button";
    tabClose.className = "case-tab-close";
    tabClose.textContent = "×";
    tabClose.title = t("delete");
    tabClose.addEventListener("click", () => deleteCase(caseItem.id));
    tab.append(tabOpen, tabClose);
    tabs.append(tab);
  });
}

async function searchCases(query) {
  const response = await fetch(`/api/case-search?q=${encodeURIComponent(query)}&limit=20`);
  if (!response.ok) return;
  const cases = await response.json();
  const container = document.getElementById("case-search-results");
  container.replaceChildren();
  cases.forEach(caseItem => {
    const open = document.createElement("button");
    open.type = "button";
    open.textContent = `${caseItem.name} (${caseItem.node_count})`;
    open.addEventListener("click", () => openCase(caseItem.id));
    container.append(open);
  });
}

document.getElementById("case-search").addEventListener("input", event => {
  searchCases(event.target.value.trim());
});

async function refreshComments() {
  if (!activeCaseId) {
    document.getElementById("comments-list").textContent = "";
    return;
  }
  const params = new URLSearchParams({ case_id: activeCaseId });
  if (selectedNodeId) params.set("node_id", selectedNodeId);
  const response = await fetch(`/api/comments?${params}`);
  if (!response.ok) return;
  const comments = await response.json();
  const container = document.getElementById("comments-list");
  container.replaceChildren();
  comments.forEach(comment => {
    const item = document.createElement("div");
    item.className = "timeline-item";
    item.textContent = comment.text;
    container.append(item);
  });
  if (!comments.length) container.textContent = "Немає коментарів";
}

document.getElementById("add-comment").addEventListener("click", async () => {
  const text = document.getElementById("graph-comment").value.trim();
  if (!activeCaseId) {
    setStatus("Спочатку вибери справу");
    return;
  }
  if (!text) return;
  const response = await fetch("/api/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ case_id: activeCaseId, node_id: selectedNodeId, text })
  });
  if (!response.ok) {
    setStatus((await response.json()).detail || "Не вдалося додати коментар");
    return;
  }
  document.getElementById("graph-comment").value = "";
  await refreshComments();
  setStatus("Коментар додано");
});

document.getElementById("export-case").addEventListener("click", () => {
  if (!activeCaseId) {
    setStatus("Спочатку вибери справу");
    return;
  }
  window.open(`/api/cases/${encodeURIComponent(activeCaseId)}/export`, "_blank");
});

async function openCase(caseId) {
  try {
    const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}`);
    if (!response.ok) throw new Error((await response.json()).detail);
    const project = await response.json();
    cy.elements().remove();
    activeCaseId = caseId;
    localStorage.setItem("link-graph-active-case", caseId);
    projectNotes = project.notes || {};
    mergeGraph(project);
    document.getElementById("case-name").value = project.name || "";
    runLayout();
    await refreshComments();
    setStatus(`Відкрито: ${project.name || caseId}`);
  } catch (error) {
    setStatus(error.message);
  }
}

async function deleteCase(caseId) {
  if (!window.confirm(t("deleteConfirm"))) return;
  await fetch(`/api/cases/${encodeURIComponent(caseId)}`, { method: "DELETE" });
  if (activeCaseId === caseId) {
    activeCaseId = null;
    localStorage.removeItem("link-graph-active-case");
  }
  await refreshCases();
  setStatus(t("caseDeleted"));
}

document.getElementById("import-project").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  const form = new FormData();
  form.append("file", file);
  try {
    const response = await fetch("/api/project/import", { method: "POST", body: form });
    if (!response.ok) throw new Error((await response.json()).detail);
    cy.elements().remove();
    await loadProject();
    runLayout();
    setStatus(t("projectImported"));
  } catch (error) {
    setStatus(error.message);
  } finally {
    event.target.value = "";
  }
});

document.getElementById("new-case-window").addEventListener("click", async () => {
  const name = window.prompt(t("caseName"));
  if (!name?.trim()) return;
  try {
    const response = await fetch("/api/cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        graph: { nodes: [], edges: [], notes: {} }
      })
    });
    if (!response.ok) throw new Error((await response.json()).detail);
    const saved = await response.json();
    cy.elements().remove();
    projectNotes = {};
    activeCaseId = saved.id;
    localStorage.setItem("link-graph-active-case", activeCaseId);
    document.getElementById("case-name").value = name.trim();
    await refreshCases();
    setStatus(t("caseSaved"));
  } catch (error) {
    setStatus(error.message);
  }
});

document.getElementById("export-json").addEventListener("click", () => {
  downloadBlob(
    new Blob([JSON.stringify(graphJson(), null, 2)], { type: "application/json" }),
    "link-graph.json"
  );
});

document.getElementById("export-png").addEventListener("click", () => {
  const png = cy.png({ full: true, scale: 2, bg: "#090b10" });
  const link = document.createElement("a");
  link.href = png;
  link.download = "link-graph.png";
  link.click();
});

document.getElementById("zoom-in").addEventListener("click", () => {
  cy.zoom(cy.zoom() * 1.25);
});

document.getElementById("zoom-out").addEventListener("click", () => {
  cy.zoom(cy.zoom() / 1.25);
});

document.getElementById("zoom-fit").addEventListener("click", () => {
  cy.fit(undefined, 50);
});

document.getElementById("delete-selected").addEventListener("click", () => {
  if (!selectedNodeId) {
    setStatus(t("selectSource"));
    return;
  }
  const node = cy.getElementById(selectedNodeId);
  if (!node.length) {
    setStatus(t("nodeAlreadyDeleted"));
    return;
  }
  node.connectedEdges().remove();
  node.remove();
  delete projectNotes[selectedNodeId];
  selectedNodeId = null;
  document.getElementById("node-note").value = "";
  details.innerHTML = `<h2>${escapeHtml(t("node"))}</h2><p>${escapeHtml(t("nodeHint"))}</p>`;
  setStatus(t("nodeDeleted"));
});

function applyNodeFilter() {
  const text = document.getElementById("node-filter").value.trim().toLowerCase();
  const type = document.getElementById("type-filter").value;
  cy.nodes().removeClass("matched dimmed");

  cy.nodes().forEach(node => {
    const labelMatches = !text || String(node.data("label")).toLowerCase().includes(text);
    const typeMatches = !type || node.data("type") === type;
    if (text || type) {
      node.addClass(labelMatches && typeMatches ? "matched" : "dimmed");
    }
  });

  if (text) {
    const match = cy.nodes(".matched").first();
    if (match?.length) {
      cy.animate({ fit: { eles: cy.nodes(".matched"), padding: 160 }, duration: 300 });
    }
  }
  setStatus(text || type ? t("filterApplied") : t("filterReset"));
}

document.getElementById("node-filter").addEventListener("input", applyNodeFilter);
document.getElementById("type-filter").addEventListener("change", applyNodeFilter);

document.getElementById("clear-filter").addEventListener("click", () => {
  document.getElementById("node-filter").value = "";
  document.getElementById("type-filter").value = "";
  applyNodeFilter();
  cy.fit(undefined, 50);
});

document.addEventListener("keydown", event => {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (event.key === "+" || event.key === "=") cy.zoom(cy.zoom() * 1.25);
  if (event.key === "-") cy.zoom(cy.zoom() / 1.25);
  if (event.key.toLowerCase() === "f") cy.fit(undefined, 50);
  if ((event.key === "Delete" || event.key === "Backspace") && selectedNodeId) {
    document.getElementById("delete-selected").click();
  }
  if ((event.key === "Delete" || event.key === "Backspace") && selectedEdgeId) {
    const edge = cy.getElementById(selectedEdgeId);
    if (edge.length) {
      snapshotGraph();
      edge.remove();
      selectedEdgeId = null;
      scheduleAutosave();
      setStatus(t("deleteEdge"));
    }
  }
});

cy.on("dbltap", "node", event => {
  const neighborhood = event.target.closedNeighborhood();
  cy.animate({ fit: { eles: neighborhood, padding: 120 }, duration: 350 });
});

cy.on("add remove", scheduleAutosave);

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

const contextMenu = document.getElementById("context-menu");

function hideContextMenu() {
  contextMenu.classList.remove("open");
  contextMenu.replaceChildren();
}

function showContextMenu(x, y, items) {
  contextMenu.replaceChildren();
  items.forEach(item => {
    if (item.separator) {
      const separator = document.createElement("div");
      separator.className = "menu-separator";
      contextMenu.append(separator);
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.label;
    if (item.danger) button.className = "menu-danger";
    button.addEventListener("click", () => {
      hideContextMenu();
      item.action();
    });
    contextMenu.append(button);
  });
  contextMenu.style.left = `${Math.min(x, window.innerWidth - 230)}px`;
  contextMenu.style.top = `${Math.min(y, window.innerHeight - 330)}px`;
  contextMenu.classList.add("open");
}

async function addManualNodeFromMenu(type) {
  const label = window.prompt(t("promptNodeName"));
  if (!label?.trim()) return;
  try {
    const response = await fetch("/api/nodes/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: label.trim(),
        type,
        source_node_id: selectedNodeId,
        relation: "зв'язок"
      })
    });
    if (!response.ok) throw new Error((await response.json()).detail);
    mergeGraph(await response.json());
    runLayout();
    setStatus(t("nodeAdded"));
  } catch (error) {
    setStatus(error.message);
  }
}

async function addLinkEvidenceFromMenu() {
  if (!selectedNodeId) return;
  const link = window.prompt(t("promptEvidenceLink"));
  if (!link?.trim()) return;
  const form = new FormData();
  form.append("source_node_id", selectedNodeId);
  form.append("relation", t("evidenceRelation"));
  form.append("link", link.trim());
  try {
    const response = await fetch("/api/evidence", { method: "POST", body: form });
    if (!response.ok) throw new Error((await response.json()).detail);
    evidenceLoaded = false;
    mergeGraph(await response.json());
    evidenceLoaded = true;
    runLayout();
    setStatus(t("evidenceLinkAdded"));
  } catch (error) {
    setStatus(error.message);
  }
}

function nodeContextItems(node) {
  const data = node.data();
  return [
    { label: t("expandNode"), action: () => expandNode(data) },
    { label: t("dragLink"), action: enableLinkMode },
    { label: t("addGeneral"), action: () => addManualNodeFromMenu("input") },
    { label: t("addUsername"), action: () => addManualNodeFromMenu("username") },
    { label: t("addEmail"), action: () => addManualNodeFromMenu("email") },
    { label: t("addDomain"), action: () => addManualNodeFromMenu("domain") },
    { label: t("addProfile"), action: () => addManualNodeFromMenu("profile") },
    { separator: true },
    { label: t("addEvidenceLink"), action: addLinkEvidenceFromMenu },
    { label: t("addEvidenceFiles"), action: () => document.getElementById("evidence-files").click() },
    { label: t("addEvidenceFolder"), action: () => document.getElementById("evidence-folder").click() },
    { separator: true },
    { label: t("editNote"), action: () => document.getElementById("node-note").focus() },
    { label: t("copyValue"), action: () => navigator.clipboard?.writeText(data.label) },
    { label: t("focusLinks"), action: () => cy.animate({ fit: { eles: node.closedNeighborhood(), padding: 120 }, duration: 350 }) },
    { label: t("fitGraph"), action: () => cy.fit(undefined, 50) },
    { separator: true },
    { label: t("save"), action: () => document.getElementById("save-project").click() },
    { label: t("exportPng"), action: () => document.getElementById("export-png").click() },
    { label: t("delete"), danger: true, action: () => document.getElementById("delete-selected").click() }
  ];
}

cy.on("cxttap", "node", event => {
  event.originalEvent.preventDefault();
  const node = event.target;
  const data = node.data();
  selectedNodeId = data.id;
  document.getElementById("node-note").value = projectNotes[data.id] || "";
  showContextMenu(event.originalEvent.clientX, event.originalEvent.clientY, nodeContextItems(node));
});

cy.on("cxttap", event => {
  if (event.target === cy) {
    event.originalEvent.preventDefault();
    selectedNodeId = null;
    document.getElementById("node-note").value = "";
    showContextMenu(event.originalEvent.clientX, event.originalEvent.clientY, [
      { label: t("addGeneral"), action: () => addManualNodeFromMenu("input") },
      { label: t("addUsername"), action: () => addManualNodeFromMenu("username") },
      { label: t("addEmail"), action: () => addManualNodeFromMenu("email") },
      { label: t("addDomain"), action: () => addManualNodeFromMenu("domain") },
      { separator: true },
      { label: t("clusterLayout"), action: () => cy.layout({ name: "cose", animate: true }).run() },
      { label: t("hierarchyLayout"), action: () => cy.layout({ name: "breadthfirst", animate: true }).run() },
      { label: t("fitGraph"), action: () => cy.fit(undefined, 50) },
      { separator: true },
      { label: t("save"), action: () => document.getElementById("save-project").click() },
      { label: t("exportPng"), action: () => document.getElementById("export-png").click() }
    ]);
  }
});

document.addEventListener("contextmenu", event => {
  if (!event.target.closest("#cy")) return;
  event.preventDefault();
});
document.addEventListener("click", event => {
  if (!event.target.closest("#context-menu")) hideContextMenu();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") hideContextMenu();
});

document.getElementById("evidence-files").addEventListener("change", event => {
  if (event.target.files.length && selectedNodeId) {
    document.getElementById("add-evidence").click();
  }
});

document.getElementById("evidence-folder").addEventListener("change", event => {
  if (event.target.files.length && selectedNodeId) {
    document.getElementById("add-evidence").click();
  }
});

let undoStack = [];
let redoStack = [];
let linkDragSource = null;
let linkModeActive = false;

function snapshotGraph() {
  const snapshot = JSON.stringify(graphJson());
  if (undoStack[undoStack.length - 1] !== snapshot) {
    undoStack.push(snapshot);
    if (undoStack.length > 50) undoStack.shift();
  }
  redoStack = [];
}

function restoreSnapshot(snapshot) {
  const state = JSON.parse(snapshot);
  cy.elements().remove();
  projectNotes = state.notes || {};
  cy.add([
    ...state.nodes.map(node => ({ data: { id: node.id, label: node.label, type: node.type, ...node.data } })),
    ...state.edges.map(edge => ({ data: { id: edge.id, source: edge.source, target: edge.target, label: edge.label, relation: edge.relation || "related", bidirectional: String(edge.bidirectional || false) } }))
  ]);
  cy.nodes().forEach(node => {
    if (projectNotes[node.id()]?.tag) node.data("tag", projectNotes[node.id()].tag);
  });
  runLayout();
}

cy.on("add remove", () => snapshotGraph());

document.getElementById("save-node-tag").addEventListener("click", () => {
  if (!selectedNodeId) {
    setStatus(t("selectSource"));
    return;
  }
  const node = cy.getElementById(selectedNodeId);
  const tag = document.getElementById("node-tag").value.trim();
  const statusValue = document.getElementById("node-status").value;
  node.data("tag", tag);
  node.data("status", statusValue);
  projectNotes[selectedNodeId] = typeof projectNotes[selectedNodeId] === "string"
    ? projectNotes[selectedNodeId]
    : "";
  snapshotGraph();
  scheduleAutosave();
  setStatus(tag ? `${t("tagApplied")} ${tag}` : t("statusApplied"));
});

document.getElementById("load-link-meta").addEventListener("click", async () => {
  const url = document.getElementById("link-meta-url").value.trim();
  if (!url) return;
  const result = document.getElementById("link-meta-result");
  result.textContent = t("loading");
  try {
    const response = await fetch("/api/link-meta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail);
    result.innerHTML =
      `<strong>${escapeHtml(data.title)}</strong><br>` +
      `${escapeHtml(data.description || t("noDescription"))}<br>` +
      `<a href="${escapeHtml(data.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(data.url)}</a>`;
  } catch (error) {
    result.textContent = error.message;
  }
});

cy.on("cxttap", "edge", event => {
  event.originalEvent.preventEvent?.();
  event.originalEvent.preventDefault();
  const edge = event.target;
  showEdgeInspector(edge);
  showContextMenu(event.originalEvent.clientX, event.originalEvent.clientY, [
    {
      label: t("editEdge"),
      action: () => {
        const label = window.prompt(t("edgePrompt"), edge.data("label") || "");
        if (label !== null) {
          snapshotGraph();
          edge.data("label", label.trim());
          scheduleAutosave();
        }
      }
    },
    {
      label: t("deleteEdge"),
      danger: true,
      action: () => {
        snapshotGraph();
        edge.remove();
        scheduleAutosave();
      }
    }
  ]);
});

cy.on("tapstart", "node", event => {
  if (linkDragSource) return;
});

cy.on("tap", "node", event => {
  if (!linkDragSource) return;
  const target = event.target;
  if (target.id() !== linkDragSource.id()) {
    createLink(linkDragSource.id(), target.id());
  }
  linkDragSource = null;
  linkModeActive = false;
});

function enableLinkMode() {
  if (!selectedNodeId) {
    setStatus(t("sourceFirst"));
    return;
  }
  linkModeActive = true;
  linkDragSource = cy.getElementById(selectedNodeId);
  setStatus(t("chooseTarget"));
}

function createLink(sourceId, targetId) {
  const relation = document.getElementById("edge-type").value;
  const labelInput = document.getElementById("edge-label");
  const label = labelInput.value.trim() || t("relationship");
  const bidirectional = document.getElementById("edge-bidirectional").checked;
  const edgeId = `${sourceId}-${targetId}-${relation}-${bidirectional ? "both" : "one"}`;
  if (cy.getElementById(edgeId).length) return;
  snapshotGraph();
  cy.add({
    data: {
      id: edgeId,
      source: sourceId,
      target: targetId,
      label,
      relation,
      bidirectional: String(bidirectional)
    }
  });
  scheduleAutosave();
  setStatus(t("linkCreated"));
}

document.getElementById("link-mode").addEventListener("click", () => {
  if (!selectedNodeId) {
    setStatus(t("selectSource"));
    return;
  }
  enableLinkMode();
});

cy.on("mousedown", "node", event => {
  if (!linkModeActive) return;
  if (linkDragSource) return;
  linkDragSource = event.target;
  event.target.addClass("link-source");
});

cy.on("mouseover", "node", event => {
  if (!linkDragSource) return;
  if (event.target.id() !== linkDragSource.id()) {
    event.target.addClass("link-target");
  }
});

cy.on("mouseout", "node", event => {
  event.target.removeClass("link-target");
});

cy.on("mouseup", "node", event => {
  if (!linkDragSource) return;
  const target = event.target;
  linkDragSource.removeClass("link-source");
  cy.nodes().removeClass("link-target");
  if (target.id() !== linkDragSource.id()) {
    createLink(linkDragSource.id(), target.id());
  }
  linkDragSource = null;
  linkModeActive = false;
  linkModeActive = false;
});

cy.on("tap", "edge", event => {
  selectedEdgeId = event.target.id();
  showEdgeInspector(event.target);
});

cy.on("tap", event => {
  if (event.target === cy) selectedEdgeId = null;
});

document.addEventListener("keydown", event => {
  if (event.ctrlKey && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (undoStack.length > 1) {
      redoStack.push(undoStack.pop());
      restoreSnapshot(undoStack[undoStack.length - 1]);
      setStatus(t("changeUndone"));
    }
  }
  if (event.ctrlKey && event.key.toLowerCase() === "y") {
    event.preventDefault();
    if (redoStack.length) {
      const snapshot = redoStack.pop();
      undoStack.push(snapshot);
      restoreSnapshot(snapshot);
      setStatus(t("changeRedone"));
    }
  }
});

function refreshTimeline() {
  const list = document.getElementById("timeline-list");
  list.replaceChildren();
  const nodes = cy.nodes();
  nodes.forEach(node => {
    const item = document.createElement("div");
    item.className = "timeline-item";
    item.textContent = `${node.data("type")} · ${node.data("label")}`;
    list.append(item);
  });
  if (!nodes.length) {
    list.textContent = t("noEvents");
  }
}

cy.on("add remove", refreshTimeline);

document.getElementById("theme-select").addEventListener("change", event => {
  applyTheme(event.target.value);
});

function applyTheme(theme) {
  const light = theme === "light";
  document.body.classList.toggle("theme-light", light);
  document.documentElement.style.colorScheme = light ? "light" : "dark";
  localStorage.setItem("link-graph-theme", theme);

  cy.style()
    .selector("node")
    .style({
      color: light ? "#172033" : "#edf2ff",
      "text-background-opacity": light ? 0.9 : 0,
      "text-background-color": light ? "#eef2f7" : "#090b10"
    })
    .selector("edge")
    .style({
      "line-color": light ? "#7c8799" : "#3d4657",
      "target-arrow-color": light ? "#7c8799" : "#3d4657",
      "text-background-color": light ? "#eef2f7" : "#090b10",
      color: light ? "#465267" : "#aab3c3"
    })
    .update();
}

const savedTheme = localStorage.getItem("link-graph-theme");
if (savedTheme === "light") {
  document.getElementById("theme-select").value = "light";
  document.body.classList.add("theme-light");
  applyTheme("light");
}

loadEvidence();
loadProject();
refreshCases();
if (activeCaseId) openCase(activeCaseId);

function applyInterfaceLanguage(lang) {
  applyLanguage(lang);
  const statusSelect = document.getElementById("node-status");
  if (statusSelect) {
    const statusKeys = ["noStatus", "newStatus", "verified", "suspicious", "resolved"];
    [...statusSelect.options].forEach((option, index) => option.textContent = t(statusKeys[index]));
  }
  const typeFilter = document.getElementById("type-filter");
  if (typeFilter) {
    const keys = ["allTypes", "usernames", "emails", "domains", "dns", "profiles", "repositories", "links", "images", "files", "folders"];
    [...typeFilter.options].forEach((option, index) => option.textContent = t(keys[index]));
  }
  const manualType = document.getElementById("manual-type");
  if (manualType) {
    const keys = ["general", "username", "emails", "domain", "profile", "links"];
    [...manualType.options].forEach((option, index) => option.textContent = t(keys[index]));
  }
  const languageSelect = document.getElementById("language-select");
  if (languageSelect) languageSelect.value = lang;
  refreshTimeline();
}

document.getElementById("language-select").addEventListener("change", event => {
  applyInterfaceLanguage(event.target.value);
});

applyInterfaceLanguage(localStorage.getItem("link-graph-language") || "uk");
