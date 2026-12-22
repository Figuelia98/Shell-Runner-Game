import * as THREE from 'three';
import type { MapId } from '../types';
import type { TexturePack } from '../ProceduralTextures';
import { CHUNK_LENGTH, Cache, FLOOR_WIDTH, add, instanced, pbrMat } from './common';

const L = CHUNK_LENGTH;

type Builder = (g: THREE.Group, T: TexturePack, C: Cache, i: number) => void;

// ---------------------------------------------------------------- Rail Yard
const buildRail: Builder = (g, T, C) => {
  add(g, C.floor(FLOOR_WIDTH, L), C.mat('rail-floor', () => pbrMat(T.rail, { roughness: 0.85, metalness: 0.1 })), 0, 0, 0, { shadow: true });
  const wall = C.mat('rail-wall', () => pbrMat(T.tile, { roughness: 0.6 }));
  add(g, C.box(0.8, 7.6, L), wall, -6.4, 3.8, 0, { shadow: true });
  add(g, C.box(0.8, 7.6, L), wall, 6.4, 3.8, 0, { shadow: true });
  const steel = C.mat('steel-dark', () => new THREE.MeshStandardMaterial({ color: 0x3a4052, roughness: 0.5, metalness: 0.45 }));
  for (const lz of [-6, 6]) {
    add(g, C.box(0.65, 7.6, 0.75), steel, -5.7, 3.8, lz, { shadow: true });
    add(g, C.box(0.65, 7.6, 0.75), steel, 5.7, 3.8, lz, { shadow: true });
    add(g, C.box(12.4, 0.55, 0.65), steel, 0, 7.45, lz, { shadow: true });
  }
  instanced(g, C.box(4.2, 0.12, 0.25), C.basic(0xffe49c), [
    [0, 7.12, -6],
    [0, 7.12, 6],
  ]);
  // Yard signal posts along the edges
  instanced(g, C.cyl(0.1, 3.4, 6), steel, [
    [-7.6, 1.7, -9],
    [-7.6, 1.7, 9],
    [7.6, 1.7, -9],
    [7.6, 1.7, 9],
  ], true);
};

// ------------------------------------------------------------ Brooklyn Bridge
const buildBridge: Builder = (g, T, C, i) => {
  add(g, C.floor(FLOOR_WIDTH, L), C.mat('deck-floor', () => pbrMat(T.deck, { roughness: 0.7 })), 0, 0, 0, { shadow: true });
  // River far below
  add(g, C.floor(70, L), C.mat('river', () => pbrMat(T.water, { roughness: 0.12, metalness: 0.2 })), 0, -3.2, 0);

  const steel = C.mat('bridge-steel', () => pbrMat(T.steel, { roughness: 0.5, metalness: 0.4 }));
  // Truss chords and posts running along both sides
  for (const sx of [-7.4, 7.4]) {
    add(g, C.box(0.5, 0.5, L), steel, sx, 6.6, 0, { shadow: true });
    add(g, C.box(0.5, 0.5, L), steel, sx, 0.8, 0, { shadow: true });
    instanced(g, C.box(0.35, 5.8, 0.35), steel, [
      [sx, 3.7, -10],
      [sx, 3.7, -2],
      [sx, 3.7, 6],
      [sx, 3.7, 14],
    ], true);
  }
  // Cross girders over the lanes
  add(g, C.box(14.8, 0.35, 0.35), steel, 0, 6.5, -10, { shadow: true });
  add(g, C.box(14.8, 0.35, 0.35), steel, 0, 6.5, 10, { shadow: true });

  // Suspension cables sagging between towers
  const cable = C.mat('cable', () => new THREE.MeshStandardMaterial({ color: 0x9aa5b8, roughness: 0.3, metalness: 0.8 }));
  for (const sx of [-7.6, 7.6]) add(g, C.box(0.14, 0.14, L), cable, sx, 11.6, 0);

  // Towers appear on every other chunk
  if (i % 2 === 0) {
    for (const sx of [-7.6, 7.6]) add(g, C.box(0.9, 17, 0.9), steel, sx, 8.5, 0, { shadow: true });
    add(g, C.box(16, 0.6, 0.6), steel, 0, 15.5, 0, { shadow: true });
  }

  // Lamps on the top chord
  const lampMat = C.basic(0xbfe6ff);
  instanced(g, C.sphere(0.2, 8), lampMat, [
    [-7.4, 7.0, -8],
    [7.4, 7.0, -8],
    [-7.4, 7.0, 8],
    [7.4, 7.0, 8],
  ]);
};

