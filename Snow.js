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
  var OVERLAY_TAG = 20261230;

  // 16x16 white dot PNG (base64)
  var WHITE_DOT_PNG_B64 =
    "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWUlEQVR4nGNgGAWjYBSI" +
    "BsbGxsb/////MzAwMDAwMjIy/kckGBgYGBgYGRkZ/yMSubm5/yMSMzMz/0ckGBgY/kck" +
    "GBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/kckGBgY/0ckGBgYGBgYGRkZ" +
    "/wMA9s6m7gAAAABJRU5ErkJggg==";

  if (!r_pref_bool("enabled")) {
    log(TAG + " Disabled in preferences.");
    return;
  }

  var clsCache = {};
  var tempStrings = [];

  function valid(ptr) {
    return ptr !== undefined && ptr !== null && ptr !== 0 && ptr !== ZERO;
  }

  function cls(name) {
    if (!clsCache[name]) {
      clsCache[name] = r_class(name);
    }
    return clsCache[name];
  }

  function nsstr(text) {
    var s = String(text);
    if (typeof r_nsstr === "function") {
      var ptr = r_nsstr(s);
      if (valid(ptr)) {
        tempStrings.push(ptr);
        return ptr;
      }
    }
    return r_msg2(cls("NSString"), "stringWithUTF8String:", s);
  }

  function nsnum(val) {
    return r_msg2(cls("NSNumber"), "numberWithDouble:", Number(val));
  }

  function cleanupStrings() {
    for (var i = 0; i < tempStrings.length; i++) {
      var ptr = tempStrings[i];
      if (valid(ptr) && r_responds(ptr, "release")) {
        try {
          r_msg2(ptr, "release");
        } catch (e) {}
      }
    }
    tempStrings = [];
  }

  function parseColor(hex) {
    var clean = (typeof hex === "string" ? hex : "#FFFFFF")
      .replace("#", "")
      .trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) clean = "FFFFFF";
    return r_msg2(
      cls("UIColor"),
      "colorWithRed:green:blue:alpha:",
      parseInt(clean.slice(0, 2), 16) / 255.0,
      parseInt(clean.slice(2, 4), 16) / 255.0,
      parseInt(clean.slice(4, 6), 16) / 255.0,
      1.0
    );
  }

  function buildWhiteDotCGImage(uiColor) {
    var customPath = r_pref_str("customImagePath");
    if (customPath && customPath.trim().length > 0) {
      var diskImg = r_msg2(
        cls("UIImage"),
        "imageWithContentsOfFile:",
        nsstr(customPath.trim())
      );
      if (valid(diskImg)) {
        var diskCG = r_msg2(diskImg, "CGImage");
        if (valid(diskCG)) return diskCG;
      }
      log(TAG + " Custom PNG unavailable, using white dot.");
    }

    var dataAlloc = r_msg2(cls("NSData"), "alloc");
    var data = r_msg2(
      dataAlloc,
      "initWithBase64EncodedString:options:",
      nsstr(WHITE_DOT_PNG_B64),
      0
    );
    if (!valid(data)) return 0;

    var img = r_msg2(cls("UIImage"), "imageWithData:", data);
    if (!valid(img)) return 0;

    if (valid(uiColor) && r_responds(img, "imageWithTintColor:")) {
      var tinted = r_msg2(img, "imageWithTintColor:", uiColor);
      if (valid(tinted)) img = tinted;
    }

    var cg = r_msg2(img, "CGImage");
    return valid(cg) ? cg : 0;
  }

  function findExistingOverlayWindow(app) {
    if (!valid(app) || !r_responds(app, "windows")) return 0;
    try {
      var wins = r_msg2_main(app, "windows");
      if (!valid(wins) || !r_responds(wins, "count")) return 0;
      var cnt = r_msg2(wins, "count") || 0;
      for (var i = 0; i < cnt; i++) {
        var w = r_msg2_main(wins, "objectAtIndex:", i);
        if (!valid(w) || !r_responds(w, "tag")) continue;
        if (r_msg2_main(w, "tag") === OVERLAY_TAG) return w;
      }
    } catch (e) {}
    return 0;
  }

  function pickForegroundScene(app) {
    if (!valid(app) || !r_responds(app, "connectedScenes")) return 0;
    try {
      var scenes = r_msg2(app, "connectedScenes");
      if (!valid(scenes)) return 0;
      var all = r_msg2(scenes, "allObjects");
      if (!valid(all)) return 0;
      var count = r_msg2(all, "count") || 0;
      var fallback = 0;
      for (var i = 0; i < count; i++) {
        var sc = r_msg2(all, "objectAtIndex:", i);
        if (!valid(sc)) continue;
        if (!valid(fallback)) fallback = sc;
        if (r_responds(sc, "activationState")) {
          var state = r_msg2(sc, "activationState");
          if (state === 0 || state === "0") return sc;
        }
      }
      return fallback;
    } catch (e) {}
    return 0;
  }

  function resolveOverlayWindow(app) {
    var existing = findExistingOverlayWindow(app);
    if (valid(existing)) return existing;

    var scene = pickForegroundScene(app);
    if (valid(scene)) {
      try {
        var allocSceneWin = r_msg2_main(cls("UIWindow"), "alloc");
        var sceneWin = r_msg2_main(allocSceneWin, "initWithWindowScene:", scene);
        if (valid(sceneWin)) return sceneWin;
      } catch (e) {}
    }

    if (r_responds(app, "keyWindow")) {
      var kw = r_msg2_main(app, "keyWindow");
      if (valid(kw)) return kw;
    }

    if (r_responds(app, "windows")) {
      var wins = r_msg2_main(app, "windows");
      if (valid(wins) && r_responds(wins, "count")) {
        var cnt = r_msg2(wins, "count") || 0;
        if (cnt > 0) return r_msg2_main(wins, "objectAtIndex:", cnt - 1);
      }
    }

    return 0;
  }

  function removePreviousEmitters(rootLayer) {
    if (!valid(rootLayer) || !r_responds(rootLayer, "sublayers")) return;
    try {
      var subs = r_msg2_main(rootLayer, "sublayers");
      if (!valid(subs) || !r_responds(subs, "count")) return;
      var cnt = r_msg2(subs, "count") || 0;
      var emitterCls = cls("CAEmitterLayer");
      for (var i = cnt - 1; i >= 0; i--) {
        var sub = r_msg2_main(subs, "objectAtIndex:", i);
        if (!valid(sub) || !r_responds(sub, "isKindOfClass:")) continue;
        if (r_msg2_main(sub, "isKindOfClass:", emitterCls) && r_responds(sub, "removeFromSuperlayer")) {
          r_msg2_main(sub, "removeFromSuperlayer");
        }
      }
    } catch (e) {}
  }

  try {
    r_msg2_main(cls("NSObject"), "class");

    var app = r_msg2(cls("UIApplication"), "sharedApplication");
    if (!valid(app)) {
      log(TAG + " UIApplication unavailable.");
      return;
    }

    var win = resolveOverlayWindow(app);
    if (!valid(win)) {
      log(TAG + " No overlay UIWindow available.");
      return;
    }

    var rootLayer = r_msg2_main(win, "layer");
    if (!valid(rootLayer)) {
      log(TAG + " Target window has no layer.");
      return;
    }

    removePreviousEmitters(rootLayer);

    var uiColor = parseColor(r_pref_str("flakeColor"));
    var cgFlake = buildWhiteDotCGImage(uiColor);
    if (!valid(cgFlake)) {
      log(TAG + " No valid CGImage.");
      return;
    }

    var flakesCount = Math.max(1, Math.floor(r_pref_num("numSnowflakes") || 160));
    var scale = Math.max(0.5, r_pref_num("flakeScale") || 0.35);
    var gravity = r_pref_num("fallSpeed") || 20.0;
    var wind = r_pref_num("wind") || 5.0;

    var cell = r_msg2_main(cls("CAEmitterCell"), "emitterCell");
    r_msg2_main(cell, "setContents:", cgFlake);
    if (r_responds(cell, "setContentsScale:")) {
      r_msg2_main(cell, "setContentsScale:", 1.0);
    }
    r_msg2_main(cell, "setScale:", scale);
    r_msg2_main(cell, "setScaleRange:", scale * 0.7);
    r_msg2_main(cell, "setLifetime:", 12.0);
    r_msg2_main(cell, "setBirthRate:", Math.max(25, flakesCount >> 2));
    r_msg2_main(cell, "setEmissionRange:", Math.PI);
    r_msg2_main(cell, "setVelocity:", -20.0);
    r_msg2_main(cell, "setVelocityRange:", 100.0);
    r_msg2_main(cell, "setYAcceleration:", gravity);
    r_msg2_main(cell, "setZAcceleration:", 10.0);
    r_msg2_main(cell, "setXAcceleration:", wind);
    r_msg2_main(cell, "setSpinRange:", Math.PI * 2.0);

    // Avoid UIScreen KVC (crashed SpringBoard in SpringBoard-2026-12-30-134320.ips)
    var emitterWidth = 430.0;

    var emitter = r_msg2_main(cls("CAEmitterLayer"), "layer");
    if (r_responds(emitter, "setMasksToBounds:")) {
      r_msg2_main(emitter, "setMasksToBounds:", 0);
    }
    if (r_responds(emitter, "setValue:forKeyPath:")) {
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(emitterWidth / 2.0), nsstr("emitterPosition.x"));
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(-50.0), nsstr("emitterPosition.y"));
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(emitterWidth), nsstr("emitterSize.width"));
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(0.0), nsstr("emitterSize.height"));
    }
    r_msg2_main(emitter, "setEmitterShape:", nsstr("line"));
    r_msg2_main(emitter, "setTimeOffset:", 10.0);
    r_msg2_main(
      emitter,
      "setEmitterCells:",
      r_msg2_main(cls("NSArray"), "arrayWithObject:", cell)
    );

    if (r_responds(emitter, "setZPosition:")) {
      r_msg2_main(emitter, "setZPosition:", 9999.0);
    }

    if (r_responds(win, "setTag:")) {
      r_msg2_main(win, "setTag:", OVERLAY_TAG);
    }
    if (r_responds(win, "setWindowLevel:")) {
      r_msg2_main(win, "setWindowLevel:", 2000.0);
    }
    if (r_responds(win, "setUserInteractionEnabled:")) {
      r_msg2_main(win, "setUserInteractionEnabled:", 0);
    }
    if (r_responds(win, "setHidden:")) {
      r_msg2_main(win, "setHidden:", 0);
    }

    r_msg2_main(rootLayer, "addSublayer:", emitter);

    var subCount = 0;
    if (r_responds(rootLayer, "sublayers")) {
      var subs = r_msg2_main(rootLayer, "sublayers");
      if (valid(subs) && r_responds(subs, "count")) {
        subCount = r_msg2(subs, "count");
      }
    }

    log(TAG + " Active (" + flakesCount + " white dots, win=" + win + ", sublayers=" + subCount + ").");
  } finally {
    cleanupStrings();
  }
})();
