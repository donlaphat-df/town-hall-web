/* ===================================================================
   The Marauder's Map — interactive logic
   --------------------------------------------------------------------
   1. Pan & zoom of the SVG/Canvas world (mouse + touch + wheel)
   2. "Ink reveal" animation that strokes every map line on
   3. Animation loop that delegates rendering to people.js
        (room badges at low zoom, individual dots at high zoom)
   4. Public MAP_API for the side panel / search to drive the camera
   =================================================================== */

(() => {
  'use strict';

  // ---------- DOM handles ----------
  const viewport = document.getElementById('viewport');
  const world    = document.getElementById('world');
  const map      = document.getElementById('map');
  const canvas   = document.getElementById('footsteps');
  const ctx      = canvas.getContext('2d');
  const resetBtn = document.getElementById('resetBtn');
  const zoomHint = document.getElementById('zoomHint');

  // The SVG/canvas share these natural dimensions.
  const WORLD_W = 1800;
  const WORLD_H = 1000;

  // ====================================================================
  //  PAN & ZOOM
  // ====================================================================
  const view = { x: 0, y: 0, scale: 1 };
  const SCALE_MIN = 0.45;
  const SCALE_MAX = 3.2;

  function applyTransform() {
    // World is anchored at (0,0); we translate to centre it (accounting
    // for the current scale) and then add user pan.
    const cx = (window.innerWidth  - WORLD_W * view.scale) / 2 + view.x;
    const cy = (window.innerHeight - WORLD_H * view.scale) / 2 + view.y;
    world.style.transform = `translate(${cx}px, ${cy}px) scale(${view.scale})`;
    updateZoomHint();
  }

  function updateZoomHint() {
    if (!zoomHint) return;
    if (view.scale < 1.05)      zoomHint.textContent = 'zoom in to see individuals';
    else if (view.scale < 1.35) zoomHint.textContent = 'almost there…';
    else                        zoomHint.textContent = 'individual view — hover a dot';
  }

  // Convert a screen-space point (relative to the viewport) into world coords.
  function screenToWorld(sx, sy) {
    const coX = (window.innerWidth  - WORLD_W * view.scale) / 2;
    const coY = (window.innerHeight - WORLD_H * view.scale) / 2;
    return {
      x: (sx - coX - view.x) / view.scale,
      y: (sy - coY - view.y) / view.scale,
    };
  }

  // Fit-to-screen on first load and on window resize.
  function fitToScreen() {
    const padding = 80;
    const sx = (window.innerWidth  - padding) / WORLD_W;
    const sy = (window.innerHeight - padding) / WORLD_H;
    view.scale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, Math.min(sx, sy)));
    view.x = 0;
    view.y = 0;
    applyTransform();
  }
  fitToScreen();
  window.addEventListener('resize', fitToScreen);
  applyTransform();

  // ----- Mouse drag -----
  let drag = null;
  let dragMoved = false;
  viewport.addEventListener('mousedown', (e) => {
    drag = { startX: e.clientX - view.x, startY: e.clientY - view.y, ox: e.clientX, oy: e.clientY };
    dragMoved = false;
    viewport.classList.add('dragging');
  });
  window.addEventListener('mousemove', (e) => {
    // Always update hover, regardless of dragging.
    if (window.MAP_HOVER_AT) {
      const rect = viewport.getBoundingClientRect();
      const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      window.MAP_HOVER_AT(w.x, w.y, view.scale);
    }
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.ox, e.clientY - drag.oy) > 3) dragMoved = true;
    view.x = e.clientX - drag.startX;
    view.y = e.clientY - drag.startY;
    cancelCameraTween();
    applyTransform();
  });
  window.addEventListener('mouseup', () => {
    drag = null;
    viewport.classList.remove('dragging');
  });

  // ----- Wheel zoom (anchored to cursor) -----
  // Keep the world-space point under the cursor stationary across zoom.
  // Math: S_screen = centerOffset(scale) + view + scale * P_world
  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.0015;
    const newScale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, view.scale * (1 + delta)));
    if (newScale === view.scale) return;

    const rect = viewport.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const coOldX = (window.innerWidth  - WORLD_W * view.scale) / 2;
    const coOldY = (window.innerHeight - WORLD_H * view.scale) / 2;
    const wx = (sx - coOldX - view.x) / view.scale;
    const wy = (sy - coOldY - view.y) / view.scale;

    view.scale = newScale;
    const coNewX = (window.innerWidth  - WORLD_W * view.scale) / 2;
    const coNewY = (window.innerHeight - WORLD_H * view.scale) / 2;
    view.x = sx - coNewX - wx * view.scale;
    view.y = sy - coNewY - wy * view.scale;
    cancelCameraTween();
    applyTransform();
  }, { passive: false });

  // ----- Touch (one-finger pan, two-finger pinch zoom) -----
  let touchState = null;
  viewport.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchState = { mode: 'pan', startX: t.clientX - view.x, startY: t.clientY - view.y };
    } else if (e.touches.length === 2) {
      const [a, b] = e.touches;
      touchState = {
        mode: 'pinch',
        startDist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        startScale: view.scale,
      };
    }
  }, { passive: true });
  viewport.addEventListener('touchmove', (e) => {
    if (!touchState) return;
    e.preventDefault();
    cancelCameraTween();
    if (touchState.mode === 'pan' && e.touches.length === 1) {
      const t = e.touches[0];
      view.x = t.clientX - touchState.startX;
      view.y = t.clientY - touchState.startY;
      applyTransform();
    } else if (touchState.mode === 'pinch' && e.touches.length === 2) {
      const [a, b] = e.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const newScale = Math.max(SCALE_MIN,
        Math.min(SCALE_MAX, touchState.startScale * (dist / touchState.startDist)));
      view.scale = newScale;
      applyTransform();
    }
  }, { passive: false });
  viewport.addEventListener('touchend', () => { touchState = null; });

  // ====================================================================
  //  CAMERA TWEEN  (used by side-panel "go to room" / search "go to person")
  // ====================================================================
  let camTween = null;

  function cancelCameraTween() { camTween = null; }

  function easeInOut(t) { return t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t + 2, 2) / 2; }

  // Move the view so that world point (wx, wy) ends up at the screen
  // centre at the requested scale.
  function zoomTo(wx, wy, targetScale, duration = 650) {
    targetScale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, targetScale));
    // Solve view so that world (wx, wy) sits at viewport centre.
    //   vw/2 = centerOffset.x + view.x + scale*wx
    //   view.x = vw/2 - centerOffset.x - scale*wx = scale*(W/2 - wx)
    const targetX = targetScale * (WORLD_W / 2 - wx);
    const targetY = targetScale * (WORLD_H / 2 - wy);
    camTween = {
      from: { x: view.x, y: view.y, scale: view.scale },
      to:   { x: targetX, y: targetY, scale: targetScale },
      start: performance.now(),
      duration,
    };
  }

  function updateCameraTween(now) {
    if (!camTween) return;
    const t = Math.min(1, (now - camTween.start) / camTween.duration);
    const k = easeInOut(t);
    const f = camTween.from, g = camTween.to;
    view.x     = f.x     + (g.x     - f.x)     * k;
    view.y     = f.y     + (g.y     - f.y)     * k;
    view.scale = f.scale + (g.scale - f.scale) * k;
    applyTransform();
    if (t >= 1) camTween = null;
  }

  // Public API for people.js / panel
  window.MAP_API = {
    zoomTo,
    get scale() { return view.scale; },
    get view()  { return { ...view }; },
  };

  // ====================================================================
  //  REVEAL ANIMATION
  //   Every element with class "reveal" gets its perimeter measured and
  //   then "drawn" by animating stroke-dashoffset from L → 0.
  // ====================================================================
  function runReveal() {
    map.classList.add('armed');
    map.classList.remove('revealed');

    const items = Array.from(map.querySelectorAll('.reveal'));
    items.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return (ra.top - rb.top) * 1.5 + (ra.left - rb.left);
    });

    const baseDelay = 50;
    const drawTime  = 850;

    items.forEach((el, i) => {
      let len = 0;
      try { len = el.getTotalLength?.() || 0; } catch { len = 0; }
      if (!len) {
        el.style.opacity = '0';
        el.style.transition = `opacity 600ms ease ${i * baseDelay}ms`;
        requestAnimationFrame(() => { el.style.opacity = '1'; });
        return;
      }
      el.style.strokeDasharray  = len;
      el.style.strokeDashoffset = len;
      el.style.transition =
        `stroke-dashoffset ${drawTime}ms cubic-bezier(.6,.05,.3,.95) ${i * baseDelay}ms, ` +
        `opacity 400ms ease ${i * baseDelay}ms`;
      requestAnimationFrame(() => { el.style.strokeDashoffset = '0'; });
    });

    const totalReveal = items.length * baseDelay + drawTime + 300;
    setTimeout(() => {
      map.classList.add('revealed');
      startRenderLoop();
    }, totalReveal);
  }

  // ====================================================================
  //  RENDER LOOP  (delegates to people.js)
  // ====================================================================
  let running = false;
  let lastFrame = 0;
  let renderOpacity = 0;     // fades the people layer in once reveal is done

  function startRenderLoop() {
    if (running) return;
    running = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }

  function frame(now) {
    updateCameraTween(now);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // fade in the people layer over ~600 ms once started
    renderOpacity = Math.min(1, renderOpacity + (now - lastFrame) / 600);
    lastFrame = now;
    ctx.globalAlpha = renderOpacity;

    if (typeof window.MAP_RENDER_PEOPLE === 'function') {
      window.MAP_RENDER_PEOPLE(ctx, view, now);
    }
    ctx.globalAlpha = 1;

    requestAnimationFrame(frame);
  }

  // ====================================================================
  //  BOOT
  // ====================================================================
  function boot() {
    renderOpacity = 0;
    setTimeout(runReveal, 350);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(boot);
  } else {
    window.addEventListener('load', boot);
  }

  resetBtn.addEventListener('click', () => {
    // re-arm: hide reveals, replay
    map.classList.remove('revealed');
    map.querySelectorAll('.reveal').forEach((el) => {
      el.style.transition = 'none';
      el.style.strokeDashoffset = el.style.strokeDasharray || '';
    });
    requestAnimationFrame(() => requestAnimationFrame(boot));
  });
})();
