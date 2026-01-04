// wheel-engine.js
// Unified seasonal wheel engine, nested inside year wheel

// ---------------------------------------------------------
// Utility: describeArc for SVG paths
// ---------------------------------------------------------
function polarToCartesian(radius, angleInRadians) {
  return {
    x: radius * Math.cos(angleInRadians),
    y: radius * Math.sin(angleInRadians)
  };
}

function describeArc(innerRadius, outerRadius, startAngle, endAngle) {
  const startOuter = polarToCartesian(outerRadius, endAngle);
  const endOuter = polarToCartesian(outerRadius, startAngle);
  const startInner = polarToCartesian(innerRadius, startAngle);
  const endInner = polarToCartesian(innerRadius, endAngle);

  const largeArcFlag = endAngle - startAngle <= Math.PI ? "0" : "1";

  return [
    "M", startOuter.x, startOuter.y,
    "A", outerRadius, outerRadius, 0, largeArcFlag, 0, endOuter.x, endOuter.y,
    "L", startInner.x, startInner.y,
    "A", innerRadius, innerRadius, 0, largeArcFlag, 1, endInner.x, endInner.y,
    "Z"
  ].join(" ");
}

// ---------------------------------------------------------
// DOM references
// ---------------------------------------------------------
const svg = document.getElementById("calendarSvg");
const periodShadingGroup = document.getElementById("periodShading");
const seasonalHaloGroup = document.getElementById("seasonalHalo");
const sunArcsGroup = document.getElementById("sunArcs");
const moonArcsGroup = document.getElementById("moonArcs");
const moonGlyphsGroup = document.getElementById("moonGlyphs");
const moonriseMoonsetDotsGroup = document.getElementById("moonriseMoonsetDots");
const markersGroup = document.getElementById("markers");
const tooltipEl = document.getElementById("tooltip");

// ---------------------------------------------------------
// Global state for seasonal wheel
// ---------------------------------------------------------
window.CURRENT_POINTER = window.CURRENT_POINTER || null;
window.SELECTED_DAY_INDEX = window.SELECTED_DAY_INDEX || null;

// ---------------------------------------------------------
// Geometry: nested inside year wheel
// ---------------------------------------------------------
// Read the year wheel’s inner radius (fallback if standalone)
const YEAR_INNER = window.YEAR_INNER_RADIUS || 135;

// Radial spacing
const GAP = 1;                 // gap between year ring and halo
const HALO_THICKNESS = 3;      // thickness of halo ring
const NIGHT_THICKNESS = 20;    // thickness of night bricks (outer ring)
const DAY_THICKNESS = 20;      // thickness of day bricks (inner ring)
const RING_SPACING = 1;        // spacing between rings

// ---------------------------------------------------------
// Compute radii from OUTSIDE inward
// ---------------------------------------------------------

// 1. Halo (outermost seasonal element)
const haloOuterRadius = YEAR_INNER - GAP;
const haloInnerRadius = haloOuterRadius - HALO_THICKNESS;

// 2. NIGHT RING (OUTER ring)
const nightOuterRadius = haloInnerRadius - RING_SPACING;
const nightInnerRadius = nightOuterRadius - NIGHT_THICKNESS;

// 3. DAY RING (INNER ring)
const dayOuterRadius = nightInnerRadius - RING_SPACING;
const dayInnerRadius = dayOuterRadius - DAY_THICKNESS;

// 4. Moon glyphs sit in the middle of the night ring
const moonGlyphRadius = (nightInnerRadius + nightOuterRadius) / 2;

// 5. Markers just outside night ring
const markerRadius = nightOuterRadius + 2;

// 6. Shading band behind halo
const shadingOuterRadius = haloOuterRadius + 4;
const shadingInnerRadius = haloInnerRadius - 4;

// ---------------------------------------------------------
// Moon phase emoji
// ---------------------------------------------------------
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

// ---------------------------------------------------------
// Tooltip helpers
// ---------------------------------------------------------
function showTooltip(x, y, html) {
  if (!tooltipEl) return;
  tooltipEl.innerHTML = html;
  tooltipEl.style.display = "block";
  tooltipEl.style.left = x + 12 + "px";
  tooltipEl.style.top = y + 12 + "px";
}

