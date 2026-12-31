import { definition, kindName, edgeCaption, properties, typeOptions } from "./entities.js";
import { t, languages, actionName } from "../i18n.js";
import { icon, btn, esc, options, date } from "./ui.js";
import { types } from "./graph.js";
import { analyze } from "./analysis.js";

export const settings = () =>
  `<select id="lang" aria-label="${t("language")}">${options(Object.entries(languages), document.documentElement.lang)}</select>${btn("theme", document.body.classList.contains("light") ? "moon" : "sun")}`;
const metric = (glyph, key, count) =>
  `<div class="metric">${icon(glyph)}<div><span>${t(key)}</span><strong>${count}</strong></div></div>`;
export function dashboard(items) {
  const sum = (k) => items.reduce((v, n) => v + n[k], 0);
  const art = `<svg viewBox="0 0 490 230" id="network" fill="none" aria-hidden="true">
 <g stroke="#8781f3" opacity=".52" stroke-width="1.25">
 <path d="M47 176 129 125 86 43 244 60 290 132 129 125 180 201 290 132 395 181 425 79 349 30 290 132 425 79 473 134M129 125 244 60 349 30M180 201 395 181M425 79 489 30M47 176 180 201"/>
 </g>
 ${[
   [129, 125, 18, "user"],
   [86, 43, 5],
   [244, 60, 10],
   [290, 132, 27, "waypoints"],
   [395, 181, 9],
   [425, 79, 18, "file-text"],
   [349, 30, 6],
   [180, 201, 6],
   [47, 176, 4],
   [473, 134, 4],
 ]
   .map(
     ([x, y, r, k], i) =>
       `<g transform="translate(${x} ${y})"><circle r="${r + 6}" fill="#9d90ff20"/><circle r="${r}" fill="${i % 3 === 0 ? "#7160ef" : "#5cc7bd"}" stroke="#cbc7ff" stroke-width="1.4"/>${k ? `<g transform="translate(-9 -9)">${icon(k, "white")}</g>` : ""}</g>`,
   )
   .join("")}</svg>`;
  return `<div class="wrap"><div class="hero"><div><div class="eyebrow">${icon("hard-drive")} ${t("local")}</div><h1>${t("workspace")}</h1>
 <div class="row">${btn("new", "plus", "new", "primary")}${btn("import", "upload", "import")}</div></div>${art}</div>
 <div class="metrics">${metric("folders", "cases", items.length)}${metric("circle-dot", "nodes", sum("nodes"))}${metric("git-fork", "edges", sum("edges"))}${metric("paperclip", "files", sum("files"))}</div>
 <div class="row recent"><h2>${t("recent")}</h2><span class="grow"></span><input id="findCase" placeholder="${t("findCase")}"></div>
 <div id="cards">${cards(items)}</div><footer>${btn("example", "circle-play", "example", "quiet")}${btn("backup", "database", "backup", "quiet")}</footer></div>`;
}
export function cards(items) {
  return (
    items
      .map(
        (c) =>
          `<article><button class="open" data-action="open" data-value="${c.id}"><span class="folder">${icon(c.protected ? "lock-keyhole" : "folder")}</span><span class="title">${esc(c.protected ? t("protectedCase") + " · " + c.id.slice(0, 8) : c.name)}</span><span class="summary">${esc(c.description) || date(c.updated)}</span><span class="numbers">${icon("circle-dot")} ${c.nodes} ${icon("git-fork")} ${c.edges} ${icon("paperclip")} ${c.files}</span><small>${date(c.updated)} ${icon("arrow-up-right")}</small></button>${c.protected ? "" : btn("deleteCase", "trash", "", "quiet", c.id)}</article>`,
      )
      .join("") || `<div class="blank">${icon("folder-open")} ${t("empty")}</div>`
  );
}
export function left(view) {
  const doc = view.document;
  return `<div class="pad"><div class="row"><h2>${esc(doc.name)}</h2>${btn("metadata", "pencil", "", "quiet")}</div>
 <select id="switch" aria-label="${t("cases")}"></select>
 <form id="lookup" class="row"><input id="query" title="${t("invalidQuery")}" placeholder="${t("query")}" required minlength="2" maxlength="300">${btn("search", "search")}</form>
 <div class="row">${btn("add", "plus", "add", "primary")}${btn("link", "link", "link")}</div>
 <div class="row check"><input id="auto" type="checkbox" ${localStorage.auto !== "off" ? "checked" : ""}><label for="auto">${t("auto")}</label></div>
 <div class="tabs">${btn("list", "layers", "nodes", "quiet")}${btn("files", "paperclip", "files", "quiet")}</div>
 <input id="filter" placeholder="${t("filter")}"><select id="type">${options([["", t("all")]]) + typeOptions(doc, types, "node")}</select></div>
 <div id="items"></div><div class="pad">${btn("attach", "upload", "attach")}</div>`;
}
export function bar() {
  return `${btn("left", "panel-left")}${btn("undo", "undo-2")}${btn("redo", "redo-2")}<select id="layout" aria-label="${t("layout")}">${options(
    [
      ["", "layout"],
      ["cose", "cluster"],
      ["breadthfirst", "tree"],
      ["circle", "circle"],
      ["grid", "grid"],
      ["group", "group"],
    ].map(([v, k]) => [v, t(k)]),
  )}</select>${btn("group", "layers")}${btn("right", "panel-right")}${btn("full", "maximize")}`;
}
export function panel(doc, tab, selection, view) {
  const tabs = `<div class="tabs">${["inspect", "analysis", "timeline", "comments"].map((k, i) => btn(k, ["settings-2", "chart-column", "clock", "message-square"][i], "", k === tab ? "active" : "quiet")).join("")}</div>
 <h3>${t(tab)}</h3>`;
  const n = doc.nodes.find((n) => selection.includes(n.id)),
    e = doc.edges.find((e) => selection.includes(e.id));
  if (tab === "timeline")
    return (
      tabs +
      view.timeline
        .map(
          (h) =>
            `<div class="record"><b>v${h.rev} · ${esc(actionName(h.action))}</b><small>${date(h.at)}</small>${h.rev !== view.rev ? btn("restore", "rotate-ccw", "restore", "quiet", h.rev) : ""}</div>`,
        )
        .join("")
    );
  if (tab === "comments")
    return (
      tabs +
      `<form id="comment"><small>${esc(n?.label || doc.name)}</small><textarea name="text" required maxlength="5000"></textarea><button>${t("send")}</button></form>` +
      [...doc.comments]
        .reverse()
        .map(
          (c) =>
            `<div class="record"><b>${esc(c.label || doc.name)}</b><p>${esc(c.text)}</p><small>${date(c.created)}</small></div>`,
        )
        .join("")
    );
  if (tab === "analysis") {
    const a = analyze(doc),
      nodes = doc.nodes.map((n) => [n.id, n.label]),
      labels = new Map(nodes);
    const row = ([id, degree]) =>
      `<button class="entry" data-action="focus" data-value="${esc(id)}"><span>${esc(labels.get(id))}</span><b>${degree}</b></button>`;
    return (
      tabs +
      `<div class="row">${doc.nodes.length} ${t("nodes")} · ${doc.edges.length} ${t("edges")}</div>
 ${btn("insights", "chart-column", "advanced", "primary")}<p>${t("undirected")}</p>
 <select id="from">${options(nodes, selection[0])}</select><select id="to">${options(nodes, selection[1] || nodes[1]?.[0])}</select>
 ${btn("path", "waypoints", "path")}${btn("common", "git-fork", "common")}<div id="result"></div>
 <h3>${t("degree")}</h3>${a.rank.slice(0, 6).map(row).join("")}
 <h3>${t("duplicates")} · ${a.duplicates.length}</h3>${a.duplicates.map((v) => row([v[0], v.length])).join("")}
 ${btn("components", "layers", "components")}<small>${a.components.length} ${t("groups")}</small>${btn("compare", "git-compare-arrows", "compare")}`
    );
  }
  if (selection.length > 1)
    return (
      tabs +
      `<strong>${t("selected")}: ${selection.length}</strong>${btn("link", "link", "link")}${btn("group", "layers", "group")}${btn("attach", "paperclip", "attach")}${btn("remove", "trash", "remove", "danger")}`
    );
  if (e)
    return (
      tabs +
      `<h2>${esc(edgeCaption(doc, e))}</h2>${definition(doc, e.relation) ? `<span style="color:${definition(doc, e.relation).color}">${icon(definition(doc, e.relation).icon)} ${esc(kindName(doc, e.relation))}</span>` : ""}${properties(doc, e, e.relation)}<p>${[e.source, e.target].map((id) => esc(doc.nodes.find((n) => n.id === id).label)).join(e.bidirectional ? " ↔ " : " → ")}</p>${btn("edit", "pencil", "edit")}${btn("remove", "trash", "remove", "danger")}`
    );
  if (!n)
    return (
      tabs +
      `<p>${t("hint")}</p>${btn("analysis", "chart-column", "analysis")}${btn("comments", "message-square", "comments")}${btn("timeline", "clock", "timeline")}${btn("compare", "git-compare-arrows", "compare")}`
    );
  const d = n.data;
  return (
    tabs +
    `<span class="nodeIcon" style="background:${d.color}">${icon(definition(doc, n.type)?.icon || types[n.type], "white")}</span><h2>${esc(n.label)}</h2>
 ${btn("profileCard", "user", "profileCard", "", n.id)}
 <small>${esc(kindName(doc, n.type))} · ${esc(t(d.status) || "")} ${d.confidence != null ? d.confidence + "%" : ""}</small>
 <div class="row">${btn("edit", "pencil", "edit")}${btn("pin", d.pinned ? "pin-off" : "pin", d.pinned ? "unpin" : "pin")}</div>
 ${d.group || d.tag ? `<div>${esc(d.group)} ${esc(d.tag)}</div>` : ""}<p>${esc(doc.notes[n.id])}</p>${properties(doc, n, n.type)}
 <small>${esc(d.source)} ${d.created ? date(d.created) : ""}</small>
 ${["username", "domain"].includes(n.type) ? btn("expand", "expand", "expand") : ""}
 ${/^https?:\/\//i.test(n.label) ? `<a href="${esc(n.label)}" rel="noopener noreferrer" target="_blank">${icon("external-link")} ${t("visit")}</a>${btn("meta", "file-search", "meta")}` : ""}
 ${d.file_id ? btn("preview", "file", "preview", "", d.file_id) : ""}
 ${btn("attach", "paperclip", "attach")}${btn("remove", "trash", "remove", "danger")}`
  );
}
