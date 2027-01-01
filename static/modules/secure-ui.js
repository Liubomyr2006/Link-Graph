import { t } from "../i18n.js";
import { fileInput, $, api, btn, esc, icon, modal, notify } from "./ui.js";
import { confirmSecret, passwordInputs, saveFile } from "./access.js";

function secretFields() {
  return passwordInputs().replace(t("passwordHelp"), t("archiveHint"));
}
async function download(path, body, name) {
  const payload = await api(path, "POST", body, true);
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(payload);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export function backups() {
  modal(
    t("backup"),
    `<div class="backupMenu">${btn("backupSecure", "lock-keyhole", "backupSecure", "primary")}${btn("backupUnpack", "upload", "backupUnpack")}${btn("backupLocal", "database", "backupLocal", "quiet")}</div><small>${t("backupHint")}</small>`,
  );
}
export function backupSecure() {
  modal(
    t("backupSecure"),
    secretFields(),
    (f) =>
      download(
        "backup/encrypted",
        { password: confirmSecret(f) },
        "LinkGraph-" + new Date().toISOString().slice(0, 10) + ".lgbackup",
      ),
    "download",
  );
}
export function unpack() {
  modal(
    t("backupUnpack"),
    `<p>${t("backupWarning")}</p>${fileInput('name="file" accept=".lgbackup" required', "chooseFile")}` +
      passwordInputs(false),
    (_, form) => download("backup/unpack", new FormData(form), "linkgraph-v2.sqlite3"),
    "download",
  );
}
export function importCase(apply) {
  modal(
    t("import"),
    `<p>${t("importHint")}</p>${fileInput('name="file" required accept=".json,.zip,.lgcase"', "chooseFile")}<fieldset id="archivePassword" disabled hidden>${passwordInputs(false)}<small>${t("importProtected")}</small></fieldset>`,
    (_, form) => apply(new FormData(form)),
    "import",
  );
  $("#dialog input[type=file]").onchange = (e) => {
    const f = $("#archivePassword");
    f.hidden = f.disabled = !e.target.files[0]?.name.toLowerCase().endsWith(".lgcase");
  };
}
export function changePassword(apply) {
  modal(
    t("changePassword"),
    `<label>${t("oldPassword")}<input name="current_password" type="password" minlength="10" maxlength="512" autocomplete="current-password" required></label>` +
      passwordInputs() +
      `<small>${t("oldCopies")}</small>`,
    (f) => apply({ current_password: f.current_password, password: confirmSecret(f) }),
  );
}

export function exportsMenu(view, doc) {
  const path = "cases/" + view.id + "/export/";
  const formats = ["png", "pdf", "docx", "html", "csv", "graphml"];
  modal(
    t("export"),
    `<small>${esc(doc.name)} · v${view.rev}</small>
    <button class="primary" type="button" id="encryptedExport">${icon("lock-keyhole")} ${t("casePack")} (.lgcase)</button>
    <small>${t("archiveHint")}</small>
    <h3>${t("clearFiles")}</h3>
    ${view.protected ? `<p class="danger">${t("clearExport")}</p>` : ""}
    <label class="check"><input id="redact" type="checkbox">${t("redact")}</label>
    <small id="privacyHint" hidden>${t("privacyHint")}</small>
    <div class="pair" id="formats"></div>`,
  );
  const draw = () => {
    const privacy = $("#redact").checked;
    $("#privacyHint").hidden = !privacy;
    $("#formats").innerHTML = (privacy ? formats : ["zip", "json", ...formats])
      .map((fmt) => {
        const target =
          path +
          fmt +
          "?rev=" +
          view.rev +
          "&lang=" +
          document.documentElement.lang +
          (privacy ? "&redact=true" : "");
        return `<a href="/api/${esc(target)}" download>${icon("download")} ${fmt.toUpperCase()}</a>`;
      })
      .join("");
    if (view.protected)
      for (const link of document.querySelectorAll("#formats a")) {
        const target = link.getAttribute("href").slice(5);
        link.onclick = (e) => {
          e.preventDefault();
          saveFile(
            target,
            (privacy ? "redacted" : "link-graph-" + view.id.slice(0, 8)) +
              "-v" +
              view.rev +
              "." +
              link.textContent.trim().toLowerCase(),
          ).catch((e) => notify(e.message));
        };
      }
  };
  $("#redact").onchange = draw;
  draw();
  $("#encryptedExport").onclick = () =>
    modal(
      t("casePack"),
      secretFields(),
      (f) =>
        download(
          path + "lgcase",
          { password: confirmSecret(f), rev: view.rev },
          "LinkGraph-v" + view.rev + ".lgcase",
        ),
      "download",
    );
}

let check, salt;
async function fingerprint(value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(value),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    key,
    256,
  );
  return new Uint8Array(bits).join(".");
}
export function screenLock() {
  const screen = $("#screen");
  if (screen.open) return;
  function show() {
    screen.innerHTML = `<form><h2>${t(check ? "unlock" : "screenKey")}</h2><small>${t("screenHint")}</small>
    ${check ? passwordInputs(false) : secretFields().replace(t("archiveHint"), "")}
    <span role="alert"></span><button type="submit" class="primary">${t(check ? "unlock" : "lock")}</button></form>`;
    screen.querySelector("input").focus();
    screen.oncancel = (e) => {
      if (check) e.preventDefault();
    };
    screen.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target)),
        button = e.target.querySelector("button");
      button.disabled = true;
      try {
        if (!check) {
          const value = confirmSecret(f);
          salt = crypto.getRandomValues(new Uint8Array(16));
          const verifier = await fingerprint(value);
          if (!e.target.isConnected || !screen.open) return;
          check = verifier;
          show();
        } else if (check === (await fingerprint(f.password))) screen.close();
        else throw Error(t("wrongPassword"));
      } catch (error) {
        screen.querySelector("[role=alert]").textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
  }
  screen.onclose = () => screen.replaceChildren();
  screen.showModal();
  show();
}
