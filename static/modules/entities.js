import { t, translate, citation } from "../i18n.js";
import { $, esc, icon, btn, options, field, area, modal, notify } from "./ui.js";

const glyphs = [
  "user",
  "house",
  "map-pin",
  "car",
  "briefcase",
  "phone",
  "building",
  "banknote",
  "globe",
  "mail",
  "file",
  "server",
  "link",
  "star",
  "flag",
  "tag",
  "camera",
  "shield",
  "plane",
  "box",
];
export const definition = (doc, id) => doc.types?.find((x) => x.id === id);
export const kindName = (doc, id) => definition(doc, id)?.name || t(id === "link" ? "url" : id);

export function edgeCaption(doc, e) {
  if (e.caption === "mention") {
    const [kind, where, ...value] = e.label.split(" · ");
    if (!value.length) return e.label;
    const name = ["ip", "iban"].includes(kind)
      ? kind.toUpperCase()
      : [
            "email",
            "domain",
            "company",
            "person",
            "registration",
            "address",
            "date",
            "phone",
          ].includes(kind)
        ? t(kind)
        : kind;
    return [name, citation(where), ...value].join(" · ");
  }
  return e.label || (e.caption ? t(e.caption) : kindName(doc, e.relation || "related"));
}
function glyphName(name) {
  return translate("glyph." + name, t(name === "link" ? "url" : name === "user" ? "person" : name));
}

export function typeOptions(doc, builtins, kind, current) {
  return options(
    [
      ...Object.keys(builtins).map((k) => [k, kindName(doc, k)]),
      ...(doc.types || []).filter((x) => x.kind === kind).map((x) => [x.id, x.name]),
    ],
    current,
  );
}

export function properties(doc, item, code) {
  const entry = definition(doc, code);
  return entry
    ? entry.fields
        .map(
          (key) =>
            `<div class="property"><small>${esc(key)}</small><p>${esc(item.properties?.[key] || "")}</p></div>`,
        )
        .join("")
    : "";
}

export function propertyEditor(doc, item, kind) {
  const el = $('#dialog select[name="' + kind + '"]'),
    box = $("#attrs");
  const values = new Map();
  function draw() {
    for (const input of box.querySelectorAll("input")) values.set(input.dataset.label, input.value);
    const entry = definition(doc, el.value);
    box.hidden = !entry?.fields.length;
    box.innerHTML = (entry?.fields || [])
      .map(
        (key, i) =>
          `<label>${esc(key)}<input name="attr-${i}" data-label="${esc(key)}" maxlength="2000" value="${esc(values.get(key) ?? item?.properties?.[key] ?? "")}"></label>`,
      )
      .join("");
    if (kind === "type" && entry && (!item || el.value !== item.type))
      $("#dialog input[name=color]").value = entry.color;
  }
  el.onchange = draw;
  draw();
}
export function readProperties(doc, id, f) {
  return Object.fromEntries(
    (definition(doc, id)?.fields || []).map((key, i) => [key, f["attr-" + i] || ""]),
  );
}

export function manageTypes(doc, change, refresh) {
  function list() {
    modal(
      t("entityTypes"),
      `<p>${t("typesHint")}</p>` +
        doc.types
          .map(
            (x, i) =>
              `<div class="type-row"><span style="color:${x.color}">${icon(x.icon)}</span><div>${esc(x.name)}<small>${t(x.kind + "Kind")} · ${x.fields.length}</small></div><button type="button" class="quiet" data-mod="${i}" aria-label="${t("edit")}">${icon("pencil")}</button><button type="button" class="danger" data-drop="${i}" aria-label="${t("remove")}">${icon("trash")}</button></div>`,
          )
          .join("") +
        `<button type="button" class="primary" id="typeNew">${icon("plus")}${t("typeNew")}</button>`,
    );
    $("#typeNew").onclick = () => edit();
    for (const b of document.querySelectorAll("[data-mod]"))
      b.onclick = () => edit(doc.types[+b.dataset.mod]);
    for (const b of document.querySelectorAll("[data-drop]"))
      b.onclick = () => {
        const x = doc.types[+b.dataset.drop];
        if (uses(x).length) return notify(t("usedType"));
        change("edit", () => doc.types.splice(+b.dataset.drop, 1));
        refresh();
        list();
      };
  }
  const uses = (x) =>
    x.kind === "edge"
      ? doc.edges.filter((e) => e.relation === x.id)
      : doc.nodes.filter((n) => n.type === x.id);
  function edit(entry) {
    modal(
      t(entry ? "edit" : "typeNew"),
      `<select name="kind" ${entry ? "disabled" : ""}>${options(
        [
          ["node", t("nodeKind")],
          ["edge", t("edgeKind")],
        ],
        entry?.kind,
      )}</select>` +
        field("typeName", entry?.name, "text", 'required maxlength="200"') +
        `<label>${t("symbol")}</label><div class="symbols">${glyphs.map((name, i) => `<label title="${glyphName(name)}"><input aria-label="${glyphName(name)}" type="radio" name="glyph" value="${name}" ${entry ? (entry.icon === name ? "checked" : "") : i === 0 ? "checked" : ""}>${icon(name)}</label>`).join("")}</div>` +
        field("color", entry?.color || "#42acaa", "color") +
        area("attrs", entry?.fields.join("\n") || ""),
      (f) => {
        const fields = f.attrs
            .split("\n")
            .map((v) => v.trim())
            .filter(Boolean),
          name = f.typeName.trim(),
          kind = entry?.kind || f.kind;
        if (
          !name ||
          fields.length > 24 ||
          new Set(fields).size !== fields.length ||
          fields.some((k) => k.length > 60) ||
          (!entry && doc.types.length >= 200) ||
          doc.types.some(
            (x) => x !== entry && x.kind === kind && x.name.toLowerCase() === name.toLowerCase(),
          )
        )
          throw Error(t("invalid"));
        const updated = {
          id: entry?.id || "custom:" + crypto.randomUUID(),
          kind,
          name,
          fields,
          color: f.color,
          icon: f.glyph,
        };
        const targets = entry ? uses(entry) : [];
        if (
          targets.some((y) =>
            Object.entries(y.properties || {}).some(([k, v]) => v && !fields.includes(k)),
          )
        )
          throw Error(t("usedType"));
        change("edit", () => {
          for (const y of targets) {
            y.properties = Object.fromEntries(
              Object.entries(y.properties || {}).filter(([k]) => fields.includes(k)),
            );
            if (y.data && y.data.color === entry.color) y.data.color = updated.color;
            if (y.relation && y.label === entry.name) y.label = updated.name;
          }
          if (entry) Object.assign(entry, updated);
          else doc.types.push(updated);
        });
        refresh();
        list();
      },
    );
  }
  list();
}
