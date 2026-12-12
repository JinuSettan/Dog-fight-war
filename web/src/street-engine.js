// Private Street View driving controller.
// Panorama imagery stays inside Google's Street View viewer. Checkpoints switch
// directly; speed-linked zoom and steering pan are camera commands only, never pixel operations.
import { StreetCarPhysics } from './street-car-physics.js';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const angleDelta = (a, b) => ((b - a + 540) % 360) - 180;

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
    this.fixedDt = 1 / 120;
    this.checkpointMeters = 12;
    this.physics = new StreetCarPhysics({ maxSpeedKmh: 72, wheelbaseM: 2.85, massKg: 1730 });
    this.maxSpeed = 72;
    this.baseZoom = 0;
    this.cameraZoom = 0;
    this.maxDriveZoom = 0.45;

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
    this.baseZoom = typeof pano.getZoom === 'function' ? pano.getZoom() : 0;
    this.cameraZoom = this.baseZoom;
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

  reset() {
    this.active = false;
    this.throttle = this.brake = false;
    this.steer = 0;
    this.heading = null;
    this.speed = 0;
    this.distance = 0;
    this.physics.reset();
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

    // Switch to the next official panorama directly; do not animate its pixels.
    pano.setPano(best.pano);
    this.heading = best.heading;
    this.distance = 0;
  }

  _tick(now) {
    this.raf = 0;
    if (!this.active) return;
    const pano = this.getPanorama();
    if (!pano) { this.reset(); return; }
    const elapsed = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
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
    // Animate only the official viewer camera. Zoom is a mathematical,
    // speed-linked POV change; panorama pixels are never read or modified.
    if (Math.abs(this.steer) > 0.001 || Math.abs(dynamics.yawRate) > 0.001) {
      this.heading = (dynamics.headingRad * 180 / Math.PI + 360) % 360;
      pano.setPov({ heading: this.heading, pitch: pov.pitch });
    } else {
      this.heading = pov.heading;
      this.physics.headingRad = this.heading * Math.PI / 180;
    }

    if (typeof pano.setZoom === 'function' && typeof pano.getZoom === 'function') {
      const speedRatio = clamp(dynamics.speedMps / this.physics.maxSpeedMps, 0, 1);
      const targetZoom = this.baseZoom + this.maxDriveZoom * speedRatio;
      // Smooth camera updates at the engine's fixed 30 Hz simulation cadence.
      const blend = 1 - Math.exp(-5 * dt);
      this.cameraZoom += (targetZoom - this.cameraZoom) * blend;
      if (Math.abs(this.cameraZoom - pano.getZoom()) > 0.001) pano.setZoom(this.cameraZoom);
    }

    this.distance += dynamics.speedMps * dt;
    if (this.distance >= this.checkpointMeters) {
      this.distance %= this.checkpointMeters;
      this._nextCheckpoint(pano, now);
    }

    this.onHud({ speed: this.speed, active: this.active });
    this.accumulator += elapsed;
    // Run fixed 120 Hz simulation steps even when the display refreshes at 60 Hz.
    // The browser still controls when the resulting viewer updates are painted.
    while (this.accumulator >= this.fixedDt && this.active) {
      const dt = this.fixedDt;
      this.accumulator -= dt;

      const dynamics = this.physics.update({ throttle: this.throttle, brake: this.brake, steer: this.steer }, dt);
      this.speed = dynamics.speedKmh;
      this.maxSpeed = this.physics.maxSpeedMps * 3.6;
      if (this.speed < 0.2 && !this.throttle && !this.brake) {
        this.speed = 0; this.active = false;
        break;
      }

      const currentPano = this.getPanorama();
      if (!currentPano) { this.reset(); return; }
      const pov = currentPano.getPov();
      if (this.heading === null) {
        this.heading = pov.heading;
        this.physics.headingRad = this.heading * Math.PI / 180;
      }
      // Camera commands only: no panorama pixels are read, copied, or changed.
      if (Math.abs(this.steer) > 0.001 || Math.abs(dynamics.yawRate) > 0.001) {
        this.heading = (dynamics.headingRad * 180 / Math.PI + 360) % 360;
        currentPano.setPov({ heading: this.heading, pitch: pov.pitch });
      } else {
        this.heading = pov.heading;
        this.physics.headingRad = this.heading * Math.PI / 180;
      }

      if (typeof currentPano.setZoom === 'function' && typeof currentPano.getZoom === 'function') {
        const speedRatio = clamp(dynamics.speedMps / this.physics.maxSpeedMps, 0, 1);
        const targetZoom = this.baseZoom + this.maxDriveZoom * speedRatio;
        const blend = 1 - Math.exp(-5 * dt);
        this.cameraZoom += (targetZoom - this.cameraZoom) * blend;
        if (Math.abs(this.cameraZoom - currentPano.getZoom()) > 0.001) currentPano.setZoom(this.cameraZoom);
      }

      this.distance += dynamics.speedMps * dt;
      if (this.distance >= this.checkpointMeters) {
        this.distance %= this.checkpointMeters;
        this._nextCheckpoint(currentPano, now);
      }
    }

    this.onHud({ speed: this.speed, active: this.active });
    if (this.active) this.raf = requestAnimationFrame(this._tick);
  }
}
