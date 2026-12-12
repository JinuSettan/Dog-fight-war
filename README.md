# Dog Fight War — 3D web + Android

Two games in one:

* **WAR** – fighter jets (F-15E, MiG-29, MiG-35, F-15C). Take off from a real airport, dogfight waves of enemy jets, land again.
* **AIRLINE** – Airbus A318 with passengers. Pick a departure and a destination anywhere (Kochi → Dubai, London, New York …), board
  passengers, take off, press the autopilot (U) above 6000 ft to cruise (time-compressed), then land at the destination.
  Passenger comfort (g-forces, bank, stalls, hard landing) decides your revenue. Cabin view and window-seat view included.

**On foot:** park the aircraft (speed 0), press **E** (touch: 🚪) to step out, then walk/run/jump around the airport and the city
(WASD / stick, Shift run, Space / JUMP, mouse or finger drag to look). Walk back to the aircraft and press E to board again.
After landing, the result screen has a **Walk around** button. The character is `web/public/models/man.glb` (CC0 scan from grab3d.com,
decimated and auto-rigged by `tools/make_man.py`; walking is animated in code). No walls: you cannot enter buildings, only walk streets.

Common: real-airport runways, 3D airport buildings (terminal, tower, apron, parked jets), real 3D city tiles (with a key),
clouds, cinematic take-off / landing camera (button 🎬 or key L), phone touch controls and phone-tilt steering.

**Open world (new):** on foot you now get
* real tree meshes (`tree_1..3.glb`) and grass tufts placed by maths (noise forest patches, never on runway/roads/rooftops); Lobby → Graphics → *Trees & grass*,
* an AK-47 and a pistol (F fire, Q switch weapon, R reload, touch: FIRE / 🔫), over-the-shoulder aiming with a crosshair,
* cars: police Dodge Charger and BMW M3 Touring parked next to you and driving on roads (E = take / carjack, W/S gas-brake, A/D steer, Space handbrake, E exit),
* AI traffic and pedestrians (run them over, or shoot them); roads = procedural street grid on demo terrain, OpenStreetMap roads (fetched online) on real 3D tiles,
* zombie police officers (Lobby → Graphics → *Zombies*: New York airports / everywhere / off).
* people chat (T / 💬, needs a Talk key in Lobby → Graphics): every person has a name, remembers you (shot / ran over / carjacked = they run away from you), and a random "who did it" case (M = case file, Accuse button in the chat),
* car radio with AI-written breaking news (voice + 5 s subtitles) while driving, night mode with snow.
Known limits: no lions or forests exist in the supplied models; on real tiles the roads come from OpenStreetMap and may be slightly offset; no interiors.

```
web/       Vite + three.js game (physics, AI, HUD, lobby)
android/   WebView wrapper (APK)
.github/   GitHub Actions: builds the APK automatically
```

## 1. Real 3D buildings (pick ONE)
Without a key the game works with offline demo terrain (hills and fields) – no real buildings.

**A. Cesium ion token – free, no credit card (personal / non-commercial use, small monthly tile quota)**
1. Make a free account at <https://ion.cesium.com>.
2. *Asset Depot* → search **Google Photorealistic 3D Tiles** → **Add to my assets**.
3. *Access Tokens* → copy the default token.
4. Either paste it in the game: Lobby → Graphics → *Cesium ion token* → Apply,
   or add it as a GitHub secret named `CESIUM_ION_TOKEN` so it is built into the APK.

**B. Google Maps Tiles API key** (billing account required, free monthly credit)
1. Google Cloud Console → new project → enable **Map Tiles API** → Credentials → create API key (restrict it to Map Tiles API).
2. Paste in Lobby → Graphics → *Google Maps Tiles API key*, or add the secret `GOOGLE_MAPS_API_KEY`.

Attribution (Google / Cesium) is shown in the game as required by their terms.

## 2. Get the APK
1. Put this repo on GitHub. Actions tab → **Build Android APK** → Run workflow (it also runs on every push).
2. Open the finished run → **Artifacts → DogFightWar-apk** → install the `.apk` on your phone.

## 3. Run on PC
```
cd web
npm install
echo VITE_CESIUM_ION_TOKEN=your_token > .env     # or VITE_GOOGLE_MAPS_API_KEY=...
npm run dev
```
`npm test` runs the flight-physics tests.

