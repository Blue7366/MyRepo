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

  function buildWhiteDotCGImage() {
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

    var cg = r_msg2(img, "CGImage");
    return valid(cg) ? cg : 0;
  }

  function pickScene(app) {
    if (!valid(app) || !r_responds(app, "connectedScenes")) return 0;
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
  }

  try {
    r_msg2_main(cls("NSObject"), "class");

    var app = r_msg2(cls("UIApplication"), "sharedApplication");
    var screen = r_msg2(cls("UIScreen"), "mainScreen");
    var bounds = valid(screen) && r_responds(screen, "bounds")
      ? r_msg2(screen, "bounds")
      : 0;

    var win = 0;
    var scene = pickScene(app);
    if (valid(scene)) {
      win = r_msg2_main(
        r_msg2_main(cls("UIWindow"), "alloc"),
        "initWithWindowScene:",
        scene
      );
    }
    if (!valid(win) && valid(bounds)) {
      win = r_msg2_main(
        r_msg2_main(cls("UIWindow"), "alloc"),
        "initWithFrame:",
        bounds
      );
    }
    if (!valid(win)) {
      log(TAG + " Failed to create UIWindow.");
      return;
    }

    var cgFlake = buildWhiteDotCGImage();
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

    // Avoid KVC on UIScreen (throws NSUnknownKeyException on iOS 27)
    var screenWidth = 430.0;

    var emitter = r_msg2_main(cls("CAEmitterLayer"), "layer");
    var kPosX = nsstr("emitterPosition.x");
    var kPosY = nsstr("emitterPosition.y");
    var kSizeW = nsstr("emitterSize.width");
    var kSizeH = nsstr("emitterSize.height");

    if (r_responds(emitter, "setValue:forKeyPath:")) {
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(screenWidth / 2.0), kPosX);
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(-50.0), kPosY);
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(screenWidth), kSizeW);
      r_msg2_main(emitter, "setValue:forKeyPath:", nsnum(0.0), kSizeH);
    }
    r_msg2_main(emitter, "setEmitterShape:", nsstr("line"));
    r_msg2_main(emitter, "setTimeOffset:", 10.0);
    r_msg2_main(
      emitter,
      "setEmitterCells:",
      r_msg2_main(cls("NSArray"), "arrayWithObject:", cell)
    );

    if (valid(bounds)) r_msg2_main(win, "setFrame:", bounds);
    r_msg2_main(win, "setWindowLevel:", 100000.0);
    r_msg2_main(win, "setUserInteractionEnabled:", 0);
    r_msg2_main(
      win,
      "setBackgroundColor:",
      r_msg2_main(cls("UIColor"), "clearColor")
    );
    r_msg2_main(r_msg2_main(win, "layer"), "addSublayer:", emitter);
    r_msg2_main(win, "setHidden:", 0);

    log(TAG + " Active (" + flakesCount + " white dots, w=" + screenWidth + ").");
  } finally {
    cleanupStrings();
  }
})();
