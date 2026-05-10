/**
 * Sacramento Urban Forest Lens
 * Services: City_Maintained_Trees public FeatureServer, City_Boundary public FeatureServer.
 * Deployment: Vite 5 static app, ArcGIS Maps SDK 4.31 via CDN AMD require. No credentials required.
 */
const TREES_URL = "https://services5.arcgis.com/54falWtcpty3V47Z/ArcGIS/rest/services/City_Maintained_Trees/FeatureServer/0";
const BOUNDARY_URL = "https://services5.arcgis.com/54falWtcpty3V47Z/ArcGIS/rest/services/City_Boundary/FeatureServer/0";

require(["esri/Map", "esri/views/MapView", "esri/layers/FeatureLayer", "esri/widgets/Legend", "esri/widgets/Home"], (Map, MapView, FeatureLayer, Legend, Home) => {
  const trees = new FeatureLayer({
    url: TREES_URL,
    title: "City-maintained trees",
    outFields: ["SPECIES", "BOTANICAL", "DBH", "ADDRESS_NUMBER", "STREET", "LANDUSE", "GROWSPACE"],
    renderer: {
      type: "simple",
      symbol: { type: "simple-marker", size: 5, color: [42, 126, 83, 0.72], outline: { color: [255, 255, 255, 0.4], width: 0.5 } },
      visualVariables: [{ type: "size", field: "STEMS", minDataValue: 1, maxDataValue: 6, minSize: 4, maxSize: 14 }]
    },
    popupTemplate: { title: "{SPECIES}", content: "<b>Botanical:</b> {BOTANICAL}<br><b>DBH:</b> {DBH}<br><b>Location:</b> {ADDRESS_NUMBER} {STREET}<br><b>Grow space:</b> {GROWSPACE}" }
  });
  const boundary = new FeatureLayer({ url: BOUNDARY_URL, title: "City boundary", renderer: { type: "simple", symbol: { type: "simple-fill", color: [0,0,0,0], outline: { color: [30,64,175,.8], width: 1.2 } } } });
  const map = new Map({ basemap: "gray-vector", layers: [boundary, trees] });
  const view = new MapView({ container: "viewDiv", map, center: [-121.4944, 38.5816], zoom: 12, constraints: { snapToZoom: false } });
  view.ui.add(new Home({ view }), "top-left"); view.ui.add(new Legend({ view }), "bottom-right");

  const controls = document.getElementById("controls");
  controls.innerHTML = `<label for="species">Species filter</label><select id="species"><option value="">All species</option></select><label for="dbh">DBH text contains</label><input id="dbh" placeholder="e.g. 13, 24, 49PLUS"><button id="reset">Reset filters</button>`;

  async function loadSpecies() {
    const q = trees.createQuery(); q.where = "SPECIES IS NOT NULL"; q.outFields = ["SPECIES"]; q.returnGeometry = false; q.num = 2000;
    const { features } = await trees.queryFeatures(q);
    const names = [...new Set(features.map(f => f.attributes.SPECIES).filter(Boolean))].sort().slice(0, 120);
    document.getElementById("species").insertAdjacentHTML("beforeend", names.map(n => `<option>${n}</option>`).join(""));
  }
  function sqlEscape(value) { return String(value).replaceAll("'", "''"); }
  function applyFilters() {
    const species = document.getElementById("species").value;
    const dbh = document.getElementById("dbh").value.trim();
    const clauses = [];
    if (species) clauses.push(`SPECIES = '${sqlEscape(species)}'`);
    if (dbh) clauses.push(`UPPER(DBH) LIKE '%${sqlEscape(dbh.toUpperCase())}%'`);
    trees.definitionExpression = clauses.join(" AND ") || null;
    refreshMetrics();
  }
  async function refreshMetrics() {
    const where = trees.definitionExpression || "1=1";
    const total = await trees.queryFeatureCount({ where });
    const q = trees.createQuery(); q.where = where; q.outFields = ["SPECIES", "GROWSPACE"]; q.returnGeometry = false; q.num = 2000;
    const { features } = await trees.queryFeatures(q);
    const counts = features.reduce((m, f) => { const s = f.attributes.SPECIES || "Unknown"; m[s] = (m[s] || 0) + 1; return m; }, {});
    const top = Object.entries(counts).sort((a,b) => b[1]-a[1])[0] || ["Unknown", 0];
    document.getElementById("metrics").innerHTML = `<div class="metric"><strong>${total.toLocaleString()}</strong><span>matching trees</span></div><div class="metric"><strong>${top[0]}</strong><span>top visible species</span></div>`;
    document.getElementById("insight").textContent = `Atlas note: ${top[0]} dominates the current filtered sample (${top[1].toLocaleString()} visible records). Use this as a quick species-concentration lens before doing a proper canopy equity overlay.`;
  }
  document.getElementById("species").addEventListener("change", applyFilters);
  document.getElementById("dbh").addEventListener("input", applyFilters);
  document.getElementById("reset").addEventListener("click", () => { document.getElementById("species").value = ""; document.getElementById("dbh").value = ""; applyFilters(); });
  view.when(async () => { await loadSpecies(); await refreshMetrics(); });
});
