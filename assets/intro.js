/*
 * Intro + background field.
 * 1. An oscilloscope trace draws across the screen.
 * 2. It is overdriven and clips (flat tops), like a bad amplifier.
 * 3. The trace breaks into particles that fly into the name.
 * 4. The name holds, then bursts into the drifting field behind the page.
 */
(function () {
  "use strict";

  var canvas = document.getElementById("field");
  var ctx = canvas.getContext("2d");
  var intro = document.getElementById("intro");
  var statusEl = document.getElementById("intro-status");
  var skipBtn = document.getElementById("intro-skip");

  var ACCENT = "92,255,177";
  var DUST = "200,222,214";
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var seen = false;
  try { seen = sessionStorage.getItem("introSeen") === "1"; } catch (e) { /* private mode */ }

  var W = 0, H = 0, DPR = 1;
  var particles = [];
  var mouse = { x: -9999, y: -9999 };
  var phase = "trace";        // trace -> form -> hold -> burst -> field
  var t0 = performance.now();
  var gridAlpha = 1;
  var revealed = false;
  var phaseWasEarly = false;
  var lastW = 0, lastH = 0;

  // timeline in ms
  var T_TRACE = 1300, T_CLIP = 2000, T_FORM = 3500, T_HOLD = 4500;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    var oldW = W || window.innerWidth, oldH = H || window.innerHeight;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (phase === "field") {
      for (var i = 0; i < particles.length; i++) {
        particles[i].x *= W / oldW;
        particles[i].y *= H / oldH;
      }
    }
  }

  // ---------- geometry ----------
  function traceY(x, progress01Clip) {
    var left = W * 0.12, span = W * 0.76;
    var u = (x - left) / span;
    var base = H * 0.5;
    var A = Math.min(H * 0.13, 110);
    var gain = 1 + 0.75 * progress01Clip;          // amplitude grows while clipping
    var y = Math.sin(u * Math.PI * 2 * 3) * A * gain;
    var limit = A * (1 - 0.18 * progress01Clip);     // rails close in
    if (y > limit) y = limit;
    if (y < -limit) y = -limit;
    return base - y;
  }

  function textPoints() {
    var off = document.createElement("canvas");
    off.width = W; off.height = H;
    var o = off.getContext("2d");
    var twoLines = W < 700;
    var size = twoLines ? Math.min(W * 0.26, 150) : Math.min(W * 0.13, 190);
    o.fillStyle = "#fff";
    o.textAlign = "center";
    o.textBaseline = "middle";
    o.font = "700 " + size + "px 'Space Grotesk', system-ui, sans-serif";
    if (twoLines) {
      o.fillText("ARJUN", W / 2, H / 2 - size * 0.55);
      o.fillText("SINGH", W / 2, H / 2 + size * 0.55);
    } else {
      o.fillText("ARJUN SINGH", W / 2, H / 2);
    }
    var data = o.getImageData(0, 0, W, H).data;
    var gap = Math.max(4, Math.round(Math.min(W, 1600) / 260));
    var pts = [];
    for (var y = 0; y < H; y += gap) {
      for (var x = 0; x < W; x += gap) {
        if (data[(y * W + x) * 4 + 3] > 128) pts.push({ x: x, y: y });
      }
    }
    // shuffle so particles cross paths on the way
    for (var i = pts.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0;
      var tmp = pts[i]; pts[i] = pts[j]; pts[j] = tmp;
    }
    var cap = W < 700 ? 900 : 1800;
    return pts.slice(0, cap);
  }

  function spawnFromTrace() {
    var targets = textPoints();
    var left = W * 0.12, span = W * 0.76;
    particles = targets.map(function (p, i) {
      var x = left + span * (i / targets.length);
      return {
        x: x, y: traceY(x, 1),
        sx: x, sy: traceY(x, 1),
        tx: p.x, ty: p.y,
        vx: 0, vy: 0,
        dx: (Math.random() - 0.5) * 0.25, dy: (Math.random() - 0.5) * 0.25,
        delay: Math.random() * 450,
        size: Math.random() < 0.15 ? 2.2 : 1.5,
        accent: Math.random() < 0.55,
        a: 1
      };
    });
  }

  function spawnField() {
    var n = W < 700 ? 260 : 520;
    particles = [];
    for (var i = 0; i < n; i++) {
      particles.push({
        x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0,
        dx: (Math.random() - 0.5) * 0.25, dy: (Math.random() - 0.5) * 0.25,
        size: Math.random() < 0.15 ? 2 : 1.3,
        accent: Math.random() < 0.18,
        a: 0.25 + Math.random() * 0.35
      });
    }
  }

  // ---------- drawing ----------
  function drawGrid(alpha) {
    if (alpha <= 0) return;
    ctx.strokeStyle = "rgba(" + ACCENT + "," + (0.06 * alpha) + ")";
    ctx.lineWidth = 1;
    var step = Math.max(60, W / 14);
    ctx.beginPath();
    for (var x = (W % step) / 2; x < W; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (var y = (H % step) / 2; y < H; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    ctx.strokeStyle = "rgba(" + ACCENT + "," + (0.12 * alpha) + ")";
    ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  }

  function drawTrace(progress, clip) {
    var left = W * 0.12, span = W * 0.76;
    var end = left + span * progress;
    ctx.save();
    ctx.beginPath();
    for (var x = left; x <= end; x += 2) {
      var y = traceY(x, clip);
      if (x === left) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    // glow: a wide faint stroke under a thin bright one (cheaper than shadowBlur)
    ctx.strokeStyle = "rgba(" + ACCENT + ",0.18)";
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = "rgb(" + ACCENT + ")";
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // bright head of the beam
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(end, traceY(end, clip), 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (var pass = 0; pass < 2; pass++) {
      ctx.fillStyle = "rgb(" + (pass ? ACCENT : DUST) + ")";
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.accent !== !!pass || p.a <= 0.01) continue;
        ctx.globalAlpha = p.a;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------- motion ----------
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function burst() {
    if (phase === "burst" || phase === "field") return;
    if (phase === "trace") spawnFromTrace();
    phase = "burst";
    var cx = W / 2, cy = H / 2;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (p.tx !== undefined && phaseWasEarly) { p.x = p.tx; p.y = p.ty; }
      var ang = Math.atan2(p.y - cy, p.x - cx) + (Math.random() - 0.5) * 0.6;
      var sp = 3 + Math.random() * 14;
      p.vx = Math.cos(ang) * sp;
      // the name is a wide, flat band: push harder vertically so the dust fills the screen
      p.vy = Math.sin(ang) * sp * 2.2 + (Math.random() - 0.5) * 10;
      p.fade = 0.12 + Math.random() * 0.33;
    }
    setStatus("✓ simulation completed successfully", false);
    setTimeout(reveal, 350);
  }
  function reveal(instant) {
    if (revealed) return;
    revealed = true;
    var hadFocus = document.activeElement === skipBtn;
    document.body.classList.remove("is-intro");
    if (instant) {
      intro.remove();
    } else {
      intro.classList.add("is-done");
      setTimeout(function () { intro.remove(); }, 700);
    }
    if (hadFocus) document.getElementById("hero-name").focus();
    try { sessionStorage.setItem("introSeen", "1"); } catch (e) { /* ignore */ }
  }

  function setStatus(text, warn) {
    if (statusEl.textContent === text) return;
    statusEl.textContent = text;
    statusEl.classList.toggle("warn", !!warn);
  }

  function stepField() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      // gentle repel from the pointer
      var mx = p.x - mouse.x, my = p.y - mouse.y;
      var d2 = mx * mx + my * my;
      if (d2 < 14400 && d2 > 1) {
        var f = (14400 - d2) / 14400 * 0.6;
        var d = Math.sqrt(d2);
        p.vx += (mx / d) * f;
        p.vy += (my / d) * f;
      }
      p.vx *= 0.94; p.vy *= 0.94;
      p.x += p.vx + p.dx;
      p.y += p.vy + p.dy;
      if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10;
    }
  }

  function frame(now) {
    var t = now - t0;
    ctx.clearRect(0, 0, W, H);

    if (phase === "trace") {
      drawGrid(1);
      if (t < T_TRACE) {
        drawTrace(t / T_TRACE, 0);
      } else if (t < T_CLIP) {
        var c = (t - T_TRACE) / (T_CLIP - T_TRACE);
        drawTrace(1, ease(c));
        if (c > 0.35) setStatus("⚠ output clipped · 28% distortion", true);
      } else {
        spawnFromTrace();
        phase = "form";
        setStatus("diagnosing…", false);
      }
    }

    if (phase === "form" || phase === "hold") {
      gridAlpha = Math.max(0, 1 - (t - T_CLIP) / 900);
      drawGrid(gridAlpha);
      var done = true;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var k = (t - T_CLIP - p.delay) / (T_FORM - T_CLIP - 450);
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        if (k < 1) done = false;
        var e = ease(k);
        // arc sideways on the way so it reads as flight, not a slide
        var arc = Math.sin(e * Math.PI) * 40 * (i % 2 ? 1 : -1);
        p.x = p.sx + (p.tx - p.sx) * e + arc * 0.4;
        p.y = p.sy + (p.ty - p.sy) * e + arc;
        if (phase === "hold") {
          p.x += (Math.random() - 0.5) * 0.6;
          p.y += (Math.random() - 0.5) * 0.6;
        }
      }
      if (done && phase === "form") { phase = "hold"; setStatus("✓ 0 problems found", false); }
      if (t > T_HOLD) burst();
      drawParticles();
    }

    if (phase === "burst") {
      var settled = true;
      for (var j = 0; j < particles.length; j++) {
        var q = particles[j];
        q.vx *= 0.93; q.vy *= 0.93;
        q.x += q.vx; q.y += q.vy;
        if (q.a > q.fade) { q.a -= 0.012; settled = false; }
        if (Math.abs(q.vx) + Math.abs(q.vy) > 0.4) settled = false;
      }
      drawParticles();
      if (settled) {
        // keep the field light: drop every other particle once it has spread
        particles = particles.filter(function (_, n) { return n % 2 === 0; });
        // particles thrown off-screen come back spread out, not lined up on an edge
        for (var w = 0; w < particles.length; w++) {
          particles[w].x = ((particles[w].x % W) + W) % W;
          particles[w].y = ((particles[w].y % H) + H) % H;
        }
        phase = "field";
      }
    }

    if (phase === "field") {
      stepField();
      drawParticles();
    }

    requestAnimationFrame(frame);
  }

  // ---------- wiring ----------
  window.addEventListener("resize", function () {
    // mobile URL bars fire resize while scrolling: ignore small height-only changes
    if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 120) return;
    lastW = window.innerWidth; lastH = window.innerHeight;
    resize();
    if (reduced) { drawParticles(); return; }
    if (phase !== "field") { phaseWasEarly = true; burst(); }
  });
  window.addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  function forget() { mouse.x = mouse.y = -9999; }
  window.addEventListener("pointerup", function (e) { if (e.pointerType !== "mouse") forget(); });
  window.addEventListener("pointercancel", forget);
  document.documentElement.addEventListener("mouseleave", forget);

  function skip() {
    if (phase === "field" || phase === "burst") return;
    phaseWasEarly = phase !== "hold";
    burst();
  }
  skipBtn.addEventListener("click", skip);
  window.addEventListener("keydown", function (e) { if (!revealed && (e.key === "Escape" || e.key === "Enter" || e.key === " ")) skip(); });
  window.addEventListener("wheel", function () { if (!revealed) skip(); }, { passive: true });
  window.addEventListener("touchstart", function () { if (!revealed) skip(); }, { passive: true });

  if (!ctx) { reveal(true); return; }
  // failsafe: never leave the page hidden, whatever happens to the animation
  setTimeout(function () { reveal(); }, 7000);
  lastW = window.innerWidth; lastH = window.innerHeight;
  resize();

  if (reduced || seen) {
    spawnField();
    phase = "field";
    reveal(true);
    if (reduced) {
      // a still field: draw once, no animation loop
      drawParticles();
      return;
    }
    requestAnimationFrame(frame);
    return;
  }

  // wait for the display font so the name is sampled in the right face
  var start = function () { t0 = performance.now(); requestAnimationFrame(frame); };
  if (document.fonts && document.fonts.load) {
    Promise.race([
      document.fonts.load("700 100px 'Space Grotesk'"),
      new Promise(function (r) { setTimeout(r, 900); })
    ]).then(start, start);
  } else {
    start();
  }
})();
