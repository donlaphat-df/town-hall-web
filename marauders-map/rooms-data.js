/* ===================================================================
   rooms-data.js — single source of truth for room geometry + capacity.

   Each room has:
     id        unique key used everywhere
     name      display name (matches user-supplied roomData)
     building  one of "Data First" / "T-Building" / "FEFL DDB"
     capacity  nominal max occupancy (actual count may be ±10)
     bounds    [x, y, w, h] — axis-aligned box in SVG world coords used
               to scatter individual person dots inside the room
     center    [cx, cy] — where the room badge / count is anchored
   =================================================================== */

window.ROOMS = [
  // ---------- Data First ----------
  { id: 'ai',        name: 'AI Room',           building: 'Data First',
    capacity: 5,     bounds: [120, 160, 130,  90], center: [185, 205] },
  { id: 'dat2',      name: 'Dat2 Room',         building: 'Data First',
    capacity: 8,     bounds: [260, 160, 160,  90], center: [340, 205] },
  { id: 'datalab',   name: 'Datalab Room',      building: 'Data First',
    capacity: 15,    bounds: [120, 270, 300, 120], center: [270, 330] },
  { id: 'cafe',      name: 'Cafe Room',         building: 'Data First',
    capacity: 30,    bounds: [450, 200, 240, 190], center: [570, 295] },

  // ---------- T-Building ----------
  { id: 'sound',     name: 'Sound Studio Room', building: 'T-Building',
    capacity: 25,    bounds: [135, 700, 170, 190], center: [220, 790] },
  { id: 'dee',       name: 'dee_daa_bar Room',  building: 'T-Building',
    capacity: 30,    bounds: [345, 670, 180, 200], center: [435, 770] },
  { id: 'hey',       name: 'Hey Haa Room',      building: 'T-Building',
    capacity: 50,    bounds: [560, 670, 240, 200], center: [685, 770] },

  // ---------- FEFL DDB ----------
  { id: 'am',        name: 'AM Room',           building: 'FEFL DDB',
    capacity: 8,     bounds: [1090, 165, 120,  80], center: [1150, 205] },
  { id: 'lounge',    name: 'Lounge Room',       building: 'FEFL DDB',
    capacity: 8,     bounds: [1240, 165, 120,  80], center: [1300, 205] },
  { id: 'aquarium',  name: 'Aquarium Room',     building: 'FEFL DDB',
    capacity: 12,    bounds: [1465, 170, 130, 120], center: [1530, 230] },
  { id: 'pizza',     name: 'Pizza Room',        building: 'FEFL DDB',
    capacity: 16,    bounds: [1000, 300, 140,  95], center: [1070, 350] },
  { id: 'rrom',      name: 'R Rom Dee Room',    building: 'FEFL DDB',
    capacity: 16,    bounds: [1180, 290, 200, 140], center: [1280, 360] },
  { id: 'board',     name: 'Board Room',        building: 'FEFL DDB',
    capacity: 18,    bounds: [1420, 330, 230, 160], center: [1530, 410] },
  { id: 'amazon',    name: 'Amazon Room',       building: 'FEFL DDB',
    capacity: 25,    bounds: [1180, 550, 200, 200], center: [1280, 650] },
  { id: 'terrace',   name: 'Terrace Room',      building: 'FEFL DDB',
    capacity: 25,    bounds: [1420, 550, 220, 200], center: [1525, 650] },
];

window.ROOM_BY_ID = Object.fromEntries(window.ROOMS.map(r => [r.id, r]));
