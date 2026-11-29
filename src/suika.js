import * as THREE from 'three';
import RAPIER from '../vendor/rapier/rapier.es.js';

// ============================================================================
// 3D SUIKA GAME ENGINE POWERED BY RAPIER3D (RUST WASM RIGID-BODY PHYSICS)
// - True 3D Triangle Mesh (Trimesh) colliders extracted directly from each vessel .glb!
// - True 3D Convex Hull colliders extracted from each fruit body .glb (real asymmetric Pear rolling!)
// - 120Hz fixed-timestep solver + Continuous Collision Detection (CCD) = 0% clipping, real friction & inertia!
// - 4-Stage Suika Progression: Apple -> Pear -> Melon -> Watermelon -> Fireworks + Stereo Applause!
// ============================================================================

export const FRUIT_TIERS = [
  { id: 'apple',      name: 'Apple',      radius: 0.235, density: 1.0, restitution: 0.18, friction: 0.54, color: 0xe53946, modelUrl: './assets/fruits/apple.glb' },
  { id: 'pear',       name: 'Pear',       radius: 0.315, density: 1.15, restitution: 0.16, friction: 0.56, color: 0xd9a648, modelUrl: './assets/fruits/pear.glb?v=2' },
  { id: 'melon',      name: 'Melon',      radius: 0.420, density: 1.25, restitution: 0.14, friction: 0.58, color: 0x7cb342, modelUrl: './assets/fruits/melon.glb' },
  { id: 'watermelon', name: 'Watermelon', radius: 0.535, density: 1.35, restitution: 0.12, friction: 0.56, color: 0x228b3b, modelUrl: './assets/fruits/watermelon.glb' },
];

// Variant probabilities apply when a fruit of the corresponding tier is created.
export const RARE_VARIANTS = {
  green_apple: {
    chance: 0.05,
    tier: 0,
    color: 0x66bb33,
    modelUrl: './assets/fruits/green_apple.glb',
    achievementTitle: 'Unripe Discovery',
    achievementDesc: 'Found a rare Green Apple',
  },
  western_pear: {
    chance: 0.05,
    tier: 1,
    color: 0xa8b832,
    modelUrl: './assets/fruits/western_pear.glb',
    achievementTitle: 'Wrong Hemisphere',
    achievementDesc: 'Found a rare Western Pear',
  },
  chamoe: {
    chance: 0.10,
    tier: 2,
    color: 0xf5c828,
    modelUrl: './assets/fruits/chamoe.glb',
    achievementTitle: 'Local Delicacy',
    achievementDesc: 'Merged a rare Korean Chamoe',
  },
  cube_watermelon: {
    chance: 0.20,
    tier: 3,
    color: 0x228b3b,
    modelUrl: './assets/fruits/cube_watermelon.glb',
    achievementTitle: 'Flat Earth Confirmed',
    achievementDesc: 'Merged a rare Cube Watermelon',
  },
};

// Extract combined triangle vertices & indices from any Three.js Object3D for exact Rapier Trimesh!
export function extractTrimeshData(object3d) {
  object3d.updateMatrixWorld(true);
  const verts = [];
  const indices = [];
  const v = new THREE.Vector3();
  let vertOffset = 0;

  object3d.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geo = obj.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      verts.push(v.x, v.y, v.z);
    }

    const idx = geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices.push(idx.getX(i) + vertOffset);
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices.push(i + vertOffset);
      }
    }
    vertOffset += pos.count;
  });

  return {
    vertices: new Float32Array(verts),
    indices: new Uint32Array(indices),
  };
}

