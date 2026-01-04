/* ---------------------------------------------------------
   year-wheel.js  (drop-in final — labels removed)
   - season emoji markers retained on outer edge
   - all curved/arced text removed (no season name labels)
   - deterministic season ordering derived from day indices
   - robust date-to-day lookup and season-year normalization
   - original year ring thickness restored
   - defensive event wiring (no duplicate listeners)
--------------------------------------------------------- */

/* ---------------------------------------------------------
   GLOBAL STATE
--------------------------------------------------------- */
window.SELECTED_SEASON_NAME = window.SELECTED_SEASON_NAME || null;
window.SELECTED_DAY_INDEX = window.SELECTED_DAY_INDEX || null;
window.YEAR_WHEEL_INITIALIZED = window.YEAR_WHEEL_INITIALIZED || false;

/* ---------------------------------------------------------
   SEASON MAP (example years; will be normalized to match days)
--------------------------------------------------------- */
const seasons = [
  { name: "Winter Solstice → Imbolc", start: "2025-12-22", end: "2026-02-01", href: "wheels/wheel.html?pointer=winter-solstice", pointer: "winter-solstice", color: "#1a2740" },
  { name: "Imbolc → Spring Equinox", start: "2026-02-02", end: "2026-03-20", href: "wheels/wheel.html?pointer=imbolc", pointer: "imbolc", color: "#2a2f1f" },
  { name: "Spring Equinox → Beltane", start: "2026-03-21", end: "2026-04-30", href: "wheels/wheel.html?pointer=spring-equinox", pointer: "spring-equinox", color: "#1f3a2e" },
  { name: "Beltane → Summer Solstice", start: "2026-05-01", end: "2026-06-20", href: "wheels/wheel.html?pointer=beltane", pointer: "beltane", color: "#3a2f1f" },
  { name: "Summer Solstice → Lughnasadh", start: "2026-06-21", end: "2026-07-31", href: "wheels/wheel.html?pointer=summer-solstice", pointer: "summer-solstice", color: "#402a1a" },
  { name: "Lughnasadh → Autumn Equinox", start: "2026-08-01", end: "2026-09-21", href: "wheels/wheel.html?pointer=lughnasadh", pointer: "lughnasadh", color: "#3f1f0f" },
  { name: "Autumn Equinox → Samhain", start: "2026-09-22", end: "2026-10-31", href: "wheels/wheel.html?pointer=autumn-equinox", pointer: "autumn-equinox", color: "#2f1f3a" },
  { name: "Samhain → Winter Solstice", start: "2026-11-01", end: "2026-12-20", href: "wheels/wheel.html?pointer=samhain", pointer: "samhain", color: "#1f1f2f" }
];

/* ---------------------------------------------------------
   Illumination calculation (simple mapping)
--------------------------------------------------------- */
function estimateIllumination(phaseName) {
  switch (phaseName) {
    case "NEW_MOON": return 0.0;
    case "WAXING_CRESCENT": return 0.25;
    case "FIRST_QUARTER": return 0.5;
    case "WAXING_GIBBOUS": return 0.75;
    case "FULL_MOON": return 1.0;
    case "WANING_GIBBOUS": return 0.75;
    case "LAST_QUARTER": return 0.5;
    case "WANING_CRESCENT": return 0.25;
    default: return 0.0;
  }
}

/* ---------------------------------------------------------
   Load year days (astronomy JSON)
   - expects data/warsaw_astronomy_251221_261221.json (or similar)
--------------------------------------------------------- */
async function loadYearDays() {
  const res = await fetch("data/warsaw_astronomy_251221_261221.json");
  const raw = await res.json();
  const filtered = raw.filter(d => d.date >= "2025-12-22" && d.date <= "2026-12-20");
  return filtered.map((d, idx) => {
    const phaseName = d.moon_phase || "";
    const illum = estimateIllumination(phaseName);
    return {
      seasonDay: idx + 1,
      date: d.date,
      sunrise: d.sunrise,
      sunset: d.sunset,
      dayLength: d.day_length,
      moonrise: d.moonrise,
      moonset: d.moonset,
      moonPhase: phaseName,
      illumination: Math.round(illum * 100),
      moon_phase: illum,
      significant: d.significant || []
    };
  });
}

