/* ===================================================================
   buildings.js — top-level view state machine.

   Three views:
     'buildings'  the landing screen with the three illustrated buildings
     'map'        zoomed into one building's floor plan (uses the SVG map)
     'rooms'      full-page grid of every room

   Reads:  window.ROOMS, window.MAP_OCCUPANCY, window.MAP_API
   Writes: window.MAP_FILTER_BUILDING  (people.js + map.js use this to
                                        dim non-active buildings and to
                                        filter what's rendered)
   =================================================================== */

(() => {
  'use strict';

  // -----------------------------------------------------------------
  //  DOM handles
  // -----------------------------------------------------------------
  const body         = document.body;
  const bScreen      = document.getElementById('buildingsScreen');
  const rScreen      = document.getElementById('roomsScreen');
  const roomsGrid    = document.getElementById('roomsGrid');
  const mapBack      = document.getElementById('mapBack');
  const mapRoomsBtn  = document.getElementById('mapRoomsBtn');
  const svgMap       = document.getElementById('map');

  // -----------------------------------------------------------------
  //  Building bounding boxes (computed from each room's bounds)
  // -----------------------------------------------------------------
  function buildingBounds(building) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of window.ROOMS) {
      if (r.building !== building) continue;
      const [x, y, w, h] = r.bounds;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  function buildingTotals() {
    const out = {};
    for (const r of window.ROOMS) {
      const b = (out[r.building] ||= { count: 0, capacity: 0, rooms: 0 });
      b.count    += window.MAP_OCCUPANCY[r.id];
      b.capacity += r.capacity;
      b.rooms    += 1;
    }
    return out;
  }

  // -----------------------------------------------------------------
  //  View state
  // -----------------------------------------------------------------
  let currentView = 'buildings';
  let activeBuilding = null;

  function setView(view, building = null) {
    currentView = view;
    activeBuilding = building;

    // Toggle screen overlays
    bScreen.dataset.active = String(view === 'buildings');
    rScreen.dataset.active = String(view === 'rooms');

    // Top-level body attribute drives panel/map/back-button visibility via CSS
    body.dataset.view = view;

    // Dim non-active buildings in the SVG map
    document.querySelectorAll('#map .building[data-bldg]').forEach((g) => {
      const isActive = !building || g.dataset.bldg === building;
      g.classList.toggle('inactive', !isActive);
    });

    // Tell people.js what to render
    window.MAP_FILTER_BUILDING = building;
    if (window.MAP_REFRESH_PANEL) window.MAP_REFRESH_PANEL(building);

    // Pan & zoom the map appropriately
    if (view === 'map' && building && window.MAP_API) {
      const b = buildingBounds(building);
      // Reserve space on the right for the side panel.
      const panelW = 320;
      const padding = 90;
      const availW = Math.max(400, window.innerWidth  - panelW - padding * 2);
      const availH = Math.max(300, window.innerHeight - padding * 2);
      const targetScale = Math.min(availW / b.w, availH / b.h, 2.0);
      // Visual centre is shifted left a bit because of the right-side panel.
      const cx = b.cx + (panelW / 2) / targetScale;
      window.MAP_API.zoomTo(cx, b.cy, targetScale, 850);
    }
  }

  // -----------------------------------------------------------------
  //  Building card counts ("23 / 58 souls" etc.)
  // -----------------------------------------------------------------
  function refreshBuildingCounts() {
    const totals = buildingTotals();
    bScreen.querySelectorAll('.bcount[data-count]').forEach((el) => {
      const t = totals[el.dataset.count];
      if (!t) return;
      el.innerHTML =
        `<strong>${t.count}</strong> / ${t.capacity} souls ` +
        `<span class="rrooms">· ${t.rooms} rooms</span>`;
    });
  }

  // -----------------------------------------------------------------
  //  All-rooms grid
  // -----------------------------------------------------------------
  function heatLabel(ratio) {
    if (ratio < 0.4)  return 'low';
    if (ratio < 0.75) return 'med';
    if (ratio < 1.0)  return 'high';
    return 'over';
  }

  function buildRoomsGrid() {
    const groups = {};
    for (const r of window.ROOMS) (groups[r.building] ||= []).push(r);

    const html = [];
    for (const [bldg, rs] of Object.entries(groups)) {
      html.push(`<div class="rooms-bldg">${bldg}</div>`);
      for (const r of rs) {
        const c = window.MAP_OCCUPANCY[r.id];
        const ratio = c / r.capacity;
        const cls = heatLabel(ratio);
        const pct = Math.min(100, Math.round(ratio * 100));
        html.push(`
          <button class="room-card ${cls}" data-room="${r.id}" data-bldg="${r.building}">
            <div class="rc-name">${r.name}</div>
            <div class="rc-bar"><span style="width:${pct}%"></span></div>
            <div class="rc-num">
              <span class="rc-cur">${c}</span>
              <span class="rc-cap">/ ${r.capacity}</span>
            </div>
          </button>
        `);
      }
    }
    roomsGrid.innerHTML = html.join('');
  }

  // -----------------------------------------------------------------
  //  Event handlers
  // -----------------------------------------------------------------
  bScreen.addEventListener('click', (e) => {
    const card = e.target.closest('.building-card');
    if (card) { setView('map', card.dataset.bldg); return; }
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'all-rooms') setView('rooms');
  });

  rScreen.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'back-to-buildings') { setView('buildings'); return; }
    const card = e.target.closest('.room-card');
    if (card) {
      const r = window.ROOM_BY_ID[card.dataset.room];
      if (!r) return;
      setView('map', r.building);
      // After the building zoom-in animation, focus on the specific room
      setTimeout(() => {
        if (window.MAP_API) window.MAP_API.zoomTo(r.center[0], r.center[1], 1.6, 700);
      }, 900);
    }
  });

  mapBack    .addEventListener('click', () => setView('buildings'));
  mapRoomsBtn.addEventListener('click', () => setView('rooms'));

  // -----------------------------------------------------------------
  //  Boot — initial render of counts + grid + view = buildings
  // -----------------------------------------------------------------
  refreshBuildingCounts();
  buildRoomsGrid();
  setView('buildings');

  // Expose a tiny API for debugging / external triggers
  window.VIEW_API = {
    setView,
    refresh: () => { refreshBuildingCounts(); buildRoomsGrid(); },
    get current() { return currentView; },
    get activeBuilding() { return activeBuilding; },
  };
})();
