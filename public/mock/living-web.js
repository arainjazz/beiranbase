import { records, thumbnail } from "./specimens.js";
import { links, types, connections, trace } from "./relations.js";

// Positions run from the coast to the hedgerow. The narrow layout turns
// the same geography vertically, keeping all the photos and labels upright.
const homes = {
  麒麟菜: [124, 73],
  多管藻: [341, 53],
  木麻黄: [556, 76],
  鸡屎藤: [776, 54],
  滴水观音: [982, 71],
  江蓠: [68, 195],
  苦郎树: [221, 162],
  厚藤: [425, 176],
  中国树蜥: [650, 183],
  苦楝: [866, 169],
  马樱丹: [1046, 203],
  斑节对虾: [139, 284],
  白鹭: [321, 262],
  栗喉蜂虎: [538, 293],
  中国石龙子: [759, 261],
  黑山羊: [933, 313],
  罗非鱼: [70, 401],
  苍鹭: [236, 386],
  家燕: [411, 392],
  狗牙根: [657, 389],
  含羞草: [834, 401],
  磨盘草: [1051, 412],
  池鹭: [172, 513],
  水牛: [461, 510],
  鬼针草: [727, 520],
  龙葵: [964, 511],
};

export function createWeb(openProfile) {
  const d3 = window.d3;
  const element = document.querySelector("#eco-net");
  const panel = element.closest("#web");
  const $ = (selector) => panel.querySelector(selector);
  const tip = $("#eco-tip");
  const summary = $("#route-summary");
  const from = $("#from"),
    to = $("#to");
  const controller = new AbortController();
  const on = (target, event, callback) =>
    target.addEventListener(event, callback, { signal: controller.signal });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const nodes = records.map((record) => ({ name: record.name, record, home: homes[record.name] }));
  const map = new Map(nodes.map((n) => [n.name, n]));
  const edges = links.map((l) => ({ ...l, source: map.get(l.a), target: map.get(l.b) }));
  const svg = d3.select(element);
  const plot = svg.append("g");
  const viewport = window.frameElement?.ownerDocument.defaultView || window;
  let narrow, compact, width, height, selected, over, dragged;
  let route = [];
  const routes = new Set();
  const tips = "点照片读简介，拖动节点或画布，双指缩放。";
  $("#net-count").textContent = nodes.length + " 个条目　/　" + links.length + " 条联系";
  for (const sel of [from, to]) {
    sel.replaceChildren(...records.map((r) => new Option(r.name, r.name)));
  }
  from.value = "栗喉蜂虎";
  to.value = "江蓠";
  function updateOptions() {
    for (const opt of to.options) opt.disabled = opt.value === from.value;
    if (to.value === from.value) to.value = records.find((r) => r.name !== from.value).name;
  }
  updateOptions();

  const zoom = d3
    .zoom()
    .scaleExtent([0.68, 3.5])
    .clickDistance(5)
    .filter((e) => (e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
    .on("zoom", (e) => {
      plot.attr("transform", e.transform);
      $("#scale").textContent = Math.round(e.transform.k * 100) + "%";
    });
  svg.call(zoom).on("dblclick.zoom", null);
  const lines = plot
    .append("g")
    .attr("aria-hidden", true)
    .selectAll("g")
    .data(edges)
    .join("g")
    .attr("class", (d) => "thread " + d.type);
  const strokes = lines.append("path");
  const pulses = lines.append("path").attr("class", "pulse").attr("pathLength", 100);
  const points = plot
    .append("g")
    .selectAll("g")
    .data(nodes)
    .join("g")
    .attr("class", "species-point")
    .attr("role", "button")
    .attr("tabindex", "0")
    .attr("aria-haspopup", "dialog")
    .attr("aria-label", (d) => d.name);
  points.append("circle").attr("class", "radar");
  points.append("circle").attr("class", "rim");
  points
    .append("image")
    .attr("href", (d) => thumbnail(d.record))
    .attr("preserveAspectRatio", "xMidYMid slice");
  points
    .append("text")
    .attr("text-anchor", "middle")
    .text((d) => d.name);
  // A solid hit target also covers the space between photo and label.
  points.append("rect").attr("class", "touch-zone");

  function highlight() {
    // Scrolling to the explanation can move a node under a stationary cursor.
    // Keep the selected route in view until the reader clears it.
    const name = route.length ? null : dragged || selected || over;
    const active = new Set(name ? [name] : route);
    const neighbors = name ? connections(name) : [];
    neighbors.forEach((n) => active.add(n.name));
    const lit = (d) => (name ? d.a === name || d.b === name : routes.has(d));
    lines.classed("lit", lit).classed("dim", (d) => active.size > 0 && !lit(d));
    points
      .classed("marked", (d) => d.name === name || (!name && active.has(d.name)))
      .classed("nearby", (d) => name && active.has(d.name))
      .classed("dim", (d) => active.size > 0 && !active.has(d.name));
    tip.textContent = name
      ? name + " · " + neighbors.map((n) => n.name).join("、")
      : route.length
        ? route.join("　→　")
        : tips;
  }

  function clearRoute() {
    route = [];
    routes.clear();
    summary.hidden = true;
    $("#read-route").hidden = true;
    $(".legend").hidden = false;
    summary.replaceChildren();
    highlight();
  }

  function findRoute(e) {
    e.preventDefault();
    route = trace(from.value, to.value);
    routes.clear();
    summary.replaceChildren();
    const heading = document.createElement("div");
    const label = document.createElement("strong");
    label.textContent = "沿着这 " + (route.length - 1) + " 条线看";
    const close = document.createElement("button");
    close.textContent = "清除路径";
    close.addEventListener("click", () => {
      clearRoute();
      from.focus({ preventScroll: true });
    });
    heading.append(label, close);
    summary.append(heading);
    route.slice(1).forEach((name, i) => {
      const before = route[i];
      const edge = edges.find(
        (d) => (d.a === before && d.b === name) || (d.a === name && d.b === before),
      );
      routes.add(edge);
      const row = document.createElement("p");
      row.className = edge.type;
      const names = document.createElement("span");
      names.textContent = before + "  →  " + name;
      const tag = document.createElement("small");
      tag.textContent = types[edge.type];
      row.append(names, tag, edge.note);
      summary.append(row);
    });
    summary.hidden = false;
    $(".legend").hidden = true;
    $("#read-route").hidden = false;
    $("#read-route span").textContent = route.join(" → ");
    over = null;
    highlight();
    fit();
  }
  on($(".path-form"), "submit", findRoute);
  on($("#read-route"), "click", () => {
    summary.scrollIntoView({ block: "nearest" });
    summary.querySelector("button").focus({ preventScroll: true });
  });
  on(from, "change", () => {
    updateOptions();
    clearRoute();
  });
  on(to, "change", clearRoute);

  function line(d, i) {
    const { source: s, target: t } = d;
    const k = (i % 2 ? -1 : 1) * 0.09;
    const x = (s.x + t.x) * 0.5 + (t.y - s.y) * k;
    const y = (s.y + t.y) * 0.5 - (t.x - s.x) * k;
    return "M" + s.x + "," + s.y + "Q" + x + "," + y + " " + t.x + "," + t.y;
  }

  function draw() {
    for (const n of nodes) {
      n.x = Math.max(n.pad, Math.min(width - n.pad, n.x));
      n.y = Math.max(n.r + 9, Math.min(height - n.r - (narrow ? 25 : 34), n.y));
    }
    points.attr("transform", (d) => "translate(" + d.x + "," + d.y + ")");
    strokes.attr("d", line);
    pulses.attr("d", line);
  }

  // Stretch the original links as physical springs while keeping each
  // neighborhood near its home. The simulation sleeps between interactions.
  const springs = d3.forceLink(edges).strength(0.115);
  const collision = d3.forceCollide().iterations(3);
  const sim = d3
    .forceSimulation(nodes)
    .stop()
    .velocityDecay(0.46)
    .force("links", springs)
    .force("collision", collision)
    .force("x", d3.forceX().strength(0.18))
    .force("y", d3.forceY().strength(0.18))
    .on("tick", draw);
  function fit() {
    svg.interrupt();
    const target = reduced.matches ? svg : svg.transition().duration(320);
    target.call(zoom.transform, d3.zoomIdentity);
  }
  function layout() {
    sim.stop();
    for (const n of nodes) {
      const [x, y] = n.home;
      n.x = n.ox = narrow ? 37 + (y - 53) * 0.62 : x;
      n.y = n.oy = narrow ? 40 + (x - 68) * 0.56 : compact ? 48 + (y - 53) * 0.86 : y;
      n.fx = n.fy = null;
      n.vx = n.vy = 0;
      const hub = ["栗喉蜂虎", "白鹭", "中国树蜥", "江蓠", "狗牙根"].includes(n.name);
      n.r = narrow ? (hub ? 21 : 18) : (hub ? 33 : 27) - (compact ? 2 : 0);
      n.pad = narrow ? 33 : 53;
    }
    collision.radius((n) => n.r + (narrow ? 11 : compact ? 16 : 21));
    springs.distance((d) => Math.hypot(d.source.ox - d.target.ox, d.source.oy - d.target.oy));
    sim.force("x").x((n) => n.ox);
    sim.force("y").y((n) => n.oy);
    points.select(".radar").attr("r", (d) => d.r + (narrow ? 6 : 10));
    points.select(".rim").attr("r", (d) => d.r + 3);
    points
      .select("image")
      .attr("x", (d) => -d.r)
      .attr("y", (d) => -d.r)
      .attr("width", (d) => 2 * d.r)
      .attr("height", (d) => 2 * d.r);
    points
      .select("text")
      .attr("y", (d) => d.r + (narrow ? 17 : 24))
      .attr("font-size", narrow ? 12.8 : 17);
    const hitRadius = (d) => Math.max(d.r + 5, d.name.length * (narrow ? 6.5 : 8.7));
    points
      .select(".touch-zone")
      .attr("x", (d) => -hitRadius(d))
      .attr("y", (d) => -d.r - 5)
      .attr("width", (d) => 2 * hitRadius(d))
      .attr("height", (d) => 2 * d.r + (narrow ? 26 : 35));
    draw();
  }
  function resize() {
    const small = element.clientWidth < 720;
    const short = !small && viewport.innerHeight < 840;
    if (small === narrow && short === compact) return;
    narrow = small;
    compact = short;
    panel.classList.toggle("compact", compact);
    width = small ? 364 : 1120;
    height = small ? 636 : compact ? 516 : 584;
    svg.attr("viewBox", "0 0 " + width + " " + height);
    zoom
      .extent([
        [0, 0],
        [width, height],
      ])
      .translateExtent([
        [-width * 0.32, -height * 0.36],
        [width * 1.32, height * 1.36],
      ]);
    svg.interrupt().call(zoom.transform, d3.zoomIdentity);
    layout();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(element);
  on(viewport, "resize", resize);
  resize();

  function move(n, x, y) {
    n.fx = n.x = Math.max(n.pad, Math.min(width - n.pad, x));
    n.fy = n.y = Math.max(n.r + 9, Math.min(height - n.r - (narrow ? 25 : 34), y));
    if (!reduced.matches) sim.alpha(0.62).restart();
    draw();
  }
  const drag = d3
    .drag()
    .clickDistance(5)
    .on("start", function (e, n) {
      svg.interrupt();
      n.origin = [n.x, n.y];
      d3.select(this).classed("moving", true);
      dragged = n.name;
      highlight();
    })
    .on("drag", function (e, n) {
      if (!n.moved && Math.hypot(n.origin[0] - e.x, n.origin[1] - e.y) < 4) return;
      // Reparenting on pointer-down cancels the browser's first click.
      if (!n.moved) d3.select(this).raise();
      n.moved = true;
      move(n, e.x, e.y);
    })
    .on("end", function (e, n) {
      dragged = null;
      d3.select(this).classed("moving", false);
      n.lastDrag = n.moved ? performance.now() : -Infinity;
      n.moved = false;
      if (e.sourceEvent.type.startsWith("touch")) over = null;
      highlight();
    });
  points
    .call(drag)
    .on("pointerenter", (e, n) => {
      if (e.pointerType === "mouse" && !dragged) {
        over = n.name;
        highlight();
      }
    })
    .on("pointerleave", () => {
      over = null;
      highlight();
    })
    .on("focus", function (_, n) {
      if (this.matches(":focus-visible")) {
        over = n.name;
        highlight();
      }
    })
    .on("blur", () => {
      over = null;
      highlight();
    })
    .on("click", function (e, n) {
      if (e.defaultPrevented || performance.now() - n.lastDrag < 200) return;
      over = null;
      openProfile(n.name, this);
    })
    .on("keydown", function (e, n) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openProfile(n.name, this);
      }
      const delta = {
        ArrowUp: [0, -12],
        ArrowDown: [0, 12],
        ArrowLeft: [-12, 0],
        ArrowRight: [12, 0],
      }[e.key];
      if (delta) {
        e.preventDefault();
        move(n, n.x + delta[0], n.y + delta[1]);
      }
    });

  on($(".zoom-tools"), "click", (e) => {
    const action = e.target.closest("button")?.dataset.zoom;
    if (!action) return;
    if (action === "reset") {
      over = null;
      clearRoute();
      layout();
      fit();
      return;
    }
    svg.interrupt();
    const target = reduced.matches ? svg : svg.transition().duration(220);
    target.call(zoom.scaleBy, action === "in" ? 1.25 : 0.8);
  });

  highlight();
  function destroy() {
    observer.disconnect();
    controller.abort();
    sim.stop();
    svg.interrupt().on(".zoom", null);
    plot.remove();
  }
  on(window, "pagehide", (event) => {
    if (!event.persisted) destroy();
  });
  return {
    element,
    destroy,
    select(name) {
      selected = name;
      over = null;
      highlight();
    },
  };
}
