# The projection preset keeps its own tube current

Previously, switching Manual → Preset retained the manually selected tube current behind Advanced. With 500 mA selected, the locked preset still showed 500 mA and calculated a shorter time, although the preset mAs had already been restored. Preset now uses the existing simulated default of 200 mA and keeps the manual selector separate. The Advanced section still starts collapsed; the main console continues to show kVp and mAs, which are editable in Manual mode.

The simulation estimates time as 1,000 × mAs / mA in milliseconds. It does not model exposure time or motion when constructing the image. The change does not adjust exposure factors, dose, image formation, anatomy or positioning. The 200 mA value is an app default, not a clinical technique recommendation.

Run the browser regression on a built app with Chromium or WebKit installed:

```sh
BUCKY_BASE_URL=http://127.0.0.1:4173 node scripts/validate-tube-current-browser.mjs
BROWSER=webkit BUCKY_BASE_URL=http://127.0.0.1:4173 node scripts/validate-tube-current-browser.mjs
```

The test uses PA chest and AP elbow at 390 and 1280 CSS pixels, checks both console modes, verifies that changing mA leaves manual kVp and mAs alone, then acquires a preset radiograph. For the known-bad baseline only, `EXPECT_BASELINE=1` verifies the 500 mA leak and logs acquired image hashes for a same-browser comparison.
