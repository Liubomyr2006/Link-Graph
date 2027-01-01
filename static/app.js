import { lab } from "./modules/lab.js";
import { profiles } from "./modules/profiles.js";
import { hypotheses } from "./modules/hypotheses.js";
import { insights } from "./modules/insights.js";
import {
  changePassword,
  importCase,
  backups,
  backupSecure,
  unpack,
  exportsMenu,
  screenLock,
} from "./modules/secure-ui.js";
import {
  definition,
  kindName,
  edgeCaption,
  manageTypes,
  propertyEditor,
  readProperties,
  typeOptions,
} from "./modules/entities.js";
import { cleanReferences, ordered } from "./modules/chronology.js";
import { createExplorer } from "./modules/explorer.js";
import {
  caseAccess,
  fileURL,
  passwordInputs,
  confirmSecret,
  releaseURLs,
} from "./modules/access.js";
import { t, loadLanguage, setLanguage } from "./i18n.js";
import {
  $,
  fileInput,
  fileLabel,
  esc,
  icon,
  btn,
  options,
  field,
  area,
  select,
  notify,
  modal,
  api,
  date,
} from "./modules/ui.js";
import { graph, types, colors, relations } from "./modules/graph.js";
import { analyze, compare } from "./modules/analysis.js";
import { settings, dashboard, cards, left, bar, panel } from "./modules/views.js";

const uid = () => crypto.randomUUID(),
  now = () => new Date().toISOString();
const theme = () => document.body.classList.toggle("light", localStorage.theme === "light");
const prefs = ["language", "theme", "auto", "l", "r"];
async function preferences() {
  const settings = Object.fromEntries(prefs.map((k) => [k, localStorage.getItem(k)]));
  await api("settings", "PUT", settings);
}
theme();
let view,
  doc,
  tab = "inspect",
  list = "list",
  dirty = false,
  undo = [],
  redo = [],
  timer,
  saving,
  action = "edit",
  linking = false,
  start = null,
  busy = false;
const url = () => "cases/" + view.id;
const node = (id) => doc.nodes.find((n) => n.id === id);
const selected = () => g.selected().filter((id) => node(id));
const current = () => node(selected()[0]);
const edges = () => doc.edges.find((e) => g.selected().includes(e.id));
const g = graph({
  select: () => {
    if (doc) {
      if (tab === "timeline") tab = "inspect";
      inspect();
    }
  },
  tap: (id) => {
    if (linking) {
      if (start && start !== id) connect(start, id);
      else start = id;
    }
  },
  linking: () => linking,
  connect,
  context,
  position: (kind) => {
    if (doc)
      change(
        kind,
        () => {
          doc.nodes.forEach((n) => (n.position = { ...g.cy.getElementById(n.id).position() }));
        },
        false,
      );
  },
});
let pendingSync = Promise.resolve();
function syncWindow() {
  pendingSync = pendingSync
    .then(() =>
      api(
        "window?lang=" +
          document.documentElement.lang +
          "&dirty=" +
          !!window.pendingChanges +
          "&message=" +
          encodeURIComponent(t("leave")),
        "POST",
      ),
    )
    .catch(() => {});
}
function state() {
  window.pendingChanges = !!(dirty || saving);
  window.closeMessage = t("leave");
  if (window.pywebview) syncWindow();
  $("#state").textContent = doc
    ? (saving ? t("saving") : dirty ? t("pending") : t("saved")) + " · v" + view.rev
    : "";
  $("#state").classList.toggle("unsaved", dirty);
}
function schedule() {
  clearTimeout(timer);
  state();
  if (dirty && localStorage.auto !== "off")
    timer = setTimeout(() => save().catch((e) => notify(e.message)), 1250);
}
async function save() {
  clearTimeout(timer);
  if (saving) await saving;
  if (!dirty || !doc) return;
  const snapshot = JSON.stringify(doc);
  saving = api(url(), "PUT", { rev: view.rev, document: doc, action })
    .then((data) => {
      view = data;
      if (JSON.stringify(doc) === snapshot) dirty = false;
      if (tab === "timeline") inspect();
    })
    .catch((error) => {
      if (error.status === 423 && view.protected) suspend();
      if (error.status === 409 || error.status === 404) {
        const download = document.createElement("a");
        download.href = URL.createObjectURL(
          new Blob([JSON.stringify(doc)], { type: "application/json" }),
        );
        download.download = "recovery-" + view.id + ".json";
        modal(t("pending"), "<p>" + esc(error.message) + "</p>");
        download.textContent =
          t("download") + " JSON" + (view.protected ? " · " + t("clearExport") : "");
        $("#dialog form").append(download);
        setTimeout(() => URL.revokeObjectURL(download.href), 600000);
      }
      throw error;
    })
    .finally(() => {
      saving = null;
      state();
    });
  state();
  await saving;
  if (dirty) await save();
}
function change(kind, fn, draw = true, focus = g.selected()) {
  const prev = structuredClone(doc);
  fn();
  if (JSON.stringify(prev) === JSON.stringify(doc)) return;
  undo.push(prev);
  if (undo.length > 50) undo.shift();
  redo = [];
  action = kind;
  dirty = true;
  if (draw) g.set(doc, focus);
  schedule();
  items();
  inspect();
}
async function locked(fn) {
  if (busy) return;
  busy = true;
  $("#modes").inert = $("#explorer").inert = true;
  $("#work").inert = true;
  $("header").inert = true;
  $("#dashboard").inert = true;
  try {
    await save();
    await fn();
  } finally {
    busy = false;
    $("#modes").inert = $("#explorer").inert = false;
    $("#work").inert = false;
    $("header").inert = false;
    $("#dashboard").inert = false;
  }
}
const explorer = createExplorer(g, () => doc, change);
const caseLabel = (c) => (c.protected ? t("protectedCase") + " · " + c.id.slice(0, 8) : c.name);
let idle,
  deadline = 0,
  lastTouch = 0;
