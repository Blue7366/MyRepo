// @param: switch | enabled | Enable Snow | true
// @param: slider | numSnowflakes | Snowflake Count | 160 | 20-400
// @param: slider | flakeScale | Flake Size | 0.35 | 0.05-1.0
// @param: slider | fallSpeed | Fall Gravity | 20.0 | 5.0-60.0
// @param: slider | wind | Wind Drift | 5.0 | -30.0-30.0
// @param: color | flakeColor | Snow Color | #FFFFFF
// @param: text | customImagePath | Custom PNG Path (Optional) | 

(() => {
  if (!r_pref_bool("enabled")) {
    log("[Snoverlay2] Disabled in preferences.");
    return;
  }

  function nsstr(str) {
    return r_msg2(r_class("NSString"), "stringWithUTF8String:", str);
  }

  function nsnumDouble(val) {
    return r_msg2(r_class("NSNumber"), "numberWithDouble:", val);
  }

  function nsnumBool(val) {
    return r_msg2(r_class("NSNumber"), "numberWithBool:", val ? 1 : 0);
  }

  function parseHexColor(hex) {
    if (!hex || typeof hex !== "string") hex = "#FFFFFF";
    hex = hex.replace("#", "").trim();
    if (hex.length !== 6) hex = "FFFFFF";
    var r = parseInt(hex.substring(0, 2), 16) / 255.0;
    var g = parseInt(hex.substring(2, 4), 16) / 255.0;
    var b = parseInt(hex.substring(4, 6), 16) / 255.0;
    return r_msg2(
      r_class("UIColor"),
      "colorWithRed:green:blue:alpha:",
      r,
      g,
      b,
      1.0
    );
  }

  // Generate a circular snowflake UIImage in-memory using CoreImage / UIImage
  function createSnowflakeCGImage(uiColor) {
    var customPath = r_pref_str("customImagePath");
    if (customPath && customPath.length > 0) {
      var diskImg = r_msg2(
        r_class("UIImage"),
        "imageWithContentsOfFile:",
        nsstr(customPath)
      );
      if (diskImg && diskImg !== "0x0") {
        return r_msg2(diskImg, "CGImage");
      }
    }

    // Build a soft white circle using CIFilter (CIRadialGradient) -> CIContext -> CGImage
    // Avoids needing C-function calls like UIGraphicsBeginImageContext
    var filter = r_msg2(
      r_class("CIFilter"),
      "filterWithName:",
      nsstr("CIRadialGradient")
    );
    r_msg2(filter, "setDefaults");

    var vecCenter = r_msg2(r_class("CIVector"), "vectorWithX:Y:", 16.0, 16.0);
    var c0 = r_msg2(r_class("CIColor"), "colorWithCGColor:", r_msg2(uiColor, "CGColor"));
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
    r_msg2(cropFilter, "setValue:forKey:", outputCI, nsstr("inputImage"));
    r_msg2(cropFilter, "setValue:forKey:", cropRect, nsstr("inputRectangle"));
    var croppedCI = r_msg2(cropFilter, "outputImage");

    var ciCtx = r_msg2(r_class("CIContext"), "contextWithOptions:", 0);
    var extent = r_msg2(croppedCI, "extent");
    return r_msg2(ciCtx, "createCGImage:fromRect:", croppedCI, extent);
  }

  r_msg2_main(r_class("NSObject"), "class"); // Ensure main thread bridge is warm

  // Find active UIWindowScene (iOS 13+) or fallback to UIScreen bounds
  var app = r_msg2(r_class("UIApplication"), "sharedApplication");
  var screen = r_msg2(r_class("UIScreen"), "mainScreen");
  var bounds = r_msg2(screen, "bounds");

  var win = 0;
  if (r_responds(app, "connectedScenes")) {
    var scenes = r_msg2(app, "connectedScenes");
    var sceneArr = r_msg2(scenes, "allObjects");
    var count = r_msg2(sceneArr, "count");
    for (var i = 0; i < count; i++) {
      var scene = r_msg2(sceneArr, "objectAtIndex:", i);
      if (r_responds(scene, "activationState")) {
        var allocWin = r_msg2(r_class("UIWindow"), "alloc");
        win = r_msg2_main(allocWin, "initWithWindowScene:", scene);
        if (win && win !== "0x0") break;
      }
    }
  }

  if (!win || win === "0x0") {
    var allocFallback = r_msg2(r_class("UIWindow"), "alloc");
    win = r_msg2_main(allocFallback, "initWithFrame:", bounds);
  }

  r_msg2_main(win, "setFrame:", bounds);
  r_msg2_main(win, "setWindowLevel:", 100000.0);
  r_msg2_main(win, "setUserInteractionEnabled:", 0);
  r_msg2_main(
    win,
    "setBackgroundColor:",
    r_msg2(r_class("UIColor"), "clearColor")
  );

  // Configure CAEmitterCell (matches XMASFallingSnowView.m)
  var flakesCount = Math.floor(r_pref_num("numSnowflakes") || 160);
  var scale = r_pref_num("flakeScale") || 0.35;
  var gravity = r_pref_num("fallSpeed") || 20.0;
  var wind = r_pref_num("wind") || 5.0;
  var uiColor = parseHexColor(r_pref_str("flakeColor"));
  var cgFlake = createSnowflakeCGImage(uiColor);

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

  // Configure CAEmitterLayer
  var emitter = r_msg2(r_class("CAEmitterLayer"), "layer");
  var screenWidth = r_msg2(r_msg2(screen, "valueForKeyPath:", nsstr("bounds.size.width")), "doubleValue") || 430.0;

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

  // kCAEmitterLayerLine == @"line"
  r_msg2(emitter, "setEmitterShape:", nsstr("line"));
  r_msg2(emitter, "setTimeOffset:", 10.0);

  var cellsArr = r_msg2(r_class("NSArray"), "arrayWithObject:", cell);
  r_msg2(emitter, "setEmitterCells:", cellsArr);

  var rootLayer = r_msg2_main(win, "layer");
  r_msg2_main(rootLayer, "addSublayer:", emitter);
  r_msg2_main(win, "setHidden:", 0);

  log("[Snoverlay2] Snow emitter active (" + flakesCount + " flakes).");
})();
