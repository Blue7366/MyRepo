// @param: switch | enabled | Enable Snow | true
// @param: slider | numSnowflakes | Snowflake Count | 160 | 20-400
// @param: slider | flakeScale | Flake Size | 0.35 | 0.05-1.0
// @param: slider | fallSpeed | Fall Gravity | 20.0 | 5.0-60.0
// @param: slider | wind | Wind Drift | 5.0 | -30.0-30.0
// @param: color | flakeColor | Snow Color | #FFFFFF
// @param: text | customImagePath | Custom PNG Path (Optional) |

(() => {
  var TAG = "[Snoverlay2]";
  var ZERO = "0x0";

  // 16x16 soft white circle PNG fallback (no CoreImage required)
  var FALLBACK_PNG_B64 =
    "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAfklEQVR4nGNgGAWjYBSI" +
    "BsbGxsb/////MzAwMDAwMjIy/kckGBgYGBgYGRkZ/yMSubm5/yMSMzMz/0ckGBgY/kck" +
    "GBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY" +
    "/kckGBgY/kckGBgY/kckGBgY/0ckGBgYGBgYGRkZ/wMAQ2sJ8m+u6g0AAAAASUVORK5CYII=";

  function isValidPtr(ptr) {
    return ptr !== undefined && ptr !== null && ptr !== 0 && ptr !== ZERO;
  }

  function nsstr(str) {
    return r_msg2(r_class("NSString"), "stringWithUTF8String:", String(str));
  }

  function nsnumDouble(val) {
    return r_msg2(r_class("NSNumber"), "numberWithDouble:", Number(val));
  }

  function releasePtr(ptr) {
    if (isValidPtr(ptr) && r_responds(ptr, "release")) {
      try {
        r_msg2(ptr, "release");
      } catch (e) {}
    }
  }

  if (!r_pref_bool("enabled")) {
    log(TAG + " Disabled in preferences.");
    return;
  }

  function parseHexColor(hex) {
    var clean = (typeof hex === "string" ? hex : "#FFFFFF")
      .replace("#", "")
      .trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) clean = "FFFFFF";
    var r = parseInt(clean.substring(0, 2), 16) / 255.0;
    var g = parseInt(clean.substring(2, 4), 16) / 255.0;
    var b = parseInt(clean.substring(4, 6), 16) / 255.0;
    return r_msg2(
      r_class("UIColor"),
      "colorWithRed:green:blue:alpha:",
      r,
      g,
      b,
      1.0
    );
  }

  function ensureCoreImageLoaded() {
    var cls = r_class("CIFilter");
    if (isValidPtr(cls)) return true;

    var bundle = r_msg2(
      r_class("NSBundle"),
      "bundleWithPath:",
      nsstr("/System/Library/Frameworks/CoreImage.framework")
    );
    if (isValidPtr(bundle) && r_responds(bundle, "load")) {
      try {
        r_msg2(bundle, "load");
      } catch (e) {}
    }
    return isValidPtr(r_class("CIFilter"));
  }

  function createFallbackCircleCGImage(uiColor) {
    var b64Str = nsstr(FALLBACK_PNG_B64);
    var dataAlloc = r_msg2(r_class("NSData"), "alloc");
    var data = r_msg2(
      dataAlloc,
      "initWithBase64EncodedString:options:",
      b64Str,
      0
    );
    if (!isValidPtr(data)) return 0;

    var img = r_msg2(r_class("UIImage"), "imageWithData:", data);
    if (!isValidPtr(img)) return 0;

    if (isValidPtr(uiColor) && r_responds(img, "imageWithTintColor:")) {
      var tinted = r_msg2(img, "imageWithTintColor:", uiColor);
      if (isValidPtr(tinted)) img = tinted;
    }

    var cg = r_msg2(img, "CGImage");
    return isValidPtr(cg) ? cg : 0;
  }

  function createSnowflakeCGImage(uiColor) {
    var customPath = r_pref_str("customImagePath");
    if (customPath && customPath.trim().length > 0) {
      var diskImg = r_msg2(
        r_class("UIImage"),
        "imageWithContentsOfFile:",
        nsstr(customPath.trim())
      );
      if (isValidPtr(diskImg)) {
        var diskCG = r_msg2(diskImg, "CGImage");
        if (isValidPtr(diskCG)) return diskCG;
      }
      log(TAG + " Custom PNG failed to load, trying CoreImage.");
    }

    if (ensureCoreImageLoaded()) {
      var filter = r_msg2(
        r_class("CIFilter"),
        "filterWithName:",
        nsstr("CIRadialGradient")
      );
      if (isValidPtr(filter)) {
        r_msg2(filter, "setDefaults");

        var vecCenter = r_msg2(r_class("CIVector"), "vectorWithX:Y:", 16.0, 16.0);
        var cgColor = isValidPtr(uiColor) ? r_msg2(uiColor, "CGColor") : 0;
        var c0 = isValidPtr(cgColor)
          ? r_msg2(r_class("CIColor"), "colorWithCGColor:", cgColor)
          : r_msg2(
              r_class("CIColor"),
              "colorWithRed:green:blue:alpha:",
              1.0,
              1.0,
              1.0,
              1.0
            );
        var c1 = r_msg2(
          r_class("CIColor"),
          "colorWithRed:green:blue:alpha:",
          1.0,
          1.0,
          1.0,
          0.0
        );

        r_msg2(filter, "setValue:forKey:", vecCenter, nsstr("inputCenter"));
        r_msg2(filter, "setValue:forKey:", nsnumDouble(4.0), nsstr("inputRadius0"));
        r_msg2(filter, "setValue:forKey:", nsnumDouble(15.0), nsstr("inputRadius1"));
        r_msg2(filter, "setValue:forKey:", c0, nsstr("inputColor0"));
        r_msg2(filter, "setValue:forKey:", c1, nsstr("inputColor1"));

        var outputCI = r_msg2(filter, "outputImage");
        var cropRect = r_msg2(
          r_class("CIVector"),
          "vectorWithX:Y:Z:W:",
          0.0,
          0.0,
          32.0,
          32.0
        );
        var cropFilter = r_msg2(
          r_class("CIFilter"),
          "filterWithName:",
          nsstr("CICrop")
        );
        if (isValidPtr(outputCI) && isValidPtr(cropFilter)) {
          r_msg2(cropFilter, "setValue:forKey:", outputCI, nsstr("inputImage"));
          r_msg2(cropFilter, "setValue:forKey:", cropRect, nsstr("inputRectangle"));
          var croppedCI = r_msg2(cropFilter, "outputImage");
          var ciCtx = r_msg2(r_class("CIContext"), "contextWithOptions:", 0);
          if (isValidPtr(croppedCI) && isValidPtr(ciCtx)) {
            var extent = r_msg2(croppedCI, "extent");
            var cgImage = r_msg2(ciCtx, "createCGImage:fromRect:", croppedCI, extent);
            if (isValidPtr(cgImage)) return cgImage;
          }
        }
      }
    }

    log(TAG + " CIFilter unavailable, using embedded PNG fallback.");
    return createFallbackCircleCGImage(uiColor);
  }

  function pickActiveScene(app) {
    if (!isValidPtr(app) || !r_responds(app, "connectedScenes")) return 0;
    var scenes = r_msg2(app, "connectedScenes");
    if (!isValidPtr(scenes)) return 0;

    var sceneArr = r_msg2(scenes, "allObjects");
    if (!isValidPtr(sceneArr)) return 0;

    var count = r_msg2(sceneArr, "count") || 0;
    var fallbackScene = 0;

    for (var i = 0; i < count; i++) {
      var scene = r_msg2(sceneArr, "objectAtIndex:", i);
      if (!isValidPtr(scene)) continue;
      if (!isValidPtr(fallbackScene)) fallbackScene = scene;

      if (r_responds(scene, "activationState")) {
        var state = r_msg2(scene, "activationState");
        if (state === 0 || state === "0") return scene;
      }
    }
    return fallbackScene;
  }

  function getScreenMetric(screen, keyPath, fallback) {
    if (!isValidPtr(screen) || !r_responds(screen, "valueForKeyPath:")) {
      return fallback;
    }
    var valObj = r_msg2(screen, "valueForKeyPath:", nsstr(keyPath));
    if (!isValidPtr(valObj) || !r_responds(valObj, "doubleValue")) {
      return fallback;
    }
    var num = r_msg2(valObj, "doubleValue");
    return typeof num === "number" && isFinite(num) && num > 0 ? num : fallback;
  }

  r_msg2_main(r_class("NSObject"), "class");

  var app = r_msg2(r_class("UIApplication"), "sharedApplication");
  var screen = r_msg2(r_class("UIScreen"), "mainScreen");
  var bounds = r_msg2(screen, "bounds");

  var win = 0;
  var activeScene = pickActiveScene(app);
  if (isValidPtr(activeScene)) {
    var allocWin = r_msg2(r_class("UIWindow"), "alloc");
    win = r_msg2_main(allocWin, "initWithWindowScene:", activeScene);
  }

  if (!isValidPtr(win)) {
    var allocFallback = r_msg2(r_class("UIWindow"), "alloc");
    win = r_msg2_main(allocFallback, "initWithFrame:", bounds);
  }

  if (!isValidPtr(win)) {
    log(TAG + " Failed to allocate overlay UIWindow.");
    return;
  }

  if (r_responds(win, "setTag:")) {
    r_msg2_main(win, "setTag:", 20261230);
  }

  r_msg2_main(win, "setFrame:", bounds);
  r_msg2_main(win, "setWindowLevel:", 100000.0);
  r_msg2_main(win, "setUserInteractionEnabled:", 0);
  r_msg2_main(
    win,
    "setBackgroundColor:",
    r_msg2(r_class("UIColor"), "clearColor")
  );

  var flakesCount = Math.max(1, Math.floor(r_pref_num("numSnowflakes") || 160));
  var scale = r_pref_num("flakeScale") || 0.35;
  var gravity = r_pref_num("fallSpeed") || 20.0;
  var wind = r_pref_num("wind") || 5.0;
  var uiColor = parseHexColor(r_pref_str("flakeColor"));
  var cgFlake = createSnowflakeCGImage(uiColor);

  if (!isValidPtr(cgFlake)) {
    log(TAG + " Aborting: no valid CGImage for snowflake contents.");
    releasePtr(win);
    return;
  }

  var cell = r_msg2(r_class("CAEmitterCell"), "emitterCell");
  r_msg2(cell, "setContents:", cgFlake);
  r_msg2(cell, "setScale:", scale);
  r_msg2(cell, "setScaleRange:", scale * 0.7);
  r_msg2(cell, "setLifetime:", 15.0);
  r_msg2(cell, "setBirthRate:", Math.max(1, flakesCount >> 3));
  r_msg2(cell, "setEmissionRange:", Math.PI);
  r_msg2(cell, "setVelocity:", -20.0);
  r_msg2(cell, "setVelocityRange:", 100.0);
  r_msg2(cell, "setYAcceleration:", gravity);
  r_msg2(cell, "setZAcceleration:", 10.0);
  r_msg2(cell, "setXAcceleration:", wind);
  r_msg2(cell, "setSpinRange:", Math.PI * 2.0);

  var emitter = r_msg2(r_class("CAEmitterLayer"), "layer");
  var screenWidth = getScreenMetric(screen, "bounds.size.width", 430.0);

  r_msg2(
    emitter,
    "setValue:forKeyPath:",
    nsnumDouble(screenWidth / 2.0),
    nsstr("emitterPosition.x")
  );
  r_msg2(
    emitter,
    "setValue:forKeyPath:",
    nsnumDouble(-50.0),
    nsstr("emitterPosition.y")
  );
  r_msg2(
    emitter,
    "setValue:forKeyPath:",
    nsnumDouble(screenWidth),
    nsstr("emitterSize.width")
  );
  r_msg2(
    emitter,
    "setValue:forKeyPath:",
    nsnumDouble(0.0),
    nsstr("emitterSize.height")
  );

  r_msg2(emitter, "setEmitterShape:", nsstr("line"));
  r_msg2(emitter, "setTimeOffset:", 10.0);

  var cellsArr = r_msg2(r_class("NSArray"), "arrayWithObject:", cell);
  r_msg2(emitter, "setEmitterCells:", cellsArr);

  var rootLayer = r_msg2_main(win, "layer");
  r_msg2_main(rootLayer, "addSublayer:", emitter);
  r_msg2_main(win, "setHidden:", 0);

  log(TAG + " Snow emitter active (" + flakesCount + " flakes, width=" + screenWidth + ").");
})();
