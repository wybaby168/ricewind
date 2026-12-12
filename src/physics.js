/* Countryside bicycle: deterministic, ground-constrained single-track dynamics.
 * SI units throughout. +Y up; +Z forward; positive heading turns towards +X.
 * Player right is local -X: a camera behind the bike looks along +Z, with +Y up.
 * Therefore input.steer=+1 (right) produces NEGATIVE steer / heading / yawRate.
 * Pitch/lean are THREE Euler X/Z angles: uphill pitch < 0; right-turn lean > 0.
 * Forward wheelSpin and pedalAngle INCREASE about local +X. With a frontmost
 * zero phase, y=cy-r*sin(angle), z=cz+r*cos(angle): the front pedal descends.
 * This is a real-time approximation, not a multibody bicycle/balance simulator.
 */
(function (root) {
  'use strict';
  const G = 9.81, TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const finite = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;
  const approach = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const SURFACES = {
    road:   { rolling: .012, dryGrip: .91, wetGrip: .43 },
    bridge: { rolling: .015, dryGrip: .79, wetGrip: .37 },
    grass:  { rolling: .049, dryGrip: .61, wetGrip: .32 },
    mud:    { rolling: .105, dryGrip: .38, wetGrip: .23 },
    water:  { rolling: .170, dryGrip: .28, wetGrip: .18 }
  };

  class BicyclePhysics {
    constructor(world) {
      this.world = world;
      this.mass = 57;
      this.wheelbase = 1.17;
      this.wheelRadius = .35;
      this.bodyRadius = .29;
      this.maxStep = 1 / 120;
      this.reset();
    }

    _ground(x, z) {
      const ground = this.world.sampleGround(x, z) || {};
      return {
        height: finite(ground.height),
        surface: SURFACES[ground.surface] ? ground.surface : 'grass',
        roadDistance: finite(ground.roadDistance, Infinity)
      };
    }

    _slope(x, z, heading) {
      const dx = Math.sin(heading), dz = Math.cos(heading);
      const front = this._ground(x + dx * .62, z + dz * .62).height;
      const rear = this._ground(x - dx * .55, z - dz * .55).height;
      const grade = clamp((front - rear) / this.wheelbase, -1.25, 1.25);
      const angle = Math.atan(grade);
      return {
        grade,
        angle,
        height: (front * .55 + rear * .62) / this.wheelbase + this.wheelRadius * (1 - Math.cos(angle))
      };
    }

    reset(spawn) {
      const p = spawn || this.world.spawn || { x: 0, z: 0, heading: 0 };
      const x = finite(p.x), z = finite(p.z), heading = finite(p.heading);
      const ground = this._ground(x, z), slope = this._slope(x, z, heading);
      this.state = {
        x, y: slope.height, z, heading,
        speed: 0, steer: 0, lean: 0, pitch: -slope.angle, roll: 0,
        wheelSpin: 0, pedalAngle: -.6, pedaling: false, brake: 0,
        slip: 0, impact: 0, grounded: true, distance: 0, stamina: 1,
        surface: ground.surface, grade: slope.grade, roadDistance: ground.roadDistance,
        acceleration: 0, yawRate: 0, traction: 1, sprinting: false, vy: 0
      };
      this._throttle = 0;
      this._leanVelocity = 0;
      this._sprintReady = true;
      return this.state;
    }

    step(dt, input = {}, env = {}) {
      if (!Number.isFinite(dt) || dt <= 0) return this.state;
      // Bound catch-up after tab suspension; simulation never takes a giant step.
      dt = Math.min(dt, .15);
      const count = Math.max(1, Math.ceil(dt / this.maxStep));
      const substep = dt / count;
      for (let i = 0; i < count; i++) this._step(substep, input, env);
      return this.state;
    }

    _step(dt, input, env) {
      const s = this.state;
      const throttle = clamp(finite(input.throttle), 0, 1);
      const brake = clamp(finite(input.brake), 0, 1);
      const steering = clamp(finite(input.steer), -1, 1);
      const wetness = clamp(finite(env.wetness), 0, 1);
      const wind = clamp(finite(env.wind), 0, 18);
      const windDirection = finite(env.windDirection);
      const ground = this._ground(s.x, s.z);
      const terrain = SURFACES[ground.surface];
      const slope = this._slope(s.x, s.z, s.heading);
      const mu = terrain.dryGrip + (terrain.wetGrip - terrain.dryGrip) * wetness;
      const gravityAlong = -G * Math.sin(slope.angle);
      const normalGravity = G * Math.cos(slope.angle);

      s.surface = ground.surface;
      s.roadDistance = ground.roadDistance;
      s.grade = slope.grade;
      s.traction = mu;
      this._throttle = approach(this._throttle, throttle, 8, dt);
      s.brake = approach(s.brake, brake, 18, dt);
      if (s.stamina <= .015) this._sprintReady = false;
      if (s.stamina >= .23) this._sprintReady = true;
      s.sprinting = Boolean(input.sprint && this._sprintReady && throttle > .1 && brake < .2);
      s.stamina = clamp(s.stamina + dt * (s.sprinting ? -.073 : throttle > .1 ? .025 : .065), 0, 1);

      // Strong steering at walking speed; progressively smaller handlebar angles
      // at speed. Input is player-relative: positive means right, which is -X
      // for our +Z-forward model and therefore a negative local Y rotation.
      // Actual cornering is still limited by available tyre friction.
      const maxSteer = .59 / (1 + s.speed * .31);
      s.steer = approach(s.steer, -steering * maxSteer, 9, dt);
      const desiredYaw = s.speed / this.wheelbase * Math.tan(s.steer);
      const desiredLateral = s.speed * desiredYaw;
      const requestedBrake = s.brake * 5.25;
      const gripBudget = mu * normalGravity;
      // A combined friction ellipse prevents full braking + full lateral grip.
      const brakeAllocation = Math.min(requestedBrake, gripBudget * .90);
      const cornerBudget = Math.sqrt(Math.max(.01, gripBudget * gripBudget - brakeAllocation * brakeAllocation));
      const lateral = clamp(desiredLateral, -cornerBudget, cornerBudget);
      const yawRate = s.speed > .025 ? lateral / s.speed : 0;
      s.yawRate = yawRate;
      const lateralSlip = Math.abs(desiredLateral) > .05 ? clamp(1 - cornerBudget / Math.abs(desiredLateral), 0, 1) : 0;
      s.slip = approach(s.slip, lateralSlip, lateralSlip > s.slip ? 9 : 4, dt);

      const windAlong = wind * Math.cos(windDirection - s.heading);
      const relativeAir = s.speed - windAlong;
      const airForce = -.5 * 1.225 * .53 * relativeAir * Math.abs(relativeAir);
      const rollingForce = this.mass * normalGravity * terrain.rolling * (1 + wetness * (ground.surface === 'mud' ? .45 : .10));
      const power = s.sprinting ? 255 : 142;
      // Lower gears provide bounded launch force, then the power limit dominates.
      const cadenceLimit = clamp((10.0 - s.speed) / 1.8, 0, 1);
      const driveForce = Math.min(this.mass * gripBudget,
        this._throttle * Math.min(s.sprinting ? 112 : 83, power / Math.max(1.55, s.speed)) * cadenceLimit * (1 - s.brake));
      const excessSpeedDrag = Math.max(0, s.speed - 10.4) * 38;
      const driveAcceleration = driveForce / this.mass + airForce / this.mass + gravityAlong - excessSpeedDrag / this.mass;
      const rollingAcceleration = rollingForce / this.mass;
      const brakingAcceleration = Math.min(requestedBrake, gripBudget * .90);
      // Resistance and brakes oppose motion, and cannot propel the bicycle backwards.
      const acceleration = driveAcceleration - rollingAcceleration - brakingAcceleration;
      const oldSpeed = s.speed;
      s.speed = clamp(s.speed + acceleration * dt, 0, 14);
      if (s.speed < .018 && driveAcceleration <= rollingAcceleration + brakingAcceleration) s.speed = 0;
      s.acceleration = (s.speed - oldSpeed) / dt;

      const oldHeading = s.heading;
      const nextHeading = wrap(oldHeading + yawRate * dt);
      const midpointHeading = oldHeading + yawRate * dt * .5;
      const advance = (oldSpeed + s.speed) * .5 * dt;
      const dx = Math.sin(midpointHeading) * advance;
      const dz = Math.cos(midpointHeading) * advance;
      const previousX = s.x, previousZ = s.z;
      this._move(dx, dz, nextHeading);
      s.heading = nextHeading;
      const travelled = Math.hypot(s.x - previousX, s.z - previousZ);
      s.distance += travelled;
      s.wheelSpin = (s.wheelSpin + travelled / this.wheelRadius) % TAU;
      s.pedaling = this._throttle > .09 && s.brake < .25 && travelled > .00002;
      if (s.pedaling) s.pedalAngle = (s.pedalAngle + travelled / (this.wheelRadius * 2.25)) % TAU;

      const nextSlope = this._slope(s.x, s.z, s.heading);
      s.vy = (nextSlope.height - s.y) / dt;
      s.y = nextSlope.height;
      s.grounded = true;
      s.pitch = approach(s.pitch, -nextSlope.angle, 18, dt);
      // Auto-balance supplies the rider's lean, using tan(theta)=v*yawRate/g.
      // Critically damped dynamics avoid wobble at zero speed or after braking.
      const targetLean = s.speed > .2 ? clamp(-Math.atan2(lateral, G), -.60, .60) : 0;
      const leanAcceleration = 88 * (targetLean - s.lean) - 18.7 * this._leanVelocity;
      this._leanVelocity += leanAcceleration * dt;
      s.lean += this._leanVelocity * dt;
      s.impact *= Math.exp(-5.5 * dt);
    }

    _move(dx, dz, heading) {
      const s = this.state;
      const colliders = this.world.colliders || [];
      const forwardX = Math.sin(heading), forwardZ = Math.cos(heading);
      const offsets = [-.43, .43];
      let remainingX = dx, remainingZ = dz;

      // Sweep two discs along the wheelbase. A high speed step cannot tunnel
      // through narrow tree trunks or poles, and glancing impacts slide tangentially.
      for (let pass = 0; pass < 3; pass++) {
        let earliest = 1, normalX = 0, normalZ = 0, hit = false;
        const movementSquared = remainingX * remainingX + remainingZ * remainingZ;
        if (movementSquared < 1e-14) break;
        for (const c of colliders) {
          const cr = finite(c.radius, finite(c.r));
          if (!(cr > 0) || !Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
          const radius = cr + this.bodyRadius;
          // Cheap broad phase before the disc sweep.
          if (Math.abs(c.x - s.x) > radius + .5 + Math.abs(remainingX) || Math.abs(c.z - s.z) > radius + .5 + Math.abs(remainingZ)) continue;
          for (const offset of offsets) {
            const rx = s.x + forwardX * offset - c.x;
            const rz = s.z + forwardZ * offset - c.z;
            const b = 2 * (rx * remainingX + rz * remainingZ);
            const cc = rx * rx + rz * rz - radius * radius;
            const discriminant = b * b - 4 * movementSquared * cc;
            if (discriminant < 0) continue;
            let time = (-b - Math.sqrt(discriminant)) / (2 * movementSquared);
            if (cc < -.000001 && b < 0) time = 0;
            if (time < 0 || time > earliest) continue;
            const nx = rx + remainingX * time, nz = rz + remainingZ * time;
            const length = Math.hypot(nx, nz) || 1;
            const candidateX = nx / length, candidateZ = nz / length;
            if (remainingX * candidateX + remainingZ * candidateZ >= 0) continue;
            earliest = time; normalX = candidateX; normalZ = candidateZ; hit = true;
          }
        }
        if (!hit) { s.x += remainingX; s.z += remainingZ; break; }
        const safeTime = Math.max(0, earliest - .0001);
        s.x += remainingX * safeTime;
        s.z += remainingZ * safeTime;
        const impactVelocity = Math.abs((remainingX * normalX + remainingZ * normalZ) / Math.max(1e-7, Math.hypot(remainingX, remainingZ))) * s.speed;
        s.impact = Math.max(s.impact, clamp(impactVelocity / 6, 0, 1));
        const remainder = 1 - earliest;
        remainingX *= remainder; remainingZ *= remainder;
        const inward = Math.min(0, remainingX * normalX + remainingZ * normalZ);
        remainingX -= normalX * inward;
        remainingZ -= normalZ * inward;
        const frontal = Math.max(0, -(forwardX * normalX + forwardZ * normalZ));
        s.speed *= Math.max(0, 1 - frontal * frontal);
        if (frontal > .94 || s.speed < .05) s.speed = 0;
      }

      // Resolve tiny penetrations introduced by steering while already touching
      // a wall, rather than trapping the front wheel inside its collider.
      for (let pass = 0; pass < 2; pass++) {
        for (const c of colliders) {
          const cr = finite(c.radius, finite(c.r));
          if (!(cr > 0) || !Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
          const radius = cr + this.bodyRadius;
          if (Math.abs(c.x - s.x) > radius + .5 || Math.abs(c.z - s.z) > radius + .5) continue;
          for (const offset of offsets) {
            let rx = s.x + forwardX * offset - c.x;
            let rz = s.z + forwardZ * offset - c.z;
            let distance = Math.hypot(rx, rz);
            if (distance >= radius - .00001) continue;
            if (distance < .00001) { rx = -forwardX; rz = -forwardZ; distance = 1; }
            const penetration = Math.max(0, radius - distance) + .0001;
            s.x += rx / distance * penetration;
            s.z += rz / distance * penetration;
            s.speed *= .8;
          }
        }
      }

      const bounds = this.world.bounds || {};
      const minX = finite(bounds.minX, -210), maxX = finite(bounds.maxX, 210);
      const minZ = finite(bounds.minZ, -210), maxZ = finite(bounds.maxZ, 210);
      const boundedX = clamp(s.x, minX + .8, maxX - .8);
      const boundedZ = clamp(s.z, minZ + .8, maxZ - .8);
      if (boundedX !== s.x || boundedZ !== s.z) {
        s.x = boundedX; s.z = boundedZ; s.speed *= .2;
        s.impact = Math.max(s.impact, .15);
      }
    }
  }

  root.BicyclePhysics = BicyclePhysics;
  if (typeof module !== 'undefined' && module.exports) module.exports = BicyclePhysics;
})(typeof window !== 'undefined' ? window : globalThis);
