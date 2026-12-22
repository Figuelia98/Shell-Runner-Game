import * as THREE from 'three';
import {
  HIGH_BARRIER_BOTTOM,
  HIGH_BARRIER_TOP,
  JETPACK_HEIGHT,
  LANE_X,
  LOW_BARRIER_HEIGHT,
  RAMP_LENGTH,
  TRAIN_HEIGHT,
  type MapId,
  type PowerUpType,
} from './types';
import type { TexturePack } from './ProceduralTextures';
import { MAPS, MAP_ORDER, type MapConfig, type TrainSkin } from './maps/MapDefs';
import { CHUNK_LENGTH, Cache, pbrMat } from './maps/common';
import { buildMapChunk } from './maps/mapDecor';

export type ObstacleKind = 'train' | 'ramp' | 'low_barrier' | 'high_barrier';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  lane: number;
  z: number; // centre Z in world space (player at Z=0, entities approach from -Z toward +Z)
  length: number;
  width: number;
  height: number;
  bottomY: number;
  speedBonus: number; // >0 for oncoming express trains
  canStandOn: boolean;
  mesh: THREE.Object3D;
  smashed: boolean;
}

export type CollectibleKind = 'pizza' | 'ooze' | 'powerup';

export interface CollectibleEntity {
  id: number;
  kind: CollectibleKind;
  powerUpType?: PowerUpType;
  lane: number;
  x: number;
  y: number;
  z: number;
  baseY: number;
  mesh: THREE.Object3D;
  collected: boolean;
  magnetized: boolean;
}

interface TrackChunk {
  group: THREE.Group;
  z: number;
  decor: Record<MapId, THREE.Group>;
}

const SPAWN_START = -36;
const CHUNK_COUNT = 8;

export class WorldGenerator {
  private scene: THREE.Scene;
  private textures: TexturePack;
  private cache = new Cache();
  private chunks: TrackChunk[] = [];
  private obstacles: ObstacleEntity[] = [];
  private collectibles: CollectibleEntity[] = [];
  private entitiesGroup = new THREE.Group();
  private chunksGroup = new THREE.Group();

  private readonly chunkLength = CHUNK_LENGTH;
  private nextId = 1;
  private spawnZCursor = SPAWN_START;
  private map: MapConfig = MAPS.rail;

  // Shared materials (hoisted: created once, reused by every spawn)
  private roofMat: THREE.MeshStandardMaterial;
  private frontMat: THREE.MeshStandardMaterial;
  private windshieldMat: THREE.MeshBasicMaterial;
  private headLightMats: Record<'fast' | 'slow', THREE.MeshBasicMaterial>;
  private railMat: THREE.MeshStandardMaterial;
  private legMat: THREE.MeshStandardMaterial;
  private beaconMat: THREE.MeshBasicMaterial;
  private polePoleMat: THREE.MeshStandardMaterial;
  private stripMat: THREE.MeshBasicMaterial;
  private crustMat: THREE.MeshStandardMaterial;
  private cheeseMat: THREE.MeshStandardMaterial;
  private pepperoniMat: THREE.MeshBasicMaterial;
  private oozeMat: THREE.MeshStandardMaterial;
  private capMat: THREE.MeshStandardMaterial;
  private powerMats: Record<PowerUpType, THREE.MeshStandardMaterial>;
  private powerRingMats: Record<PowerUpType, THREE.MeshBasicMaterial>;

  // Shared geometries
  private sliceGeo: THREE.ExtrudeGeometry;
  private crustGeo: THREE.BufferGeometry;
  private pepGeo: THREE.BufferGeometry;
  private oozeTubeGeo: THREE.BufferGeometry;
  private oozeCapGeo: THREE.BufferGeometry;
  private powerCoreGeo: THREE.BufferGeometry;
  private powerRingGeo: THREE.BufferGeometry;
  private rampGeo: THREE.BufferGeometry;
  private rampRailGeo: THREE.BufferGeometry;
  private headLightGeo: THREE.BufferGeometry;
  private acGeo: THREE.BufferGeometry;
  private beaconGeo: THREE.BufferGeometry;
  private poleGeo: THREE.BufferGeometry;

