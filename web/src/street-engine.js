// Private Street View driving controller.
// Panorama imagery stays inside Google's Street View viewer. Movement between sparse
// checkpoints is presented as a zoom-through transition; it is a visual illusion,
// not reconstructed continuous road geometry.
import { StreetCarPhysics } from './street-car-physics.js';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const angleDelta = (a, b) => ((b - a + 540) % 360) - 180;
const easeInOut = (t) => t * t * (3 - 2 * t);

export class StreetDriveEngine {
  constructor(getPanorama, onHud = () => {}) {
    this.getPanorama = getPanorama;
    this.onHud = onHud;
    this.speed = 0;
    this.heading = null;
    this.throttle = false;
    this.brake = false;
    this.steer = 0;
    this.distance = 0;
    this.active = false;
    this.raf = 0;
    this.last = 0;
    this.frame = 0;
    this.accumulator = 0;
    this.checkpointMeters = 12;
    this.physics = new StreetCarPhysics({ maxSpeedKmh: 72, wheelbaseM: 2.85, massKg: 1730 });
    this.maxSpeed = 72;

    // Zoom-through masks the hard panorama swap. Updates are driven by the 30 Hz
    // simulation step; the Google viewer controls its own actual render cadence.
    this.zoomPeak = 2.2;
    this.cruiseZoom = 0;
    this.zoomMin = 0.12;
    this.zoomMax = 0.72;
    this.cameraZoom = this.cruiseZoom;
    this.zoomSmoothing = 5;
    this.transitionMs = 460;
    this.transition = null;
    this.panoChangedListener = null;
    this._tick = this._tick.bind(this);
  }

  setInput({ throttle, brake, steer } = {}) {
    if (throttle !== undefined) this.throttle = !!throttle;
    if (brake !== undefined) this.brake = !!brake;
    if (steer !== undefined) this.steer = clamp(Number(steer) || 0, -1, 1);
  }