function hideTooltip() {
  if (!tooltipEl) return;
  tooltipEl.style.display = "none";
}

// ---------------------------------------------------------
// Unified center panel renderer (uses year wheel panel)
// ---------------------------------------------------------
function renderCenterPanel(d, totalDays) {
  if (!d) return;

  const emoji = getMoonPhaseEmoji(d.moonPhase);

  const dateEl = document.getElementById("centerDate");
  const srEl = document.getElementById("centerSunrise");
  const ssEl = document.getElementById("centerSunset");
  const dlEl = document.getElementById("centerDayLength");
  const mrEl = document.getElementById("centerMoonrise");
  const msEl = document.getElementById("centerMoonset");
  const mpEl = document.getElementById("centerMoonPhase");
  const ilEl = document.getElementById("centerIllum");
  const titleEl = document.querySelector(".center-title");

  const seasonName = window.SELECTED_SEASON_NAME || "–";

  if (dateEl) dateEl.textContent = d.date || "–";
  if (srEl) srEl.textContent = "Sunrise: " + (d.sunrise || "–");
  if (ssEl) ssEl.textContent = "Sunset: " + (d.sunset || "–");
  if (dlEl) dlEl.textContent = "Day length: " + (d.dayLength || "–");
  if (mrEl) mrEl.textContent = "Moonrise: " + (d.moonrise || "–");
  if (msEl) msEl.textContent = "Moonset: " + (d.moonset || "–");
  if (mpEl) mpEl.textContent = "Moon phase: " + emoji;
  if (ilEl) ilEl.textContent = "Illumination: " + (d.illumination != null ? d.illumination + "%" : "–");
 titleEl.innerHTML = `
  <div class="season-title">${seasonName}</div>
  <div class="day-title">Day ${d.seasonDay} of ${totalDays}</div>`
  ;

}

// ---------------------------------------------------------
// Illumination tint (optional, can be used to tint CSS vars)
// ---------------------------------------------------------
function applyIlluminationTint(todayDay) {
  if (!todayDay) return;
  const illum = todayDay.illumination != null ? todayDay.illumination / 100 : 0;
  const strength = 0.15 + 0.35 * illum;
  document.documentElement.style.setProperty("--wheel-tint-strength", strength.toString());
}

// ---------------------------------------------------------
// Period color helpers
// ---------------------------------------------------------
function getSeasonBaseColor(name) {
  const map = {
    "Winter Solstice → Imbolc": "#1a2740",
    "Imbolc → Spring Equinox": "#2a2f1f",
    "Spring Equinox → Beltane": "#1f3a2e",
    "Beltane → Summer Solstice": "#3a2f1f",
    "Summer Solstice → Lughnasadh": "#402a1a",
    "Lughnasadh → Autumn Equinox": "#3f1f0f",
    "Autumn Equinox → Samhain": "#2f1f3a",
    "Samhain → Winter Solstice": "#1f1f2f"
  };
  return map[name] || "#333333";
}

function getSeasonHaloColor(name) {
  const map = {
    "Winter Solstice → Imbolc": "#7fb3ff",
    "Imbolc → Spring Equinox": "#c0e08a",
    "Spring Equinox → Beltane": "#8fe0b0",
    "Beltane → Summer Solstice": "#ffd27f",
    "Summer Solstice → Lughnasadh": "#ffb36b",
    "Lughnasadh → Autumn Equinox": "#ff9966",
    "Autumn Equinox → Samhain": "#c28fff",
    "Samhain → Winter Solstice": "#8890ff"
  };
  return map[name] || "#ffffff";
}

