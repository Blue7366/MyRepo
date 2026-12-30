// @name Snoverlay2
// @param enabled bool true
// @param numSnowflakes number 48
// @param flakeScale number 0.35
// @param fallSpeed number 20.0
// @param wind number 5.0
// @param flakeColor string #FFFFFF
// @param customImagePath string

(function (hookTarget) {
  const STATE_KEY = "__snoverlay2_state_v4";
  const LAYER_NAME = "Snoverlay2LayerPool";
  const MAX_DOTS = 48;
  const TICK_INTERVAL = 0.05; // 20 fps — light on SpringBoard

  function getParam(name, fallback) {
    try {
      if (typeof globalThis !== "undefined" && Object.prototype.hasOwnProperty.call(globalThis, name)) {
        const val = globalThis[name];
        if (val !== undefined && val !== null && val !== "") return val;
      }
    } catch (_) {}
    return fallback;
  }

  function toNumber(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function toBool(val, fallback) {
    if (typeof val === "boolean") return val;
    if (typeof val === "string") {
      const s = val.trim().toLowerCase();
      if (s === "true" || s === "1" || s === "yes") return true;
      if (s === "false" || s === "0" || s === "no") return false;
    }
    if (typeof val === "number") return val !== 0;
    return fallback;
  }

  function parseHexToCGColor(hex) {
    const clean = String(hex || "#FFFFFF").replace("#", "").trim();
    const full =
      clean.length === 3
        ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
        : clean.padEnd(6, "F").slice(0, 6);

    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);

    const rf = Number.isFinite(r) ? r / 255 : 1;
    const gf = Number.isFinite(g) ? g / 255 : 1;
    const bf = Number.isFinite(b) ? b / 255 : 1;

    try {
      if (typeof UIColor !== "undefined" && UIColor.colorWithRed_green_blue_alpha) {
        const c = UIColor.colorWithRed_green_blue_alpha(rf, gf, bf, 0.9);
        if (c && c.CGColor) return c.CGColor;
      }
    } catch (_) {}

    return null;
  }

  function teardown() {
    const prev = globalThis[STATE_KEY];
    if (!prev) return;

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

  function removeStaleByName(host) {
    try {
      if (!host || !host.sublayers) return;
      const list = Array.from(host.sublayers);
      for (let i = 0; i < list.length; i++) {
        const sub = list[i];
        if (sub && sub.name === LAYER_NAME) {
          sub.removeFromSuperlayer();
        }
      }
    } catch (_) {}
  }

  function resolveHostLayer(target) {
    try {
      if (target) {
        if (typeof target.addSublayer === "function") return target;
        if (target.layer && typeof target.layer.addSublayer === "function") return target.layer;
        if (target.view && target.view.layer && typeof target.view.layer.addSublayer === "function") {
          return target.view.layer;
        }
      }
    } catch (_) {}

    try {
      const globalTarget = globalThis.__cyanideTarget;
      if (globalTarget) {
        if (typeof globalTarget.addSublayer === "function") return globalTarget;
        if (globalTarget.layer && typeof globalTarget.layer.addSublayer === "function") return globalTarget.layer;
      }
    } catch (_) {}

    try {
      const app = typeof UIApplication !== "undefined" ? UIApplication.sharedApplication : null;
      if (app) {
        if (app.keyWindow && app.keyWindow.layer) return app.keyWindow.layer;
        if (app.windows && app.windows.length > 0 && app.windows[0].layer) return app.windows[0].layer;
      }
    } catch (_) {}

    return null;
  }

  function getBounds(host) {
    try {
      if (host && host.bounds && host.bounds.size && host.bounds.size.width > 0) {
        return host.bounds;
      }
    } catch (_) {}
    try {
      if (typeof UIScreen !== "undefined" && UIScreen.mainScreen && UIScreen.mainScreen.bounds) {
        return UIScreen.mainScreen.bounds;
      }
    } catch (_) {}
    return { origin: { x: 0, y: 0 }, size: { width: 390, height: 844 } };
  }

  function main() {
    teardown();

    const isEnabled = toBool(getParam("enabled", true), true);
    if (!isEnabled) {
      console.log("Snoverlay2: disabled and cleaned up");
      return;
    }

    const host = resolveHostLayer(hookTarget);
    if (!host) {
      console.log("Snoverlay2: no host layer found");
      return;
    }

    removeStaleByName(host);

    const bounds = getBounds(host);
    const width = bounds.size.width;
    const height = bounds.size.height;

    const count = Math.min(MAX_DOTS, Math.max(8, Math.round(toNumber(getParam("numSnowflakes", 48), 48))));
    const scale = Math.max(0.1, toNumber(getParam("flakeScale", 0.35), 0.35));
    const speed = Math.max(10, toNumber(getParam("fallSpeed", 20.0), 20.0));
    const wind = toNumber(getParam("wind", 5.0), 5.0);
    const colorHex = String(getParam("flakeColor", "#FFFFFF"));
    const cgColor = parseHexToCGColor(colorHex);

    const radius = Math.max(2, Math.min(6, scale * 10));
    const diameter = radius * 2;

    const container = CALayer.layer();
    container.name = LAYER_NAME;
    container.frame = { origin: { x: 0, y: 0 }, size: { width: width, height: height } };
    container.masksToBounds = true;
    container.zPosition = 9999;

    if (typeof container.allowsGroupOpacity !== "undefined") {
      container.allowsGroupOpacity = false;
    }

    const dots = [];
    for (let i = 0; i < count; i++) {
      const dot = CALayer.layer();
      const x = Math.random() * width;
      const y = Math.random() * height;

      dot.frame = { origin: { x: 0, y: 0 }, size: { width: diameter, height: diameter } };
      dot.position = { x: x, y: y };
      dot.cornerRadius = radius;
      dot.opacity = 0.45 + Math.random() * 0.5;
      if (cgColor) {
        dot.backgroundColor = cgColor;
      }

      container.addSublayer(dot);
      dots.push({
        layer: dot,
        x: x,
        y: y,
        vy: speed * (0.65 + Math.random() * 0.7),
        phase: Math.random() * Math.PI * 2,
      });
    }

    host.addSublayer(container);

    let lastTime = Date.now();
    function tick() {
      const now = Date.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        d.phase += dt * 1.6;
        d.y += d.vy * dt;
        d.x += (wind + Math.sin(d.phase) * 8) * dt;

        if (d.y > height + diameter) {
          d.y = -diameter;
          d.x = Math.random() * width;
        }
        if (d.x > width + diameter) d.x = -diameter;
        if (d.x < -diameter) d.x = width + diameter;

        d.layer.position = { x: d.x, y: d.y };
      }
    }

    let timer = null;
    try {
      if (typeof NSTimer !== "undefined" && NSTimer.scheduledTimerWithTimeInterval_repeats_block) {
        timer = NSTimer.scheduledTimerWithTimeInterval_repeats_block(TICK_INTERVAL, true, tick);
      }
    } catch (_) {}

    globalThis[STATE_KEY] = { container: container, timer: timer };
    console.log("Snoverlay2: active with " + count + " pooled CALayer dots");
  }

  try {
    if (typeof dispatch_async === "function" && typeof dispatch_get_main_queue === "function") {
      dispatch_async(dispatch_get_main_queue(), main);
    } else {
      main();
    }
  } catch (_) {
    main();
  }
})(typeof target !== "undefined" ? target : null);
