import { $, esc, icon, btn, options, field, area, modal, notify } from "./ui.js";
import { edgeCaption } from "./entities.js";
import { t } from "../i18n.js";
import { cleanReferences, ordered, connectionsAt } from "./chronology.js";
import { createAtlas, mapData, cityList } from "./atlas.js";

const stamp = (e) => e.at.replace("T", " · ") + " UTC";
const labelOf = (doc, e, nodes) =>
  nodes.get(e.source) +
  (e.bidirectional ? " ↔ " : " → ") +
  nodes.get(e.target) +
  " · " +
  edgeCaption(doc, e);

function eventForm(doc, item, coords, save) {
  const values = item || {};
  const nodes = new Map(doc.nodes.map((n) => [n.id, n.label]));
  const cityField = field(
    "place",
    values.place,
    "text",
    'maxlength="250" list="cities" autocomplete="off"',
  );
  const selected = new Set(values.nodes),
    begins = new Set(values.starts),
    ends = new Set(values.ends);
  const nodeRows = doc.nodes
    .map(
      (n) =>
        `<label class="check"><input type="checkbox" name="participants" value="${esc(n.id)}" ${selected.has(n.id) ? "checked" : ""}>${esc(n.label)}</label>`,
    )
    .join("");
  const edgeRows = doc.edges
    .map(
      (e) =>
        `<label class="edgeChange"><span>${esc(labelOf(doc, e, nodes))}</span><select name="transition" data-edge="${esc(e.id)}">${options(
          ["noChange", "starts", "ends"].map((x) => [x, t(x)]),
          begins.has(e.id) ? "starts" : ends.has(e.id) ? "ends" : "noChange",
        )}</select></label>`,
    )
    .join("");
  modal(
    t(item ? "eventEdit" : "eventAdd"),
    field("eventName", values.title, "text", 'required maxlength="200"') +
      field(
        "at",
        values.at || new Date().toISOString().slice(0, 16),
        "datetime-local",
        'required min="0001-01-01T00:00" max="9999-12-31T23:59"',
      ) +
      cityField +
      '<datalist id="cities"></datalist>' +
      '<div class="pair">' +
      field("lat", coords?.lat ?? values.lat ?? "", "number", 'min="-90" max="90" step="any"') +
      field("lon", coords?.lon ?? values.lon ?? "", "number", 'min="-180" max="180" step="any"') +
      "</div>" +
      field("trust", values.trust ?? "", "number", 'min="0" max="100"') +
      area("note", values.note) +
      (nodeRows
        ? `<details class="targets"><summary>${t("nodes")} · ${selected.size}</summary><div>${nodeRows}</div></details>`
        : "") +
      (edgeRows
        ? `<details class="targets"><summary>${t("edges")} · ${begins.size + ends.size}</summary><small>${t("eventHint")}</small><div>${edgeRows}</div></details>`
        : ""),
    (f, form) => {
      if (
        !f.eventName.trim() ||
        Boolean(f.lat) !== Boolean(f.lon) ||
        (!item && doc.events.length >= 10000)
      )
        throw Error(t("invalid"));
      const event = {
        id: item?.id || crypto.randomUUID(),
        title: f.eventName.trim(),
        at: f.at,
        trust: f.trust === "" ? null : +f.trust,
        place: f.place.trim(),
        note: f.note,
        lat: f.lat === "" ? null : +f.lat,
        lon: f.lon === "" ? null : +f.lon,
        nodes: new FormData(form).getAll("participants"),
        starts: [],
        ends: [],
      };
      for (const s of form.querySelectorAll("select[data-edge]"))
        if (s.value !== "noChange") event[s.value].push(s.dataset.edge);
      save(event);
    },
  );
  const city = $("#dialog input[name=place]"),
    choices = $("#cities");
  cityList()
    .then((rows) => {
      if (!city.isConnected) return;
      const all = new Map(rows.map(([name, iso, lat, lon]) => [name + ", " + iso, [lat, lon]]));
      city.oninput = () => {
        const value = city.value,
          lower = value.trim().toLowerCase();
        if (all.has(value)) {
          const [lat, lon] = all.get(value);
          $("#dialog [name=lat]").value = lat;
          $("#dialog [name=lon]").value = lon;
        } else
          choices.innerHTML =
            lower.length < 2
              ? ""
              : Array.from(all.keys())
                  .filter((x) => x.toLowerCase().includes(lower))
                  .slice(0, 15)
                  .map((x) => `<option value="${esc(x)}"></option>`)
                  .join("");
      };
    })
    .catch(() => notify(t("error")));
}

