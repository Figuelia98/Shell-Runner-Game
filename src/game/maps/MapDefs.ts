import type { MapId } from '../types';

export type TrainSkin = 'blue' | 'red' | 'gold' | 'taxi' | 'bus' | 'container' | 'steel' | 'mixer';
export type HazardSkin = 'hazard' | 'wood';
export type AmbientKind = 'dust' | 'mist' | 'rain' | 'neon' | 'fireflies';

export interface MapConfig {
  id: MapId;
  name: string;
  subtitle: string;
  accentHex: string;
  difficulty: 1 | 2 | 3;
  // Atmosphere
  fogColor: number;
  skyColor: number;
  fogNear: number;
  fogFar: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  dirColor: number;
  dirIntensity: number;
  accentLight: number;
  // Realism
  envIntensity: number;
  bloomStrength: number;
  ambient: AmbientKind;
  // Gameplay tuning
  speedMult: number;
  densityMult: number;
  // Obstacle skins
  trainSkins: TrainSkin[];
  hazard: HazardSkin;
}

export const MAP_ORDER: MapId[] = ['rail', 'bridge', 'docks', 'times', 'park', 'site'];

export const MAPS: Record<MapId, MapConfig> = {
  rail: {
    id: 'rail',
    name: 'Freight Rail Yard',
    subtitle: 'Night Shift Boxcars',
    accentHex: '#ffc83d',
    difficulty: 1,
    fogColor: 0x161b2e,
    skyColor: 0x121626,
    fogNear: 26,
    fogFar: 98,
    hemiSky: 0x89a8ff,
    hemiGround: 0x2c241b,
    hemiIntensity: 1.05,
    dirColor: 0xfff0d4,
    dirIntensity: 1.45,
    accentLight: 0xffb347,
    envIntensity: 0.9,
    bloomStrength: 0.35,
    ambient: 'dust',
    speedMult: 1.0,
    densityMult: 1.0,
    trainSkins: ['blue', 'red', 'gold'],
    hazard: 'hazard',
  },
  bridge: {
    id: 'bridge',
    name: 'Brooklyn Bridge',
    subtitle: 'Cable Span Sprint',
    accentHex: '#7fd6ff',
    difficulty: 2,
    fogColor: 0x0d1a2e,
    skyColor: 0x08111f,
    fogNear: 30,
    fogFar: 120,
    hemiSky: 0x7fb4ff,
    hemiGround: 0x101722,
    hemiIntensity: 0.95,
    dirColor: 0xdfeaff,
    dirIntensity: 1.3,
    accentLight: 0x7fd6ff,
    envIntensity: 1.0,
    bloomStrength: 0.6,
    ambient: 'mist',
    speedMult: 1.05,
    densityMult: 1.0,
    trainSkins: ['steel'],
    hazard: 'hazard',
  },
  docks: {
    id: 'docks',
    name: 'Harbor Docks',
    subtitle: 'Container Stack Run',
    accentHex: '#4fe0c2',
    difficulty: 2,
    fogColor: 0x10222a,
    skyColor: 0x0a161b,
    fogNear: 22,
    fogFar: 90,
    hemiSky: 0x7fd9d0,
    hemiGround: 0x142126,
    hemiIntensity: 0.9,
    dirColor: 0xc8ffef,
    dirIntensity: 1.2,
    accentLight: 0x4fe0c2,
    envIntensity: 0.8,
    bloomStrength: 0.5,
    ambient: 'rain',
    speedMult: 1.08,
    densityMult: 1.1,
    trainSkins: ['container'],
    hazard: 'hazard',
  },
  times: {
    id: 'times',
    name: 'Times Square',
    subtitle: 'Neon Rush Hour',
    accentHex: '#ff52d9',
    difficulty: 3,
    fogColor: 0x1a0f2e,
    skyColor: 0x120a22,
    fogNear: 26,
    fogFar: 100,
    hemiSky: 0xb18cff,
    hemiGround: 0x211834,
    hemiIntensity: 1.1,
    dirColor: 0xf0e0ff,
    dirIntensity: 1.2,
    accentLight: 0xff4ad8,
    envIntensity: 0.9,
    bloomStrength: 0.5,
    ambient: 'neon',
    speedMult: 1.15,
    densityMult: 1.2,
    trainSkins: ['taxi'],
    hazard: 'hazard',
  },
  park: {
    id: 'park',
    name: 'Central Park at Night',
    subtitle: 'Lantern Path Dash',
    accentHex: '#ffd27a',
    difficulty: 1,
    fogColor: 0x0b1d14,
    skyColor: 0x071510,
    fogNear: 24,
    fogFar: 92,
    hemiSky: 0x9ad8b0,
    hemiGround: 0x0f1f16,
    hemiIntensity: 0.95,
    dirColor: 0xffe2a8,
    dirIntensity: 1.1,
    accentLight: 0xffc46b,
    envIntensity: 0.7,
    bloomStrength: 0.55,
    ambient: 'fireflies',
    speedMult: 0.95,
    densityMult: 0.9,
    trainSkins: ['bus'],
    hazard: 'wood',
  },
  site: {
    id: 'site',
    name: 'Construction Site',
    subtitle: 'Scaffold Drop',
    accentHex: '#ffa23d',
    difficulty: 2,
    fogColor: 0x2a2418,
    skyColor: 0x1a150d,
    fogNear: 26,
    fogFar: 100,
    hemiSky: 0xffd9a0,
    hemiGround: 0x2a2014,
    hemiIntensity: 1.0,
    dirColor: 0xffe6c0,
    dirIntensity: 1.4,
    accentLight: 0xff9a3d,
    envIntensity: 0.9,
    bloomStrength: 0.4,
    ambient: 'dust',
    speedMult: 1.1,
    densityMult: 1.1,
    trainSkins: ['mixer'],
    hazard: 'hazard',
  },
};
