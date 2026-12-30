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

  function pickTargetWindow(app) {
    if (!valid(app)) return 0;

    if (r_responds(app, "keyWindow")) {
      var kw = r_msg2_main(app, "keyWindow");
      if (valid(kw)) return kw;
    }

    if (r_responds(app, "windows")) {
      var wins = r_msg2_main(app, "windows");
      if (valid(wins) && r_responds(wins, "count")) {
        var cnt = r_msg2(wins, "count") || 0;
        if (cnt > 0) {
          var lastWin = r_msg2_main(wins, "objectAtIndex:", cnt - 1);
          if (valid(lastWin)) return lastWin;
        }
      }
    }

    if (r_responds(app, "connectedScenes")) {
      var scenes = r_msg2(app, "connectedScenes");
      if (valid(scenes)) {
        var all = r_msg2(scenes, "allObjects");
        if (valid(all)) {
          var count = r_msg2(all, "count") || 0;
          var fallbackScene = 0;
          for (var i = 0; i < count; i++) {
            var sc = r_msg2(all, "objectAtIndex:", i);
            if (!valid(sc)) continue;
            if (!valid(fallbackScene)) fallbackScene = sc;
            if (r_responds(sc, "activationState")) {
              var state = r_msg2(sc, "activationState");
              if (state === 0 || state === "0") {
                fallbackScene = sc;
                break;
              }
            }
          }
          if (valid(fallbackScene)) {
            var allocWin = r_msg2_main(cls("UIWindow"), "alloc");
            var sceneWin = r_msg2_main(allocWin, "initWithWindowScene:", fallbackScene);
            if (valid(sceneWin)) return sceneWin;
          }
        }
      }
    }

    var screen = r_msg2(cls("UIScreen"), "mainScreen");
    var bounds = valid(screen) && r_responds(screen, "bounds")
      ? r_msg2(screen, "bounds")
      : 0;
    if (valid(bounds)) {
      var allocFallback = r_msg2_main(cls("UIWindow"), "alloc");
      var frameWin = r_msg2_main(allocFallback, "initWithFrame:", bounds);
      if (valid(frameWin)) return frameWin;
    }

    return 0;
  }

  try {
    r_msg2_main(cls("NSObject"), "class");

    var app = r_msg2(cls("UIApplication"), "sharedApplication");
    if (!valid(app)) {
      log(TAG + " UIApplication unavailable.");
      return;
    }

    var win = pickTargetWindow(app);
    if (!valid(win)) {
      log(TAG + " Failed to resolve or allocate a UIWindow.");
      return;
    }

    var rootLayer = r_msg2_main(win, "layer");
    if (!valid(rootLayer)) {
      log(TAG + " Target window has no layer.");
      return;
    }

    var uiColor = parseColor(r_pref_str("flakeColor"));
    var cgFlake = buildWhiteDotCGImage(uiColor);
    if (!valid(cgFlake)) {
      log(TAG + " No valid CGImage.");
      return;
    }

    var flakesCount = Math.max(1, Math.floor(r_pref_num("numSnowflakes") || 160));
    var scale = r_pref_num("flakeScale") || 0.35;
    var gravity = r_pref_num("fallSpeed") || 20.0;
    var wind = r_pref_num("wind") || 5.0;

    var cell = r_msg2_main(cls("CAEmitterCell"), "emitterCell");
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

    // No KVC on UIScreen (avoids NSUnknownKeyException / SIGABRT on iOS 27)
    var emitterWidth = 430.0;

    var emitter = r_msg2_main(cls("CAEmitterLayer"), "layer");
    var kPosX = nsstr("emitterPosition.x");
    var kPosY = nsstr("emitterPosition.y");
    var kSizeW = nsstr("emitterSize.width");
    var kSizeH = nsstr("emitterSize.height");

    if (r_responds(emitter, "setValue:forKeyPath:")) {
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(emitterWidth / 2.0), kPosX);
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(-50.0), kPosY);
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(emitterWidth), kSizeW);
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(0.0), kSizeH);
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

    if (r_responds(win, "setUserInteractionEnabled:")) {
      r_msg2_main(win, "setUserInteractionEnabled:", 0);
    }
    if (r_responds(win, "setHidden:")) {
      r_msg2_main(win, "setHidden:", 0);
    }

    r_msg2_main(rootLayer, "addSublayer:", emitter);
    log(TAG + " Active (" + flakesCount + " white dots on window " + win + ").");
  } finally {
    cleanupStrings();
  }
})();