function replay(container, g, doc, events) {
  const elements = g.cy.elements().map((el) => ({
    group: el.group(),
    data: { ...el.data() },
    position: el.isNode() ? el.position() : undefined,
    classes: document.body.classList.contains("light") ? "light" : "",
  }));
  const cy = cytoscape({
    container,
    elements,
    style: g.cy.style().json(),
    layout: { name: "preset", fit: false },
    autoungrabify: true,
    autounselectify: true,
    minZoom: 0.07,
    maxZoom: 3,
  });
  const fit = () => {
    cy.resize();
    if (cy.nodes().length) {
      cy.fit(cy.nodes(), 68);
      if (cy.zoom() > 1.4) cy.zoom(1.4);
      cy.center(cy.nodes());
    }
  };
  fit();
  const watcher = new ResizeObserver(fit);
  watcher.observe(container);
  return {
    fit,
    destroy() {
      watcher.disconnect();
      cy.destroy();
    },
    update(step) {
      const active = connectionsAt(doc.edges, events, step);
      const current = events[step - 1];
      cy.batch(() => {
        cy.elements().removeClass("hit");
        cy.edges().forEach((e) => {
          e.style("display", active.has(e.id()) ? "element" : "none");
        });
        if (current) {
          for (const id of [...current.nodes, ...current.starts])
            cy.getElementById(id).addClass("hit");
        }
      });
      return `${icon("git-fork")} ${active.size} / ${doc.edges.length} · ${t("edges")}`;
    },
  };
}

