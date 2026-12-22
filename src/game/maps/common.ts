import * as THREE from 'three';
import { LANE_WIDTH } from '../types';
import type { PbrSet } from '../ProceduralTextures';

export const CHUNK_LENGTH = 24;
export const FLOOR_WIDTH = LANE_WIDTH * 3 + 2.4;

/**
 * Shared materials and geometries. Everything is created once and reused by
 * every chunk and every spawn, so nothing is allocated per frame.
 */
export class Cache {
  private mats = new Map<string, THREE.Material>();
  private geos = new Map<string, THREE.BufferGeometry>();

  mat<T extends THREE.Material>(key: string, make: () => T): T {
    let m = this.mats.get(key);
    if (!m) {
      m = make();
      this.mats.set(key, m);
    }
    return m as T;
  }

  geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geos.get(key);
    if (!g) {
      g = make();
      this.geos.set(key, g);
    }
    return g;
  }

  box(w: number, h: number, d: number): THREE.BufferGeometry {
    return this.geo(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
  }

  cyl(r: number, h: number, seg = 10): THREE.BufferGeometry {
    return this.geo(`cyl${r}|${h}|${seg}`, () => new THREE.CylinderGeometry(r, r, h, seg));
  }

  sphere(r: number, seg = 10): THREE.BufferGeometry {
    return this.geo(`sph${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)));
  }

  /** Horizontal floor strip, centred on the origin, lying on XZ. */
  floor(w: number, l: number): THREE.BufferGeometry {
    return this.geo(`floor${w}|${l}`, () => {
      const g = new THREE.PlaneGeometry(w, l);
      g.rotateX(-Math.PI / 2);
      return g;
    });
  }

  basic(color: number): THREE.MeshBasicMaterial {
    return this.mat(`basic${color}`, () => new THREE.MeshBasicMaterial({ color }));
  }

  dispose(): void {
    this.mats.forEach((m) => m.dispose());
    this.geos.forEach((g) => g.dispose());
  }
}

/** PBR material from a texture set, with optional tint. */
export function pbrMat(
  set: PbrSet,
  o: { roughness?: number; metalness?: number; color?: number; normalScale?: number } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1),
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 0,
    color: o.color ?? 0xffffff,
  });
}

/** Adds a mesh at a position with optional rotation and shadow flag. */
export function add(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  o: { rx?: number; ry?: number; rz?: number; shadow?: boolean; sx?: number; sy?: number; sz?: number } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) {
    m.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  }
  m.castShadow = !!o.shadow;
  m.receiveShadow = !!o.shadow;
  parent.add(m);
  return m;
}

/** Many copies of one geometry in a single draw call. Items: [x, y, z, sx?, sy?, sz?]. */
export function instanced(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: number[][],
  shadow = false,
): void {
  if (items.length === 0) return;
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  items.forEach((it, i) => {
    p.set(it[0], it[1], it[2]);
    s.set(it[3] ?? 1, it[4] ?? 1, it[5] ?? 1);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = shadow;
  im.receiveShadow = shadow;
  parent.add(im);
}
