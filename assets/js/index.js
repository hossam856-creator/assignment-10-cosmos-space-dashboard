/* COSMOS dashboard interactions and live data. */
(() => {
  "use strict";

  const API = {
    apod: "https://science.nasa.gov/wp-json/wp/v2/apod-basic/",
    launches: "https://ll.thespacedevs.com/2.3.0/launches/upcoming/",
    planets: "https://api.le-systeme-solaire.net/rest/bodies/",
  };
  const PLANET_ORDER = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"];
  const PLANET_COLORS = ["#eab308", "#f97316", "#3b82f6", "#ef4444", "#fb923c", "#facc15", "#06b6d4", "#2563eb"];
  const PLANET_IMAGES = Object.fromEntries(PLANET_ORDER.map((name) => [name, `./assets/images/${name}.png`]));
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const setText = (selector, value) => { const el = $(selector); if (el) el.textContent = value; };
  const escapeHTML = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const numeric = (value) => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
  const number = (value, digits = 2) => numeric(value) ? Number(value).toLocaleString(undefined, { maximumFractionDigits: digits }) : "—";
  const safeURL = (value, fallback = "https://thespacedevs.com/") => {
    try { const url = new URL(value || fallback); return ["http:", "https:"].includes(url.protocol) ? url.href : fallback; }
    catch { return fallback; }
  };
  const sanitizeNASAHtml = (markup = "") => {
    const parsed = new DOMParser().parseFromString(String(markup), "text/html");
    const allowedTags = new Set(["A", "B", "BR", "EM", "I", "LI", "OL", "P", "STRONG", "UL"]);
    const clean = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue || "");
      if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
      const children = [...node.childNodes].map(clean);
      if (!allowedTags.has(node.tagName)) {
        const fragment = document.createDocumentFragment();
        children.forEach((child) => fragment.append(child));
        return fragment;
      }
      const element = document.createElement(node.tagName.toLowerCase());
      children.forEach((child) => element.append(child));
      if (node.tagName === "A") {
        try {
          const link = new URL(node.getAttribute("href") || "", window.location.href);
          if (["http:", "https:"].includes(link.protocol)) {
            element.href = link.href;
            element.target = "_blank";
            element.rel = "noopener noreferrer";
          }
        } catch { /* Ignore malformed links from the API response. */ }
      }
      return element;
    };
    const wrapper = document.createElement("div");
    [...parsed.body.childNodes].map(clean).forEach((node) => wrapper.append(node));
    return wrapper.innerHTML;
  };
  const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  const formatDate = (value, options = { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }) => {
    if (!value) return "Date to be announced";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date to be announced" : new Intl.DateTimeFormat(undefined, options).format(date);
  };
  const request = async (url) => {
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return response.json();
  };
  const statusMessage = (container, message) => {
    if (container) container.innerHTML = `<p class="col-span-full rounded-xl border border-slate-700 bg-slate-800/50 p-6 text-center text-slate-300" role="status">${escapeHTML(message)}</p>`;
  };

  function initNavigation() {
    const sections = $$(".app-section");
    const links = $$(".nav-link[data-section]");
    const sidebar = $("#sidebar");
    const showSection = (name) => {
      sections.forEach((section) => section.classList.toggle("hidden", section.id !== name));
      links.forEach((link) => {
        const active = link.dataset.section === name;
        link.classList.toggle("bg-blue-500/10", active);
        link.classList.toggle("text-blue-400", active);
        link.classList.toggle("text-slate-300", !active);
      });
      if (sidebar && window.innerWidth < 1024) sidebar.classList.remove("sidebar-open");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    links.forEach((link) => link.addEventListener("click", (event) => {
      event.preventDefault();
      showSection(link.dataset.section);
    }));
    $("#sidebar-toggle")?.addEventListener("click", () => sidebar?.classList.toggle("sidebar-open"));
    showSection("today-in-space");
  }

  async function loadApod(date = today()) {
    const image = $("#apod-image");
    const loading = $("#apod-loading");
    const button = $("#load-date-btn");
    if (loading) loading.classList.remove("hidden");
    if (button) button.disabled = true;
    try {
      const url = new URL(API.apod);
      url.searchParams.set("date", date);
      const payload = await request(url);
      const apod = Array.isArray(payload) ? payload[0] : payload;
      if (!apod || apod.code || apod.message) throw new Error(apod?.message || "No image is available for this date.");
      const imageUrl = apod.hdurl || apod.url;
      if (imageUrl && image) {
        image.src = imageUrl;
        image.alt = apod.alt || apod.title || "NASA Astronomy Picture of the Day";
        image.onerror = () => { image.src = apod.url || "./assets/images/placeholder.webp"; };
      }
      setText("#apod-title", apod.title || "Astronomy Picture of the Day");
      const explanation = $("#apod-explanation");
      if (explanation) explanation.innerHTML = sanitizeNASAHtml(apod.explanation || "No description was provided for this image.");
      setText("#apod-copyright", apod.copyright ? `© ${apod.copyright}` : "NASA Astronomy Picture of the Day");
      setText("#apod-date", `Astronomy Picture of the Day · ${formatDate(apod.date || date)}`);
      setText("#apod-date-detail", apod.date || date);
      setText("#apod-date-info", apod.date || date);
      setText("#apod-media-type", apod.media_type === "video" ? "Video" : "Image");
      const input = $("#apod-date-input");
      if (input) {
        input.value = apod.date || date;
        const visibleDate = input.closest("label")?.querySelector("span");
        if (visibleDate) visibleDate.textContent = formatDate(input.value, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
      }
    } catch (error) {
      setText("#apod-title", "Today in Space is unavailable");
      const explanation = $("#apod-explanation");
      const message = /failed to fetch|networkerror|load failed/i.test(error.message)
        ? "NASA could not be reached. Check the internet connection, then try again."
        : `${error.message}. Please try again in a moment.`;
      if (explanation) explanation.textContent = message;
    } finally {
      if (loading) loading.classList.add("hidden");
      if (button) button.disabled = false;
    }
  }

  function initApodControls() {
    const input = $("#apod-date-input");
    if (input) {
      input.max = today();
      input.value = today();
      const visibleDate = input.closest("label")?.querySelector("span");
      if (visibleDate) visibleDate.textContent = formatDate(today(), { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
    }
    $("#load-date-btn")?.addEventListener("click", () => {
      if (!input?.value) return;
      if (input.value > today()) { input.value = today(); return; }
      loadApod(input.value);
    });
    input?.addEventListener("keydown", (event) => { if (event.key === "Enter") $("#load-date-btn")?.click(); });
    $("#today-apod-btn")?.addEventListener("click", () => loadApod(today()));
    const fullResolution = $("#apod-image-container button");
    fullResolution?.addEventListener("click", () => {
      const source = $("#apod-image")?.src;
      if (source) window.open(source, "_blank", "noopener,noreferrer");
    });
  }

  function launchCard(launch) {
    const name = launch.name || launch.mission?.name || "Upcoming mission";
    const agency = launch.launch_service_provider?.name || "Launch provider not listed";
    const rocket = launch.rocket?.configuration?.name || "Rocket details unavailable";
    const location = launch.pad?.location?.name || launch.pad?.name || "Location to be announced";
    const status = launch.status?.abbrev || "TBC";
    const statusColor = /go|success/i.test(status) ? "green" : /tbd|tbc|hold/i.test(status) ? "yellow" : "blue";
    const image = launch.image?.image_url;
    return `<article class="bg-slate-800/50 border border-slate-700 rounded-2xl overflow-hidden hover:border-blue-500/30 transition-all group">
      <div class="relative h-48 bg-slate-900/50 flex items-center justify-center overflow-hidden">${image ? `<img class="w-full h-full object-cover" src="${escapeHTML(image)}" alt="${escapeHTML(name)}" loading="lazy" onerror="this.remove()">` : '<i class="fas fa-rocket text-5xl text-slate-700"></i>'}<span class="absolute top-3 right-3 px-3 py-1 bg-${statusColor}-500/90 text-white rounded-full text-xs font-semibold">${escapeHTML(status)}</span></div>
      <div class="p-5"><div class="mb-3"><h4 class="font-bold text-lg mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors">${escapeHTML(name)}</h4><p class="text-sm text-slate-400 flex items-center gap-2"><i class="fas fa-building text-xs"></i>${escapeHTML(agency)}</p></div>
      <div class="space-y-2 mb-4"><p class="flex items-center gap-2 text-sm"><i class="fas fa-calendar text-slate-500 w-4"></i><span class="text-slate-300">${escapeHTML(formatDate(launch.net))}</span></p><p class="flex items-center gap-2 text-sm"><i class="fas fa-clock text-slate-500 w-4"></i><span class="text-slate-300">${launch.net ? `${escapeHTML(formatDate(launch.net, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }))} UTC` : "Time to be announced"}</span></p><p class="flex items-center gap-2 text-sm"><i class="fas fa-rocket text-slate-500 w-4"></i><span class="text-slate-300">${escapeHTML(rocket)}</span></p><p class="flex items-center gap-2 text-sm"><i class="fas fa-map-marker-alt text-slate-500 w-4"></i><span class="text-slate-300 line-clamp-1">${escapeHTML(location)}</span></p></div>
      <div class="flex items-center gap-2 pt-4 border-t border-slate-700"><a class="flex-1 px-4 py-2 bg-slate-700 rounded-lg hover:bg-slate-600 transition-colors text-sm font-semibold text-center" href="${escapeHTML(safeURL(launch.url))}" target="_blank" rel="noopener noreferrer">Mission details</a><button type="button" class="favorite-button px-3 py-2 bg-slate-700 rounded-lg hover:bg-slate-600 transition-colors" data-favorite="launch:${escapeHTML(launch.id || name)}" aria-label="Save launch"><i class="far fa-heart"></i></button></div></div></article>`;
  }

  async function loadLaunches() {
    const grid = $("#launches-grid");
    const featured = $("#featured-launch");
    try {
      const url = new URL(API.launches);
      url.searchParams.set("limit", "10");
      url.searchParams.set("mode", "list");
      const data = await request(url);
      const launches = (data.results || []).filter((launch) => launch.net && new Date(launch.net) >= new Date(Date.now() - 86400000));
      setText("#launches-count", `${launches.length} Launches`);
      setText("#launches-count-mobile", String(launches.length));
      if (!launches.length) {
        statusMessage(grid, "No upcoming launches are listed right now.");
        if (featured) featured.innerHTML = "";
        return;
      }
      if (featured) {
        const next = launches[0];
        featured.innerHTML = `<article class="relative bg-slate-800/30 border border-slate-700 rounded-3xl overflow-hidden"><div class="grid grid-cols-1 lg:grid-cols-2 gap-6 p-6 md:p-8"><div><span class="inline-flex px-4 py-1.5 bg-blue-500/20 text-blue-400 rounded-full text-sm font-semibold mb-4"><i class="fas fa-star mr-2"></i>Next Launch</span><h3 class="text-2xl md:text-3xl font-bold mb-3">${escapeHTML(next.name || next.mission?.name || "Upcoming mission")}</h3><p class="text-slate-400 mb-5">${escapeHTML(next.launch_service_provider?.name || "Launch provider to be announced")} · ${escapeHTML(next.rocket?.configuration?.name || "Rocket to be announced")}</p><div class="grid sm:grid-cols-2 gap-3 mb-5"><div class="bg-slate-900/50 rounded-xl p-4"><p class="text-xs text-slate-400 mb-1">Launch Date</p><p class="font-semibold">${escapeHTML(formatDate(next.net))}</p></div><div class="bg-slate-900/50 rounded-xl p-4"><p class="text-xs text-slate-400 mb-1">Launch Time</p><p class="font-semibold">${next.net ? `${escapeHTML(formatDate(next.net, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }))} UTC` : "TBD"}</p></div><div class="bg-slate-900/50 rounded-xl p-4 sm:col-span-2"><p class="text-xs text-slate-400 mb-1">Location</p><p class="font-semibold">${escapeHTML(next.pad?.location?.name || "To be announced")}</p></div></div><p class="text-slate-300 leading-relaxed">${escapeHTML(next.mission?.description || "Mission details will be shared by the launch provider.")}</p><a class="inline-flex mt-5 px-5 py-3 bg-blue-500 rounded-xl hover:bg-blue-600 font-semibold" href="${escapeHTML(safeURL(next.url))}" target="_blank" rel="noopener noreferrer">View Full Details</a></div><div class="relative min-h-64 lg:min-h-full rounded-2xl overflow-hidden bg-slate-900/50 flex items-center justify-center">${next.image?.image_url ? `<img class="absolute inset-0 w-full h-full object-cover" src="${escapeHTML(safeURL(next.image.image_url))}" alt="${escapeHTML(next.name || "Launch vehicle")}" onerror="this.remove()">` : '<i class="fas fa-rocket text-8xl text-slate-700"></i>'}</div></div></article>`;
      }
      if (grid) grid.innerHTML = launches.map(launchCard).join("");
    } catch (error) {
      setText("#launches-count", "Launches unavailable");
      setText("#launches-count-mobile", "—");
      statusMessage(grid, `Upcoming launches could not be loaded. ${error.message}`);
    }
  }

  function planetDistance(planet) { return numeric(planet.semimajorAxis) ? Number(planet.semimajorAxis) : null; }
  function massInKg(planet) {
    const mass = planet.mass;
    if (!mass || !Number.isFinite(Number(mass.massValue))) return null;
    return Number(mass.massValue) * (10 ** Number(mass.massExponent || 0));
  }
  function planetMassInEarths(planet) { const mass = massInKg(planet); return mass ? mass / 5.9722e24 : null; }
  function planetDescription(planet) {
    return `${planet.englishName} is a ${String(planet.bodyType || "planet").toLowerCase()} orbiting the Sun. Its average distance from the Sun is ${number(planetDistance(planet) / 149597870.7, 2)} AU.`;
  }
  function renderPlanetDetail(planet) {
    const name = planet.englishName;
    const axisKm = planetDistance(planet);
    const au = numeric(axisKm) ? axisKm / 149597870.7 : null;
    const radius = numeric(planet.meanRadius) ? Number(planet.meanRadius) : null;
    const massKg = massInKg(planet);
    const orbitalDays = numeric(planet.sideralOrbit) ? Number(planet.sideralOrbit) : null;
    const rotation = numeric(planet.sideralRotation) ? Number(planet.sideralRotation) : null;
    const moons = Array.isArray(planet.moons) ? planet.moons.length : 0;
    const image = PLANET_IMAGES[planet.id];
    setText("#planet-detail-name", name);
    setText("#planet-detail-description", planetDescription(planet));
    const detailImage = $("#planet-detail-image");
    if (detailImage) { detailImage.src = image; detailImage.alt = `${name} illustration`; }
    setText("#planet-distance", numeric(au) ? `${number(au, 3)} AU · ${number(axisKm / 1000, 1)}M km` : "—");
    setText("#planet-radius", numeric(radius) ? `${number(radius, 0)} km` : "—");
    setText("#planet-mass", massKg ? `${number(massKg / 1e24, 3)} × 10²⁴ kg` : "—");
    setText("#planet-density", numeric(planet.density) ? `${number(planet.density, 2)} g/cm³` : "—");
    setText("#planet-orbital-period", numeric(orbitalDays) ? `${number(orbitalDays, 2)} days` : "—");
    setText("#planet-rotation", numeric(rotation) ? `${number(Math.abs(rotation), 2)} hours` : "—");
    setText("#planet-moons", String(moons));
    setText("#planet-gravity", numeric(planet.gravity) ? `${number(planet.gravity, 2)} m/s²` : "—");
    setText("#planet-discoverer", planet.discoveredBy || "Known since antiquity");
    setText("#planet-discovery-date", planet.discoveryDate || "Ancient");
    setText("#planet-body-type", planet.bodyType || "Planet");
    setText("#planet-volume", planet.vol ? `${number(Number(planet.vol.volValue) * (10 ** Number(planet.vol.volExponent || 0)) / 1e9, 2)} billion km³` : "—");
    setText("#planet-perihelion", numeric(planet.perihelion) ? `${number(planet.perihelion / 1000, 1)}M km` : "—");
    setText("#planet-aphelion", numeric(planet.aphelion) ? `${number(planet.aphelion / 1000, 1)}M km` : "—");
    setText("#planet-eccentricity", number(planet.eccentricity, 5));
    setText("#planet-inclination", numeric(planet.inclination) ? `${number(planet.inclination, 3)}°` : "—");
    setText("#planet-axial-tilt", numeric(planet.axialTilt) ? `${number(planet.axialTilt, 2)}°` : "—");
    setText("#planet-temp", numeric(planet.avgTemp) ? `${number(Number(planet.avgTemp) - 273.15, 1)}°C` : "—");
    setText("#planet-escape", numeric(planet.escape) ? `${number(planet.escape, 2)} km/s` : "—");
    const facts = $("#planet-facts");
    if (facts) facts.innerHTML = [
      `Average distance: ${number(au, 3)} AU from the Sun`,
      `${moons} known moon${moons === 1 ? "" : "s"}`,
      `Orbital period: ${numeric(orbitalDays) ? `${number(orbitalDays, 2)} Earth days` : "not listed"}`,
    ].map((fact) => `<li class="flex items-start"><i class="fas fa-check text-green-400 mt-1 mr-2"></i><span class="text-slate-300">${escapeHTML(fact)}</span></li>`).join("");
    $$(".planet-card").forEach((card) => card.classList.toggle("ring-2", card.dataset.planetId === planet.id));
  }

  function updatePlanetCards(planets) {
    planets.forEach((planet) => {
      const card = $(`.planet-card[data-planet-id="${planet.id}"]`);
      if (!card) return;
      const axisKm = planetDistance(planet);
      const au = numeric(axisKm) ? axisKm / 149597870.7 : null;
      const distance = $("p", card);
      if (distance) distance.textContent = numeric(au) ? `${number(au, 2)} AU` : "—";
    });
  }

  function renderComparison(planets) {
    const tbody = $("#planet-comparison-tbody");
    if (!tbody) return;
    tbody.innerHTML = planets.map((planet) => {
      const axisKm = planetDistance(planet);
      const au = numeric(axisKm) ? axisKm / 149597870.7 : null;
      const diameter = numeric(planet.meanRadius) ? Number(planet.meanRadius) * 2 : null;
      const mass = planetMassInEarths(planet);
      const orbit = numeric(planet.sideralOrbit) ? Number(planet.sideralOrbit) : null;
      const moons = Array.isArray(planet.moons) ? planet.moons.length : 0;
      const color = PLANET_COLORS[PLANET_ORDER.indexOf(planet.id)] || "#64748b";
      return `<tr class="hover:bg-slate-800/30 transition-colors"><td class="px-4 md:px-6 py-3 md:py-4 sticky left-0 bg-slate-800 z-10"><div class="flex items-center space-x-2 md:space-x-3"><span class="w-6 h-6 md:w-8 md:h-8 rounded-full" style="background-color:${color}"></span><span class="font-semibold whitespace-nowrap">${escapeHTML(planet.englishName)}</span></div></td><td class="px-4 md:px-6 py-3 text-slate-300">${number(au, 3)}</td><td class="px-4 md:px-6 py-3 text-slate-300">${number(diameter, 0)}</td><td class="px-4 md:px-6 py-3 text-slate-300">${number(mass, 4)}</td><td class="px-4 md:px-6 py-3 text-slate-300">${numeric(orbit) ? `${number(orbit, 2)} days` : "—"}</td><td class="px-4 md:px-6 py-3 text-slate-300">${moons}</td><td class="px-4 md:px-6 py-3 text-slate-300">${escapeHTML(planet.bodyType || "Planet")}</td></tr>`;
    }).join("");
  }

  async function loadPlanets() {
    try {
      const url = new URL(API.planets);
      url.searchParams.set("filter[]", "isPlanet,true");
      url.searchParams.set("order", "semimajorAxis,asc");
      const data = await request(url);
      const byId = new Map((data.bodies || []).filter((body) => body.isPlanet).map((body) => [body.id, body]));
      const planets = PLANET_ORDER.map((id) => byId.get(id)).filter(Boolean);
      if (!planets.length) throw new Error("Planet information is unavailable.");
      updatePlanetCards(planets);
      renderComparison(planets);
      renderPlanetDetail(byId.get("earth") || planets[0]);
      $$(".planet-card").forEach((card) => {
        card.addEventListener("click", () => {
          const planet = byId.get(card.dataset.planetId);
          if (planet) renderPlanetDetail(planet);
        });
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); card.click(); } });
      });
    } catch (error) {
      setText("#planet-detail-description", `Planet information could not be loaded. ${error.message}`);
    }
  }

  function initFavorites() {
    const read = () => { try { return JSON.parse(localStorage.getItem("cosmos-favorites") || "[]"); } catch { return []; } };
    const saved = new Set(read());
    const paint = (button) => {
      const active = saved.has(button.dataset.favorite);
      const icon = $("i", button);
      if (icon) { icon.classList.toggle("fas", active); icon.classList.toggle("far", !active); }
      button.classList.toggle("text-pink-400", active);
      button.setAttribute("aria-pressed", String(active));
    };
    const bind = (button) => {
      if (!button.dataset.favorite) return;
      paint(button);
      button.addEventListener("click", () => {
        const key = button.dataset.favorite;
        if (saved.has(key)) saved.delete(key); else saved.add(key);
        try { localStorage.setItem("cosmos-favorites", JSON.stringify([...saved])); } catch { /* Storage can be unavailable in private browsing. */ }
        paint(button);
      });
    };
    $$('[data-favorite]').forEach(bind);
    new MutationObserver((records) => records.forEach((record) => record.addedNodes.forEach((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.matches?.("[data-favorite]")) bind(node);
      $$('[data-favorite]', node).forEach(bind);
    }))).observe($("#launches-grid"), { childList: true, subtree: true });
    $$("#featured-launch .icons button").forEach((button, index) => {
      button.dataset.favorite = `featured-launch:${index}`;
      bind(button);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initNavigation();
    initApodControls();
    initFavorites();
    loadApod();
    loadLaunches();
    loadPlanets();
  });
})();
