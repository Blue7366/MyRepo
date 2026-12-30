// Snoverlay2 - CYANIDE compatible (pure Core Graphics white dot, no CIFilter)

const CONFIG = {
  birthRate: 160,
  scale: 0.35,
  velocity: 20.0,
  wind: 5.0,
  dotDiameter: 12,
  tag: 20261230,
};

function makeDotCGImage(diameter = 12) {
  const scale = UIScreen.mainScreen.scale || 2;
  const px = Math.max(2, Math.round(diameter * scale));
  const colorSpace = CGColorSpaceCreateDeviceRGB();
  if (!colorSpace) return null;

  const ctx = CGBitmapContextCreate(
    null,
    px,
    px,
    8,
    px * 4,
    colorSpace,
    1 // kCGImageAlphaPremultipliedLast
  );
  if (!ctx) {
    CGColorSpaceRelease(colorSpace);
    return null;
  }

  CGContextSetRGBFillColor(ctx, 1, 1, 1, 1);
  CGContextFillEllipseInRect(ctx, {
    origin: { x: 0, y: 0 },
    size: { width: px, height: px },
  });

  const img = CGBitmapContextCreateImage(ctx);
  CGContextRelease(ctx);
  CGColorSpaceRelease(colorSpace);
  return img;
}

function getKeyWindow() {
  const app = UIApplication.sharedApplication;
  if (!app) return null;

  if (app.connectedScenes) {
    const scenes = app.connectedScenes.allObjects || [];
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      if (scene.activationState === 0 && scene.windows && scene.windows.length > 0) {
        return scene.windows[0];
      }
    }
  }
  return app.keyWindow || (app.windows && app.windows[0]) || null;
}

function removeExistingOverlay(rootLayer) {
  if (!rootLayer || !rootLayer.sublayers) return;
  const sublayers = Array.from(rootLayer.sublayers);
  for (let i = 0; i < sublayers.length; i++) {
    const layer = sublayers[i];
    if (layer.name === "Snoverlay2Emitter") {
      layer.removeFromSuperlayer();
    }
  }
}

function startSnoverlay2() {
  const window = getKeyWindow();
  if (!window || !window.layer) {
    console.log("Snoverlay2: no keyWindow/layer found");
    return;
  }

  removeExistingOverlay(window.layer);

  const bounds = window.bounds || UIScreen.mainScreen.bounds;
  const width = bounds.size.width;
  const height = bounds.size.height;

  const dotImage = makeDotCGImage(CONFIG.dotDiameter);
  if (!dotImage) {
    console.log("Snoverlay2: failed to create CGImage dot");
    return;
  }

  const emitter = CAEmitterLayer.layer();
  emitter.name = "Snoverlay2Emitter";
  emitter.frame = { origin: { x: 0, y: 0 }, size: { width, height } };
  emitter.emitterPosition = { x: width / 2, y: -10 };
  emitter.emitterSize = { width, height: 1 };
  emitter.emitterShape = "line"; // kCAEmitterLayerLine
  emitter.emitterMode = "surface"; // kCAEmitterLayerSurface
  emitter.birthRate = 1.0;

  const cell = CAEmitterCell.emitterCell();
  cell.name = "snowDot";
  cell.contents = dotImage;
  cell.birthRate = CONFIG.birthRate;
  cell.lifetime = Math.max(8, height / Math.max(CONFIG.velocity, 1));
  cell.lifetimeRange = 2.0;
  cell.velocity = CONFIG.velocity;
  cell.velocityRange = 12.0;
  cell.emissionLongitude = Math.PI; // straight down
  cell.emissionRange = 0.25;
  cell.xAcceleration = CONFIG.wind;
  cell.yAcceleration = 6.0;
  cell.scale = CONFIG.scale;
  cell.scaleRange = 0.15;
  cell.alphaSpeed = -0.02;

  emitter.emitterCells = [cell];
  emitter.zPosition = 9999;

  window.layer.addSublayer(emitter);
  CGImageRelease(dotImage);

  console.log(`Snoverlay2 active: ${CONFIG.birthRate} white dots (w=${width}, h=${height})`);
}

startSnoverlay2();
