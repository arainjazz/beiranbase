import { records, byName, photoUrl, thumbnail } from "./specimens.js";
import { connections, types } from "./relations.js";
import { createWeb } from "./living-web.js";

const icon = (name) =>
  '<svg class="icon" aria-hidden="true"><use href="/mock/icons.svg#' + name + '"></use></svg>';
const $ = (selector) => document.querySelector(selector);
const pageSize = 6;
const first = ["栗喉蜂虎", "斑节对虾", "厚藤", "水牛", "江蓠", "中国树蜥"];
const ordered = [
  ...first.map((name) => byName.get(name)),
  ...records.filter((r) => !first.includes(r.name)),
];
let group = "全部",
  page = 1;
let web;
let activeDialog;

function buildCards() {
  const grid = $("#records");
  if (!grid || grid.querySelector(".record")) return;
  grid.innerHTML = ordered
    .map(
      (r) => `
    <article class="record" data-group="${r.group}" data-name="${r.name}" hidden>
      <div class="portrait">
        <img loading="lazy" src="${photoUrl(r)}" alt="${r.photos[0].alt}" />
        <span>${r.group}</span>
      </div>
      <div class="record-title">
        <h3><button type="button" aria-haspopup="dialog" data-open="${r.name}">${r.name}</button></h3>
        <span>${r.habitat}</span>
      </div>
      <i lang="la">${r.latin}</i>
      <p>${r.lead}</p>
      <span class="read-note" aria-hidden="true">读观察笔记 ${icon("ArrowRight")}</span>
    </article>
  `,
    )
    .join("");
}