  start() {
    const pano = this.getPanorama();
    if (!pano) return;
    this.active = true;
    this.throttle = true;
    this.heading = pano.getPov().heading;
    this.physics.headingRad = this.heading * Math.PI / 180;
    this.last = performance.now();
    this.accumulator = 0;
    if (!this.raf) this.raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.throttle = false;
    this.brake = false;
    if (this.speed < 1) {
      this.active = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  _removePanoListener() {
    if (this.panoChangedListener && window.google?.maps?.event) {
      window.google.maps.event.removeListener(this.panoChangedListener);
    }
    this.panoChangedListener = null;
  }

  _speedZoom() {
    // Faster driving widens the view; slower driving brings the view slightly closer.
    const speedRatio = clamp(this.speed / this.maxSpeed, 0, 1);
    return this.zoomMax - speedRatio * (this.zoomMax - this.zoomMin);
  }

  _beginZoomOut(now) {
    const pano = this.getPanorama();
    if (!pano) { this.transition = null; return; }
    this.transition = {
      phase: 'zoom-out',
      started: now,
      from: pano.getZoom?.() ?? this.zoomPeak,
      to: this._speedZoom(),
    };
  }

  reset() {
    this.active = false;
    this.throttle = this.brake = false;
    this.steer = 0;
    this.heading = null;
    this.speed = 0;
    this.distance = 0;
    this.physics.reset();
    this._removePanoListener();
    this.transition = null;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.onHud({ speed: 0, active: false });
  }

  _nextCheckpoint(pano, now) {
    const links = pano.getLinks?.() || [];
    if (!links.length) {
      this.speed = 0; this.throttle = false; this.active = false;
      this.onHud({ speed: this.speed, active: false, message: 'End of mapped street' });
      return;
    }
    const pov = pano.getPov();
    const target = this.heading ?? pov.heading;
    let best = null, bestError = Infinity;
    for (const link of links) {
      const error = Math.abs(angleDelta(target, link.heading));
      if (error < bestError) { best = link; bestError = error; }
    }
    if (!best || bestError >= 95) {
      this.speed = 0; this.throttle = false; this.active = false;
      this.onHud({ speed: this.speed, active: false, message: 'Turn toward a mapped Street View link' });
      return;
    }

    this._removePanoListener();
    this.transition = {
      phase: 'zoom-in',
      started: now,
      from: pano.getZoom?.() ?? this.cruiseZoom,
      to: this.zoomPeak,
      link: best,
    };
  }

  _updateTransition(pano, now) {
    const tr = this.transition;
    if (!tr) return;
    if (tr.phase === 'waiting') {
      // If Google does not emit pano_changed (for example, same-pano links),
      // recover instead of leaving the car permanently stuck zoomed in.
      if (now - tr.started > 1800) this._beginZoomOut(now);
      return;
    }

    const duration = this.transitionMs;
    const t = clamp((now - tr.started) / duration, 0, 1);
    const eased = easeInOut(t);
    const zoom = tr.from + (tr.to - tr.from) * eased;
    if (typeof pano.setZoom === 'function') pano.setZoom(zoom);

    if (t < 1) return;
    if (tr.phase === 'zoom-in') {
      pano.setZoom?.(this.zoomPeak);
      const link = tr.link;
      this.transition = { phase: 'waiting', started: now };
      this.panoChangedListener = pano.addListener?.('pano_changed', () => {
        if (pano.getPano?.() !== link.pano) return;
        this._removePanoListener();
        pano.setZoom?.(this.zoomPeak);
        this._beginZoomOut(performance.now());
      }) || null;
      pano.setPano(link.pano);
      // Some API/mock implementations update synchronously without an event.
      if (pano.getPano?.() === link.pano && !this.panoChangedListener) this._beginZoomOut(now);
    } else {
      pano.setZoom?.(tr.to);
      this.cameraZoom = tr.to;
      this.transition = null;
    }
  }

  _tick(now) {
    this.raf = 0;
    if (!this.active) return;
    const pano = this.getPanorama();
    if (!pano) { this.reset(); return; }
    const elapsed = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.accumulator += elapsed;
    if (this.accumulator < 1 / 30) { this.raf = requestAnimationFrame(this._tick); return; }
    const dt = 1 / 30;
    this.accumulator = Math.max(0, this.accumulator - dt);

    const dynamics = this.physics.update({ throttle: this.throttle, brake: this.brake, steer: this.steer }, dt);
    this.speed = dynamics.speedKmh;
    this.maxSpeed = this.physics.maxSpeedMps * 3.6;
    if (this.speed < 0.2 && !this.throttle && !this.brake) {
      this.speed = 0; this.active = false;
      this.onHud({ speed: 0, active: false });
      return;
    }

    const pov = pano.getPov();
    if (this.heading === null) {
      this.heading = pov.heading;
      this.physics.headingRad = this.heading * Math.PI / 180;
    }
    if (!this.transition) {
      // Bicycle-model yaw depends on speed, wheelbase, tyre grip and steering angle.
      this.heading = (dynamics.headingRad * 180 / Math.PI + 360) % 360;
      if (Math.abs(this.steer) > 0.001 || Math.abs(dynamics.yawRate) > 0.001) {
        pano.setPov({ heading: this.heading, pitch: pov.pitch });
      } else {
        this.heading = pov.heading;
        this.physics.headingRad = this.heading * Math.PI / 180;
      }
    }

    if (this.transition) {
      this._updateTransition(pano, now);
    } else {
      // Smoothly adapt Street View zoom to vehicle speed without extracting or
      // modifying panorama pixels. The viewer continues rendering its own imagery.
      const targetZoom = this._speedZoom();
      const blend = 1 - Math.exp(-this.zoomSmoothing * dt);
      this.cameraZoom += (targetZoom - this.cameraZoom) * blend;
      pano.setZoom?.(this.cameraZoom);
      this.distance += dynamics.speedMps * dt;
      if (this.distance >= this.checkpointMeters) {
        this.distance %= this.checkpointMeters;
        this._nextCheckpoint(pano, now);
      }
    }

    this.onHud({ speed: this.speed, active: this.active });
    if (this.active) this.raf = requestAnimationFrame(this._tick);
  }
}
