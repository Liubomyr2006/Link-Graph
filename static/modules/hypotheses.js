import { t } from "../i18n.js";
import { $, esc, icon, btn, area, field, options, modal } from "./ui.js";
import { ordered } from "./chronology.js";

const statuses = ["open", "confirmed", "rejected", "paused"];
const assessments = ["supports", "contradicts", "pending"];
const label = (k) => t(k === "pending" ? "needsCheck" : k);
const choices = (values) => values.map((v) => [v, label(v)]);
export function hypotheses(doc, change) {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const events = new Map(ordered(doc).map((e) => [e.id, e]));
  function list() {
    modal(
      t("hypotheses"),
      `<div id="theories"><div class="row"><small>${t("manualStatus")}</small><span class="grow"></span><button type="button" id="addTheory" class="primary">${icon("plus")}${t("newTheory")}</button></div>
       ${
         doc.hypotheses
           .map(
             (
               h,
               i,
             ) => `<section class="theory"><div class="row"><span class="pill ${h.status}">${t(h.status)}</span><span class="grow"></span><button type="button" data-edit-h="${i}">${icon("pencil")}${t("edit")}</button><button type="button" data-drop-h="${i}" class="quiet danger" aria-label="${t("remove")}">${icon("trash")}</button></div>
       <h2>${esc(h.title)}</h2><p>${esc(h.note)}</p><div class="tally">${assessments.map((k) => `<span class="${k}"><b>${h.facts.filter((f) => f.verdict === k).length}</b> ${label(k)}</span>`).join("")}</div>
       ${
         h.facts.length
           ? `<details><summary>${t("facts")} · ${h.facts.length}</summary>${h.facts
               .map((f) => {
                 const node = nodes.get(f.node_id),
                   event = events.get(f.event_id);
                 return `<div class="fact"><small class="${f.verdict}">${label(f.verdict)}</small><p>${esc(f.text)}</p>
           ${node ? `<span>${icon("paperclip")}${esc(node.label)}${node.data.file_id ? btn("preview", "file", "preview", "quiet", node.data.file_id) : ""}</span>` : ""}
           ${event ? `<small>${esc(event.at.replace("T", " "))} UTC · ${esc(event.title)}</small>` : ""}</div>`;
               })
               .join("")}</details>`
           : ""
       }</section>`,
           )
           .join("") || `<div class="blank">${icon("search")} ${t("hypothesisHint")}</div>`
       }</div>`,
    );
    $("#addTheory").onclick = () => edit();
    for (const b of document.querySelectorAll("[data-edit-h]"))
      b.onclick = () => edit(doc.hypotheses[+b.dataset.editH]);
    for (const b of document.querySelectorAll("[data-drop-h]"))
      b.onclick = () => {
        const i = +b.dataset.dropH;
        modal(
          t("remove"),
          `<p>${esc(doc.hypotheses[i].title)}</p>`,
          () => {
            change("delete", () => doc.hypotheses.splice(i, 1), false);
            list();
          },
          "remove",
        );
      };
  }
  function edit(item) {
    modal(
      t(item ? "edit" : "newTheory"),
      `<div id="editTheory">${field("statement", item?.title, "text", 'required maxlength="200"')}
      <label>${t("status")}<select name="decision">${options(choices(statuses), item?.status)}</select></label>${area("note", item?.note)}
      <div class="row"><h3>${t("facts")}</h3><span class="grow"></span><button type="button" id="addFact">${icon("plus")}${t("addFact")}</button></div>
      <div id="facts"></div></div>`,
      (f) => {
        if (
          !f.statement.trim() ||
          f.note.length > 20000 ||
          (!item && doc.hypotheses.length >= 1000)
        )
          throw Error(t("invalid"));
        const facts = [...document.querySelectorAll(".factEdit")].map((el) => {
          const val = (name) => el.querySelector('[name="' + name + '"]').value;
          const node_id = val("evidenceNode") || null,
            event_id = val("evidenceEvent") || null;
          const text =
            val("factText").trim() ||
            nodes.get(node_id)?.label?.slice(0, 2000) ||
            events.get(event_id)?.title;
          if (!text) throw Error(t("invalid"));
          return { verdict: val("verdict"), text, node_id, event_id };
        });
        if (facts.length > 1000) throw Error(t("invalid"));
        const record = {
          id: item?.id || crypto.randomUUID(),
          title: f.statement.trim(),
          status: f.decision,
          note: f.note,
          facts,
        };
        change(
          "edit",
          () => {
            if (item) Object.assign(item, record);
            else doc.hypotheses.push(record);
          },
          false,
        );
        list();
      },
    );
    const nodeChoices = [
      ["", t("evidenceNode")],
      ...doc.nodes.map((n) => [n.id, (n.data.file_id ? "▣ " : "") + n.label]),
    ];
    const eventChoices = [
      ["", t("evidenceEvent")],
      ...[...events.values()].map((e) => [e.id, e.at.replace("T", " ") + " · " + e.title]),
    ];
    function add(fact = {}) {
      const el = document.createElement("div");
      el.className = "factEdit";
      el.innerHTML = `<div class="row"><select aria-label="${t("verdict")}" name="verdict">${options(choices(assessments), fact.verdict || "pending")}</select><button type="button" class="danger quiet" aria-label="${t("remove")}">${icon("trash")}</button></div>
        <textarea name="factText" maxlength="2000" placeholder="${t("factText")}">${esc(fact.text)}</textarea>
        <div class="pair"><select name="evidenceNode" aria-label="${t("evidenceNode")}">${options(nodeChoices, fact.node_id)}</select><select name="evidenceEvent" aria-label="${t("evidenceEvent")}">${options(eventChoices, fact.event_id)}</select></div>`;
      el.querySelector("button").onclick = () => el.remove();
      $("#facts").append(el);
      return el;
    }
    for (const fact of item?.facts || []) add(fact);
    $("#addFact").onclick = () => add().querySelector("textarea").focus();
  }
  list();
}
