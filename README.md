# TINY LIFE

A whole life inside a miniature, tilt-shift 3D world. Life simulation + city builder + exploration, for Android (landscape) and any browser.

## Play
- **Web:** open `dist-web/play.html` (single file, works from disk; build it with `npm run web`).
- **Android:** `TinyLife.apk` (debug-signed, landscape, API 23+). Rebuild: `npm run build` -> `npx cap sync android` -> in `android/`: `gradlew.bat assembleDebug` with JDK 17.
- The first launch asks for your **name**, then your look and the age you start at (newborn ... adult). The name is used everywhere.

## Controls
Joystick (left) to move / crawl / pan the camera in build mode · tap anything to walk there and use it · big button = highlighted action · pinch = zoom · two-finger twist or one-finger drag = rotate · ⟲ ⟳ + − buttons · keyboard: WASD, E/Space, B build, M map, J list, I bag, C calendar, R/F rotate, P pause, 1/2/3 = 1x/2x/4x.

## What is in the game
- **Life stages:** baby -> toddler -> child -> teen -> young adult -> family -> golden years, each with its own abilities, look, quests and unlocks. Age runs on a separate *life pace* (Settings), not the calendar.
- **Time:** 24 h day/night (default 1 day = 18 real minutes, adjustable 10-30), real calendar (Mon-Sun, 12 months, leap years), 4 seasons (spring / summer / monsoon / winter), weather (sunny, cloudy, light + heavy rain, thunderstorm, fog, wind), festivals (New Year, Colours, City Day, Monsoon Fair, Harvest, Lights, Christmas) + birthdays, 1x/2x/4x + pause, sleep to skip to morning, everything saved.
- **Routines:** NPCs follow weekday/weekend schedules, shops have opening hours, buses and trains/ships/planes have timetables.
- **City builder:** gather wood/stone/bricks/metal/food/fruit/veg, place and rotate buildings (houses, shops, schools, hospitals, factories, stations, harbour, airport ...), roads, decor; construction happens in visible stages; upgrade to level 3; income bubbles; city level unlocks bigger buildings and land (Village -> Town -> City).
- **Exploration:** bus loop at home; train / ship / plane journeys to 7 destination dioramas (Industrial City, Coastal City, Island World, Mountain Town, International City, Mega City, Global World) with challenges.
- **Mini-games:** fresh pick (shopping), cooking, scrubbing, serving, sorting, class quiz, farming, chopping and mining.

## Developing
`npm run dev` is NOT needed (no server): `npm run web`, then open the file. `npx eslint src`. Headless checks (Chrome over a pipe, no port): see `tests/headless/` (`play.mjs` gameplay, `travel.mjs` name prompt + trips + destinations, `view.mjs` real touch input, `tour.mjs` screenshots, `perf.mjs` draw calls). See `ARCHITECTURE.md`.

## Release for Google Play (AAB)
`powershell -ExecutionPolicy Bypass -File scripts\release-aab.ps1` builds the web bundle, syncs Capacitor, runs `gradlew bundleRelease` and signs the `.aab` with the upload key `android\tinylife-upload.jks` (created on the first run; keytool / jarsigner ask for the password in the window, it is never stored). Output: `Documents\TinyLife-play\TinyLife-<version>-release.aab`. **Back up the .jks and its password** - Play needs the same key for every update; raise `versionCode` (and `versionName`) in `android/app/build.gradle` for every upload. Targets API 36; marked `appCategory=game` so Android 16 keeps the landscape lock on tablets. `tests/headless/release.mjs` checks the shipped bundle (run after `npm run build`).
