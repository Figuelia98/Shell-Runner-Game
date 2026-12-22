import { MAPS, MAP_ORDER } from '../game/maps/MapDefs';
import {
  POWERUP_META,
  TURTLES,
  getTurtleById,
  type GamePhase,
  type HudSnapshot,
  type MapId,
} from '../game/types';
import type { GameEngine } from '../game/GameEngine';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export class UIController {
  private root: HTMLElement;
  private engine: GameEngine;
  private lastPhase: GamePhase | null = null;
  private lastTurtleId: string | null = null;
  private lastMapId: MapId | null = null;

  // Dynamic HUD element refs for flicker-free updates
  private scoreEl!: HTMLElement;
  private distEl!: HTMLElement;
  private pizzaEl!: HTMLElement;
  private multBadgeEl!: HTMLElement;
  private comboEl!: HTMLElement;
  private mapChipEl!: HTMLElement;
  private mapBannerEl!: HTMLElement;
  private chaserAlertEl!: HTMLElement;
  private oozeFillEl!: HTMLElement;
  private shellBtnEl!: HTMLButtonElement;
  private shellCountEl!: HTMLElement;
  private powerUpsEl!: HTMLElement;
  private hudOverlayEl!: HTMLElement;
  private menuOverlayEl!: HTMLElement;
  private pauseOverlayEl!: HTMLElement;
  private gameOverOverlayEl!: HTMLElement;
  private soundBtnEl!: HTMLButtonElement;
  private musicBtnEl!: HTMLButtonElement;
  private mapCardEl!: HTMLElement;
  private mapDotsEl!: HTMLElement;
  private qualityBtnEl!: HTMLButtonElement;
  private tutorialEl!: HTMLElement;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
    this.buildDOM();
    this.bindEvents();
  }

  private buildDOM(): void {
    const settings = this.engine.getSettings();
    const turtleCards = TURTLES.map(
      (t) => `
      <button class="turtle-card" data-turtle="${t.id}" style="--t-color: ${t.maskHex}; --t-accent: ${t.accentHex}">
        <div class="turtle-swatch"></div>
        <div class="turtle-meta">
          <div class="turtle-name">${t.name}</div>
          <div class="turtle-weapon">${t.weaponLabel}</div>
          <div class="turtle-perk">${t.perkLabel}</div>
        </div>
      </button>
    `,
    ).join('');
    const dots = MAP_ORDER.map((id) => `<button class="map-dot" data-map="${id}" aria-label="${MAPS[id].name}"></button>`).join('');

    this.root.innerHTML = `
      <!-- LIVE HUD -->
      <div class="hud-overlay hidden" id="hud-overlay">
        <div class="hud-top">
          <div class="hud-left">
            <div class="stat-pill score-pill">
              <span class="stat-label">SCORE</span>
              <span class="stat-value" id="hud-score">0</span>
              <span class="mult-badge hidden" id="hud-mult">2×</span>
            </div>
            <div class="stat-row">
              <div class="mini-pill">
                <span>🍕</span>
                <span id="hud-pizzas">0</span>
              </div>
              <div class="mini-pill">
                <span>📍</span>
                <span id="hud-dist">0m</span>
              </div>
              <div class="biome-chip" id="hud-map">Freight Rail Yard</div>
            </div>
            <div class="combo-pill hidden" id="hud-combo">COMBO ×2</div>
          </div>

          <div class="hud-right">
            <button class="icon-btn ${settings.soundEnabled ? '' : 'muted'}" id="btn-sound" title="Toggle SFX">🔊</button>
            <button class="icon-btn ${settings.musicEnabled ? '' : 'muted'}" id="btn-music" title="Toggle Music">🎵</button>
            <button class="icon-btn" id="btn-pause" title="Pause (P)">⏸</button>
          </div>
        </div>

        <div class="chaser-alert hidden" id="chaser-alert">⚠️ HUNTER CLOSE — STAY CLEAN!</div>

        <div class="biome-banner hidden" id="map-banner"></div>

        <div class="powerups-tray" id="powerups-tray"></div>

        <div class="hud-bottom">
          <button class="shell-btn" id="btn-shell" title="Activate Shell Spin Shield (Shift / E / Double-Tap)">
            <div class="shell-ring-icon">🛡️</div>
            <div class="shell-info">
              <div class="shell-title">SHELL SPIN <span class="key-hint">SHIFT</span></div>
              <div class="ooze-bar"><div class="ooze-fill" id="ooze-fill"></div></div>
            </div>
            <div class="shell-count" id="shell-count">1</div>
          </button>
        </div>
      </div>

      <!-- MENU OVERLAY -->
      <div class="overlay menu-overlay" id="menu-overlay">
        <div class="menu-header">
          <div class="brand-kicker">3D ENDLESS RUNNER</div>
          <h1 class="brand-title">SHELL<span>RUNNERS</span></h1>
          <div class="developer-credit">Developed by <strong>Figuelia Ya'Sin</strong> under <strong>Zenith &amp; Co</strong></div>
          <div class="best-strip" id="menu-best"></div>
        </div>

        <div class="menu-bottom">
          <div class="selector-label">CHOOSE YOUR MAP</div>
          <div class="map-carousel">
            <button class="carousel-btn" id="map-prev" aria-label="Previous map">‹</button>
            <div class="map-card" id="map-card"></div>
            <button class="carousel-btn" id="map-next" aria-label="Next map">›</button>
          </div>
          <div class="map-dots" id="map-dots">${dots}</div>

          <div class="selector-label">CHOOSE YOUR TURTLE NINJA</div>
          <div class="turtle-grid" id="menu-turtle-grid">${turtleCards}</div>

          <div class="selected-desc" id="menu-selected-desc"></div>

          <div class="menu-actions">
            <button class="play-btn" id="btn-play">▶ START RUN</button>
            <button class="secondary-btn" id="btn-quality">GRAPHICS: HIGH</button>
          </div>

          <div class="controls-strip">
            <span><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd> Lane</span>
            <span><kbd>W</kbd> / <kbd>SPACE</kbd> Jump</span>
            <span><kbd>S</kbd> / <kbd>↓</kbd> Roll</span>
            <span><kbd>SHIFT</kbd> / <kbd>E</kbd> Shell Spin</span>
            <span>📱 Swipe + Double-Tap</span>
          </div>
        </div>

        <div class="tutorial-card hidden" id="tutorial">
          <div class="tut-title">HOW TO RUN</div>
          <ul class="tut-list">
            <li>Swipe or use <kbd>←</kbd> <kbd>→</kbd> to dodge between lanes.</li>
            <li>Jump over low barriers, roll under overhead bars, and climb ramps onto trains.</li>
            <li>Collect pizza slices and ooze to charge Shell Spin shields that smash through obstacles.</li>
            <li>Keep the hunter away: a second stumble ends the run.</li>
          </ul>
          <button class="play-btn" id="btn-tutorial">GOT IT</button>
        </div>
      </div>

      <!-- PAUSE OVERLAY -->
      <div class="overlay modal-overlay hidden" id="pause-overlay">
        <div class="modal-card">
          <h2 class="modal-title">PAUSED</h2>
          <p class="modal-sub">Catch your breath in the shadows.</p>
          <div class="modal-buttons">
            <button class="play-btn" id="btn-resume">▶ RESUME</button>
            <button class="secondary-btn" id="btn-restart-pause">↻ RESTART</button>
            <button class="secondary-btn" id="btn-menu-pause">⌂ MAIN MENU</button>
          </div>
        </div>
      </div>

      <!-- GAME OVER OVERLAY -->
      <div class="overlay modal-overlay hidden" id="gameover-overlay">
        <div class="modal-card gameover-card">
          <div class="new-best-ribbon hidden" id="go-new-best">🏆 NEW HIGH SCORE!</div>
          <h2 class="modal-title">WIPEOUT!</h2>
          <p class="modal-sub" id="go-reason">Caught in the tunnels.</p>
          <p class="go-map" id="go-map"></p>

          <div class="go-stats">
            <div class="go-stat">
              <span class="go-stat-val" id="go-score">0</span>
              <span class="go-stat-lbl">SCORE</span>
            </div>
            <div class="go-stat">
              <span class="go-stat-val" id="go-dist">0m</span>
              <span class="go-stat-lbl">DISTANCE</span>
            </div>
            <div class="go-stat">
              <span class="go-stat-val" id="go-pizzas">0</span>
              <span class="go-stat-lbl">PIZZAS</span>
            </div>
            <div class="go-stat">
              <span class="go-stat-val" id="go-smashes">0</span>
              <span class="go-stat-lbl">SMASHES</span>
            </div>
          </div>

          <div class="leaderboard-box">
            <div class="lb-title">TOP RUNS</div>
            <div class="lb-list" id="go-leaderboard"></div>
          </div>

          <div class="modal-buttons">
            <button class="play-btn" id="btn-retry">↻ RUN AGAIN</button>
            <button class="secondary-btn" id="btn-menu-go">⌂ MAIN MENU</button>
          </div>
        </div>
      </div>
    `;

    this.hudOverlayEl = this.root.querySelector('#hud-overlay')!;
    this.menuOverlayEl = this.root.querySelector('#menu-overlay')!;
    this.pauseOverlayEl = this.root.querySelector('#pause-overlay')!;
    this.gameOverOverlayEl = this.root.querySelector('#gameover-overlay')!;

    this.scoreEl = this.root.querySelector('#hud-score')!;
    this.distEl = this.root.querySelector('#hud-dist')!;
    this.pizzaEl = this.root.querySelector('#hud-pizzas')!;
    this.multBadgeEl = this.root.querySelector('#hud-mult')!;
    this.comboEl = this.root.querySelector('#hud-combo')!;
    this.mapChipEl = this.root.querySelector('#hud-map')!;
    this.mapBannerEl = this.root.querySelector('#map-banner')!;
    this.chaserAlertEl = this.root.querySelector('#chaser-alert')!;
    this.oozeFillEl = this.root.querySelector('#ooze-fill')!;
    this.shellBtnEl = this.root.querySelector('#btn-shell')!;
    this.shellCountEl = this.root.querySelector('#shell-count')!;
    this.powerUpsEl = this.root.querySelector('#powerups-tray')!;
    this.soundBtnEl = this.root.querySelector('#btn-sound')!;
    this.musicBtnEl = this.root.querySelector('#btn-music')!;
    this.mapCardEl = this.root.querySelector('#map-card')!;
    this.mapDotsEl = this.root.querySelector('#map-dots')!;
    this.qualityBtnEl = this.root.querySelector('#btn-quality')!;
    this.tutorialEl = this.root.querySelector('#tutorial')!;
  }

  private bindEvents(): void {
    this.root.querySelector('#btn-play')?.addEventListener('click', () => this.engine.startGame());
    this.root.querySelector('#btn-retry')?.addEventListener('click', () => this.engine.startGame());
    this.root.querySelector('#btn-resume')?.addEventListener('click', () => this.engine.togglePause());
    this.root.querySelector('#btn-pause')?.addEventListener('click', () => this.engine.togglePause());
    this.root.querySelector('#btn-restart-pause')?.addEventListener('click', () => this.engine.startGame());
    this.root.querySelector('#btn-menu-pause')?.addEventListener('click', () => this.engine.returnToMenu());
    this.root.querySelector('#btn-menu-go')?.addEventListener('click', () => this.engine.returnToMenu());
    this.root.querySelector('#btn-tutorial')?.addEventListener('click', () => this.engine.dismissTutorial());
    this.root.querySelector('#map-prev')?.addEventListener('click', () => this.engine.cycleMap(-1));
    this.root.querySelector('#map-next')?.addEventListener('click', () => this.engine.cycleMap(1));
    this.qualityBtnEl.addEventListener('click', () => {
      const next = this.qualityBtnEl.dataset.quality === 'high' ? 'low' : 'high';
      this.engine.setQuality(next);
    });
    this.shellBtnEl.addEventListener('click', () => this.engine.activateShellSpin());

    this.mapDotsEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('[data-map]') as HTMLElement | null;
      if (btn?.dataset.map) this.engine.selectMap(btn.dataset.map as MapId);
    });

    this.soundBtnEl.addEventListener('click', () => {
      this.engine.toggleSound();
      const s = this.engine.getSettings();
      this.soundBtnEl.classList.toggle('muted', !s.soundEnabled);
    });

    this.musicBtnEl.addEventListener('click', () => {
      this.engine.toggleMusic();
      const s = this.engine.getSettings();
      this.musicBtnEl.classList.toggle('muted', !s.musicEnabled);
    });

    this.root.querySelectorAll('.turtle-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.turtle as HudSnapshot['turtleId'];
        if (id) this.engine.selectTurtle(id);
      });
    });
  }

  private renderMapCard(snap: HudSnapshot): void {
    const cfg = MAPS[snap.selectedMap];
    const best = snap.bestByMap[snap.selectedMap] ?? 0;
    const stars = '★'.repeat(cfg.difficulty) + '☆'.repeat(3 - cfg.difficulty);
    this.mapCardEl.style.setProperty('--map-a', hex(cfg.fogColor));
    this.mapCardEl.style.setProperty('--map-b', cfg.accentHex);
    this.mapCardEl.innerHTML = `
      <div class="map-card-name">${cfg.name}</div>
      <div class="map-card-sub">${cfg.subtitle}</div>
      <div class="map-card-meta">
        <span class="map-diff" title="Difficulty">${stars}</span>
        <span class="map-best">Best ${best.toLocaleString()}</span>
      </div>
    `;
    this.mapDotsEl.querySelectorAll('.map-dot').forEach((d) => {
      d.classList.toggle('active', (d as HTMLElement).dataset.map === snap.selectedMap);
    });
  }

  update(snap: HudSnapshot): void {
    // Phase visibility switches
    if (snap.phase !== this.lastPhase) {
      this.lastPhase = snap.phase;
      this.menuOverlayEl.classList.toggle('hidden', snap.phase !== 'menu');
      this.hudOverlayEl.classList.toggle('hidden', snap.phase !== 'playing');
      this.pauseOverlayEl.classList.toggle('hidden', snap.phase !== 'paused');
      this.gameOverOverlayEl.classList.toggle('hidden', snap.phase !== 'gameover');

      if (snap.phase === 'gameover') {
        this.renderGameOver(snap);
      }
    }

    // Menu updates
    if (snap.phase === 'menu') {
      const bestEl = this.root.querySelector('#menu-best')!;
      const best = snap.bestByMap[snap.selectedMap] ?? 0;
      bestEl.innerHTML = `BEST ${best.toLocaleString()} &nbsp;•&nbsp; TOTAL 🍕: ${snap.totalPizzas.toLocaleString()}`;

      if (snap.selectedMap !== this.lastMapId) {
        this.lastMapId = snap.selectedMap;
        this.renderMapCard(snap);
      } else {
        // Keep the card's best score current after a run
        const bestEl2 = this.mapCardEl.querySelector('.map-best');
        if (bestEl2) bestEl2.textContent = `Best ${(snap.bestByMap[snap.selectedMap] ?? 0).toLocaleString()}`;
      }

      this.qualityBtnEl.dataset.quality = snap.quality;
      this.qualityBtnEl.textContent = `GRAPHICS: ${snap.quality.toUpperCase()}`;
      this.tutorialEl.classList.toggle('hidden', snap.tutorialSeen);
    }

    if (snap.turtleId !== this.lastTurtleId) {
      this.lastTurtleId = snap.turtleId;
      this.root.querySelectorAll('.turtle-card').forEach((btn) => {
        btn.classList.toggle('active', (btn as HTMLElement).dataset.turtle === snap.turtleId);
      });
      const cfg = getTurtleById(snap.turtleId);
      const descEl = this.root.querySelector('#menu-selected-desc')!;
      descEl.innerHTML = `<span style="color:${cfg.accentHex};font-weight:800">${cfg.name} (${cfg.title})</span> — ${cfg.perkDetail}`;
    }

    // Live HUD updates
    if (snap.phase === 'playing') {
      this.scoreEl.textContent = snap.score.toLocaleString();
      this.distEl.textContent = `${snap.distance}m`;
      this.pizzaEl.textContent = snap.pizzasRun.toLocaleString();
      this.multBadgeEl.classList.toggle('hidden', snap.multiplier <= 1);
      this.multBadgeEl.textContent = `${snap.multiplier}×`;

      this.comboEl.classList.toggle('hidden', snap.combo < 3);
      if (snap.combo >= 3) {
        this.comboEl.textContent = `PIZZA COMBO ×${snap.combo}`;
      }

      const mapCfg = MAPS[snap.mapId];
      this.mapChipEl.textContent = mapCfg.name;
      this.mapChipEl.style.borderColor = mapCfg.accentHex;
      this.mapChipEl.style.color = mapCfg.accentHex;

      this.chaserAlertEl.classList.toggle('hidden', !snap.chaserWarning);

      if (snap.mapBanner) {
        this.mapBannerEl.classList.remove('hidden');
        this.mapBannerEl.style.borderColor = snap.mapBanner.accentHex;
        this.mapBannerEl.innerHTML = `
          <div class="bb-label" style="color:${snap.mapBanner.accentHex}">NOW RUNNING</div>
          <div class="bb-name">${snap.mapBanner.name}</div>
          <div class="bb-sub">${snap.mapBanner.subtitle}</div>
        `;
      } else {
        this.mapBannerEl.classList.add('hidden');
      }

      // Shell Spin / Ooze meter
      this.oozeFillEl.style.width = `${snap.ooze}%`;
      this.shellCountEl.textContent = String(snap.shellCharges);
      this.shellBtnEl.classList.toggle('ready', snap.shellCharges > 0 && !snap.shellActive);
      this.shellBtnEl.classList.toggle('active', snap.shellActive);
      if (snap.shellActive) {
        this.shellBtnEl.querySelector('.shell-title')!.innerHTML = `SHIELD ACTIVE (${snap.shellTimeLeft.toFixed(1)}s)`;
      } else {
        this.shellBtnEl.querySelector('.shell-title')!.innerHTML = `SHELL SPIN <span class="key-hint">SHIFT</span>`;
      }

      // Power-ups tray
      if (snap.activePowerUps.length === 0) {
        this.powerUpsEl.innerHTML = '';
      } else {
        this.powerUpsEl.innerHTML = snap.activePowerUps
          .map((p) => {
            const meta = POWERUP_META[p.type];
            const pct = Math.max(0, Math.min(100, (p.remaining / p.duration) * 100));
            return `
              <div class="pu-chip" style="--pu-color:${meta.color}">
                <span class="pu-icon">${meta.icon}</span>
                <div class="pu-info">
                  <div class="pu-label">${meta.label}</div>
                  <div class="pu-bar"><div class="pu-bar-fill" style="width:${pct}%"></div></div>
                </div>
                <span class="pu-sec">${Math.ceil(p.remaining)}s</span>
              </div>
            `;
          })
          .join('');
      }
    }
  }

  private renderGameOver(snap: HudSnapshot): void {
    this.root.querySelector('#go-new-best')!.classList.toggle('hidden', !snap.isNewBest);
    this.root.querySelector('#go-reason')!.textContent = snap.causeOfEnd || 'Run finished!';
    this.root.querySelector('#go-map')!.textContent = `📍 ${MAPS[snap.mapId].name}`;
    this.root.querySelector('#go-score')!.textContent = snap.score.toLocaleString();
    this.root.querySelector('#go-dist')!.textContent = `${snap.distance}m`;
    this.root.querySelector('#go-pizzas')!.textContent = snap.pizzasRun.toLocaleString();
    this.root.querySelector('#go-smashes')!.textContent = String(snap.smashes);

    const lbEl = this.root.querySelector('#go-leaderboard')!;
    if (snap.leaderboard.length === 0) {
      lbEl.innerHTML = '<div class="lb-empty">Finish a run to set your first record!</div>';
    } else {
      lbEl.innerHTML = snap.leaderboard
        .map((entry, idx) => {
          const t = getTurtleById(entry.turtleId);
          const mapName = entry.mapId ? MAPS[entry.mapId].name : '';
          return `
            <div class="lb-row">
              <span class="lb-rank">#${idx + 1}</span>
              <span class="lb-dot" style="background:${t.maskHex}"></span>
              <span class="lb-name">${t.name}<span class="lb-map">${mapName}</span></span>
              <span class="lb-score">${entry.score.toLocaleString()}</span>
              <span class="lb-dist">${entry.distance}m</span>
            </div>
          `;
        })
        .join('');
    }
  }
}