/* ---------------------------------------------------------
   Date helpers and robust lookup
--------------------------------------------------------- */
function parseISODateLocal(s) {
  if (!s) return null;
  const parts = s.split("-");
  if (parts.length !== 3) return null;
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}
function pad2(n) { return String(n).padStart(2, "0"); }

/**
 * Normalize season years so start/end fall within the days range.
 * This mutates the seasons array to use ISO strings aligned to days.
 */
function normalizeSeasonYears(seasonsArr, days) {
  if (!days || days.length === 0) return;
  const firstDay = parseISODateLocal(days[0].date);
  const lastDay = parseISODateLocal(days[days.length - 1].date);
  if (!firstDay || !lastDay) return;

  seasonsArr.forEach(s => {
    let start = parseISODateLocal(s.start);
    let end = parseISODateLocal(s.end);
    if (!start || !end) return;

    for (let attempt = 0; attempt < 3; attempt++) {
      if (start.getTime() < firstDay.getTime()) start.setFullYear(start.getFullYear() + 1);
      if (end.getTime() < firstDay.getTime()) end.setFullYear(end.getFullYear() + 1);
      if (start.getTime() > lastDay.getTime()) start.setFullYear(start.getFullYear() - 1);
      if (end.getTime() > lastDay.getTime()) end.setFullYear(end.getFullYear() - 1);
    }

    s.start = `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`;
    s.end = `${end.getFullYear()}-${pad2(end.getMonth() + 1)}-${pad2(end.getDate())}`;
  });
}

/**
 * Find the day index for a season date string.
 * - tries exact match
 * - if not found, finds first day >= target date
 * - returns null if not resolvable
 */
function findDayIndexForDateOrNext(days, targetDateStr) {
  if (!targetDateStr) return null;
  const exact = days.findIndex(d => d.date === targetDateStr);
  if (exact >= 0) return exact;

  const target = parseISODateLocal(targetDateStr);
  if (!target) return null;

  for (let i = 0; i < days.length; i++) {
    const d = parseISODateLocal(days[i].date);
    if (!d) continue;
    if (d.getTime() >= target.getTime()) return i;
  }
  return days.length - 1;
}

/* ---------------------------------------------------------
   Build deterministic ordered seasons from day indices
   - returns array of season objects with startIdx and endIdx
--------------------------------------------------------- */
function buildSeasonsOrderedByIndex(seasonsArr, days) {
  const mapped = [];
  const totalDays = days.length;

  for (let i = 0; i < seasonsArr.length; i++) {
    const s = Object.assign({}, seasonsArr[i]);
    const startIdx = findDayIndexForDateOrNext(days, s.start);
    const endIdx = findDayIndexForDateOrNext(days, s.end);

    if (startIdx == null || endIdx == null) {
      console.warn("Could not map season to days", s.name, s.start, s.end);
      continue;
    }

    const adjustedEndIdx = (endIdx < startIdx) ? endIdx + totalDays : endIdx;

    mapped.push({
      season: s,
      startIdx,
      endIdx,
      adjustedEndIdx
    });
  }

  mapped.sort((a, b) => a.startIdx - b.startIdx);

  return mapped.map(m => ({
    name: m.season.name,
    pointer: m.season.pointer,
    href: m.season.href,
    color: m.season.color,
    start: m.season.start,
    end: m.season.end,
    startIdx: m.startIdx,
    endIdx: m.endIdx
  }));
}

/* ---------------------------------------------------------
   Season lookup (by date string)
--------------------------------------------------------- */
function findSeasonIndex(dateStr) {
  for (let i = 0; i < seasons.length; i++) {
    if (dateStr >= seasons[i].start && dateStr <= seasons[i].end) return i;
  }
  return -1;
}

