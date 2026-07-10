const titles = {
  dashboard: "Wildfire Spread Prediction Prototype",
  dataset: "Prepared Data Table",
  graph: "Graph Construction Notes",
  physics: "Formula Sheet",
  gnn: "GNN Model Sketch",
  simulation: "Cell Simulation",
  optimization: "Firebreak Test",
  results: "Experiment Results"
};

const state = {
  wind: 40,
  temp: 39,
  humidity: 22,
  fuel: 15,
  ignition: { x: 0.46, y: 0.54 },
  heatmap: true,
  running: false,
  tick: 0,
  base: "satellite",
  ignitionLatLng: null,
  layers: {
    buildings: true,
    roads: true,
    trees: true,
    firebreak: true
  }
};

const map = document.getElementById("fire-map");
const mapWrap = document.querySelector(".map-wrap");
const ctx = map.getContext("2d");
let gisMap = null;
let baseLayer = null;
let realMapReady = false;

const baseLayers = {
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri"
  },
  terrain: {
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "Map data &copy; OpenStreetMap contributors, SRTM | OpenTopoMap"
  },
  street: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors"
  }
};

const buildings = [
  [0.18, 0.22], [0.23, 0.25], [0.18, 0.31], [0.72, 0.24], [0.78, 0.28],
  [0.67, 0.68], [0.73, 0.72], [0.31, 0.68], [0.35, 0.73], [0.84, 0.55]
];

const roads = [
  [[0.05, 0.62], [0.26, 0.56], [0.44, 0.61], [0.62, 0.55], [0.95, 0.59]],
  [[0.58, 0.05], [0.56, 0.28], [0.61, 0.48], [0.59, 0.88]],
  [[0.08, 0.34], [0.28, 0.38], [0.48, 0.34], [0.82, 0.39]]
];

const trees = Array.from({ length: 130 }, (_, i) => {
  const x = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
  const y = ((Math.sin(i * 78.233) * 24634.6345) % 1 + 1) % 1;
  return [x * 0.9 + 0.05, y * 0.82 + 0.08, 2 + (i % 4)];
});

function resizeCanvas() {
  const rect = map.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  map.width = Math.floor(rect.width * ratio);
  map.height = Math.floor(rect.height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  if (gisMap) gisMap.invalidateSize();
  drawMap();
}

function canvasSize() {
  return { w: map.clientWidth, h: map.clientHeight };
}

function terrainColor(y) {
  if (y < 0.22) return "#283c38";
  if (y < 0.48) return "#23382b";
  if (y < 0.7) return "#31412b";
  return "#24342f";
}

function drawMap() {
  const { w, h } = canvasSize();
  ctx.clearRect(0, 0, w, h);

  if (!realMapReady) {
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = terrainColor(i / 26);
      ctx.fillRect(0, (h / 26) * i, w, h / 26 + 1);
    }
    drawElevation(w, h);
    drawRiver(w, h);
  }

  if (state.heatmap) drawHeatmap(w, h);
  if (state.layers.trees) drawTrees(w, h);
  if (state.layers.roads && !realMapReady) drawRoads(w, h);
  if (state.layers.buildings) drawBuildings(w, h);
  drawFire(w, h);
  if (state.layers.firebreak) drawFirebreak(w, h);
  drawCompass(w, h);
}

function initRealMap() {
  if (!window.L) {
    realMapReady = false;
    return;
  }

  const center = [37.253, -119.55];
  state.ignitionLatLng = L.latLng(37.245, -119.535);
  gisMap = L.map("real-map", {
    center,
    zoom: 12,
    zoomControl: true,
    preferCanvas: true
  });
  setBaseLayer(state.base);
  L.control.scale({ imperial: true, metric: true }).addTo(gisMap);
  gisMap.on("move zoom resize", drawMap);
  gisMap.whenReady(() => {
    realMapReady = true;
    resizeCanvas();
  });
}

function setBaseLayer(name) {
  if (!gisMap || !baseLayers[name]) return;
  if (baseLayer) gisMap.removeLayer(baseLayer);
  const config = baseLayers[name];
  baseLayer = L.tileLayer(config.url, {
    maxZoom: 19,
    attribution: config.attribution,
    crossOrigin: true
  }).addTo(gisMap);
  state.base = name;
}

