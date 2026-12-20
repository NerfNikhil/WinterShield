const $ = (s) => document.querySelector(s),
  root = $("#screen"),
  box = $("#box");
const paths = {
  people:
    "M16 21V19Q16 15 9 15T2 19V21 M13 7A4 4 0 1 1 5 7A4 4 0 1 1 13 7 M17 4Q23 7 17 10 M18 15Q22 16 22 20",
  depot: "M2 11L12 2L22 11 M5 9V21H10V14H14V21H19V9",
  route:
    "M8 18A3 3 0 1 1 2 18A3 3 0 1 1 8 18M22 6A3 3 0 1 1 16 6A3 3 0 1 1 22 6M8 18H18A3 3 0 0 0 18 12H6A3 3 0 0 1 6 6H16",
  arrow: "M3 12H21M14 5L21 12L14 19",
  plus: "M4 12H20M12 4V20",
  close: "M5 5L19 19M5 19L19 5",
  refresh: "M4 10A8 8 0 1 1 6 18 M4 4V10H10",
  check: "M3 12L9 18L21 5",
  bell: "M5 16V10A7 7 0 0 1 19 10V16L21 18H3L5 16 M10 21H14",
  pin: "M12 22Q4 14 4 10A8 8 0 1 1 20 10Q20 14 12 22 M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10",
  exit: "M11 3H4V21H11 M10 12H21L16 7 M21 12L16 17",
  clock: "M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 6V12L16 14",
  mic: "M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 10Q5 17 12 17T19 10M12 17V22",
  box: "M3 7L12 2L21 7V17L12 22L3 17Z M3 7L12 12L21 7 M12 12V22 M7.5 4.5L16.5 9.5",
};
const icon = (k, n = 18) =>
  `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const btn = (act, t, cls = "", ic = "") =>
  `<button type="button" data-do="${act}" class="btn ${cls}" aria-label="${t || act.split(":")[0]}">${ic ? icon(ic) : ""}${t || ""}</button>`;
const tag = (t, c = "blue") => `<span class="pill ${c}">${t}</span>`;
const time = (t) =>
  new Date(t * 1000).toLocaleString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
    hour12: false,
  });
const id = (n) => "WS-" + String(n).padStart(3, "0");
const roles = {
  citizen: [
    "Citizen",
    "Report a need",
    "Tell a coordinator where people need blankets and follow the delivery.",
    "people",
  ],
  ngo: [
    "NGO coordinator",
    "Manage relief",
    "Verify reports, reserve supplies and coordinate volunteer pickups.",
    "depot",
  ],
  volunteer: [
    "Volunteer",
    "Take a delivery",
    "Claim a shift, preview the journey and confirm the handoff.",
    "route",
  ],
};
const stages = ["Pending", "Open", "Claimed", "En route", "Delivered"];
const colors = ["amber", "blue", "violet", "blue", "green"];
let accountList = [],
  data = null,
  token = sessionStorage.getItem("ws3") || "",
  filter = "All",
  busy = false,
  toastTimer,
  weather = null,
  recognition,
  roadMap,
  roadFrame,
  lastRoad = 0,
  polling = false,
  alertOn = false;
const sum = (rs) => rs.reduce((a, b) => a + b.count, 0);
const active = (r) => stages.slice(0, 4).includes(r.status);
const getRow = (n) => data.cases.find((r) => r.id === +n);
const city = (n) => data.places[n];
function flash(s, err = false) {
  const el = err && box.open ? $("#error") : $("#toast");
  el.textContent = s;
  if (el.id === "toast") {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.textContent = ""), 4500);
  }
}
function cleanup() {
  recognition?.abort();
  recognition = null;
  roadMap?.remove();
  roadMap = null;
  cancelAnimationFrame(roadFrame);
}
box.addEventListener("close", () => {
  if (!box.open) cleanup();
});
function modal(title, html, wide = false) {
  cleanup();
  box.classList.toggle("wide", wide);
  box.innerHTML = `<section class="panelTitle"><h2>${title}</h2>${btn("close", "", "light small", "close")}</section><section class="pad">${html}<div id="error" role="alert"></div></section>`;
  if (!box.open) box.showModal();
  box.scrollTop = 0;
}
async function request(d) {
  const r = await fetch("/ops", {
    method: d ? "POST" : "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
    headers: { "Content-Type": "application/json", "X-Session": token },
    body: d ? JSON.stringify(d) : undefined,
  });
  let v = await r.json().catch(() => {
    throw Error("Invalid response. Check the server terminal.");
  });
  if (v?.statusCode && v?.body) v = JSON.parse(v.body);
  if (r.status === 401 && token) {
    sessionStorage.removeItem("ws3");
    token = "";
    data = null;
    box.close();
    await start();
  }
  if (!r.ok || v?.error || v?.errorMessage)
    throw Object.assign(
      Error(v?.error || v?.errorMessage || "Server unavailable."),
      { status: r.status },
    );
  return v;
}
async function safe(fn) {
  try {
    await fn();
  } catch (e) {
    flash(e.message, true);
  }
}
function skyline() {
  let seed = 46,
    s = "";
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < 108; i++)
    s += `<circle cx="${rand() * 700}" cy="${rand() * 258}" r="${rand() * 1.5 + 0.6}" fill="#e7f5ff" opacity="${0.35 + rand() * 0.55}"/>`;
  for (let j = 0; j < 2; j++) {
    let x = 45 - j * 45;
    while (x < 750) {
      const w = 22 + rand() * 53,
        h = 14 + rand() * 72 + (j ? 0 : 32);
      s += `<g transform="translate(${x} ${300 - h})"><rect width="${w}" height="${h}" fill="${j ? "#102e61" : "#265391"}"/>`;
      for (let a = 6; a < w - 7; a += 10)
        for (let b = 6; b < h - 7; b += 12)
          if (rand() > 0.45)
            s += `<rect x="${a}" y="${b}" width="4" height="6" rx="1" fill="${rand() > 0.35 ? "#8cc9fa" : "#ffda91"}" opacity="${0.4 + rand() * 0.48}"/>`;
      s += "</g>";
      x += w - 1;
    }
  }
  return `<svg class="skyline" viewBox="0 0 710 300" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><defs><radialGradient id="halo"><stop stop-color="#c5ecff" stop-opacity=".58"/><stop offset="1" stop-color="#b4dbff" stop-opacity="0"/></radialGradient><linearGradient id="fade"><stop stop-color="#113371"/><stop offset=".33" stop-color="#123676" stop-opacity="0"/></linearGradient></defs>
 <circle cx="512" cy="119" r="152" fill="url(#halo)"/><circle cx="512" cy="119" r="61" fill="#e7f5ff"/>
 <path d="M0 201L141 123L211 162L350 94L468 155L577 102L722 174V300H0" fill="#90c9fa" opacity=".16"/>
 ${s}
 <g transform="translate(345 102)" fill="#102754" stroke="#5487c1" stroke-width="1.5">
 <path fill-rule="evenodd" d="M0 198L9 75H0V58H16V31H35V16H48V6H89V16H102V31H121V58H137V75H128L137 198Z M42 198V126A26.5 31 0 0 1 95 126V198Z"/>
 <path d="M12 76H126M15 57H123M35 30H102M5 177H41M95 177H132M18 77L14 174M119 77L123 174" fill="none"/>
 <rect x="51" y="39" width="35" height="9" rx="1" fill="#ffd689" stroke="none"/></g>
 <path fill="#0b244d" d="M0 272Q193 244 308 280T707 254V301H0Z"/>
 <rect width="710" height="300" fill="url(#fade)"/></svg>`;
}
function home() {
  $("#profile").innerHTML = "";
  root.innerHTML = `<section class="splash">${skyline()}<div class="copy"><div class="eyebrow">Delhi · Winter relief exercise</div><h1>Get blankets to the people who need them.</h1><p>Report a need, find supplies and follow a volunteer’s journey from pickup to delivery.</p></div></section>
 <div class="row welcome"><h2 class="grow">Choose your role</h2>${tag("Practice workspace", "blue")}</div>
 <section class="cards">${Object.entries(roles)
   .map(
     ([role, [name, title, desc, ic]]) =>
       `<div class="card role"><div class="roleIcon">${icon(ic, 27)}</div><h2>${name}</h2><p>${desc}</p>${btn("login:" + role, title, role === "ngo" ? "primary" : "", "arrow")}</div>`,
   )
   .join("")}</section>
 <div class="foot"><span>Fictional reports only · No emergency services are contacted</span><span>WinterShield &nbsp; / &nbsp; 03</span></div>`;
}
async function start() {
  try {
    accountList = (await request({ action: "accounts" })).accounts;
    if (!Array.isArray(accountList))
      throw Error("Missing account list. Check /ops.");
    if (token) await sync(true);
    else home();
  } catch (e) {
    if (!token && accountList.length) {
      home();
      flash(e.message);
      return;
    }
    root.innerHTML =
      '<section class="card pad title"><h2>Could not open WinterShield</h2><p id="fault"></p>' +
      btn("retry", "Retry") +
      "</section>";
    $("#fault").textContent = e.message;
  }
}
function login(role) {
  const accounts = accountList.filter((a) => a.role === role);
  modal(
    roles[role][0] + " sign-in",
    `<form id="login"><label>Exercise account<select name="user">${accounts.map((a) => `<option value="${a.user}">${a.name}</option>`).join("")}</select></label><label>Access code<input required type="password" autocomplete="current-password" name="code" maxlength="80"></label><div id="hint" class="notice"></div><button class="btn primary">Sign in ${icon("arrow")}</button><p>Each tab has its own session. Open a new tab for another role.</p></form>`,
  );
  const f = $("#login");
  function hint() {
    const a = accounts.find((a) => a.user === f.elements.user.value);
    $("#hint").textContent = a.code
      ? "Local demo code · " + a.code
      : "Use the private code issued by the exercise organizer.";
    f.elements.code.value = "";
  }
  hint();
  f.elements.user.onchange = hint;
  f.onsubmit = (e) => {
    e.preventDefault();
    safe(async () => {
      const res = await request({
        action: "login",
        ...Object.fromEntries(new FormData(f)),
      });
      if (!res.token) throw Error("Sign-in failed.");
      token = res.token;
      sessionStorage.setItem("ws3", token);
      filter = "All";
      box.close();
      await sync(true);
    });
  };
}
async function sync(force = false) {
  if (!token || polling || busy || (!force && (box.open || document.hidden)))
    return;
  polling = true;
  const who = token;
  try {
    const latest = await request();
    if (who !== token || busy || (!force && box.open)) return;
    if (!latest.role || !Array.isArray(latest.cases))
      throw Error("Missing board data. Check the server.");
    if (!force && data && latest.rev === data.rev) {
      if ($("#live")) $("#live").textContent = "Connected";
      return;
    }
    const old = data?.events[0]?.seq || 0;
    data = latest;
    render();
    if (!force && data.events[0]?.seq > old) {
      const event = data.events[0],
        line = (event.case ? id(event.case) + " · " : "") + event.message;
      flash(line);
      if (alertOn && window.Notification?.permission === "granted")
        new Notification("WinterShield exercise", { body: line });
    }
  } finally {
    polling = false;
  }
}
async function save(action, fields = {}) {
  if (busy) return;
  busy = true;
  try {
    const v = await request({ action, rev: data.rev, ...fields });
    if (!v?.cases) throw Error("Missing board data.");
    data = v;
    box.close();
    filter = "All";
    render();
    flash(data.events[0]?.message || "Saved");
  } catch (e) {
    if (e.status === 409) {
      box.close();
      busy = false;
      await sync(true);
    }
    throw e;
  } finally {
    busy = false;
  }
}
function progress(r) {
  const idx = stages.indexOf(r.status);
  return idx < 0
    ? ""
    : `<div class="progress">${["Received", "Approved", "Claimed", "En route", "Delivered"].map((v, i) => `<div class="step ${i <= idx ? "done" : ""} ${i === idx ? "current" : ""}">${v}</div>`).join("")}</div>`;
}
function metric(ic, label, v, sub, c = "") {
  return `<div class="metric"><div class="roleIcon ${c}">${icon(ic, 22)}</div><div><b>${label}</b><h2>${v}</h2><small>${sub}</small></div></div>`;
}
function metrics() {
  const rows = data.cases,
    pending = rows.filter((r) => r.status === "Pending"),
    delivered = rows.filter((r) => r.status === "Delivered"),
    current = rows.filter((r) =>
      ["Open", "Claimed", "En route"].includes(r.status),
    );
  if (data.role === "ngo")
    return `<section class="metrics">${metric("clock", "Needs review", pending.length, sum(pending) + " blankets requested", "amber")}${metric(
      "box",
      "Free stock",
      data.stock.reduce((a, b) => a + b, 0),
      "Across five depots",
    )}${metric("route", "Reserved", sum(current), current.length + " open deliveries", "violet")}${metric("check", "Delivered", sum(delivered), delivered.length + " confirmed trips", "green")}</section>`;
  return "";
}
function rowCard(r) {
  const status = r.status,
    role = data.role,
    k = stages.indexOf(status);
  let actions = "";
  const add = (act, t, c = "primary", ic = "") =>
    (actions += btn(act + ":" + r.id, t, c, ic));
  if (role === "citizen" && status === "Pending")
    add("withdraw", "Withdraw", "light danger");
  if (role === "ngo") {
    if (status === "Pending") {
      add("review", "Review request", "primary", "arrow");
      add("reject", "Reject", "light danger");
    }
    if (status === "Open")
      add("cancel", "Cancel and return stock", "light danger");
    if (r.position && r.position.at > Date.now() / 1000 - 900)
      actions += tag("Location shared", "green");
  }
  if (role === "volunteer") {
    if (
      status === "Open" &&
      !data.cases.some((x) => ["Claimed", "En route"].includes(x.status))
    )
      add("claim", "Claim delivery", "primary", "plus");
    if (status === "Claimed") {
      add("depart", "Start trip", "primary", "route");
      add("release", "Release", "light");
    }
    if (status === "En route") {
      add("complete", "Confirm delivery", "primary", "check");
      add("locate", "Share location", "small", "pin");
      add("stopLocation", "Stop sharing", "light small");
    }
  }
  if (r.hub !== null && k >= 1) add("map", "Street route", "small", "route");
  return `<article class="entry"><div class="row"><div class="grow eyebrow labelCode">${id(r.id)} · ${time(r.created)}</div>${tag(status, colors[k] || "gray")}</div>
 <h3>${city(r.node)}</h3><p>${r.count} blankets ${r.hub !== null && k >= 1 ? " · Pickup at " + city(r.hub) : ""}${r.owner ? " · " + accountList.find((a) => a.user === r.owner)?.name : ""}</p>
 ${r.exposed || r.priority ? `<div class="row wraprow short">${r.exposed ? tag("Outdoors", "amber") : ""}${r.priority ? tag("Support requested", "violet") : ""}</div>` : ""}
 ${role !== "ngo" ? progress(r) : ""}
 ${actions ? `<div class="row actions">${actions}</div>` : ""}</article>`;
}
function inventory() {
  return `<section class="card pad"><div class="row"><h3 class="grow">Available blankets</h3>${btn("restock", "Restock", "small", "plus")}</div>
 ${data.hubs.map((n, i) => `<div class="stock"><div class="row"><b class="grow">${city(n)}</b><b>${data.stock[i]}</b></div><div class="track"><i class="${data.stock[i] < 10 ? "low" : ""}" style="width:${(100 * data.stock[i]) / Math.max(1, ...data.stock)}%"></i></div></div>`).join("")}</section>`;
}
function activity(all = false) {
  return `<section class="card pad"><div class="row"><h3 class="grow">Activity</h3>${!all ? btn("activity", "View all", "light small") : ""}</div>
 ${
   data.events
     .slice(0, all ? 150 : 4)
     .map(
       (e) =>
         `<div class="log"><b>${e.message}</b><p>${e.case ? id(e.case) + " · " : ""}${e.actor ? e.actor + " · " : ""}${time(e.at)} IST</p></div>`,
     )
     .join("") || '<p class="short">Updates will appear here.</p>'
 }</section>`;
}
function render() {
  if (!data) return;
  const role = data.role,
    ngo = role === "ngo",
    citizen = role === "citizen";
  $("#profile").innerHTML =
    `<div class="avatar">${data.name[0]}</div><strong>${data.name}</strong>${btn("alerts", "", "small light", "bell")}${btn("logout", "", "small", "exit")}`;
  const filters = [
    "All",
    ...(ngo ? ["Pending"] : []),
    "Open",
    "En route",
    "Delivered",
  ];
  let rows = data.cases.filter(
    (r) =>
      filter === "All" ||
      r.status === filter ||
      (filter === "Open" && r.status === "Claimed"),
  );
  if (ngo)
    rows.sort(
      (a, b) =>
        Number(b.status === "Pending") - Number(a.status === "Pending") ||
        Number(active(b)) - Number(active(a)) ||
        b.exposed + b.priority - (a.exposed + a.priority),
    );
  if (role === "volunteer")
    rows.sort(
      (a, b) =>
        (a.status === "Delivered" ? 2 : a.status === "Open" ? 1 : 0) -
        (b.status === "Delivered" ? 2 : b.status === "Open" ? 1 : 0),
    );
  const panel = `<section class="card"><div class="panelTitle"><h2>${ngo ? "Request queue" : citizen ? "My reports" : "Deliveries"}</h2>${tag(rows.length + " shown", "gray")}</div>
 ${!citizen ? `<div class="tabs">${filters.map((f) => btn("filter:" + f, f, filter === f ? "chosen" : "")).join("")}</div>` : ""}
 ${rows.map(rowCard).join("") || `<div class="empty"><div class="roleIcon">${icon(roles[role][3], 25)}</div><h3>${filter !== "All" ? "No matching requests" : citizen ? "No reports yet" : ngo ? "Ready for the first report" : "No deliveries available"}</h3><p>${citizen ? "Send a fictional request to the NGO coordinator." : ngo ? "Reports submitted in the Citizen portal appear here automatically." : "An approved request will appear here when stock is reserved."}</p>${citizen ? btn("report", "Create a report", "primary", "plus") : btn("refresh", "Refresh", "small", "refresh")}</div>`}</section>`;
  root.innerHTML = `<div class="row title"><div class="grow"><div class="eyebrow">${roles[role][0]} · Delhi</div><h1>${ngo ? "Relief operations" : citizen ? "Request winter aid" : "Volunteer shifts"}</h1></div>
 <span class="pill green"><i class="pulse"></i><span id="live">Connected</span></span>
 ${btn("refresh", "", "", "refresh")}${citizen ? btn("report", "New report", "primary", "plus") : ngo ? btn("analytics", "Analytics", "primary", "route") : ""}</div>
 ${metrics()}<div class="split"><section class="stack">${panel}</section><aside class="stack">
 ${ngo ? inventory() : `<div class="highlight"><div class="eyebrow">Field guide</div><h2>${citizen ? "One report per area" : "One active trip at a time"}</h2><p>${citizen ? "Use a neighborhood and a headcount. Leave out personal details. A coordinator reviews your request before dispatch." : "Check the depot and route before claiming. Start the trip at pickup. Confirm delivery only after the simulated handoff."}</p>${citizen ? btn("report", "Report a need", "", "arrow") : btn("refresh", "Check for shifts", "", "refresh")}</div>`}
 ${activity()}${ngo ? `<div class="notice">${icon("clock", 22)}<div><b id="weather">Delhi weather</b><div id="reading">Checking Open-Meteo…</div><small>Weather context only</small></div></div>` : ""}
 </aside></div><div class="foot"><span>${data.runtime} / ${data.storage} · Sync every 5 seconds · IST</span><a href="/simulation">Open separate crisis simulator →</a><span>Exercise only · No emergency response</span></div>`;
  if (ngo) loadWeather();
}
function newReport() {
  modal(
    "Report a need",
    `<form id="newReport"><p>Fictional examples only. Use Hindi, Hinglish or English. Review the proposed fields before sending.</p>
 <label>Field note<textarea name="note" rows="3" maxlength="1000" placeholder="Yamuna Bazaar mein 12 log bahar hain, madad chahiye."></textarea></label>
 ${data.ai ? '<label>Optional fictional report card · JPEG under 1 MB<input type="file" accept="image/jpeg" id="photo"></label>' : ""}
 <div class="row wraprow">${btn("example", "Example", "light small")}${window.SpeechRecognition || window.webkitSpeechRecognition ? btn("voice", "हिंदी", "small", "mic") : ""}<div class="grow"></div>${btn("analyze", data.ai ? "Ask Bedrock" : "Analyze note", "small", "arrow")}</div>
 <div class="duo"><label>Area<select name="node" required><option value="">Select area</option>${data.places.map((v, i) => (data.hubs.includes(i) ? "" : `<option value="${i}">${v}</option>`)).join("")}</select></label><label>People<input required name="count" type="number" min="1" max="100"></label></div>
 <label class="row"><input type="checkbox" name="exposed">Outdoors without shelter</label>
 <label class="row"><input type="checkbox" name="priority">Additional support requested</label>
 <div class="notice" id="analysis">${data.ai ? "Optional Bedrock analysis sends notes and images to AWS." : "Local text analysis · No audio or notes are stored in the case."}</div>
 <button class="btn primary">Submit report ${icon("arrow")}</button></form>`,
  );
  const f = $("#newReport");
  f.onsubmit = (e) => {
    e.preventDefault();
    const v = f.elements;
    safe(() =>
      save("submit", {
        node: +v.node.value,
        count: +v.count.value,
        exposed: +v.exposed.checked,
        priority: +v.priority.checked,
      }),
    );
  };
}
async function analyze() {
  const f = $("#newReport"),
    file = $("#photo")?.files[0];
  let photo;
  if (file) {
    if (file.type !== "image/jpeg" || file.size > 1000000)
      throw Error("Choose a JPEG under 1 MB.");
    photo = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result.split(",")[1]);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  const v = f.elements;
  if (!v.note.value.trim() && !photo)
    throw Error("Enter a note or fill in the fields directly.");
  const r = await request({ action: "extract", note: v.note.value, photo });
  if (!box.open || !f.isConnected) return;
  v.node.value = r.node ?? "";
  v.count.value = r.count ?? "";
  v.exposed.checked = r.exposed === 1;
  v.priority.checked = r.priority === 1;
  $("#analysis").textContent =
    v.node.value && v.count.value
      ? "Check the location, count and flags before sending."
      : "Some details are unclear. Complete the fields manually.";
}
function voice() {
  if (
    !confirm(
      "Your browser may send audio to its speech service. Dictate a fictional note in Hindi?",
    )
  )
    return;
  const f = $("#newReport");
  recognition = new (
    window.SpeechRecognition || window.webkitSpeechRecognition
  )();
  recognition.lang = "hi-IN";
  recognition.onstart = () => ($("#analysis").textContent = "Listening…");
  recognition.onresult = (e) => {
    if (f.isConnected && box.open) {
      f.elements.note.value = e.results[0][0].transcript;
      safe(analyze);
    }
  };
  recognition.onerror = () =>
    flash("Speech unavailable. Type a note instead.", true);
  recognition.start();
}
let weatherBusy = false;
async function loadWeather() {
  if (weatherBusy) return;
  weatherBusy = true;
  try {
    if (!weather || Date.now() - weather.fetched >= 600000) {
      const res = await fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=28.65&longitude=77.23&current=temperature_2m,wind_speed_10m&timezone=Asia%2FKolkata",
        { signal: AbortSignal.timeout(8000) },
      );
      const w = (await res.json()).current;
      if (
        !Number.isFinite(w?.temperature_2m) ||
        !Number.isFinite(w?.wind_speed_10m) ||
        !w.time
      )
        throw Error();
      weather = {
        fetched: Date.now(),
        text:
          w.temperature_2m +
          "°C · Wind " +
          w.wind_speed_10m +
          " km/h · " +
          w.time.replace("T", " ") +
          " IST",
      };
    }
    if ($("#reading")) $("#reading").textContent = weather.text;
  } catch {
    if ($("#reading"))
      $("#reading").textContent =
        "Estimate unavailable. Dispatch remains online.";
  } finally {
    weatherBusy = false;
  }
}
function review(n) {
  const r = getRow(n);
  modal(
    "Review " + id(n),
    `<form id="approval"><div><h2>${city(r.node)}</h2><p>${r.count} people · One blanket per person</p></div>
 <div class="row wraprow">${r.exposed ? tag("Outdoors", "amber") : ""}${r.priority ? tag("Support requested", "violet") : ""}</div>
 <label>Pickup depot<select name="hub" required></select></label><div id="advice" class="notice"></div>
 ${btn("compare:" + n, "Compare road distances", "small", "route")}
 <p>Road lookup sends the fixed neighborhood centers to OSRM. The coordinator confirms the choice. Stock is checked again when you approve.</p>
 <button class="btn primary" id="reserve">Approve and reserve ${r.count}</button></form>`,
  );
  drawOptions(r);
  const f = $("#approval");
  f.onsubmit = (e) => {
    e.preventDefault();
    safe(() => save("approve", { id: r.id, hub: +f.elements.hub.value }));
  };
}
function drawOptions(r, meters = null) {
  const options = r.options
    .map((o, i) => ({ ...o, d: meters ? meters[i] : o.cost }))
    .filter((o) => Number.isFinite(o.d))
    .sort((a, b) => a.d - b.d);
  const enough = options.filter((o) => o.available >= r.count);
  const f = $("#approval");
  f.elements.hub.innerHTML = options
    .map(
      (o) =>
        `<option value="${o.hub}" ${o.available < r.count ? "disabled" : ""}>${city(o.hub)} · ${o.available} free · ${meters ? (o.d / 1000).toFixed(1) + " km" : o.d + " units"}</option>`,
    )
    .join("");
  $("#reserve").disabled = !enough.length;
  if (enough.length) f.elements.hub.value = enough[0].hub;
  $("#advice").textContent = enough.length
    ? meters
      ? "Shortest available drive to this area from a stocked depot."
      : "Suggested from the fictional road graph. Use Compare for a road-based ranking."
    : "No single eligible depot covers this request. Restock first.";
}
async function roadRequest(url) {
  if (Date.now() - lastRoad < 1200)
    throw Error("Wait a moment before the next route lookup.");
  lastRoad = Date.now();
  const r = await fetch("https://router.project-osrm.org/" + url, {
    signal: AbortSignal.timeout(11000),
  });
  const result = await r.json();
  if (result.code !== "Ok") throw Error("No road result.");
  return result;
}
const coords = (list) =>
  list.map((n) => data.geo[n].slice().reverse().join(",")).join(";");
