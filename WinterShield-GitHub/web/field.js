// External services are opt-in. All submitted locations are fixed neighborhood points.
const centers = [
  [28.67, 77.182],
  [28.673, 77.192],
  [28.681, 77.204],
  [28.681, 77.225],
  [28.704, 77.223],
  [28.699, 77.228],
  [28.669, 77.266],
  [28.645, 77.169],
  [28.651, 77.19],
  [28.658, 77.213],
  [28.667, 77.2281],
  [28.665, 77.239],
  [28.656, 77.241],
  [28.674, 77.291],
  [28.637, 77.181],
  [28.643, 77.213],
  [28.642, 77.22],
  [28.647, 77.241],
  [28.641, 77.249],
  [28.654, 77.272],
  [28.63, 77.278],
];
let weather = null,
  owner = 1,
  streetMap = null,
  frame = 0,
  tripToken = 0,
  lastRequest = 0;
const cache = new Map();
const weatherURL =
  "https://api.open-meteo.com/v1/forecast?latitude=28.65&longitude=77.23&current=temperature_2m,wind_speed_10m&hourly=temperature_2m&forecast_days=2&timezone=Asia%2FKolkata";
function watchBar() {
  return `<section class="watch"><div class="row"><span class="pulse"></span><strong>${state.phase}</strong><span class="sys">${state.runtime} / ${state.storage}</span></div>
 <div class="spacer"></div>${btn("weather", '<span id="weatherBadge">Delhi weather</span>', "snow", "strip")}${btn("demand", "6-hour outlook", "history", "strip")}</section>`;
}
function freshWeather() {
  return (
    weather &&
    Math.abs(Date.now() - Date.parse(weather.time + "+05:30")) < 5400000
  );
}
function drawWeatherBadge() {
  if ($("#weatherBadge") && weather)
    $("#weatherBadge").textContent =
      (freshWeather() ? "Delhi " : "Last reading ") + weather.temp + "°C";
}
async function weatherDialog() {
  openBox(
    "Delhi weather",
    '<div id="wx"><p>Requesting a weather estimate from Open-Meteo…</p></div>',
  );
  const card = $("#wx");
  try {
    if (!freshWeather() || Date.now() - weather.fetched > 600000) {
      const res = await fetch(weatherURL, {
        signal: AbortSignal.timeout(9500),
      });
      if (!res.ok) throw Error();
      const { current, hourly } = await res.json();
      const start = hourly.time.findIndex((t) => t > current.time);
      if (
        !Number.isFinite(current.temperature_2m) ||
        !Number.isFinite(current.wind_speed_10m) ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(current.time) ||
        start < 0
      )
        throw Error();
      const hours = hourly.time
        .slice(start, start + 6)
        .map((t, i) => ({
          label: t.slice(11, 16),
          v: hourly.temperature_2m[i + start],
        }));
      if (
        hours.some((h) => !Number.isFinite(h.v) || !/^\d\d:\d\d$/.test(h.label))
      )
        throw Error();
      weather = {
        time: current.time,
        temp: current.temperature_2m,
        wind: current.wind_speed_10m,
        hours,
        fetched: Date.now(),
      };
    }
    drawWeatherBadge();
    const val = Math.round(weather.temp);
    card.innerHTML = `<section class="sky"><small>${freshWeather() ? "DELHI · MODEL ESTIMATE" : "OLDER READING"} </small><div class="wxValue">${weather.temp}°C</div>Wind ${weather.wind} km/h · ${weather.time.replace("T", " ")} IST</section>
  <h3 class="space">Following six hours</h3><div class="wxHours">${weather.hours.map((h) => `<div><small>${h.label}</small><b>${h.v}°</b></div>`).join("")}</div>
  <p class="space">Source · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · CC BY 4.0. Your drill stays at ${state.settings.temp}°C until you apply a change.</p>
  ${freshWeather() && val >= -10 && val <= 20 && state.phase === "Draft" ? btn("useWeather", "Preview " + val + "°C in drill", "snow", "primary") : "<p>Import requires a recent reading between −10°C and 20°C and an unlocked plan.</p>"}`;
  } catch {
    card.innerHTML =
      "<p>Weather service unavailable. The simulation still works with manual temperatures.</p>" +
      btn("weather", "Try again", "history");
  }
}
function useWeather() {
  if (!freshWeather()) return notify("Refresh the weather estimate first.");
  scenario();
  fillSettings({ ...state.settings, temp: Math.round(weather.temp) });
}
function demandDialog() {
  openBox(
    "Six-hour demand outlook",
    `<p>What if requests keep arriving at the same rate? Set a planning assumption for the next six hours. The current plan will stay unchanged.</p>
 <label>Additional people per hour · <output id="rateValue"></output><input id="rate" type="range" min="0" max="25" value="4"></label>
 <div id="projection"></div><small>Scenario estimate only. Assumes no departures or new supplies. No historical training data.</small>`,
  );
  const calc = () => {
    const rate = +$("#rate").value,
      p = state.plan,
      capacity = Math.min(...Object.values(p.limits)),
      end = p.demand + rate * 6;
    $("#rateValue").value = rate;
    const needs = [
      ["beds", end - p.limits.Beds],
      ["blankets", end - state.settings.blankets],
      ["volunteers", Math.ceil(end / 10) - state.settings.volunteers],
    ].filter(([_, n]) => n > 0);
    $("#projection").innerHTML = `<div class="projection">${Array.from(
      { length: 7 },
      (_, i) => {
        const n = p.demand + rate * i;
        return `<div><b>${n}</b><div class="bar" style="height:${(108 * n) / end}px"><i style="height:${Math.min(100, (100 * capacity) / n)}%"></i></div><small>${i ? "+" + i + "h" : "Now"}</small></div>`;
      },
    ).join(
      "",
    )}</div><small>Blue · within capacity &nbsp; Orange · unassigned</small>
  <div class="highlight space"><h3>${Math.max(0, end - capacity)} projected unassigned after 6 hours</h3>${needs.length ? "Additional capacity needed · " + needs.map(([v, n]) => n + " " + v).join(", ") : "The available capacity covers this increase."}</div>`;
  };
  $("#rate").oninput = calc;
  calc();
}
function volunteers() {
  const jobs = state.jobs || [],
    p = state.plan;
  if (!jobs.length)
    return `<section class="card emptyBoard">${square("people")}<h2>Waiting for dispatch</h2><p>The coordinator must approve the plan and simulate dispatch before volunteers can claim a shift.</p>${btn("review", "Review plan", "route", "primary")}</section>`;
  if (owner > state.settings.volunteers) owner = 1;
  const completed = jobs
    .filter((j) => j.status === "Delivered")
    .reduce((a, b) => a + b.count, 0);
  const busy = jobs.some((j) => j.owner === owner);
  return `<section class="workHead card"><div class="spacer"><div class="row"><span class="tag green">Dispatched</span><h2>${completed} of ${p.covered} blankets delivered</h2></div><progress max="${p.covered}" value="${completed}"></progress><p>${jobs.filter((j) => j.status === "Open").length} open shifts · ${jobs.filter((j) => j.status === "En route").length} en route · ${p.demand - p.covered} people outside this plan</p></div>
 <label>Simulate volunteer<select id="owner">${Array.from({ length: state.settings.volunteers }, (_, i) => `<option value="${i + 1}" ${i + 1 === owner ? "selected" : ""}>Volunteer ${String(i + 1).padStart(2, "0")}</option>`).join("")}</select></label></section>
 <p class="space">One shift per volunteer. Refresh to see other tabs’ updates. Names are simulated and have no login protection.</p>
 <section class="jobs">${jobs
   .map((job, i) => {
     const mine = owner === job.owner;
     return `<article class="card job ${mine ? "mine" : ""}"><div class="row"><b class="spacer">SHIFT ${String(i + 1).padStart(2, "0")}</b><span class="tag ${job.status === "Delivered" ? "green" : job.status === "En route" ? "orange" : ""}">${job.status}</span></div>
  <h2>${job.count} blankets</h2>
  ${job.legs
    .map((leg) => {
      const r = p.routes[leg.route];
      return `<div class="line row"><div class="spacer"><b>${state.places[r.src]} → ${state.places[r.hub]}</b><p>${leg.count} people</p></div>${btn("track:" + leg.route, "", "pin", "icon", "Street preview")}</div>`;
    })
    .join("")}
  <div class="row jobActions"><span class="spacer">${job.owner ? "V" + String(job.owner).padStart(2, "0") + (mine ? " · You" : "") : "Available"}</span>
  ${job.status === "Open" && !busy ? btn("claim:" + i, "Claim", "plus", "primary") : mine && job.status === "Claimed" ? btn("release:" + i, "Release", "", "textbtn") + btn("depart:" + i, "Start trip", "", "primary") : mine && job.status === "En route" ? btn("replay:" + i, "Replay", "route", "textbtn") + btn("complete:" + i, "Delivered", "check", "primary") : ""}</div></article>`;
   })
   .join("")}</section>`;
}
function setupBoard() {
  if ($("#owner"))
    $("#owner").onchange = (e) => {
      owner = +e.target.value;
      render();
    };
}
async function shiftAction(action, i) {
  await update(action, { owner, job: +i });
  if (action === "depart") replay(+i);
}
function replay(i) {
  const j = state.jobs[i];
  openBox(
    "Shift " + String(i + 1).padStart(2, "0") + " · En route",
    `<p>Simulated movement along the planner’s schematic paths. You confirm completion manually.</p>${j.legs
      .map((leg) => {
        const r = state.plan.routes[leg.route],
          line = r.path.map((n) => state.points[n].join(",")).join(" "),
          xs = r.path.map((n) => state.points[n][0]),
          ys = r.path.map((n) => state.points[n][1]);
        return `<h3>${state.places[r.src]} → ${state.places[r.hub]} · ${leg.count}</h3><svg class="trip" viewBox="${Math.min(...xs) - 40} ${Math.min(...ys) - 40} ${Math.max(...xs) - Math.min(...xs) + 80} ${Math.max(...ys) - Math.min(...ys) + 80}"><polyline points="${line}" fill="none" stroke="#6391fd" stroke-width="5" stroke-dasharray="9 5"/>${r.path.map((n, x) => `<circle cx="${state.points[n][0]}" cy="${state.points[n][1]}" r="${x === 0 || x === r.path.length - 1 ? 12 : 5}" fill="${x === 0 ? "#1959e4" : "#009681"}"/>`).join("")}<circle r="10" fill="#ff9a24" stroke="white" stroke-width="3"><animateMotion dur="6s" repeatCount="indefinite" path="M${line.split(" ").join(" L")}"/></circle></svg>
 <div class="row space"><small class="spacer">${r.path.map((n) => state.places[n]).join(" → ")}</small>${btn("track:" + leg.route, "Streets", "pin", "textbtn")}</div>`;
      })
      .join(
        "",
      )}${btn("complete:" + i, "Confirm simulated delivery", "check", "primary")}`,
  );
}
function stopTrip() {
  tripToken++;
  cancelAnimationFrame(frame);
  streetMap?.remove();
  streetMap = null;
  modal.classList.remove("wide");
}
function streetView(index) {
  const routes = state.plan.routes;
  if (!routes.length) return notify("No assignment to preview.");
  openBox(
    "Delhi street preview",
    `<label>Planned assignment<select id="routeChoice">${routes.map((r, i) => `<option value="${i}" ${i === index ? "selected" : ""}>${state.places[r.src]} → ${state.places[r.hub]} · ${r.count} people</option>`).join("")}</select></label>
 <div id="street"></div><div id="streetstatus" class="highlight">Loading road geometry…</div>
 <p class="space">Illustrative drive between approximate area centers. OSRM uses public roads and ignores drill closures. The allocation still uses the schematic graph. Movement is simulated. No GPS.</p>
 <small>Routing by <a href="https://project-osrm.org/" target="_blank" rel="noopener">OSRM</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></small>`,
  );
  modal.classList.add("wide");
  const stamp = tripToken,
    r = routes[index],
    a = centers[r.src],
    b = centers[r.hub];
  $("#routeChoice").onchange = (e) => streetView(+e.target.value);
  const m = (streetMap = L.map("street", {
    zoomSnap: 0.25,
    scrollWheelZoom: false,
  }).fitBounds([a, b], { padding: [35, 35] }));
  let loaded = false;
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  })
    .on("tileload", () => (loaded = true))
    .addTo(m);
  setTimeout(() => {
    if (!loaded && stamp === tripToken)
      $("#street").insertAdjacentHTML(
        "beforeend",
        '<span class="tileWarning">Street tiles unavailable</span>',
      );
  }, 5500);
  for (const [pt, c, text] of [
    [a, "#2259e8", "Report"],
    [b, "#008669", "Shelter"],
  ])
    L.circleMarker(pt, {
      radius: 11,
      weight: 3,
      color: "#fff",
      fillColor: c,
      fillOpacity: 1,
    })
      .addTo(m)
      .bindTooltip(text, {
        permanent: true,
        direction: "top",
        offset: [0, -9],
      });
  loadTrip(a, b, m, stamp);
}
async function loadTrip(a, b, m, stamp) {
  const key = a.join(",") + ";" + b.join(",");
  try {
    let route = cache.get(key);
    if (!route) {
      const wait = Math.max(0, lastRequest + 1200 - Date.now());
      await new Promise((done) => setTimeout(done, wait));
      if (stamp !== tripToken) return;
      lastRequest = Date.now();
      const res = await fetch(
        "https://router.project-osrm.org/route/v1/driving/" +
          [a, b].map((x) => x[1] + "," + x[0]).join(";") +
          "?overview=full&geometries=geojson",
        { signal: AbortSignal.timeout(10000) },
      );
      if (!res.ok) throw Error();
      route = (await res.json()).routes[0];
      if (
        !route?.geometry?.coordinates?.length ||
        !Number.isFinite(route.distance) ||
        !Number.isFinite(route.duration)
      )
        throw Error();
      cache.set(key, route);
    }
    if (stamp !== tripToken) return;
    const pts = route.geometry.coordinates.map(([lng, lat]) =>
      L.latLng(lat, lng),
    );
    const line = L.polyline(pts, { weight: 5, color: "#2259e8" }).addTo(m);
    m.fitBounds(line.getBounds().extend(a).extend(b), {
      padding: [35, 35],
      animate: false,
    });
    $("#streetstatus").textContent =
      (route.distance / 1000).toFixed(1) +
      " km · " +
      Math.ceil(route.duration / 60) +
      " min modeled drive · No live traffic";
    const car = L.circleMarker(pts[0], {
      radius: 7,
      weight: 3,
      color: "white",
      fillOpacity: 1,
      fillColor: "#fb8612",
    }).addTo(m);
    const distances = [0];
    for (let i = 1; i < pts.length; i++)
      distances.push(distances.at(-1) + pts[i].distanceTo(pts[i - 1]));
    const start = performance.now();
    function step(now) {
      if (stamp !== tripToken) return;
      const pos = (distances.at(-1) * ((now - start) % 12000)) / 12000;
      const i = distances.findIndex((d) => d > pos);
      if (i > 0) {
        const k = (pos - distances[i - 1]) / (distances[i] - distances[i - 1]),
          p = pts[i - 1],
          q = pts[i];
        car.setLatLng([
          p.lat + k * (q.lat - p.lat),
          p.lng + k * (q.lng - p.lng),
        ]);
      }
      frame = requestAnimationFrame(step);
    }
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      frame = requestAnimationFrame(step);
  } catch {
    if (stamp === tripToken)
      $("#streetstatus").textContent =
        "Road service unavailable. Close this panel for the offline simulation.";
  }
}
