// @name Snoverlay2
// @param enabled bool true
// @param numSnowflakes number 160
// @param flakeScale number 0.35
// @param fallSpeed number 20.0
// @param wind number 5.0
// @param flakeColor string #FFFFFF
// @param customImagePath string

(function (hookTarget) {
  const cfg = {
    enabled: typeof enabled === "undefined" ? true : Boolean(enabled),
    count: typeof numSnowflakes === "undefined" ? 160 : Number(numSnowflakes),
    scale: typeof flakeScale === "undefined" ? 0.35 : Number(flakeScale),
    speed: typeof fallSpeed === "undefined" ? 20.0 : Number(fallSpeed),
    wind: typeof wind === "undefined" ? 5.0 : Number(wind),
    colorHex: typeof flakeColor === "undefined" ? "#FFFFFF" : String(flakeColor),
  };

  if (!cfg.enabled) return;

  function parseHexRGBA(hex) {
    const clean = hex.replace("#", "").trim();
    const full =
      clean.length === 3
        ? clean.split("").map((c) => c + c).join("")
        : clean.padEnd(6, "F").slice(0, 6);
    return [
      parseInt(full.slice(0, 2), 16) / 255,
      parseInt(full.slice(2, 4), 16) / 255,
      parseInt(full.slice(4, 6), 16) / 255,
      1,
    ];
  }

  function makeDotCGImage(diameter, rgba) {
    const scale = (typeof UIScreen !== "undefined" && UIScreen.mainScreen && UIScreen.mainScreen.scale) || 2;
    const px = Math.max(4, Math.round(diameter * scale));
    const cs = CGColorSpaceCreateDeviceRGB();
    if (!cs) return null;

    const ctx = CGBitmapContextCreate(null, px, px, 8, px * 4, cs, 1);
    if (!ctx) {
      CGColorSpaceRelease(cs);
      return null;
    }

    CGContextClearRect(ctx, { origin: { x: 0, y: 0 }, size: { width: px, height: px } });
    CGContextSetRGBFillColor(ctx, rgba[0], rgba[1], rgba[2], rgba[3]);
    CGContextFillEllipseInRect(ctx, { origin: { x: 0, y: 0 }, size: { width: px, height: px } });

    const img = CGBitmapContextCreateImage(ctx);
    CGContextRelease(ctx);
    CGColorSpaceRelease(cs);
    return img;
  }

  function resolveHostLayer(target) {
    if (!target) return null;
    if (target.layer) return target.layer;
    if (target.view && target.view.layer) return target.view.layer;
    if (target.addSublayer) return target;
    return null;
  }

  const hostLayer =
    resolveHostLayer(hookTarget) ||
    resolveHostLayer(globalThis.__cyanideTarget) ||
    (typeof UIApplication !== "undefined" &&
      UIApplication.sharedApplication &&
      UIApplication.sharedApplication.keyWindow &&
      UIApplication.sharedApplication.keyWindow.layer) ||
    null;

  if (!hostLayer) {
    console.log("Snoverlay2: no host layer on hook target");
    return;
  }

  const bounds =
    (hookTarget && hookTarget.bounds) ||
    (hostLayer.bounds) ||
    (typeof UIScreen !== "undefined" && UIScreen.mainScreen && UIScreen.mainScreen.bounds) ||
    { origin: { x: 0, y: 0 }, size: { width: 390, height: 844 } };

  const w = bounds.size.width;
  const h = bounds.size.height;
  const dotImg = makeDotCGImage(12, parseHexRGBA(cfg.colorHex));
  if (!dotImg) {
    console.log("Snoverlay2: dot CGImage failed");
    return;
  }

  const emitter = CAEmitterLayer.layer();
  emitter.name = "Snoverlay2Emitter";
  emitter.frame = { origin: { x: 0, y: 0 }, size: { width: w, height: h } };
  emitter.emitterPosition = { x: w / 2, y: -12 };
  emitter.emitterSize = { width: w, height: 1 };
  emitter.emitterShape = "line";
  emitter.emitterMode = "surface";

  const cell = CAEmitterCell.emitterCell();
  cell.contents = dotImg;
  cell.birthRate = cfg.count;
  cell.lifetime = Math.max(8, h / Math.max(cfg.speed, 1));
  cell.lifetimeRange = 2.5;
  cell.velocity = cfg.speed;
  cell.velocityRange = 14;
  cell.emissionLongitude = Math.PI;
  cell.emissionRange = 0.25;
  cell.xAcceleration = cfg.wind;
  cell.scale = cfg.scale;
  cell.scaleRange = 0.15;

  emitter.emitterCells = [cell];
  hostLayer.addSublayer(emitter);

  if (typeof CGImageRelease === "function") {
    CGImageRelease(dotImg);
  }
  console.log("Snoverlay2 attached to target layer");
})(typeof target !== "undefined" ? target : null);