function suspend() {
  if (!view?.protected || document.body.classList.contains("suspended")) return;
  clearTimeout(idle);
  caseAccess.close();
  document.body.classList.add("suspended");
  modal(
    t("unlock") + " · " + view.id.slice(0, 8),
    passwordInputs(false),
    async (f) => {
      const data = await api(url() + "/unlock", "POST", f);
      caseAccess.adopt(data);
      document.body.classList.remove("suspended");
      $("#dialog").oncancel = null;
      deadline = 0;
      resetIdle();
      schedule();
    },
    "unlock",
  );
  $("#dialog [data-action=close]").remove();
  $("#dialog").oncancel = (e) => e.preventDefault();
}
async function autoLock() {
  if (!view?.protected || document.body.classList.contains("suspended")) return;
  if (busy) {
    idle = setTimeout(autoLock, 500);
    return;
  }
  try {
    await locked(home);
  } catch (error) {
    suspend();
  }
}
function resetIdle(e) {
  if (!view?.protected || document.body.classList.contains("suspended")) return;
  const now = Date.now();
  if (e && deadline && now >= deadline) {
    autoLock();
    return;
  }
  clearTimeout(idle);
  deadline = now + 15 * 60 * 1000;
  idle = setTimeout(autoLock, 15 * 60 * 1000);
  if (!e) lastTouch = now;
  if (now - lastTouch > 5 * 60 * 1000) {
    lastTouch = now;
    const id = view.id;
    api(url() + "/touch", "POST").catch((error) => {
      if (error.status === 423 && view?.id === id) autoLock();
    });
  }
}
for (const event of ["pointerdown", "keydown", "wheel"])
  document.addEventListener(event, resetIdle, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && Date.now() >= deadline) autoLock();
});
window.addEventListener("pagehide", () => caseAccess.close());
window.addEventListener("pageshow", (e) => {
  if (e.persisted && view?.protected) location.reload();
});
function adopt(data) {
  caseAccess.adopt(data);
  view = data;
  resetIdle();
  doc = structuredClone(view.document);
  for (const key of ["roles", "claims", "dismissed", "transfers"]) doc[key] ??= [];
  doc.scans ??= {};
  doc.hypotheses ??= [];
  doc.types ??= [];
  doc.events ??= [];
  dirty = false;
  undo = [];
  redo = [];
  doc.nodes.forEach((n, i) => {
    n.position ??= { x: (i % 6) * 170, y: Math.floor(i / 6) * 120 };
  });
  tab = "inspect";
  list = "list";
  setLink(false);
  state();
}
function top() {
  $("#nav").innerHTML = doc
    ? `${btn("home", "folders", "cases", "quiet")}${icon("chevron-right")}<b>${esc(doc.name)}</b>`
    : `${icon("layout-dashboard")} ${t("dashboard")}`;
  $("#tools").innerHTML =
    (doc ? btn("save", "save", "save") + btn("export", "download", "export", "primary") : "") +
    settings();
}
async function home() {
  explorer.close();
  caseAccess.close();
  clearTimeout(idle);
  $("#modes").hidden = true;
  if ($("#dialog").open) $("#dialog").close();
  g.cy.elements().remove();
  undo = [];
  redo = [];
  for (const id of ["left", "right", "strip", "popup", "empty", "modes"])
    $("#" + id).replaceChildren();
  $("#map").getContext("2d").clearRect(0, 0, 320, 192);
  $("#toast").hidden = true;
  releaseURLs();
  doc = view = null;
  dirty = false;
  sessionStorage.removeItem("active");
  $("#strip").hidden = true;
  $("#work").hidden = true;
  $("#dashboard").hidden = false;
  top();
  state();
  const all = await api("cases");
  $("#dashboard").innerHTML = dashboard(all);
  let seq = 0;
  $("#findCase").oninput = async (e) => {
    const id = ++seq;
    try {
      const data = await api("cases?q=" + encodeURIComponent(e.target.value));
      if ($("#cards") && id === seq) $("#cards").innerHTML = cards(data);
    } catch (e) {
      notify(e.message);
    }
  };
}
async function workspace(data, refresh = false) {
  const all = await api("cases");
  const mode = refresh && explorer.active() && $("#modes .active")?.dataset.action;
  const step = explorer.moment().step;
  const inputs = new Map();
  if (refresh)
    for (const key of ["#type", "#filter", "#query", "#comment textarea"]) {
      const field = $(key);
      if (field) inputs.set(key, field.value);
    }
  explorer.close();
  if (!refresh) adopt(data);
  else state();
  sessionStorage.active = view.id;
  if (!refresh) {
    $("#work").classList.toggle("no-left", innerWidth <= 850);
    $("#work").classList.toggle("no-right", innerWidth <= 850);
  }
  $("#dashboard").hidden = true;
  $("#work").hidden = false;
  top();
  $("#dashboard").replaceChildren();
  $("#modes").hidden = false;
  $("#modes").innerHTML =
    btn("graphView", "network", "graphView", "active") +
    btn("chronology", "calendar-days", "chronology") +
    btn("geoView", "map", "geoView") +
    btn("profiles", "user", "profiles") +
    btn("hypotheses", "search", "hypotheses") +
    btn("insights", "chart-column", "analysis") +
    btn("lab", "briefcase", "lab") +
    '<span class="grow"></span>' +
    btn("entityTypes", "shapes", "entityTypes") +
    (view.protected
      ? btn("changePassword", "shield-check", "changePassword", "quiet") +
        btn("deleteCase", "trash", "", "quiet danger", view.id) +
        btn("lock", "lock-keyhole", "lock")
      : btn("protect", "lock-keyhole-open", "protect"));
  $("#left").innerHTML = left(view);
  $("#controls").innerHTML = bar();
  $("#zoom").innerHTML = btn("out", "minus") + btn("fit", "focus") + btn("in", "plus");
  $("#strip").hidden = all.length < 2;
  $("#strip").innerHTML =
    all
      .map(
        (c) =>
          '<button data-action="open" class="' +
          (c.id === view.id ? "active" : "quiet") +
          '" data-value="' +
          c.id +
          '">' +
          icon("folder") +
          "<span>" +
          esc(c.id === view.id ? doc.name : caseLabel(c)) +
          "</span></button>",
      )
      .join("") + btn("new", "plus");
  $("#strip .active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  $("#switch").innerHTML = options(
    all.map((c) => [c.id, c.id === view.id ? doc.name : caseLabel(c)]),
    view.id,
  );
  $("#switch").onchange = (e) => {
    const target = e.target.value;
    e.target.value = view.id;
    e.currentTarget.value = view.id;
    run("open", target);
  };
  $("#lookup").onsubmit = (e) => {
    e.preventDefault();
    run("search");
  };
  $("#auto").onchange = (e) => {
    localStorage.auto = e.target.checked ? "on" : "off";
    schedule();
    preferences().catch((e) => notify(e.message));
  };
  $("#filter").oninput = items;
  $("#type").onchange = items;
  $("#layout").onchange = (e) => {
    const name = e.target.value;
    e.target.value = "";
    if (!name) return;
    if (name === "group") layoutGroups();
    else g.layout(name);
  };
  g.set(doc, refresh ? g.selected() : [], !refresh);
  inspect();
  for (const [key, value] of inputs) if ($(key)) $(key).value = value;
  items();
  setLink(linking);
  if (mode) await explorer.show(mode, step);
}
function refreshTypes() {
  const prev = $("#type").value;
  $("#type").innerHTML = options([["", t("all")]]) + typeOptions(doc, types, "node", prev);
  items();
}
function items() {
  const q = $("#filter").value.toLowerCase(),
    type = $("#type").value;
  const matches = doc.nodes.filter(
    (n) =>
      (!type || type === n.type) &&
      [
        n.label,
        n.profile?.full_name,
        ...(n.profile?.aliases || []),
        ...(n.profile?.contacts || []),
        n.data.group,
        n.data.tag,
        doc.notes[n.id],
        ...Object.values(n.properties || {}),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const files = list === "files";
  $("#type").hidden = files;
  $("#items").innerHTML =
    matches
      .filter((n) => !files || n.data.file_id || n.type === "link")
      .map(
        (n) =>
          `<button class="entry" data-action="${files && n.data.file_id ? "preview" : "focus"}" data-value="${esc((files && n.data.file_id) || n.id)}"><span style="color:${n.data.color}">${icon(definition(doc, n.type)?.icon || types[n.type])}</span><span>${esc(n.label)}</span>${n.data.pinned ? icon("pin") : ""}</button>`,
      )
      .join("") || `<p>${t("empty")}</p>`;
  for (const k of ["files", "list"])
    $('#left [data-action="' + k + '"]').classList.toggle("active", list === k);
  g.highlight(q || type ? matches.map((n) => n.id) : []);
  $("#empty").hidden = doc.nodes.length > 0;
  $("#empty").innerHTML =
    `${icon("waypoints")}<h2>${t("start")}</h2>${btn("add", "plus", "add", "primary")}`;
}
function inspect() {
  $("#right").innerHTML = panel(doc, tab, g.selected(), view);
  const form = $("#comment");
  if (form)
    form.onsubmit = (e) => {
      e.preventDefault();
      const n = current(),
        text = form.elements.text.value.trim();
      if (text)
        change(
          "comment",
          () =>
            doc.comments.push({
              node_id: n?.id || null,
              label: n?.label || "",
              text,
              created: now(),
            }),
          false,
        );
    };
}
function layoutGroups() {
  const groups = new Map();
  for (const n of doc.nodes) {
    const key = n.data.group || n.type;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }
  change("layout", () => {
    let offset = 0;
    for (const group of groups.values()) {
      const width = Math.ceil(Math.sqrt(group.length));
      group.forEach((n, i) => {
        if (!n.data.pinned)
          n.position = { x: offset + 160 * (i % width), y: 120 * Math.floor(i / width) };
      });
      offset += 160 * width + 100;
    }
  });
  g.fit();
}
function point() {
  const b = g.cy.extent();
  let p = { x: (b.x1 + b.x2) / 2, y: (b.y1 + b.y2) / 2 };
  for (
    let i = 1;
    i <= doc.nodes.length * 2 &&
    doc.nodes.some((n) => Math.hypot(n.position.x - p.x, n.position.y - p.y) < 100);
    i++
  ) {
    p = {
      x: (b.x1 + b.x2) / 2 + 140 * Math.sqrt(i) * Math.cos(2.4 * i),
      y: (b.y1 + b.y2) / 2 + 120 * Math.sqrt(i) * Math.sin(2.4 * i),
    };
  }
  return p;
}
function make(label, type, pos = point()) {
  return {
    id: uid(),
    label,
    type,
    position: pos,
    data: { color: colors[type], size: 46, created: now() },
  };
}
function edge(source, target, label = "", relation = "related") {
  return { id: uid(), source, target, relation, label, bidirectional: false };
}
function editNode(n) {
  const d = n?.data || {},
    id = n?.id || uid(),
    parent = current();
  modal(
    t(n ? "edit" : "add"),
    field("label", n?.label, "text", 'required maxlength="5000"') +
      `<label>${t("type")}<select name="type">${typeOptions(doc, types, "node", n?.type)}</select></label><div class="attributes" id="attrs"></div>` +
      field("source", d.source) +
      area("note", doc.notes[id] || "") +
      `<div class="pair">${field("tag", d.tag)}${field("group", d.group)}${select("status", ["newStatus", "verified", "suspicious", "resolved"], d.status)}${field("confidence", d.confidence, "number", 'min="0" max="100"')}${field("color", d.color || colors.input, "color")}${field("size", d.size || 46, "number", 'min="24" max="110" required')}</div>` +
      (!n && parent
        ? `<label class="check"><input type="checkbox" name="join" checked>${t("link")} · ${esc(parent.label)}</label>`
        : ""),
    (f) => {
      if (!f.label.trim()) throw Error(t("invalid"));
      if (f.type === "link" && !/^https?:\/\/\S+$/i.test(f.label)) throw Error(t("invalid"));
      change(
        n ? "edit" : "add",
        () => {
          const target = n || { ...make(f.label, f.type), id };
          target.label = f.label.trim();
          target.type = f.type;
          target.properties = readProperties(doc, f.type, f);
          Object.assign(target.data, {
            tag: f.tag,
            status: f.status,
            group: f.group,
            source: f.source,
            color: f.color === colors.input && !n ? colors[f.type] || f.color : f.color,
            size: +f.size,
            confidence: f.confidence === "" ? null : +f.confidence,
          });
          doc.notes[id] = f.note;
          if (!n) {
            doc.nodes.push(target);
            if (f.join) doc.edges.push(edge(parent.id, id));
          }
        },
        true,
        [id],
      );
      if (!n) g.fit();
    },
  );
  propertyEditor(doc, n, "type");
}
function setLink(v) {
  linking = v;
  start = null;
  g.cy.autoungrabify(v);
  $("#left [data-action=link]")?.classList.toggle("active", v);
}
function connect(a, b, e) {
  setLink(false);
  if (!node(a) || !node(b) || a === b) return;
  modal(
    t("link"),
    `<p>${esc(node(a).label)} → ${esc(node(b).label)}</p>` +
      field("label", e && (e.caption ? edgeCaption(doc, e) : e.label)) +
      `<label>${t("relation")}<select name="relation">${typeOptions(doc, relations, "edge", e?.relation)}</select></label><div class="attributes" id="attrs"></div>` +
      `<label class="check"><input type="checkbox" name="both" ${e?.bidirectional ? "checked" : ""}>${t("both")}</label>`,
    (f) =>
      change("link", () => {
        const obj = e || edge(a, b);
        const automatic = e?.caption && f.label === edgeCaption(doc, e);
        Object.assign(obj, {
          label: automatic ? e.label : f.label.trim(),
          caption: automatic ? e.caption : "",
          properties: readProperties(doc, f.relation, f),
          relation: f.relation,
          bidirectional: !!f.both,
        });
        if (!e) doc.edges.push(obj);
      }),
  );
  propertyEditor(doc, e, "relation");
}
function context(e, kind) {
  const popup = $("#popup");
  const opts =
    kind === "blank"
      ? ["add", "fit", "attach"]
      : kind === "node"
        ? ["edit", "link", "pin", "attach", "remove"]
        : ["edit", "remove"];
  popup.innerHTML = opts.map((k) => btn(k, null, k)).join("");
  popup.hidden = false;
  popup.style.left = Math.min(e.clientX, innerWidth - popup.offsetWidth - 8) + "px";
  popup.style.top = Math.min(e.clientY, innerHeight - popup.offsetHeight - 8) + "px";
}
async function search(expand = false) {
  const n = current(),
    query = expand ? n?.label : $("#query").value.trim(),
    id = doc;
  if (!query) return;
  notify(t("loading"));
  const result = await api(
    expand ? "expand" : "search",
    "POST",
    expand ? { node_id: query, node_type: n.type } : { query },
  );
  if (doc !== id || busy) return;
  change("search", () => {
    const mapping = new Map();
    for (const item of result.nodes) {
      const found = doc.nodes.find(
        (n) => n.type === item.type && n.label.toLowerCase() === item.label.toLowerCase(),
      );
      mapping.set(item.id, found?.id || item.id);
      if (!found) {
        if (doc.nodes.some((n) => n.id === item.id)) mapping.set(item.id, uid());
        const added = make(item.label, item.type);
        added.id = mapping.get(item.id);
        added.data.source = (result.nodes[0].type === "domain" ? "DNS: " : "GitHub: ") + query;
        doc.nodes.push(added);
      }
    }
    const captions = new Map([
      ["GitHub profile", "githubProfile"],
      ["public email", "publicEmail"],
      ["website", "website"],
      ["company", "company"],
      ["display name", "displayName"],
      ["owns repository", "ownsRepo"],
      ["possible GitHub account", "possibleGithub"],
    ]);
    for (const item of result.edges) {
      const caption = captions.get(item.label);
      const a = mapping.get(item.source),
        b = mapping.get(item.target);
      if (
        a !== b &&
        !doc.edges.some(
          (e) =>
            e.source === a &&
            e.target === b &&
            (e.label === item.label || (caption && e.caption === caption)),
        )
      )
        doc.edges.push(caption ? { ...edge(a, b), caption } : edge(a, b, item.label));
    }
  });
  g.fit();
  notify(t("nodes") + ": " + result.nodes.length);
}
function fileDialog() {
  const parents = selected();
  modal(
    t("attach"),
    `<small>${t("selected")}: ${parents.length} · 25 MB</small>
 <label>${t("files")}${fileInput('name="files" multiple', "chooseFiles")}</label><label>${t("folder")}${fileInput('name="folder" multiple webkitdirectory', "chooseFolder")}</label>` +
      field("source") +
      field("url", "", "url"),
    async (f, form) => {
      const folder = form.elements.folder.files,
        files = folder.length ? folder : form.elements.files.files;
      if (!files.length && !f.url) throw Error(t("invalid"));
      if (f.url && !/^https?:\/\/\S+$/i.test(f.url)) throw Error(t("invalid"));
      await locked(async () => {
        if (files.length) {
          const batches = [];
          let bytes = 0;
          for (const file of files) {
            if (file.size > 25 * 1024 ** 2) throw Error(t("sizeError"));
            if (
              !batches.length ||
              bytes + file.size > 96 * 1024 ** 2 ||
              batches.at(-1).length >= 500
            ) {
              batches.push([]);
              bytes = 0;
            }
            batches.at(-1).push(file);
            bytes += file.size;
          }
          let targets = parents,
            completed = 0;
          const progress = document.createElement("progress");
          progress.max = files.length;
          progress.value = 0;
          form.append(progress);
          try {
            for (const batch of batches) {
              if (!form.isConnected || !$("#dialog").open) break;
              const data = new FormData();
              for (const file of batch)
                data.append("files", file, file.webkitRelativePath || file.name);
              if (folder.length && !completed)
                data.append("folder", folder[0].webkitRelativePath.split("/")[0]);
              data.append("rev", view.rev);
              data.append("source", f.source);
              targets.forEach((p) => data.append("targets", p));
              const count = doc.nodes.length;
              adopt(await api(url() + "/files", "POST", data));
              if (folder.length && !completed) targets = [doc.nodes[count].id];
              completed += batch.length;
              progress.value = completed;
            }
          } catch (error) {
            if (completed) {
              form.elements.files.value = form.elements.folder.value = "";
              fileLabel(form.elements.files);
              fileLabel(form.elements.folder);
              throw Error(
                error.message + " · " + t("saved") + " " + completed + "/" + progress.max,
              );
            }
            throw error;
          } finally {
            progress.remove();
            g.set(doc, [], true);
            items();
            inspect();
          }
        }
        if (f.url) {
          change("add", () => {
            const n = make(f.url, "link");
            n.data.source = f.source || f.url;
            doc.nodes.push(n);
            parents.forEach((p) => doc.edges.push(edge(p, n.id, t("files"))));
          });
          await save();
          g.fit();
        }
      });
    },
  );
}
async function preview(id) {
  const f = view.files.find((f) => f.id === id),
    path = url() + "/files/" + encodeURIComponent(id);
  if (!f) return;
  releaseURLs();
  const src = await fileURL(path + "?preview=true");
  modal(
    f.name,
    `<div class="proof">${f.mime.startsWith("image/") ? `<img src="${src}" alt="">` : f.mime === "application/pdf" ? `<iframe src="${src}" title="PDF"></iframe>` : ""}</div>
 <small>${date(f.added)} · ${f.size} B</small><code>SHA-256 · ${esc(f.sha)}</code>
 ${btn("verify", "shield-check", "verify", "", f.id)}${view.protected ? `<small>${t("clearExport")}</small>` : ""}<a download="${esc(f.name)}" href="${view.protected ? src : "/api/" + path}">${icon("download")} ${t("download")}</a>`,
  );
}
function historyStep(back) {
  const stack = back ? undo : redo;
  if (!stack.length) return;
  (back ? redo : undo).push(doc);
  doc = stack.pop();
  dirty = true;
  action = back ? "undo" : "redo";
  g.set(doc);
  refreshTypes();
  items();
  inspect();
  schedule();
}
function example() {
  return locked(async () => {
    await workspace(await api("cases", "POST", { name: "Aurora / 01", description: t("example") }));
    change("add", () => {
      const labels = [
        ["Aurora", "input", 0, 0],
        ["Mira", "profile", -220, -115],
        ["aurora.example", "domain", 220, -115],
        ["Studio", "folder", -220, 115],
        ["hello@aurora.example", "email", 220, 115],
        ["Notes", "file", 0, 210],
        ["Index", "repository", 0, -210],
      ];
      doc.nodes = labels.map(([l, k, x, y]) => make(l, k, { x, y }));
      doc.edges = [
        [0, 1, "owns"],
        [0, 2],
        [0, 3],
        [0, 4, "possible"],
        [3, 5, "supports"],
        [1, 6],
        [2, 6],
        [2, 4],
        [1, 3],
      ].map(([i, j, k]) => edge(doc.nodes[i].id, doc.nodes[j].id, "", k));
      const demo = [
        ["2026-03-04T08:30", "Studio", "Bonn", 50.735, 7.102, [0, 3], [2], []],
        ["2026-03-08T11:00", "Mira", "Köln", 50.938, 6.96, [0, 1], [0, 8], []],
        ["2026-03-11T09:30", "Index", "Dortmund", 51.514, 7.465, [1, 6], [5], []],
        ["2026-03-19T13:45", "aurora.example", "Hannover", 52.375, 9.732, [2, 6], [1, 6], []],
        ["2026-04-02T15:10", "Notes", "Hamburg", 53.55, 9.99, [3, 5], [4, 3], [8]],
        ["2026-04-05T07:15", "hello@aurora.example", "Berlin", 52.52, 13.405, [2, 4], [7, 8], [3]],
      ];
      doc.events = demo.map(([at, title, place, lat, lon, nodes, starts, ends]) => ({
        id: uid(),
        at,
        title,
        place,
        lat,
        lon,
        note: "",
        nodes: nodes.map((i) => doc.nodes[i].id),
        starts: starts.map((i) => doc.edges[i].id),
        ends: ends.map((i) => doc.edges[i].id),
      }));
      doc.nodes[1].profile = {
        full_name: "Mira Novak",
        aliases: ["mira.index"],
        contacts: ["mira@aurora.example"],
        photo: "",
        organizations: [],
        organization_ids: [doc.nodes[3].id],
        places: ["Köln"],
        documents: [doc.nodes[5].id],
        sources: ["https://aurora.example/team"],
      };
      doc.hypotheses = [
        {
          id: uid(),
          title: t("demoClaim"),
          status: "open",
          note: "",
          facts: [
            {
              text: "Mira → Index",
              verdict: "supports",
              node_id: doc.nodes[6].id,
              event_id: doc.events[2].id,
            },
            {
              text: "Mira → Studio",
              verdict: "contradicts",
              node_id: doc.nodes[3].id,
              event_id: doc.events[4].id,
            },
            {
              text: "hello@aurora.example",
              verdict: "pending",
              node_id: doc.nodes[4].id,
              event_id: doc.events[5].id,
            },
          ],
        },
      ];
    });
    await save();
    g.fit();
  });
}
async function run(k, v) {
  try {
    if (k === "close") return $("#dialog").close();
    if (k === "home") return await locked(home);
    if (k === "theme") {
      localStorage.theme = document.body.classList.contains("light") ? "dark" : "light";
      theme();
      top();
      await preferences();
      g.cy.elements().toggleClass("light", document.body.classList.contains("light"));
      if (explorer.active()) await explorer.show($("#modes .active").dataset.action);
      return;
    }
    if (k === "open") {
      if (v === view?.id) return;
      return await locked(async () => {
        try {
          await workspace(await api("cases/" + v));
        } catch (error) {
          if (error.status !== 423) throw error;
          modal(
            t("unlock") + " · " + v.slice(0, 8),
            passwordInputs(false),
            (f) => locked(async () => workspace(await api("cases/" + v + "/unlock", "POST", f))),
            "unlock",
          );
        }
      });
    }
    if (k === "example") return await example();
    if (k === "new") {
      modal(
        t("new"),
        field("name", "", "text", 'required maxlength="200"') +
          area("description") +
          `<label class="check"><input type="checkbox" name="secure">${icon("lock-keyhole")}${t("protect")}</label><fieldset hidden disabled id="secrets">${passwordInputs()}</fieldset>`,
        (f) =>
          locked(async () =>
            workspace(
              await api("cases", "POST", {
                name: f.name,
                description: f.description,
                password: f.secure ? confirmSecret(f) : null,
              }),
            ),
          ),
        "create",
      );
      $("#dialog input[name=secure]").onchange = (e) => {
        $("#secrets").hidden = $("#secrets").disabled = !e.target.checked;
      };
      return;
    }
    if (k === "backup") return backups();
    if (k === "backupSecure") return backupSecure();
    if (k === "backupUnpack") return unpack();
    if (k === "backupLocal")
      return await locked(async () =>
        modal(t("backup"), `<code>${esc((await api("backup", "POST")).path)}</code>`),
      );
    if (k === "import")
      return importCase((data) => locked(async () => workspace(await api("import", "POST", data))));
    if (k === "deleteCase") {
      if (v === view?.id) await save();
      const c = await api("cases/" + v);
      return modal(
        t("deleteCase"),
        `<p>${esc(c.document.name)} · ${t("confirm")}</p>`,
        async () => {
          await api("cases/" + v + "?rev=" + c.rev, "DELETE");
          await home();
        },
        "remove",
      );
    }
    if (!doc) return;
    if (k === "changePassword")
      return changePassword((data) =>
        locked(async () =>
          workspace(await api(url() + "/password", "POST", { ...data, rev: view.rev })),
        ),
      );
    if (["profiles", "profileCard", "hypotheses", "insights"].includes(k)) {
      explorer.stop();
      if (k === "insights") return insights(doc, g, explorer.moment(), selected());
      if (k === "hypotheses") return hypotheses(doc, change);
      return profiles(doc, change, node(v) || current(), (id) =>
        explorer.show("chronology", ordered(doc).findIndex((e) => e.id === id) + 1),
      );
    }
    if (k === "lab") {
      explorer.close();
      await locked(async () => {
        const path = url();
        lab(
          { ...view, document: doc },
          async (document, action, rev) => {
            if (busy || path !== url() || rev !== view.rev) throw Error(t("conflict"));
            await locked(async () => {
              const next = await api(path, "PUT", { document, action, rev });
              adopt(next);
              g.set(doc, [], true);
              items();
              inspect();
            });
            return { ...view, document: doc };
          },
          run,
        );
      });
      return;
    }
    if (k === "protect")
      return modal(
        t("protect"),
        passwordInputs(),
        (f) =>
          locked(async () =>
            workspace(
              await api(url() + "/protect", "POST", { rev: view.rev, password: confirmSecret(f) }),
            ),
          ),
        "protect",
      );
    if (k === "lock") return await locked(home);
    if (k === "entityTypes") {
      if (explorer.active()) explorer.close();
      manageTypes(doc, change, refreshTypes);
      return;
    }
    if (["graphView", "chronology", "geoView"].includes(k)) {
      setLink(false);
      if (k === "graphView") {
        explorer.close();
        g.fit();
        return;
      }
      return await explorer.show(k);
    }
    if (explorer.active() && explorer.handle(k, v)) return;
    if (["inspect", "analysis", "timeline", "comments"].includes(k)) {
      tab = k;
      $("#work").classList.remove("no-right");
      inspect();
      return;
    }
    if (["list", "files"].includes(k)) {
      list = k;
      $("#type").value = "";
      items();
      return;
    }
    if (["left", "right"].includes(k)) {
      $("#work").classList.toggle("no-" + k);
      if (innerWidth <= 850) $("#work").classList.add(k === "left" ? "no-right" : "no-left");
      return;
    }
    if (k === "metadata")
      return modal(
        t(k),
        field("name", doc.name, "text", 'required maxlength="200"') +
          area("description", doc.description) +
          area("conclusions", doc.conclusions),
        async (f) => {
          if (!f.name.trim()) throw Error(t("invalid"));
          change("metadata", () => Object.assign(doc, f), false);
          await locked(async () => workspace(view));
        },
      );
    if (k === "save") return await save();
    if (k === "export") return await locked(() => exportsMenu(view, doc));
    if (k === "restore")
      return modal(
        t(k) + " · v" + v,
        `<p>${t("restoreHint")}</p>`,
        () =>
          locked(async () =>
            workspace(await api(url() + "/restore/" + v, "POST", { rev: view.rev })),
          ),
        "restore",
      );
    if (k === "add") return editNode();
    if (k === "edit") {
      const e = edges();
      return e ? connect(e.source, e.target, e) : current() && editNode(current());
    }
    if (k === "link") {
      const ids = selected();
      if (ids.length === 2) return connect(...ids);
      setLink(!linking);
      start = ids[0];
      if (linking) notify(t("linkHint"));
      return;
    }
    if (k === "pin" && current())
      return change("edit", () => {
        for (const id of selected()) node(id).data.pinned = !node(id).data.pinned;
      });
    if (k === "group") {
      const ids = selected();
      if (!ids.length) return notify(t("hint"));
      return modal(t(k), field("group", current()?.data.group), (f) =>
        change("group", () => {
          for (const id of ids) node(id).data.group = f.group;
        }),
      );
    }
    if (k === "remove") {
      const ids = g.selected();
      if (ids.length)
        change("delete", () => {
          doc.nodes = doc.nodes.filter((n) => !ids.includes(n.id));
          doc.edges = doc.edges.filter(
            (e) => ![e.source, e.target, e.id].some((x) => ids.includes(x)),
          );
          ids.forEach((id) => delete doc.notes[id]);
          cleanReferences(doc);
        });
    }
    if (k === "search" || k === "expand") return await search(k === "expand");
    if (k === "meta") {
      const n = current();
      const data = await api("link-meta", "POST", { url: n.label });
      if (doc?.nodes.includes(n))
        modal(
          data.title,
          `<p>${esc(data.description)}</p>`,
          () =>
            change("edit", () => {
              doc.notes[n.id] = [doc.notes[n.id], data.title, data.description]
                .filter(Boolean)
                .join("\n");
            }),
          "note",
        );
    }
    if (k === "attach") return fileDialog();
    if (k === "preview") return await preview(v);
    if (k === "verify")
      return notify(
        t((await api(url() + "/files/" + v + "?verify=true")).valid ? "valid" : "damaged"),
      );
    if (k === "undo" || k === "redo") historyStep(k === "undo");
    if (k === "fit") {
      g.fit();
      g.highlight([]);
    }
    if (k === "in" || k === "out")
      g.cy.zoom({
        level: g.cy.zoom() * (k === "in" ? 1.25 : 0.8),
        renderedPosition: { x: g.cy.width() / 2, y: g.cy.height() / 2 },
      });
    if (k === "full") {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }
    if (k === "focus") {
      const el = g.cy.getElementById(v);
      g.cy.$(":selected").unselect();
      el.select();
      g.cy.center(el);
      tab = "inspect";
      if (innerWidth <= 850) {
        $("#work").classList.add("no-left");
        $("#work").classList.remove("no-right");
      }
      inspect();
    }
    if (k === "components") {
      const a = analyze(doc);
      change("group", () =>
        a.components.forEach((ids, i) =>
          ids.forEach((id) => (node(id).data.group = t("group") + " " + (i + 1))),
        ),
      );
      layoutGroups();
    }
    if (k === "path" || k === "common") {
      if (!doc.nodes.length) return;
      const ids = analyze(doc)[k]($("#from").value, $("#to").value);
      g.highlight(ids);
      $("#result").textContent =
        ids.map((id) => node(id).label).join(k === "path" ? " → " : ", ") || t("empty");
    }
    if (k === "compare") {
      const all = (await api("cases")).filter((c) => c.id !== view.id && !c.protected);
      if (!all.length) return notify(t("empty"));
      return modal(
        t(k),
        `<select name="other">${options(all.map((c) => [c.id, c.id === view.id ? doc.name : caseLabel(c)]))}</select>`,
        async (f) => {
          const other = (await api("cases/" + f.other)).document;
          modal(
            t(k),
            compare(doc, other)
              .map(
                (arr, i) =>
                  `<h3>${esc([t("shared"), doc.name, other.name][i])} · ${arr.length}</h3><div>${arr.map((n) => esc(n.label)).join(", ")}</div>`,
              )
              .join(""),
          );
        },
        "compare",
      );
    }
  } catch (e) {
    notify(e.message);
  }
}
$("#home").onclick = () => run("home");
document.addEventListener("click", (e) => {
  $("#popup").hidden = true;
  const button = e.target.closest("[data-action]");
  if (button) run(button.dataset.action, button.dataset.value);
});
document.addEventListener("change", async (e) => {
  if (e.target.id === "lang") {
    const language = e.target.value;
    try {
      while (busy) await new Promise((resolve) => setTimeout(resolve, 30));
      await locked(async () => {
        const current = document.documentElement.lang;
        const next = await loadLanguage(language);
        localStorage.language = next;
        try {
          await preferences();
        } catch (error) {
          localStorage.language = current;
          throw error;
        }
        setLanguage(next);
        $("#popup").hidden = $("#toast").hidden = true;
        if (doc) await workspace(view, true);
        else {
          const query = $("#findCase")?.value;
          await home();
          if (query) {
            $("#findCase").value = query;
            $("#findCase").dispatchEvent(new Event("input"));
          }
        }
      });
    } catch (err) {
      e.target.value = document.documentElement.lang;
      notify(err.message);
    }
  }
});
document.addEventListener(
  "keydown",
  (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.code !== "KeyL") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if ($("#screen").open || document.body.classList.contains("suspended")) return;
    document.body.classList.add("locking");
    const hide = () => {
      if (busy || saving) {
        setTimeout(hide, 60);
        return;
      }
      document.body.classList.remove("locking");
      explorer.stop();
      clearTimeout(timer);
      if (view?.protected) suspend();
      else {
        screenLock();
        schedule();
      }
    };
    hide();
  },
  true,
);
document.addEventListener("keydown", (e) => {
  if (
    !doc ||
    $("#screen").open ||
    busy ||
    $("#dialog").open ||
    e.target.closest("input,textarea,select,[contenteditable]")
  )
    return;
  if (explorer.active()) {
    if (e.key === "Escape") explorer.close();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      run("save");
    }
    return;
  }
  if (e.key === "Escape") {
    setLink(false);
    g.highlight([]);
    $("#popup").hidden = true;
    g.cy.$(":selected").unselect();
    return;
  }
  const cmd = (
    e.ctrlKey || e.metaKey
      ? { s: "save", z: e.shiftKey ? "redo" : "undo", y: "redo" }
      : { f: "fit", "+": "in", "-": "out", delete: "remove", backspace: "remove" }
  )[e.key.toLowerCase()];
  if (cmd) {
    e.preventDefault();
    run(cmd);
  }
});
for (const [id, key] of [
  ["lg", "l"],
  ["rg", "r"],
]) {
  const el = $("#" + id);
  if (localStorage[key]) document.documentElement.style.setProperty("--" + key, localStorage[key]);
  el.onpointerdown = (e) => el.setPointerCapture(e.pointerId);
  el.onpointerup = () => preferences().catch((e) => notify(e.message));
  el.onpointermove = (e) => {
    if (!el.hasPointerCapture(e.pointerId)) return;
    const width =
      Math.round(
        Math.max(
          222,
          Math.min(innerWidth * 0.36, key === "l" ? e.clientX : innerWidth - e.clientX),
        ),
      ) + "px";
    document.documentElement.style.setProperty("--" + key, width);
    localStorage[key] = width;
  };
}
window.addEventListener("beforeunload", (e) => {
  if (window.pendingChanges && !window.pywebview) {
    e.preventDefault();
    e.returnValue = "";
  }
});
window.addEventListener("pywebviewready", syncWindow);
async function init() {
  const stored = await api("settings");
  for (const k of prefs) if (stored[k]) localStorage.setItem(k, stored[k]);
  const language = await loadLanguage(localStorage.language);
  localStorage.language = language;
  setLanguage(language);
  for (const side of ["l", "r"])
    if (localStorage[side])
      document.documentElement.style.setProperty("--" + side, localStorage[side]);
  theme();
  if (sessionStorage.active) {
    try {
      return await workspace(await api("cases/" + sessionStorage.active));
    } catch (e) {
      notify(e.message);
    }
  }
  await home();
}
init().catch((e) => notify(e.message));
