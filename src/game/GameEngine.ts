import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  BASE_SPEED,
  LANE_X,
  MAX_SPEED,
  POWERUP_DURATIONS,
  SPEED_RAMP,
  TRAIN_HEIGHT,
  getTurtleById,
  type GamePhase,
  type HudSnapshot,
  type MapId,
  type PowerUpType,
  type Quality,
  type TurtleId,
} from './types';
import { StorageManager } from './StorageManager';
import { AudioManager } from './AudioManager';
import { createTexturePack, type TexturePack } from './ProceduralTextures';
import { createChaserRig, createTurtleRig, type ChaserRig, type TurtleRig } from './CharacterFactory';
import { ParticleSystem } from './ParticleSystem';
import { PlayerController } from './PlayerController';
import { WorldGenerator } from './WorldGenerator';
import { MAPS, MAP_ORDER, type MapConfig } from './maps/MapDefs';

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private accentLight: THREE.PointLight;
  private stars: THREE.Points;
  private pmrem: THREE.PMREMGenerator;
  private envTexture: THREE.Texture;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private textures: TexturePack;

  private storage: StorageManager;
  private audio: AudioManager;
  private particles: ParticleSystem;
  private world: WorldGenerator;
  private player: PlayerController;
  private turtleRig: TurtleRig;
  private chaserRig: ChaserRig;

  // Game state
  private phase: GamePhase = 'menu';
  private turtleId: TurtleId;
  private mapId: MapId;
  private mapCfg: MapConfig;
  private quality: Quality;
  private speed = BASE_SPEED;
  private distance = 0;
  private score = 0;
  private pizzasRun = 0;
  private combo = 0;
  private comboTimer = 0;
  private smashes = 0;
  private causeOfEnd = '';
  private isNewBest = false;

  // Map atmosphere
  private mapBanner: HudSnapshot['mapBanner'] = null;
  private mapBannerTimer = 0;
  private ambientTimer = 0;
  private targetFogColor = new THREE.Color();
  private targetSkyColor = new THREE.Color();
  private targetHemiSky = new THREE.Color();
  private targetHemiGround = new THREE.Color();
  private targetDirColor = new THREE.Color();
  private targetAccentColor = new THREE.Color();
  private targetEnv = 1;
  private targetBloom = 0.5;

  // Chaser & stumble state
  private chaserClose = false;
  private chaserRecoveryTimer = 0;
  private chaserZ = 10.5;
  private chaserX = 0;

  // Shell Spin Shield & Ooze meter
  private ooze = 35;
  private shellCharges = 1;
  private shellActive = false;
  private shellTimer = 0;
  private readonly shellDuration = 8.0;

  // Active power-ups
  private powerUps: Partial<Record<PowerUpType, number>> = {};

  // Camera & juice
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private elapsedTime = 0;
  private lastFrameTime = 0;
  private hudEmitAccum = 0;
  private rafId: number | null = null;
  private disposed = false;

  // Input tracking
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;
  private lastTapTime = 0;
  private readonly boundKeyDown: (e: KeyboardEvent) => void;
  private readonly boundResize: () => void;
  private readonly boundTouchStart: (e: TouchEvent) => void;
  private readonly boundTouchEnd: (e: TouchEvent) => void;

  // Scratch vectors to avoid allocations in loop
  private tmpVec = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;

    this.storage = new StorageManager();
    const save = this.storage.getData();
    this.turtleId = save.selectedTurtle;
    this.mapId = save.selectedMap;
    this.mapCfg = MAPS[this.mapId];
    this.quality = save.quality;
    this.audio = new AudioManager(save.soundEnabled, save.musicEnabled);
    this.audio.setMap(this.mapId);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const cfg = this.mapCfg;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(cfg.skyColor);
    this.scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);

    // Image-based lighting from a neutral studio room gives PBR materials believable reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = cfg.envIntensity;

    // Camera
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 210);
    this.camera.position.set(0, 4.4, 9.2);

    // Lighting
    this.hemiLight = new THREE.HemisphereLight(cfg.hemiSky, cfg.hemiGround, cfg.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(cfg.dirColor, cfg.dirIntensity);
    this.dirLight.position.set(10, 20, 14);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 70;
    this.dirLight.shadow.camera.left = -14;
    this.dirLight.shadow.camera.right = 14;
    this.dirLight.shadow.camera.top = 18;
    this.dirLight.shadow.camera.bottom = -14;
    this.scene.add(this.dirLight);

    // Cool rim light from behind the turtle to separate it from the scenery
    this.rimLight = new THREE.DirectionalLight(0x9fe8ff, 0.9);
    this.rimLight.position.set(0, 6, -8);
    this.scene.add(this.rimLight);

    this.accentLight = new THREE.PointLight(cfg.accentLight, 2.2, 28);
    this.accentLight.position.set(0, 5.5, -14);
    this.scene.add(this.accentLight);

    // Night sky stars
    const starGeo = new THREE.BufferGeometry();
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 140;
      starPos[i * 3 + 1] = 12 + Math.random() * 48;
      starPos[i * 3 + 2] = -30 - Math.random() * 140;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.45, transparent: true, opacity: 0 });
    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);

    // World, particles, characters
    this.textures = createTexturePack();
    this.particles = new ParticleSystem(this.scene);
    this.world = new WorldGenerator(this.scene, this.textures);
    this.world.setMap(this.mapId);
    this.world.reset();

    const turtleCfg = getTurtleById(this.turtleId);
    this.player = new PlayerController(turtleCfg);
    this.turtleRig = createTurtleRig(turtleCfg, this.textures);
    this.scene.add(this.turtleRig.root);
    this.scene.add(this.turtleRig.shadowBlob);

    this.chaserRig = createChaserRig();
    this.chaserRig.root.position.set(0, 0, this.chaserZ);
    this.scene.add(this.chaserRig.root);

    // Post-processing: bloom on high quality, plain rendering on low
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), cfg.bloomStrength, 0.55, 0.85);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.applyQuality(this.quality);
    this.applyMapTargets(true);

    // Listeners
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundResize = this.handleResize.bind(this);
    this.boundTouchStart = this.handleTouchStart.bind(this);
    this.boundTouchEnd = this.handleTouchEnd.bind(this);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('resize', this.boundResize);
    this.canvas.addEventListener('touchstart', this.boundTouchStart, { passive: true });
    this.canvas.addEventListener('touchend', this.boundTouchEnd, { passive: true });

    this.emitHud();
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  // ---- Public API for UI ----

  selectTurtle(id: TurtleId): void {
    if (this.turtleId === id) return;
    this.turtleId = id;
    this.storage.setSelectedTurtle(id);
    this.audio.playClick();
    const cfg = getTurtleById(id);
    this.player.setTurtle(cfg);

    // Swap 3D turtle mesh
    this.scene.remove(this.turtleRig.root);
    this.scene.remove(this.turtleRig.shadowBlob);
    this.turtleRig = createTurtleRig(cfg, this.textures);
    this.turtleRig.root.position.set(this.player.x, this.player.y, this.player.z);
    this.scene.add(this.turtleRig.root);
    this.scene.add(this.turtleRig.shadowBlob);

    this.particles.burst(
      new THREE.Vector3(this.player.x, this.player.y + 1.1, this.player.z),
      16,
      cfg.maskColor,
      { speed: 5.5, upBias: 3.5, life: 0.5, scale: 1.0 },
    );
    this.emitHud();
  }

  /** Chooses the map for the next run. Only changes in the menu. */
  selectMap(id: MapId): void {
    if (this.phase !== 'menu' || this.mapId === id) return;
    this.mapId = id;
    this.mapCfg = MAPS[id];
    this.storage.setSelectedMap(id);
    this.world.setMap(id);
    this.audio.setMap(id);
    this.audio.playClick();
    this.applyMapTargets(true);
    this.emitHud();
  }

  cycleMap(dir: number): void {
    const idx = MAP_ORDER.indexOf(this.mapId);
    const next = (idx + dir + MAP_ORDER.length) % MAP_ORDER.length;
    this.selectMap(MAP_ORDER[next]);
  }

  setQuality(q: Quality): void {
    if (this.quality === q) return;
    this.storage.setQuality(q);
    this.applyQuality(q);
    this.audio.playClick();
    this.emitHud();
  }

  dismissTutorial(): void {
    this.storage.setTutorialSeen();
    this.audio.playClick();
    this.emitHud();
  }

  startGame(): void {
    this.audio.unlock();
    this.audio.playClick();
    this.phase = 'playing';
    this.speed = BASE_SPEED;
    this.distance = 0;
    this.score = 0;
    this.pizzasRun = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.smashes = 0;
    this.causeOfEnd = '';
    this.isNewBest = false;

    this.world.setMap(this.mapId);
    this.audio.setMap(this.mapId);
    this.applyMapTargets(true);

    this.chaserClose = false;
    this.chaserRecoveryTimer = 0;
    this.chaserZ = 11.5;
    this.chaserX = 0;

    this.ooze = 35;
    this.shellCharges = 1;
    this.shellActive = false;
    this.shellTimer = 0;
    this.powerUps = {};
    this.shakeIntensity = 0;
    this.hitStopTimer = 0;
    this.ambientTimer = 0;

    this.player.reset();
    this.world.reset();
    this.particles.clear();
    this.audio.startMusic();

    this.showMapBanner();
    this.emitHud();
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.stopMusic();
      this.audio.playClick();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameTime = performance.now();
      this.audio.startMusic();
      this.audio.playClick();
      this.emitHud();
    }
  }

  returnToMenu(): void {
    this.phase = 'menu';
    this.audio.stopMusic();
    this.audio.playClick();
    this.player.reset();
    this.world.reset();
    this.particles.clear();
    this.applyMapTargets(true);
    this.shellActive = false;
    this.powerUps = {};
    this.chaserZ = 11.5;
    this.emitHud();
  }

  activateShellSpin(): void {
    if (this.phase !== 'playing') return;
    if (this.shellActive || this.shellCharges <= 0) return;
    this.shellCharges--;
    this.shellActive = true;
    this.shellTimer = this.shellDuration;
    this.audio.playShellActivate();
    this.shakeIntensity = 0.28;
    const cfg = getTurtleById(this.turtleId);
    this.particles.burst(
      this.tmpVec.set(this.player.x, this.player.y + 1.0, this.player.z),
      22,
      cfg.maskColor,
      { speed: 7.5, upBias: 4, life: 0.55, scale: 1.15 },
    );
    this.emitHud();
  }

  toggleSound(): void {
    const next = !this.storage.getData().soundEnabled;
    this.storage.setSoundEnabled(next);
    this.audio.setSoundEnabled(next);
    if (next) this.audio.playClick();
  }

  toggleMusic(): void {
    const next = !this.storage.getData().musicEnabled;
    this.storage.setMusicEnabled(next);
    this.audio.setMusicEnabled(next);
    this.audio.playClick();
  }

  getSettings(): { soundEnabled: boolean; musicEnabled: boolean } {
    const data = this.storage.getData();
    return { soundEnabled: data.soundEnabled, musicEnabled: data.musicEnabled };
  }

  refreshHud(): void {
    this.emitHud();
  }

  // ---- Quality & map setup ----

  private applyQuality(q: Quality): void {
    this.quality = q;
    const pr = q === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);

    const size = q === 'high' ? 2048 : 1024;
    const shadow = this.dirLight.shadow;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      if (shadow.map) {
        shadow.map.dispose();
        shadow.map = null;
      }
    }
  }

  /** Sets the colour and light targets for the current map. Instant on map change, eased otherwise. */
  private applyMapTargets(instant: boolean): void {
    const cfg = this.mapCfg;
    this.targetFogColor.setHex(cfg.fogColor);
    this.targetSkyColor.setHex(cfg.skyColor);
    this.targetHemiSky.setHex(cfg.hemiSky);
    this.targetHemiGround.setHex(cfg.hemiGround);
    this.targetDirColor.setHex(cfg.dirColor);
    this.targetAccentColor.setHex(cfg.accentLight);
    this.targetEnv = cfg.envIntensity;
    this.targetBloom = cfg.bloomStrength;

    if (instant) {
      const fog = this.scene.fog as THREE.Fog;
      fog.color.copy(this.targetFogColor);
      fog.near = cfg.fogNear;
      fog.far = cfg.fogFar;
      (this.scene.background as THREE.Color).copy(this.targetSkyColor);
      this.hemiLight.color.copy(this.targetHemiSky);
      this.hemiLight.groundColor.copy(this.targetHemiGround);
      this.dirLight.color.copy(this.targetDirColor);
      this.accentLight.color.copy(this.targetAccentColor);
      this.scene.environmentIntensity = cfg.envIntensity;
      this.bloom.strength = cfg.bloomStrength;
      (this.stars.material as THREE.PointsMaterial).opacity = this.mapId === 'times' ? 0.7 : 0.4;
    }
  }

  private updateMapAtmosphere(dt: number): void {
    const t = Math.min(1, dt * 1.4);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.lerp(this.targetFogColor, t);
    fog.near = THREE.MathUtils.lerp(fog.near, this.mapCfg.fogNear, t);
    fog.far = THREE.MathUtils.lerp(fog.far, this.mapCfg.fogFar, t);
    (this.scene.background as THREE.Color).lerp(this.targetSkyColor, t);
    this.hemiLight.color.lerp(this.targetHemiSky, t);
    this.hemiLight.groundColor.lerp(this.targetHemiGround, t);
    this.dirLight.color.lerp(this.targetDirColor, t);
    this.accentLight.color.lerp(this.targetAccentColor, t);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(this.scene.environmentIntensity, this.targetEnv, t);
    this.bloom.strength = THREE.MathUtils.lerp(this.bloom.strength, this.targetBloom, t);
  }

  private showMapBanner(): void {
    const cfg = this.mapCfg;
    this.mapBanner = { id: cfg.id, name: cfg.name, subtitle: cfg.subtitle, accentHex: cfg.accentHex };
    this.mapBannerTimer = 2.6;
    this.audio.playBiomeShift();
  }

  // ---- Input handlers ----

  private handleKeyDown(e: KeyboardEvent): void {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'gameover' && (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter')) {
      this.startGame();
      return;
    }

    if (this.phase === 'menu') {
      if (e.code === 'Space' || e.code === 'Enter') {
        this.startGame();
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        this.cycleMap(e.code === 'ArrowLeft' ? -1 : 1);
      }
      return;
    }

    if (this.phase !== 'playing') return;

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        if (this.player.moveLeft()) this.audio.playLaneSwitch();
        break;
      case 'ArrowRight':
      case 'KeyD':
        if (this.player.moveRight()) this.audio.playLaneSwitch();
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        this.player.requestJump();
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.player.requestRoll();
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyE':
      case 'KeyX':
        this.activateShellSpin();
        break;
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    if (e.touches.length === 0) return;
    const t = e.touches[0];
    this.touchStartX = t.clientX;
    this.touchStartY = t.clientY;
    this.touchStartTime = performance.now();
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (this.phase !== 'playing' && this.phase !== 'menu') return;
    if (e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - this.touchStartX;
    const dy = t.clientY - this.touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const dt = performance.now() - this.touchStartTime;

    if (this.phase === 'menu') {
      // Horizontal swipe on the menu cycles through the maps
      if (absX > 40 && absX > absY * 1.5) this.cycleMap(dx < 0 ? 1 : -1);
      return;
    }

    if (absX < 24 && absY < 24 && dt < 220) {
      const now = performance.now();
      if (now - this.lastTapTime < 280) {
        this.activateShellSpin();
      }
      this.lastTapTime = now;
      return;
    }

    if (absX > absY) {
      if (dx > 0) {
        if (this.player.moveRight()) this.audio.playLaneSwitch();
      } else {
        if (this.player.moveLeft()) this.audio.playLaneSwitch();
      }
    } else {
      if (dy < 0) {
        this.player.requestJump();
      } else {
        this.player.requestRoll();
      }
    }
  }

  private handleResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  // ---- Main Loop ----

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;

    if (this.phase === 'menu') {
      this.updateMenu(dt);
    } else if (this.phase === 'playing') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= dt;
      } else {
        this.updatePlaying(dt);
      }
    } else if (this.phase === 'gameover') {
      this.particles.update(dt, 0);
      this.updateCamera(dt);
    }

    if (this.quality === 'high') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private updateMenu(dt: number): void {
    this.turtleRig.animate(dt, this.elapsedTime, {
      running: false,
      speedRatio: 0,
      grounded: true,
      vy: 0,
      rolling: false,
      shellActive: false,
      jetpackActive: false,
      magnetActive: false,
      sneakersActive: false,
      tilt: 0,
      stumbleFlash: 0,
    });
    this.chaserRig.root.visible = false;
    this.turtleRig.shadowBlob.position.set(0, 0.03, 0);
    this.turtleRig.shadowBlob.scale.setScalar(1);

    // Heroic camera orbit framing the turtle above the selector panel
    const angle = Math.sin(this.elapsedTime * 0.45) * 0.38;
    const radius = 5.4;
    this.camera.position.set(
      Math.sin(angle) * radius,
      2.3 + Math.sin(this.elapsedTime * 0.7) * 0.16,
      -Math.cos(angle) * radius + 0.6,
    );
    this.camera.lookAt(0, 1.35, 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, Math.min(1, dt * 4));
    this.camera.updateProjectionMatrix();
  }

  private updatePlaying(dt: number): void {
    const turtleCfg = getTurtleById(this.turtleId);
    const speedRatio = (this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED);

    // Speed ramp & distance/score
    const jetpackActive = (this.powerUps.jetpack ?? 0) > 0;
    const baseSpeed = jetpackActive ? Math.min(MAX_SPEED + 8, this.speed + 9) : this.speed;
    const effectiveSpeed = baseSpeed * this.mapCfg.speedMult;
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);

    const dDist = effectiveSpeed * dt * 0.65;
    this.distance += dDist;
    const mult = this.getMultiplier();
    this.score += dDist * 3.2 * mult;

    // Power-up timers
    (Object.keys(this.powerUps) as PowerUpType[]).forEach((key) => {
      const rem = (this.powerUps[key] ?? 0) - dt;
      if (rem <= 0) delete this.powerUps[key];
      else this.powerUps[key] = rem;
    });

    // Shell Spin timer
    if (this.shellActive) {
      this.shellTimer -= dt;
      if (this.shellTimer <= 0) {
        this.shellActive = false;
        this.shellTimer = 0;
      }
    }

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    this.updateMapAtmosphere(dt);
    if (this.mapBannerTimer > 0) {
      this.mapBannerTimer -= dt;
      if (this.mapBannerTimer <= 0) this.mapBanner = null;
    }

    // Advance world
    const difficulty = Math.min(1, this.distance / 1400);
    this.world.update(dt, this.elapsedTime, effectiveSpeed, difficulty, jetpackActive);

    // Support height beneath player
    const supportY = this.computeSupportY(this.player.x, this.player.y);

    // Player physics
    this.player.update(dt, {
      supportY,
      jetpackActive,
      sneakersActive: (this.powerUps.sneakers ?? 0) > 0,
      onJump: (isSuper) => {
        this.audio.playJump(isSuper);
        this.particles.burst(
          this.tmpVec.set(this.player.x, this.player.y + 0.12, this.player.z),
          isSuper ? 14 : 7,
          isSuper ? 0x39e5ff : 0xdde6f2,
          { speed: isSuper ? 6.5 : 3.5, upBias: 2.0, life: 0.35, scale: 0.85 },
        );
      },
      onRoll: () => {
        this.audio.playRoll();
      },
      onLand: () => {
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.12);
        this.particles.burst(
          this.tmpVec.set(this.player.x, this.player.y + 0.1, this.player.z),
          8,
          0xc8d2e6,
          { speed: 4.0, upBias: 1.8, life: 0.32, scale: 0.75 },
        );
      },
    });

    // Jetpack trail sparkles
    if (jetpackActive && Math.random() < 0.75) {
      this.particles.burst(
        this.tmpVec.set(this.player.x, this.player.y + 0.4, this.player.z + 0.65),
        1,
        0x4dff88,
        { speed: 2.2, upBias: -2.5, life: 0.38, scale: 0.9, gravity: 4 },
      );
    }

    // Turtle mesh + grounded shadow
    this.turtleRig.root.position.set(this.player.x, this.player.y, this.player.z);
    this.turtleRig.animate(dt, this.elapsedTime, {
      running: true,
      speedRatio,
      grounded: this.player.grounded,
      vy: this.player.vy,
      rolling: this.player.rolling,
      shellActive: this.shellActive,
      jetpackActive,
      magnetActive: (this.powerUps.magnet ?? 0) > 0,
      sneakersActive: (this.powerUps.sneakers ?? 0) > 0,
      tilt: this.player.tilt,
      stumbleFlash: this.player.stumbleFlash,
    });
    const heightAboveSupport = Math.max(0, this.player.y - supportY);
    this.turtleRig.shadowBlob.position.set(this.player.x, supportY + 0.04, this.player.z);
    const shScale = Math.max(0.35, 1.0 - heightAboveSupport * 0.14);
    this.turtleRig.shadowBlob.scale.setScalar(shScale);
    (this.turtleRig.shadowBlob.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.38 * shScale);

    // Chaser recovery & animation
    if (this.chaserClose) {
      this.chaserRecoveryTimer -= dt * turtleCfg.stumbleRecoveryMultiplier;
      if (this.chaserRecoveryTimer <= 0) {
        this.chaserClose = false;
      }
    }
    const targetChaserZ = this.chaserClose ? 3.15 : 13.2;
    this.chaserZ += (targetChaserZ - this.chaserZ) * Math.min(1, 5.5 * dt);
    this.chaserX += (this.player.x - this.chaserX) * Math.min(1, 4.8 * dt);
    this.chaserRig.root.visible = this.chaserZ < 11.2;
    this.chaserRig.root.position.set(this.chaserX, Math.max(0, this.player.y * 0.25), this.chaserZ);
    this.chaserRig.animate(dt, this.elapsedTime, this.chaserClose ? 1 : 0);

    // Collisions
    this.checkObstacles(jetpackActive);
    this.checkCollectibles(dt, turtleCfg.magnetBonusRadius, turtleCfg.oozeChargeMultiplier);

    // Ambient map particles, particles & camera
    this.updateAmbient(dt);
    this.particles.update(dt, effectiveSpeed);
    this.updateCamera(dt);

    // Throttled HUD updates (~20 Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  /** Map-specific drifting particles spawned ahead of the camera. */
  private updateAmbient(dt: number): void {
    this.ambientTimer -= dt;
    if (this.ambientTimer > 0) return;
    this.ambientTimer = 0.05;

    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const p = this.tmpVec;
    switch (this.mapCfg.ambient) {
      case 'dust':
        p.set(rnd(-7, 7), rnd(0.4, 5), rnd(-22, -4));
        this.particles.burst(p, 1, 0xd8c8a0, { speed: 0.6, upBias: 0.25, life: 1.6, scale: 0.35, gravity: 0.4, spread: 2 });
        break;
      case 'mist':
        p.set(rnd(-9, 9), rnd(-0.5, 1.5), rnd(-24, -4));
        this.particles.burst(p, 1, 0xdfeeff, { speed: 0.8, upBias: 0.6, life: 2.2, scale: 0.7, gravity: 0, spread: 2.5 });
        break;
      case 'rain':
        p.set(rnd(-8, 8), rnd(6, 12), rnd(-24, -4));
        this.particles.burst(p, 2, 0xa8c8ff, { speed: 0.2, upBias: -14, life: 0.45, scale: 0.3, gravity: 0, spread: 1.2 });
        break;
      case 'neon': {
        const colors = [0xff52d9, 0x45ecff, 0xffd43b];
        p.set(rnd(-6, 6), rnd(1, 6), rnd(-20, -4));
        this.particles.burst(p, 1, colors[Math.floor(Math.random() * colors.length)], { speed: 1.2, upBias: 1.2, life: 0.9, scale: 0.45, gravity: 1 });
        break;
      }
      case 'fireflies':
        p.set(rnd(-8, 8), rnd(0.6, 3.5), rnd(-20, -4));
        this.particles.burst(p, 1, 0xd7ff7a, { speed: 0.5, upBias: 0.3, life: 2.4, scale: 0.4, gravity: 0, spread: 2 });
        break;
    }
  }

  private computeSupportY(px: number, py: number): number {
    let support = 0;
    for (const obs of this.world.getObstacles()) {
      if (!obs.canStandOn || obs.smashed) continue;
      const laneX = LANE_X[obs.lane];
      if (Math.abs(px - laneX) > obs.width * 0.56) continue;
      const halfL = obs.length / 2;
      const frontZ = obs.z + halfL; // closer to player (+Z)
      const backZ = obs.z - halfL; // further ahead (-Z)

      if (0 <= frontZ + 0.35 && 0 >= backZ - 0.35) {
        if (obs.kind === 'ramp') {
          const t = THREE.MathUtils.clamp((frontZ - 0) / obs.length, 0, 1);
          const rampY = t * TRAIN_HEIGHT;
          if (rampY > support && py + 0.65 >= rampY) {
            support = rampY;
          }
        } else if (obs.kind === 'train') {
          if (py >= obs.height - 0.62) {
            support = Math.max(support, obs.height);
          }
        }
      }
    }
    return support;
  }

  private checkObstacles(jetpackActive: boolean): void {
    if (jetpackActive) return;

    const pBox = this.player.getHitbox();
    for (const obs of this.world.getObstacles()) {
      if (obs.smashed || obs.kind === 'ramp') continue;

      const laneX = LANE_X[obs.lane];
      const oMinX = laneX - obs.width / 2 + 0.14;
      const oMaxX = laneX + obs.width / 2 - 0.14;
      const oMinZ = obs.z - obs.length / 2 + 0.18;
      const oMaxZ = obs.z + obs.length / 2 - 0.18;
      const oMinY = obs.bottomY;
      const oMaxY = obs.height;

      const overlapX = pBox.maxX > oMinX && pBox.minX < oMaxX;
      const overlapZ = pBox.maxZ > oMinZ && pBox.minZ < oMaxZ;
      const overlapY = pBox.maxY > oMinY && pBox.minY < oMaxY;

      if (!overlapX || !overlapZ || !overlapY) continue;

      // Safe on top of train?
      if (obs.kind === 'train' && this.player.y >= obs.height - 0.52) continue;

      // Shell Spin Shield: smash right through
      if (this.shellActive) {
        this.shellActive = false;
        this.shellTimer = 0;
        this.smashes++;
        this.score += 120 * this.getMultiplier();
        this.hitStopTimer = 0.065;
        this.shakeIntensity = 0.55;
        this.audio.playShellSmash();
        this.particles.burst(
          this.tmpVec.set(laneX, obs.height * 0.55, Math.max(-1, obs.z)),
          28,
          obs.kind === 'train' ? 0x3dff8b : 0xffd23f,
          { speed: 10.5, upBias: 5.5, life: 0.65, scale: 1.3 },
        );
        this.world.smashObstacle(obs);
        this.emitHud();
        return;
      }

      // Grace period after a recent stumble
      if (this.player.stumbleFlash > 0.25) continue;

      // Side-graze vs head-on impact
      const isSideGraze =
        obs.kind === 'train' &&
        Math.abs(this.player.x - laneX) > obs.width * 0.34 &&
        Math.abs(this.player.prevLane - obs.lane) === 1;

      if (isSideGraze) {
        this.player.revertLane();
        this.registerStumble('Clipped a train!');
        return;
      }

      if (obs.kind === 'low_barrier' || obs.kind === 'high_barrier') {
        this.world.smashObstacle(obs);
        this.registerStumble(obs.kind === 'low_barrier' ? 'Caught by the hunter!' : 'Tripped overhead barrier!');
        return;
      }

      // Head-on train collision
      this.endGame(obs.speedBonus > 0 ? 'Express train wipeout!' : 'Crashed into a train!');
      return;
    }
  }

  private registerStumble(reason: string): void {
    this.audio.playStumble();
    this.shakeIntensity = 0.42;
    this.hitStopTimer = 0.045;
    this.particles.burst(
      this.tmpVec.set(this.player.x, this.player.y + 1.0, this.player.z),
      16,
      0xff5555,
      { speed: 7, upBias: 3, life: 0.45, scale: 1.0 },
    );

    if (this.chaserClose) {
      this.endGame(reason);
      return;
    }

    this.chaserClose = true;
    this.chaserRecoveryTimer = 7.2;
    this.player.triggerStumble();
    this.combo = 0;
    this.emitHud();
  }

  private checkCollectibles(dt: number, magnetBonusRadius: number, oozeMult: number): void {
    const magnetActive = (this.powerUps.magnet ?? 0) > 0;
    const pullRadius = magnetActive ? 10.5 + magnetBonusRadius : 1.7 + magnetBonusRadius;
    const px = this.player.x;
    const py = this.player.y + 1.0;
    const pz = this.player.z;

    for (const col of this.world.getCollectibles()) {
      if (col.collected) continue;
      const dx = px - col.x;
      const dy = py - col.y;
      const dz = pz - col.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      // Pizza pull magnet effect
      if (col.kind === 'pizza' && (magnetActive || distSq < pullRadius * pullRadius) && col.z > -12 && col.z < 4) {
        if (distSq < pullRadius * pullRadius) {
          col.magnetized = true;
          const pullSpeed = magnetActive ? 26 : 15;
          const dist = Math.max(0.01, Math.sqrt(distSq));
          col.x += (dx / dist) * pullSpeed * dt;
          col.y += (dy / dist) * pullSpeed * dt;
          col.z += (dz / dist) * pullSpeed * dt;
          col.mesh.position.set(col.x, col.y, col.z);
        }
      }

      if (distSq < 1.55 * 1.55) {
        this.world.removeCollectible(col);
        if (col.kind === 'pizza') {
          this.pizzasRun++;
          this.combo++;
          this.comboTimer = 2.6;
          this.score += 10 * this.getMultiplier() + Math.min(this.combo, 15);
          this.addOoze(1.8 * oozeMult);
          this.audio.playPizza(this.combo);
          this.particles.burst(
            this.tmpVec.set(col.x, col.y, col.z),
            6,
            0xffd23f,
            { speed: 4.5, upBias: 3.0, life: 0.32, scale: 0.72 },
          );
        } else if (col.kind === 'ooze') {
          this.addOoze(28 * oozeMult);
          this.score += 35 * this.getMultiplier();
          this.audio.playOoze();
          this.particles.burst(
            this.tmpVec.set(col.x, col.y, col.z),
            12,
            0x3dff8b,
            { speed: 6.0, upBias: 3.5, life: 0.42, scale: 0.9 },
          );
        } else if (col.kind === 'powerup' && col.powerUpType) {
          this.powerUps[col.powerUpType] = POWERUP_DURATIONS[col.powerUpType];
          this.score += 60 * this.getMultiplier();
          this.audio.playPowerUp();
          this.particles.burst(
            this.tmpVec.set(col.x, col.y, col.z),
            18,
            0x39e5ff,
            { speed: 7.5, upBias: 4.0, life: 0.5, scale: 1.0 },
          );
        }
      }
    }
  }

  private addOoze(amount: number): void {
    if (this.shellCharges >= 3) {
      this.ooze = 100;
      return;
    }
    this.ooze += amount;
    if (this.ooze >= 100) {
      this.ooze -= 100;
      this.shellCharges = Math.min(3, this.shellCharges + 1);
      this.audio.playPowerUp();
      this.particles.burst(
        this.tmpVec.set(this.player.x, this.player.y + 1.2, this.player.z),
        16,
        0x3dff8b,
        { speed: 7.0, upBias: 4.5, life: 0.48, scale: 1.0 },
      );
    }
  }

  private getMultiplier(): number {
    return (this.powerUps.double ?? 0) > 0 ? 2 : 1;
  }

  private updateCamera(dt: number): void {
    const speedRatio = THREE.MathUtils.clamp((this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED), 0, 1);
    const jetpackActive = (this.powerUps.jetpack ?? 0) > 0;

    const targetX = this.player.x * 0.68;
    const targetY = this.player.y + (jetpackActive ? 3.8 : 4.25);
    const targetZ = 8.9 + speedRatio * 1.15 + (jetpackActive ? 1.5 : 0);

    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetX, Math.min(1, dt * 7.5));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetY, Math.min(1, dt * 6.5));
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetZ, Math.min(1, dt * 5.0));

    // Decaying screen shake
    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.02, dt);
    } else {
      this.shakeIntensity = 0;
    }

    const lookY = this.player.y + 1.55;
    this.camera.lookAt(this.player.x * 0.45, lookY, -10.5);

    const targetFov = 60 + speedRatio * 11 + (jetpackActive ? 6 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 4));
      this.camera.updateProjectionMatrix();
    }
  }

  private endGame(reason: string): void {
    this.phase = 'gameover';
    this.causeOfEnd = reason;
    this.shakeIntensity = 0.65;
    this.audio.stopMusic();
    this.audio.playGameOver();
    this.isNewBest = this.storage.recordRun(this.score, this.distance, this.pizzasRun, this.turtleId, this.mapId);
    this.particles.burst(
      this.tmpVec.set(this.player.x, this.player.y + 1.1, this.player.z),
      30,
      0xff5252,
      { speed: 9.0, upBias: 4.5, life: 0.7, scale: 1.2 },
    );
    this.emitHud();
  }

  private emitHud(): void {
    const save = this.storage.getData();
    const activePowerUps = (Object.keys(this.powerUps) as PowerUpType[]).map((type) => ({
      type,
      remaining: this.powerUps[type] ?? 0,
      duration: POWERUP_DURATIONS[type],
    }));

    this.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      pizzasRun: this.pizzasRun,
      totalPizzas: save.totalPizzas,
      highScore: Math.max(save.highScore, Math.floor(this.score)),
      isNewBest: this.isNewBest,
      multiplier: this.getMultiplier(),
      combo: this.combo,
      speedRatio: THREE.MathUtils.clamp((this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED), 0, 1),
      ooze: Math.min(100, Math.round(this.ooze)),
      shellCharges: this.shellCharges,
      shellActive: this.shellActive,
      shellTimeLeft: this.shellTimer,
      chaserWarning: this.chaserClose,
      mapId: this.mapId,
      mapBanner: this.mapBanner,
      activePowerUps,
      turtleId: this.turtleId,
      selectedMap: this.mapId,
      bestByMap: save.bestByMap,
      quality: this.quality,
      tutorialSeen: save.tutorialSeen,
      causeOfEnd: this.causeOfEnd,
      smashes: this.smashes,
      leaderboard: save.leaderboard,
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('resize', this.boundResize);
    this.canvas.removeEventListener('touchstart', this.boundTouchStart);
    this.canvas.removeEventListener('touchend', this.boundTouchEnd);
    this.audio.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.envTexture.dispose();
    this.pmrem.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
