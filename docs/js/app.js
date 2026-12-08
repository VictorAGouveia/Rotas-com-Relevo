(() => {
  "use strict";

  const PROFILE_ORDER = [
    "cost_flat_a0",
    "cost_mild_a10",
    "cost_med_a25",
    "cost_high_a50",
    "cost_steep_quad",
  ];

  const DEFAULT_PROFILES = {
    cost_flat_a0: {
      label: "Distância pura (α=0)",
      short: "α=0 (Plano)",
      color: "#2563eb",
    },
    cost_mild_a10: {
      label: "Aversão leve (α=10)",
      short: "α=10 (Leve)",
      color: "#059669",
    },
    cost_med_a25: {
      label: "Aversão moderada (α=25)",
      short: "α=25 (Moderada)",
      color: "#d97706",
    },
    cost_high_a50: {
      label: "Aversão forte (α=50)",
      short: "α=50 (Forte)",
      color: "#dc2626",
    },
    cost_steep_quad: {
      label: "Penalidade quadrática",
      short: "Quadrática",
      color: "#7c3aed",
    },
  };

  const PRESET_ROUTES = [
    {
      label: "Natal Shopping → Mãe Luiza",
      orig: "natal_shopping",
      dest: "praia_mae_luiza",
    },
    {
      label: "Mãe Luiza → Midway",
      orig: "praia_mae_luiza",
      dest: "midway_mall",
    },
    {
      label: "Forte → Museu Cascudo",
      orig: "forte_reis_magos",
      dest: "museu_camara_cascudo",
    },
    {
      label: "Teatro → Escadaria",
      orig: "teatro_alberto_maranhao",
      dest: "escadaria_mae_luiza",
    },
  ];

  const CATEGORY_FIX = {
    "Historico": "Histórico",
    "Praca / Historico": "Praça / Histórico",
  };

  const BASEMAPS = {
    positron: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
      isDark: false,
    },
    osm: {
      url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      attribution: "&copy; OpenStreetMap contributors",
      isDark: false,
    },
    dark: {
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
      isDark: true,
    },
  };

  // Paleta hipsométrica calibrada para a altimetria de Natal/RN (0 m a 85+ m)
  const ELEV_STOPS = [
    { elev: 0,  r: 186, g: 224, b: 204 }, // 0 m  - planície costeira
    { elev: 18, r: 224, g: 235, b: 184 }, // 18 m - áreas baixas
    { elev: 38, r: 245, g: 214, b: 145 }, // 38 m - platô intermediário
    { elev: 60, r: 226, g: 158, b: 102 }, // 60 m - encostas e dunas
    { elev: 85, r: 176, g: 98,  b: 72  }, // 85+m - topos (Parque das Dunas / Mãe Luiza / Morro do Careca)
  ];

  const CONTOUR_INTERVAL_M = 15;
  const TERRARIUM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
  const FALLBACK_HILLSHADE_URL =
    "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}";

  const state = {
    mode: "routes", // "routes" | "mst"
    pois: [],
    poiById: {},
    routes: {},
    mst: null,
    summary: null,
    profiles: DEFAULT_PROFILES,
    originId: "natal_shopping",
    destId: "praia_mae_luiza",
    selectedProfiles: new Set(["cost_flat_a0", "cost_high_a50"]),
    focusedProfile: "cost_high_a50",
    mstProfile: "cost_high_a50",
    focusedMstEdgeIdx: null,
    currentBasemap: "positron",
    showRelief: true, // Inicia ativado; altere para false se preferir começar desligado
    reliefUsingFallback: false,
  };

  let map;
  let tileLayer;
  let reliefPane;
  let reliefLayer;
  let routeLayerGroup;
  let mstLayerGroup;
  let poiLayerGroup;
  let routePolylines = {};
  let mstPolylines = [];

  // Referências DOM
  const el = {
    sidebar: document.getElementById("sidebar"),
    sidebarToggle: document.getElementById("sidebar-toggle"),
    statusBanner: document.getElementById("status-banner"),
    tabRoutes: document.getElementById("tab-routes"),
    tabMst: document.getElementById("tab-mst"),
    panelRoutes: document.getElementById("panel-routes"),
    panelMst: document.getElementById("panel-mst"),
    selectOrigin: document.getElementById("select-origin"),
    selectDest: document.getElementById("select-dest"),
    btnSwap: document.getElementById("btn-swap"),
    presetButtons: document.getElementById("preset-buttons"),
    profileToggles: document.getElementById("profile-toggles"),
    btnCompareDefault: document.getElementById("btn-compare-default"),
    btnSelectAll: document.getElementById("btn-select-all"),
    focusedProfileBadge: document.getElementById("focused-profile-badge"),
    sameRouteNote: document.getElementById("same-route-note"),
    routeKpis: document.getElementById("route-kpis"),
    algoBenchmark: document.getElementById("algo-benchmark"),
    comparisonTbody: document.getElementById("comparison-tbody"),
    selectMstProfile: document.getElementById("select-mst-profile"),
    mstKpis: document.getElementById("mst-kpis"),
    mstEdgesList: document.getElementById("mst-edges-list"),
    btnMstReset: document.getElementById("btn-mst-reset"),
    graphMeta: document.getElementById("graph-meta"),
    btnFitRoute: document.getElementById("btn-fit-route"),
    btnFitNatal: document.getElementById("btn-fit-natal"),
    btnToggleRelief: document.getElementById("btn-toggle-relief"),
    selectBasemap: document.getElementById("select-basemap"),
    mapLegend: document.getElementById("map-legend"),
  };

  function formatCategory(cat) {
    return CATEGORY_FIX[cat] || cat || "";
  }

  function formatKm(meters) {
    return `${(meters / 1000).toFixed(2)} km`;
  }

  function formatMin(seconds) {
    const mins = seconds / 60;
    return `${mins.toFixed(1)} min`;
  }

  function showBanner(message, isInfo = false) {
    el.statusBanner.textContent = message;
    el.statusBanner.classList.remove("hidden", "info");
    if (isInfo) el.statusBanner.classList.add("info");
  }

  function hideBanner() {
    el.statusBanner.classList.add("hidden");
  }

  async function fetchJsonWithFallback(filename, required = true) {
    const candidateDirs = ["./data/", "./outputs/web_data/", "./"];
    let lastErr = null;
    for (const dir of candidateDirs) {
      const url = `${dir}${filename}`;
      try {
        const res = await fetch(url);
        if (res.ok) {
          return await res.json();
        }
        lastErr = new Error(`HTTP ${res.status} em ${url}`);
      } catch (err) {
        lastErr = err;
      }
    }
    if (!required) return null;
    throw lastErr || new Error(`Arquivo ${filename} não encontrado.`);
  }

  // ==================== CAMADA DE RELEVO (DEM + HILLSHADE + CURVAS) ====================

  function injectReliefStyles() {
    if (document.getElementById("relief-inline-styles")) return;
    const style = document.createElement("style");
    style.id = "relief-inline-styles";
    style.textContent = `
      .map-pill-btn.toggle-active {
        background: #2563eb;
        border-color: #1d4ed8;
        color: #ffffff;
      }
      .map-pill-btn.toggle-active:hover {
        background: #1d4ed8;
        border-color: #1e40af;
        color: #ffffff;
      }
      .legend-relief-section {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid #e2e8f0;
      }
      .legend-relief-bar {
        height: 9px;
        border-radius: 999px;
        margin: 5px 0 3px;
        border: 1px solid rgba(15, 23, 42, 0.14);
        background: linear-gradient(90deg, #bae0cc 0%, #e0ebb8 22%, #f5d691 48%, #e29e66 74%, #b06248 100%);
      }
      .legend-relief-labels {
        display: flex;
        justify-content: space-between;
        font-size: 10.5px;
        color: #64748b;
      }
      .legend-relief-note {
        margin-top: 3px;
        font-size: 10.5px;
        color: #64748b;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureReliefToggleButton() {
    injectReliefStyles();
    if (el.btnToggleRelief) return;

    const controlsBar = document.querySelector(".map-controls-bar");
    if (!controlsBar) return;

    const btn = document.createElement("button");
    btn.id = "btn-toggle-relief";
    btn.className = "map-pill-btn";
    btn.type = "button";
    btn.title = "Ativar ou desativar camada de relevo altimétrico";
    btn.textContent = "⛰ Relevo";

    if (el.selectBasemap && el.selectBasemap.parentElement === controlsBar) {
      controlsBar.insertBefore(btn, el.selectBasemap);
    } else {
      controlsBar.appendChild(btn);
    }
    el.btnToggleRelief = btn;
  }

  function sampleElevationColor(elev) {
    if (elev <= ELEV_STOPS[0].elev) {
      return [ELEV_STOPS[0].r, ELEV_STOPS[0].g, ELEV_STOPS[0].b];
    }
    const last = ELEV_STOPS[ELEV_STOPS.length - 1];
    if (elev >= last.elev) {
      return [last.r, last.g, last.b];
    }
    for (let i = 0; i < ELEV_STOPS.length - 1; i++) {
      const a = ELEV_STOPS[i];
      const b = ELEV_STOPS[i + 1];
      if (elev >= a.elev && elev <= b.elev) {
        const t = (elev - a.elev) / (b.elev - a.elev);
        return [
          a.r + (b.r - a.r) * t,
          a.g + (b.g - a.g) * t,
          a.b + (b.b - a.b) * t,
        ];
      }
    }
    return [last.r, last.g, last.b];
  }

  function createDemReliefLayer() {
    let terrariumErrors = 0;
    let terrariumSuccesses = 0;

    const DemGridLayer = L.GridLayer.extend({
      createTile: function (coords, done) {
        const tile = document.createElement("canvas");
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;

        const z = Math.min(coords.z, 15);
        const url = TERRARIUM_URL
          .replace("{z}", z)
          .replace("{x}", coords.x)
          .replace("{y}", coords.y);

        const img = new Image();
        img.crossOrigin = "anonymous";

        img.onload = () => {
          terrariumSuccesses += 1;
          try {
            const ctx = tile.getContext("2d");
            const w = tile.width;
            const h = tile.height;
            ctx.drawImage(img, 0, 0, w, h);

            const src = ctx.getImageData(0, 0, w, h);
            const data = src.data;
            const elev = new Float32Array(w * h);

            // Decodifica elevação Terrarium: (R * 256 + G + B / 256) - 32768
            for (let i = 0, p = 0; i < elev.length; i++, p += 4) {
              elev[i] = data[p] * 256 + data[p + 1] + data[p + 2] / 256 - 32768;
            }

            // Resolução em metros/pixel na latitude de Natal (~ -5.81°)
            const metersPerPx = (156543.03392 * 0.9949) / Math.pow(2, z);
            const zFactor = z <= 12 ? 6.0 : z === 13 ? 4.5 : 3.5;

            const out = ctx.createImageData(w, h);
            const outData = out.data;

            for (let y = 0; y < h; y++) {
              const yUp = y > 0 ? y - 1 : 0;
              const yDn = y < h - 1 ? y + 1 : h - 1;
              const dySpan = y > 0 && y < h - 1 ? 2 * metersPerPx : metersPerPx;

              for (let x = 0; x < w; x++) {
                const idx = y * w + x;
                const e = elev[idx];
                const outIdx = idx * 4;

                // Mantém o oceano transparente
                if (e <= 0.5) {
                  outData[outIdx + 3] = 0;
                  continue;
                }

                const xLt = x > 0 ? x - 1 : 0;
                const xRt = x < w - 1 ? x + 1 : w - 1;
                const dxSpan = x > 0 && x < w - 1 ? 2 * metersPerPx : metersPerPx;

                const eLt = elev[y * w + xLt];
                const eRt = elev[y * w + xRt];
                const eUp = elev[yUp * w + x];
                const eDn = elev[yDn * w + x];

                // Gradientes ENU (x Leste, y Norte) + sombreamento com sol a Noroeste (315°, alt 45°)
                const dzdx = ((eRt - eLt) / dxSpan) * zFactor;
                const dzdy = ((eUp - eDn) / dySpan) * zFactor;
                const invNorm = 1 / Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1);
                const dot = (0.5 * dzdx - 0.5 * dzdy + 0.70710678) * invNorm;
                const shade = Math.max(0.68, Math.min(1.26, 0.72 + 0.58 * dot));

                let [r, g, b] = sampleElevationColor(e);
                r *= shade;
                g *= shade;
                b *= shade;

                // Curvas de nível discretas a cada 15 m
                if (e >= 4 && x < w - 1 && y < h - 1) {
                  const band = Math.floor(e / CONTOUR_INTERVAL_M);
                  const bandRt = Math.floor(eRt / CONTOUR_INTERVAL_M);
                  const bandDn = Math.floor(eDn / CONTOUR_INTERVAL_M);
                  if ((eRt > 2 && band !== bandRt) || (eDn > 2 && band !== bandDn)) {
                    r = r * 0.68 + 72 * 0.32;
                    g = g * 0.68 + 48 * 0.32;
                    b = b * 0.68 + 34 * 0.32;
                  }
                }

                outData[outIdx] = Math.max(0, Math.min(255, r));
                outData[outIdx + 1] = Math.max(0, Math.min(255, g));
                outData[outIdx + 2] = Math.max(0, Math.min(255, b));
                outData[outIdx + 3] = 235;
              }
            }

            ctx.putImageData(out, 0, 0);
            done(null, tile);
          } catch (err) {
            done(err, tile);
          }
        };

        img.onerror = () => {
          terrariumErrors += 1;
          if (terrariumErrors >= 3 && terrariumSuccesses === 0 && !state.reliefUsingFallback) {
            activateFallbackReliefLayer();
          }
          done(null, tile);
        };

        img.src = url;
        return tile;
      },
    });

    return new DemGridLayer({
      pane: "reliefPane",
      maxNativeZoom: 15,
      maxZoom: 19,
      opacity: 0.64,
      attribution: "Relevo &copy; Mapzen / AWS Terrain Tiles (SRTM)",
    });
  }

  function activateFallbackReliefLayer() {
    state.reliefUsingFallback = true;
    const wasVisible = state.showRelief && reliefLayer && map.hasLayer(reliefLayer);
    if (reliefLayer && map.hasLayer(reliefLayer)) {
      map.removeLayer(reliefLayer);
    }
    reliefLayer = L.tileLayer(FALLBACK_HILLSHADE_URL, {
      pane: "reliefPane",
      maxNativeZoom: 16,
      maxZoom: 19,
      opacity: 0.52,
      attribution: "Hillshade &copy; Esri",
    });
    if (wasVisible) {
      reliefLayer.addTo(map);
      syncReliefStyling();
      refreshCurrentLegend();
    }
  }

  function syncReliefStyling() {
    if (!reliefPane || !reliefLayer) return;
    const isDark = BASEMAPS[state.currentBasemap]?.isDark === true;
    if (isDark) {
      reliefPane.style.mixBlendMode = "normal";
      reliefLayer.setOpacity(state.reliefUsingFallback ? 0.32 : 0.38);
    } else {
      reliefPane.style.mixBlendMode = "multiply";
      reliefLayer.setOpacity(state.reliefUsingFallback ? 0.52 : 0.64);
    }
  }

  function updateReliefToggleUi() {
    if (!el.btnToggleRelief) return;
    el.btnToggleRelief.classList.toggle("toggle-active", state.showRelief);
    el.btnToggleRelief.setAttribute("aria-pressed", String(state.showRelief));
    el.btnToggleRelief.textContent = state.showRelief ? "⛰ Relevo: ON" : "⛰ Relevo";
  }

  function setReliefVisible(visible) {
    state.showRelief = Boolean(visible);
    if (!reliefLayer) {
      reliefLayer = createDemReliefLayer();
    }

    if (state.showRelief) {
      if (!map.hasLayer(reliefLayer)) {
        reliefLayer.addTo(map);
      }
      syncReliefStyling();
    } else if (map.hasLayer(reliefLayer)) {
      map.removeLayer(reliefLayer);
    }

    updateReliefToggleUi();
    refreshCurrentLegend();
  }

  function getReliefLegendHtml() {
    if (!state.showRelief) return "";
    if (state.reliefUsingFallback) {
      return `
        <div class="legend-relief-section">
          <div class="legend-title">Relevo (Sombreamento)</div>
          <div class="legend-relief-note">Sombreamento topográfico Esri Hillshade ativo.</div>
        </div>
      `;
    }
    return `
      <div class="legend-relief-section">
        <div class="legend-title">Relevo (Altitude SRTM)</div>
        <div class="legend-relief-bar"></div>
        <div class="legend-relief-labels">
          <span>0 m</span>
          <span>45 m</span>
          <span>85+ m</span>
        </div>
        <div class="legend-relief-note">Curvas de nível a cada ${CONTOUR_INTERVAL_M} m</div>
      </div>
    `;
  }

  function refreshCurrentLegend() {
    if (state.mode === "routes") {
      const orderedKeys = PROFILE_ORDER.filter((k) => state.selectedProfiles.has(k));
      renderLegendRoutes(orderedKeys);
    } else {
      renderLegendMst();
    }
  }

  // ==================== INICIALIZAÇÃO DO MAPA ====================

  function initMap() {
    map = L.map("map", {
      center: [-5.8145, -35.1975],
      zoom: 12,
      zoomControl: true,
    });

    // Painel intermediário para o relevo ficar acima do mapa base e abaixo das rotas/POIs
    reliefPane = map.createPane("reliefPane");
    reliefPane.style.zIndex = "250";
    reliefPane.style.pointerEvents = "none";

    setBasemap(state.currentBasemap);

    routeLayerGroup = L.layerGroup().addTo(map);
    mstLayerGroup = L.layerGroup().addTo(map);
    poiLayerGroup = L.layerGroup().addTo(map);

    ensureReliefToggleButton();
    setReliefVisible(state.showRelief);
  }

  function setBasemap(key) {
    const resolvedKey = BASEMAPS[key] ? key : "positron";
    state.currentBasemap = resolvedKey;
    const cfg = BASEMAPS[resolvedKey];
    if (tileLayer) {
      map.removeLayer(tileLayer);
    }
    tileLayer = L.tileLayer(cfg.url, {
      maxZoom: 19,
      attribution: cfg.attribution,
    }).addTo(map);

    syncReliefStyling();
  }

  function createPinIcon(letter, typeClass) {
    return L.divIcon({
      className: "",
      html: `<div class="poi-pin ${typeClass}" style="width:28px;height:28px;">${letter}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      popupAnchor: [0, -14],
    });
  }

  function renderPoiMarkers() {
    poiLayerGroup.clearLayers();

    state.pois.forEach((poi) => {
      const isOrigin = state.mode === "routes" && poi.id === state.originId;
      const isDest = state.mode === "routes" && poi.id === state.destId;
      let marker;

      if (isOrigin) {
        marker = L.marker([poi.node_lat, poi.node_lon], {
          icon: createPinIcon("A", "origin"),
          zIndexOffset: 900,
        });
      } else if (isDest) {
        marker = L.marker([poi.node_lat, poi.node_lon], {
          icon: createPinIcon("B", "dest"),
          zIndexOffset: 900,
        });
      } else {
        marker = L.circleMarker([poi.node_lat, poi.node_lon], {
          radius: 7,
          color: "#0f172a",
          weight: 2,
          fillColor: "#facc15",
          fillOpacity: 0.95,
        });
      }

      marker.bindTooltip(
        `<strong>${poi.nome}</strong><br/>${formatCategory(poi.categoria)} · Alt: ${Math.round(poi.node_elev_m)} m`,
        { direction: "top", offset: [0, -8] }
      );

      const popupEl = document.createElement("div");
      popupEl.className = "poi-popup";
      popupEl.innerHTML = `
        <h3>${poi.nome}</h3>
        <div class="poi-meta">${formatCategory(poi.categoria)} · Altitude SRTM: <strong>${Math.round(poi.node_elev_m)} m</strong></div>
        <div class="poi-popup-actions">
          <button type="button" class="poi-popup-btn origin" data-action="origin">Definir Origem</button>
          <button type="button" class="poi-popup-btn dest" data-action="dest">Definir Destino</button>
        </div>
      `;

      popupEl.querySelector('[data-action="origin"]').addEventListener("click", () => {
        setOrigin(poi.id);
        marker.closePopup();
      });
      popupEl.querySelector('[data-action="dest"]').addEventListener("click", () => {
        setDestination(poi.id);
        marker.closePopup();
      });

      marker.bindPopup(popupEl);
      marker.addTo(poiLayerGroup);
    });
  }

  function populatePoiSelects() {
    const buildOptions = (selectEl) => {
      selectEl.innerHTML = "";
      state.pois.forEach((poi) => {
        const opt = document.createElement("option");
        opt.value = poi.id;
        opt.textContent = `${poi.nome} (${Math.round(poi.node_elev_m)} m)`;
        selectEl.appendChild(opt);
      });
    };

    buildOptions(el.selectOrigin);
    buildOptions(el.selectDest);

    if (!state.poiById[state.originId]) state.originId = state.pois[0]?.id;
    if (!state.poiById[state.destId] || state.destId === state.originId) {
      state.destId = state.pois[1]?.id;
    }

    el.selectOrigin.value = state.originId;
    el.selectDest.value = state.destId;
  }

  function populatePresets() {
    el.presetButtons.innerHTML = "";
    PRESET_ROUTES.forEach((p) => {
      if (!state.poiById[p.orig] || !state.poiById[p.dest]) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-chip";
      btn.textContent = p.label;
      btn.addEventListener("click", () => {
        state.originId = p.orig;
        state.destId = p.dest;
        el.selectOrigin.value = p.orig;
        el.selectDest.value = p.dest;
        if (state.mode !== "routes") setMode("routes");
        renderRoutesMode(true);
      });
      el.presetButtons.appendChild(btn);
    });
  }

  function populateMstSelect() {
    el.selectMstProfile.innerHTML = "";
    PROFILE_ORDER.forEach((key) => {
      if (!state.mst || !state.mst[key]) return;
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = state.profiles[key]?.label || key;
      el.selectMstProfile.appendChild(opt);
    });
    el.selectMstProfile.value = state.mstProfile;
  }

  function setOrigin(poiId) {
    if (poiId === state.destId) {
      state.destId = state.originId;
    }
    state.originId = poiId;
    el.selectOrigin.value = state.originId;
    el.selectDest.value = state.destId;
    if (state.mode !== "routes") setMode("routes");
    renderRoutesMode(true);
  }

  function setDestination(poiId) {
    if (poiId === state.originId) {
      state.originId = state.destId;
    }
    state.destId = poiId;
    el.selectOrigin.value = state.originId;
    el.selectDest.value = state.destId;
    if (state.mode !== "routes") setMode("routes");
    renderRoutesMode(true);
  }

  function getPairData() {
    const key = `${state.originId}__${state.destId}`;
    return state.routes[key] || null;
  }

  function routesAreIdentical(r1, r2) {
    if (!r1 || !r2) return false;
    if (r1.coords.length !== r2.coords.length) return false;
    if (r1.metrics.distance_m !== r2.metrics.distance_m) return false;
    if (r1.metrics.elev_gain_m !== r2.metrics.elev_gain_m) return false;
    return true;
  }

  function renderProfileToggles(pairData) {
    el.profileToggles.innerHTML = "";

    PROFILE_ORDER.forEach((key) => {
      const cfg = state.profiles[key];
      const route = pairData ? pairData[key] : null;
      const isChecked = state.selectedProfiles.has(key);
      const isFocused = state.focusedProfile === key;

      const row = document.createElement("div");
      row.className = `profile-row${isFocused ? " focused" : ""}`;

      const left = document.createElement("div");
      left.className = "profile-left";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = isChecked;
      checkbox.id = `chk-${key}`;
      checkbox.setAttribute("aria-label", `Exibir ${cfg.label}`);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          state.selectedProfiles.add(key);
          state.focusedProfile = key;
        } else {
          if (state.selectedProfiles.size === 1) {
            checkbox.checked = true;
            return;
          }
          state.selectedProfiles.delete(key);
          if (state.focusedProfile === key) {
            state.focusedProfile = Array.from(state.selectedProfiles)[state.selectedProfiles.size - 1];
          }
        }
        renderRoutesMode(false);
      });

      const swatch = document.createElement("span");
      swatch.className = "profile-swatch";
      swatch.style.background = cfg.color;

      const nameBtn = document.createElement("button");
      nameBtn.type = "button";
      nameBtn.className = "profile-name-btn";
      nameBtn.textContent = cfg.label;
      nameBtn.addEventListener("click", () => {
        state.selectedProfiles.add(key);
        state.focusedProfile = key;
        renderRoutesMode(false);
      });

      left.append(checkbox, swatch, nameBtn);

      const quickStat = document.createElement("span");
      quickStat.className = "profile-quick-stat";
      if (route) {
        quickStat.textContent = `${formatKm(route.metrics.distance_m)} · +${Math.round(route.metrics.elev_gain_m)} m`;
      }

      row.append(left, quickStat);
      el.profileToggles.appendChild(row);
    });
  }

  function renderMetrics(pairData) {
    if (!pairData) return;
    const base = pairData["cost_flat_a0"];
    const focused = pairData[state.focusedProfile] || base;
    const cfg = state.profiles[state.focusedProfile] || state.profiles["cost_flat_a0"];

    el.focusedProfileBadge.textContent = cfg.short;
    el.focusedProfileBadge.style.background = cfg.color;

    const sameAsBase = state.focusedProfile !== "cost_flat_a0" && routesAreIdentical(focused, base);
    el.sameRouteNote.classList.toggle("hidden", !sameAsBase);

    const m = focused.metrics;
    const bm = base.metrics;

    const dDistM = m.distance_m - bm.distance_m;
    const dDistPct = bm.distance_m > 0 ? (dDistM / bm.distance_m) * 100 : 0;

    const savedGainM = bm.elev_gain_m - m.elev_gain_m;
    const savedGainPct = bm.elev_gain_m > 0 ? (savedGainM / bm.elev_gain_m) * 100 : 0;

    const savedSteep6 = bm.steep_len_6pct_m - m.steep_len_6pct_m;
    const savedSteep10 = bm.steep_len_10pct_m - m.steep_len_10pct_m;

    const isBase = state.focusedProfile === "cost_flat_a0";

    const distDeltaHtml = isBase
      ? `<div class="kpi-delta">Referência (menor distância)</div>`
      : `<div class="kpi-delta ${dDistM > 0 ? "warn" : "good"}">${dDistM >= 0 ? "+" : ""}${Math.round(dDistM)} m (${dDistPct >= 0 ? "+" : ""}${dDistPct.toFixed(1)}%)</div>`;

    const gainDeltaHtml = isBase
      ? `<div class="kpi-delta">Declividade máx.: ${m.max_uphill_grade_pct.toFixed(1)}%</div>`
      : `<div class="kpi-delta ${savedGainM > 0 ? "good" : savedGainM < 0 ? "bad" : ""}">
           ${savedGainM > 0 ? `-${savedGainM.toFixed(1)} m (-${savedGainPct.toFixed(1)}%)` : savedGainM < 0 ? `+${Math.abs(savedGainM).toFixed(1)} m` : "Igual ao α=0"}
         </div>`;

    const steep6DeltaHtml = isBase
      ? `<div class="kpi-delta">Trechos ≥10%: ${Math.round(m.steep_len_10pct_m)} m</div>`
      : `<div class="kpi-delta ${savedSteep6 > 0 ? "good" : savedSteep6 < 0 ? "bad" : ""}">
           ${savedSteep6 > 0 ? `-${Math.round(savedSteep6)} m` : savedSteep6 < 0 ? `+${Math.round(Math.abs(savedSteep6))} m` : "Sem alteração"} · ≥10%: ${Math.round(m.steep_len_10pct_m)} m${savedSteep10 > 0 ? ` (-${Math.round(savedSteep10)} m)` : ""}
         </div>`;

    const dTimeS = m.travel_time_s - bm.travel_time_s;
    const timeDeltaHtml = isBase
      ? `<div class="kpi-delta">${m.num_edges} segmentos de via</div>`
      : `<div class="kpi-delta ${dTimeS <= 0 ? "good" : "warn"}">${dTimeS >= 0 ? "+" : ""}${Math.round(dTimeS)} s vs. α=0 · Máx.: ${m.max_uphill_grade_pct.toFixed(1)}%</div>`;

    el.routeKpis.innerHTML = `
      <div class="kpi-box">
        <div class="kpi-label">Distância total</div>
        <div class="kpi-value">${formatKm(m.distance_m)}</div>
        ${distDeltaHtml}
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Subida acumulada</div>
        <div class="kpi-value">+${m.elev_gain_m.toFixed(1)} m</div>
        ${gainDeltaHtml}
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Ladeiras ≥ 6%</div>
        <div class="kpi-value">${Math.round(m.steep_len_6pct_m)} m</div>
        ${steep6DeltaHtml}
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Tempo estimado</div>
        <div class="kpi-value">${formatMin(m.travel_time_s)}</div>
        ${timeDeltaHtml}
      </div>
    `;

    const bench = focused.benchmark;
    const redPct = bench.dijkstra_expanded > 0
      ? (1 - bench.astar_expanded / bench.dijkstra_expanded) * 100
      : 0;

    el.algoBenchmark.innerHTML = `
      <div><strong>Eficiência da busca (${cfg.short}):</strong></div>
      <div>A* expandiu <strong>${bench.astar_expanded.toLocaleString("pt-BR")}</strong> nós vs. <strong>${bench.dijkstra_expanded.toLocaleString("pt-BR")}</strong> do Dijkstra (<strong>-${redPct.toFixed(1)}%</strong> nós · mesmo custo ótimo).</div>
    `;

    el.comparisonTbody.innerHTML = "";
    PROFILE_ORDER.forEach((key) => {
      if (!state.selectedProfiles.has(key)) return;
      const r = pairData[key];
      if (!r) return;
      const pcfg = state.profiles[key];
      const tr = document.createElement("tr");
      if (key === state.focusedProfile) tr.className = "focused-row";
      tr.innerHTML = `
        <td><span class="mini-dot" style="background:${pcfg.color}"></span>${pcfg.short}</td>
        <td>${formatKm(r.metrics.distance_m)}</td>
        <td>+${r.metrics.elev_gain_m.toFixed(0)} m</td>
        <td>${Math.round(r.metrics.steep_len_6pct_m)} m</td>
        <td>${r.benchmark.astar_expanded.toLocaleString("pt-BR")}</td>
      `;
      tr.addEventListener("click", () => {
        state.focusedProfile = key;
        renderRoutesMode(false);
      });
      el.comparisonTbody.appendChild(tr);
    });
  }

  function renderRoutesOnMap(pairData, shouldFit) {
    routeLayerGroup.clearLayers();
    mstLayerGroup.clearLayers();
    routePolylines = {};

    if (!pairData) return;

    const origName = state.poiById[state.originId]?.nome || state.originId;
    const destName = state.poiById[state.destId]?.nome || state.destId;

    const orderedKeys = PROFILE_ORDER.filter((k) => state.selectedProfiles.has(k));
    orderedKeys.sort((a, b) => (a === state.focusedProfile ? 1 : b === state.focusedProfile ? -1 : 0));

    const bounds = L.latLngBounds();

    orderedKeys.forEach((key) => {
      const r = pairData[key];
      if (!r || !r.coords || r.coords.length === 0) return;

      const cfg = state.profiles[key];
      const isFocused = key === state.focusedProfile;
      const isBaseline = key === "cost_flat_a0";
      const useDashed = isBaseline && !isFocused && orderedKeys.length > 1;

      const poly = L.polyline(r.coords, {
        color: cfg.color,
        weight: isFocused ? 6 : useDashed ? 3.5 : 4,
        opacity: isFocused ? 0.92 : useDashed ? 0.92 : 0.72,
        dashArray: useDashed ? "7, 9" : null,
        lineCap: "round",
        lineJoin: "round",
      });

      const m = r.metrics;
      poly.bindTooltip(
        `<strong>${cfg.label}</strong><br/>` +
          `${origName} → ${destName}<br/>` +
          `Distância: ${formatKm(m.distance_m)} · Subida: +${m.elev_gain_m.toFixed(1)} m<br/>` +
          `Ladeiras ≥6%: ${Math.round(m.steep_len_6pct_m)} m · Máx.: ${m.max_uphill_grade_pct.toFixed(1)}%`,
        { sticky: true }
      );

      poly.on("click", () => {
        state.focusedProfile = key;
        renderRoutesMode(false);
      });

      poly.addTo(routeLayerGroup);
      routePolylines[key] = poly;
      bounds.extend(poly.getBounds());
    });

    if (routePolylines[state.focusedProfile]) {
      routePolylines[state.focusedProfile].bringToFront();
    }
    if (
      state.focusedProfile !== "cost_flat_a0" &&
      routePolylines["cost_flat_a0"] &&
      orderedKeys.length > 1
    ) {
      routePolylines["cost_flat_a0"].bringToFront();
    }

    if (shouldFit && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [46, 46] });
    }

    renderLegendRoutes(orderedKeys);
  }

  function renderLegendRoutes(activeKeys) {
    const items = activeKeys
      .map((k) => {
        const cfg = state.profiles[k];
        const isDashed = k === "cost_flat_a0" && k !== state.focusedProfile && activeKeys.length > 1;
        return `
          <div class="legend-item">
            <span class="legend-line ${isDashed ? "dashed" : ""}" style="background:${cfg.color};border-color:${cfg.color}"></span>
            <span>${cfg.label}${k === state.focusedProfile ? " ★" : ""}</span>
          </div>
        `;
      })
      .join("");

    el.mapLegend.innerHTML = `
      <div class="legend-title">Perfis visíveis</div>
      ${items}
      ${getReliefLegendHtml()}
    `;
  }

  function renderRoutesMode(shouldFit = false) {
    const pairData = getPairData();
    renderProfileToggles(pairData);
    renderMetrics(pairData);
    renderRoutesOnMap(pairData, shouldFit);
    renderPoiMarkers();
  }

  // ==================== MODO MST (KRUSKAL) ====================

  function getBaseMstEdgeSet() {
    const set = new Set();
    const base = state.mst?.["cost_flat_a0"];
    if (!base) return set;
    base.edges.forEach((e) => {
      set.add([e.u, e.v].sort().join("__"));
    });
    return set;
  }

  function renderLegendMst() {
    const isBaseline = state.mstProfile === "cost_flat_a0";
    el.mapLegend.innerHTML = `
      <div class="legend-title">MST — ${state.profiles[state.mstProfile]?.short || state.mstProfile}</div>
      <div class="legend-item">
        <span class="legend-line" style="background:${isBaseline ? "#2563eb" : "#0f766e"}"></span>
        <span>${isBaseline ? "Ligação da MST (α=0)" : "Ligação comum ao α=0"}</span>
      </div>
      ${
        !isBaseline
          ? `<div class="legend-item">
               <span class="legend-line dashed" style="border-color:#dc2626"></span>
               <span>Nova ligação (desvio de relevo)</span>
             </div>`
          : ""
      }
      ${getReliefLegendHtml()}
    `;
  }

  function renderMstMode(shouldFit = false) {
    routeLayerGroup.clearLayers();
    mstLayerGroup.clearLayers();
    mstPolylines = [];

    if (!state.mst || !state.mst[state.mstProfile]) {
      showBanner("Dados de MST (mst_kruskal.json) não encontrados.", true);
      return;
    }

    const mstData = state.mst[state.mstProfile];
    const baseData = state.mst["cost_flat_a0"];
    const baseSet = getBaseMstEdgeSet();
    const isBaseline = state.mstProfile === "cost_flat_a0";

    const totalDistM = mstData.edges.reduce((acc, e) => acc + e.sym_dist_m, 0);
    const totalGainM = mstData.edges.reduce((acc, e) => acc + e.sym_gain_m, 0);
    const totalSteep6M = mstData.edges.reduce((acc, e) => acc + e.sym_steep6_m, 0);

    const baseDistM = baseData ? baseData.edges.reduce((acc, e) => acc + e.sym_dist_m, 0) : totalDistM;
    const baseGainM = baseData ? baseData.edges.reduce((acc, e) => acc + e.sym_gain_m, 0) : totalGainM;
    const baseSteep6M = baseData ? baseData.edges.reduce((acc, e) => acc + e.sym_steep6_m, 0) : totalSteep6M;

    const curSet = new Set(mstData.edges.map((e) => [e.u, e.v].sort().join("__")));
    let common = 0;
    curSet.forEach((k) => {
      if (baseSet.has(k)) common += 1;
    });
    const unionSize = new Set([...curSet, ...baseSet]).size;
    const jaccard = unionSize > 0 ? common / unionSize : 1;

    const dDistM = totalDistM - baseDistM;
    const savedGainM = baseGainM - totalGainM;
    const savedGainPct = baseGainM > 0 ? (savedGainM / baseGainM) * 100 : 0;
    const savedSteep6M = baseSteep6M - totalSteep6M;

    el.mstKpis.innerHTML = `
      <div class="kpi-box">
        <div class="kpi-label">Extensão total (13 arestas)</div>
        <div class="kpi-value">${formatKm(totalDistM)}</div>
        <div class="kpi-delta ${!isBaseline && dDistM > 0 ? "warn" : ""}">
          ${isBaseline ? "Baseline α=0" : `${dDistM >= 0 ? "+" : ""}${Math.round(dDistM)} m vs. α=0`}
        </div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Subida acumulada</div>
        <div class="kpi-value">+${totalGainM.toFixed(1)} m</div>
        <div class="kpi-delta ${!isBaseline && savedGainM > 0 ? "good" : ""}">
          ${isBaseline ? "Referência" : `-${savedGainM.toFixed(1)} m (-${savedGainPct.toFixed(1)}%)`}
        </div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Ladeiras ≥ 6%</div>
        <div class="kpi-value">${Math.round(totalSteep6M)} m</div>
        <div class="kpi-delta ${!isBaseline && savedSteep6M > 0 ? "good" : ""}">
          ${isBaseline ? "Soma das 13 ligações" : `-${Math.round(savedSteep6M)} m vs. α=0`}
        </div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Similaridade vs. α=0</div>
        <div class="kpi-value">${jaccard.toFixed(2)}</div>
        <div class="kpi-delta">${common}/13 ligações em comum</div>
      </div>
    `;

    el.mstEdgesList.innerHTML = "";
    const bounds = L.latLngBounds();

    mstData.edges.forEach((edge, idx) => {
      const edgeKey = [edge.u, edge.v].sort().join("__");
      const isChanged = !isBaseline && !baseSet.has(edgeKey);
      const isFocused = state.focusedMstEdgeIdx === idx;
      const anyFocused = state.focusedMstEdgeIdx !== null;

      const strokeColor = isChanged ? "#dc2626" : isBaseline ? "#2563eb" : "#0f766e";

      const poly = L.polyline(edge.coords, {
        color: strokeColor,
        weight: isFocused ? 7 : isChanged ? 5.5 : 4,
        opacity: anyFocused ? (isFocused ? 1 : 0.25) : 0.9,
        dashArray: isChanged ? "10, 6" : null,
        lineCap: "round",
        lineJoin: "round",
      });

      poly.bindTooltip(
        `<strong>${edge.u_nome} ↔ ${edge.v_nome}</strong>${isChanged ? " (Nova ligação)" : ""}<br/>` +
          `Dist. média: ${formatKm(edge.sym_dist_m)} · Subida média: +${edge.sym_gain_m.toFixed(1)} m<br/>` +
          `Ladeiras ≥6%: ${Math.round(edge.sym_steep6_m)} m`,
        { sticky: true }
      );

      poly.on("click", () => {
        state.focusedMstEdgeIdx = state.focusedMstEdgeIdx === idx ? null : idx;
        renderMstMode(false);
        if (state.focusedMstEdgeIdx !== null) {
          map.fitBounds(poly.getBounds(), { padding: [60, 60] });
        }
      });

      poly.addTo(mstLayerGroup);
      mstPolylines.push(poly);
      bounds.extend(poly.getBounds());

      const item = document.createElement("div");
      item.className = `mst-edge-item${isChanged ? " changed" : ""}${isFocused ? " active" : ""}`;
      item.innerHTML = `
        <div class="mst-edge-title">
          <span>${idx + 1}. ${edge.u_nome} ↔ ${edge.v_nome}</span>
          ${isChanged ? '<span class="mst-tag-new">Alterada</span>' : ""}
        </div>
        <div class="mst-edge-sub">
          ${formatKm(edge.sym_dist_m)} · Subida: +${edge.sym_gain_m.toFixed(1)} m · ≥6%: ${Math.round(edge.sym_steep6_m)} m
        </div>
      `;
      item.addEventListener("click", () => {
        state.focusedMstEdgeIdx = state.focusedMstEdgeIdx === idx ? null : idx;
        renderMstMode(false);
        if (state.focusedMstEdgeIdx !== null) {
          map.fitBounds(poly.getBounds(), { padding: [60, 60] });
        }
      });
      el.mstEdgesList.appendChild(item);
    });

    if (shouldFit && bounds.isValid()) {
      map.fitBounds(bounds, { padding: [46, 46] });
    }

    renderPoiMarkers();
    renderLegendMst();
  }

  function setMode(mode) {
    state.mode = mode;
    const isRoutes = mode === "routes";
    el.tabRoutes.classList.toggle("active", isRoutes);
    el.tabRoutes.setAttribute("aria-selected", String(isRoutes));
    el.tabMst.classList.toggle("active", !isRoutes);
    el.tabMst.setAttribute("aria-selected", String(!isRoutes));

    el.panelRoutes.classList.toggle("hidden", !isRoutes);
    el.panelMst.classList.toggle("hidden", isRoutes);
    el.btnFitRoute.textContent = isRoutes ? "⌖ Enquadrar rota" : "⌖ Enquadrar MST";

    hideBanner();
    if (isRoutes) {
      renderRoutesMode(true);
    } else {
      state.focusedMstEdgeIdx = null;
      renderMstMode(true);
    }
  }

  function fitAllPois() {
    if (!state.pois.length) return;
    const bounds = L.latLngBounds(state.pois.map((p) => [p.node_lat, p.node_lon]));
    map.fitBounds(bounds, { padding: [46, 46] });
  }

  function fitCurrentView() {
    if (state.mode === "routes") {
      const groupBounds = L.latLngBounds();
      Object.values(routePolylines).forEach((p) => groupBounds.extend(p.getBounds()));
      if (groupBounds.isValid()) {
        map.fitBounds(groupBounds, { padding: [46, 46] });
      }
    } else {
      const groupBounds = L.latLngBounds();
      mstPolylines.forEach((p) => groupBounds.extend(p.getBounds()));
      if (groupBounds.isValid()) {
        map.fitBounds(groupBounds, { padding: [46, 46] });
      }
    }
  }

  function renderGraphMeta() {
    if (state.summary && state.summary.graph_stats) {
      const gs = state.summary.graph_stats;
      el.graphMeta.textContent =
        `Grafo OSMnx: ${gs.num_nodes.toLocaleString("pt-BR")} nós · ` +
        `${gs.num_edges.toLocaleString("pt-BR")} arestas · ` +
        `${gs.admissibility_violations} violações A* · ` +
        `SRTM 30 m`;
    } else {
      el.graphMeta.textContent = `${state.pois.length} POIs · Rotas pré-calculadas (OSM + SRTM 30 m)`;
    }
  }

  function bindEvents() {
    el.selectOrigin.addEventListener("change", () => setOrigin(el.selectOrigin.value));
    el.selectDest.addEventListener("change", () => setDestination(el.selectDest.value));

    el.btnSwap.addEventListener("click", () => {
      const tmp = state.originId;
      state.originId = state.destId;
      state.destId = tmp;
      el.selectOrigin.value = state.originId;
      el.selectDest.value = state.destId;
      renderRoutesMode(true);
    });

    el.btnCompareDefault.addEventListener("click", () => {
      state.selectedProfiles = new Set(["cost_flat_a0", "cost_high_a50"]);
      state.focusedProfile = "cost_high_a50";
      renderRoutesMode(false);
    });

    el.btnSelectAll.addEventListener("click", () => {
      state.selectedProfiles = new Set(PROFILE_ORDER);
      renderRoutesMode(false);
    });

    el.tabRoutes.addEventListener("click", () => setMode("routes"));
    el.tabMst.addEventListener("click", () => setMode("mst"));

    el.selectMstProfile.addEventListener("change", () => {
      state.mstProfile = el.selectMstProfile.value;
      state.focusedMstEdgeIdx = null;
      renderMstMode(false);
    });

    el.btnMstReset.addEventListener("click", () => {
      state.focusedMstEdgeIdx = null;
      renderMstMode(true);
    });

    el.btnFitRoute.addEventListener("click", fitCurrentView);
    el.btnFitNatal.addEventListener("click", fitAllPois);
    el.selectBasemap.addEventListener("change", () => setBasemap(el.selectBasemap.value));

    if (el.btnToggleRelief) {
      el.btnToggleRelief.addEventListener("click", () => {
        setReliefVisible(!state.showRelief);
      });
    }

    el.sidebarToggle.addEventListener("click", () => {
      const collapsed = el.sidebar.classList.toggle("collapsed");
      el.sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
      setTimeout(() => map.invalidateSize(), 260);
    });
  }

  async function bootstrap() {
    initMap();
    bindEvents();

    if (window.location.protocol === "file:") {
      showBanner(
        "Você abriu o index.html via file://. Por segurança (CORS), navegadores bloqueiam o fetch() dos JSONs locais. Execute um servidor local (ex.: python -m http.server 8000) ou publique no GitHub Pages."
      );
      return;
    }

    try {
      const [pois, routes, mst, summary] = await Promise.all([
        fetchJsonWithFallback("pois.json", true),
        fetchJsonWithFallback("routes_precomputed.json", true),
        fetchJsonWithFallback("mst_kruskal.json", false),
        fetchJsonWithFallback("experiments_summary.json", false),
      ]);

      state.pois = pois;
      pois.forEach((p) => {
        state.poiById[p.id] = p;
      });
      state.routes = routes;
      state.mst = mst;
      state.summary = summary;

      if (summary && summary.cost_profiles) {
        Object.keys(summary.cost_profiles).forEach((k) => {
          state.profiles[k] = {
            ...(DEFAULT_PROFILES[k] || { short: k, label: k, color: "#2563eb" }),
            ...summary.cost_profiles[k],
          };
        });
      }

      if (!mst) {
        el.tabMst.classList.add("hidden");
      }

      populatePoiSelects();
      populatePresets();
      populateMstSelect();
      renderGraphMeta();
      renderRoutesMode(true);
    } catch (err) {
      console.error(err);
      showBanner(
        `Erro ao carregar os arquivos JSON (${err.message}). Coloque pois.json, routes_precomputed.json, mst_kruskal.json e experiments_summary.json na pasta data/ junto ao index.html.`
      );
    }
  }

  document.addEventListener("DOMContentLoaded", bootstrap);
})();
