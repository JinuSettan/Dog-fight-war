// Lightweight SI-unit road-car dynamics for the private Street View drive mode.
// This simulates longitudinal forces and a bicycle-model front-steered chassis.
// It does not claim to simulate tyre contact with Google's panorama imagery.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class StreetCarPhysics {
  constructor(options = {}) {
    this.massKg = options.massKg ?? 1730;
    this.wheelbaseM = options.wheelbaseM ?? 2.85;
    this.maxSpeedMps = (options.maxSpeedKmh ?? 72) / 3.6;
    this.maxDriveForceN = options.maxDriveForceN ?? 9000;
    this.maxBrakeForceN = options.maxBrakeForceN ?? 15000;
    this.rollingResistanceN = options.rollingResistanceN ?? this.massKg * 0.014;
    this.dragAreaM2 = options.dragAreaM2 ?? 0.72;
    this.maxSteerRad = (options.maxSteerDeg ?? 34) * Math.PI / 180;
    this.tyreGrip = options.tyreGrip ?? 0.96;
    this.speedMps = 0;
    this.headingRad = 0;
    this.yawRate = 0;
    this.steeringAngle = 0;
    this.longitudinalAccel = 0;
    this.lateralAccel = 0;
    this.distanceM = 0;
  }

  reset() {
    this.speedMps = 0;
    this.headingRad = 0;
    this.yawRate = 0;
    this.steeringAngle = 0;
    this.longitudinalAccel = 0;
    this.lateralAccel = 0;
    this.distanceM = 0;
  }

  update({ throttle = false, brake = false, steer = 0 } = {}, frameDt = 1 / 30) {
    let remaining = clamp(Number(frameDt) || 0, 0, 0.1);
    const dtMax = 1 / 120;
    while (remaining > 1e-8) {
      const dt = Math.min(dtMax, remaining);
      remaining -= dt;
      const v = this.speedMps;
      const driveForce = throttle && !brake
        ? this.maxDriveForceN * clamp(1 - v / this.maxSpeedMps, 0.12, 1)
        : 0;
      const rollingForce = v > 0.02 ? this.rollingResistanceN : 0;
      const dragForce = 0.5 * 1.225 * this.dragAreaM2 * v * v;
      const brakingForce = brake && v > 0 ? this.maxBrakeForceN : 0;
      let accel = (driveForce - rollingForce - dragForce - brakingForce) / this.massKg;
      if (!throttle && !brake && v < 0.15) accel = 0;
      this.speedMps = clamp(v + accel * dt, 0, this.maxSpeedMps);
      if (this.speedMps === 0 && accel < 0) accel = 0;
      this.longitudinalAccel = accel;

      // Speed-sensitive steering and a bicycle-model yaw rate.
      const steerInput = clamp(Number(steer) || 0, -1, 1);
      const speedFactor = 1 / (1 + this.speedMps * 0.018);
      this.steeringAngle = steerInput * this.maxSteerRad * speedFactor;
      let yawRate = this.speedMps > 0.05
        ? (this.speedMps / this.wheelbaseM) * Math.tan(this.steeringAngle)
        : 0;
      const gripLimit = this.tyreGrip * 9.80665 / Math.max(this.speedMps, 0.5);
      yawRate = clamp(yawRate, -gripLimit, gripLimit);
      this.yawRate = yawRate;
      this.lateralAccel = this.speedMps * yawRate;
      this.headingRad += yawRate * dt;
      this.distanceM += this.speedMps * dt;
    }
    return this.snapshot();
  }

  snapshot() {
    return {
      speedKmh: this.speedMps * 3.6,
      speedMps: this.speedMps,
      headingRad: this.headingRad,
      yawRate: this.yawRate,
      steeringAngle: this.steeringAngle,
      longitudinalAccel: this.longitudinalAccel,
      lateralAccel: this.lateralAccel,
      distanceM: this.distanceM,
    };
  }
}