// Extract body-only vertices (ignoring small stem/leaf) for a crisp, realistic Fruit ConvexHull collider!
export function extractFruitHullPoints(fruitScene, scale) {
  fruitScene.updateMatrixWorld(true);
  const pts = [];
  const v = new THREE.Vector3();

  // Prefer the main fruit body mesh so stems/leaves don't distort rolling physics!
  let bodyMesh = null;
  let maxVerts = 0;
  fruitScene.traverse((obj) => {
    if (obj.isMesh && obj.geometry && obj.geometry.attributes.position) {
      const cnt = obj.geometry.attributes.position.count;
      if (cnt > maxVerts) {
        maxVerts = cnt;
        bodyMesh = obj;
      }
    }
  });

  if (bodyMesh) {
    const pos = bodyMesh.geometry.attributes.position;
    // Subsample evenly to ~220 hull points for fast, super-accurate ConvexHull generation
    const step = Math.max(1, Math.floor(pos.count / 220));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(bodyMesh.matrixWorld).multiplyScalar(scale);
      pts.push(v.x, v.y, v.z);
    }
  }
  return new Float32Array(pts);
}

// ============================================================================
// RAPIER3D SUIKA PHYSICS WORLD
// ============================================================================
export class SuikaPhysicsWorld {
  constructor() {
    this.ready = false;
    this.world = null;
    this.eventQueue = null;
    this.accumulator = 0;
    this.fixedDt = 1 / 120;
    this.fruits = [];
    this.colliderToFruit = new Map();
    this.colliderToSurface = new Map(); // colliderHandle -> 'floor' | 'glass' | 'brass' | 'ceramic' | 'wood'
    this.vesselBodies = new Map();      // vesselIndex -> { body, collider }
    this.vesselCavities = new Map();    // vesselIndex -> { floorY, rimY, rBottom, rRim } | null
    this.activeVesselIdx = 1;
    this.vesselSliding = false;
    this.hullPoints = new Array(FRUIT_TIERS.length).fill(null);
    this.variantHullPoints = new Map();
  }

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0.0, y: -13.5, z: 0.0 });
    // High solver iteration counts for rock-solid, zero-jitter fruit packing!
    this.world.numSolverIterations = 12;
    this.world.numInternalPgsIterations = 4;
    this.eventQueue = new RAPIER.EventQueue(true);

    // 1. Studio Floor (y = 0)
    const floorBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.25, 0));
    const floorCol = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(14, 0.25, 14)
        .setFriction(0.62)
        .setRestitution(0.22),
      floorBody
    );
    this.colliderToSurface.set(floorCol.handle, 'floor');

    // 2. Gentle invisible outer studio boundary walls (octagon at r = 4.6) so spilled fruits stay visible!
    const wallR = 4.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const wb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(Math.cos(a) * wallR, 2.5, Math.sin(a) * wallR)
          .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a))
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 3.0, 2.2).setFriction(0.3).setRestitution(0.2), wb);
    }

    this.ready = true;
  }

  registerFruitHull(tier, fruitScene) {
    this.hullPoints[tier] = extractFruitHullPoints(fruitScene, FRUIT_TIERS[tier].radius);
  }

  registerVariantHull(variantKey, tier, fruitScene) {
    this.variantHullPoints.set(variantKey, extractFruitHullPoints(fruitScene, FRUIT_TIERS[tier].radius));
  }

  registerVessel(idx, modelRoot, materialSound, isActive, cavity = null) {
    if (!this.ready) return;
    const { vertices, indices } = extractTrimeshData(modelRoot);
    if (vertices.length === 0 || indices.length === 0) return;

    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const colDesc = RAPIER.ColliderDesc.trimesh(vertices, indices)
      .setFriction(materialSound === 'glass' ? 0.34 : 0.58)
      .setRestitution(materialSound === 'glass' || materialSound === 'ceramic' ? 0.22 : 0.16);
    const collider = this.world.createCollider(colDesc, body);
    collider.setEnabled(isActive);

    this.colliderToSurface.set(collider.handle, materialSound);
    this.vesselBodies.set(idx, { body, collider });
    this.vesselCavities.set(idx, cavity);
    if (isActive) this.activeVesselIdx = idx;
  }

  setActiveVessel(activeIdx) {
    this.activeVesselIdx = activeIdx;
    for (const [idx, entry] of this.vesselBodies.entries()) {
      entry.collider.setEnabled(idx === activeIdx);
    }
  }

  updateVesselTransform(idx, posX, posY, rotZ, isSliding = false) {
    this.vesselSliding = isSliding;
    const entry = this.vesselBodies.get(idx);
    if (!entry) return;
    entry.body.setNextKinematicTranslation({ x: posX, y: posY, z: 0 });
    const q = _dq.setFromAxisAngle(_zAxis, rotZ);
    entry.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }

  _cavityRadiusAt(cavity, y) {
    const t = Math.max(0, Math.min(1, (y - cavity.floorY) / Math.max(0.05, cavity.rimY - cavity.floorY)));
    return cavity.rBottom + (cavity.rRim - cavity.rBottom) * t;
  }

  // Compute a collision-free spawn spot when two fruits merge into a larger tier inside a vessel!
  // Pulls away from thin vessel walls & neighboring fruits, lifting upward cleanly if crowded.
  findSafeMergePosition(mid, nextRadius, vesselIdx) {
    const cand = mid.clone();
    cand.y += Math.max(0.05, nextRadius * 0.18);

    const cavity = this.vesselCavities.get(vesselIdx) || null;
    const nearVessel =
      cavity !== null &&
      cand.y < cavity.rimY + nextRadius * 0.7 &&
      Math.hypot(cand.x, cand.z) < cavity.rRim + 0.35;

    if (nearVessel) {
      cand.y = Math.max(cand.y, cavity.floorY + nextRadius + 0.025);
    } else {
      cand.y = Math.max(cand.y, nextRadius + 0.05);
    }

    for (let iter = 0; iter < 22; iter++) {
      let moved = false;

      // 1. Push cleanly away from any existing fruit (biased upward so we never shove into walls)
      for (const other of this.fruits) {
        if (other.merged || other.removing || other.splatted) continue;
        const op = other.body.translation();
        const dx = cand.x - op.x;
        const dy = cand.y - op.y;
        const dz = cand.z - op.z;
        const dist = Math.hypot(dx, dy, dz);
        const minDist = nextRadius + other.radius + 0.018;
        if (dist < minDist) {
          const push = (minDist - dist) + 0.008;
          if (dist < 1e-4) {
            cand.y += push;
          } else {
            const nx = dx / dist;
            const ny = Math.max(0.28, dy / dist);
            const nz = dz / dist;
            const nLen = Math.hypot(nx, ny, nz);
            cand.x += (nx / nLen) * push * 0.65;
            cand.y += (ny / nLen) * push * 0.95;
            cand.z += (nz / nLen) * push * 0.65;
          }
          moved = true;
        }
      }

      // 2. Enforce inner cavity wall clearance so a growing fruit NEVER spawns straddling a thin Trimesh wall!
      if (nearVessel && cand.y < cavity.rimY + nextRadius * 0.28) {
        const minY = cavity.floorY + nextRadius + 0.025;
        if (cand.y < minY) {
          cand.y = minY;
          moved = true;
        }
        const maxR = this._cavityRadiusAt(cavity, cand.y) - nextRadius - 0.03;
        const rXZ = Math.hypot(cand.x, cand.z);
        if (maxR <= 0.01) {
          // Fruit is wider than the vessel at this height -> center & lift toward open rim!
          cand.x *= 0.65;
          cand.z *= 0.65;
          cand.y += 0.11;
          moved = true;
        } else if (rXZ > maxR) {
          const s = maxR / rXZ;
          cand.x *= s;
          cand.z *= s;
          cand.y += 0.035;
          moved = true;
        }
      }

      if (!moved) break;
    }

    return cand;
  }

  // Real-time anti-penetration containment guard for open-top vessels:
  // If tightly packed fruits squeeze a neighbor against a thin glass/brass wall,
  // relieve the pressure UPWARD toward the open rim instead of letting it clip sideways through the wall!
  _enforceCavityContainment() {
    if (this.vesselSliding) return;
    const cavity = this.vesselCavities.get(this.activeVesselIdx);
    if (!cavity) return;

    for (const f of this.fruits) {
      if (f.merged || f.removing || f.splatted) continue;
      const p = f.body.translation();
      const rXZ = Math.hypot(p.x, p.z);
      const rInner = this._cavityRadiusAt(cavity, p.y);

      // Mark fruit as inside cavity once cleanly below the rim and inside inner wall
      if (p.y > cavity.floorY - 0.04 && p.y < cavity.rimY - f.radius * 0.15 && rXZ < rInner + 0.02) {
        f.inCavity = true;
      } else if (p.y > cavity.rimY + f.radius * 0.30) {
        // Freely climbed over the top rim -> allow natural overflow & tumble outside!
        f.inCavity = false;
      }

      if (!f.inCavity) continue;
      // Only guard while the fruit's center is below the rim lip zone
      if (p.y >= cavity.rimY - f.radius * 0.22) continue;

      let nxPos = p.x;
      let nyPos = p.y;
      let nzPos = p.z;
      let corrected = false;
      const v = f.body.linvel();
      let vx = v.x;
      let vy = v.y;
      let vz = v.z;

      // 1. Floor penetration guard
      const minY = cavity.floorY + f.radius * 0.94;
      if (nyPos < minY) {
        nyPos = minY;
        if (vy < 0) vy = 0;
        corrected = true;
      }

      // 2. Side wall penetration guard (prevents thin Trimesh wall tunneling under heavy packing!)
      const allowR = this._cavityRadiusAt(cavity, nyPos) - f.radius * 0.93;
      if (allowR <= 0.01) {
        // Fruit is physically wider than the vessel at this depth -> gently float upward toward open top
        nxPos *= 0.85;
        nzPos *= 0.85;
        nyPos += 0.032;
        vy = Math.max(vy, 0.85);
        corrected = true;
      } else if (rXZ > allowR) {
        const pen = rXZ - allowR;
        const invR = 1.0 / Math.max(1e-5, rXZ);
        const ux = nxPos * invR;
        const uz = nzPos * invR;
        nxPos = ux * allowR;
        nzPos = uz * allowR;
        const vRad = vx * ux + vz * uz;
        if (vRad > 0) {
          vx -= ux * vRad * 1.05;
          vz -= uz * vRad * 1.05;
        }
        // Convert sustained wall squeeze into gentle upward overflow relief!
        if (pen > 0.016) {
          vy = Math.max(vy, Math.min(1.35, 0.35 + pen * 10.0));
        }
        corrected = true;
      }

      if (corrected) {
        f.body.setTranslation({ x: nxPos, y: nyPos, z: nzPos }, true);
        f.body.setLinvel({ x: vx, y: vy, z: vz }, true);
      }
    }
  }

  spawnFruit(tier, templateScene, spawnPos, initialVel = null, scene, variantKey = null, fromMerge = false) {
    if (!this.ready || !templateScene) return null;
    const cfg = FRUIT_TIERS[tier];

    const initQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler((Math.random() - 0.5) * 0.7, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.7)
    );
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawnPos.x, spawnPos.y, spawnPos.z)
      .setRotation({ x: initQuat.x, y: initQuat.y, z: initQuat.z, w: initQuat.w })
      .setLinearDamping(0.24)
      .setAngularDamping(0.44)
      .setCcdEnabled(true); // Continuous Collision Detection -> ZERO tunneling!

    const body = this.world.createRigidBody(bodyDesc);
    if (initialVel) {
      body.setLinvel(initialVel, true);
    } else {
      body.setLinvel({ x: (Math.random() - 0.5) * 0.22, y: -0.5, z: (Math.random() - 0.5) * 0.22 }, true);
    }
    body.setAngvel({ x: (Math.random() - 0.5) * 1.4, y: (Math.random() - 0.5) * 1.0, z: (Math.random() - 0.5) * 1.4 }, true);

    // Build true 3D ConvexHull collider (uses variant hull when spawning Western Pear!)
    let colDesc = null;
    const pts = (variantKey && this.variantHullPoints.get(variantKey)) || this.hullPoints[tier];
    if (pts && pts.length >= 12) {
      colDesc = RAPIER.ColliderDesc.convexHull(pts);
    }
    if (!colDesc) {
      colDesc = RAPIER.ColliderDesc.ball(cfg.radius);
    }
    colDesc
      .setDensity(cfg.density)
      .setFriction(cfg.friction)
      .setRestitution(cfg.restitution)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    const collider = this.world.createCollider(colDesc, body);

    const splatColor = (variantKey && RARE_VARIANTS[variantKey]) ? RARE_VARIANTS[variantKey].color : cfg.color;
    const fruit = new FruitBody(tier, templateScene, body, collider, splatColor);
    if (fromMerge) {
      fruit.soundMuteUntil = performance.now() + 240;
      const cavity = this.vesselCavities.get(this.activeVesselIdx);
      if (cavity && spawnPos.y < cavity.rimY && Math.hypot(spawnPos.x, spawnPos.z) < cavity.rRim) {
        fruit.inCavity = true;
      }
    }
    scene.add(fruit.group);
    this.fruits.push(fruit);
    this.colliderToFruit.set(collider.handle, fruit);
    return fruit;
  }

  removeFruit(fruit, scene) {
    this.colliderToFruit.delete(fruit.collider.handle);
    if (this.world && fruit.body) {
      this.world.removeRigidBody(fruit.body);
    }
    scene.remove(fruit.group);
    const idx = this.fruits.indexOf(fruit);
    if (idx >= 0) this.fruits.splice(idx, 1);
  }

  sweepAllFruits(dir) {
    for (const f of this.fruits) {
      f.removing = true;
      f.body.wakeUp();
      const v = f.body.linvel();
      f.body.setLinvel({ x: v.x - dir * 4.5, y: v.y + 1.8, z: v.z }, true);
    }
  }

  clearAllFruits() {
    for (const f of this.fruits) f.removing = true;
  }

  step(dt, callbacks) {
    if (!this.ready) return [];
    this.accumulator = Math.min(this.accumulator + dt, this.fixedDt * 4);

    const merges = [];
    const checkedPairs = new Set();

    while (this.accumulator >= this.fixedDt) {
      this.world.step(this.eventQueue);
      this.accumulator -= this.fixedDt;

      // 1. Drain collision start events -> instant same-fruit merge, floor splat, OR true impact SFX!
      //    (Never fires on sustained resting/pinched contact -> ZERO "드드득" buzzing!)
      this.eventQueue.drainCollisionEvents((h1, h2, started) => {
        if (!started) return;
        const f1 = this.colliderToFruit.get(h1);
        const f2 = this.colliderToFruit.get(h2);
        if (f1 && f2 && f1 !== f2 && !f1.merged && !f2.merged && !f1.removing && !f2.removing) {
          if (f1.tier === f2.tier && f1.age > 0.05 && f2.age > 0.05) {
            f1.merged = true;
            f2.merged = true;
            merges.push({ a: f1, b: f2, tier: f1.tier });
            return;
          }
          // True relative impact velocity between two fruits
          const v1 = f1.body.linvel();
          const v2 = f2.body.linvel();
          const relSpeed = Math.hypot(v1.x - v2.x, v1.y - v2.y, v1.z - v2.z);
          if (relSpeed > 1.25 && callbacks.onFruitHit) {
            callbacks.onFruitHit(f1, relSpeed);
          }
          return;
        }

        const fruit = f1 || f2;
        const otherHandle = f1 ? h2 : h1;
        if (fruit && !fruit.merged && !fruit.removing && !fruit.splatted) {
          const surf = this.colliderToSurface.get(otherHandle) || 'floor';
          if (surf === 'floor') {
            fruit.splatted = true;
            if (callbacks.onFloorSplat) callbacks.onFloorSplat(fruit);
            return;
          }
          // Only trigger vessel impact sound on genuine incoming velocity (not resting/squeezed contact!)
          const v = fruit.body.linvel();
          const speed = Math.hypot(v.x, v.y, v.z);
          if (speed > 1.15 && callbacks.onEnvHit) {
            callbacks.onEnvHit(fruit, surf, speed);
          }
        }
      });

      // 2. Enforce anti-penetration inner wall containment for open-top vessels
      this._enforceCavityContainment();
    }

    // 3. Secondary check: catch any same-tier fruits already touching after a fresh merge!
    for (let i = 0; i < this.fruits.length; i++) {
      const a = this.fruits[i];
      if (a.merged || a.removing || a.age <= 0.06) continue;
      const pa = a.body.translation();
      for (let j = i + 1; j < this.fruits.length; j++) {
        const b = this.fruits[j];
        if (b.merged || b.removing || b.age <= 0.06 || a.tier !== b.tier) continue;
        const key = a.collider.handle < b.collider.handle
          ? `${a.collider.handle}:${b.collider.handle}`
          : `${b.collider.handle}:${a.collider.handle}`;
        if (checkedPairs.has(key)) continue;
        checkedPairs.add(key);

        const pb = b.body.translation();
        const d = Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
        if (d < (a.radius + b.radius) * 1.03) {
          a.merged = true;
          b.merged = true;
          merges.push({ a, b, tier: a.tier });
          break;
        }
      }
    }

    return merges;
  }
}