function filterGuide(category = "全部", requestedPage = 1) {
  if (!$("#records")) return;
  const query = $("#species-search").value.trim().toLowerCase();
  group = category;
  const results = ordered.filter(
    (r) =>
      (group === "全部" || r.group === group) &&
      [
        r.name,
        r.alias,
        r.latin,
        r.group,
        r.family,
        r.habitat,
        r.english,
        r.note,
        ...r.photos.map((p) => p.taxon),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
  const total = Math.ceil(results.length / pageSize);
  page = Math.max(1, Math.min(total, requestedPage));
  const offset = (page - 1) * pageSize;
  const visible = results.slice(offset, offset + pageSize);
  const grid = $("#records");
  for (const entry of grid.children) {
    const record = byName.get(entry.dataset.name);
    entry.hidden = !visible.includes(record);
  }
  document
    .querySelectorAll("[data-filter]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === group)));
  $("#matches").textContent = results.length
    ? (total > 1 ? "第 " + (offset + 1) + "–" + (offset + visible.length) + " 条　/　" : "") +
      "共 " +
      results.length +
      " 条"
    : "没有找到相符的条目，换个名称或生境试试。";
  $("#reset").hidden = group === "全部" && !query;
  const nav = $("#pages");
  nav.hidden = total < 2;
  nav.innerHTML =
    total < 2
      ? ""
      : `
   <button aria-label="上一页" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>${icon("ChevronLeft")}</button>
   ${Array.from({ length: total }, (_, i) => `<button data-page="${i + 1}" aria-label="第 ${i + 1} 页" ${page === i + 1 ? 'aria-current="page"' : ""}>${i + 1}</button>`).join("")}
   <button aria-label="下一页" data-page="${page + 1}" ${page === total ? "disabled" : ""}>${icon("ChevronRight")}</button>`;
}

function openGuideGroup(id) {
  if (!["algae", "birds", "archive"].includes(id) || !$("#species-search")) return;
  $("#species-search").value = "";
  filterGuide(id === "algae" ? "藻类" : id === "birds" ? "鸟类" : "全部");
}
document.addEventListener("pond:anchor", (e) => openGuideGroup(e.detail));
document.addEventListener("input", (e) => {
  if (e.target.id === "species-search") filterGuide(group);
});
document.addEventListener("click", (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  const { filter, open, page: next } = button.dataset;
  if (open) openProfile(open, button);
  if (filter) filterGuide(filter);
  if (button.id === "reset") openGuideGroup("archive");
  if (next) {
    filterGuide(group, Number(next));
    $("#filters").scrollIntoView({ block: "start" });
    $(".record:not([hidden]) button")?.focus({ preventScroll: true });
  }
});

function profileMarkup(r, back) {
  const nearby = connections(r.name);
  return `
    <div class="spec-body">
      <button class="spec-close" aria-label="关闭图文简介" data-close autofocus>${icon("X")}</button>
      <figure class="spec-photo">
        <div class="spec-full">
          <img alt="" />
          ${
            r.photos.length > 1
              ? `
           <button class="spec-prev" aria-label="上一张照片" data-turn="-1">${icon("ChevronLeft")}</button>
           <button class="spec-next" aria-label="下一张照片" data-turn="1">${icon("ChevronRight")}</button>
           <span class="spec-counter"></span>`
              : ""
          }
        </div>
        <figcaption aria-live="polite"></figcaption>
      </figure>
      <div class="spec-notes">
        ${back ? `<button class="spec-back" data-back>${icon("ArrowLeft")}回到${back}</button>` : ""}
        <p class="spec-group">${r.group}　/　${r.family.split(" ")[0]}</p>
        <h2 id="spec-name">${r.name}${r.alias ? `<small>${r.alias}</small>` : ""}</h2>
        <i lang="la">${r.latin}</i>
        <p class="spec-place">${icon("MapPin")}${r.habitat}</p>
        <p class="spec-note">${r.note}</p>
        ${r.source ? `<a class="spec-source" href="${r.source}" target="_blank" rel="noopener">查阅资料 ${icon("ArrowUpRight")}</a>` : ""}
        <h3>与它相连 <span>${nearby.length}</span></h3>
        ${nearby
          .map(
            ({ name, link }) => `
         <button class="spec-neighbor" data-neighbor="${name}">
          <img src="${thumbnail(byName.get(name))}" alt="" width="40" height="40"/>
          <span><b>${name}</b><small>${types[link.type]}</small><span>${link.note}</span></span>
          ${icon("ChevronRight")}
         </button>`,
          )
          .join("")}
      </div>
    </div>`;
}

// The site renders the entire page in a same-origin, content-height frame.
// Use the host viewport for the modal so it opens where the reader is.
function openProfile(initial, trigger) {
  if (activeDialog?.open) return;
  const host = window.frameElement?.ownerDocument || document;
  const dialog = host.createElement("dialog");
  dialog.className = "specimen-modal";
  dialog.setAttribute("aria-labelledby", "spec-name");
  host.body.append(dialog);
  activeDialog = dialog;
  let record, index;
  const trail = [];
  const find = (selector) => dialog.querySelector(selector);

  function turn(i) {
    const photos = record.photos;
    index = (i + photos.length) % photos.length;
    const p = photos[index];
    const img = find(".spec-full img");
    img.alt = p.alt;
    img.src = photoUrl(record, index);
    if (photos.length > 1) find(".spec-counter").textContent = index + 1 + " / " + photos.length;
    const cc = p.license === "cc0";
    const label = cc ? "CC0 1.0" : "CC BY 4.0";
    const licenseUrl =
      "https://creativecommons.org/" + (cc ? "publicdomain/zero/1.0/" : "licenses/by/4.0/");
    const caption = find("figcaption");
    caption.innerHTML = `
      <span>${p.alt}</span>
      <i lang="la">${p.taxon}</i>
      <span class="spec-credit">参考照片 · <a href="https://www.inaturalist.org/photos/${p.photo}" rel="noopener" target="_blank"></a>
       · <a href="https://www.inaturalist.org/observations/${p.observation}" rel="noopener" target="_blank">iNaturalist</a>
       · <a href="${licenseUrl}" rel="noopener" target="_blank">${label}</a></span>`;
    caption.querySelector("a").textContent = p.author ? "© " + p.author : "原图";
  }

  function show(name) {
    record = byName.get(name);
    dialog.innerHTML = profileMarkup(record, trail.at(-1));
    turn(0);
    dialog.scrollTop = 0;
    if (dialog.open) find(".spec-close").focus({ preventScroll: true });
    web?.select(name);
  }
  function leave() {
    dialog.remove();
    window.removeEventListener("pagehide", leave);
    if (activeDialog !== dialog) return;
    activeDialog = null;
    web?.select(null);
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }
  dialog.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (e.target === dialog || button?.hasAttribute("data-close")) dialog.close();
    if (!button) return;
    const { neighbor, turn: step } = button.dataset;
    if (step) turn(index + Number(step));
    if (neighbor) {
      trail.push(record.name);
      show(neighbor);
    }
    if (button.hasAttribute("data-back") && trail.length) show(trail.pop());
  });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      turn(index + (e.key === "ArrowLeft" ? -1 : 1));
    }
  });
  dialog.addEventListener("close", leave, { once: true });
  window.addEventListener("pagehide", leave, { once: true });
  show(initial);
  dialog.showModal();
}

function init() {
  buildCards();
  filterGuide(group, page);
  if (web?.element !== $("#eco-net")) {
    web?.destroy();
    web = $("#eco-net") && window.d3 ? createWeb(openProfile) : null;
  }
}
document.addEventListener("pond:restore", init);
if (document.readyState === "complete") init();
else document.addEventListener("DOMContentLoaded", init, { once: true });