async function compare(n) {
  const f = $("#approval"),
    r = getRow(n);
  try {
    const result = await roadRequest(
      "table/v1/driving/" +
        coords([...r.options.map((o) => o.hub), r.node]) +
        "?sources=0;1;2;3;4&destinations=5&annotations=distance",
    );
    const meters = result.distances.map((a) => a[0]);
    if (meters.length !== 5 || !meters.some(Number.isFinite)) throw Error();
    if (box.open && f.isConnected) drawOptions(r, meters);
  } catch {
    if (f.isConnected)
      flash(
        "Road comparison unavailable. The schematic recommendation remains available.",
        true,
      );
  }
}
async function route(n) {
  const r = getRow(n),
    a = data.geo[r.hub],
    b = data.geo[r.node];
  modal(
    "Delivery route · " + id(n),
    `<h3>${city(r.hub)} → ${city(r.node)}</h3><div id="road"></div><div class="notice" id="directions">Checking the road service…</div><p class="short">OSRM preview between approximate area centers. Moving marker is a simulation. No live traffic or navigation guidance. © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a></p>
 ${r.position && r.position.at > Date.now() / 1000 - 900 ? `<p class="short">Volunteer check-in · ${r.position.lat}, ${r.position.lon} · ${time(r.position.at)} IST · approximate</p>` : ""}`,
    true,
  );
  const m = (roadMap = L.map("road", { zoomSnap: 0.25 }).fitBounds([a, b], {
    padding: [38, 38],
  }));
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(m);
  for (const [pt, label, color] of [
    [a, "Pickup", "#2056e5"],
    [b, "Delivery", "#007e67"],
  ])
    L.circleMarker(pt, {
      radius: 10,
      color: "white",
      weight: 3,
      fillColor: color,
      fillOpacity: 1,
    })
      .addTo(m)
      .bindTooltip(label, {
        permanent: true,
        direction: "top",
        offset: [0, -8],
      });
  try {
    const trip = (
      await roadRequest(
        "route/v1/driving/" +
          coords([r.hub, r.node]) +
          "?overview=full&geometries=geojson",
      )
    ).routes[0];
    if (m !== roadMap) return;
    const pts = trip.geometry.coordinates.map(([x, y]) => L.latLng(y, x));
    const line = L.polyline(pts, { color: "#2357ee", weight: 5 }).addTo(m);
    m.fitBounds(line.getBounds().extend(a).extend(b), { padding: [36, 36] });
    $("#directions").textContent =
      (trip.distance / 1000).toFixed(1) +
      " km · " +
      Math.ceil(trip.duration / 60) +
      " min estimated drive";
    const dot = L.circleMarker(pts[0], {
      radius: 7,
      color: "white",
      fillOpacity: 1,
      fillColor: "#f18e21",
    }).addTo(m);
    const ds = [0];
    for (let i = 1; i < pts.length; i++)
      ds.push(ds.at(-1) + pts[i].distanceTo(pts[i - 1]));
    const start = performance.now();
    function animate(t) {
      if (roadMap !== m) return;
      const at = (((t - start) % 16000) / 16000) * ds.at(-1),
        i = ds.findIndex((x) => x > at);
      if (i > 0) {
        const ratio = (at - ds[i - 1]) / (ds[i] - ds[i - 1]),
          u = pts[i - 1],
          v = pts[i];
        dot.setLatLng([
          u.lat + ratio * (v.lat - u.lat),
          u.lng + ratio * (v.lng - u.lng),
        ]);
      }
      roadFrame = requestAnimationFrame(animate);
    }
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      roadFrame = requestAnimationFrame(animate);
  } catch {
    if (m === roadMap)
      $("#directions").textContent =
        "Road preview unavailable. The depot and destination are unchanged.";
  }
}
function locate(n) {
  if (!navigator.geolocation)
    throw Error("Location unavailable in this browser.");
  if (
    !confirm(
      "Share one rounded location check-in with the coordinator? It is visible for 15 minutes and stored until cleared or delivered. This is optional.",
    )
  )
    return;
  navigator.geolocation.getCurrentPosition(
    (p) =>
      safe(() =>
        save("locate", {
          id: +n,
          lat: p.coords.latitude,
          lon: p.coords.longitude,
        }),
      ),
    () => flash("Location unavailable. You can still finish the delivery."),
    { timeout: 10000, maximumAge: 0 },
  );
}
function restock() {
  modal(
    "Add blankets",
    `<form id="supply"><label>Depot<select name="hub">${data.hubs.map((n) => `<option value="${n}">${city(n)}</option>`).join("")}</select></label><label>Additional blankets<input type="number" required min="1" max="500" name="count"></label><button class="btn primary">Confirm restock</button></form>`,
  );
  const f = $("#supply");
  f.onsubmit = (e) => {
    e.preventDefault();
    safe(() =>
      save("restock", {
        hub: +f.elements.hub.value,
        count: +f.elements.count.value,
      }),
    );
  };
}
function analytics() {
  const rows = data.cases.filter((r) => active(r) || r.status === "Delivered"),
    now = Date.now() / 1000;
  const demand = sum(rows.filter((r) => r.status === "Pending")),
    stock = data.stock.reduce((a, b) => a + b, 0),
    hour = sum(rows.filter((r) => r.created > now - 3600));
  const done = rows.filter((r) => r.status === "Delivered");
  modal(
    "Demand and delivery",
    `<h3>${sum(done)} of ${sum(rows)} blankets delivered</h3><p>${done.length} completed trips. ${hour} blankets requested in the last hour, excluding cancelled, rejected and withdrawn requests.</p>
 <div class="bars">${Array.from({ length: 7 }, (_, i) => `<div><b>${demand + i * hour}</b><i style="height:${Math.max(2, (110 * (demand + i * hour)) / Math.max(1, demand + hour * 6))}px"></i><small>${i ? "+" + i + "h" : "Now"}</small></div>`).join("")}</div>
 <div class="notice">${Math.max(0, demand + hour * 6 - stock)} additional blankets needed in six hours if the last hour repeats.</div><p class="short">Illustrative run rate from submitted reports. Compares pending and new requests with citywide free stock. Individual depots may run short earlier.</p><div class="row short">${btn("export", "Export exercise JSON", "small", "arrow")}</div>`,
  );
}
function download() {
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { ...data, cases: data.cases.map(({ position, ...r }) => r) },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "WinterShield-V3.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
const commands = {
  retry: () => location.reload(),
  close: () => box.close(),
  login,
  review,
  compare,
  locate,
  map: route,
  restock,
  analytics,
  export: download,
  report: newReport,
  voice,
  analyze,
  example: () => {
    $("#newReport").elements.note.value =
      "Yamuna Bazaar mein 12 log bahar hain, madad chahiye.";
    return analyze();
  },
  activity: () => modal("Latest updates", activity(true)),
  refresh: () => sync(true),
  filter: (v) => {
    filter = v;
    render();
  },
  logout: async () => {
    try {
      await request({ action: "logout" });
    } finally {
      token = "";
      data = null;
      sessionStorage.removeItem("ws3");
      home();
    }
  },
  alerts: async () => {
    if (!window.Notification)
      throw Error("This browser supports in-app alerts only.");
    alertOn =
      !alertOn && (await Notification.requestPermission()) === "granted";
    flash(alertOn ? "Desktop alerts on for this tab." : "In-app alerts only.");
  },
};
for (const name of [
  "withdraw",
  "reject",
  "cancel",
  "claim",
  "depart",
  "release",
  "complete",
  "stopLocation",
]) {
  commands[name] = (n) => {
    const messages = {
      cancel: "Cancel this pickup and return the reserved blankets?",
      reject: "Reject this report?",
      withdraw: "Withdraw this report?",
      complete: "Confirm that the simulated handoff is complete?",
    };
    if (messages[name] && !confirm(messages[name])) return;
    return save(name, { id: +n });
  };
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b) return;
  const [name, n] = b.dataset.do.split(":");
  b.disabled = true;
  safe(async () => {
    try {
      await commands[name](n);
    } finally {
      b.disabled = false;
    }
  });
});
setInterval(
  () =>
    sync().catch(() => {
      if ($("#live")) $("#live").textContent = "Retrying…";
    }),
  5000,
);
setInterval(() => {
  if (!document.hidden && data?.role === "ngo") loadWeather();
}, 600000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) safe(() => sync());
});
start();