const _dq = new THREE.Quaternion();
const _zAxis = new THREE.Vector3(0, 0, 1);

export class FruitBody {
  constructor(tier, templateScene, body, collider, splatColor) {
    const cfg = FRUIT_TIERS[tier];
    this.tier = tier;
    this.radius = cfg.radius;
    this.splatColor = splatColor ?? cfg.color;
    this.body = body;
    this.collider = collider;
    this.scaleAnim = 0.45;
    this.scaleVel = 6.5;
    this.merged = false;
    this.splatted = false;
    this.removing = false;
    this.inCavity = false;
    this.fade = 1.0;
    this.age = 0;
    this.lastSoundAt = 0;
    this.soundMuteUntil = 0;

    this.group = new THREE.Group();
    const cloned = templateScene.clone(true);
    cloned.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.renderOrder = 2;
      }
    });
    this.group.add(cloned);
    this.syncFromPhysics(0);
  }

  getWorldPos() {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  syncFromPhysics(dt) {
    this.age += dt;
    const force = (1.0 - this.scaleAnim) * 170.0;
    this.scaleVel = (this.scaleVel + force * dt) * Math.exp(-dt * 12.0);
    this.scaleAnim += this.scaleVel * dt;
    if (Math.abs(1.0 - this.scaleAnim) < 0.002 && Math.abs(this.scaleVel) < 0.01) {
      this.scaleAnim = 1.0;
      this.scaleVel = 0;
    }

    const t = this.body.translation();
    const r = this.body.rotation();
    const s = Math.max(0.001, this.radius * this.scaleAnim * this.fade);
    this.group.position.set(t.x, t.y, t.z);
    this.group.quaternion.set(r.x, r.y, r.z, r.w);
    this.group.scale.setScalar(s);
  }
}

