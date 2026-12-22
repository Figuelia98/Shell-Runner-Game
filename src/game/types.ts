export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover';

export type TurtleId = 'kaito' | 'raze' | 'sage' | 'miko';

export type MapId = 'rail' | 'bridge' | 'docks' | 'times' | 'park' | 'site';

export type Quality = 'low' | 'high';

export type PowerUpType = 'magnet' | 'sneakers' | 'jetpack' | 'double';

export interface TurtleConfig {
  id: TurtleId;
  name: string;
  title: string;
  weapon: 'katanas' | 'sai' | 'bo' | 'nunchucks';
  weaponLabel: string;
  maskColor: number;
  maskHex: string;
  accentHex: string;
  skinColor: number;
  shellColor: number;
  perkLabel: string;
  perkDetail: string;
  // Gameplay tuning multipliers
  jumpMultiplier: number;
  gravityMultiplier: number;
  magnetBonusRadius: number;
  oozeChargeMultiplier: number;
  rollDurationMultiplier: number;
  stumbleRecoveryMultiplier: number;
}

export const TURTLES: TurtleConfig[] = [
  {
    id: 'kaito',
    name: 'Kaito',
    title: 'Blade Leader',
    weapon: 'katanas',
    weaponLabel: 'Twin Blades',
    maskColor: 0x1e88ff,
    maskHex: '#1e88ff',
    accentHex: '#63b3ff',
    skinColor: 0x3ea84b,
    shellColor: 0x5c3c1e,
    perkLabel: '+25% Ooze Charge',
    perkDetail: 'Charges Shell Spin Shield faster with every canister and pizza combo.',
    jumpMultiplier: 1.0,
    gravityMultiplier: 1.0,
    magnetBonusRadius: 0,
    oozeChargeMultiplier: 1.25,
    rollDurationMultiplier: 1.0,
    stumbleRecoveryMultiplier: 1.0,
  },
  {
    id: 'raze',
    name: 'Raze',
    title: 'Shadow Striker',
    weapon: 'sai',
    weaponLabel: 'Twin Sai',
    maskColor: 0xff3b30,
    maskHex: '#ff3b30',
    accentHex: '#ff7b72',
    skinColor: 0x359642,
    shellColor: 0x4f3319,
    perkLabel: 'Quick Recovery',
    perkDetail: 'Chaser falls back 35% faster after stumbles and rolls recover snappier.',
    jumpMultiplier: 1.0,
    gravityMultiplier: 1.02,
    magnetBonusRadius: 0,
    oozeChargeMultiplier: 1.0,
    rollDurationMultiplier: 0.85,
    stumbleRecoveryMultiplier: 1.35,
  },
  {
    id: 'sage',
    name: 'Sage',
    title: 'Tech Acrobat',
    weapon: 'bo',
    weaponLabel: 'Bo Staff',
    maskColor: 0xa259ff,
    maskHex: '#a259ff',
    accentHex: '#cfa4ff',
    skinColor: 0x46b054,
    shellColor: 0x573b21,
    perkLabel: '+16% High Jump',
    perkDetail: 'Extra vault height and smoother hang-time to clear tall trains easily.',
    jumpMultiplier: 1.16,
    gravityMultiplier: 0.93,
    magnetBonusRadius: 0,
    oozeChargeMultiplier: 1.05,
    rollDurationMultiplier: 1.0,
    stumbleRecoveryMultiplier: 1.0,
  },
  {
    id: 'miko',
    name: 'Miko',
    title: 'Pizza Prodigy',
    weapon: 'nunchucks',
    weaponLabel: 'Nunchucks',
    maskColor: 0xff8c1a,
    maskHex: '#ff8c1a',
    accentHex: '#ffbc6b',
    skinColor: 0x4ab54e,
    shellColor: 0x614122,
    perkLabel: 'Pizza Magnet+',
    perkDetail: 'Passive wider pizza pull radius and stronger pickup magnet range.',
    jumpMultiplier: 1.02,
    gravityMultiplier: 1.0,
    magnetBonusRadius: 2.3,
    oozeChargeMultiplier: 1.05,
    rollDurationMultiplier: 0.96,
    stumbleRecoveryMultiplier: 1.0,
  },
];

export const LANE_WIDTH = 2.65;
export const LANE_COUNT = 3;
export const LANE_X = [-LANE_WIDTH, 0, LANE_WIDTH];

export const BASE_SPEED = 20.5;
export const MAX_SPEED = 41.0;
export const SPEED_RAMP = 0.24; // units/sec gained per second

export const TRAIN_HEIGHT = 2.55;
export const RAMP_LENGTH = 6.2;
export const LOW_BARRIER_HEIGHT = 1.18;
export const HIGH_BARRIER_BOTTOM = 1.28;
export const HIGH_BARRIER_TOP = 2.65;

export const JETPACK_HEIGHT = 5.4;

export const POWERUP_DURATIONS: Record<PowerUpType, number> = {
  magnet: 9.0,
  sneakers: 9.0,
  jetpack: 7.0,
  double: 11.0,
};

export const POWERUP_META: Record<PowerUpType, { label: string; color: string; icon: string }> = {
  magnet: { label: 'Pizza Magnet', color: '#ff5e7d', icon: '🧲' },
  sneakers: { label: 'Spring Boots', color: '#39e5ff', icon: '⚡' },
  jetpack: { label: 'Ooze Glider', color: '#42ff8c', icon: '🚀' },
  double: { label: '2× Score', color: '#ffd43b', icon: '2×' },
};

export interface LeaderboardEntry {
  score: number;
  distance: number;
  pizzas: number;
  turtleId: TurtleId;
  mapId?: MapId;
  date: string;
}

export interface SaveData {
  highScore: number;
  totalPizzas: number;
  selectedTurtle: TurtleId;
  selectedMap: MapId;
  bestByMap: Record<MapId, number>;
  quality: Quality;
  tutorialSeen: boolean;
  soundEnabled: boolean;
  musicEnabled: boolean;
  leaderboard: LeaderboardEntry[];
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  distance: number;
  pizzasRun: number;
  totalPizzas: number;
  highScore: number;
  isNewBest: boolean;
  multiplier: number;
  combo: number;
  speedRatio: number; // 0..1
  ooze: number; // 0..100
  shellCharges: number;
  shellActive: boolean;
  shellTimeLeft: number;
  chaserWarning: boolean;
  mapId: MapId;
  mapBanner: { id: MapId; name: string; subtitle: string; accentHex: string } | null;
  activePowerUps: Array<{
    type: PowerUpType;
    remaining: number;
    duration: number;
  }>;
  turtleId: TurtleId;
  selectedMap: MapId;
  bestByMap: Record<MapId, number>;
  quality: Quality;
  tutorialSeen: boolean;
  causeOfEnd: string;
  smashes: number;
  leaderboard: LeaderboardEntry[];
}

export function getTurtleById(id: TurtleId): TurtleConfig {
  return TURTLES.find((t) => t.id === id) ?? TURTLES[0];
}
