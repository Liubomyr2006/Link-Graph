import { caseAccess } from "./access.js";
import { paths } from "./icons.js";
import { t } from "../i18n.js";
export const $ = (s) => document.querySelector(s);
export const esc = (s) =>
  String(s ?? "").replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c],
  );
export const icon = (name, color = "currentColor") =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths["circle-dot"]}</svg>`;
const buttonTitles = new Map([
  ["sceneFit", "fit"],
  ["eventDelete", "remove"],
]);
export const btn = (action, glyph, key = "", cls = "", value = "") =>
  `<button type="button" class="${cls}" data-action="${action}" data-value="${esc(value)}" title="${esc(t(key || buttonTitles.get(action) || action))}" aria-label="${esc(t(key || buttonTitles.get(action) || action))}">${glyph ? icon(glyph) : ""}${key ? esc(t(key)) : ""}</button>`;
export const options = (pairs, current) =>
  pairs
    .map(
      ([v, k]) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(k)}</option>`,
    )
    .join("");
export const fileInput = (attributes, key = "chooseFile") =>
  `<span class="filePick"><span>${t(key)}</span><input type="file" aria-label="${t(key)}" ${attributes}></span>`;
export function fileLabel(target) {
  if (!target.matches(".filePick input")) return;
  const label = target.previousElementSibling;
  label.textContent =
    target.files.length > 1
      ? t("files") + " · " + target.files.length
      : target.files[0]?.name || target.getAttribute("aria-label");
}
document.addEventListener("change", ({ target }) => fileLabel(target), true);
document.addEventListener(
  "invalid",
  ({ target }) => {
    if (!target.validity) return;
    target.setCustomValidity(
      t(
        target.validity.valueMissing
          ? "required"
          : target.type === "url"
            ? "invalidUrl"
            : "invalid",
      ),
    );
    target.addEventListener("input", () => target.setCustomValidity(""), { once: true });
  },
  true,
);
function dateLabel(type, value) {
  if (!value) return t("dateHint");
  if (type === "time") return value;
  const [day, time] = value.split("T");
  const stamp = new Date(day + "T00:00:00Z");
  if (!Number.isFinite(stamp.getTime())) return t("dateHint");
  return (
    stamp.toLocaleDateString(document.documentElement.lang, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "UTC",
    }) + (time ? " " + time : "")
  );
}

export function inputField(type, value, attrs) {
  if (type === "file") return fileInput(attrs);
  const control = `<input type="${type}" value="${esc(value)}" ${attrs}>`;
  if (!["date", "time", "datetime-local"].includes(type)) return control;
  return `<span class="dateField">${control}<span aria-hidden="true">${esc(dateLabel(type, value))}</span></span>`;
}
export function updateDate(target) {
  if (target.matches(".dateField input"))
    target.nextElementSibling.textContent = dateLabel(target.type, target.value);
}
document.addEventListener("input", ({ target }) => updateDate(target), true);
export const field = (k, v = "", type = "text", extra = "") =>
  `<label>${t(k)}${inputField(type, v, `name="${k}" ${extra}`)}</label>`;
export const area = (k, v = "") =>
  `<label>${t(k)}<textarea name="${k}">${esc(v)}</textarea></label>`;
export const select = (k, list, v) =>
  `<label>${t(k)}<select name="${k}">${options(
    list.map((m) => [m, t(m === "link" ? "url" : m)]),
    v,
  )}</select></label>`;
export const date = (s) =>
  new Date(s).toLocaleString(document.documentElement.lang, {
    dateStyle: "medium",
    timeStyle: "short",
  });
let timer;
export function notify(msg) {
  clearTimeout(timer);
  const box = $("#toast");
  ($("#dialog").open ? $("#dialog") : document.body).append(box);
  $("#toast").textContent = msg;
  $("#toast").hidden = false;
  timer = setTimeout(() => ($("#toast").hidden = true), 5500);
}
export function modal(title, body, submit, key = "save") {
  const d = $("#dialog");
  document.body.append($("#toast"));
  $("#toast").hidden = true;
  d.onclose = () => {
    if (d.open) return;
    document.body.append($("#toast"));
    d.replaceChildren();
    d.onsubmit = null;
  };
  d.innerHTML = `<form><div class="row"><h2>${esc(title)}</h2><span class="grow"></span>${btn("close", "x")}</div>${body}${submit ? `<button type="submit" class="primary">${t(key)}</button>` : ""}</form>`;
  d.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget,
      button = form.querySelector("button[type=submit]");
    if (!button || button.disabled) return;
    button.disabled = true;
    try {
      await submit(Object.fromEntries(new FormData(form)), form);
      if (form.isConnected) d.close();
    } catch (e) {
      notify(e.message);
    } finally {
      button.disabled = false;
    }
  };
  if (!d.open) d.showModal();
  d.querySelector("input:not([type=checkbox]),textarea")?.focus();
}
export async function api(path, method = "GET", data, binary = false) {
  const form = data instanceof FormData;
  const resp = await fetch("/api/" + path, {
    method,
    headers: {
      ...caseAccess.headers(path),
      ...(form ? {} : { "Content-Type": "application/json" }),
    },
    body: form ? data : JSON.stringify(data),
  }).catch(() => {
    throw Error(t("unavailable"));
  });
  if (!resp.ok) {
    const detail = (await resp.json().catch(() => ({}))).detail;
    const reasons = new Map([
      ["archive", "badArchive"],
      ["query", "invalidQuery"],
      ["URL", "invalidUrl"],
      ["unavailable", "unavailable"],
      ["password", "wrongPassword"],
      ["conflict", "conflict"],
      ["integrity", "damaged"],
      ["statement", "invalidStatement"],
      ["column", "invalidStatement"],
      ["type", "invalid"],
    ]);
    const statuses = {
      404: "missing",
      413: "sizeError",
      422: "invalid",
      423: "protectedCase",
      429: "alertLimit",
      502: "unavailable",
    };
    const key = reasons.get(detail) || statuses[resp.status] || "error";
    const error = new Error(`${t(key)} (${resp.status})`);
    error.status = resp.status;
    throw error;
  }
  return binary ? resp.blob() : resp.json();
}
