import * as THREE from 'three';

export interface KeyframeTrack {
  id: string;
  target: THREE.Object3D;
  property: 'position.x' | 'position.y' | 'position.z' | 'rotation.y' | 'scale';
  keyframes: { time: number; value: number }[];
  loop?: boolean;
}

export interface OrbitalMotion {
  target: THREE.Object3D;
  semiMajorAxis: number;
  eccentricity: number;
  angularSpeed: number;
  initialAngle: number;
  spinSpeed?: number;
}

export interface PhysicsBody {
  id: string;
  object: THREE.Object3D;
  velocity: THREE.Vector3;
  radius: number;
  mass: number;
  isStatic?: boolean;
  restitution?: number;
  bounds?: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
}

export interface CollisionEvent {
  bodyA: string;
  bodyB: string;
}

export class AnimationPhysicsSystem {
  private readonly tracks: KeyframeTrack[] = [];
  private readonly orbitals: OrbitalMotion[] = [];
  private readonly bodies: PhysicsBody[] = [];
  private readonly gravity = new THREE.Vector3(0, 0, 0);
  private timeScale = 1;
  private paused = false;
  private elapsed = 0;

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setTimeScale(scale: number): void {
    this.timeScale = Math.max(0, Math.min(20, scale));
  }

  setGravity(x: number, y: number, z: number): void {
    this.gravity.set(x, y, z);
  }

  addKeyframeTrack(track: KeyframeTrack): void {
    this.tracks.push(track);
  }

  addOrbitalMotion(orbital: OrbitalMotion): void {
    this.orbitals.push(orbital);
  }

  addPhysicsBody(body: PhysicsBody): void {
    this.bodies.push(body);
  }

  clear(): void {
    this.tracks.length = 0;
    this.orbitals.length = 0;
    this.bodies.length = 0;
    this.elapsed = 0;
  }

  step(deltaSeconds: number): CollisionEvent[] {
    if (this.paused) return [];
    const dt = Math.min(deltaSeconds, 0.05) * this.timeScale;
    this.elapsed += dt;

    // 1. Keyframe timelines
    for (const track of this.tracks) {
      const frames = track.keyframes;
      if (frames.length === 0) continue;
      const totalDuration = frames[frames.length - 1].time;
      const t =
        track.loop && totalDuration > 0
          ? this.elapsed % totalDuration
          : Math.min(this.elapsed, totalDuration);

      let value = frames[0].value;
      for (let i = 0; i < frames.length - 1; i++) {
        const a = frames[i];
        const b = frames[i + 1];
        if (t >= a.time && t <= b.time) {
          const span = Math.max(1e-5, b.time - a.time);
          const alpha = (t - a.time) / span;
          const eased = alpha * alpha * (3 - 2 * alpha);
          value = a.value + (b.value - a.value) * eased;
          break;
        }
        value = frames[frames.length - 1].value;
      }

      if (track.property === 'position.x') track.target.position.x = value;
      else if (track.property === 'position.y') track.target.position.y = value;
      else if (track.property === 'position.z') track.target.position.z = value;
      else if (track.property === 'rotation.y') track.target.rotation.y = value;
      else if (track.property === 'scale') track.target.scale.setScalar(value);
    }

    // 2. Orbital motions
    for (const orb of this.orbitals) {
      const angle = orb.initialAngle + this.elapsed * orb.angularSpeed;
      const b = orb.semiMajorAxis * Math.sqrt(Math.max(0.1, 1 - orb.eccentricity * orb.eccentricity));
      orb.target.position.x = Math.cos(angle) * orb.semiMajorAxis;
      orb.target.position.z = Math.sin(angle) * b;
      if (orb.spinSpeed) {
        orb.target.rotation.y += dt * orb.spinSpeed;
      }
    }

    // 3. Kinematic + Sphere Collision Physics
    for (const body of this.bodies) {
      if (body.isStatic) continue;
      body.velocity.addScaledVector(this.gravity, dt);
      body.object.position.addScaledVector(body.velocity, dt);

      if (body.bounds) {
        const r = body.radius;
        const bounce = body.restitution ?? 0.8;
        const pos = body.object.position;
        if (pos.x - r < body.bounds.minX) {
          pos.x = body.bounds.minX + r;
          body.velocity.x = Math.abs(body.velocity.x) * bounce;
        } else if (pos.x + r > body.bounds.maxX) {
          pos.x = body.bounds.maxX - r;
          body.velocity.x = -Math.abs(body.velocity.x) * bounce;
        }
        if (pos.y - r < body.bounds.minY) {
          pos.y = body.bounds.minY + r;
          body.velocity.y = Math.abs(body.velocity.y) * bounce;
        } else if (pos.y + r > body.bounds.maxY) {
          pos.y = body.bounds.maxY - r;
          body.velocity.y = -Math.abs(body.velocity.y) * bounce;
        }
        if (pos.z - r < body.bounds.minZ) {
          pos.z = body.bounds.minZ + r;
          body.velocity.z = Math.abs(body.velocity.z) * bounce;
        } else if (pos.z + r > body.bounds.maxZ) {
          pos.z = body.bounds.maxZ - r;
          body.velocity.z = -Math.abs(body.velocity.z) * bounce;
        }
      }
    }

    const collisions: CollisionEvent[] = [];
    const deltaVec = new THREE.Vector3();
    for (let i = 0; i < this.bodies.length; i++) {
      for (let j = i + 1; j < this.bodies.length; j++) {
        const a = this.bodies[i];
        const b = this.bodies[j];
        deltaVec.subVectors(b.object.position, a.object.position);
        const dist = deltaVec.length();
        const minDist = a.radius + b.radius;
        if (dist < minDist && dist > 1e-5) {
          collisions.push({ bodyA: a.id, bodyB: b.id });
          const normal = deltaVec.normalize();
          const overlap = minDist - dist;
          if (!a.isStatic && !b.isStatic) {
            a.object.position.addScaledVector(normal, -overlap * 0.5);
            b.object.position.addScaledVector(normal, overlap * 0.5);
            const tmp = a.velocity.clone();
            a.velocity.copy(b.velocity).multiplyScalar(a.restitution ?? 0.85);
            b.velocity.copy(tmp).multiplyScalar(b.restitution ?? 0.85);
          } else if (!a.isStatic) {
            a.object.position.addScaledVector(normal, -overlap);
            a.velocity.reflect(normal).multiplyScalar(a.restitution ?? 0.85);
          } else if (!b.isStatic) {
            b.object.position.addScaledVector(normal, overlap);
            b.velocity.reflect(normal).multiplyScalar(b.restitution ?? 0.85);
          }
        }
      }
    }

    return collisions;
  }
}