export function createExplorer(g, getDoc, change) {
  const root = $("#explorer");
  let mode = null,
    stage = null,
    events = [],
    step = 0,
    clock,
    route = true,
    serial = 0;
  function mark(key) {
    for (const el of document.querySelectorAll("#modes [data-action]"))
      el.classList.toggle("active", el.dataset.action === key);
  }
  function stop() {
    clearInterval(clock);
    clock = null;
    const button = $("#playControl");
    if (button) button.innerHTML = btn("play", "play");
  }
  function close() {
    ++serial;
    stop();
    stage?.destroy();
    stage = null;
    events = [];
    mode = null;
    step = 0;
    root.hidden = true;
    root.replaceChildren();
    if (getDoc()) $("#work").hidden = false;
    mark("graphView");
  }
  function render(next, follow = true) {
    if (!stage) return;
    step = Math.max(0, Math.min(events.length, next));
    const item = events[step - 1],
      doc = getDoc();
    const stat = stage.update(step, route, follow);
    $("#stepStats").innerHTML = stat;
    $("#position").value = step;
    $("#stepIndex").textContent = step + " / " + events.length;
    $("#stepDate").textContent = item ? stamp(item) : t("initial");
    const names = new Map(doc.nodes.map((n) => [n.id, n.label]));
    const lines = new Map(doc.edges.map((e) => [e.id, labelOf(doc, e, names)]));
    $("#eventDetails").innerHTML = item
      ? `<div class="row"><strong>${esc(item.title)}</strong><span class="grow"></span>${btn("eventEdit", "pencil")}${btn("eventDelete", "trash", "", "quiet danger")}</div>
    ${item.place || item.lat != null ? `<small>${esc(item.place)} ${item.lat != null ? esc(item.lat + ", " + item.lon) : t("noCoords")}</small>` : ""}
    ${item.note ? `<p>${esc(item.note)}</p>` : ""}
    ${item.nodes.length ? `<small>${item.nodes.map((id) => esc(names.get(id))).join(" · ")}</small>` : ""}
    ${["starts", "ends"].map((k) => item[k].map((id) => `<div class="${k}">${k === "starts" ? "+" : "−"} ${esc(lines.get(id))}</div>`).join("")).join("")}`
      : `<small>${t("eventHint")}</small>`;
    $("#eventList .active")?.classList.remove("active");
    const el = $('#eventList [data-value="' + step + '"]');
    el?.classList.add("active");
    if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (step === events.length) stop();
  }
  function choose(n) {
    stop();
    render(n);
  }
  function edit(item = null, coords = null) {
    stop();
    const doc = getDoc();
    eventForm(doc, item, coords, (updated) => {
      if (doc !== getDoc()) throw Error(t("conflict"));
      change(
        "edit",
        () => {
          if (item) Object.assign(item, updated);
          else doc.events.push(updated);
        },
        false,
      );
      show(mode, ordered(doc).findIndex((e) => e.id === updated.id) + 1);
    });
  }
  async function show(next, at) {
    const doc = getDoc(),
      map = next === "geoView",
      preserve = mode ? step : null;
    const call = ++serial;
    stop();
    if (map) await mapData();
    if (call !== serial || doc !== getDoc()) return;
    close();
    mode = next;
    mark(mode);
    events = ordered(doc);
    step = at ?? preserve ?? events.length;
    $("#work").hidden = true;
    root.hidden = false;
    root.innerHTML = `<div class="eventSide"><div class="row"><h2>${t("events")} · ${events.length}</h2><span class="grow"></span>${btn("eventAdd", "plus", "eventAdd", "primary")}</div>
    <div id="eventList">${events.map((e, i) => `<button data-action="eventSelect" data-value="${i + 1}"><span class="sequence">${i + 1}</span><span><small>${esc(stamp(e))}</small><b>${esc(e.title)}</b><small>${esc(e.place) || (map && e.lat == null ? t("noCoords") : "")}</small></span></button>`).join("") || `<p>${t("emptyEvents")}</p>`}</div><div id="eventDetails"></div></div>
    <div class="eventMain"><div id="scene"></div>
    <div class="sceneTools"><span id="stepStats"></span>${map ? btn("route", "route", "route", route ? "active" : "") : ""}${btn("sceneFit", "focus")}</div>
    ${map ? `<div class="mapFooter"><span>${t("mapHint")}</span><small>Leaflet · Natural Earth · <a target="_blank" rel="noopener noreferrer" href="/static/atlas/LICENSES.txt">SimpleMaps CC BY 4.0</a></small></div>` : ""}
    <div class="scrub"><div class="row">${btn("prevStep", "skip-back")}<span id="playControl">${btn("play", "play")}</span>${btn("nextStep", "skip-forward")}<span id="stepDate"></span><span class="grow"></span><small id="stepIndex"></small></div><input id="position" type="range" min="0" max="${events.length}" step="1" aria-label="${t("chronology")}"></div></div>`;
    $("#position").oninput = (e) => choose(+e.target.value);
    stage = map
      ? createAtlas($("#scene"), events, (coords) => edit(null, coords), choose, doc)
      : replay($("#scene"), g, doc, events);
    render(step, false);
  }
  function handle(k, v) {
    if (!mode) return false;
    switch (k) {
      case "eventAdd":
        edit();
        break;
      case "eventEdit":
        edit(events[step - 1]);
        break;
      case "eventDelete": {
        stop();
        const doc = getDoc(),
          item = events[step - 1];
        modal(
          t("remove"),
          `<p>${t("removeEvent")}</p>`,
          () => {
            change(
              "delete",
              () => {
                doc.events = doc.events.filter((e) => e.id !== item.id);
                cleanReferences(doc);
              },
              false,
            );
            show(mode, Math.max(0, step - 1));
          },
          "remove",
        );
        break;
      }
      case "eventSelect":
        choose(+v);
        break;
      case "route":
        route = !route;
        $("#explorer [data-action=route]").classList.toggle("active", route);
        render(step, false);
        break;
      case "sceneFit":
        stage.fit();
        break;
      case "prevStep":
        choose(step - 1);
        break;
      case "nextStep":
        choose(step + 1);
        break;
      case "play":
        if (!events.length) return true;
        if (step >= events.length) render(0);
        if (clock) break;
        $("#playControl").innerHTML = btn("pause", "pause");
        clock = setInterval(() => render(step + 1), 1600);
        break;
      case "pause":
        stop();
        break;
      default:
        return false;
    }
    return true;
  }
  return {
    show,
    close,
    handle,
    stop,
    active: () => Boolean(mode),
    moment: () => (mode ? { at: events[step - 1]?.at || "", step } : {}),
  };
}
