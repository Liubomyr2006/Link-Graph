import { t } from "../i18n.js";
import { fileInput, fileLabel, $, esc, icon, area, field, modal, notify } from "./ui.js";
import { kindName } from "./entities.js";
import { types } from "./graph.js";
import { ordered } from "./chronology.js";

const fields = ["aliases", "contacts", "organizations", "places", "sources"];
const isDocument = (n) => n.data.file_id || ["image", "file", "link"].includes(n.type);
const avatar = (n) =>
  n.profile?.photo
    ? `<img class="portrait" src="${esc(n.profile.photo)}" alt="">`
    : `<span class="portrait" style="background:${n.data.color}">${icon(types[n.type] || "user", "white")}</span>`;

async function photoData(file) {
  if (!file || !file.size) return "";
  if (file.size > 12 * 1024 ** 2) throw Error(t("sizeError"));
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error(t("invalid"));
  const image = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const side = Math.min(image.width, image.height);
  c.getContext("2d").drawImage(
    image,
    (image.width - side) / 2,
    (image.height - side) / 2,
    side,
    side,
    0,
    0,
    256,
    256,
  );
  image.close();
  return c.toDataURL("image/jpeg", 0.85);
}

export function profiles(doc, change, selected, goToEvent) {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const sort = doc.nodes.slice().sort((a, b) => Number(!!b.profile) - Number(!!a.profile));
  function edit(node) {
    const data = node.profile || {};
    function links(name, candidates) {
      if (!candidates.length) return "";
      const ids = new Set(data[name]);
      return `<details class="targets"><summary>${t(name)} · ${ids.size}</summary><div>${candidates.map((n) => `<label class="check"><input name="${name}" type="checkbox" value="${esc(n.id)}" ${ids.has(n.id) ? "checked" : ""}>${esc(n.label)}</label>`).join("")}</div></details>`;
    }
    const others = sort.filter((n) => n.id !== node.id);
    modal(
      t("profile") + " · " + node.label,
      `<div id="editProfile">
      <div class="identity"><div id="portrait">${avatar(node)}</div><div>
      <label>${t("photo")}${fileInput('id="photoFile" accept="image/png,image/jpeg,image/webp"', "chooseFile")}</label>
      <button type="button" class="quiet" id="resetPhoto">${t("clearPhoto")}</button></div></div>
      ${field("full_name", data.full_name || node.label, "text", 'maxlength="300"')}
      <small>${t("lineHelp")}</small>
      <div class="pair">${fields.map((key) => area(key, (data[key] || []).join("\n"))).join("")}</div>
      ${links(
        "organization_ids",
        others.filter((n) => !isDocument(n) || data.organization_ids?.includes(n.id)),
      )}
      ${links(
        "documents",
        others.filter((n) => isDocument(n) || data.documents?.includes(n.id)),
      )}</div>`,
      async (f, form) => {
        if (pending) await pending;
        if (!form.isConnected) return;
        const values = new FormData(form);
        const profile = {
          full_name: f.full_name.trim(),
          photo,
          organization_ids: values.getAll("organization_ids"),
          documents: values.getAll("documents"),
        };
        if (profile.organization_ids.length > 200 || profile.documents.length > 500)
          throw Error(t("invalid"));
        for (const k of fields) {
          profile[k] = [
            ...new Set(
              f[k]
                .split("\n")
                .map((v) => v.trim())
                .filter(Boolean),
            ),
          ];
          if (profile[k].length > 200 || profile[k].some((v) => v.length > 1000))
            throw Error(t("invalid"));
        }
        change("edit", () => (node.profile = profile));
        show(node);
      },
    );
    let photo = data.photo || "",
      pending,
      revision = 0;
    const input = $("#photoFile"),
      portrait = $("#portrait");
    const draw = () => (portrait.innerHTML = avatar({ ...node, profile: { photo } }));
    $("#resetPhoto").onclick = () => {
      revision++;
      input.value = "";
      fileLabel(input);
      photo = "";
      draw();
    };
    input.onchange = () => {
      const seq = ++revision;
      pending = photoData(input.files[0])
        .then((value) => {
          if (seq === revision) {
            photo = value;
            draw();
          }
        })
        .catch((e) => {
          if (input.isConnected) notify(e.message);
        });
    };
  }
  function show(node) {
    modal(
      t("profiles"),
      `<div id="profileBook"><div class="directory"><input id="findProfile" placeholder="${t("search")}"><div id="profileList"></div></div><div id="profileBody"></div></div>`,
    );
    function render(n) {
      const body = $("#profileBody");
      if (!n) {
        body.innerHTML = `<p>${t("hint")}</p>`;
        return;
      }
      for (const b of document.querySelectorAll("[data-profile]"))
        b.classList.toggle("active", b.dataset.profile === n.id);
      const p = n.profile || {};
      const related = new Set(),
        edgeIds = new Set();
      for (const e of doc.edges)
        if (e.source === n.id || e.target === n.id) {
          related.add(e.source === n.id ? e.target : e.source);
          edgeIds.add(e.id);
        }
      const events = ordered(doc).filter(
        (e) => e.nodes.includes(n.id) || [...e.starts, ...e.ends].some((id) => edgeIds.has(id)),
      );
      const files = new Set([
        ...(p.documents || []),
        ...[...related].filter((id) => isDocument(nodes.get(id))),
      ]);
      const row = (key, values = [], extras = "") =>
        `<section><h3>${t(key)}</h3>${values.length ? values.map((v) => `<p>${esc(v)}</p>`).join("") : extras ? "" : "<small>·</small>"}${extras}</section>`;
      const jump = (id) =>
        `<button type="button" data-related="${esc(id)}">${icon("network")}${esc(nodes.get(id).label)}</button>`;
      const file = (id) => {
        const item = nodes.get(id);
        if (!item.data.file_id) return jump(id);
        return `<button type="button" class="quiet" data-action="preview" data-value="${esc(item.data.file_id)}">${icon("file")}${esc(item.label)}</button>`;
      };
      const places = [
        ...new Set([
          ...(p.places || []),
          ...events
            .map((e) => e.place || (e.lat != null ? e.lat + ", " + e.lon : ""))
            .filter(Boolean),
        ]),
      ];
      const sources = [
        ...new Set([...(p.sources || []), n.data.source, n.data.url].filter(Boolean)),
      ];
      body.innerHTML = `<div class="identity">${avatar(n)}<div><small>${esc(kindName(doc, n.type))}</small><h2>${esc(p.full_name || n.label)}</h2><p>${esc([n.label !== p.full_name && p.full_name ? n.label : "", ...(p.aliases || [])].filter(Boolean).join(" · "))}</p></div><span class="grow"></span><button type="button" class="primary" id="profileEdit">${icon("pencil")}${t("edit")}</button></div>
      <div class="profileGrid">${row("contacts", p.contacts)}${row("organizations", p.organizations, (p.organization_ids || []).map(jump).join(""))}${row("places", places)}${row("documents", [], [...files].map(file).join(""))}</div>
      ${row("sources", sources)}
      <section><h3>${t("chronology")} · ${events.length}</h3>${events.map((e) => `<button type="button" class="profileEvent" data-moment="${esc(e.id)}"><small>${esc(e.at.replace("T", " "))} UTC</small><b>${esc(e.title)}</b>${esc(e.place)}</button>`).join("")}</section>`;
      $("#profileEdit").onclick = () => edit(n);
      for (const b of body.querySelectorAll("[data-related]"))
        b.onclick = () => render(nodes.get(b.dataset.related));
      for (const b of body.querySelectorAll("[data-moment]"))
        b.onclick = () => {
          $("#dialog").close();
          goToEvent(b.dataset.moment);
        };
    }
    function list() {
      const q = $("#findProfile").value.toLowerCase();
      $("#profileList").innerHTML =
        sort
          .filter((n) =>
            [n.label, n.profile?.full_name, ...fields.flatMap((k) => n.profile?.[k] || [])]
              .join(" ")
              .toLowerCase()
              .includes(q),
          )
          .map(
            (n) =>
              `<button type="button" data-profile="${esc(n.id)}">${avatar(n)}<span>${esc(n.profile?.full_name || n.label)}<small>${esc(kindName(doc, n.type))}</small></span></button>`,
          )
          .join("") || `<p>${t("empty")}</p>`;
      for (const b of document.querySelectorAll("[data-profile]"))
        b.onclick = () => render(nodes.get(b.dataset.profile));
    }
    list();
    render(node || sort[0]);
    $("#findProfile").oninput = list;
  }
  show(selected);
}