// ---------------------------------------------------------
// Main renderer: renderWheelForPointer(pointer)
// ---------------------------------------------------------
async function renderWheelForPointer(pointer) {
  if (!svg) return;

  window.CURRENT_POINTER = pointer;

  [periodShadingGroup, seasonalHaloGroup, sunArcsGroup, moonArcsGroup,
   moonGlyphsGroup, moonriseMoonsetDotsGroup, markersGroup].forEach(g => {
    if (g) while (g.firstChild) g.removeChild(g.firstChild);
  });

  const [periodsRes, astroRes] = await Promise.all([
    fetch("data/periods.json"),
    fetch("data/astronomy.json")
  ]);

  const periods = await periodsRes.json();
  const astro = await astroRes.json();

  const period = periods.find(p => p.pointer === pointer);
  if (!period) return;

  window.SELECTED_SEASON_NAME = period.name;

  const days = astro.filter(d => d.date >= period.start && d.date <= period.end)
    .map((d, idx) => ({
      seasonDay: idx + 1,
      date: d.date,
      sunrise: d.sunrise,
      sunset: d.sunset,
      dayLength: d.day_length,
      moonrise: d.moonrise,
      moonset: d.moonset,
      moonPhase: d.moon_phase || "",
      illumination: d.illumination != null ? d.illumination : null,
      significant: d.significant || []
    }));

  const totalDays = days.length;
  if (!totalDays) return;

  const angleStep = (2 * Math.PI) / totalDays;

  const todayISO = new Date().toISOString().slice(0, 10);
  const todayDay = days.find(d => d.date === todayISO);
  const todayIndex = days.findIndex(d => d.date === todayISO);
  if (todayIndex >= 0 && window.SELECTED_DAY_INDEX == null) {
    window.SELECTED_DAY_INDEX = todayIndex;
  }

  const shadingPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shadingPath.setAttribute("fill", "rgba(0,0,0,0.35)");
  shadingPath.setAttribute("d", describeArc(shadingInnerRadius, shadingOuterRadius, -Math.PI / 2, 3 * Math.PI / 2));
  if (periodShadingGroup) periodShadingGroup.appendChild(shadingPath);

  const haloCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  const haloRadius = (haloOuterRadius + haloInnerRadius) / 2;
  const haloStrokeWidth = haloOuterRadius - haloInnerRadius;

  haloCircle.setAttribute("cx", "0");
  haloCircle.setAttribute("cy", "0");
  haloCircle.setAttribute("r", haloRadius.toString());
  haloCircle.setAttribute("fill", "none");
  haloCircle.setAttribute("stroke", getSeasonHaloColor(period.name));
  haloCircle.setAttribute("stroke-width", haloStrokeWidth.toString());
  haloCircle.setAttribute("stroke-linecap", "round");
  haloCircle.setAttribute("stroke-opacity", "0.85");

  if (seasonalHaloGroup) seasonalHaloGroup.appendChild(haloCircle);

  days.forEach((d, idx) => {
    const startAngle = idx * angleStep - Math.PI / 2;
    const endAngle = (idx + 1) * angleStep - Math.PI / 2;

    const baseColor = getSeasonBaseColor(period.name);
    const isSelectedDay = (idx === window.SELECTED_DAY_INDEX);

    const dayPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    dayPath.setAttribute("d", describeArc(dayInnerRadius, dayOuterRadius, startAngle, endAngle));
    dayPath.setAttribute("fill", baseColor);
    dayPath.setAttribute("fill-opacity", isSelectedDay ? "1.0" : "0.85");
    if (isSelectedDay) {
      dayPath.setAttribute("stroke", "#ffffff");
      dayPath.setAttribute("stroke-width", "0.8");
    }
    dayPath.style.cursor = "pointer";

    dayPath.addEventListener("click", () => {
      window.SELECTED_DAY_INDEX = idx;
      renderWheelForPointer(window.CURRENT_POINTER);
      renderCenterPanel(d, totalDays);
    });

    dayPath.addEventListener("mousemove", (evt) => {
      const html = `
        <div><strong>${d.date || "–"}</strong></div>
        <div class="tooltip-row"><span class="tooltip-label">Sunrise:</span> ${d.sunrise || "–"}</div>
        <div class="tooltip-row"><span class="tooltip-label">Sunset:</span> ${d.sunset || "–"}</div>
        <div class="tooltip-row"><span class="tooltip-label">Day length:</span> ${d.dayLength || "–"}</div>
      `;
      showTooltip(evt.clientX, evt.clientY, html);
    });

    dayPath.addEventListener("mouseleave", hideTooltip);

    if (sunArcsGroup) sunArcsGroup.appendChild(dayPath);

    const nightPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    nightPath.setAttribute("d", describeArc(nightInnerRadius, nightOuterRadius, startAngle, endAngle));
    nightPath.setAttribute("fill", "#050814");
    nightPath.setAttribute("fill-opacity", isSelectedDay ? "1.0" : "0.9");
    if (isSelectedDay) {
      nightPath.setAttribute("stroke", "#ffffff");
      nightPath.setAttribute("stroke-width", "0.8");
    }
    nightPath.style.cursor = "pointer";

    nightPath.addEventListener("click", () => {
      window.SELECTED_DAY_INDEX = idx;
      renderWheelForPointer(window.CURRENT_POINTER);
      renderCenterPanel(d, totalDays);
    });

    nightPath.addEventListener("mousemove", (evt) => {
      const emoji = getMoonPhaseEmoji(d.moonPhase);
      const html = `
        <div><strong>${d.date || "–"}</strong></div>
        <div class="tooltip-row"><span class="tooltip-label">Moonrise:</span> ${d.moonrise || "–"}</div>
        <div class="tooltip-row"><span class="tooltip-label">Moonset:</span> ${d.moonset || "–"}</div>
        <div class="tooltip-row"><span class="tooltip-label">Phase:</span> ${emoji}</div>
        <div class="tooltip-row"><span class="tooltip-label">Illumination:</span> ${d.illumination != null ? d.illumination + "%" : "–"}</div>
      `;
      showTooltip(evt.clientX, evt.clientY, html);
    });

    nightPath.addEventListener("mouseleave", hideTooltip);

    if (moonArcsGroup) moonArcsGroup.appendChild(nightPath);

    const glyph = document.createElementNS("http://www.w3.org/2000/svg", "text");
    const midAngle = (startAngle + endAngle) / 2;
    const pos = polarToCartesian(moonGlyphRadius, midAngle);

    glyph.setAttribute("x", pos.x.toString());
    glyph.setAttribute("y", pos.y.toString());
    glyph.setAttribute("text-anchor", "middle");
    glyph.setAttribute("dominant-baseline", "middle");
    glyph.setAttribute("font-size", "10");
    glyph.textContent = getMoonPhaseEmoji(d.moonPhase);

    glyph.style.cursor = "pointer";
    glyph.addEventListener("click", () => {
      window.SELECTED_DAY_INDEX = idx;
      renderWheelForPointer(window.CURRENT_POINTER);
      renderCenterPanel(d, totalDays);
    });

    if (moonGlyphsGroup) moonGlyphsGroup.appendChild(glyph);

    if (d.significant && d.significant.length > 0) {
      const markerAngle = midAngle;
      const markerPos = polarToCartesian(markerRadius, markerAngle);

      const marker = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      marker.setAttribute("cx", markerPos.x.toString());
      marker.setAttribute("cy", markerPos.y.toString());
      marker.setAttribute("r", "2.5");
      marker.setAttribute("fill", "#ffd27f");

      marker.style.cursor = "pointer";
      marker.addEventListener("mousemove", (evt) => {
        const html = `
          <div><strong>${d.date || "–"}</strong></div>
          <div class="tooltip-row"><span class="tooltip-label">Events:</span> ${d.significant.join(", ")}</div>
        `;
        showTooltip(evt.clientX, evt.clientY, html);
      });
      marker.addEventListener("mouseleave", hideTooltip);
      marker.addEventListener("click", () => {
        window.SELECTED_DAY_INDEX = idx;
        renderWheelForPointer(window.CURRENT_POINTER);
        renderCenterPanel(d, totalDays);
      });

      if (markersGroup) markersGroup.appendChild(marker);
    }
  });

  let defaultDay = days[0];
  if (todayDay) defaultDay = todayDay;
  if (window.SELECTED_DAY_INDEX != null && days[window.SELECTED_DAY_INDEX]) {
    defaultDay = days[window.SELECTED_DAY_INDEX];
  }

  renderCenterPanel(defaultDay, totalDays);
  applyIlluminationTint(todayDay);
}