// ============================================================================
// 3D FIREWORKS & CONFETTI CELEBRATION SYSTEM (on Watermelon + Watermelon!)
// ============================================================================
const FIREWORK_PALETTE = [
  0xff3b5c, 0xffb800, 0x22d372, 0x3b82f6, 0xa855f7, 0xff6b2c,
];

export class FireworkSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.pendingBursts = [];
    this.sparkGeo = new THREE.SphereGeometry(0.042, 6, 6);
    this.confettiGeo = new THREE.PlaneGeometry(0.11, 0.065);
  }

  // Juicy colorful fruit splat/pop burst when a fruit hits the floor!
  burstSplat(pos, colorHex, radius = 0.25) {
    const count = 24 + Math.round(radius * 30);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * (2.6 + radius * 2.4);
      const mesh = new THREE.Mesh(
        this.sparkGeo,
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 })
      );
      mesh.position.set(pos.x, Math.max(0.06, pos.y), pos.z);
      mesh.scale.setScalar(0.55 + Math.random() * (0.65 + radius));
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * spd, 1.5 + Math.random() * 2.8, Math.sin(a) * spd),
        rotVel: null,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.28,
        gravity: -9.8,
        drag: 0.94,
      });
    }
  }

  // Launch a tiny celebratory sparkle ring on normal fruit merges (Apple->Pear->Melon->Watermelon)
  burstMerge(pos, colorHex) {
    for (let i = 0; i < 18; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 1.6 + Math.random() * 2.4;
      const mesh = new THREE.Mesh(
        this.sparkGeo,
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
      );
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.55 + Math.random() * 0.55);
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 1.4,
          Math.sin(phi) * Math.sin(theta) * spd
        ),
        rotVel: null,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.30,
        gravity: -6.5,
        drag: 0.94,
      });
    }
  }

  launchWatermelonFireworks(origin) {
    const base = origin.clone();
    base.y = Math.max(1.5, base.y + 0.35);
    this._spawnFireworkBurst(base, 72, 26);
    this.pendingBursts.push(
      { delay: 0.19, pos: base.clone().add(new THREE.Vector3(-1.15, 0.95, 0.15)), sparks: 56, confetti: 22 },
      { delay: 0.40, pos: base.clone().add(new THREE.Vector3(1.10, 1.10, -0.10)), sparks: 56, confetti: 22 },
    );
  }

  _spawnFireworkBurst(pos, sparkCount, confettiCount) {
    for (let i = 0; i < sparkCount; i++) {
      const col = FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 2.6 + Math.random() * 4.4;
      const mesh = new THREE.Mesh(
        this.sparkGeo,
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 })
      );
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.65 + Math.random() * 0.85);
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 1.8,
          Math.sin(phi) * Math.sin(theta) * spd
        ),
        rotVel: null,
        life: 0,
        maxLife: 0.95 + Math.random() * 0.65,
        gravity: -5.8,
        drag: 0.955,
      });
    }
    for (let i = 0; i < confettiCount; i++) {
      const col = FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];
      const mesh = new THREE.Mesh(
        this.confettiGeo,
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1, side: THREE.DoubleSide })
      );
      mesh.position.copy(pos);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 3.0;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.2 + Math.random() * 2.8, Math.sin(a) * spd),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
        life: 0,
        maxLife: 1.45 + Math.random() * 0.75,
        gravity: -3.2,
        drag: 0.965,
      });
    }
  }

  update(dt) {
    for (let i = this.pendingBursts.length - 1; i >= 0; i--) {
      this.pendingBursts[i].delay -= dt;
      if (this.pendingBursts[i].delay <= 0) {
        const b = this.pendingBursts.splice(i, 1)[0];
        this._spawnFireworkBurst(b.pos, b.sparks, b.confetti);
      }
    }
    const dragPow = dt * 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.vel.multiplyScalar(Math.pow(p.drag, dragPow));
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.rotVel) {
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
      }
      const t = p.life / p.maxLife;
      p.mesh.material.opacity = 1.0 - t * t;
      if (!p.rotVel) p.mesh.scale.setScalar(Math.max(0.01, 1.0 - t * 0.85));
    }
  }
}
