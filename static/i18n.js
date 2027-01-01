export const languages = {
  uk: "Українська",
  en: "English",
  de: "Deutsch",
  fr: "Français",
  ru: "Русский",
  zh: "简体中文",
};
const catalogs = new Map();

export async function loadLanguage(code) {
  const language = Object.hasOwn(languages, code) ? code : "uk";
  if (!catalogs.has(language)) {
    const response = await fetch(new URL("./locales/" + language + ".json", import.meta.url));
    if (!response.ok) throw Error(t("error"));
    catalogs.set(language, await response.json());
  }
  return language;
}

export function setLanguage(code) {
  if (!catalogs.has(code)) throw Error(t("invalid"));
  document.documentElement.lang = code;
}

export function translate(key, fallback) {
  const dict = catalogs.get(document.documentElement.lang);
  return dict && Object.hasOwn(dict, key) ? dict[key] : fallback;
}

export const t = (key) => translate(key, key || "");
setLanguage(await loadLanguage(localStorage.language));

export function actionName(action) {
  const [name, format, redacted] = action.split(".");
  if (name === "export" && format)
    return [t("export"), format.toUpperCase(), redacted && t("redacted")]
      .filter(Boolean)
      .join(" · ");
  return translate("action." + action, t(action));
}

export function citation(where) {
  return where.replace(/^p\.(\d+)/, t("page") + " $1").replace(/^L(\d+)$/, t("line") + " $1");
}

const fieldKeys = {
  types: "entityTypes",
  kind: "type",
  day: "date",
  amount: "sum",
  start: "since",
  end: "through",
  icon: "symbol",
  fields: "properties",
  mentions: "hits",
  title: "meta.title",
  meta: "fileMeta",
  created: "meta.created",
  sha: "SHA-256",
  bidirectional: "both",
  pinned: "pin",
  file_id: "file",
  subject: "object",
  query: "search",
  data: "inspect",
  caption: "label",
  target: "endNode",
};
function fieldLabel(key) {
  const [parent, ...path] = key.split(".");
  const label = t(Object.hasOwn(fieldKeys, parent) ? fieldKeys[parent] : parent);
  if (!path.length) return label;
  const rest = path.join(".");
  return label + " / " + (parent === "properties" ? rest : fieldLabel(rest));
}

export function changeName(change) {
  const parts = /^([+−] )?([a-z_]+)( \/ [\s\S]* \[[^\]]+\])?(?: · (.*))?$/.exec(change);
  if (!parts) return change;
  const [, sign, field, record, paths] = parts;
  return (
    (sign || "") +
    fieldLabel(field) +
    (record || "") +
    (paths ? " · " + paths.split(", ").map(fieldLabel).join(", ") : "")
  );
}
