/**
 * CUBE STREET ENGINE — V1 driving core.
 *
 * This module owns local vehicle motion at a fixed 30 Hz simulation step.
 * A panorama provider (for example the official Street View viewer) supplies
 * route checkpoints; this module never downloads, captures, stores, or edits
 * provider imagery.
 */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class CubeStreetEngine {
  constructor({
    fps = 30,
    wheelBase = 2.7,
    maxSteerAngle = 0.52,
    maxForwardSpeed = 22,
    maxReverseSpeed = 6,
    acceleration = 7.5,
    braking = 13,
    drag = 1.1,
    route = [],
    onCheckpoint = null,
  } = {}) {
    this.fixedDt = 1 / Math.max(1, fps);
    this.wheelBase = wheelBase;
    this.maxSteerAngle = maxSteerAngle;
    this.maxForwardSpeed = maxForwardSpeed;
    this.maxReverseSpeed = maxReverseSpeed;
    this.acceleration = acceleration;
    this.braking = braking;
    this.drag = drag;
    this.route = route.map((point) => ({
      ...point,
      distance: Math.max(1, Number(point.distance) || 25),
    }));
    this.onCheckpoint = onCheckpoint;
    this.accumulator = 0;
    this.controls = { throttle: 0, brake: 0, steer: 0 };
    this.state = {
      speed: 0,
      heading: 0,
      steering: 0,
      distance: 0,
      routeIndex: 0,
      camera: 'first-person',
      running: true,
    };
    this.totalRouteLength = this.route.reduce((sum, p) => sum + p.distance, 0);
  }

  setControls({ throttle, brake, steer } = {}) {
    if (throttle !== undefined) this.controls.throttle = clamp(Number(throttle) || 0, -1, 1);
    if (brake !== undefined) this.controls.brake = clamp(Number(brake) || 0, 0, 1);
    if (steer !== undefined) this.controls.steer = clamp(Number(steer) || 0, -1, 1);
  }

  setCameraMode(mode) {
    if (mode !== 'first-person' && mode !== 'third-person') {
      throw new TypeError('Camera mode must be first-person or third-person');
    }
    this.state.camera = mode;
  }

  toggleCamera() {
    this.state.camera = this.state.camera === 'first-person' ? 'third-person' : 'first-person';
    return this.state.camera;
  }

  pause() { this.state.running = false; this.setControls({ throttle: 0, brake: 1, steer: 0 }); }
  resume() { this.state.running = true; }

  update(deltaSeconds) {
    if (!this.state.running || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return this.snapshot();
    // Avoid a giant catch-up after a tab/app pause.
    this.accumulator += Math.min(deltaSeconds, 0.15);
    while (this.accumulator >= this.fixedDt) {
      this.#tick(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }
    return this.snapshot();
  }

  #tick(dt) {
    const c = this.controls, s = this.state;
    const throttle = c.throttle;
    if (c.brake > 0) {
      const amount = this.braking * c.brake * dt;
      s.speed = Math.abs(s.speed) <= amount ? 0 : s.speed - Math.sign(s.speed) * amount;
    } else if (throttle > 0) {
      if (s.speed < 0) s.speed = Math.min(0, s.speed + this.braking * dt);
      else s.speed = Math.min(this.maxForwardSpeed, s.speed + this.acceleration * throttle * dt);
    } else if (throttle < 0) {
      if (s.speed > 0) s.speed = Math.max(0, s.speed - this.braking * -throttle * dt);
      else s.speed = Math.max(-this.maxReverseSpeed, s.speed - this.acceleration * -throttle * dt);
    } else {
      const amount = this.drag * dt;
      s.speed = Math.abs(s.speed) <= amount ? 0 : s.speed - Math.sign(s.speed) * amount;
    }

    s.steering = c.steer * this.maxSteerAngle;
    if (Math.abs(s.speed) > 0.05) {
      s.heading += (s.speed / this.wheelBase) * Math.tan(s.steering) * dt;
      s.distance = Math.max(0, s.distance + s.speed * dt);
      this.#syncRoute();
    }
  }

  #syncRoute() {
    let remaining = this.state.distance;
    let nextIndex = 0;
    while (nextIndex < this.route.length && remaining >= this.route[nextIndex].distance) {
      remaining -= this.route[nextIndex].distance;
      nextIndex++;
    }
    while (this.state.routeIndex < nextIndex) {
      const index = this.state.routeIndex++;
      if (this.onCheckpoint) this.onCheckpoint(this.route[index], index);
    }
    this.state.routeIndex = nextIndex;
  }

  snapshot() {
    return {
      ...this.state,
      routeProgress: this.totalRouteLength
        ? clamp(this.state.distance / this.totalRouteLength, 0, 1)
        : 0,
      routeComplete: this.route.length > 0 && this.state.routeIndex >= this.route.length,
    };
  }
}
