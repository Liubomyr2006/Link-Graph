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
export const btn = (action, glyph, key = "", cls = "", value = "") =>
  `<button type="button" class="${cls}" data-action="${action}" data-value="${esc(value)}" title="${esc(t(key || action))}" aria-label="${esc(t(key || action))}">${glyph ? icon(glyph) : ""}${key ? esc(t(key)) : ""}</button>`;
export const options = (pairs, current) =>
  pairs
    .map(
      ([v, k]) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(k)}</option>`,
    )
    .join("");
export const field = (k, v = "", type = "text", extra = "") =>
  `<label>${t(k)}<input name="${k}" type="${type}" value="${esc(v)}" ${extra}></label>`;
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
  });
  if (!resp.ok) {
    const detail = (await resp.json().catch(() => ({}))).detail;
    const error = new Error(
      t(
        detail === "archive"
          ? "badArchive"
          : resp.status === 423
            ? "protectedCase"
            : detail === "password"
              ? "wrongPassword"
              : resp.status === 413
                ? "sizeError"
                : detail === "conflict"
                  ? "conflict"
                  : detail === "integrity"
                    ? "damaged"
                    : resp.status === 422
                      ? "invalid"
                      : resp.status === 429
                        ? "limit"
                        : resp.status === 404
                          ? "missing"
                          : "error",
      ) +
        " (" +
        resp.status +
        ")",
    );
    error.status = resp.status;
    throw error;
  }
  return binary ? resp.blob() : resp.json();
}
