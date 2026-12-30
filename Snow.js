// @name Snoverlay2
// @param enabled bool true
// @param numSnowflakes number 160
// @param flakeScale number 0.35
// @param fallSpeed number 20.0
// @param wind number 5.0
// @param flakeColor string #FFFFFF
// @param customImagePath string

(function (hookTarget) {
  const STATE_KEY = "__snoverlay2_calayer_fallback";
  const MAX_POOL_DOTS = 48;

  function readParam(name, fallback) {
    try {
      if (typeof globalThis !== "undefined" && name in globalThis && globalThis[name] !== undefined) {
        return globalThis[name];
      }
    } catch (_) {}
    try {
      const fn = new Function(`return typeof ${name} !== "undefined" ? ${name} : undefined;`);
      const val = fn();
      if (val !== undefined) return val;
    } catch (_) {}
    return fallback;
  }

  function teardown() {
    const prev = globalThis[STATE_KEY];
    if (!prev) return;
    try {
      if (prev.link && typeof prev.link.invalidate === "function") {
        prev.link.invalidate();
      }
    } catch (_) {}
    try {
      if (prev.timer && typeof prev.timer.invalidate === "function") {
        prev.timer.invalidate();
      }
    } catch (_) {}
    try {
      if (prev.container && typeof prev.container.removeFromSuperlayer === "function") {
        prev.container.removeFromSuperlayer();
      }
    } catch (_) {}
    globalThis[STATE_KEY] = null;
  }

  const isEnabled = Boolean(readParam("enabled", true));
  if (!isEnabled) {
    teardown();
    return;
  }

  function hexToUIColor(hex) {
    const clean = String(hex || "#FFFFFF").replace("#", "").trim();
    const full =
      clean.length === 3
        ? clean.split("").map((c) => c + c).join("")
        : clean.padEnd(6, "F").slice(0, 6);
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    const rf = Number.isFinite(r) ? r / 255 : 1;
    const gf = Number.isFinite(g) ? g / 255 : 1;
    const bf = Number.isFinite(b) ? b / 255 : 1;

    if (typeof UIColor !== "undefined" && UIColor.colorWithRed_green_blue_alpha) {
      return UIColor.colorWithRed_green_blue_alpha(rf, gf, bf, 0.9);
    }
    return null;
  }

  function findHostLayer(target) {
    if (!target) return null;
    if (typeof target.addSublayer === "function") return target;
    if (target.layer && typeof target.layer.addSublayer === "function") return target.layer;
    if (target.view && target.view.layer && typeof target.view.layer.addSublayer === "function") {
      return target.view.layer;
    }
    return null;
  }

  function getBounds(host) {
    if (host && host.bounds && host.bounds.size && host.bounds.size.width > 0) {
      return host.bounds;
    }
    if (typeof UIScreen !== "undefined" && UIScreen.mainScreen && UIScreen.mainScreen.bounds) {
      return UIScreen.mainScreen.bounds;
    }
    return { origin: { x: 0, y: 0 }, size: { width: 390, height: 844 } };
  }

  function start() {
    teardown();

    const host =
      findHostLayer(hookTarget) ||
      findHostLayer(globalThis.__cyanideTarget) ||
      (typeof UIApplication !== "undefined" &&
        UIApplication.sharedApplication &&
        UIApplication.sharedApplication.keyWindow &&
        UIApplication.sharedApplication.keyWindow.layer) ||
      null;

    if (!host) {
      console.log("Snoverlay2 (CALayer): skipped (no host layer)");
      return;
    }

    const bounds = getBounds(host);
    const w = bounds.size.width;
    const h = bounds.size.height;

    const requested = Number(readParam("numSnowflakes", 48));
    const dotCount = Math.min(MAX_POOL_DOTS, Math.max(8, Number.isFinite(requested) ? requested : 48));
    const scale = Number(readParam("flakeScale", 0.35));
    const radius = Math.max(2, Math.min(6, (Number.isFinite(scale) ? scale : 0.35) * 10));
    const diameter = radius * 2;
    const fallSpeed = Math.max(12, Number(readParam("fallSpeed", 20.0)) || 20.0);
    const wind = Number(readParam("wind", 5.0)) || 0;
    const colorHex = readParam("flakeColor", "#FFFFFF");
    const uiColor = hexToUIColor(colorHex);
    const cgColor = uiColor && uiColor.CGColor ? uiColor.CGColor : null;

    const container = CALayer.layer();
    container.name = "Snoverlay2LayerPool";
    container.frame = { origin: { x: 0, y: 0 }, size: { width: w, height: h } };
    container.masksToBounds = true;
    if (typeof container.allowsGroupOpacity !== "undefined") {
      container.allowsGroupOpacity = false;
    }

    const dots = [];
    for (let i = 0; i < dotCount; i++) {
      const dot = CALayer.layer();
      const x = Math.random() * w;
      const y = Math.random() * h;
      dot.frame = { origin: { x, y }, size: { width: diameter, height: diameter } };
      dot.cornerRadius = radius;
      if (cgColor) {
        dot.backgroundColor = cgColor;
      }
      dot.opacity = 0.45 + Math.random() * 0.5;
      container.addSublayer(dot);

      dots.push({
        layer: dot,
        x,
        y,
        vy: fallSpeed * (0.65 + Math.random() * 0.7),
        phase: Math.random() * Math.PI * 2,
      });
    }

    host.addSublayer(container);

    let lastTime = Date.now();
    function step() {
      const now = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        d.phase += dt * 1.6;
        d.y += d.vy * dt;
        d.x += (wind + Math.sin(d.phase) * 8) * dt;

        if (d.y > h + diameter) {
          d.y = -diameter;
          d.x = Math.random() * w;
        }
        if (d.x > w + diameter) d.x = -diameter;
        if (d.x < -diameter) d.x = w + diameter;

        d.layer.position = { x: d.x, y: d.y };
      }
    }

    const state = { container, link: null, timer: null };

    if (typeof CADisplayLink !== "undefined" && CADisplayLink.displayLinkWithTarget_selector) {
      try {
        const runner = { tick: step };
        const link = CADisplayLink.displayLinkWithTarget_selector(runner, "tick");
        if (link && typeof NSRunLoop !== "undefined" && NSRunLoop.mainRunLoop) {
          link.addToRunLoop_forMode(NSRunLoop.mainRunLoop, "kCFRunLoopCommonModes");
          state.link = link;
        }
      } catch (_) {}
    }

    if (!state.link && typeof NSTimer !== "undefined" && NSTimer.scheduledTimerWithTimeInterval_repeats_block) {
      try {
        state.timer = NSTimer.scheduledTimerWithTimeInterval_repeats_block(0.05, true, step);
      } catch (_) {}
    }

    globalThis[STATE_KEY] = state;
    console.log(`Snoverlay2 (CALayer): running with ${dotCount} pooled dots`);
  }

  if (typeof dispatch_async === "function" && typeof dispatch_get_main_queue === "function") {
    dispatch_async(dispatch_get_main_queue(), start);
  } else {
    start();
  }
})(typeof target !== "undefined" ? target : null);
