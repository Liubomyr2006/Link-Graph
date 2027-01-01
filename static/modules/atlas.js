import { t } from "../i18n.js";
import { esc, icon } from "./ui.js";
import { routePoints } from "./chronology.js";

let cities, countries;
const resource = async (name) => (await fetch("/static/atlas/" + name + ".json")).json();
export async function cityList() {
  return (cities ??= await resource("cities"));
}

export async function mapData() {
  if (!countries) {
    const data = await resource("countries");
    countries = topojson.feature(data, data.objects.countries);
  }
  await cityList();
}

export function createAtlas(holder, events, add, select, doc) {
  const tile = L.map(holder, {
    zoomControl: false,
    preferCanvas: true,
    attributionControl: false,
    minZoom: 1,
    maxZoom: 17,
    zoomSnap: 0.25,
    worldCopyJump: false,
    zoomAnimation: false,
    fadeAnimation: false,
  });
  L.control
    .zoom({ position: "topright", zoomInTitle: t("in"), zoomOutTitle: t("out") })
    .addTo(tile);
  L.control.scale({ position: "bottomleft", imperial: false }).addTo(tile);
  const dark = !document.body.classList.contains("light");
  const terrain = L.layerGroup().addTo(tile);
  const labels = L.layerGroup().addTo(tile);
  const overlay = L.layerGroup().addTo(tile);
  const located = events
    .map((event, i) => ({ event, step: i + 1 }))
    .filter((x) => x.event.lat != null);
  const points = routePoints(events);
  const bounds = L.latLngBounds(points);
  for (const [id, s] of Object.entries(doc.scans || {})) {
    if (s.at || s.lat == null || s.lon == null || !s.valid) continue;
    const pos = [s.lat, s.lon];
    bounds.extend(pos);
    L.circleMarker(pos, { radius: 7, color: "#20a78b", fillOpacity: 0.8 })
      .addTo(tile)
      .bindTooltip(esc(doc.nodes.find((n) => n.id === id)?.label));
  }
  let region = null;
  function paint() {
    const center = tile.getCenter().lng;
    const shift = 360 * Math.round(center / 360);
    if (region !== shift) {
      region = shift;
      terrain.clearLayers();
      for (const delta of [shift - 360, shift, shift + 360]) {
        L.geoJSON(countries, {
          coordsToLatLng: ([x, y]) => L.latLng(y, x + delta),
          interactive: false,
          style: {
            stroke: true,
            color: dark ? "#566581" : "#a9bacc",
            weight: 1,
            fillColor: dark ? "#293952" : "#e5e9dd",
            fillOpacity: 1,
          },
        }).addTo(terrain);
      }
    }
    labels.clearLayers();
    const occupied = points.map((point) => tile.latLngToContainerPoint(point));
    const visible = tile.getBounds(),
      z = tile.getZoom();
    for (const [name, , lat, x] of cities) {
      const lng = x + 360 * Math.round((center - x) / 360);
      if (!visible.contains([lat, lng])) continue;
      const p = tile.latLngToContainerPoint([lat, lng]);
      if (
        occupied.some(
          (o) => Math.abs(p.x - o.x) < Math.max(112, 160 - z * 9) && Math.abs(p.y - o.y) < 38,
        )
      )
        continue;
      occupied.push(p);
      L.marker([lat, lng], {
        interactive: false,
        keyboard: false,
        zIndexOffset: -5000,
        icon: L.divIcon({
          className: "city",
          html: esc(name),
          iconSize: [135, 20],
          iconAnchor: [67, 10],
        }),
      }).addTo(labels);
      if (occupied.length >= 100) break;
    }
  }
  function fit() {
    if (bounds.isValid()) tile.fitBounds(bounds, { padding: [70, 70], maxZoom: 7, animate: false });
    else tile.setView([47, 16], 3);
  }
  fit();
  paint();
  tile.on("moveend", paint);
  tile.on("click", (e) =>
    add({ lat: +e.latlng.lat.toFixed(5), lon: +e.latlng.wrap().lng.toFixed(5) }),
  );
  const observer = new ResizeObserver(() => tile.invalidateSize({ pan: false }));
  observer.observe(holder);
  function update(step, route, follow) {
    overlay.clearLayers();
    const count = located.filter((x) => x.step <= step).length;
    let distance = 0;
    for (let i = 1; i < count; i++) distance += tile.distance(points[i - 1], points[i]);
    if (route && count > 1) {
      L.polyline(points.slice(0, count), {
        interactive: false,
        weight: 7,
        color: dark ? "#121828" : "#ffffff",
        opacity: 0.78,
      }).addTo(overlay);
      L.polyline(points.slice(0, count), {
        interactive: false,
        weight: 3,
        color: dark ? "#b6a6ff" : "#6558da",
        dashArray: "7 6",
      }).addTo(overlay);
    }
    for (let i = 0; i < count; i++) {
      const { event, step: index } = located[i],
        active = step === index;
      const pin = L.marker(points[i], {
        title: event.title,
        alt: event.title,
        zIndexOffset: active ? 5000 : i,
        icon: L.divIcon({
          className: "geoPin" + (active ? " currentPin" : ""),
          iconSize: [32, 32],
          iconAnchor: [16, 16],
          html: `<b>${index}</b>`,
        }),
      })
        .addTo(overlay)
        .on("click", () => select(index));
      pin.bindTooltip(`<b>${esc(event.place || event.title)}</b>`, {
        direction: "top",
        offset: [0, -19],
        permanent: active,
        opacity: 1,
      });
      if (active && follow && !tile.getBounds().pad(-0.15).contains(points[i]))
        tile.panTo(points[i], { animate: false });
    }
    return `${icon("map-pin")} ${count} / ${points.length} ${route && count > 1 ? ` · ${(distance / 1000).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 })} ${t("km")} · ${t("straight")}` : ""}`;
  }
  return {
    update,
    fit,
    destroy() {
      observer.disconnect();
      tile.remove();
    },
  };
}
