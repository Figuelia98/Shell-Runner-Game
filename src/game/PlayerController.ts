import {
  JETPACK_HEIGHT,
  LANE_COUNT,
  LANE_X,
  type TurtleConfig,
} from './types';

export interface PlayerBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export class PlayerController {
  lane = 1;
  prevLane = 1;
  x = 0;
  y = 0;
  vy = 0;
  tilt = 0;
  grounded = true;
  supportY = 0;

  rolling = false;
  rollTimer = 0;
  laneChangeCooldown = 0;

  // Juice helpers
  coyoteTimer = 0;
  jumpBufferTimer = 0;
  rollBufferTimer = 0;
  fastDropping = false;
  stumbleFlash = 0;

  // Position on Z axis (always 0 relative to world scrolling past!)
  readonly z = 0;

  private config: TurtleConfig;
  private readonly baseGravity = 46;
  private readonly baseJumpVel = 16.4;
  private readonly sneakerJumpMult = 1.42;
  private readonly baseRollDuration = 0.72;

  constructor(config: TurtleConfig) {
    this.config = config;
  }

  setTurtle(config: TurtleConfig): void {
    this.config = config;
  }

  reset(): void {
    this.lane = 1;
    this.prevLane = 1;
    this.x = LANE_X[1];
    this.y = 0;
    this.vy = 0;
    this.tilt = 0;
    this.grounded = true;
    this.supportY = 0;
    this.rolling = false;
    this.rollTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.rollBufferTimer = 0;
    this.fastDropping = false;
    this.stumbleFlash = 0;
    this.laneChangeCooldown = 0;
  }

  moveLeft(): boolean {
    if (this.lane <= 0) return false;
    this.prevLane = this.lane;
    this.lane--;
    this.laneChangeCooldown = 0.08;
    return true;
  }

  moveRight(): boolean {
    if (this.lane >= LANE_COUNT - 1) return false;
    this.prevLane = this.lane;
    this.lane++;
    this.laneChangeCooldown = 0.08;
    return true;
  }

  requestJump(): void {
    this.jumpBufferTimer = 0.14;
  }

  requestRoll(): void {
    this.rollBufferTimer = 0.14;
  }

  revertLane(): void {
    this.lane = this.prevLane;
  }

  triggerStumble(): void {
    this.stumbleFlash = 0.85;
  }

  update(
    dt: number,
    options: {
      supportY: number;
      jetpackActive: boolean;
      sneakersActive: boolean;
      onJump: (isSuper: boolean) => void;
      onRoll: () => void;
      onLand: () => void;
    },
  ): void {
    this.supportY = options.supportY;
    this.stumbleFlash = Math.max(0, this.stumbleFlash - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    this.rollBufferTimer = Math.max(0, this.rollBufferTimer - dt);
    this.laneChangeCooldown = Math.max(0, this.laneChangeCooldown - dt);

    // Smooth lateral lane interpolation + banking tilt
    const targetX = LANE_X[this.lane];
    const diffX = targetX - this.x;
    const laneSpeed = 16.5;
    this.x += diffX * Math.min(1, laneSpeed * dt);
    const targetTilt = Math.max(-0.34, Math.min(0.34, -diffX * 0.16));
    this.tilt += (targetTilt - this.tilt) * Math.min(1, 14 * dt);

    // Jetpack flight overrides vertical physics
    if (options.jetpackActive) {
      this.rolling = false;
      this.rollTimer = 0;
      this.fastDropping = false;
      this.y += (JETPACK_HEIGHT - this.y) * Math.min(1, 5.2 * dt);
      this.vy = 0;
      this.grounded = false;
      return;
    }

    // Coyote timer
    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Handle Jump buffer + Coyote time
    if (this.jumpBufferTimer > 0 && (this.grounded || this.coyoteTimer > 0)) {
      const isSuper = options.sneakersActive;
      const mult = this.config.jumpMultiplier * (isSuper ? this.sneakerJumpMult : 1.0);
      this.vy = this.baseJumpVel * mult;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.rolling = false;
      this.rollTimer = 0;
      this.fastDropping = false;
      options.onJump(isSuper);
    }

    // Handle Roll buffer / Fast-drop while airborne
    if (this.rollBufferTimer > 0) {
      if (!this.grounded) {
        this.vy = Math.min(this.vy, -32);
        this.fastDropping = true;
        this.rollBufferTimer = 0;
        this.rolling = true;
        this.rollTimer = this.baseRollDuration * this.config.rollDurationMultiplier * 0.78;
        options.onRoll();
      } else if (!this.rolling) {
        this.rolling = true;
        this.rollTimer = this.baseRollDuration * this.config.rollDurationMultiplier;
        this.rollBufferTimer = 0;
        options.onRoll();
      }
    }

    if (this.rolling) {
      this.rollTimer -= dt;
      if (this.rollTimer <= 0) {
        this.rolling = false;
        this.rollTimer = 0;
      }
    }

    // Apply vertical gravity & integrate Y
    const wasGrounded = this.grounded;
    const gravity = this.baseGravity * this.config.gravityMultiplier;
    this.vy -= gravity * dt;
    this.y += this.vy * dt;

    // Ground & train roof collision check
    if (this.y <= this.supportY) {
      this.y = this.supportY;
      this.vy = 0;
      this.grounded = true;
      this.fastDropping = false;
      if (!wasGrounded) {
        options.onLand();
      }
    } else if (this.y > this.supportY + 0.14) {
      this.grounded = false;
    }
  }

  getHitbox(): PlayerBox {
    const halfW = 0.42;
    const height = this.rolling ? 0.92 : 1.92;
    const halfD = 0.38;
    return {
      minX: this.x - halfW,
      maxX: this.x + halfW,
      minY: this.y + 0.08,
      maxY: this.y + height,
      minZ: this.z - halfD,
      maxZ: this.z + halfD,
    };
  }
}
