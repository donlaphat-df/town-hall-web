/* ===================================================================
   people.js — 200 souls scattered across the rooms.

   Responsibilities:
     1. Generate a deterministic population of TOTAL people, distributing
        them per room with `capacity + randInt(-10, +10)`, then rescaling
        to hit exactly TOTAL.
     2. Render a Canvas overlay that swaps between two visualisations
        based on map zoom:
           - low zoom  → one heat badge per room  ("23 / 30")
           - high zoom → individual dot per person, plus hover tooltip
     3. Drive the side panel (room list with counts) and search box.

   This file expects `window.ROOMS` (from rooms-data.js) and
   `window.MAP_API` (from map.js) to be available.
   =================================================================== */

(() => {
  'use strict';

  const TOTAL = 200;

  // -------------------------------------------------------------------
  //  Deterministic RNG so the same crowd appears each refresh
  // -------------------------------------------------------------------
  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 0x100000000;
    };
  }
  const rand = makeRng(20260430);
  const randInt = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

  // -------------------------------------------------------------------
  //  Name pools  (just for flavour — the labels are rarely shown)
  // -------------------------------------------------------------------
  const FIRST = (
    'Olivia Liam Noah Emma Ava Mason Sophia Lucas Mia Elijah Isabella ' +
    'James Charlotte Benjamin Amelia Aria Ethan Harper Logan Evelyn ' +
    'Aiden Abigail Sebastian Ella Oliver Scarlett Henry Grace Jackson ' +
    'Chloe Theodore Lily Owen Hannah Caleb Layla Wyatt Aubrey Levi ' +
    'Penelope Asher Riley Carter Zoey Julian Nora Grayson Lillian Leo ' +
    'Addison Jayden Eleanor Jack Natalie Luke Luna Hudson Savannah ' +
    'Lincoln Brooklyn Christopher Leah Andrew Zoe David Stella Ezra ' +
    'Hazel Joseph Ellie Gabriel Paisley Samuel Audrey John Skylar ' +
    'Anthony Violet Dylan Claire Nathan Bella Isaac Aurora Ryan Lucy ' +
    'Adrian Anna Mateo Samantha Hunter Caroline Pim Nott Ploy Ton Mai'
  ).split(/\s+/);
  const LAST = (
    'Smith Johnson Williams Brown Jones Garcia Miller Davis Rodriguez ' +
    'Martinez Hernandez Lopez Gonzalez Wilson Anderson Thomas Taylor ' +
    'Moore Jackson Martin Lee Perez Thompson White Harris Sanchez Clark ' +
    'Ramirez Lewis Robinson Walker Young Allen King Wright Scott Torres ' +
    'Nguyen Hill Flores Green Adams Nelson Baker Hall Rivera Campbell ' +
    'Mitchell Carter Roberts Saetang Chai Charoen Phongsri'
  ).split(/\s+/);

  // -------------------------------------------------------------------
  //  Generate per-room occupancy
  //    raw[i]   = max(0, capacity + randInt(-10, +10))
  //    scaled[i] = round(raw[i] * TOTAL / sum(raw))
  //    finally adjust by ±1 here and there until the total = TOTAL.
  // -------------------------------------------------------------------
  const ROOMS = window.ROOMS;
  const raw = ROOMS.map(r => Math.max(0, r.capacity + randInt(-10, 10)));
  const rawSum = raw.reduce((a, b) => a + b, 0);
  const occ = raw.map(v => Math.round(v * TOTAL / rawSum));
  let drift = TOTAL - occ.reduce((a, b) => a + b, 0);
  while (drift !== 0) {
    const i = randInt(0, occ.length - 1);
    if (drift > 0) { occ[i]++; drift--; }
    else if (occ[i] > 0) { occ[i]--; drift++; }
  }

  // -------------------------------------------------------------------
  //  Materialise people, scattering them inside each room's bounds
  // -------------------------------------------------------------------
  const PEOPLE = [];
  ROOMS.forEach((room, i) => {
    const [bx, by, bw, bh] = room.bounds;
    const margin = 12;
    for (let k = 0; k < occ[i]; k++) {
      PEOPLE.push({
        id: `p${PEOPLE.length}`,
        name: `${FIRST[randInt(0, FIRST.length - 1)]} ${LAST[randInt(0, LAST.length - 1)]}`,
        roomId: room.id,
        x: bx + margin + rand() * (bw - margin * 2),
        y: by + margin + rand() * (bh - margin * 2),
        angle: rand() * Math.PI * 2,         // direction the foot is pointing
        wobble: rand() * Math.PI * 2,        // phase offset for the breathing animation
      });
    }
  });

  // Public state shared with map.js
  window.MAP_PEOPLE    = PEOPLE;
  window.MAP_OCCUPANCY = Object.fromEntries(ROOMS.map((r, i) => [r.id, occ[i]]));
  window.MAP_BY_ROOM   = PEOPLE.reduce((acc, p) => {
    (acc[p.roomId] ||= []).push(p); return acc;
  }, {});

  // Currently-highlighted person (set by search). null = none.
  let selectedId = null;
  // Currently-hovered person (set by mouse). null = none.
  let hoveredId  = null;

  // -------------------------------------------------------------------
  //  Heat colour by occupancy ratio  (parchment-friendly palette)
  // -------------------------------------------------------------------
  function heatColor(ratio) {
    if (ratio < 0.4)  return 'rgba(95, 130, 70,  0.30)';   // green-ish, sparse
    if (ratio < 0.75) return 'rgba(180, 130, 40, 0.45)';   // amber, normal
    if (ratio < 1.0)  return 'rgba(200, 90, 30,  0.55)';   // orange, near full
    return                   'rgba(170, 40, 30,  0.70)';   // red, over capacity
  }
  function heatLabel(ratio) {
    if (ratio < 0.4)  return 'low';
    if (ratio < 0.75) return 'med';
    if (ratio < 1.0)  return 'high';
    return                   'over';
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // -------------------------------------------------------------------
  //  Render — called every frame from map.js's animation loop
  // -------------------------------------------------------------------
  // The Canvas is in world coordinates (1800×1000) and the SVG/Canvas
  // pair is collectively scaled by CSS transform, so all drawing here
  // can use raw room/person coords directly.
  window.MAP_RENDER_PEOPLE = function (ctx, view, t) {
    const scale = view.scale;
    const filterBldg = window.MAP_FILTER_BUILDING || null;

    // Smoothly cross-fade the two tiers around scale ≈ 1.2.
    const badgeOp = clamp((1.35 - scale) / 0.35, 0, 1);
    const dotOp   = clamp((scale - 1.05) / 0.30, 0, 1);

    // ---------------- ROOM BADGES (low zoom) ----------------
    if (badgeOp > 0.01) {
      for (const r of ROOMS) {
        if (filterBldg && r.building !== filterBldg) continue;
        const c = window.MAP_OCCUPANCY[r.id];
        const ratio = c / r.capacity;
        const [cx, cy] = r.center;

        // Soft heat circle whose radius scales with the count.
        ctx.globalAlpha = badgeOp;
        ctx.fillStyle = heatColor(ratio);
        ctx.beginPath();
        const heatR = 28 + Math.min(36, c) * 0.7;
        ctx.arc(cx, cy, heatR, 0, Math.PI * 2);
        ctx.fill();

        // Count text  "23"   on top of  "/ 30"
        ctx.fillStyle = '#3b2412';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = "bold 22px 'Cinzel', serif";
        ctx.fillText(String(c), cx, cy - 4);
        ctx.font = "italic 12px 'IM Fell English', serif";
        ctx.fillStyle = 'rgba(59, 36, 18, 0.78)';
        ctx.fillText(`/ ${r.capacity}`, cx, cy + 14);
      }
    }

    // ---------------- INDIVIDUAL FOOTPRINTS (high zoom) ----------------
    if (dotOp > 0.01) {
      for (const p of PEOPLE) {
        if (filterBldg && window.ROOM_BY_ID[p.roomId].building !== filterBldg) continue;
        // subtle "breathing" so the room feels alive, but the foot stays put
        const breath = 0.78 + Math.sin(t / 1000 + p.wobble) * 0.12;
        ctx.globalAlpha = dotOp * breath;
        drawFootprint(ctx, p.x, p.y, p.angle, 1, '#3b2412');
      }

      // Highlight: hovered or selected person gets a bigger footprint + label.
      const hi = (selectedId && PEOPLE.find(p => p.id === selectedId))
              || (hoveredId  && PEOPLE.find(p => p.id === hoveredId));
      if (hi) {
        ctx.globalAlpha = 1;
        const isSelected = selectedId === hi.id;
        const color = isSelected ? '#a4321f' : '#3b2412';

        // halo behind the print
        ctx.fillStyle = isSelected
          ? 'rgba(164, 50, 31, 0.22)'
          : 'rgba(59, 36, 18, 0.18)';
        ctx.beginPath();
        ctx.arc(hi.x, hi.y, 11, 0, Math.PI * 2);
        ctx.fill();

        // larger footprint pair (left + right) so the highlighted person
        // is unmistakable — like the named footprints in the original map
        const a = hi.angle;
        const px = Math.cos(a + Math.PI / 2);
        const py = Math.sin(a + Math.PI / 2);
        drawFootprint(ctx, hi.x + px * 2.5, hi.y + py * 2.5, a, 1.6, color);
        drawFootprint(ctx, hi.x - px * 2.5, hi.y - py * 2.5, a, 1.6, color);

        // label backplate + name
        ctx.font = "italic 14px 'IM Fell English', Garamond, serif";
        const lbl = hi.name;
        const tw  = ctx.measureText(lbl).width;
        const padX = 8;
        const lx = hi.x;
        const ly = hi.y - 18;
        ctx.fillStyle = 'rgba(232, 210, 163, 0.92)';
        ctx.beginPath();
        ctx.rect(lx - tw / 2 - padX, ly - 14, tw + padX * 2, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(59, 36, 18, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#3b2412';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(lbl, lx, ly);
      }
    }
    ctx.globalAlpha = 1;
  };

  // -------------------------------------------------------------------
  //  drawFootprint — small Marauder's-Map-style shoe shape.
  //
  //  A footprint is the ball-of-the-foot oval (front, slightly larger)
  //  plus a heel oval (back, slightly smaller), drawn at the given
  //  angle. Tiny toe dots above the ball sell the "shoe" silhouette
  //  when the print is large enough.
  // -------------------------------------------------------------------
  function drawFootprint(ctx, x, y, angle, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    // ball of the foot (forward part)
    ctx.beginPath();
    ctx.ellipse(1.2 * scale, 0, 2.0 * scale, 1.45 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // heel (back part, smaller, slightly inset)
    ctx.beginPath();
    ctx.ellipse(-1.7 * scale, 0, 1.35 * scale, 1.05 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // toe pips — only on bigger prints, otherwise they blob out
    if (scale >= 1.4) {
      ctx.beginPath();
      ctx.ellipse(3.1 * scale, -0.6 * scale, 0.35 * scale, 0.35 * scale, 0, 0, Math.PI * 2);
      ctx.ellipse(3.1 * scale,  0.6 * scale, 0.35 * scale, 0.35 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------
  //  Hover hit-test  (called from map.js mousemove → world coords)
  // -------------------------------------------------------------------
  window.MAP_HOVER_AT = function (wx, wy, scale) {
    if (scale < 1.05) { hoveredId = null; return; }
    // pick nearest within 8px in world space
    let best = null, bestD2 = (8 / scale) ** 2 + 64;
    for (const p of PEOPLE) {
      const dx = p.x - wx, dy = p.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = p; }
    }
    hoveredId = best ? best.id : null;
  };

  // -------------------------------------------------------------------
  //  Side panel  —  building → room list with live counts
  // -------------------------------------------------------------------
  const search   = document.getElementById('search');
  const list     = document.getElementById('roomList');
  const searchHits = document.getElementById('searchHits');

  function buildPanel(filterBldg) {
    const groups = {};
    for (const r of ROOMS) {
      if (filterBldg && r.building !== filterBldg) continue;
      (groups[r.building] ||= []).push(r);
    }

    const html = [];
    for (const [bldg, rs] of Object.entries(groups)) {
      html.push(`<div class="bldg">${bldg}</div>`);
      for (const r of rs) {
        const c = window.MAP_OCCUPANCY[r.id];
        const ratio = c / r.capacity;
        const cls = heatLabel(ratio);
        html.push(
          `<button class="room ${cls}" data-room="${r.id}" title="${r.name}">` +
            `<span class="rn">${r.name}</span>` +
            `<span class="rc">${c} / ${r.capacity}</span>` +
          `</button>`
        );
      }
    }
    list.innerHTML = html.join('');
  }

  // Allow buildings.js to re-render the panel filtered to the active building.
  window.MAP_REFRESH_PANEL = (filterBldg) => buildPanel(filterBldg);

  list.addEventListener('click', (e) => {
    const btn = e.target.closest('.room');
    if (!btn) return;
    const r = window.ROOM_BY_ID[btn.dataset.room];
    if (!r) return;
    selectedId = null;
    if (window.MAP_API) window.MAP_API.zoomTo(r.center[0], r.center[1], 1.5);
  });

  // -------------------------------------------------------------------
  //  Search — live filter, jump to first match on Enter or click
  // -------------------------------------------------------------------
  function renderSearchHits(query) {
    if (!query) { searchHits.innerHTML = ''; searchHits.classList.remove('open'); return; }
    const q = query.toLowerCase();
    const hits = PEOPLE.filter(p => p.name.toLowerCase().includes(q)).slice(0, 12);
    if (!hits.length) {
      searchHits.innerHTML = '<div class="no-hit">no one by that name</div>';
      searchHits.classList.add('open');
      return;
    }
    searchHits.innerHTML = hits.map(p => {
      const r = window.ROOM_BY_ID[p.roomId];
      return `<button class="hit" data-id="${p.id}">
        <span class="hn">${p.name}</span>
        <span class="hr">${r.name}</span>
      </button>`;
    }).join('');
    searchHits.classList.add('open');
  }

  search.addEventListener('input', () => renderSearchHits(search.value.trim()));
  search.addEventListener('focus', () => {
    if (search.value.trim()) renderSearchHits(search.value.trim());
  });
  searchHits.addEventListener('click', (e) => {
    const btn = e.target.closest('.hit');
    if (!btn) return;
    const p = PEOPLE.find(x => x.id === btn.dataset.id);
    if (!p) return;
    selectedId = p.id;
    if (window.MAP_API) window.MAP_API.zoomTo(p.x, p.y, 1.9);
    searchHits.classList.remove('open');
    search.value = p.name;
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#searchHits') && e.target !== search) {
      searchHits.classList.remove('open');
    }
  });

  buildPanel();
})();
