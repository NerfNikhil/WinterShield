// Street illustration in local coordinates. No network tiles or real addresses.
let zoom = 1,
  cx = 450,
  cy = 275,
  routesOn = true,
  expanded = false;
function terrain() {
  let seed = 311;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let blocks = "";
  for (let i = 0; i < 158; i++) {
    const x = rnd() * 1050 - 90,
      y = rnd() * 700 - 70;
    blocks += `<rect x="${x}" y="${y}" width="${12 + rnd() * 48}" height="${10 + rnd() * 40}" rx="3" transform="rotate(${rnd() * 60 - 30} ${x} ${y})" fill="${rnd() > 0.81 ? "#c3e2c7" : "#e2e6e6"}"/>`;
  }
  const river = "M756 -90 Q685 43 752 173 T727 346 Q642 435 706 603";
  const streets = [
    "M-50 336 Q144 320 244 159 T433 -65",
    "M-50 456 Q145 373 202 438 T369 495 T547 533 L665 572",
    "M-10 41 L321 160 Q445 191 575 148 T713 183",
    "M-40 189 Q223 121 271 266 T420 380 L594 292 L687 316",
    "M320 -40 L320 213 Q303 301 362 370 L323 560",
    "M570 -30 Q508 234 571 306 T579 600",
    "M158 -20 L184 182 L127 300 L171 572",
    "M-40 500 L277 354 Q417 245 612 340 L660 492",
    "M826 -40 L856 176 L775 360 L890 604",
    "M483 -60 L422 180 L463 321 L423 587",
    "M-15 376 L448 280 Q615 200 684 10",
    "M864 55 L785 217 L927 405",
  ];
  return `<defs>
    <pattern id="tiles" width="105" height="79" patternUnits="userSpaceOnUse" patternTransform="rotate(-19)">
      <rect width="105" height="79" fill="#e9edee"/>
      <path stroke="#fafcfc" stroke-width="2.1" fill="none" d="M0 1H105 M0 19H72V0 M0 39H105 M0 55H40V79 M0 69H105 M8 0V79 M28 0V39 M48 0V39 M63 39V79 M83 0V79 M95 39V69"/>
    </pattern>
    <filter id="shadow" x="-70%" y="-70%" width="240%" height="240%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#143052" flood-opacity=".29"/></filter>
  </defs>
  <rect x="-100" y="-100" width="1150" height="800" fill="url(#tiles)"/>${blocks}
  <g fill="#c6e4c9"><path d="M-10 106L60 85L142 145L115 215L-10 204Z M402 0L485 0L462 67L481 139L413 173L370 137L421 55Z M480 465L554 441L590 538L466 545Z M27 413L127 462L100 561L-5 575Z M566 313L625 289L660 343L610 385Z"/></g>
  <g fill="none">${streets.map((d) => `<path d="${d}" stroke="#d6dddf" stroke-width="7"/><path d="${d}" stroke="white" stroke-width="5"/>`).join("")}
  <path d="${river}" stroke="#c8e5cc" stroke-width="102"/><path d="${river}" stroke="#abdafa" stroke-width="50"/>
  <path d="M218 -40 Q176 121 340 263 L362 464 L275 600" stroke="#b9c4ce" stroke-width="4"/><path d="M218 -40 Q176 121 340 263 L362 464 L275 600" stroke="white" stroke-dasharray="4 3" stroke-width="2"/>
  </g>
  <text transform="translate(751 202) rotate(79)" font-size="12" fill="#4988b6" letter-spacing="2">YAMUNA</text>`;
}
const ground = terrain();
function drawMap() {
  const el = document.querySelector(".map");
  if (!el) return;
  const width = el.clientWidth,
    height = el.clientHeight;
  if (!width || !height) return;
  const sx = 900 / width / zoom,
    sy = 550 / height / zoom;
  const point = (i) => state.points[i].join(",");
  const line = (path, color, w, extra = "") =>
    `<polyline points="${path.map(point).join(" ")}" fill="none" stroke="${color}" stroke-width="${w}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
  let layers = ground;
  for (const [color, w] of [
    ["#d2dadd", 9],
    ["#fff", 7],
  ])
    layers += state.edges.map((path) => line(path, color, w)).join("");
  if (routesOn)
    for (const r of state.plan.routes) {
      layers +=
        line(r.path, "#9cbaff", 5) +
        line(r.path, "#2866f4", 3, 'stroke-dasharray="7 6"');
    }
  if (state.settings.blocked)
    layers += line([12, 13], "#dd483e", 5, 'stroke-dasharray="5 6"');
  const small = width < 550;
  function anchor(n, body, attr = "") {
    const [x, y] = state.points[n];
    return `<g transform="translate(${x} ${y}) scale(${sx} ${sy})" ${attr}>${body}</g>`;
  }
  const occupied = [...state.hubs, ...state.reports.map((r) => r.node)];
  if (width > 780 || zoom > 1.4)
    state.places.forEach((name, i) => {
      if (!occupied.includes(i) && ![12, 5, 20].includes(i))
        layers += anchor(
          i,
          `<text fill="#76879a" font-size="10" font-weight="600" letter-spacing=".8" text-anchor="middle" paint-order="stroke" stroke="#f2f5f5" stroke-width="3">${name.toUpperCase()}</text>`,
        );
    });
  function marker(n, color, body, action, wave = false) {
    const title = state.places[n];
    layers += anchor(
      n,
      `<title>${title}</title>${wave ? `<circle r="29" fill="${color}" opacity=".16"/><circle r="23" fill="${color}" opacity=".2"/>` : ""}
    <g filter="url(#shadow)">${body}</g>
    ${!small || zoom > 1.4 ? `<text y="33" fill="#34475e" font-size="11.5" text-anchor="middle" font-weight="650" paint-order="stroke" stroke="white" stroke-width="3.5" stroke-linejoin="round">${title}</text>` : ""}`,
      `tabindex="0" role="button" aria-label="${title}" class="marker" data-action="${action}"`,
    );
  }
  state.hubs.forEach((n, j) =>
    marker(
      n,
      "",
      `<rect class="mark" x="-15" y="-15" width="30" height="30" rx="8" stroke="white" stroke-width="2.5" fill="${state.settings.beds[j] ? "#00987d" : "#697583"}"/><path d="M-8 0L0 -7L8 0M-6 -1V7H-2V2H2V7H6V-1" fill="none" stroke="white" stroke-width="2" stroke-linejoin="round"/>`,
      "hub:" + j,
    ),
  );
  state.plan.rows.forEach((r) => {
    const c = r.score >= 80 ? "#f04d49" : r.score >= 50 ? "#f29824" : "#356df0";
    marker(
      r.node,
      c,
      `<circle class="mark" r="16" fill="${c}" stroke="#fff" stroke-width="2.5"/><text y="4.5" text-anchor="middle" fill="white" font-size="13" font-weight="700">${r.count}</text>`,
      "site:" + r.node,
      r.score >= 80,
    );
  });
  el.querySelector("svg").setAttribute(
    "viewBox",
    `${cx - 450 / zoom} ${cy - 275 / zoom} ${900 / zoom} ${550 / zoom}`,
  );
  el.querySelector("svg").innerHTML = layers;
}
function pan(x, y) {
  cx = Math.min(900 - 450 / zoom, Math.max(450 / zoom, x));
  cy = Math.min(550 - 275 / zoom, Math.max(275 / zoom, y));
  drawMap();
}
function setupMap() {
  const el = document.querySelector(".map");
  let start;
  el.onpointerdown = (e) => {
    if (e.target.closest("button,.marker") || zoom === 1) return;
    start = [e.clientX, e.clientY, cx, cy];
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (start)
      pan(
        start[2] - ((e.clientX - start[0]) * 900) / el.clientWidth / zoom,
        start[3] - ((e.clientY - start[1]) * 550) / el.clientHeight / zoom,
      );
  };
  el.onlostpointercapture = () => (start = null);
  drawMap();
}
window.addEventListener("resize", drawMap);