// -------------------------------------------------------------- Harbor Docks
const buildDocks: Builder = (g, T, C, i) => {
  add(g, C.floor(FLOOR_WIDTH, L), C.mat('wet-floor', () => pbrMat(T.wet, { roughness: 0.28 })), 0, 0, 0, { shadow: true });
  const water = C.mat('harbor-water', () => pbrMat(T.water, { roughness: 0.12, metalness: 0.2 }));
  for (const sx of [-11.5, 11.5]) add(g, C.floor(9, L), water, sx, -0.3, 0);

  // Stacked shipping containers along both quays
  const contMat = C.mat('dock-container', () => pbrMat(T.trains.container, { roughness: 0.45, metalness: 0.35 }));
  const contGeo = C.box(2.4, 2.6, 6);
  for (const sx of [-8.9, 8.9]) {
    [-8, 0, 8].forEach((z, zi) => {
      const count = ((i + zi + (sx > 0 ? 1 : 0)) % 3) + 1;
      for (let k = 0; k < count; k++) {
        add(g, contGeo, contMat, sx, 1.3 + k * 2.6, z, { shadow: true });
      }
    });
  }

  // Gantry crane on even chunks
  if (i % 2 === 0) {
    const crane = C.mat('crane', () => new THREE.MeshStandardMaterial({ color: 0xe7b53b, roughness: 0.5, metalness: 0.3 }));
    for (const sx of [-11.5, 11.5]) add(g, C.box(0.9, 14, 0.9), crane, sx, 7, 0, { shadow: true });
    add(g, C.box(23, 0.8, 0.8), crane, 0, 13.5, 0, { shadow: true });
  }

  // Dock lamps
  instanced(g, C.sphere(0.22, 8), C.basic(0xffd9a0), [
    [-9.4, 5.5, -10],
    [9.4, 5.5, -10],
    [-9.4, 5.5, 10],
    [9.4, 5.5, 10],
  ]);
};

// ------------------------------------------------------------- Times Square
const buildTimes: Builder = (g, T, C, i) => {
  add(g, C.floor(FLOOR_WIDTH, L), C.mat('asphalt-floor', () => pbrMat(T.asphalt, { roughness: 0.75 })), 0, 0, 0, { shadow: true });
  // Crosswalk stripes
  const white = C.basic(0x9c9c9c);
  for (let k = 0; k < 6; k++) add(g, C.box(9, 0.02, 0.6), white, 0, 0.02, -10 + k * 1.2);

  // Tall facades on both sides
  const facade = C.mat('times-facade', () => pbrMat(T.facade, { roughness: 0.5 }));
  for (const s of [-1, 1]) {
    const h = 18 + ((i * 7 + (s > 0 ? 5 : 0)) % 16);
    add(g, C.box(6, h, 10), facade, s * 11.5, h / 2 - 0.5, s > 0 ? -3 : 3, { shadow: true });
  }

  // Billboards and neon signs
  const neon = [C.basic(0xff52d9), C.basic(0x45ecff), C.basic(0xffd43b)];
  for (const s of [-1, 1]) {
    add(g, C.box(0.3, 3.2, 6), neon[(i + (s > 0 ? 1 : 0)) % 3], s * 7.2, 9.2, 0);
    add(g, C.box(0.2, 1.3, 4.4), neon[(i + 1) % 3], s * 6.4, 4.5, 0);
  }

  // Street lamps
  instanced(g, C.cyl(0.07, 3.6, 6), C.mat('lamp-pole', () => new THREE.MeshStandardMaterial({ color: 0x2a2d3a, metalness: 0.6, roughness: 0.4 })), [
    [-5.8, 1.8, -8],
    [5.8, 1.8, -8],
    [-5.8, 1.8, 8],
    [5.8, 1.8, 8],
  ]);
  instanced(g, C.sphere(0.25, 8), C.basic(0xffe6ff), [
    [-5.8, 3.7, -8],
    [5.8, 3.7, -8],
    [-5.8, 3.7, 8],
    [5.8, 3.7, 8],
  ]);
};