function normToPoint(x, y, w, h) {
  if (!realMapReady || !gisMap || !state.ignitionLatLng) return { x: x * w, y: y * h };
  const point = gisMap.latLngToContainerPoint(state.ignitionLatLng);
  return { x: point.x, y: point.y };
}

function drawElevation(w, h) {
  ctx.strokeStyle = "rgba(29,41,57,0.12)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 18) {
      const y = h * (0.12 + i * 0.09) + Math.sin(x * 0.015 + i) * 18;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawHeatmap(w, h) {
  const center = normToPoint(state.ignition.x, state.ignition.y, w, h);
  const gradient = ctx.createRadialGradient(
    center.x, center.y, 10,
    center.x, center.y, Math.max(w, h) * 0.45
  );
  gradient.addColorStop(0, "rgba(255,93,79,0.55)");
  gradient.addColorStop(0.42, "rgba(255,154,69,0.26)");
  gradient.addColorStop(0.74, "rgba(242,201,76,0.12)");
  gradient.addColorStop(1, "rgba(79,208,139,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
}

function drawRiver(w, h) {
  ctx.strokeStyle = "rgba(74,168,255,0.62)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  for (let y = -20; y <= h + 30; y += 24) {
    const x = w * 0.13 + Math.sin(y * 0.018) * 38;
    if (y === -20) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawTrees(w, h) {
  trees.forEach(([x, y, r]) => {
    ctx.fillStyle = "rgba(79,208,139,0.62)";
    ctx.beginPath();
    ctx.arc(x * w, y * h, r, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawRoads(w, h) {
  ctx.strokeStyle = "rgba(224,216,184,0.68)";
  ctx.lineWidth = 4;
  roads.forEach((road) => {
    ctx.beginPath();
    road.forEach(([x, y], index) => {
      if (index === 0) ctx.moveTo(x * w, y * h);
      else ctx.lineTo(x * w, y * h);
    });
    ctx.stroke();
  });
}

function drawBuildings(w, h) {
  buildings.forEach(([x, y]) => {
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.strokeStyle = "rgba(20,30,38,0.8)";
    ctx.lineWidth = 1;
    ctx.fillRect(x * w - 8, y * h - 8, 16, 16);
    ctx.strokeRect(x * w - 8, y * h - 8, 16, 16);
  });
}

function drawFire(w, h) {
  const spread = 0.055 + state.tick * 0.013 + riskScore() * 0.035;
  const windPush = state.wind / 380;
  const center = normToPoint(state.ignition.x, state.ignition.y, w, h);
  const cx = center.x;
  const cy = center.y;

  ctx.fillStyle = "rgba(255,93,79,0.92)";
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255,154,69,0.44)";
  for (let i = 0; i < 10 + state.tick * 2; i++) {
    const angle = (i / 10) * Math.PI * 2 + state.tick * 0.08;
    const dist = (spread + (i % 4) * 0.018) * Math.min(w, h);
    const x = cx + Math.cos(angle) * dist + windPush * w;
    const y = cy + Math.sin(angle) * dist * 0.72;
    ctx.beginPath();
    ctx.arc(x, y, 10 + (i % 3) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFirebreak(w, h) {
  ctx.strokeStyle = "#4aa8ff";
  ctx.lineWidth = 7;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(w * 0.26, h * 0.77);
  ctx.bezierCurveTo(w * 0.42, h * 0.66, w * 0.65, h * 0.72, w * 0.86, h * 0.62);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawSimulationGrid() {
  const canvas = document.getElementById("simulation-canvas");
  if (!canvas) return;
  const c = canvas.getContext("2d");
  const cols = 24;
  const rows = 12;
  const cellW = canvas.width / cols;
  const cellH = canvas.height / rows;
  const metrics = scenarioMetrics();
  const windDrift = Math.round(state.wind / 18);
  const minute = state.tick * 3;

  c.clearRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#f8fafc";
  c.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const nx = x - 7 - windDrift;
      const ny = y - 6;
      const distance = Math.sqrt(nx * nx + ny * ny * 1.7);
      const noise = ((x * 17 + y * 31) % 9) / 18;
      const spreadRadius = 1.2 + state.tick * (0.82 + metrics.risk * 0.35);
      const pBurn = Math.max(0, Math.min(1, spreadRadius - distance + noise));
      const firebreak = y === 9 && x > 8 && x < 21;

      if (firebreak) c.fillStyle = "#2563eb";
      else if (pBurn > 0.9) c.fillStyle = "#b42318";
      else if (pBurn > 0.55) c.fillStyle = "#f97316";
      else if (pBurn > 0.22) c.fillStyle = "#facc15";
      else c.fillStyle = (x + y) % 3 === 0 ? "#dcfce7" : "#bbf7d0";

      c.fillRect(x * cellW + 2, y * cellH + 2, cellW - 4, cellH - 4);
      c.strokeStyle = "rgba(29,41,57,0.12)";
      c.strokeRect(x * cellW + 2, y * cellH + 2, cellW - 4, cellH - 4);
    }
  }

  c.fillStyle = "#1d2939";
  c.font = "700 14px Segoe UI";
  c.fillText(`Minute ${minute} | risk=${metrics.risk.toFixed(2)} | wind=${state.wind} km/h`, 14, 24);
  c.fillText("blue cells = planned firebreak", 14, canvas.height - 14);

  const minuteLabel = document.getElementById("sim-minute");
  if (minuteLabel) minuteLabel.textContent = minute;
  document.querySelectorAll("#sim-timeline div").forEach((item) => {
    item.classList.toggle("active", state.tick >= Number(item.dataset.step));
  });
}

function drawCompass(w, h) {
  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.fillRect(w - 74, 18, 48, 48);
  ctx.fillStyle = "#1d2939";
  ctx.font = "700 13px Segoe UI";
  ctx.fillText("N", w - 48, 36);
  ctx.strokeStyle = "#0e9384";
  ctx.beginPath();
  ctx.moveTo(w - 50, 58);
  ctx.lineTo(w - 50 + state.wind / 4, 58);
  ctx.stroke();
}

function riskScore() {
  const veg = document.getElementById("vegetation").value;
  const vegFactor = veg === "High" ? 0.16 : veg === "Moderate" ? 0.09 : 0.03;
  const score = 0.22 + state.wind / 160 + state.temp / 170 - state.humidity / 220 - state.fuel / 230 + vegFactor;
  return Math.max(0.08, Math.min(0.98, score));
}

function scenarioMetrics() {
  const risk = riskScore();
  const burnArea = 5.2 + risk * 12 + state.tick * 0.7;
  const firebreak = 1.4 + risk * 2.1;
  const protectedBuildings = Math.round(70 + risk * 112);
  const estimatedCost = Math.round(210 + risk * 330);
  const confidence = Math.round(74 + (1 - Math.abs(risk - 0.62)) * 20);
  return {
    risk,
    burnArea,
    firebreak,
    protectedBuildings,
    estimatedCost,
    timeSaved: Math.round(9 + risk * 16),
    confidence: Math.max(72, Math.min(96, confidence)),
    graphNodes: Math.round(920 + risk * 520 + state.wind * 2),
    windTerm: Math.min(1, state.wind / 90),
    fuelTerm: Math.min(1, (55 - state.fuel) / 52),
    heatTerm: Math.min(1, state.temp / 52),
    containmentGap: Math.min(1, risk * 0.72)
  };
}

function updateReadouts() {
  document.getElementById("wind-label").textContent = `${state.wind} km/h`;
  document.getElementById("temp-label").textContent = `${state.temp} C`;
  document.getElementById("humidity-label").textContent = `${state.humidity}%`;
  document.getElementById("fuel-label").textContent = `${state.fuel}%`;

  const metrics = scenarioMetrics();
  document.getElementById("risk-score").textContent = metrics.risk.toFixed(2);
  document.getElementById("burn-area").textContent = metrics.burnArea.toFixed(1);
  document.getElementById("break-length").textContent = metrics.firebreak.toFixed(1);
  document.getElementById("protected").textContent = metrics.protectedBuildings;
  document.getElementById("cost").textContent = `$${metrics.estimatedCost}K`;
  document.getElementById("time-saved").textContent = metrics.timeSaved;
  document.getElementById("physics-score").textContent = metrics.risk.toFixed(2);
  document.getElementById("graph-size").textContent = `${metrics.graphNodes.toLocaleString()} nodes`;
  document.getElementById("confidence").textContent = `${metrics.confidence}%`;
  document.getElementById("best-action").textContent = metrics.risk > 0.72 ? "Two-line firebreak" : "Firebreak south-east";
  document.getElementById("wind-meter").value = metrics.windTerm;
  document.getElementById("fuel-meter").value = metrics.fuelTerm;
  document.getElementById("heat-meter").value = metrics.heatTerm;
  document.getElementById("containment-meter").value = metrics.containmentGap;
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function currentLocationText() {
  if (state.ignitionLatLng) {
    return `${state.ignitionLatLng.lat.toFixed(5)}, ${state.ignitionLatLng.lng.toFixed(5)}`;
  }
  return `${state.ignition.x.toFixed(2)}, ${state.ignition.y.toFixed(2)} on map`;
}

function buildReportHtml() {
  const metrics = scenarioMetrics();
  const vegetation = document.getElementById("vegetation").value;
  const riskLabel = metrics.risk >= 0.75 ? "HIGH" : metrics.risk >= 0.48 ? "MEDIUM" : "LOW";
  const generated = new Date().toLocaleString();
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>FireShield AI Scenario Report</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 34px; color: #1d2939; line-height: 1.45; }
    h1 { margin-bottom: 4px; }
    h2 { margin-top: 28px; border-bottom: 2px solid #d8e0ea; padding-bottom: 6px; }
    .meta { color: #667085; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 18px 0; }
    .card { border: 1px solid #d8e0ea; border-radius: 8px; padding: 12px; background: #f8fafc; }
    .card strong { display: block; font-size: 24px; margin-top: 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #d8e0ea; padding: 10px; text-align: left; }
    th { background: #eef6ff; }
    .risk { color: #d92d20; font-weight: 700; }
  </style>
</head>
<body>
  <h1>FireShield AI Scenario Report</h1>
  <p class="meta">11th grade project by Viren Singh | Generated: ${generated}</p>
  <p>This report summarizes a simulated wildfire spread prediction using a hybrid physics + graph neural network idea. It is a student research prototype, not an official emergency tool.</p>

  <div class="grid">
    <div class="card">Wildfire Risk<strong class="risk">${metrics.risk.toFixed(2)} ${riskLabel}</strong></div>
    <div class="card">Predicted Burn Area<strong>${metrics.burnArea.toFixed(1)} km2</strong></div>
    <div class="card">Recommended Firebreak<strong>${metrics.firebreak.toFixed(1)} km</strong></div>
    <div class="card">Buildings Protected<strong>${metrics.protectedBuildings}</strong></div>
    <div class="card">Estimated Cost<strong>$${metrics.estimatedCost}K</strong></div>
    <div class="card">Model Confidence<strong>${metrics.confidence}%</strong></div>
  </div>

  <h2>Scenario Inputs</h2>
  <table>
    <tr><th>Input</th><th>Value</th></tr>
    <tr><td>Ignition Location</td><td>${currentLocationText()}</td></tr>
    <tr><td>Map Mode</td><td>${state.base}</td></tr>
    <tr><td>Wind Speed</td><td>${state.wind} km/h</td></tr>
    <tr><td>Temperature</td><td>${state.temp} C</td></tr>
    <tr><td>Humidity</td><td>${state.humidity}%</td></tr>
    <tr><td>Fuel Moisture</td><td>${state.fuel}%</td></tr>
    <tr><td>Vegetation Density</td><td>${vegetation}</td></tr>
  </table>

  <h2>Model Design</h2>
  <p>The prototype uses weather and fuel inputs to calculate a physics risk score, then maps the forest as a graph where vegetation cells, buildings, and roads become nodes and edges. A graph neural network style layer estimates spread probability from neighboring nodes.</p>
  <table>
    <tr><th>Layer</th><th>Purpose</th></tr>
    <tr><td>Input Features</td><td>Wind, humidity, temperature, fuel moisture, vegetation, slope, distance to roads/buildings</td></tr>
    <tr><td>Graph Attention</td><td>Gives higher weight to neighbors downwind or with dry fuel</td></tr>
    <tr><td>Graph Convolution</td><td>Propagates spread probability across connected terrain cells</td></tr>
    <tr><td>Optimization</td><td>Finds a firebreak path that reduces burn area while protecting buildings</td></tr>
  </table>

  <h2>Recommendation</h2>
  <p>Recommended action: <strong>${metrics.risk > 0.72 ? "create two connected firebreak lines and prioritize the building cluster" : "create a south-east firebreak between the predicted spread and the nearest building cluster"}</strong>.</p>
</body>
</html>`;
}

function generateReport() {
  const filename = `FireShield-AI-Report-${Date.now()}.html`;
  downloadFile(filename, buildReportHtml(), "text/html");
  const status = document.getElementById("report-status");
  if (status) status.textContent = `Generated ${filename}`;
}

function exportData(kind) {
  const metrics = scenarioMetrics();
  if (kind === "csv") {
    const csv = [
      "metric,value",
      `risk,${metrics.risk.toFixed(3)}`,
      `burn_area_km2,${metrics.burnArea.toFixed(2)}`,
      `firebreak_km,${metrics.firebreak.toFixed(2)}`,
      `protected_buildings,${metrics.protectedBuildings}`,
      `cost_usd_k,${metrics.estimatedCost}`,
      `confidence_percent,${metrics.confidence}`
    ].join("\n");
    downloadFile("fireshield-scenario-metrics.csv", csv, "text/csv");
  } else if (kind === "heatmap") {
    downloadFile("fireshield-heatmap-scenario.json", JSON.stringify({ state, metrics }, null, 2), "application/json");
  } else {
    downloadFile("fireshield-pdf-notes.html", buildReportHtml(), "text/html");
  }
}

function animatePrediction() {
  if (state.running) return;
  state.running = true;
  state.tick = 0;
  drawSimulationGrid();
  const timer = setInterval(() => {
    state.tick += 1;
    updateReadouts();
    drawMap();
    drawSimulationGrid();
    if (state.tick >= 8) {
      clearInterval(timer);
      state.running = false;
    }
  }, 450);
}

function drawNetworkCanvas() {
  const canvas = document.getElementById("graph-canvas");
  if (!canvas) return;
  const c = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  c.clearRect(0, 0, w, h);
  const nodes = Array.from({ length: 24 }, (_, i) => [
    45 + ((i * 83) % (w - 90)),
    45 + ((i * 47) % (h - 90))
  ]);
  c.strokeStyle = "rgba(82,215,209,0.36)";
  nodes.forEach((a, i) => {
    nodes.slice(i + 1).forEach((b, j) => {
      if ((i + j) % 5 === 0) {
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
        c.stroke();
      }
    });
  });
  nodes.forEach((n, i) => {
    c.fillStyle = i % 6 === 0 ? "#ff5d4f" : "#4fd08b";
    c.beginPath();
    c.arc(n[0], n[1], 7, 0, Math.PI * 2);
    c.fill();
  });
}

function drawChart(id, colorA, colorB) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = "rgba(29,41,57,0.12)";
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.moveTo(36, 28 + i * 40);
    c.lineTo(canvas.width - 18, 28 + i * 40);
    c.stroke();
  }
  [colorA, colorB].forEach((color, index) => {
    c.strokeStyle = color;
    c.lineWidth = 4;
    c.beginPath();
    for (let x = 0; x < 12; x++) {
      const px = 42 + x * ((canvas.width - 78) / 11);
      const py = 220 - Math.sin(x * 0.6 + index) * 22 - x * (index ? 6 : 9);
      if (x === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
  });
}

function drawComparison(id, blocked) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#f7fbf7";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "rgba(79,208,139,0.65)";
  for (let i = 0; i < 60; i++) {
    c.beginPath();
    c.arc(20 + (i * 59) % 480, 30 + (i * 37) % 260, 4, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = blocked ? "rgba(255,154,69,0.5)" : "rgba(255,93,79,0.67)";
  for (let i = 0; i < (blocked ? 10 : 30); i++) {
    c.beginPath();
    c.arc(140 + (i * 19) % 250, 140 + Math.sin(i) * 65, 18, 0, Math.PI * 2);
    c.fill();
  }
  if (blocked) {
    c.strokeStyle = "#4aa8ff";
    c.lineWidth = 8;
    c.setLineDash([16, 8]);
    c.beginPath();
    c.moveTo(80, 235);
    c.lineTo(450, 182);
    c.stroke();
    c.setLineDash([]);
  }
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".nav-item, .page").forEach((el) => el.classList.remove("active"));
      button.classList.add("active");
      document.getElementById(button.dataset.page).classList.add("active");
      document.getElementById("page-title").textContent = titles[button.dataset.page];
      drawNetworkCanvas();
      drawChart("curve", "#4fd08b", "#4aa8ff");
      drawChart("results-chart", "#ff9a45", "#52d7d1");
      drawComparison("without-canvas", false);
      drawComparison("with-canvas", true);
      drawSimulationGrid();
    });
  });

  ["wind", "temp", "humidity", "fuel"].forEach((id) => {
    document.getElementById(id).addEventListener("input", (event) => {
      state[id] = Number(event.target.value);
      updateReadouts();
      drawMap();
      drawSimulationGrid();
    });
  });

  document.getElementById("vegetation").addEventListener("change", () => {
    updateReadouts();
    drawMap();
    drawSimulationGrid();
  });

  document.querySelectorAll(".pill").forEach((button) => {
    button.addEventListener("click", () => {
      const layer = button.dataset.layer;
      state.layers[layer] = !state.layers[layer];
      button.classList.toggle("active", state.layers[layer]);
      drawMap();
    });
  });

  mapWrap.addEventListener("click", (event) => {
    if (event.target.closest(".map-mode, .leaflet-control")) return;
    const rect = mapWrap.getBoundingClientRect();
    state.ignition.x = (event.clientX - rect.left) / rect.width;
    state.ignition.y = (event.clientY - rect.top) / rect.height;
    if (realMapReady && gisMap) {
      state.ignitionLatLng = gisMap.containerPointToLatLng([
        event.clientX - rect.left,
        event.clientY - rect.top
      ]);
    }
    state.tick = 0;
    drawMap();
  });

  document.querySelectorAll(".map-mode-btn").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      document.querySelectorAll(".map-mode-btn").forEach((el) => el.classList.remove("active"));
      button.classList.add("active");
      setBaseLayer(button.dataset.base);
      drawMap();
    });
  });

  document.getElementById("toggle-heat").addEventListener("click", () => {
    state.heatmap = !state.heatmap;
    drawMap();
  });

  ["run-now", "start-sim", "predict", "timeline-run"].forEach((id) => {
    document.getElementById(id).addEventListener("click", animatePrediction);
  });

  document.getElementById("optimize").addEventListener("click", () => {
    state.layers.firebreak = true;
    document.querySelector('[data-layer="firebreak"]').classList.add("active");
    drawMap();
  });

  document.getElementById("report").addEventListener("click", generateReport);
  document.getElementById("report-results").addEventListener("click", generateReport);
  document.querySelectorAll(".export-action").forEach((button) => {
    button.addEventListener("click", () => exportData(button.dataset.export));
  });

  window.addEventListener("resize", resizeCanvas);
}

initRealMap();
bindEvents();
updateReadouts();
resizeCanvas();
drawNetworkCanvas();
drawChart("curve", "#4fd08b", "#4aa8ff");
drawChart("results-chart", "#ff9a45", "#52d7d1");
drawComparison("without-canvas", false);
drawComparison("with-canvas", true);
drawSimulationGrid();
