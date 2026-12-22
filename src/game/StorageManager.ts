import type { LeaderboardEntry, MapId, Quality, SaveData, TurtleId } from './types';

const STORAGE_KEY = 'zenith-shell-runner-save-v1';
const MAP_IDS: MapId[] = ['rail', 'bridge', 'docks', 'times', 'park', 'site'];
const TURTLE_IDS: TurtleId[] = ['kaito', 'raze', 'sage', 'miko'];

function emptyBests(): Record<MapId, number> {
  return { rail: 0, bridge: 0, docks: 0, times: 0, park: 0, site: 0 };
}

function defaultSave(): SaveData {
  return {
    highScore: 0,
    totalPizzas: 0,
    selectedTurtle: 'kaito',
    selectedMap: 'rail',
    bestByMap: emptyBests(),
    quality: 'high',
    tutorialSeen: false,
    soundEnabled: true,
    musicEnabled: true,
    leaderboard: [],
  };
}

export class StorageManager {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    const base = defaultSave();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const bests = emptyBests();
      if (parsed.bestByMap && typeof parsed.bestByMap === 'object') {
        for (const id of MAP_IDS) {
          const v = (parsed.bestByMap as Record<string, unknown>)[id];
          if (typeof v === 'number') bests[id] = v;
        }
      }
      return {
        highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
        totalPizzas: typeof parsed.totalPizzas === 'number' ? parsed.totalPizzas : 0,
        selectedTurtle:
          parsed.selectedTurtle && TURTLE_IDS.includes(parsed.selectedTurtle) ? parsed.selectedTurtle : 'kaito',
        selectedMap: parsed.selectedMap && MAP_IDS.includes(parsed.selectedMap) ? parsed.selectedMap : 'rail',
        bestByMap: bests,
        quality: parsed.quality === 'low' || parsed.quality === 'high' ? (parsed.quality as Quality) : 'high',
        tutorialSeen: parsed.tutorialSeen === true,
        soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
        musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
        leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard.slice(0, 5) : [],
      };
    } catch {
      return base;
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  getData(): SaveData {
    return {
      ...this.data,
      bestByMap: { ...this.data.bestByMap },
      leaderboard: [...this.data.leaderboard],
    };
  }

  setSelectedTurtle(id: TurtleId): void {
    this.data.selectedTurtle = id;
    this.save();
  }

  setSelectedMap(id: MapId): void {
    this.data.selectedMap = id;
    this.save();
  }

  setQuality(q: Quality): void {
    this.data.quality = q;
    this.save();
  }

  setTutorialSeen(): void {
    this.data.tutorialSeen = true;
    this.save();
  }

  setSoundEnabled(enabled: boolean): void {
    this.data.soundEnabled = enabled;
    this.save();
  }

  setMusicEnabled(enabled: boolean): void {
    this.data.musicEnabled = enabled;
    this.save();
  }

  recordRun(score: number, distance: number, pizzas: number, turtleId: TurtleId, mapId: MapId): boolean {
    const roundedScore = Math.floor(score);
    const roundedDist = Math.floor(distance);
    const isNewBest = roundedScore > this.data.highScore;

    if (isNewBest) {
      this.data.highScore = roundedScore;
    }
    if (roundedScore > this.data.bestByMap[mapId]) {
      this.data.bestByMap[mapId] = roundedScore;
    }

    this.data.totalPizzas += pizzas;

    if (roundedScore > 0) {
      const entry: LeaderboardEntry = {
        score: roundedScore,
        distance: roundedDist,
        pizzas,
        turtleId,
        mapId,
        date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      };
      this.data.leaderboard = [...this.data.leaderboard, entry]
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);
    }

    this.save();
    return isNewBest;
  }
}
