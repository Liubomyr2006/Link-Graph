import { edgeCaption } from "./entities.js";
import { $, icon, esc } from "./ui.js";

export const types = {
  input: "circle-dot",
  username: "user",
  profile: "user",
  email: "mail",
  domain: "globe",
  repository: "git-branch",
  dns: "server",
  file: "file",
  folder: "folder",
  image: "image",
  link: "link",
};
export const colors = {
  input: "#6985ed",
  profile: "#9870e3",
  username: "#8366ee",
  email: "#db7746",
  domain: "#278eaa",
  repository: "#4973cf",
  dns: "#458cd6",
  file: "#21856e",
  folder: "#c28c2d",
  image: "#c45483",
  link: "#188974",
};
export const relations = {
  related: "#8794b2",
  supports: "#29b795",
  contradicts: "#f26677",
  possible: "#d49b47",
  owns: "#9483ea",
};
const image = (key) =>
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(icon(key, "white").replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'));
const icons = Object.fromEntries(Object.entries(types).map(([k, v]) => [k, image(v)]));

export function graph(events) {
  const cy = cytoscape({
    container: $("#cy"),
    minZoom: 0.07,
    maxZoom: 3,
    boxSelectionEnabled: true,
    style: [
      {
        selector: "node",
        style: {
          label: "data(caption)",
          "font-family": "Segoe UI, sans-serif",
          "font-size": 12,
          "font-weight": 500,
          "background-color": "data(color)",
          color: "#c6d2e6",
          "text-valign": "bottom",
          "text-margin-y": 8,
          "background-image": "data(icon)",
          "background-width": "50%",
          "background-height": "50%",
          width: "data(size)",
          height: "data(size)",
          "border-width": 2,
          "border-color": "#ffffff",
          "border-opacity": 0.25,
          "text-wrap": "ellipsis",
          "text-max-width": "170px",
        },
      },
      {
        selector: 'node[portrait = "yes"]',
        style: { "background-width": "100%", "background-height": "100%" },
      },
      {
        selector: 'node[pin = "yes"]',
        style: { "border-style": "double", "border-width": 5, "border-opacity": 1 },
      },
      {
        selector: "edge",
        style: {
          label: "data(label)",
          "font-size": 10,
          "text-rotation": "autorotate",
          "text-margin-y": -9,
          "curve-style": "bezier",
          "target-arrow-shape": "triangle",
          "line-color": "data(color)",
          "target-arrow-color": "data(color)",
          "source-arrow-color": "data(color)",
          width: 1.7,
          color: "#a2afc8",
          "text-wrap": "ellipsis",
          "text-max-width": "150px",
        },
      },
      { selector: 'edge[both = "yes"]', style: { "source-arrow-shape": "triangle" } },
      { selector: 'edge[relation = "possible"]', style: { "line-style": "dashed" } },
      {
        selector: ":selected,.hit",
        style: {
          "overlay-color": "#8577ff",
          "overlay-opacity": 0.28,
          "overlay-padding": 9,
          "border-color": "#9e94ff",
          "border-opacity": 1,
          "border-width": 3,
          "line-color": "#9d90ff",
        },
      },
      { selector: "edge:selected,edge.hit", style: { width: 4 } },
      { selector: ".dim", style: { opacity: 0.12 } },
      { selector: ".light", style: { color: "#233353" } },
    ],
  });
  let muted = false,
    dragSource,
    frame;
  const selected = () => cy.$(":selected").map((x) => x.id());
  function set(doc, focus = [], fit = false) {
    const custom = new Map((doc.types || []).map((x) => [x.id, x]));
    muted = true;
    cy.batch(() => {
      cy.elements().remove();
      const ids = new Set(focus);
      cy.add([
        ...doc.nodes.map((n, i) => ({
          data: {
            id: n.id,
            caption: n.label,
            icon: n.profile?.photo || icons[n.type] || image(custom.get(n.type)?.icon),
            portrait: n.profile?.photo ? "yes" : "no",
            color: n.data.color || colors[n.type],
            pin: n.data.pinned ? "yes" : "no",
            size: n.data.size || 46,
          },
          locked: n.data.pinned,
          selected: ids.has(n.id),
          position: n.position || { x: (i % 6) * 160, y: Math.floor(i / 6) * 120 },
        })),
        ...doc.edges.map((e) => ({
          data: {
            ...e,
            label: !e.label && !e.caption && e.relation === "related" ? "" : edgeCaption(doc, e),
            color: custom.get(e.relation)?.color || relations[e.relation || "related"],
            both: e.bidirectional ? "yes" : "no",
          },
          selected: ids.has(e.id),
        })),
      ]);
      cy.elements().toggleClass("light", document.body.classList.contains("light"));
    });
    muted = false;
    if (fit) fitAll();
    redraw();
  }
  function fitAll() {
    cy.resize();
    if (cy.nodes().length) {
      cy.fit(cy.elements(), 86);
      if (cy.zoom() > 1.4) {
        cy.zoom(1.4);
        cy.center();
      }
    } else cy.reset();
    redraw();
  }
  function redraw() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }
  const canvas = $("#map");
  let project, unproject;
  function draw() {
    canvas.hidden = cy.nodes().length < 2;
    if (canvas.hidden) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 320, 192);
    const b = cy.elements().boundingBox(),
      v = cy.extent();
    const s = Math.min(288 / b.w, 160 / b.h),
      x = 160 - (s * (b.x1 + b.x2)) / 2,
      y = 96 - (s * (b.y1 + b.y2)) / 2;
    project = (p) => [x + p.x * s, y + p.y * s];
    unproject = ([a, b]) => ({ x: (a - x) / s, y: (b - y) / s });
    ctx.strokeStyle = "#7d8ca6";
    cy.edges().forEach((e) => {
      ctx.beginPath();
      ctx.moveTo(...project(e.source().position()));
      ctx.lineTo(...project(e.target().position()));
      ctx.stroke();
    });
    cy.nodes().forEach((n) => {
      ctx.fillStyle = n.data("color");
      ctx.beginPath();
      ctx.arc(...project(n.position()), 5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = "#8577ff22";
    ctx.strokeStyle = "#9389eb";
    ctx.lineWidth = 2;
    ctx.fillRect(x + v.x1 * s, y + v.y1 * s, v.w * s, v.h * s);
    ctx.strokeRect(x + v.x1 * s, y + v.y1 * s, v.w * s, v.h * s);
  }
  canvas.onclick = (e) => {
    const p = unproject([
      (e.offsetX * 320) / canvas.clientWidth,
      (e.offsetY * 192) / canvas.clientHeight,
    ]);
    cy.pan({ x: cy.width() / 2 - p.x * cy.zoom(), y: cy.height() / 2 - p.y * cy.zoom() });
  };
  cy.on("pan zoom position resize", redraw);
  let pendingSelection = false;
  cy.on("select unselect", () => {
    if (!muted && !pendingSelection) {
      pendingSelection = true;
      queueMicrotask(() => {
        pendingSelection = false;
        events.select();
      });
    }
  });
  cy.on("dragfree", "node", () => events.position("move"));
  cy.on("tap", "node", (e) => events.tap(e.target.id()));
  cy.on("cxttap", (e) => {
    if (e.target !== cy && !e.target.selected()) {
      cy.$(":selected").unselect();
      e.target.select();
    } else if (e.target === cy) cy.$(":selected").unselect();
    events.context(
      e.originalEvent,
      e.target === cy ? "blank" : e.target.isNode() ? "node" : "edge",
    );
  });
  cy.on("tapstart", "node", (e) => {
    dragSource = e.target.id();
  });
  cy.on("tapend", (e) => {
    if (!events.linking() || !dragSource) return;
    const dst = cy
      .nodes()
      .filter(
        (n) =>
          Math.hypot(n.position("x") - e.position.x, n.position("y") - e.position.y) <
          n.width() / 2 + 5,
      )[0];
    if (dst && dst.id() !== dragSource) events.connect(dragSource, dst.id());
    dragSource = null;
  });
  new ResizeObserver(() => cy.resize()).observe($("#canvas"));
  function layout(name) {
    const keep = new Map(cy.nodes(":locked").map((n) => [n.id(), { ...n.position() }]));
    cy.layout({
      name,
      animate: false,
      fit: false,
      padding: 70,
      spacingFactor: 1.6,
      nodeRepulsion: () => 15000,
      idealEdgeLength: () => 140,
      randomize: true,
    }).run();
    keep.forEach((v, k) => {
      let node = cy.getElementById(k);
      node.unlock();
      node.position(v);
      node.lock();
    });
    fitAll();
    events.position("layout");
  }
  function highlight(ids) {
    const hits = new Set(ids);
    cy.elements().removeClass("hit dim");
    if (!ids.length) return;
    const active = cy.nodes().filter((n) => hits.has(n.id()));
    active.union(active.edgesWith(active)).addClass("hit");
    cy.elements().not(".hit").addClass("dim");
  }
  return { cy, selected, set, layout, fit: fitAll, highlight };
}
