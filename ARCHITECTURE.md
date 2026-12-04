# TINY LIFE - architecture notes (living document)

Miniature / tilt-shift 3D life sim + city builder + exploration. Landscape Android (Capacitor 6), Three.js 0.170 + Vite.
Rules from the user's memory: NO local servers/ports. Verification = eslint, vite build, Node smoke test, and headless Chrome over a PIPE
(user approved 2026-11-21). Game opens from `dist-web/play.html` (single file, file://).

## Three systems (user's requirement)
1. Life simulation - baby -> toddler -> child -> teen -> young adult -> adult/family -> elder. Player walks, enters shops, boards vehicles.
2. City builder - collect resources, place/upgrade buildings, roads, decor; progressive construction (layers pop in).
3. Exploration - bus (home loop), train / ship / plane to 7 destination dioramas; world ladder of 10 locations.

## Time (user spec 11, added mid-build)
- Clock: 24 h continuous, DEFAULT 1 game day = 18 real minutes (1080 s), adjustable (10/15/18/20/30). Speed 1x/2x/4x + pause.
  Real calendar from Mon 3 Mar 2025 (Date.UTC based -> weekday, month lengths, leap years). HUD: weekday, date, month, year, time.
- Seasons by month: spring Feb-Apr, summer May-Jul, monsoon Aug-Oct, winter Nov-Jan (data in sim/season.js).
- Weather states: sunny, cloudy, light rain, heavy rain, thunderstorm, fog, windy (season-weighted, smooth blends, saved).
- Festivals: New Year, Colours (spring), City Day, Monsoon Fair, Harvest, Festival of Lights, Christmas + player birthdays (each age tick).
- AGING IS DECOUPLED from the calendar (a calendar year would be ~110 real hours). `life pace` setting: seconds per age-year
  (Slow 150 / Normal 90 / Fast 45 / Frozen). Birthday party on every age tick. Pause stops aging; sleep-skip does not age.
- Sleep skips to next morning: fast-forward sim with substeps (NPCs keep running).
- Shops have open hours (weekday vs weekend), NPCs follow role schedules (child/worker/elder/shopkeeper/family), bus + trains/ships/planes have timetables.
- Sky: background gradient + sun/moon discs + stars live in the tilt-shift composite shader (visible when zoomed out / on journeys);
  lighting colour/direction/shadows follow the hour; windows + street lamps glow by schedule; HUD has a sun/moon arc.

## Source layout (src/)
- core/: util, events, save, input (joystick + taps + pinch/twist), camera (iso rig), post (tilt-shift pipeline), audio (procedural + ambience)
- gfx/: mat (palette, Batch merge-with-vertex-colour + baked AO), instances, props, person (chibi rig), buildings (generators), vehicles, ground, sky (light rig, clouds, rain, puddles, fireworks), labels (DOM projection)
- data/: stages, items, buildings, worlds, jobs, quests
- sim/: clock, season, weather, festivals, schedule, life, economy, build
- world/: grid (0.5 cell, A*), world, nodes (resource nodes + pickups), npc, bus, home (village layout), destinations, journey
- ui/: ui (HUD + panels), minigames, style.css
- main.js: boot + game loop. Debug handle `window.__TL = { G }`.

## Conventions
- World units: tile = 1.0, grid cell = 0.5. Adult person ~0.95 tall. Camera perspective FOV ~20 deg, pitch ~40 deg.
- Buildings: local coords centred on footprint, door on local +z, rotation r*90deg (`rotXZ`). Layers base/body/inside/roof/deco appear progressively when constructing.
- Materials: shared vertex-colour standard material (`M.vc`), foliage/ground materials tinted per season, per-building window material clones (night glow).
- three r155+ light units: multiply Hemisphere/Directional intensities by Math.PI.
- Never `Object.assign(obj.position, ...)` (read-only).

## Status (2026-11-22)
Built and verified (lint 0 errors; headless Chrome over a pipe: tests/headless/play.mjs 25/25, travel.mjs, view.mjs real touch, tour.mjs screenshots):
- Engine: tilt-shift pipeline, iso camera, joystick + tap-to-interact + pinch/twist, procedural audio (SFX, music, birds, crickets, rain, wind, thunder).
- Time system (spec 11): clock/calendar/seasons/weather/festivals/schedules, sky rig (sun/moon/stars/lighting/lamps/windows), rain + puddles + wet roads, fog, wind sway, lightning, fireworks, HUD calendar + speed/pause, sleep-skip, save/load of date/time/weather.
- Life: name prompt first, 5 stages, needs, daily list, goals, relationships, wardrobe, birthdays.
- City: 22 buildable types + decor + roads, staged construction, upgrades, demolish, income, warehouses, city levels, expansion tiers.
- World: village layout, ~10 residents with routines, bus loop, resource nodes, farm plots, festival decor, occlusion cutaway.
- Travel: train/ship/plane journey cutscenes, 7 destination worlds, timetable waits, challenges, return home.
- Android: Capacitor project (landscape, immersive, back button, icon, splash), debug APK built.
Not verified (needs a real phone): GPU speed/thermals, touch feel, audio by ear, battery. Quality tiers (Auto/Low/Med/High) + dynamic resolution exist to cope; Low skips shadows.
Ideas not built: more life events (marriage/kids beyond NPC family), maintenance tasks for elders, more jobs, interiors for school/hospital, Play Store signing.

## Phone-readiness pass (2026-11-22, measured in headless Chrome, no real device)
- Layout audit (`tests/headless/layout.mjs`, 640x300 ... 1024x460): top bar is one flex row, touch targets >= 38 px (speed buttons have expanded hit areas), no HUD overlaps, panels fit at 640x300 with a 36 px close button; 7 menu buttons -> 5 + "More"; tap the clock = calendar, tap the profile = people.
- CPU (`profile.mjs`, 4x throttle): game logic per frame 11.0 ms -> 5.0 ms after trimming (interact.nearest throttled, NPC look refresh staggered, cutaway math idle-skipped, particle uploads skipped when empty, sky rig at 30 Hz). Heap flat at 28 MB over a 45 s soak (`device.mjs`).
- Render cost per tier at 915x412 @ 2.6 DPR: low 124 calls / 0.36 MP / no MSAA / no shadows; med 243 calls / 0.85 MP / 2x MSAA; high 1.5 MP / 4x MSAA. Auto never picks high on phones.
- Battery/heat: 60 fps cap (120 Hz phones), 30 fps while a menu/title covers the world or in Settings > Battery saver, audio suspended when the app is hidden.
- Audio (`audio.mjs`, offline render): found + fixed an always-on cricket drone, thunder/worst-case clipping (master limiter added), and 20-28 dB quiet UI sounds (per-sound boost). All SFX now -11.6 to -17 dB peak, no clipping.
- Glitches fixed: two NPCs sharing one chair (seat claims), seated characters sinking into sofa/chairs (seat height minus hip height), small kids hidden behind sofa/chair backs (lower backs + camera swings to the front while sitting), birthday balloons floating in front of the indoor camera.

## Full QA pass + fixes (2026-11-22, headless Chrome over a pipe, no real device)
Suites in tests/headless: e2e1 (boot, baby, panels, settings), e2e2 (all life stages, activities, mini-games), e2e3 (resource nodes, shops, all 21 building types through the real build mode, decor/roads), e2e4 (clock/speed/pause/skip, calendar + leap year, 6 phases, seasons + crop speed, 7 weather types + gameplay hooks, 7 festivals + tokens + stall, NPC routines, shop hours, bus times), e2e5 (save/load round trip, corrupt/older saves, random-action soak with invariants + heap check), spotrot (every building x 4 rotations: every interaction spot reachable on foot from the door). Debug helpers: dbg2/3/4 (collision map, block rects, flood-fill), dbgplace/dbgexp.
Bugs found by the pass and fixed:
- House bathroom was a one-cell corridor (partition rasterised to 2 cells): sink/shower unreachable. Partition moved to x=0.75 (one grid cell), room is now 1.5 wide. Rule: wall-like blocks should sit inside ONE grid cell (centre on an odd multiple of 0.25).
- `Grid.nearestFree` sampled rings at 0.5 steps and missed standable cells (spots inside furniture, one-cell gaps): now returns the point itself or the closest free CELL CENTRE. Fixes tap-to-walk to the table, grocery work counter, etc.
- Station: second block split the whole platform and the door point was on the rails side. Now a rail-strip block only; door in the building front.
- `canPlace`: no check that a door has room. Now buildings (and fountains) need open ground in front of the door (trees there are cleared like the ones under the footprint) and nothing may be placed in front of an existing door.
- Festival stall collision was never released (invisible wall after every festival): tracked cells, released in `FestivalSystem.clear()`.
- Pickups: gentler fling (0.7-1.9) and magnet radius 3.2 so dropped fruit is collected; storage surplus after a warehouse is demolished is kept (cap only limits adding).
Invariant checker (`__check` in e2elib): player/NPC positions finite, on land and out of solids, needs 0..100, age sane, inventory not above the highest cap ever seen, building grid ownership, interactables positioned.

## ASMR soundscape (2026-11-22)
Soft, close, warm nature sound instead of beeps: `src/core/asmr.js` renders (plain sample loops, lazily, no assets) 7 bird calls (tweet, trill, cheep, dove, koel, warble, fee) x 3, 3 voice kinds (man/woman/child formant murmur) x 6, a stereo rain-patter loop, bubble-like drip loop, monsoon frogs and a room impulse. `core/audio.js` plays them with random pan / pitch / distance through a soft convolution reverb: dawn chorus by season, answering birds, distant chatter that follows how many people are near (`Game.crowdNear()`), a voice murmur when you talk to someone, rain = hush bed + patter + drips (muffled low-pass + a roof hush indoors), leaf rustle in wind, frogs on monsoon nights, thunder as a slow far rumble, sparse sine-bell music, SFX low-passed at 7 kHz. Checked offline: spectrograms (`asmr-spec.mjs`) and the real engine (`asmr-engine.mjs`: all 42 buffers render, events audible, indoor birds ~8 dB quieter, no clipping). Not heard on a phone.

## Second QA round: whole life, travel, visuals, people (2026-11-22)
New suites: lifebot (one continuous life newborn -> 82 through the real interaction system: all 5 stages in order, 82 birthdays, 20 save/load round trips, builds, expansion), e2e6 (train/ship/plane to all 7 destinations from player-built station/harbour/airport: gating by stage/missing hub/weather, map card -> walk to hub -> timetable wait -> fare -> journey -> challenge -> return home), crowd (staff + collisions), babycare, gallery.mjs (contact sheets of every character form x pose and every building incl. level 3 and interiors; look at tests/headless/shots/gallery), dbg* helpers.
Bugs found and fixed:
- Map panel "Travel" / "Return home" did nothing: `Travel.request` refused to run while ANY overlay was open, and the map is an overlay. It now closes panels first.
- Tap-to-walk stalled next to walls: string-pulled routes had zero clearance (waypoints tolerance 0.28 let the walker drift off the exact corner line). Shortcuts now keep 0.1 clearance and a stalled walk re-plans once.
- Farm crops were lost on save/load (`Building.serialize` did not store plot state): now stored and restored (`savedPlots`).
- Corrupt save: title offered Continue and started a nameless life: `Save.quarantine()` keeps the text under `.corrupt` and starts clean.
- Upgrades were invisible for 15 of 17 upgradable types: `upgradeFlair` (buildings.js) adds flagpoles + planters (L2) and gold-topped poles, lanterns and a red carpet (L3); houses / apartments already grow floors.
- Babies were refused "Brush teeth" etc. with no parent around: parents stay home while the child is a baby and `Activities.parentCare` makes one walk over, lift the baby (carried on the hip), carry it to the sink / bath / sofa / table, do the task and put it down.
- NPCs could spawn on top of each other; seated NPCs stood up (talk pose) inside the sofa; parents stood inside the kitchen counter; the nearest-free-cell search now returns free CELL CENTRES.
People (src/world/staff.js + NPCManager.syncStaff): every finished building gets the people it needs (cashiers, baristas, waiters, teachers, doctors, factory / warehouse workers, station / harbour / airport staff, gardener, playground helper, farmer; houses / apartments get residents). They are derived from the buildings (never saved), stand at a post beside the main spot (or behind the counter), work the opening hours (always-open places use a day shift), go off duty by walking into the building, and appear / disappear as buildings are built, upgraded or demolished. Priority: one staff member per building first, extras later; cap 18 derived people, 34 NPCs in all.
Collisions: `Player.separateFromPeople` pushes the player and any free NPC apart to arm's length each frame (seated / carrying people do not move; shoved NPCs walk back to their post); NPC-NPC push-apart is 2.5x stronger.

## Third round: playground, bike, car, traffic, guide, tasks (2026-11-22)
New suites: rides (playground rides + bench seating + traffic), driving (car steering), guide (per-age tasks + guide arrow), umbrella.mjs / bikeshot.mjs / benchshot.mjs / benchsweep.mjs (visual contact sheets in tests/headless/shots/gallery), dbgcars*.mjs (traffic traces).
- Umbrella (gfx/person.js `_makeUmbrella`): striped canopy centred over the head on a visible pole held in the hand (chest height), attached to the torso (not the swinging arm); the arm holds still, the cane is hidden while an umbrella / bike / car needs the hands.
- Playground (gfx/buildings2.js + `Activities.playRide`): nothing moves by itself any more; two swing seats, a slide with a ladder and a seesaw are real rides (`timed({follow})` carries the person along a moving seat: she SITS on the swing and swings with it, climbs the ladder, sits on the tower roof, slides down sitting; seesaw end rocks), then everything settles back to rest.
- Sitting: people sit ON seats, not in them: `snapOf` and NPC `seatH` lift by the thigh thickness (0.055 x scale). Checked at ages 4-70 on the park bench.
- Bike (gfx/vehicles.js `makeBike`, `Player.poseBike`): the bike was adult-sized (0.6 wheels) for 0.27-leg riders; now a small bike (saddle 0.27) with crank + pedals, handlebar + grips, scaled by the rider; the rider's hips sit on the saddle, feet follow the pedals and hands hold the grips (limb "IK" = point + stretch).
- Car (`Player.driveCar`): steers (turn rate depends on speed, slows in sharp turns, reverses when the stick is pulled behind, inertia, brakes for people / traffic ahead); collision radius stays 0.24 because roads are one tile wide; people are pushed away using a car-sized footprint (`separateFromPeople` circles).
- Traffic (world/bus.js): ambient cars and the bus stop for anybody in front (box 0.7-0.75 wide; the passenger waiting for the bus is ignored; NPCs standing in the road > 5-6 s are nudged aside), cars keep spacing along the route (brake from 3.4, never closer than 1.4) and give way at crossings by car number (waiting only ever goes from higher to lower numbers: no deadlocks).
- Tasks (sim/quests.js): routines per age band (baby / toddler / child / teen / young adult / family / golden) x weekday / Saturday / Sunday, re-rolled when a birthday moves you into a new band; new task events ride (swing/slide), bench, bike, drive.
- Guide (sim/guide.js): the first unfinished task (or the one picked with "📍 Show me" in the Tasks panel) gets a bobbing arrow + floor ring over the thing to use (or over the neighbour / parent), a label ("Tap: Brush teeth"), an edge-of-screen arrow with the distance when it is off-screen, and a "how to" hint line under every task; on/off toggle in the Tasks panel (Save.settings.guide).

## Fourth round: the shower (2026-11-22)
Report: "for take shower it wont move forward near the shower". Cause (found from the screenshot + a path/occupancy probe, tests/headless/dbgshower*.mjs): the bathroom walkway is only ~1.25 wide (x 1.25-2.5), the stall was a solid 0.96 block behind a full-height glass wall, and the old job just stood her beside the glass with a progress bar - nothing led her in.
- Stall (gfx/buildings.js `F.shower`): tray + back screen + glass on the BACK half of the west side only (the front half is the doorway, 0.65 wide), pipe with an arm and head over the tray, running water (`m.fx.shower`: 44 translucent streaks, visible only while somebody showers); the kitchen-side partition is now a low ledge (0.5) so the person is not hidden behind it.
- `Activities.playShower` (timed + follow): from wherever she stands she walks to the doorway (x 2.62, z -0.95), steps up onto the tray (y +0.1), washes (new `wash` pose: both hands scrubbing the hair, facing the back wall, water + sound), steps down, and walks back to where she started. A cancelled shower puts her on free floor beside the stall (release -> nearestFree).
- `Player.snap(..., {speed})` + `snapSpeed`: a scripted walk animates the legs; `timed({follow})` passes `speed` through. A baby is still bathed in a parent's arms (care flow, plain timed job).
- Test: tests/headless/shower.mjs (13 checks + contact sheet shots/gallery/shower.png).

### Fourth round, continued: standing up from a seat + the fountain (2026-11-22)
- Standing up (`Activities.release`, `Player.stepOff`): reports "she sits correctly but once the task is done it glitches" - the trace (tests/headless/dbgstand.mjs) showed she was released exactly at the seat position, i.e. standing INSIDE the bench (a bench is a prop, its cells are free so nothing moved her) with the seat-height drop on top. Now, when the released pose was `sit`, she steps out to the first free spot of: 0.62 in front, 0.62 behind, diagonals, 0.7 to the sides, 0.9 front/back, 1.0 sides (each snapped to the nearest free floor cell within 0.35, at least 0.45 from the seat, same room) - front first for benches/sofas, side or back for a chair pulled up to a table. The body is eased from the seat to there over 0.3-0.6 s (`stepOff`, smoothstep, legs walk). Swing / seesaw now slow to rest during the last 1.2-1.4 s so she gets off a still seat. Beds (pose `sleep`) keep the old nearest-free-floor behaviour. NPCs sitting on furniture were not changed. Test: tests/headless/standup.mjs (8 checks + shots/gallery/standup.png).
- Fountain (`fountainMesh` in gfx/buildings2.js): the pool surface was coplanar with the basin's top face, so it z-fought into shimmering streaks; and `userData.anim` was never called, so nothing moved. Rebuilt: pool bed 0.26 < water 0.32 < rim 0.385 (torus rim), upper bowl 1.04 < 1.06 < lip 1.11; a 16-drop jet that rises and falls into the upper bowl, a 60-drop spill from the lip into the pool (one InstancedMesh, matrices recomputed analytically each frame), a veil (open cone with a scrolling streak canvas texture) and 5 ripple rings; dimmer at night. Wired with `m.anim.push` in both `park` and `fountain` models (the unwired call was the first test failure). ~9 draw calls per fountain. Test: tests/headless/fountain.mjs.

### Fourth round, continued: the "flaky" checks were investigated (2026-11-23)
Request: "check even that" (the tree-tap check that failed only in full runs). Findings, in the order they were proven:
- **Real touch taps in headless Chrome**: software rendering runs ~3 fps (frames 330-480 ms) and CDP acknowledges every touch event per frame, so `touchStart / sleep(60) / touchEnd` is a 550-1000 ms press; `Input` measured a tap with `performance.now()` in the handlers against `TAP_MS` = 380, so every tap was dropped (dbgtap2.mjs showed handler gaps 550-1100 ms, and the same taps work when start/end are sent back to back). Tests now send a tap as `Promise.all([touchStart, touchEnd])` (view.mjs `tap`), and the dish-scrubbing stroke as one batch per row (e2e2 `scrub`: 168 awaited moves outlasted the mini-game).
- **Product hardening that came out of it** (tests/headless/taps.mjs, 8 checks): `core/input.js` measures a tap from the events' own `timeStamp`s (`stamp(e)`), so a long frame between the two handlers (slow phone, GC hitch) can no longer turn a quick tap into a lost one; and `Player.update` lifts a person who is wedged inside something solid (building put down on her, a teleport into a bush or furniture, a regrown tree) to the nearest free floor after 0.4 s - before, no direction was free so she could never walk out ("won't move forward"). Never fires in normal play: anything reachable by walking is free for her radius.
- **Farm harvest check** (e2e2): not a game bug - the test stood the player 3.7 units from a back-row plot (the crop beds are solid blocks; the free floor is the strips around them), so the thrown-out vegetables landed beyond the 3.2 magnet radius. At the free cell a tap would really walk her to (1.3 from the plot) 10/10 harvests collect everything.

### Fourth round, last loose ends (2026-11-23)
- Residents getting up (`NPC.standUp`, `NPC.stepVisual`; shared `Grid.standUpSpot(x, z, yaw)` which `Activities.release` now uses too): an NPC leaving a sofa / chair (setGoal -> goTo, or being called to the baby in `startCare`) steps to the first free spot in front of / behind / beside the seat (same room, >= 0.45 from the seat) with the same eased slide as the player instead of walking off from inside the furniture. The slide offset is applied the instant it is created, so a call from outside `update()` cannot pop for a frame.
- Shower doorway (`Player.separateFromPeople`): while she is on a scripted walk or washing (`snapped` with `snapSpeed > 0` or pose `wash`) she is not pushed, but free people within arm's length are moved aside (1.2x the overlap, `bumped = 4` so they do not walk straight back); sitting people and carers stay put.
- Pickups (`world/nodes.js`): the sideways drag was `*= 0.98` per FRAME, so a 10 fps phone threw things ~1.5x as far as a 60 fps one; now `0.98^(dt*60)`. Test (polish.mjs): landing distance 0.92 / 0.93 / 0.90 / 0.88 at 60 / 30 / 20 / 10 fps.
- Test: tests/headless/polish.mjs (8 checks).
- Bus held up for good by somebody at its stop (found while chasing the flaky "can board the bus" check; tests/headless/dbgbus*.mjs): the bus stops for anybody inside a 0.75-wide box ahead of it, and the stop's standing spot is only 1.0 beside the lane, so a resident's push-apart (0.25-0.5) put the player "in the lane" and the bus waited for her indefinitely (a blocker tally showed PLAYER for the whole 40 s). `BusSystem.blocker` now uses a 0.5 half-width for the PLAYER within 1.8 of a stop (the kerb); the road itself still stops the bus (polish.mjs section 4: 1.0 / 0.7 beside the lane = it arrives and opens; 0.3 / 0.2 = it waits). Also fixed in passing: two residents standing up from the same sofa stepped onto the same floor cell (e2e5 invariant) - `standUpSpot(.., taken)` now skips spots occupied by anybody else; the player's stand-up avoids residents too.

## Release review (2026-12-03)
Code review before the first Play bundle; changed: (1) `android:appCategory="game"` (Android 16 ignores the landscape lock on sw600dp+ screens for non-games); (2) test handles `window.__TL` only in the browser test build (vite `define __DEV_HOOKS__`: false for the app, true for dist-web); (3) the start-up guard in index.html shows a friendly card with Restart for real errors (`window.__showError`, used by game.js boot / frame catches) and a self-removing "still building the town" note after 9 s instead of a red stack-trace box (error only after 45 s); (4) version 1.0.0; (5) 21 lint warnings -> 0; (6) scripts/release-aab.ps1 builds + signs the AAB (user types the key password; nothing stored); .gitignore for keys. Test: tests/headless/release.mjs boots the shipped dist bundle (no hooks, no error card on healthy start, card + Restart on error, manifest/version/target checks).
Looked at and left alone: ~300 draw calls in the home view (13 residents are ~half; blob shadows for residents on medium quality would save about a quarter but changes the look), R8/minify off (needs a device test), the name "Tiny Life" is also an existing PC life sim (Ellpeck Games) - check before listing.
Headless harness (2026-12-03): after Chrome updated to 158, the software renderer (SwiftShader) stopped delivering requestAnimationFrame after "sleep until morning" (CSS fade frozen at 0.985, tests waiting on real time failed; the previous build failed the same way). On the real GPU (ANGLE D3D11, AMD) the same build holds 60 fps through sleep and wake, so lib.mjs now uses `--use-angle=d3d11` by default (`TL_ANGLE=swiftshader` to force software). Probes: tests/headless/dbgraf*.mjs.
