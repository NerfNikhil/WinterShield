const $ = (s) => document.querySelector(s);
const shapes = {
  overview: "M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z",
  resources:
    "M3 7L12 2L21 7V17L12 22L3 17Z M3 7L12 12L21 7 M12 12V22 M7.5 4.5L16.5 9.5",
  history: "M3 11A9 9 0 1 1 5 18 M3 5V11H9 M12 7V12L16 14",
  pin: "M12 22Q4 14 4 10A8 8 0 1 1 20 10Q20 14 12 22 M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10",
  snow: "M12 2V22M3 7L21 17M3 17L21 7 M9 4L12 7L15 4 M9 20L12 17L15 20 M3 11L7 9L6 5 M18 19L17 15L21 13 M3 13L7 15L6 19 M18 5L17 9L21 11",
  plus: "M5 12H19M12 5V19",
  minus: "M5 12H19",
  close: "M5 5L19 19M5 19L19 5",
  people:
    "M16 21V19Q16 15 9 15T2 19V21 M13 7A4 4 0 1 1 5 7A4 4 0 1 1 13 7 M17 4Q23 7 17 10 M18 15Q22 16 22 20",
  alert: "M10 4Q12 1 14 4L22 18Q23 21 20 21H4Q1 21 2 18Z M12 9V13 M12 17V17.1",
  home: "M2 11L12 2L22 11 M5 9V21H10V14H14V21H19V9",
  check: "M12 2L21 6V12Q21 18 12 22Q3 18 3 12V6Z M8 12L11 15L16 9",
  expand: "M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15",
  filter: "M3 7H8M12 7H21M3 17H14M18 17H21M8 5V9H12V5ZM14 15V19H18V15Z",
  right: "M9 5L16 12L9 19",
  arrow: "M3 12H21M14 5L21 12L14 19",
  route:
    "M8 18A3 3 0 1 1 2 18A3 3 0 1 1 8 18M22 6A3 3 0 1 1 16 6A3 3 0 1 1 22 6M8 18H18A3 3 0 0 0 18 12H6A3 3 0 0 1 6 6H16",
  target:
    "M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M12 1V6M12 18V23M1 12H6M18 12H23",
  down: "M12 2V16M6 10L12 16L18 10M3 17V21H21V17",
  mic: "M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 10Q5 17 12 17T19 10M12 17V22",
};
function icon(k, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${shapes[k]}"/></svg>`;
}
const btn = (action, text, k = "", cls = "secondary", title = "") =>
  `<button type="button" class="${cls}" data-action="${action}" ${title ? 'aria-label="' + title + '" title="' + title + '"' : ""}>${k ? icon(k) : ""}${text}</button>`;
const square = (k, cls = "") =>
  `<div class="square ${cls}">${icon(k, 23)}</div>`;
const modal = $("#modal");
let state,
  tab = 0,
  filter = "All",
  timer,
  recognition;
