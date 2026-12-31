import { t } from "../i18n.js";
import { inputField, updateDate, $, esc, icon, options, modal } from "./ui.js";
import { adjacency, metrics, paths, snapshot } from "./network.js";

const palette = ["#8171ed", "#20a78b", "#de9241", "#d76583", "#438ccd", "#9d5bbe", "#bf8455"];
const pageSize = 30;
export function insights(doc, g, { at = "", step } = {}, preselected = []) {
  const names = new Map(doc.nodes.map((n) => [n.id, n.label]));
  const keys = ["keyNodes", "communities", "connectors", "cycles", "routes"];
  const glyphs = ["star", "layers", "git-fork", "rotate-ccw", "route"];
  modal(
    t("analysis"),
    `<div id="insights">
    <div id="networkControls"><label>${t("at")}${inputField("date", at.slice(0, 10), 'id="asOf"')}</label>
    ${inputField("time", at.slice(11) || "23:59", 'id="asTime" aria-label="UTC"')}<small id="atStep">${step === 0 ? t("initial") : ""}</small>
    <button id="wholeCase" type="button">${t("wholeCase")}</button><span class="grow"></span><small id="networkCount"></small></div>
    <div id="networkTabs">${keys.map((k, i) => `<button type="button" data-stat="${k}">${icon(glyphs[i])}${t(k)}</button>`).join("")}</div>
    <div class="networkGrid"><aside><div id="explain"></div><div id="pathFilter" hidden>
      <label>${t("startNode")}<select id="pathSource">${options([...names], preselected[0])}</select></label>
      <label>${t("endNode")}<select id="pathTarget">${options([...names], preselected[1] || doc.nodes[1]?.id)}</select></label>
      <label>${t("depth")}<input id="depth" type="number" value="4" min="1" max="12"></label>
      <label class="check"><input type="checkbox" id="direction">${t("direction")}</label>
      <button type="button" class="primary" id="runPaths">${icon("search")}${t("search")}</button></div>
      <div id="statRows"></div><button hidden id="showMore" type="button">${t("showMore")}</button></aside>
      <div class="networkCanvas"><div id="net"></div><button type="button" id="netFit" aria-label="${t("fit")}">${icon("focus")}</button></div></div></div>`,
  );
  const root = $("#insights"),
    rows = $("#statRows"),
    more = $("#showMore");
  let graph,
    analysis,
    active = keys[0],
    ticket = 0;
  const cy = cytoscape({
    container: $("#net"),
    style: g.cy.style().json(),
    layout: { name: "preset" },
    autoungrabify: true,
    autounselectify: true,
    minZoom: 0.03,
    maxZoom: 3,
  });
  const fit = () => {
    cy.resize();
    if (!cy.nodes().length) return;
    cy.fit(cy.elements(), 40);
    if (cy.zoom() > 1.4) cy.zoom(1.4);
    cy.center();
  };
  const observer = new ResizeObserver(fit);
  observer.observe($("#net"));
  const dialog = $("#dialog");
  const cleanup = () => {
    ++ticket;
    observer.disconnect();
    cy.destroy();
    watch.disconnect();
    dialog.removeEventListener("close", cleanup);
  };
  const watch = new MutationObserver(() => {
    if (!root.isConnected) cleanup();
  });
  watch.observe(dialog, { childList: true });
  dialog.addEventListener("close", cleanup);
  $("#netFit").onclick = fit;
  function choose(el, ids, route = false) {
    rows.querySelector(".active")?.classList.remove("active");
    el.classList.add("active");
    const picked = new Set(ids),
      edges = new Set();
    if (route) for (let i = 1; i < ids.length; i++) edges.add(ids[i - 1] + "|" + ids[i]);
    cy.batch(() => {
      cy.elements().removeClass("hit dim");
      const hit = cy.nodes().filter((n) => picked.has(n.id()));
      const directed = active === "routes" && $("#direction").checked;
      const lines = cy.edges().filter((e) => {
        const a = e.data("source"),
          b = e.data("target");
        return route
          ? edges.has(a + "|" + b) ||
              ((!directed || e.data("bidirectional")) && edges.has(b + "|" + a))
          : picked.has(a) && picked.has(b);
      });
      const visible = hit.union(lines);
      cy.elements().not(visible).addClass("dim");
      visible.addClass("hit");
    });
  }
  function entry(name, caption, ids, color, route = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = `<i style="background:${color}"></i><span>${esc(name)}<small>${esc(caption)}</small></span>`;
    button.onclick = () => choose(button, ids, route);
    rows.append(button);
  }
  function routeEntry(ids, i) {
    entry(
      ids.map((id) => names.get(id)).join(" → "),
      "#" + (i + 1) + " · " + t("edges") + " " + (ids.length - 1),
      ids,
      palette[i % palette.length],
      true,
    );
  }
  function empty() {
    if (!rows.childElementCount) rows.textContent = t("empty");
  }
  function search() {
    const seq = ++ticket;
    const depth = $("#depth"),
      a = $("#pathSource").value,
      b = $("#pathTarget").value;
    if (!depth.value || !depth.reportValidity() || a === b) {
      rows.textContent = t("invalid");
      more.hidden = true;
      return;
    }
    const iterator = paths(adjacency(graph, $("#direction").checked), a, b, +depth.value);
    rows.replaceChildren();
    cy.elements().removeClass("hit dim");
    let i = 0;
    async function batch() {
      more.hidden = true;
      const end = i + pageSize;
      while (i < end && seq === ticket && root.isConnected) {
        const { done, value } = iterator.next();
        if (done) {
          empty();
          return;
        }
        if (!value) {
          await new Promise((r) => requestAnimationFrame(r));
          continue;
        }
        routeEntry(value, i++);
        if (i === 1) rows.firstElementChild.click();
      }
      if (seq === ticket) more.hidden = false;
    }
    more.onclick = batch;
    batch();
  }
  $("#runPaths").onclick = search;
  $("#pathFilter").oninput = () => {
    ticket++;
    more.hidden = true;
    rows.replaceChildren();
    cy.elements().removeClass("hit dim");
  };
  function show(key) {
    ticket++;
    active = key;
    for (const b of root.querySelectorAll("[data-stat]"))
      b.classList.toggle("active", b.dataset.stat === key);
    cy.elements().removeClass("hit dim");
    $("#pathFilter").hidden = key !== "routes";
    $("#explain").textContent = t(key + "Help");
    more.hidden = true;
    rows.replaceChildren();
    if (key === "routes") return;
    const { adj, groups, rank, connectors, cycle, cycles } = analysis;
    const count = {
      keyNodes: rank.length,
      communities: groups.length,
      connectors: connectors.length,
      cycles,
    }[key];
    let i = 0;
    function page() {
      const end = Math.min(i + pageSize, count);
      for (; i < end; i++) {
        if (key === "communities") {
          const ids = groups[i];
          entry(
            t("group") + " " + (i + 1) + " · " + ids.length,
            ids
              .slice(0, 6)
              .map((id) => names.get(id))
              .join(", ") + (ids.length > 6 ? "…" : ""),
            ids,
            palette[i % palette.length],
          );
        } else if (key === "cycles") routeEntry(cycle(i), i);
        else {
          const id = key === "keyNodes" ? rank[i][0] : connectors[i].id;
          const note =
            key === "keyNodes"
              ? "PageRank " +
                (100 * rank[i][1]).toLocaleString(document.documentElement.lang, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }) +
                "% · " +
                t("neighbors") +
                " " +
                adj.get(id).size
              : (connectors[i].cut ? t("cutPoint") + " · " : "") +
                t("otherGroups") +
                " " +
                connectors[i].external;
          entry(names.get(id), note, [id, ...adj.get(id)], cy.getElementById(id).data("color"));
        }
      }
      more.hidden = i >= count;
      empty();
    }
    more.onclick = page;
    page();
  }
  function refresh() {
    const day = $("#asOf").value,
      time = $("#asTime").value || "23:59";
    graph = snapshot(doc, day ? day + "T" + time : "", step);
    analysis = metrics(graph);
    const colors = new Map();
    analysis.groups.forEach((group, i) =>
      group.forEach((id) => colors.set(id, palette[i % palette.length])),
    );
    const selected = new Set(graph.edges.map((e) => e.id));
    const elements = g.cy
      .elements()
      .filter((el) => el.isNode() || selected.has(el.id()))
      .map((el) => ({
        group: el.group(),
        data: { ...el.data(), ...(el.isNode() ? { color: colors.get(el.id()) } : {}) },
        position: el.isNode() ? { ...el.position() } : undefined,
        classes: document.body.classList.contains("light") ? "light" : "",
      }));
    cy.elements().remove();
    cy.add(elements);
    fit();
    $("#networkCount").textContent =
      t("nodes") +
      " " +
      graph.nodes.length +
      " · " +
      t("edges") +
      " " +
      graph.edges.length +
      " · " +
      t("groups") +
      " " +
      analysis.groups.length +
      " · " +
      t("cycles") +
      " " +
      analysis.cycles;
    show(active);
  }
  function byDate() {
    step = undefined;
    $("#atStep").textContent = "";
    refresh();
  }
  $("#asOf").onchange = byDate;
  $("#asTime").onchange = byDate;
  $("#wholeCase").onclick = () => {
    $("#asOf").value = "";
    $("#asTime").value = "23:59";
    updateDate($("#asOf"));
    updateDate($("#asTime"));
    byDate();
  };
  for (const b of root.querySelectorAll("[data-stat]")) b.onclick = () => show(b.dataset.stat);
  refresh();
}
