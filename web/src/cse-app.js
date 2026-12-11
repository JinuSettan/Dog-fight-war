import { CubeStreetEngine } from './cube-street-engine.js';
import { StreetView, parseLatLon } from './streetview.js';

const $ = (id) => document.getElementById(id);
const engine = new CubeStreetEngine({ fps: 30, maxForwardSpeed: 18, maxReverseSpeed: 4, acceleration: 5.5, braking: 10, drag: 1.8 });
const viewer = new StreetView({ root: $('viewerShell'), pano: $('pano'), map: $('map'), msg: $('status') });
let last = performance.now(), raf = 0, steer = 0, moveTimer = 0, cameraMode = 'first-person';
let lastPanoStep = 0;

function status(message) { $('status').textContent = message; }
function setHold(button, down) {
  const on = (event) => { event.preventDefault(); button.classList.add('active'); down(true); };
  const off = () => { button.classList.remove('active'); down(false); };
  button.addEventListener('pointerdown', on);
  for (const name of ['pointerup','pointercancel','pointerleave']) button.addEventListener(name, off);
}
function animate(now) {
  const dt = Math.min((now - last) / 1000, 0.1); last = now;
  const state = engine.update(dt);
  $('speed').innerHTML = Math.round(Math.abs(state.speed) * 3.6) + ' <small>km/h</small>';
  // Street View is advanced only through its official panorama API viewer.
  // Checkpoint hops are paced by simulated vehicle speed; this is not 30 unique road images per second.
  if (Math.abs(state.speed) < 0.2) {
    if (moveTimer) { clearInterval(moveTimer); moveTimer = 0; }
  } else if (!moveTimer && viewer.pano) {
    const period = Math.max(900, 9000 / Math.max(1, Math.abs(state.speed)));
    moveTimer = setInterval(() => {
      if (Math.abs(engine.snapshot().speed) > 0.2) viewer.stepForward();
    }, period);
  }
  if (viewer.pano) {
    const pov = viewer.pano.getPov();
    const target = (pov.heading + steer * 0.9 + 360) % 360;
    viewer.pano.setPov({ heading: target, pitch: pov.pitch });
  }
  raf = requestAnimationFrame(animate);
}
function startLoop() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(animate); } }

$('start').addEventListener('click', async () => {
  const key = $('key').value.trim(), point = parseLatLon($('location').value);
  if (!key) { status('Enter your Maps JavaScript API key.'); return; }
  if (!point) { status('Location format: latitude, longitude'); return; }
  $('start').disabled = true;
  $('map').classList.remove('hidden');
  const ok = await viewer.open(point.lat, point.lon, key);
  $('start').disabled = false;
  if (ok) { $('setup').hidden = true; status('Street loaded. Hold ACCEL to drive between available panorama links.'); startLoop(); }
});
setHold($('gas'), (down) => engine.setControls({ throttle: down ? 1 : 0 }));
setHold($('brake'), (down) => engine.setControls({ brake: down ? 1 : 0 }));
document.querySelectorAll('[data-steer]').forEach((button) => setHold(button, (down) => { steer = down ? Number(button.dataset.steer) : 0; engine.setControls({ steer }); }));
$('camera').addEventListener('click', () => {
  cameraMode = engine.toggleCamera();
  $('camera').textContent = cameraMode === 'first-person' ? 'COCKPIT' : 'PANORAMA';
  status(cameraMode === 'first-person' ? 'Cockpit-style panorama view.' : 'Panorama view. A true exterior chase-camera vehicle model is planned for a later milestone.');
});
window.addEventListener('pagehide', () => { if (moveTimer) clearInterval(moveTimer); if (raf) cancelAnimationFrame(raf); viewer.close(); });