const tabs = ["Overview", "Resources", "Activity log", "Volunteers"];
function notify(s) {
  const t = modal.open ? $(".error") : $("#toast");
  t.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (t.textContent = ""), 4600);
}
async function api(data) {
  const r = await fetch("/api", {
    method: data ? "POST" : "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
    headers: {
      "Content-Type": "application/json",
      "X-Demo-Key": sessionStorage.keyValue || "",
    },
    body: data ? JSON.stringify({ ...data, rev: state.rev }) : undefined,
  });
  if (r.status === 401) {
    const key = prompt("Enter the shared demo key");
    if (!key) throw Error("Demo key required. Refresh to retry.");
    sessionStorage.keyValue = key;
    return api(data);
  }
  if (r.status === 409) {
    modal.close();
    await refresh();
  }
  let value;
  let status = r.status;
  try {
    value = await r.json();
    // Some local Lambda adapters leave the integration envelope intact.
    if (typeof value === "string") value = JSON.parse(value);
    if (value && typeof value === "object" && "statusCode" in value && "body" in value) {
      status = Number(value.statusCode);
      let payload = value.body;
      if (value.isBase64Encoded) {
        payload = new TextDecoder().decode(Uint8Array.from(atob(payload), c => c.charCodeAt(0)));
      }
      value = typeof payload === "string" ? JSON.parse(payload) : payload;
    }
  } catch {
    throw Error("The API sent invalid JSON (HTTP " + status + "). Check the server terminal.");
  }
  const detail = value?.error || value?.errorMessage || value?.message;
  if (!r.ok || status >= 400 || detail) {
    throw Error(String(detail || "API request failed (HTTP " + status + ")").slice(0,320));
  }
  if (data?.action !== "extract" &&
      (!Number.isFinite(value?.settings?.temp) || !value?.plan ||
       !Array.isArray(value?.plan?.rows) || !Array.isArray(value?.settings?.beds) ||
       !Array.isArray(value?.places) || !value.rev)) {
    const keys=Object.keys(value || {}).slice(0,8).join(", ");
    throw Error("Incomplete API response. Received fields: " + (keys || "none") + ". Check /api and the server terminal.");
  }
  return value;
}
async function refresh() {
  state = await api();
  render();
}
async function startup() {
  try {
    await refresh();
  } catch (err) {
    $("#nav").replaceChildren();
    $("#app").innerHTML = '<section class="card pad space"><h2>Could not load the drill</h2><p id="diagnostic" class="space"></p><button type="button" class="primary" id="retry">Retry</button> <a href="/api" target="_blank" rel="noopener">Check API</a><p class="space">Keep Docker Desktop running. For a direct DynamoDB connection, run start_direct_windows.bat and open port 8080.</p></section>';
    $("#diagnostic").textContent = err.message;
    $("#retry").onclick = () => location.reload();
  }
}
async function update(action, data = {}) {
  const next = await api({ action, ...data });
  modal.close();
  state = next;
  filter = "All";
  render();
  notify(state.history[0].message);
}
function openBox(title, html) {
  stopTrip();
  modal.innerHTML = `<div class="qhead row"><h2>${title}</h2><div class="spacer"></div>${btn("close", "", "close", "icon", "Close")}</div><div class="pad">${html}<div class="error" role="alert"></div></div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
modal.onclose = () => recognition?.abort();
function grade(r) {
  return r.score >= 80
    ? ["Critical", "red"]
    : r.score >= 50
      ? ["High", "orange"]
      : ["Standard", ""];
}
function stats() {
  const p = state.plan,
    percent =
      p.covered === p.demand ? 100 : Math.floor((100 * p.covered) / p.demand);
  function stat(k, c, label, n, text, extra = "") {
    return `<div>${square(k, c)}<section><div class="label">${label}</div><div class="value">${n}</div><small>${text}</small></section>${extra}</div>`;
  }
  return `<section class="stats">
    ${stat("people", "", "People reported", p.demand, "Across " + p.rows.length + " locations")}
    ${stat("alert", "red", "Critical sites", p.critical, "Score of 80 or above")}
    ${stat("home", "purple", "Shelter beds", p.limits.Beds - p.covered + " <span>/ " + p.limits.Beds + "</span>", "Free after allocation")}
    ${stat("check", "green", "Plan coverage", percent + "%", p.covered + " of " + p.demand + " assigned", '<div class="ring" style="--percent:' + percent + '%"></div>')}
  </section>`;
}
function queue() {
  const rows = state.plan.rows.filter(
    (r) =>
      filter === "All" ||
      filter === grade(r)[0] ||
      (filter === "Gaps" && r.count > r.assigned),
  );
  return `<aside class="card queue"><div class="qhead row"><h2>Priority queue</h2><span class="count">${rows.length}</span><div class="spacer"></div>${btn("filter", filter === "All" ? "Filter" : filter, "filter", "textbtn")}</div>
  <div class="list">${
    rows
      .map((r) => {
        const [g, c] = grade(r);
        return `<button class="item" data-action="site:${r.node}"><div class="badge ${c || "tag"}">${icon("pin", 19)}</div><div class="spacer"><h3>${state.places[r.node]}</h3><small>${r.count} people · ${r.count === r.assigned ? "Fully assigned" : r.count - r.assigned + " unassigned"}</small></div><span class="tag ${c}">${g}</span><span class="chev">${icon("right", 15)}</span></button>`;
      })
      .join("") || '<p class="pad">No sites match this filter.</p>'
  }</div></aside>`;
}
function mapPanel() {
  return `<section class="card mapcard ${expanded ? "expanded" : ""}"><div class="row maphead"><h2>Response map</h2><div class="spacer"></div>
  ${btn("streets", "Streets", "pin", "textbtn")}${btn("routes", routesOn ? "Hide routes" : "Show routes", "route", "textbtn")}<span class="sep"></span>${btn("expand", "", "expand", "icon", "Toggle full map")}</div>
  <div class="map"><svg viewBox="0 0 900 550" preserveAspectRatio="none" aria-label="Schematic Delhi drill map"></svg>
  <div class="zoom">${btn("in", "", "plus", "icon", "Zoom in")}${btn("out", "", "minus", "icon", "Zoom out")}${btn("center", "", "target", "icon", "Recenter")}</div></div>
  <div class="legend">${["Critical", "High", "Standard"].map((t, i) => '<span><i class="dot" style="color:' + ["#f04d49", "#f29824", "#356df0"][i] + '"></i>' + t + "</span>").join("")}
  <span style="color:#00846d">${icon("home", 15)} Shelter</span><span><i class="route"></i> Planned route</span></div></section>`;
}
function recoveryBar() {
  const p = state.plan;
  if (p.covered === p.demand || state.phase !== "Draft") return "";
  return `<section class="row recovery">${icon("alert", 23)}<div class="spacer"><h3>${p.demand - p.covered} people still need a place</h3>
    <div>Add ${shortfall(state.settings).join(", ")} for full coverage.</div></div>
    ${btn("recover", "Preview recovery " + icon("arrow"), "", "secondary")}</section>`;
}
function recover() {
  const d = state.plan.demand;
  const s = JSON.parse(JSON.stringify(state.settings));
  let needed = Math.max(0, d - state.plan.limits.Beds);
  // Spread new capacity among open sites without silently reopening a closed one.
  while (needed > 0) {
    const available = s.beds
      .map((beds, j) => ({ beds, j }))
      .filter((r) => r.beds > 0 && r.beds < 100);
    if (!available.length) break;
    available.sort((a, b) => a.beds - b.beds);
    s.beds[available[0].j]++;
    needed--;
  }
  s.volunteers = Math.min(50, Math.max(s.volunteers, Math.ceil(d / 10)));
  s.blankets = Math.min(500, Math.max(s.blankets, d));
  scenario();
  fillSettings(s);
  $("#modal h2").textContent = "Recovery preview";
  $("#modal p").textContent =
    "Hypothetical additions only. The smallest open shelters receive extra beds first. Closed shelters and road restrictions stay in place. Review before applying.";
  const deltas = s.beds.map((v, j) => v - state.settings.beds[j]);
  deltas.forEach((n, j) => {
    if (n)
      $("#scenario").elements["beds" + j].previousElementSibling.textContent +=
        " (+" + n + ")";
  });
}
function planBar() {
  const p = state.plan,
    gap = p.demand - p.covered;
  return `<section class="bottom card">${square("route")}<div class="spacer"><h3>${state.phase === "Draft" ? "Response plan ready" : state.phase + " · Simulation"}${gap ? " · " + gap + " unassigned" : ""}</h3><small>${p.routes.length} assignments · ${p.covered} blankets · ${Math.ceil(p.covered / 10)} of ${state.settings.volunteers} volunteers needed</small></div>
  ${state.jobs ? btn("tab:3", "Volunteer board", "people", "primary") : btn("review", "Review plan " + icon("arrow"), "", "primary")}</section>`;
}
function resources() {
  const p = state.plan;
  return `<div class="two"><div class="card pad"><h2>Shelters</h2><p>Assigned / available beds</p>
  ${state.hubs.map((n, j) => `<div class="line"><div class="row"><b class="spacer">${state.places[n]}</b>${p.used[j]} / ${state.settings.beds[j] || "Closed"} ${btn("hub:" + j, "", "right", "icon", "Shelter details")}</div><progress value="${p.used[j]}" max="${state.settings.beds[j] || 1}"></progress></div>`).join("")}</div>
  <div class="card pad"><h2>Shared resources</h2>
  ${Object.entries(p.limits)
    .map(
      ([name, n]) =>
        `<div class="line"><div class="row"><span class="spacer">${name}</span><b>${p.covered} / ${n}</b></div><progress value="${p.covered}" max="${n || 1}"></progress></div>`,
    )
    .join("")}
  <p class="space">The drill pools volunteers citywide. Each volunteer can support ten people. Each person needs a bed and a blanket.</p>
  ${btn("scenario", "Edit resources", "filter")}${btn("rules", "Scoring rules", "", "textbtn")}</div></div>`;
}
function historyPanel() {
  return `<section class="card pad"><div class="row"><h2 class="spacer">Drill history</h2>${btn("export", "Export JSON", "down")}</div>
  ${state.history.map((h) => `<div class="line row"><div class="spacer"><b>${h.message}</b><p>${new Date(h.at).toLocaleString()}</p></div><span>${h.covered} / ${h.demand} assigned</span><span class="tag ${h.delta < 0 ? "red" : "green"}">${h.delta > 0 ? "+" : ""}${h.delta}</span></div>`).join("") || '<p class="space">Adjust the scenario or add a report to start the log.</p>'}</section>`;
}
function render() {
  $("#nav").innerHTML = tabs
    .map((v, i) =>
      btn(
        "tab:" + i,
        v,
        ["overview", "resources", "history", "people"][i],
        tab === i ? "active" : "",
      ),
    )
    .join("");
  $("#app").innerHTML =
    `<div class="hero"><div><h1>${tab ? tabs[tab] : "Relief operations"}</h1>
  <div class="loc">${icon("pin", 15)} Delhi, India <span class="sep"></span>${icon("snow", 16)} <b>${state.settings.temp}°C</b><span class="sep"></span> Winter drill</div></div>
  <div class="actions">${tab === 3 ? btn("refresh", "Refresh board", "history") : btn("scenario", "Simulate cold wave", "snow")}${tab === 3 ? btn("tab:0", "Overview", "overview", "primary") : btn("report", "New report", "plus", "primary")}</div></div>
  ${tab === 3 ? volunteers() : tab === 2 ? historyPanel() : watchBar() + stats() + recoveryBar() + (tab ? resources() : `<div class="grid">${mapPanel()}${queue()}</div>`) + planBar()}
  <footer class="row"><div class="spacer">Fictional drill · No live dispatch · ${state.runtime} / ${state.storage}</div>${btn("rules", "How it works", "", "textbtn")}${btn("reset", "Reset", "history", "textbtn")}</footer>`;
  if (!tab) setupMap();
  if (tab === 3) setupBoard();
  if (tab === 0 || tab === 1) drawWeatherBadge();
}
function routesList(routes, site = true) {
  return (
    routes
      .map(
        (r) =>
          `<div class="line"><div class="row"><b class="spacer">${state.places[site ? r.hub : r.src]}</b>${r.count} people</div><small>${r.path.map((n) => state.places[n]).join(" → ")}</small></div>`,
      )
      .join("") || "<p>No assignments.</p>"
  );
}
function site(n) {
  const row = state.plan.rows.find((r) => r.node === n),
    [g, c] = grade(row);
  openBox(
    state.places[n],
    `<div class="row"><span class="tag ${c}">${g} · ${row.score}/100</span><b>${row.assigned} of ${row.count} assigned</b></div>
  <div class="highlight space">Base 20 + exposure ${row.exposed * 30} + requested support ${row.priority * 30} + cold ${Math.max(0, 10 - state.settings.temp) * 3}. Capped at 100.</div>
  <h3>Proposed shelters</h3>${routesList(state.plan.routes.filter((r) => r.src === n))}
  ${row.count > row.assigned ? `<p class="space">${row.count - row.assigned} people still need capacity. Review the plan before approving.</p>` : ""}
  <div class="row space">${btn("review", "Review plan", "route", "primary")}${btn("rules", "How it works", "", "textbtn")}</div>`,
  );
}
function hub(j) {
  openBox(
    state.places[state.hubs[j]] + " shelter",
    `<p>${state.plan.used[j]} assigned · ${state.settings.beds[j]} total beds</p>${routesList(
      state.plan.routes.filter((r) => r.hub === state.hubs[j]),
      false,
    )}<div class="space">${btn("scenario", "Change capacity", "filter")}</div>`,
  );
}
function locked() {
  if (state.phase === "Draft") return false;
  openBox(
    "Plan locked",
    `<p>${state.phase === "Approved" ? "Reopen the plan to make changes." : "This drill has ended. Reset to start again."}</p>${state.phase === "Approved" ? btn("reopen", "Reopen plan") : btn("reset", "Reset drill")}`,
  );
  return true;
}
function scenario() {
  if (locked()) return;
  const s = state.settings;
  openBox(
    "Simulate cold wave",
    `<p>Try a 3°C night with a closed shelter, a blocked bridge and fewer volunteers. Adjust any value before applying.</p>
  <form id="scenario"><div class="row">${btn("storm", "Cold wave preset", "snow", "dark")}${btn("base", "Normal conditions", "", "textbtn")}</div>
  <label>Temperature · <output id="deg"></output>°C<input name="temp" type="range" min="-10" max="20"></label>
  <div class="two"><label>Volunteers<input type="number" required name="volunteers" min="0" max="50"></label><label>Blankets<input type="number" required name="blankets" min="0" max="500"></label></div>
  <label class="row"><input type="checkbox" name="blocked">Block Red Fort–Shahdara crossing</label>
  <section><h3>Shelter beds <small>· 0 closes a shelter</small></h3>
  ${state.hubs.map((n, j) => `<label class="row line"><span class="spacer">${state.places[n]}</span><input required type="number" min="0" max="100" name="beds${j}"></label>`).join("")}</section>
  <div class="highlight"><div id="preview" aria-live="polite"></div><div id="needs"></div></div><button class="primary">Apply scenario ${icon("arrow")}</button></form>`,
  );
  const f = $("#scenario");
  f.oninput = preview;
  f.onsubmit = (e) => {
    e.preventDefault();
    run(() => update("settings", { settings: settings() }));
  };
  fillSettings(s);
}
function settings() {
  const f = $("#scenario").elements;
  return {
    temp: +f.temp.value,
    blankets: +f.blankets.value,
    volunteers: +f.volunteers.value,
    blocked: f.blocked.checked,
    beds: state.hubs.map((_, j) => +f["beds" + j].value),
  };
}
function fillSettings(s) {
  const f = $("#scenario").elements;
  for (const key of ["temp", "blankets", "volunteers"]) f[key].value = s[key];
  f.blocked.checked = s.blocked;
  s.beds.forEach((n, j) => (f["beds" + j].value = n));
  preview();
}
function preview() {
  const s = settings();
  $("#deg").value = s.temp;
  const n = Math.min(
    state.plan.demand,
    s.beds.reduce((a, b) => a + b),
    s.volunteers * 10,
    s.blankets,
  );
  const gaps = shortfall(s);
  $("#needs").textContent = gaps.length
    ? "To reach full coverage, add " + gaps.join(", ") + "."
    : "";
  $("#preview").textContent =
    "Estimated assignments  " +
    state.plan.covered +
    " → " +
    n +
    " · " +
    (state.plan.demand - n) +
    " unassigned";
}
function report() {
  if (locked()) return;
  openBox(
    "New field report",
    `<p>Use fictional data only. ${state.ai ? "Bedrock receives the note and optional drill card." : "Local text classifier · Hindi, Hinglish or English."} Review all fields before saving.</p>
  <form id="report">
    <label>Field note<textarea maxlength="1000" rows="3" placeholder="Timarpur ke paas 8 log bahar hain"></textarea></label>
    ${state.ai ? '<label>Optional fictional drill card · JPEG under 1 MB<input type="file" accept="image/jpeg"></label>' : ""}
    <div class="row">${btn("sample", "Example", "", "textbtn")}${window.SpeechRecognition || window.webkitSpeechRecognition ? btn("voice", "हिंदी", "mic", "secondary", "Dictate Hindi using browser speech service") : ""}<div class="spacer"></div>${btn("extract", state.ai ? "Ask Bedrock" : "Analyze", "arrow")}</div>
    <div class="two"><label>Location<select name="node" required><option value="">Select site</option>${state.places.map((p, i) => `<option value="${i}">${p}</option>`).join("")}</select></label>
    <label>People<input name="count" required type="number" min="1" max="100"></label></div>
    <label class="row"><input type="checkbox" name="exposed">Outdoors without cover</label>
    <label class="row"><input type="checkbox" name="priority">Additional support requested</label>
    <div id="warning" class="sub"></div>
    <button class="primary">Confirm report</button>
  </form>`,
  );
  const f = $("#report");
  f.onchange = checkReport;
  f.onsubmit = (e) => {
    e.preventDefault();
    const v = f.elements;
    run(() =>
      update("report", {
        node: +v.node.value,
        count: +v.count.value,
        exposed: +v.exposed.checked,
        priority: +v.priority.checked,
      }),
    );
  };
}
function checkReport() {
  const f = $("#report"),
    v = f.elements.node.value;
  const warning =
    v === ""
      ? ""
      : state.hubs.includes(+v)
        ? "This is a shelter. Select a field location."
        : state.reports.some((r) => r.node === +v)
          ? "Possible duplicate. A report already exists here."
          : "";
  $("#warning").textContent = warning;
  f.querySelector("button.primary").disabled = !!warning;
}
async function extract() {
  const f = $("#report"),
    file = f.querySelector("[type=file]")?.files[0];
  if (file && (file.size > 1000000 || file.type !== "image/jpeg"))
    throw Error("Use a JPEG under 1 MB.");
  let photo;
  if (file)
    photo = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(Error("Could not read the file."));
      reader.readAsDataURL(file);
    });
  const data = await api({
    action: "extract",
    note: f.querySelector("textarea").value,
    photo,
  });
  const v = f.elements;
  v.node.value = data.node ?? "";
  v.count.value = data.count ?? "";
  v.exposed.checked = data.exposed === 1;
  v.priority.checked = data.priority === 1;
  checkReport();
  if (!$("#warning").textContent)
    $("#warning").textContent =
      !v.node.value || !v.count.value
        ? "Some details are unclear. Select a site and check the count."
        : "Check the extracted details before confirming.";
}
function shortfall(s) {
  const d = state.plan.demand;
  return [
    [d - s.beds.reduce((a, b) => a + b), "beds"],
    [d - s.blankets, "blankets"],
    [Math.ceil(d / 10) - s.volunteers, "volunteers"],
  ]
    .filter(([n]) => n > 0)
    .map(([n, name]) => n + " " + (n === 1 ? name.slice(0, -1) : name));
}
function review() {
  const p = state.plan,
    gap = p.demand - p.covered;
  const limit = Object.entries(p.limits)
    .filter(([k, v]) => v === p.covered)
    .map(([k]) => k)
    .join(", ");
  openBox(
    "Response plan",
    `<div class="highlight"><b>${p.covered} of ${p.demand} assigned · ${state.phase}</b><br>${gap ? "Shortfall of " + gap + " · Limited by " + limit : "All reported people have a proposed place."}</div>
  ${gap && state.phase === "Draft" ? '<div class="line"><b>To reach full coverage</b><p>Add ' + shortfall(state.settings).join(", ") + ".</p>" + btn("scenario", "Test a change", "filter") + "</div>" : ""}
  ${
    p.greedy
      ? `<section class="line"><h3>${((1 - p.distance / p.greedy) * 100).toFixed(1)}% lower travel cost vs. nearest first</h3>
  <small>Nearest first · ${p.greedy.toLocaleString()}</small>
  <progress value="${p.greedy}" max="${p.greedy}" style="accent-color:#9aa9bc"></progress>
  <small>WinterShield · ${p.distance.toLocaleString()}</small>
  <progress value="${p.distance}" max="${p.greedy}"></progress>
  <p>Same number of people, same priority rules. Cost sums schematic distance per person. Lower is better.</p></section>`
      : ""
  }
  ${p.rows
    .map(
      (
        r,
      ) => `<div class="line"><div class="row"><b class="spacer">${state.places[r.node]}</b><span class="tag ${r.assigned < r.count ? "red" : "green"}">${r.assigned} / ${r.count}</span></div>
  <small>${
    p.routes
      .filter((t) => t.src === r.node)
      .map((t) => state.places[t.hub] + " × " + t.count)
      .join(" · ") || "No capacity"
  }</small></div>`,
    )
    .join("")}
  <p class="space">Simulation only. No messages will be sent. ${gap ? "Unassigned people remain visible in the queue." : ""}</p>
  <div class="row">${btn("export", "JSON", "down")}<div class="spacer"></div>
  ${state.phase === "Draft" ? (p.covered ? btn("approve", gap ? "Approve partial plan" : "Approve plan", "check", "primary") : btn("scenario", "Add capacity")) : state.phase === "Approved" ? btn("reopen", "Reopen", "", "textbtn") + btn("dispatch", "Simulate dispatch", "", "primary") : btn("reset", "New drill")}</div>`,
  );
}
function voice() {
  if (
    !confirm(
      "Your browser may send audio to its speech service. Use fictional notes only. Continue?",
    )
  )
    return;
  recognition = new (
    window.SpeechRecognition || window.webkitSpeechRecognition
  )();
  recognition.lang = "hi-IN";
  recognition.onresult = (e) => {
    if (modal.open && $("#report textarea")) {
      $("#report textarea").value = e.results[0][0].transcript;
      if (!state.ai) run(extract);
    }
  };
  recognition.onerror = () =>
    notify("Speech unavailable. Type your report instead.");
  recognition.onstart = () => {
    if ($("#warning")) $("#warning").textContent = "Listening in Hindi…";
  };
  recognition.onend = () => {
    if ($("#warning")?.textContent === "Listening in Hindi…")
      $("#warning").textContent = "";
  };
  recognition.start();
}
function download() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "WinterShield-" + state.rev.slice(0, 8) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const actions = {
  streets: () => streetView(0),
  weather: weatherDialog,
  useWeather,
  demand: demandDialog,
  refresh: refresh,
  claim: (i) => shiftAction("claim", i),
  release: (i) => shiftAction("release", i),
  depart: (i) => shiftAction("depart", i),
  complete: (i) => shiftAction("complete", i),
  track: (i) => streetView(+i),
  replay: (i) => replay(+i),

  tab: (i) => {
    tab = +i;
    expanded = false;
    render();
  },
  close: () => modal.close(),
  site: (n) => site(+n),
  hub: (j) => hub(+j),
  routes: () => {
    routesOn = !routesOn;
    render();
  },
  expand: () => {
    expanded = !expanded;
    render();
  },
  in: () => {
    zoom = Math.min(3, zoom * 1.35);
    pan(cx, cy);
  },
  out: () => {
    zoom = Math.max(1, zoom / 1.35);
    pan(cx, cy);
  },
  center: () => {
    zoom = 1;
    pan(450, 275);
  },
  filter: () =>
    openBox(
      "Filter priority queue",
      ["All", "Critical", "High", "Standard", "Gaps"]
        .map((v) =>
          btn(
            "choose:" + v,
            v === "Gaps" ? "Unassigned" : v,
            "",
            filter === v ? "primary" : "textbtn",
          ),
        )
        .join(""),
    ),
  choose: (v) => {
    filter = v;
    modal.close();
    render();
  },
  recover,
  scenario,
  storm: () =>
    fillSettings({
      temp: 3,
      volunteers: 8,
      blankets: 90,
      beds: [24, 0, 18, 28, 24],
      blocked: true,
    }),
  base: () => fillSettings(state.base),
  report,
  extract,
  voice,
  review,
  export: download,
  sample: () => {
    $("#report textarea").value =
      "Yamuna Bazaar mein 12 log bahar hain, madad chahiye.";
    return extract();
  },
  approve: async () => {
    await update("approve");
    review();
  },
  dispatch: () => update("dispatch"),
  reopen: () => update("reopen"),
  reset: () =>
    openBox(
      "Reset shared drill?",
      `<p>This clears added reports, decisions and history for everyone using this demo. Export first to keep a snapshot.</p><div class="row">${btn("export", "Export", "down")}${btn("confirmReset", "Reset drill", "", "primary")}</div>`,
    ),
  confirmReset: () => {
    tab = 0;
    zoom = 1;
    cx = 450;
    cy = 275;
    expanded = false;
    return update("reset");
  },
  rules: () =>
    openBox(
      "How the drill works",
      `<h3>1 · Review</h3><p>Numbers on the map are reported people. Green houses are shelters. Tap any marker for details. Locations, weather and capacity are fictional.</p>
 <h3>2 · Prioritize</h3><p>Start at 20. Add 30 for outdoor exposure, 30 for requested support and 3 per degree below 10°C. Cap at 100. Critical starts at 80 and high at 50. These are demonstration weights only.</p>
 <h3>3 · Allocate</h3><p>One person uses one blanket, one bed and a tenth of pooled volunteer capacity. Maximize coverage, then total priority served, then minimize travel on a synthetic road graph. Distances are schematic.</p>
 <h3>4 · Confirm</h3><p>A human approves each plan. Dispatch is a recorded simulation. Never use this prototype for real emergencies.</p>${btn("review", "Review plan", "arrow", "primary")}`,
    ),
};
async function run(fn) {
  try {
    await fn();
  } catch (e) {
    notify(e.message || "Request failed");
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const [k, v] = b.dataset.action.split(":");
  run(async () => {
    b.disabled = true;
    try {
      await actions[k](v);
    } finally {
      b.disabled = false;
    }
  });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.open && expanded) actions.expand();
  if (["Enter", " "].includes(e.key) && e.target.matches(".marker")) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
});
modal.addEventListener("close", stopTrip);
startup();