/* ---------------------------------------------------------
   Open seasonal wheel inline (inner rings)
--------------------------------------------------------- */
function openSeasonInline(pointer) {
  const svg = document.getElementById("calendarSvg");
  if (!svg) return;

  const groups = [
    "periodShading",
    "seasonalHalo",
    "sunArcs",
    "moonArcs",
    "moonGlyphs",
    "moonriseMoonsetDots",
    "markers"
  ];

  groups.forEach(id => {
    const g = document.getElementById(id);
    if (g) while (g.firstChild) g.removeChild(g.firstChild);
  });

  const season = seasons.find(s => s.pointer === pointer);
  window.SELECTED_SEASON_NAME = season ? season.name : null;
  window.SELECTED_DAY_INDEX = null;

  renderWheelForPointer(pointer);
  drawYearWheel();
}

/* ---------------------------------------------------------
   Main: draw the full-year wheel (no season text labels)
--------------------------------------------------------- */
async function drawYearWheel() {
  const canvas = document.getElementById("yearWheelCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  canvas.width = canvas.offsetWidth;
  canvas.height = canvas.offsetHeight;

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;

  const outerRadius = canvas.width * 0.45;
  const innerRadius = canvas.width * 0.30; // original thickness

  window.YEAR_INNER_RADIUS = innerRadius;

  const days = await loadYearDays();

  normalizeSeasonYears(seasons, days);

  const seasonsOrdered = buildSeasonsOrderedByIndex(seasons, days);

  const totalDays = days.length;
  const angleStep = (2 * Math.PI) / totalDays;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // draw season arcs and emoji glyphs (no text labels)
  seasonsOrdered.forEach(season => {
    const startIdx = season.startIdx;
    const endIdx = season.endIdx;

    if (startIdx == null || endIdx == null) {
      console.warn("Season index missing for", season.name);
      return;
    }

    console.info("DRAW SEASON", season.name,
      "startIdx", startIdx, "startDate", days[startIdx] && days[startIdx].date,
      "endIdx", endIdx, "endDate", days[endIdx] && days[endIdx].date);

    const startAngle = startIdx * angleStep - Math.PI / 2;
    const endAngle = (endIdx + 1) * angleStep - Math.PI / 2;

    const isSelected = (season.name === window.SELECTED_SEASON_NAME);

    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, startAngle, endAngle);
    ctx.arc(cx, cy, innerRadius, endAngle, startAngle, true);
    ctx.closePath();

    ctx.fillStyle = isSelected ? season.color + "ff" : season.color + "33";
    ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // draw only the emoji glyph on the outer edge
    const glyphMap = {
      "Winter Solstice → Imbolc": "🕯️",
      "Imbolc → Spring Equinox": "🌱",
      "Spring Equinox → Beltane": "🔥",
      "Beltane → Summer Solstice": "☀️",
      "Summer Solstice → Lughnasadh": "🌾",
      "Lughnasadh → Autumn Equinox": "🍂",
      "Autumn Equinox → Samhain": "🎃",
      "Samhain → Winter Solstice": "❄️"
    };

    const glyph = glyphMap[season.name];
    if (glyph && endIdx != null) {
      const glyphAngle = (endIdx + 0.5) * angleStep - Math.PI / 2;
      const glyphRadius = outerRadius + (canvas.width * 0.02);
      const gx = cx + Math.cos(glyphAngle) * glyphRadius;
      const gy = cy + Math.sin(glyphAngle) * glyphRadius;

      ctx.font = "20px system-ui, -apple-system, 'Segoe UI', Roboto";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillText(glyph, gx, gy);
    }
  });

  // draw day bricks (thin slices) on top of season arcs
  days.forEach((d, idx) => {
    const angle = idx * angleStep - Math.PI / 2;
    const nextAngle = angle + angleStep * 0.92;

    const seasonIndex = findSeasonIndex(d.date);
    const baseColor = seasonIndex >= 0 ? seasons[seasonIndex].color : "#444";

    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, angle, nextAngle);
    ctx.arc(cx, cy, innerRadius, nextAngle, angle, true);
    ctx.closePath();
    ctx.fillStyle = baseColor + "aa";
    ctx.fill();
  });

  // canvas interaction: click to open season inline
  const boundFlag = "_yearWheelClickBound_final_no_text";
  if (!canvas[boundFlag]) {
    canvas[boundFlag] = true;
    canvas.addEventListener("click", (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left - cx;
      const y = e.clientY - rect.top - cy;
      const r = Math.sqrt(x * x + y * y);

      if (r < innerRadius || r > outerRadius) return;

      let angle = Math.atan2(y, x) + Math.PI / 2;
      if (angle < 0) angle += 2 * Math.PI;

      const dayIndex = Math.floor(angle / angleStep);
      const day = days[dayIndex];
      const sIdx = findSeasonIndex(day.date);
      if (sIdx >= 0) {
        const pointer = seasons[sIdx].pointer;
        openSeasonInline(pointer);
      }
    });
  }

  loadTodayCenter(days);

  if (!window.YEAR_WHEEL_INITIALIZED) {
    window.YEAR_WHEEL_INITIALIZED = true;

    const todayISO = new Date().toISOString().slice(0, 10);
    const today = days.find(d => d.date === todayISO);
    if (today) {
      const sIdx = findSeasonIndex(today.date);
      if (sIdx >= 0) {
        const pointer = seasons[sIdx].pointer;
        window.SELECTED_SEASON_NAME = seasons[sIdx].name;
        openSeasonInline(pointer);
      }
    }
  }
}

