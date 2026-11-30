import type { EventBus } from '../../core/EventBus';

export type HorrorEventId =
  | 'flickerLights'
  | 'ambientGlitch'
  | 'focusTrap'
  | 'hudCorrupt';

export type HorrorFocusTarget = 'world' | 'computer' | 'bulletin-board';

export interface HorrorEventPayload {
  phase?: 'armed' | 'triggered' | 'expired';
  source?: 'computer' | 'bulletin-board';
  durationSeconds: number;
  tension?: number;
  variant?: string;
}

interface HorrorEventDefinition {
  id: Exclude<HorrorEventId, 'focusTrap'>;
  chance: number;
  cooldownSeconds: number;
  durationSeconds: number;
  variants: readonly string[];
}

interface ArmedTrap {
  source: 'computer' | 'bulletin-board';
  remainingSeconds: number;
}

const AMBIENT_EVENTS: readonly HorrorEventDefinition[] = [
  {
    id: 'flickerLights',
    chance: 0.3,
    cooldownSeconds: 55,
    durationSeconds: 2.4,
    variants: ['flicker', 'brief_blackout'],
  },
  {
    id: 'ambientGlitch',
    chance: 0.36,
    cooldownSeconds: 45,
    durationSeconds: 3.2,
    variants: ['sound_outside', 'sudden_silence'],
  },
  {
    id: 'hudCorrupt',
    chance: 0.3,
    cooldownSeconds: 50,
    durationSeconds: 1.4,
    variants: ['activity_text', 'clock'],
  },
];

const GLOBAL_COOLDOWN_MIN = 12;
const GLOBAL_COOLDOWN_MAX = 20;
const FOCUS_TRAP_CHANCE = 0.38;
const FOCUS_TRAP_COOLDOWN = 85;
const FOCUS_TRAP_TIMEOUT = 35;
const FOCUS_TRAP_DURATION = 1.5;
const NOTICEBOARD_TENSION_THRESHOLD = 0.58;
const EVENT_ROLL_INTERVAL = 8;

export class HorrorDirector {
  private readonly cooldowns = new Map<HorrorEventId, number>();
  private activeSeconds = 0;
  private globalCooldown = 0;
  private rollTimer = EVENT_ROLL_INTERVAL;
  private focus: HorrorFocusTarget = 'world';
  private armedTrap: ArmedTrap | null = null;
  private boardTrapPending = false;
  private tension = 0.32;

  constructor(
    private readonly events: EventBus,
    private readonly random: () => number = Math.random,
  ) {}

  setFocusTarget(target: HorrorFocusTarget): void {
    if (target === this.focus) return;
    this.focus = target;

    if (target === 'world' && this.armedTrap) {
      this.triggerFocusTrap();
      return;
    }

    if (target === 'world') {
      this.boardTrapPending = false;
      return;
    }

    if (target !== 'bulletin-board') {
      this.boardTrapPending = false;
    } else {
      if (this.tension < NOTICEBOARD_TENSION_THRESHOLD || !this.canSchedule('focusTrap')) {
        this.boardTrapPending = true;
        return;
      }
      this.boardTrapPending = false;
    }

    if (!this.armedTrap && this.canSchedule('focusTrap')) {
      this.tryArmFocusTrap(target);
    }
  }

  update(deltaSeconds: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;

    this.updateTension(deltaSeconds);
    this.tickCooldowns(deltaSeconds);

    if (this.armedTrap) {
      this.armedTrap.remainingSeconds -= deltaSeconds;
      if (this.armedTrap.remainingSeconds <= 0) {
        this.events.emit<HorrorEventPayload>('horror.focusTrap', {
          phase: 'expired',
          source: this.armedTrap.source,
          durationSeconds: 0,
        });
        this.armedTrap = null;
      }
      return;
    }

    if (
      this.boardTrapPending
      && this.focus === 'bulletin-board'
      && this.tension >= NOTICEBOARD_TENSION_THRESHOLD
      && this.canSchedule('focusTrap')
    ) {
      this.boardTrapPending = false;
      this.tryArmFocusTrap('bulletin-board');
      if (this.armedTrap) return;
    }

    if (this.activeSeconds > 0 || this.globalCooldown > 0) return;

    this.rollTimer -= deltaSeconds;
    if (this.rollTimer > 0) return;
    this.rollTimer = EVENT_ROLL_INTERVAL;

    this.tryAmbientEvent();
  }

  private tickCooldowns(deltaSeconds: number): void {
    this.activeSeconds = Math.max(0, this.activeSeconds - deltaSeconds);
    this.globalCooldown = Math.max(0, this.globalCooldown - deltaSeconds);
    for (const [id, remaining] of this.cooldowns) {
      const next = remaining - deltaSeconds;
      if (next <= 0) this.cooldowns.delete(id);
      else this.cooldowns.set(id, next);
    }
  }

  private updateTension(deltaSeconds: number): void {
    const growthRate = this.focus === 'world' ? 0.003 : 0.025;
    this.tension = Math.min(1, this.tension + growthRate * deltaSeconds);
  }

  private canSchedule(id: HorrorEventId): boolean {
    return this.activeSeconds <= 0
      && this.globalCooldown <= 0
      && !this.cooldowns.has(id);
  }

  private tryArmFocusTrap(target: Exclude<HorrorFocusTarget, 'world'>): void {
    const chance = Math.min(0.78, FOCUS_TRAP_CHANCE + this.tension * 0.24);
    if (this.random() >= chance) return;

    this.armedTrap = { source: target, remainingSeconds: FOCUS_TRAP_TIMEOUT };
    this.cooldowns.set('focusTrap', FOCUS_TRAP_COOLDOWN);
    this.events.emit<HorrorEventPayload>('horror.focusTrap', {
      phase: 'armed',
      source: target,
      durationSeconds: FOCUS_TRAP_TIMEOUT,
      tension: this.tension,
    });
  }

  private triggerFocusTrap(): void {
    const trap = this.armedTrap;
    if (!trap) return;

    this.armedTrap = null;
    this.activeSeconds = FOCUS_TRAP_DURATION;
    this.globalCooldown = this.nextGlobalCooldown();
    this.events.emit<HorrorEventPayload>('horror.focusTrap', {
      phase: 'triggered',
      source: trap.source,
      durationSeconds: FOCUS_TRAP_DURATION,
      tension: this.tension,
    });
  }

  private tryAmbientEvent(): void {
    const available = AMBIENT_EVENTS.filter((definition) => !this.cooldowns.has(definition.id));
    if (available.length === 0) return;

    const definition = available[Math.floor(this.random() * available.length)];
    if (!definition || this.random() >= definition.chance) return;

    const variantIndex = Math.floor(this.random() * definition.variants.length);
    const variant = definition.variants[variantIndex];
    this.cooldowns.set(definition.id, definition.cooldownSeconds);
    this.activeSeconds = definition.durationSeconds;
    this.globalCooldown = this.nextGlobalCooldown();
    this.tension = Math.min(1, this.tension + 0.12);
    this.events.emit<HorrorEventPayload>(`horror.${definition.id}`, {
      durationSeconds: definition.durationSeconds,
      variant,
    });
  }

  private nextGlobalCooldown(): number {
    return GLOBAL_COOLDOWN_MIN
      + this.random() * (GLOBAL_COOLDOWN_MAX - GLOBAL_COOLDOWN_MIN);
  }
}
