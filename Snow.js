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

  // 16x16 soft white circle PNG (base64)
  var FALLBACK_PNG_B64 =
    "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAfklEQVR4nGNgGAWjYBSI" +
    "BsbGxsb/////MzAwMDAwMjIy/kckGBgYGBgYGRkZ/yMSubm5/yMSMzMz/0ckGBgY/kck" +
    "GBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY" +
    "/kckGBgY/kckGBgY/kckGBgY/0ckGBgYGBgYGRkZ/wMAQ2sJ8m+u6g0AAAAASUVORK5CYII=";

  function valid(p) {
    return p !== undefined && p !== null && p !== 0 && p !== ZERO;
  }

  function nsstr(s) {
    return r_msg2(r_class("NSString"), "stringWithUTF8String:", String(s));
  }

  function nsnum(v) {
    return r_msg2(r_class("NSNumber"), "numberWithDouble:", Number(v));
  }

  if (!r_pref_bool("enabled")) {
    log(TAG + " Disabled in preferences.");
    return;
  }

  function hexColor(hex) {
    var clean = (typeof hex === "string" ? hex : "#FFFFFF").replace("#", "").trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) clean = "FFFFFF";
    return r_msg2(
      r_class("UIColor"),
      "colorWithRed:green:blue:alpha:",
      parseInt(clean.slice(0, 2), 16) / 255.0,
      parseInt(clean.slice(2, 4), 16) / 255.0,
      parseInt(clean.slice(4, 6), 16) / 255.0,
      1.0
    );
  }

  function getFlakeCGImage(uiColor) {
    var customPath = r_pref_str("customImagePath");
    if (customPath && customPath.trim().length > 0) {
      var diskImg = r_msg2(
        r_class("UIImage"),
        "imageWithContentsOfFile:",
        nsstr(customPath.trim())
      );
      if (valid(diskImg)) {
        var diskCG = r_msg2(diskImg, "CGImage");
        if (valid(diskCG)) return diskCG;
      }
      log(TAG + " Custom PNG not found, using embedded fallback.");
    }

    // Skip CoreImage in SpringBoard to avoid RPC timeouts/resprings
    var b64 = r_nsstr ? r_nsstr(FALLBACK_PNG_B64) : nsstr(FALLBACK_PNG_B64);
    var data = r_msg2(
      r_msg2(r_class("NSData"), "alloc"),
      "initWithBase64EncodedString:options:",
      b64,
      0
    );
    if (!valid(data)) return 0;

    var img = r_msg2(r_class("UIImage"), "imageWithData:", data);
    if (!valid(img)) return 0;

    if (valid(uiColor) && r_responds(img, "imageWithTintColor:")) {
      var tinted = r_msg2(img, "imageWithTintColor:", uiColor);
      if (valid(tinted)) img = tinted;
    }

    var cg = r_msg2(img, "CGImage");
    return valid(cg) ? cg : 0;
  }

  function findScene(app) {
    if (!valid(app) || !r_responds(app, "connectedScenes")) return 0;
    var scenes = r_msg2(app, "connectedScenes");
    if (!valid(scenes)) return 0;
    var arr = r_msg2(scenes, "allObjects");
    if (!valid(arr)) return 0;
    var n = r_msg2(arr, "count") || 0;
    var first = 0;
    for (var i = 0; i < n; i++) {
      var sc = r_msg2(arr, "objectAtIndex:", i);
      if (!valid(sc)) continue;
      if (!valid(first)) first = sc;
      if (r_responds(sc, "activationState")) {
        var st = r_msg2(sc, "activationState");
        if (st === 0 || st === "0") return sc;
      }
    }
    return first;
  }

  // Warm main-thread bridge once
  r_msg2_main(r_class("NSObject"), "class");

  var app = r_msg2(r_class("UIApplication"), "sharedApplication");
  var screen = r_msg2(r_class("UIScreen"), "mainScreen");
  var bounds = r_msg2(screen, "bounds");

  var win = 0;
  var scene = findScene(app);
  if (valid(scene)) {
    win = r_msg2_main(
      r_msg2_main(r_class("UIWindow"), "alloc"),
      "initWithWindowScene:",
      scene
    );
  }
  if (!valid(win)) {
    win = r_msg2_main(
      r_msg2_main(r_class("UIWindow"), "alloc"),
      "initWithFrame:",
      bounds
    );
  }
  if (!valid(win)) {
    log(TAG + " Window alloc failed.");
    return;
  }

  var uiColor = hexColor(r_pref_str("flakeColor"));
  var cgFlake = getFlakeCGImage(uiColor);
  if (!valid(cgFlake)) {
    log(TAG + " No valid CGImage (session likely dropped).");
    return;
  }

  var flakesCount = Math.max(1, Math.floor(r_pref_num("numSnowflakes") || 160));
  var scale = r_pref_num("flakeScale") || 0.35;
  var gravity = r_pref_num("fallSpeed") || 20.0;
  var wind = r_pref_num("wind") || 5.0;

  var cell = r_msg2_main(r_class("CAEmitterCell"), "emitterCell");
  r_msg2_main(cell, "setContents:", cgFlake);
  r_msg2_main(cell, "setScale:", scale);
  r_msg2_main(cell, "setScaleRange:", scale * 0.7);
  r_msg2_main(cell, "setLifetime:", 15.0);
  r_msg2_main(cell, "setBirthRate:", Math.max(1, flakesCount >> 3));
  r_msg2_main(cell, "setEmissionRange:", Math.PI);
  r_msg2_main(cell, "setVelocity:", -20.0);
  r_msg2_main(cell, "setVelocityRange:", 100.0);
  r_msg2_main(cell, "setYAcceleration:", gravity);
  r_msg2_main(cell, "setZAcceleration:", 10.0);
  r_msg2_main(cell, "setXAcceleration:", wind);
  r_msg2_main(cell, "setSpinRange:", Math.PI * 2.0);

  var emitter = r_msg2_main(r_class("CAEmitterLayer"), "layer");
  var widthVal = r_msg2(screen, "valueForKeyPath:", nsstr("bounds.size.width"));
  var screenWidth = valid(widthVal) && r_responds(widthVal, "doubleValue")
    ? r_msg2(widthVal, "doubleValue")
    : 430.0;

  r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(screenWidth / 2.0), nsstr("emitterPosition.x"));
  r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(-50.0), nsstr("emitterPosition.y"));
  r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(screenWidth), nsstr("emitterSize.width"));
  r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(0.0), nsstr("emitterSize.height"));
  r_msg2_main(emitter, "setEmitterShape:", nsstr("line"));
  r_msg2_main(emitter, "setTimeOffset:", 10.0);
  r_msg2_main(
    emitter,
    "setEmitterCells:",
    r_msg2_main(r_class("NSArray"), "arrayWithObject:", cell)
  );

  r_msg2_main(win, "setFrame:", bounds);
  r_msg2_main(win, "setWindowLevel:", 100000.0);
  r_msg2_main(win, "setUserInteractionEnabled:", 0);
  r_msg2_main(win, "setBackgroundColor:", r_msg2_main(r_class("UIColor"), "clearColor"));
  r_msg2_main(r_msg2_main(win, "layer"), "addSublayer:", emitter);
  r_msg2_main(win, "setHidden:", 0);

  log(TAG + " Active (" + flakesCount + " flakes, w=" + screenWidth + ").");
})();