/* ---------------------------------------------------------
   Center panel helpers
--------------------------------------------------------- */
function getMoonPhaseEmoji(phaseName) {
  const map = {
    "NEW_MOON": "🌑",
    "WAXING_CRESCENT": "🌒",
    "FIRST_QUARTER": "🌓",
    "WAXING_GIBBOUS": "🌔",
    "FULL_MOON": "🌕",
    "WANING_GIBBOUS": "🌖",
    "LAST_QUARTER": "🌗",
    "WANING_CRESCENT": "🌘"
  };
  return map[phaseName] || "–";
}

function loadTodayCenter(days) {
  const todayISO = new Date().toISOString().slice(0, 10);
  const entry = days.find(d => d.date === todayISO);
  if (!entry) return;

  const dateEl = document.getElementById("centerDate");
  const srEl = document.getElementById("centerSunrise");
  const ssEl = document.getElementById("centerSunset");
  const dlEl = document.getElementById("centerDayLength");
  const mrEl = document.getElementById("centerMoonrise");
  const msEl = document.getElementById("centerMoonset");
  const mpEl = document.getElementById("centerMoonPhase");
  const ilEl = document.getElementById("centerIllum");
  const titleEl = document.querySelector(".center-title");

  if (dateEl) dateEl.textContent = entry.date;
  if (srEl) srEl.textContent = "Sunrise: " + (entry.sunrise || "–");
  if (ssEl) ssEl.textContent = "Sunset: " + (entry.sunset || "–");
  if (dlEl) dlEl.textContent = "Day length: " + (entry.dayLength || "–");
  if (mrEl) mrEl.textContent = "Moonrise: " + (entry.moonrise || "–");
  if (msEl) msEl.textContent = "Moonset: " + (entry.moonset || "–");
  if (mpEl) mpEl.textContent = "Moon phase: " + getMoonPhaseEmoji(entry.moonPhase);
  if (ilEl) ilEl.textContent = "Illumination: " + entry.illumination + "%";

  if (titleEl) {
    const seasonName = window.SELECTED_SEASON_NAME || "–";
    titleEl.innerHTML = `
      <div class="season-title">${seasonName}</div>
      <div class="season-divider">──────────────</div>
      <div class="day-title">Day ${entry.seasonDay} of ${days.length}</div>
    `;
  }
}

/* ---------------------------------------------------------
   Initialize
--------------------------------------------------------- */
drawYearWheel();
