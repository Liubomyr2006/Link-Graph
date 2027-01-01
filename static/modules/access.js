import { t } from "../i18n.js";

let active;
const temporary = new Set();

export function releaseURLs() {
  for (const url of temporary) URL.revokeObjectURL(url);
  temporary.clear();
}

export const caseAccess = {
  headers(path) {
    if (
      !active ||
      !(
        path === active.path ||
        path.startsWith(active.path + "/") ||
        path.startsWith(active.path + "?")
      )
    )
      return {};
    return { "X-Case-Session": active.token };
  },
  adopt(data) {
    const path = "cases/" + data.id;
    if (active && (active.path !== path || data.session)) this.close();
    if (data.session) {
      active = { path, token: data.session };
      delete data.session;
    }
  },
  close() {
    if (!active) return;
    const { path, token } = active;
    active = null;
    releaseURLs();
    return fetch("/api/" + path + "/lock", {
      method: "POST",
      headers: { "X-Case-Session": token },
      keepalive: true,
    }).catch(() => {});
  },
};
export const passwordInputs = (newKey = true) => `
  <label>${t("password")}<input type="password" name="password" required minlength="10" maxlength="512" autocomplete="${newKey ? "new-password" : "current-password"}"></label>
  ${
    newKey
      ? `<label>${t("confirmPassword")}<input type="password" name="confirmPassword" required minlength="10" maxlength="512" autocomplete="new-password"></label>
  <small>${t("passwordHelp")}</small>`
      : ""
  }`;
export function confirmSecret(f) {
  if (f.password !== f.confirmPassword) throw Error(t("passwordMismatch"));
  return f.password;
}
export async function fileURL(path) {
  const headers = caseAccess.headers(path);
  if (!headers["X-Case-Session"]) return "/api/" + path;
  const response = await fetch("/api/" + path, { headers });
  if (!response.ok) throw Error(t(response.status === 423 ? "protectedCase" : "damaged"));
  const file = URL.createObjectURL(await response.blob());
  temporary.add(file);
  return file;
}
export async function saveFile(path, name) {
  const a = document.createElement("a");
  a.href = await fileURL(path);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => {
    temporary.delete(a.href);
    URL.revokeObjectURL(a.href);
  }, 60000);
}