## RISE OF THE UNDERWORLD (New York start)
Lobby → **▶ RISE OF THE UNDERWORLD · NEW YORK**: studio title cards, a street incident, then you are on a Manhattan avenue (procedural city; with a Google/Cesium key the real 3D map shows instead).
- **E** next to the jet boards it. The avenue is long enough to take off; dogfights happen in New York airspace.
- **E in the air = bail out** → free fall, parachute opens low (or press **Space** / CHUTE). A new jet is delivered after you land.
- **Z = nuclear bomb** (B-2 carries 4, F-15E/MiG-29 carry 1; button NUKE on touch). Blast wave destroys the city and anything near.
- Crimes (killing civilians, running people over, carjacking, shooting police) → **police** shoot to kill. Treason (5 civilian kills, killing a soldier, nuke) or 4+ stars → the **army**. Killing enemy jets/zombies is never a crime.
- Trees now grow only in forests, not on roadsides or in cities.

## Controls
Keyboard: arrows pitch/roll, A/D rudder, W/S or Shift/Ctrl throttle, Space gun, M missile, X flares, G gear, F flaps, B brakes,
V airbrake, C camera (chase / cockpit / far, airliner: cabin / window seat), L cinematic camera, U airliner autopilot (press again to skip to approach),
T target view, N next target, H HUD, Y re-centre phone tilt, P/Esc pause. Mouse or finger drag = look around.
Touch: left stick, right throttle slider and buttons. Lobby → Controls → *Tilt steering* flies by tilting the phone.

## Airport alignment
Map tiles are not perfectly aligned with the virtual runway everywhere. Lobby → Departure has along / sideways / heading / ground
sliders; they are saved per airport.

## Troubleshooting
* Flat green ground: no key or tiles failed → check the status chip in Lobby → Graphics.
* Low FPS on phone: Lobby → Graphics → resolution Auto, Map detail Low.
* Build failing: open the failed step in the Actions log.

## CUBE STREET ENGINE / Street View mode
Use **Lobby → 🚗 CUBE STREET ENGINE · PRIVATE DRIVE** to open the private driving simulator directly, or press **I** (or the 📍 button while on foot), or use **Lobby → Airport → 📍 Street View**. The lobby shortcut uses the saved Google Maps API key and opens Street View at the currently selected airport. If no key is saved, it opens Lobby → Graphics so you can add one. Google's own Street View viewer opens in an overlay with a coverage map below.
The BMW M3 cockpit overlay reuses the interior and window materials from `models/props/car_m3.glb`; **COCKPIT ON/OFF** toggles it over the panorama. Hold **🚗 GAS** to drive between mapped panorama checkpoints; use **◀ / ▶** to steer the Street View heading and **BRAKE** to slow down. Keyboard: **W / ↑** accelerate, **S / ↓** brake, **A / ←** and **D / →** steer. The private driving controller runs its fixed-step simulation and camera calculations at 120 Hz (while the browser controls actual display refresh) and smoothly adjusts the official Street View camera zoom according to vehicle speed; steering pans the official camera POV. These are viewer camera commands, not extracted or generated image frames, and the browser controls the final display refresh rate. Movement still advances between discrete Google Street View links, so it is a checkpoint-based simulator, not continuous 3D road physics. The cockpit is a separate transparent 3D overlay, not a reconstructed or composited Google Street View vehicle. Paste `lat, lon` (or a Google Maps link) to jump anywhere, and **🚶 Drop me here** to put your character at that spot on the 3D map.
Needs the **Maps JavaScript API** enabled for your Google key (Google Cloud console → APIs & Services). Street View imagery stays inside Google's own viewer; the controller does not download, extract, alter or re-host panorama imagery.

## Player character (CC4 "Biker") and weapon grips
- `web/public/models/people/hero.glb` is the supplied Character Creator 4 FBX, converted without changing its look (same meshes and textures, vest alpha cut-outs kept, textures ≤ 1024 px). The 101 CC4 joints were folded into 15 body bones + 30 finger bones with identity orientation so the game's rig code works. It is the default player (`people.json` → `biker`).
- `src/grip.js`: two-bone IK puts both hands on the weapon and curls the fingers; the torso turns into a bladed stance and the head keeps looking at the target. Gun pitch follows the camera aim.
- Fixed: the AK model's muzzle pointed backwards (it faced -Z).
- Animation is **procedural** (idle/walk/run/jump), not motion-capture. Real clips (Mixamo, Rokoko…) are not bundled; they need an Adobe/Rokoko login to download.