// --------------------------------------------------------- Central Park
const buildPark: Builder = (g, T, C, i) => {
  add(g, C.floor(FLOOR_WIDTH, L), C.mat('path-floor', () => pbrMat(T.path, { roughness: 0.8 })), 0, 0, 0, { shadow: true });
  const grass = C.mat('grass', () => new THREE.MeshStandardMaterial({ color: 0x2b5a2c, roughness: 0.95 }));
  for (const sx of [-11, 11]) add(g, C.floor(8, L), grass, sx, 0.01, 0);

  // Stone walls on both sides of the path
  const stone = C.mat('park-stone', () => pbrMat(T.stone, { roughness: 0.85 }));
  for (const sx of [-6.9, 6.9]) add(g, C.box(0.9, 1.6, L), stone, sx, 0.8, 0, { shadow: true });

  // Iron fence posts
  const iron = C.mat('iron', () => new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.4, metalness: 0.7 }));
  instanced(g, C.box(0.12, 1.4, 0.12), iron, [
    [-6.9, 2.2, -9],
    [-6.9, 2.2, -3],
    [-6.9, 2.2, 3],
    [-6.9, 2.2, 9],
    [6.9, 2.2, -9],
    [6.9, 2.2, -3],
    [6.9, 2.2, 3],
    [6.9, 2.2, 9],
  ], true);

  // Trees: dark canopies on trunks, shifted per chunk
  const canopy = C.mat('canopy', () => new THREE.MeshStandardMaterial({ color: 0x1f4d2a, roughness: 0.9 }));
  const trunk = C.mat('trunk', () => new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }));
  const off = i % 2 === 0 ? 0 : 3;
  const trees: number[][] = [
    [-11.5, 4.2, -7 + off, 2.2, 2.0, 2.2],
    [11.5, 4.2, -2 + off, 2.4, 2.1, 2.4],
    [-11.8, 4.5, 8 - off, 2.6, 2.3, 2.6],
    [11.2, 4.4, 9 - off, 2.2, 2.0, 2.2],
  ];
  instanced(g, C.sphere(1, 10), canopy, trees, true);
  instanced(g, C.cyl(0.25, 3.4, 6), trunk, trees.map((t) => [t[0], 1.7, t[2], 1, 1, 1]), true);

  // Lantern posts with warm light
  instanced(g, C.cyl(0.08, 4, 6), iron, [
    [-5.8, 2, -8],
    [5.8, 2, -8],
    [-5.8, 2, 8],
    [5.8, 2, 8],
  ]);
  instanced(g, C.sphere(0.26, 8), C.basic(0xffd27a), [
    [-5.8, 4.1, -8],
    [5.8, 4.1, -8],
    [-5.8, 4.1, 8],
    [5.8, 4.1, 8],
  ]);
};

// ------------------------------------------------------- Construction Site
const buildSite: Builder = (g, T, C, i) => {
  add(g, C.floor(FLOOR_WIDTH, L), C.mat('site-floor', () => pbrMat(T.concrete, { roughness: 0.9 })), 0, 0, 0, { shadow: true });

  // Scaffold towers along both sides
  const scaff = C.mat('scaffold', () => pbrMat(T.scaffold, { roughness: 0.4 }));
  for (const sx of [-8.2, 8.2]) {
    instanced(g, C.box(0.15, 8, 0.15), scaff, [
      [sx, 4, -12],
      [sx, 4, -4],
      [sx, 4, 4],
      [sx, 4, 12],
    ], true);
    add(g, C.box(0.5, 0.2, L), scaff, sx, 2.5, 0, { shadow: true });
    if (i % 2 === 0) add(g, C.box(0.5, 0.2, L), scaff, sx, 5.5, 0, { shadow: true });
  }

  // Stacked brick pallets
  const brick = C.mat('brick', () => pbrMat(T.brick, { roughness: 0.7 }));
  const palletItems: number[][] = [];
  for (const sx of [-10.8, 10.8]) {
    for (const z of [-8, 0, 8]) {
      const h = (i + z) % 2 === 0 ? 2 : 1;
      for (let k = 0; k < h; k++) palletItems.push([sx, 0.45 + k * 0.9, z]);
    }
  }
  instanced(g, C.box(2, 0.9, 1.4), brick, palletItems, true);

  // Work lights on scaffold tops
  instanced(g, C.sphere(0.2, 8), C.basic(0xffd23f), [
    [-8.2, 8.2, -6],
    [8.2, 8.2, -6],
    [-8.2, 8.2, 6],
    [8.2, 8.2, 6],
  ]);
};

const BUILDERS: Record<MapId, Builder> = {
  rail: buildRail,
  bridge: buildBridge,
  docks: buildDocks,
  times: buildTimes,
  park: buildPark,
  site: buildSite,
};

/** Builds the scenery and floor of one chunk for the given map. */
export function buildMapChunk(id: MapId, index: number, T: TexturePack, C: Cache): THREE.Group {
  const g = new THREE.Group();
  BUILDERS[id](g, T, C, index);
  return g;
}
