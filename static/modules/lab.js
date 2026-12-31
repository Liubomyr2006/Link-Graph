import { fileURL } from "./access.js";
import { inputField, $, api, esc, options, modal, icon, btn, notify } from "./ui.js";
import { kindName } from "./entities.js";
import { t, actionName, changeName, citation, translate } from "../i18n.js";
import { mergeNodes, promote, recordScan, similar } from "./records.js";

export function lab(view, commit, run) {
  const tools = [
    ["files", "file", t("forensics")],
    ["mentions", "search", t("findings")],
    ["matches", "user", t("resolution")],
    ["finance", "banknote", t("finance")],
    ["corporate", "building", t("companies")],
    ["conflicts", "flag", t("conflicts")],
    ["audit", "shield", t("audit")],
    ["plugins", "box", t("plugins")],
  ];
  const labels = {
    owner: t("owner"),
    founder: t("founder"),
    director: t("director"),
    parent: t("parent"),
    name: t("nameAlias"),
    initial: t("initialName"),
    contact: t("contact"),
    organization: t("organization"),
    property: t("property"),
    birth: t("birth"),
    birthConflict: t("birthConflict"),
    address: t("address"),
    ownership: t("ownership"),
    transaction: t("transaction"),
    statement: t("testimony"),
    location: t("location"),
    travel: t("travel"),
    transit: t("transit"),
    frequency: t("frequency"),
    amount: t("amount"),
    registration: t("registration"),
    person: t("person"),
    company: t("company"),
    date: t("date"),
    phone: t("phone"),
    domain: t("domain"),
    ip: "IP",
    iban: "IBAN",
    email: t("email"),
  };
  const title = (k) => (Object.hasOwn(labels, k) ? labels[k] : k);
  const uid = () => crypto.randomUUID();
  const button = (key, text, ref = "", cls = "") =>
    `<button type="button" class="${cls}" data-lab="${key}" data-ref="${esc(ref)}">${esc(text)}</button>`;
  const field = (key, label, type = "text", value = "", extra = "") =>
    `<label>${esc(label)}${inputField(type, value, `name="${key}" ${extra}`)}</label>`;
  const select = (key, label, rows, v) =>
    `<label>${esc(label)}<select name="${key}">${options(rows, v)}</select></label>`;
  const choice = (key, list) =>
    select(
      key,
      t("type"),
      list.map((x) => [x, title(x)]),
    );
  const note = (s) => `<p>${esc(s)}</p>`;
  const group = (key, s) => `<section><h3>${esc(key)}</h3>${s || note(t("empty"))}</section>`;
  const card = (heading, summary, body = "") =>
    `<article><b>${esc(heading)}</b><small>${esc(summary)}</small>${body}</article>`;
  const warn = (limited) => (limited ? note(t("partial")) : "");
  const day = () => new Date().toISOString().slice(0, 10);
  const unique = (a) => [...new Set(a)];
  const numbers = new Intl.NumberFormat(document.documentElement.lang);
  const separator = numbers.formatToParts(1.1).find((p) => p.type === "decimal").value;
  const fmt = (x) => {
    const [whole, fraction] = String(x).split(".");
    return numbers.format(BigInt(whole)) + (fraction ? separator + fraction : "");
  };
  const list = (rows, render) => rows.map(render).join("");
  const previous = t("prevStep"),
    next = t("nextStep");
  const trustField = () => field("trust", t("trust"), "number", 50, 'min="0" max="100" required');
  const sourceField = () => field("source", t("source"), "text", "", 'required maxlength="300"');

  const base = "cases/" + view.id;
  let doc = view.document,
    tab = "files",
    page = 0,
    net,
    filters = {},
    preview = null,
    checked = new Set(),
    plugins = [],
    pending = null;
  const grants = (permission) => plugins.filter((x) => x.permission === permission);
  const names = new Map(),
    attachments = new Map();
  const name = (id) => names.get(id) || id;
  const entities = () =>
    [...names.keys()].filter((id) => !attachments.has(id)).map((id) => [id, name(id)]);
  const size = 35;
  const call = (tool, params = {}) =>
    api(base + "/lab/" + tool + "?" + new URLSearchParams({ rev: view.rev, ...params }));
  const read = (k) => root.querySelector(`[name="${k}"]`)?.value?.trim() || "";
  const values = (keys) => Object.fromEntries(keys.split(" ").map((k) => [k, read(k)]));
  const stats = (...pairs) =>
    `<div class="labStats">${list(pairs, ([a, b]) => `<div><small>${esc(a)}</small><strong>${esc(b)}</strong></div>`)}</div>`;
  function pager(rows, render) {
    const start = page * size;
    return (
      list(rows.slice(start, start + size), render) +
      (rows.length > size
        ? `<div class="labLine">${page ? button("page", previous, page - 1) : ""} ${start + 1}…${Math.min(rows.length, start + size)} / ${rows.length} ${rows.length > start + size ? button("page", next, page + 1) : ""}</div>`
        : "")
    );
  }
  modal(
    t("lab") + " · " + doc.name,
    `<div id="lab"><nav>${list(tools, ([k, g, label]) => `<button type="button" data-lab="tab" data-ref="${k}">${icon(g)}${label}</button>`)}</nav><div id="labBody"></div></div>`,
  );
  const root = $("#lab"),
    body = $("#labBody");
  const alive = () => root.isConnected && $("#dialog").open;
  const aliveGuard = () => {
    if (!alive()) throw Error(t("invalid"));
  };
  const cleanup = () => {
    net?.destroy();
    net = null;
  };
  $("#dialog").addEventListener("close", cleanup, { once: true });
  async function save(action, apply) {
    aliveGuard();
    const copy = structuredClone(doc);
    apply(copy);
    view = await commit(copy, action, view.rev);
    doc = view.document;
  }
  function chart(id, rows) {
    const host = body.querySelector("#" + id);
    if (!host || !rows.length) return;
    cleanup();
    const edges = rows.slice(0, 100),
      ids = unique(edges.flatMap((r) => r.slice(0, 2)));
    const color = getComputedStyle(document.body).getPropertyValue("--text").trim();
    net = cytoscape({
      container: host,
      elements: [
        ...ids.map((label, i) => ({ data: { id: "n" + i, label } })),
        ...edges.map(([a, b, label], i) => ({
          data: { id: "e" + i, source: "n" + ids.indexOf(a), target: "n" + ids.indexOf(b), label },
        })),
      ],
      style: [
        {
          selector: "node",
          style: {
            "background-color": "#8374e6",
            label: "data(label)",
            color,
            "font-size": 13,
            "text-margin-y": -6,
            "text-wrap": "ellipsis",
            "text-max-width": 155,
          },
        },
        {
          selector: "edge",
          style: {
            "curve-style": "bezier",
            "target-arrow-shape": "triangle",
            "line-color": "#259f98",
            "target-arrow-color": "#259f98",
            width: 2,
            label: "data(label)",
            color,
            "font-size": 12,
            "text-margin-y": 10,
          },
        },
      ],
      layout: { name: ids.length > 12 ? "grid" : "circle", spacingFactor: 1.15, padding: 35 },
    });
  }
  function files() {
    const scans = doc.scans || {},
      items = Object.entries(scans);
    const devices = unique(
      items
        .map(([, s]) => [s.meta.make, s.meta.model, s.meta.serial].filter(Boolean).join(" "))
        .filter(Boolean),
    );
    const { pairs, limited } = similar(scans);
    const visible = items.filter(([id, s]) =>
      (name(id) + " " + JSON.stringify(s.meta) + " " + s.format)
        .toLowerCase()
        .includes((filters.q || "").toLowerCase()),
    );
    return (
      stats(
        [t("files"), attachments.size],
        [t("scanned"), items.length],
        ["GPS", items.filter(([, s]) => s.lat != null).length],
        [t("devices"), devices.length],
      ) +
      note(t("scanHint")) +
      `<div class="labLine">${button("attach", t("attach"))}${field("offset", t("offset"), "number", filters.offset ?? 0, 'min="-720" max="840"')}${attachments.size ? button("scan", t("scanAll"), "", "primary") : ""}${items.length ? button("mentions", t("reviewFindings")) : ""}</div>` +
      (devices.length ? group(t("devices"), note(devices.join(" · "))) : "") +
      (pairs.length
        ? "<details><summary>" +
          t("similar") +
          " · " +
          pairs.length +
          "</summary>" +
          list(pairs, ([a, b, d, exact]) =>
            note(name(a) + " ↔ " + name(b) + " · " + (exact ? "SHA-256" : "dHash " + d + "/64")),
          ) +
          "</details>"
        : "") +
      warn(limited) +
      `<div class="labLine">${field("q", t("search"), "search", filters.q)}${button("filter", t("search"))}</div>` +
      pager(visible, ([id, s]) =>
        card(
          name(id),
          [
            s.format === "Unknown" ? t("unknown") : s.format,
            s.valid ? t("valid") : t("damaged"),
            s.at && s.at + " UTC",
            s.lat != null && [s.lat, s.lon].join(", "),
            ...s.issues.map((x) => translate("issue." + x, x)),
          ]
            .filter(Boolean)
            .join(" · "),
          `<details><summary>SHA-256 · ${t("hits")} · ${s.mentions.length}</summary><code>${esc(s.sha)}</code>${list(Object.entries(s.meta), ([k, v]) => note(translate("meta." + k, k) + " · " + v))}</details>
    <div class="labLine">${attachments.has(id) ? button("preview", t("files"), attachments.get(id)) : ""}${button("mentions", t("hits"), id)}${s.lat != null ? button("geoView", t("geoView")) : ""}</div>`,
        ),
      )
    );
  }
  function findings() {
    const mentions = Object.entries(doc.scans || {}).flatMap(([id, s]) =>
      s.mentions.map((m, index) => ({ id, index, ...m })),
    );
    const rows = mentions.filter(
      (m) =>
        (!filters.file || m.id === filters.file) &&
        (!filters.kind || filters.kind === m.kind) &&
        m.value.toLowerCase().includes((filters.q || "").toLowerCase()),
    );
    const all = ["", t("everything")];
    return (
      note(t("findingsHint")) +
      `<div class="labLine">${select("file", t("files"), [all, ...Object.keys(doc.scans || {}).map((id) => [id, name(id)])], filters.file)}
    ${select("kind", t("type"), [all, ...unique(mentions.map((m) => m.kind)).map((k) => [k, title(k)])], filters.kind)}${field("q", t("search"), "search", filters.q)}${button("filter", t("search"))}</div>
    <div class="labLine">${rows.length} ${button("all", t("selectPage"))}${button("add", t("addGraph") + " · " + checked.size, "", "primary")}</div>` +
      (pager(rows, (m) => {
        const key = m.id + "|" + m.index;
        return `<article><label class="check"><input type="checkbox" data-mention="${esc(key)}" ${checked.has(key) ? "checked" : ""}><b>${esc(m.value)}</b> · ${esc(title(m.kind))}</label>
      <blockquote>${esc(m.excerpt)}</blockquote>${button("cite", name(m.id) + " · " + citation(m.where), key)}</article>`;
      }) || note(t("noFindings")))
    );
  }
  async function matches() {
    const { pairs, limited } = await call("matches");
    const lookup = new Map(doc.nodes.map((n) => [n.id, n]));
    function compare(id) {
      const n = lookup.get(id),
        p = n.profile || {};
      return card(
        n.label,
        [kindName(doc, n.type), id.slice(0, 8), n.data.source].filter(Boolean).join(" · "),
        note(
          [
            p.full_name,
            ...(p.contacts || []),
            ...(p.organizations || []),
            ...(p.sources || []),
            doc.notes[id],
          ]
            .filter(Boolean)
            .join(" / ")
            .slice(0, 450),
        ),
      );
    }
    return (
      note(t("mergeHint")) +
      warn(limited) +
      group(
        t("candidates") + " · " + pairs.length,
        pager(pairs, ({ a, b, reasons }) =>
          card(
            name(a) + " ↔ " + name(b),
            Object.entries(reasons)
              .map(([k, v]) => title(k) + " · " + v.join(", "))
              .join(" / "),
            `<div class="labGrid">${compare(a)}${compare(b)}</div><div class="labLine">${[a, b].map((id) => button("merge", t("keep") + " " + name(id), [id, id === a ? b : a].join("|"))).join("")}${button("dismiss", t("different"), a + "|" + b)}</div>`,
          ),
        ),
      ) +
      (doc.dismissed?.length ? button("reset", t("resetPairs")) : "")
    );
  }
  const record = (r, remove) =>
    card(
      r.sender + " → " + r.recipient,
      [r.day, fmt(r.amount), r.currency, r.reference, r.source].filter(Boolean).join(" · "),
      remove ? button("delete", t("remove"), "transfers|" + r.id) : "",
    );
  async function finance() {
    const transfers = doc.transfers || [];
    const bar =
      `<div class="labLine">${field("statement", t("bankStatement"), "file", "", 'accept=".csv,.xlsx,.ofx"')}${button("parse", t("previewStatement"), "", "primary")}</div>` +
      note(t("statementHint"));
    if (preview) {
      return (
        bar +
        stats(
          [t("newRows"), preview.rows.length],
          [t("duplicates"), preview.duplicates],
          [t("invalidRows"), preview.invalid.length],
        ) +
        (preview.invalid.length
          ? note(t("skippedRows") + " " + preview.invalid.slice(0, 100).join(", "))
          : "") +
        `<div class="labLine">${preview.rows.length ? button("import", t("importRows"), "", "primary") : ""}${button("cancel", t("cancel"))}</div>` +
        pager(preview.rows, (r) => record(r, false))
      );
    }
    const result = (flows = await call("finance", filters));
    return (
      bar +
      `<div class="labLine">${field("start", t("fromDate"), "date", filters.start)}${field("end", t("toDate"), "date", filters.end)}${select("currency", t("currency"), [["", t("everything")], ...unique(transfers.map((r) => r.currency)).map((k) => [k, k])], filters.currency)}${button("filter", t("search"))}</div>` +
      note(t("flowsHint")) +
      list(result, (r) =>
        group(
          r.currency,
          stats(
            [t("transfers"), r.count],
            [t("turnover"), fmt(r.total)],
            [t("median"), fmt(r.median)],
          ) +
            warn(r.limited || r.flows.length > 100 || r.flags.length > 100) +
            `<div class="labLine">${button("draw", t("showFlows"), r.currency)}</div><div class="labNet" id="flow${r.currency}" hidden></div>` +
            list(
              r.cycles,
              (c, i) =>
                `<details><summary>${esc(c.path.join(" → "))} · ${esc(fmt(c.sent))} → ${esc(fmt(c.returned))} ${r.currency}</summary>${list(c.ids, (id) => record(txById.get(id), false))}</details>`,
            ) +
            list(r.flags.slice(0, 100), ([k, ...rest]) =>
              card(
                title(k),
                rest
                  .map((v, i) =>
                    (k === "amount" && i === 2) || (k === "transit" && (i === 2 || i === 3))
                      ? fmt(v)
                      : v,
                  )
                  .join(" · "),
              ),
            ) +
            `<details><summary>${t("flows")} · ${r.flows.length}</summary>${list(r.flows.slice(0, 100), ([a, b, v]) => note(a + " → " + b + " · " + fmt(v) + " " + r.currency))}</details>`,
        ),
      ) +
      group(
        t("transactions"),
        pager(
          transfers.filter(
            (r) =>
              (!filters.currency || r.currency === filters.currency) &&
              (!filters.start || r.day >= filters.start) &&
              (!filters.end || r.day <= filters.end),
          ),
          (r) => record(r, true),
        ),
      )
    );
  }
  async function corporate() {
    ownership = [];
    const choices = entities();
    if (!choices.length) return note(t("addOwnerFirst"));
    const rootId = filters.root || choices[0][0],
      at = filters.at || day();
    const r = await call("corporate", { root: rootId, at });
    ownership = r.roles;
    const chain = (path) => path.map(name).join(" → ");
    const history = doc.roles || [];
    return (
      `<details ${history.length ? "" : "open"}><summary>${t("newRecord")}</summary><div class="labGrid">${select("owner", t("party"), choices)}${select("company", labels.company, choices, choices[1]?.[0])}${choice("role", ["owner", "parent", "director", "founder"])}${field("share", t("share"), "number", "", "min=0 max=100 step=any")}${field("start", t("since"), "date")}${field("end", t("through"), "date")}${sourceField()}${trustField()}</div>${button("role", t("save"), "", "primary")}</details>
    <div class="labLine">${select("root", t("owner"), choices, rootId)}${field("at", t("asOf"), "date", at)}${button("filter", t("calculate"))}</div>` +
      (r.roles.length ? '<div class="labNet" id="ownership"></div>' : "") +
      warn(r.limited || r.roles.length > 100 || Object.keys(r.totals).length > 100) +
      (r.cycles.length
        ? note(t("circular") + " " + r.cycles.slice(0, 5).map(chain).join(" / "))
        : "") +
      group(
        t("holdings"),
        list(Object.entries(r.totals).slice(0, 100), ([id, sum]) =>
          card(
            name(id) + " · " + percent(sum),
            r.paths
              .filter((x) => x.path.at(-1) === id)
              .map((x) => chain(x.path) + " · " + percent(x.share))
              .join(" / "),
          ),
        ),
      ) +
      group(
        t("sharedAddresses"),
        list(Object.entries(r.addresses), ([address, ids]) =>
          card(address, ids.map(name).join(" · ")),
        ),
      ) +
      note(t("holdingsHint")) +
      group(
        t("history"),
        pager(history, (x) =>
          card(
            name(x.owner) +
              " → " +
              name(x.company) +
              " · " +
              title(x.role) +
              " " +
              percent(x.share),
            [x.start || "…", x.end || "…", x.source, x.trust + "%"].join(" · "),
            `<div class="labLine">${field("end_" + x.id, t("through"), "date", x.end || "")}${button("endRole", t("save"), x.id)}${button("delete", t("remove"), "roles|" + x.id)}</div>`,
          ),
        ),
      )
    );
  }
  const percent = (v) =>
    Number(v).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 8 }) + "%";
  async function conflicts() {
    const choices = entities(),
      claims = doc.claims || [],
      result = await call("conflicts", filters);
    return (
      note(t("conflictHint")) +
      (choices.length
        ? `<details><summary>${t("addClaim")}</summary><div class="labGrid">${select("subject", t("nodes"), choices)}${choice("kind", ["birth", "address", "ownership", "transaction", "statement", "location"])}${field("topic", t("topic"))}${field("value", t("value"), "text", "", "required maxlength=300")}${sourceField()}${trustField()}</div>${button("claim", t("save"), "", "primary")}</details>`
        : "") +
      `<div class="labLine">${field("speed", t("speedLimit"), "number", filters.speed || 900, "min=1 max=10000")}${button("filter", t("check"))}</div>` +
      warn(result.limited) +
      group(
        t("review") + " · " + result.flags.length,
        list(
          result.flags.sort((a, b) => Math.max(0, ...b.trust) - Math.max(0, ...a.trust)),
          (f) =>
            card(
              title(f.kind) + " · " + name(f.subject),
              f.values
                .filter(Boolean)
                .map((v) =>
                  f.kind === "travel"
                    ? String(v).replace(
                        /^([\d.]+) (km|km\/h|min)$/,
                        (_, n, unit) =>
                          fmt(n) +
                          " " +
                          t(unit === "km" ? "km" : unit === "min" ? "minutes" : "kmh"),
                      )
                    : v,
                )
                .join(" / "),
              list(f.sources, (x, i) =>
                note(x + " · " + (f.trust[i] != null ? f.trust[i] + "%" : "?")),
              ),
            ),
        ),
      ) +
      group(
        t("claims"),
        pager(claims, (c) =>
          card(
            name(c.subject) + " · " + title(c.kind) + " · " + c.topic,
            c.value + " / " + c.source + " · " + c.trust + "%",
            button("delete", t("remove"), "claims|" + c.id),
          ),
        ),
      )
    );
  }
  async function audit() {
    const r = await api(base + "/audit?offset=" + page * 100);
    return (
      note(t("auditHint")) +
      `<code>${esc(r.hash || "…")}</code><div class="labLine">${page ? button("page", previous, page - 1) : ""}${r.count} ${r.count > (page + 1) * 100 ? button("page", next, page + 1) : ""}</div>` +
      list(r.rows, (r) =>
        card(
          "#" + r.seq + " · " + actionName(r.action) + " · v" + r.rev,
          r.at + " · " + r.actor,
          (r.changes.length
            ? `<details><summary>${t("changes")} · ${r.changes.length}</summary>${list(r.changes.slice(0, 500), (x) => note(changeName(x)))}${warn(r.changes.length > 500)}</details>`
            : "") + (r.rev !== view.rev ? btn("restore", "rotate-ccw", "restore", "", r.rev) : ""),
        ),
      )
    );
  }
  const permissions = {
    "document.text": t("documentGrant"),
    "statement.columns": t("statementGrant"),
    "network.companieshouse": t("registryGrant"),
  };
  function extensions() {
    return (
      note(t("grantHint")) +
      field("manifest", t("manifest"), "file", "", 'accept=".json"') +
      (pending
        ? card(
            pending.name,
            permissions[pending.permission],
            `<pre>${esc(JSON.stringify(pending.fields, null, 2))}</pre>${button("grant", t("allow"), "", "primary")}`,
          )
        : "") +
      group(
        t("activePlugins"),
        list(plugins, (p, i) =>
          card(p.name, permissions[p.permission], button("revoke", t("revoke"), i)),
        ),
      ) +
      (grants("network.companieshouse").length
        ? `<div class="labLine">${field("companyId", t("companiesHouseId"))}${button("registry", t("openBrowser"))}</div>`
        : "") +
      group(
        t("sampleJson"),
        `<pre>${esc(JSON.stringify({ name: t("invoice"), permission: "document.text", fields: { [t("invoiceId")]: t("invoiceId") + " " } }, null, 2))}</pre>`,
      )
    );
  }
  let txById, ownership, flows;
  const screens = {
    files,
    mentions: findings,
    matches,
    finance,
    corporate,
    conflicts,
    audit,
    plugins: extensions,
  };
  async function display() {
    if (!alive()) return;
    cleanup();
    names.clear();
    attachments.clear();
    for (const n of doc.nodes) {
      names.set(n.id, n.label);
      if (n.data.file_id) attachments.set(n.id, n.data.file_id);
    }
    txById = new Map(doc.transfers?.map((r) => [r.id, r]));
    const label = tools.find((x) => x[0] === tab)[2];
    root
      .querySelectorAll("nav button")
      .forEach((b) => b.classList.toggle("active", b.dataset.ref === tab));
    body.innerHTML = note("…");
    const html = await screens[tab]();
    if (!alive()) return;
    body.innerHTML = `<h2>${esc(label)}</h2>` + html;
    body.scrollTop = 0;
    if (tab === "corporate" && ownership?.length) {
      const ids = unique(ownership.flatMap((r) => [r.company, r.owner]));
      const uniqueName = (id) =>
        ids.some((k) => k !== id && name(id) === name(k))
          ? name(id) + " · " + id.slice(0, 6)
          : name(id);
      chart(
        "ownership",
        ownership
          .slice(0, 100)
          .map((r) => [
            uniqueName(r.owner),
            uniqueName(r.company),
            Number(r.share) ? percent(r.share) : title(r.role),
          ]),
      );
    }
  }
  async function scanAll() {
    const offset = +read("offset");
    filters.offset = offset;
    const ids = [...attachments.keys()],
      results = [];
    for (let i = 0; i < ids.length; i += 10) {
      aliveGuard();
      body.innerHTML =
        note(t("scanning") + " · " + i + " / " + ids.length) +
        `<progress max="${ids.length}" value="${i}"></progress>`;
      const batch = await api(base + "/lab/scan", "POST", {
        rev: view.rev,
        nodes: ids.slice(i, i + 10),
        offset,
        plugins: grants("document.text"),
      });
      results.push(...Object.entries(batch));
    }
    await save("scan", (d) => {
      d.scans ??= {};
      const targets = new Set(d.nodes.filter((n) => n.type === "profile").map((n) => n.id));
      for (const [id, s] of results) {
        recordScan(d, id, s);
        const event = d.events.find((e) => e.id === "meta:" + attachments.get(id));
        if (event)
          for (const e of d.edges)
            if (e.target === id && targets.has(e.source) && !event.nodes.includes(e.source))
              event.nodes.push(e.source);
      }
    });
  }
  async function action(k, ref) {
    if (k === "tab" || k === "mentions") {
      tab = k === "tab" ? ref : k;
      page = 0;
      filters = k === "mentions" && ref ? { file: ref } : {};
      checked.clear();
      preview = null;
    } else if (k === "page") page = +ref;
    else if (k === "filter") {
      filters = Object.fromEntries(
        Object.entries(
          values(
            {
              mentions: "q file kind",
              files: "q offset",
              finance: "start end currency",
              corporate: "at root",
              conflicts: "speed",
            }[tab],
          ),
        ).filter(([, v]) => v),
      );
      page = 0;
    } else if (["attach", "preview", "geoView"].includes(k)) {
      $("#dialog").close();
      return run(k, ref);
    } else if (k === "cite") {
      const [id, index] = ref.split("|"),
        m = doc.scans[id].mentions[index];
      const article = body.querySelector("article[data-citation]");
      article?.remove();
      const p = +m.where.match(/^p\.(\d+)/)?.[1];
      body.insertAdjacentHTML(
        "afterbegin",
        `<article data-citation><b>${esc(name(id))} · ${esc(citation(m.where))}</b><blockquote>${esc(m.excerpt)}</blockquote>${attachments.has(id) ? button("preview", t("files"), attachments.get(id)) : ""}</article>`,
      );
      body.scrollTop = 0;
      if (p && doc.scans[id].format === "PDF" && attachments.has(id)) {
        const url = await fileURL(base + "/files/" + attachments.get(id) + "?preview=true");
        if (alive())
          body
            .querySelector("[data-citation]")
            .insertAdjacentHTML(
              "beforeend",
              `<iframe title="PDF" src="${esc(url)}#page=${p}"></iframe>`,
            );
      }
      return;
    } else if (k === "scan") await scanAll();
    else if (k === "all") {
      for (const box of body.querySelectorAll("[data-mention]")) {
        box.checked = true;
        checked.add(box.dataset.mention);
      }
      count();
      return;
    } else if (k === "add") {
      if (!checked.size) throw Error(t("invalid"));
      await save("extract", (d) =>
        promote(
          d,
          [...checked].map((key) => {
            const [id, index] = key.split("|");
            return { id, index };
          }),
          title,
          citation,
        ),
      );
      checked.clear();
    } else if (k === "merge" || k === "dismiss") {
      const [a, b] = ref.split("|");
      if (k === "merge" && !confirm(t("mergePrompt") + " " + name(a) + "?")) return;
      await save(k, (d) => {
        if (k === "dismiss") (d.dismissed ??= []).push([a, b]);
        else if (!mergeNodes(d, a, b)) throw Error(t("checkRoles"));
      });
    } else if (k === "reset") await save("dismiss", (d) => (d.dismissed = []));
    else if (k === "parse") {
      const file = root.querySelector("[name=statement]").files[0];
      if (!file) throw Error(t("invalid"));
      const data = new FormData();
      data.append("file", file);
      data.append("rev", view.rev);
      data.append("plugins", JSON.stringify(grants("statement.columns")));
      const res = await api(base + "/lab/statement", "POST", data);
      const rows = res.rows.filter((r) => !txById.has(r.id));
      preview = { rows, invalid: res.invalid, duplicates: res.rows.length - rows.length };
      page = 0;
    } else if (k === "cancel") {
      preview = null;
      page = 0;
    } else if (k === "import") {
      await save("statement", (d) => (d.transfers = [...(d.transfers || []), ...preview.rows]));
      preview = null;
      page = 0;
      filters = {};
    } else if (k === "draw") {
      const el = body.querySelector("#flow" + ref);
      body.querySelectorAll(".labNet").forEach((x) => (x.hidden = true));
      el.hidden = false;
      chart(
        "flow" + ref,
        flows.find((f) => f.currency === ref).flows.map(([a, b, v]) => [a, b, fmt(v)]),
      );
      el.scrollIntoView({ block: "center" });
      return;
    } else if (k === "claim" || k === "role") {
      const controls = body.querySelectorAll(".labGrid input");
      for (const el of controls) if (!el.reportValidity()) return;
      if (k === "role") {
        const r = values("owner company role share start end source trust");
        const needsShare = ["owner", "parent"].includes(r.role);
        if (r.owner === r.company || needsShare !== Number(r.share) > 0)
          throw Error(t("invalidRole"));
        await save("ownership", (d) =>
          (d.roles ??= []).push({
            ...r,
            id: uid(),
            share: r.share || 0,
            start: r.start || null,
            end: r.end || null,
          }),
        );
        filters.root = r.owner;
      } else {
        const r = values("subject kind topic value source trust");
        await save("claim", (d) => (d.claims ??= []).push({ ...r, id: uid() }));
      }
    } else if (k === "endRole") {
      const value = read("end_" + ref);
      await save("ownership", (d) => (d.roles.find((r) => r.id === ref).end = value || null));
    } else if (k === "delete") {
      const [key, id] = ref.split("|");
      if (!confirm(t("deleteRecord"))) return;
      await save(
        { transfers: "statement", roles: "ownership", claims: "claim" }[key],
        (d) => (d[key] = d[key].filter((x) => x.id !== id)),
      );
      page = 0;
    } else if (k === "grant") {
      if (plugins.length >= 8) throw Error(t("limit"));
      plugins.push(pending);
      pending = null;
    } else if (k === "revoke") plugins.splice(+ref, 1);
    else if (k === "registry") {
      const id = read("companyId").toUpperCase();
      if (!/^[A-Z0-9]{8}$/.test(id)) throw Error(t("invalid"));
      const url = "https://find-and-update.company-information.service.gov.uk/company/" + id;
      if (confirm(t("sendRegistry") + " " + url)) window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    await display();
  }
  function count() {
    body.querySelector('[data-lab="add"]').textContent = t("addGraph") + " · " + checked.size;
  }
  async function busy(fn) {
    if (root.inert) return;
    root.inert = true;
    try {
      await fn();
    } catch (e) {
      if (alive()) {
        if (!body.querySelector("h2")) body.innerHTML = note(e.message);
        notify(e.message);
      }
    } finally {
      root.inert = false;
    }
  }
  root.onclick = (e) => {
    const b = e.target.closest("[data-lab]");
    if (b) busy(() => action(b.dataset.lab, b.dataset.ref));
  };
  root.onchange = (e) => {
    const input = e.target;
    if (input.hasAttribute("data-mention")) {
      if (input.checked) checked.add(input.dataset.mention);
      else checked.delete(input.dataset.mention);
      count();
    }
    if (input.name === "manifest" && input.files.length)
      busy(async () => {
        const f = input.files[0];
        if (f.size > 16384) throw Error(t("invalid"));
        let manifest;
        try {
          manifest = JSON.parse(await f.text());
        } catch {
          throw Error(t("invalidManifest"));
        }
        if (!manifest || Array.isArray(manifest) || typeof manifest !== "object")
          throw Error(t("invalidManifest"));
        const { name, permission, fields = {} } = manifest;
        const valid = (x) => typeof x === "string" && x.trim() && x.length <= 300;
        if (
          Object.keys(manifest).some((x) => !["name", "permission", "fields"].includes(x)) ||
          !valid(name) ||
          !valid(permission) ||
          !Object.hasOwn(permissions, permission) ||
          !fields ||
          typeof fields !== "object" ||
          Array.isArray(fields) ||
          Object.keys(fields).length > 12 ||
          Object.entries(fields).some(([k, v]) => !valid(k) || !valid(v))
        )
          throw Error(t("invalid"));
        pending = { name, permission, fields };
        await display();
      });
  };
  busy(display);
}