  constructor(scene: THREE.Scene, textures: TexturePack) {
    this.scene = scene;
    this.textures = textures;
    this.scene.add(this.chunksGroup);
    this.scene.add(this.entitiesGroup);

    const C = this.cache;
    this.roofMat = C.mat('roof', () => new THREE.MeshStandardMaterial({ color: 0x3b4152, roughness: 0.6, metalness: 0.35 }));
    this.frontMat = C.mat('front', () => new THREE.MeshStandardMaterial({ color: 0x202533, roughness: 0.4, metalness: 0.6 }));
    this.windshieldMat = C.basic(0x8be4ff);
    this.headLightMats = {
      fast: C.basic(0xffef70),
      slow: C.basic(0xffaa44),
    };
    this.railMat = C.mat('ramp-rail', () => new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x5c4200, emissiveIntensity: 0.35 }));
    this.legMat = C.mat('barrier-leg', () => new THREE.MeshStandardMaterial({ color: 0x2b303f, metalness: 0.6, roughness: 0.4 }));
    this.beaconMat = C.basic(0xff3b30);
    this.polePoleMat = C.mat('high-pole', () => new THREE.MeshStandardMaterial({ color: 0x3b4152, metalness: 0.7, roughness: 0.3 }));
    this.stripMat = C.basic(0x3dff8b);
    this.crustMat = C.mat('crust', () => new THREE.MeshStandardMaterial({ color: 0xc97b2c, roughness: 0.7 }));
    this.cheeseMat = C.mat('cheese', () => new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x6b4700, emissiveIntensity: 0.3, roughness: 0.35 }));
    this.pepperoniMat = C.basic(0xd92e2e);
    this.oozeMat = C.mat('ooze', () => new THREE.MeshStandardMaterial({ color: 0x3dff8b, emissive: 0x1de86c, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.1 }));
    this.capMat = C.mat('ooze-cap', () => new THREE.MeshStandardMaterial({ color: 0x262c3a, metalness: 0.8, roughness: 0.25 }));
    this.powerMats = {
      magnet: C.mat('pw-magnet', () => new THREE.MeshStandardMaterial({ color: 0xff4f7b, emissive: 0xb81642, emissiveIntensity: 0.7, roughness: 0.2 })),
      sneakers: C.mat('pw-sneakers', () => new THREE.MeshStandardMaterial({ color: 0x39e5ff, emissive: 0x0b8aa8, emissiveIntensity: 0.7, roughness: 0.2 })),
      jetpack: C.mat('pw-jetpack', () => new THREE.MeshStandardMaterial({ color: 0x42ff8c, emissive: 0x0c9646, emissiveIntensity: 0.75, roughness: 0.2 })),
      double: C.mat('pw-double', () => new THREE.MeshStandardMaterial({ color: 0xffd43b, emissive: 0x996d00, emissiveIntensity: 0.75, roughness: 0.2 })),
    };
    this.powerRingMats = {
      magnet: C.mat('ring-magnet', () => new THREE.MeshBasicMaterial({ color: 0xff4f7b, transparent: true, opacity: 0.85 })),
      sneakers: C.mat('ring-sneakers', () => new THREE.MeshBasicMaterial({ color: 0x39e5ff, transparent: true, opacity: 0.85 })),
      jetpack: C.mat('ring-jetpack', () => new THREE.MeshBasicMaterial({ color: 0x42ff8c, transparent: true, opacity: 0.85 })),
      double: C.mat('ring-double', () => new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.85 })),
    };

    // Pizza slice: triangular extrusion with a bevel
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.34);
    shape.lineTo(-0.34, 0.34);
    shape.lineTo(0.34, 0.34);
    shape.closePath();
    this.sliceGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
    this.sliceGeo.translate(0, 0, -0.05);
    this.crustGeo = C.geo('crust-bar', () => {
      const g = new THREE.CylinderGeometry(0.085, 0.085, 0.72, 10);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    this.pepGeo = C.geo('pepperoni', () => {
      const g = new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10);
      g.rotateX(Math.PI / 2);
      return g;
    });
    this.oozeTubeGeo = C.cyl(0.24, 0.78, 12);
    this.oozeCapGeo = C.cyl(0.29, 0.12, 12);
    this.powerCoreGeo = C.geo('power-core', () => new THREE.OctahedronGeometry(0.48, 0));
    this.powerRingGeo = C.geo('power-ring', () => new THREE.TorusGeometry(0.68, 0.065, 8, 24));
    this.rampGeo = C.geo('ramp', () => {
      const width = 2.15;
      const shape2 = new THREE.Shape();
      shape2.moveTo(0, 0);
      shape2.lineTo(RAMP_LENGTH, 0);
      shape2.lineTo(RAMP_LENGTH, TRAIN_HEIGHT);
      shape2.closePath();
      const g = new THREE.ExtrudeGeometry(shape2, { depth: width, bevelEnabled: false });
      g.translate(-RAMP_LENGTH / 2, 0, -width / 2);
      g.rotateY(Math.PI / 2);
      return g;
    });
    this.rampRailGeo = C.box(0.14, 0.24, Math.hypot(RAMP_LENGTH, TRAIN_HEIGHT));
    this.headLightGeo = C.geo('headlight', () => new THREE.CircleGeometry(0.18, 12));
    this.acGeo = C.box(1.25, 0.18, 1.8);
    this.beaconGeo = C.sphere(0.11, 8);
    this.poleGeo = C.cyl(0.1, HIGH_BARRIER_TOP + 0.1, 8);

    // Build every map's scenery once; switching maps only toggles visibility.
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const group = new THREE.Group();
      const z = 18 - i * this.chunkLength;
      group.position.z = z;
      const decor = {} as Record<MapId, THREE.Group>;
      for (const id of MAP_ORDER) {
        const g = buildMapChunk(id, i, this.textures, this.cache);
        g.visible = false;
        group.add(g);
        decor[id] = g;
      }
      this.chunksGroup.add(group);
      this.chunks.push({ group, z, decor });
    }

    this.setMap('rail');
    this.reset();
  }

  /** Switches the visible scenery and the spawn rules to another map. */
  setMap(id: MapId): void {
    this.map = MAPS[id];
    for (const chunk of this.chunks) {
      for (const m of MAP_ORDER) chunk.decor[m].visible = m === id;
    }
  }

  reset(): void {
    this.clearEntities();
    this.spawnZCursor = SPAWN_START;
    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      chunk.z = 18 - i * this.chunkLength;
      chunk.group.position.z = chunk.z;
    }
    this.fillAhead(0, false);
  }

  private clearEntities(): void {
    for (const o of this.obstacles) this.entitiesGroup.remove(o.mesh);
    for (const c of this.collectibles) this.entitiesGroup.remove(c.mesh);
    this.obstacles = [];
    this.collectibles = [];
  }

  getObstacles(): ObstacleEntity[] {
    return this.obstacles;
  }

  getCollectibles(): CollectibleEntity[] {
    return this.collectibles;
  }

  removeCollectible(item: CollectibleEntity): void {
    item.collected = true;
    this.entitiesGroup.remove(item.mesh);
  }

  smashObstacle(obs: ObstacleEntity): void {
    obs.smashed = true;
    this.entitiesGroup.remove(obs.mesh);
  }

  update(dt: number, time: number, worldSpeed: number, difficulty: number, jetpackActive: boolean): void {
    // Move & recycle track chunks
    const recycleThreshold = 28;
    let farthestZ = Infinity;
    for (const chunk of this.chunks) {
      if (chunk.z < farthestZ) farthestZ = chunk.z;
    }
    for (const chunk of this.chunks) {
      chunk.z += worldSpeed * dt;
      if (chunk.z > recycleThreshold) {
        chunk.z = farthestZ - this.chunkLength;
        farthestZ = chunk.z;
      }
      chunk.group.position.z = chunk.z;
    }

    // Move obstacles
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      if (obs.smashed) {
        this.obstacles.splice(i, 1);
        continue;
      }
      const dz = (worldSpeed + (obs.z < 5 ? obs.speedBonus : obs.speedBonus * 0.5)) * dt;
      obs.z += dz;
      obs.mesh.position.z = obs.z;

      if (obs.z - obs.length / 2 > 18) {
        this.entitiesGroup.remove(obs.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Move & animate collectibles
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const col = this.collectibles[i];
      if (col.collected) {
        this.collectibles.splice(i, 1);
        continue;
      }
      col.z += worldSpeed * dt;
      if (!col.magnetized) {
        col.y = col.baseY + Math.sin(time * 4.5 + col.id * 0.6) * 0.14;
      }
      col.mesh.position.set(col.x, col.y, col.z);
      col.mesh.rotation.y += dt * (col.kind === 'powerup' ? 2.8 : 2.2);

      if (col.z > 14) {
        this.entitiesGroup.remove(col.mesh);
        this.collectibles.splice(i, 1);
      }
    }

    // Keep track populated ahead of spawn cursor
    this.spawnZCursor += worldSpeed * dt;
    this.fillAhead(difficulty, jetpackActive);
  }

  private fillAhead(difficulty: number, jetpackActive = false): void {
    const horizonZ = -165;
    const d = Math.min(1, difficulty * this.map.densityMult);
    while (this.spawnZCursor > horizonZ) {
      if (jetpackActive) {
        // Sky-pizza ribbons while soaring on Ooze Glider!
        this.spawnSkyPizzaWave(this.spawnZCursor);
        this.spawnZCursor -= 20;
      } else {
        const consumed = this.spawnPattern(this.spawnZCursor, d);
        this.spawnZCursor -= consumed;
      }
    }
  }

  // ---------------------------------------------------------- materials

  private trainMat(skin: TrainSkin): THREE.MeshStandardMaterial {
    return this.cache.mat(`train-${skin}`, () =>
      pbrMat(this.textures.trains[skin], { roughness: 0.35, metalness: 0.45 }),
    );
  }

  private hazardMat(): THREE.MeshStandardMaterial {
    if (this.map.hazard === 'wood') {
      return this.cache.mat('hazard-wood', () => pbrMat(this.textures.wood, { roughness: 0.65 }));
    }
    return this.cache.mat('hazard-stripe', () => pbrMat(this.textures.hazard, { roughness: 0.45, metalness: 0.15 }));
  }

  // ---------------------------------------------------------- spawning

  private spawnSkyPizzaWave(zStart: number): void {
    const lane = Math.floor(Math.random() * 3);
    for (let i = 0; i < 6; i++) {
      this.spawnPizza(lane, zStart - i * 2.8, JETPACK_HEIGHT + 0.3);
    }
    if (Math.random() < 0.35) {
      const sideLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
      this.spawnOoze(sideLane, zStart - 7, JETPACK_HEIGHT + 0.3);
    }
  }

  private spawnPattern(zStart: number, difficulty: number): number {
    const roll = Math.random();
    const safeGap = Math.max(11.5, 16.5 - difficulty * 3.8);

    // 1. Train with climbable ramp + rooftop pizzas
    if (roll < 0.24) {
      const lane = Math.floor(Math.random() * 3);
      const otherLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
      this.spawnRamp(lane, zStart);
      this.spawnTrain(lane, zStart - RAMP_LENGTH / 2 - 8.5, 17, 0);
      for (let i = 0; i < 5; i++) {
        this.spawnPizza(lane, zStart - 2.5 - i * 3.1, TRAIN_HEIGHT + 0.95);
      }
      if (Math.random() < 0.65) {
        this.spawnLowBarrier(otherLane, zStart - 10);
      } else {
        this.spawnPizzaLine(otherLane, zStart - 2, 5, 0.95);
      }
      this.maybeSpawnPickup(otherLane === 0 ? 2 : 0, zStart - 14);
      return 24 + safeGap * 0.5;
    }

    // 2. Classic two-train canyon (guaranteed 1 open lane)
    if (roll < 0.44) {
      const openLane = Math.floor(Math.random() * 3);
      const movingChance = Math.min(0.65, 0.2 + difficulty * 0.45);
      for (let l = 0; l < 3; l++) {
        if (l === openLane) {
          this.spawnPizzaLine(l, zStart - 2, 5, 0.95);
          if (Math.random() < 0.35) this.spawnOoze(l, zStart - 18, 1.0);
          continue;
        }
        const isMoving = Math.random() < movingChance;
        const speedBonus = isMoving ? 8.5 + difficulty * 6 : 0;
        const len = 14 + (Math.random() < 0.5 ? 4 : 0);
        this.spawnTrain(l, zStart - 8, len, speedBonus);
      }
      return 22 + safeGap * 0.55;
    }

    // 3. Staggered barriers (jump & roll rhythm!)
    if (roll < 0.66) {
      const lanes = [0, 1, 2];
      lanes.sort(() => Math.random() - 0.5);
      const b1Type = Math.random() < 0.5 ? 'low' : 'high';
      const b2Type = b1Type === 'low' ? 'high' : 'low';
      if (b1Type === 'low') {
        this.spawnLowBarrier(lanes[0], zStart);
        this.spawnPizzaArc(lanes[0], zStart, 3.0);
      } else {
        this.spawnHighBarrier(lanes[0], zStart);
        this.spawnPizza(lanes[0], zStart, 0.6);
      }
      if (b2Type === 'low') {
        this.spawnLowBarrier(lanes[1], zStart - 1.5);
      } else {
        this.spawnHighBarrier(lanes[1], zStart - 1.5);
      }
      this.spawnPizzaLine(lanes[2], zStart + 2, 4, 0.95);
      this.maybeSpawnPickup(lanes[2], zStart - 10);
      return 12 + safeGap * 0.55;
    }

    // 4. Triple-row mixed hurdle (jump low OR slide under high OR dodge)
    if (roll < 0.84) {
      const mode = Math.random() < 0.5 ? 'all_low' : 'all_high';
      const bonusLane = Math.floor(Math.random() * 3);
      for (let l = 0; l < 3; l++) {
        if (mode === 'all_low') this.spawnLowBarrier(l, zStart);
        else this.spawnHighBarrier(l, zStart);
      }
      if (mode === 'all_low') {
        this.spawnPizzaArc(bonusLane, zStart, 3.1);
      } else {
        this.spawnPizzaLine(bonusLane, zStart + 2.5, 3, 0.58);
      }
      this.maybeSpawnPickup(bonusLane, zStart - 9);
      return 11 + safeGap * 0.65;
    }

    // 5. Fast express lane + ramps on side (rewarding!)
    const expressLane = Math.floor(Math.random() * 3);
    const rampLane = (expressLane + 1) % 3;
    this.spawnTrain(expressLane, zStart - 12, 16, 10 + difficulty * 6);
    this.spawnRamp(rampLane, zStart);
    this.spawnTrain(rampLane, zStart - RAMP_LENGTH / 2 - 7.5, 15, 0);
    this.spawnPizzaLine(rampLane, zStart - 5, 5, TRAIN_HEIGHT + 0.95);
    this.maybeSpawnPickup(rampLane, zStart - 15);
    return 24 + safeGap * 0.45;
  }

  private maybeSpawnPickup(lane: number, z: number): void {
    const r = Math.random();
    if (r < 0.16) {
      const types: PowerUpType[] = ['magnet', 'sneakers', 'jetpack', 'double'];
      const chosen = types[Math.floor(Math.random() * types.length)];
      this.spawnPowerUp(lane, z, chosen, 1.35);
    } else if (r < 0.42) {
      this.spawnOoze(lane, z, 1.1);
    }
  }

  private spawnTrain(lane: number, z: number, length: number, speedBonus: number): void {
    const group = new THREE.Group();
    const width = 2.18;
    const skins = this.map.trainSkins;
    const mat = this.trainMat(skins[Math.floor(Math.random() * skins.length)]);
    const body = new THREE.Mesh(
      this.cache.box(width, TRAIN_HEIGHT - 0.18, length),
      [mat, mat, this.roofMat, this.roofMat, mat, mat],
    );
    body.position.y = TRAIN_HEIGHT / 2 - 0.05;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Front nose, windshield & bumper
    const windshield = new THREE.Mesh(this.cache.box(1.75, 0.72, 0.12), this.windshieldMat);
    windshield.position.set(0, TRAIN_HEIGHT * 0.68, length / 2 + 0.04);
    const bumper = new THREE.Mesh(this.cache.box(width + 0.08, 0.34, 0.25), this.frontMat);
    bumper.position.set(0, 0.36, length / 2 + 0.05);
    group.add(windshield, bumper);

    // Headlights (brighter amber on moving express trains)
    const headMat = speedBonus > 0 ? this.headLightMats.fast : this.headLightMats.slow;
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(this.headLightGeo, headMat);
      hl.position.set(side * 0.68, 0.85, length / 2 + 0.08);
      group.add(hl);
    }

    // Roof AC units
    for (let rz = -length / 2 + 3.2; rz < length / 2 - 2.2; rz += 5.5) {
      const ac = new THREE.Mesh(this.acGeo, this.frontMat);
      ac.position.set(0, TRAIN_HEIGHT + 0.02, rz);
      group.add(ac);
    }

    group.position.set(LANE_X[lane], 0, z);
    this.entitiesGroup.add(group);
    this.obstacles.push({
      id: this.nextId++,
      kind: 'train',
      lane,
      z,
      length,
      width,
      height: TRAIN_HEIGHT,
      bottomY: 0,
      speedBonus,
      canStandOn: true,
      mesh: group,
      smashed: false,
    });
  }

  private spawnRamp(lane: number, z: number): void {
    const group = new THREE.Group();
    const width = 2.15;
    const hazard = this.hazardMat();
    const mesh = new THREE.Mesh(this.rampGeo, hazard);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(this.rampRailGeo, this.railMat);
      rail.position.set(side * (width / 2 - 0.04), TRAIN_HEIGHT / 2 + 0.1, 0);
      rail.rotation.x = Math.atan2(TRAIN_HEIGHT, RAMP_LENGTH);
      group.add(rail);
    }

    group.position.set(LANE_X[lane], 0, z);
    this.entitiesGroup.add(group);
    this.obstacles.push({
      id: this.nextId++,
      kind: 'ramp',
      lane,
      z,
      length: RAMP_LENGTH,
      width,
      height: TRAIN_HEIGHT,
      bottomY: 0,
      speedBonus: 0,
      canStandOn: true,
      mesh: group,
      smashed: false,
    });
  }

  private spawnLowBarrier(lane: number, z: number): void {
    const group = new THREE.Group();
    const width = 2.15;
    const panel = new THREE.Mesh(this.cache.box(width, 0.56, 0.28), this.hazardMat());
    panel.position.y = LOW_BARRIER_HEIGHT - 0.28;
    panel.castShadow = true;
    group.add(panel);

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(this.cache.box(0.18, LOW_BARRIER_HEIGHT, 0.36), this.legMat);
      leg.position.set(side * 0.88, LOW_BARRIER_HEIGHT / 2, 0);
      leg.castShadow = true;
      group.add(leg);
    }

    const beacon = new THREE.Mesh(this.beaconGeo, this.beaconMat);
    beacon.position.set(0, LOW_BARRIER_HEIGHT + 0.1, 0);
    group.add(beacon);

    group.position.set(LANE_X[lane], 0, z);
    this.entitiesGroup.add(group);
    this.obstacles.push({
      id: this.nextId++,
      kind: 'low_barrier',
      lane,
      z,
      length: 0.55,
      width,
      height: LOW_BARRIER_HEIGHT,
      bottomY: 0,
      speedBonus: 0,
      canStandOn: false,
      mesh: group,
      smashed: false,
    });
  }

  private spawnHighBarrier(lane: number, z: number): void {
    const group = new THREE.Group();
    const width = 2.25;
    const signH = HIGH_BARRIER_TOP - HIGH_BARRIER_BOTTOM;
    const bar = new THREE.Mesh(this.cache.box(width, signH, 0.38), this.hazardMat());
    bar.position.y = HIGH_BARRIER_BOTTOM + signH / 2;
    bar.castShadow = true;
    group.add(bar);

    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(this.poleGeo, this.polePoleMat);
      pole.position.set(side * 1.08, (HIGH_BARRIER_TOP + 0.1) / 2, 0);
      group.add(pole);
    }
    // Glowing strip under the bar: the "SLIDE!" cue
    const strip = new THREE.Mesh(this.cache.box(1.4, 0.08, 0.42), this.stripMat);
    strip.position.y = HIGH_BARRIER_BOTTOM + 0.02;
    group.add(strip);

    group.position.set(LANE_X[lane], 0, z);
    this.entitiesGroup.add(group);
    this.obstacles.push({
      id: this.nextId++,
      kind: 'high_barrier',
      lane,
      z,
      length: 0.55,
      width,
      height: HIGH_BARRIER_TOP,
      bottomY: HIGH_BARRIER_BOTTOM,
      speedBonus: 0,
      canStandOn: false,
      mesh: group,
      smashed: false,
    });
  }

  private spawnPizzaLine(lane: number, zStart: number, count: number, y: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnPizza(lane, zStart - i * 2.5, y);
    }
  }

  private spawnPizzaArc(lane: number, zCenter: number, peakY: number): void {
    for (let i = -2; i <= 2; i++) {
      const t = i / 2;
      const y = peakY - t * t * (peakY - 1.05);
      this.spawnPizza(lane, zCenter + i * 1.85, y);
    }
  }

  private spawnPizza(lane: number, z: number, y: number): void {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(this.sliceGeo, this.cheeseMat));
    const crust = new THREE.Mesh(this.crustGeo, this.crustMat);
    crust.position.set(0, 0.34, 0);
    group.add(crust);
    for (const [px, py] of [
      [-0.12, 0.14],
      [0.12, 0.12],
      [0.0, -0.08],
    ]) {
      const pep = new THREE.Mesh(this.pepGeo, this.pepperoniMat);
      pep.position.set(px, py, 0);
      group.add(pep);
    }

    group.rotation.z = -0.22;
    group.position.set(LANE_X[lane], y, z);
    this.entitiesGroup.add(group);
    this.collectibles.push({
      id: this.nextId++,
      kind: 'pizza',
      lane,
      x: LANE_X[lane],
      y,
      baseY: y,
      z,
      mesh: group,
      collected: false,
      magnetized: false,
    });
  }

  private spawnOoze(lane: number, z: number, y: number): void {
    const group = new THREE.Group();
    const tube = new THREE.Mesh(this.oozeTubeGeo, this.oozeMat);
    const capTop = new THREE.Mesh(this.oozeCapGeo, this.capMat);
    capTop.position.y = 0.4;
    const capBot = new THREE.Mesh(this.oozeCapGeo, this.capMat);
    capBot.position.y = -0.4;
    group.add(tube, capTop, capBot);
    group.rotation.z = 0.35;
    group.position.set(LANE_X[lane], y, z);
    this.entitiesGroup.add(group);
    this.collectibles.push({
      id: this.nextId++,
      kind: 'ooze',
      lane,
      x: LANE_X[lane],
      y,
      baseY: y,
      z,
      mesh: group,
      collected: false,
      magnetized: false,
    });
  }

  private spawnPowerUp(lane: number, z: number, type: PowerUpType, y: number): void {
    const group = new THREE.Group();
    const core = new THREE.Mesh(this.powerCoreGeo, this.powerMats[type]);
    const ring = new THREE.Mesh(this.powerRingGeo, this.powerRingMats[type]);
    group.add(core, ring);
    group.position.set(LANE_X[lane], y, z);
    this.entitiesGroup.add(group);
    this.collectibles.push({
      id: this.nextId++,
      kind: 'powerup',
      powerUpType: type,
      lane,
      x: LANE_X[lane],
      y,
      baseY: y,
      z,
      mesh: group,
      collected: false,
      magnetized: false,
    });
  }

  dispose(): void {
    this.cache.dispose();
    this.sliceGeo.dispose();
  }
}
