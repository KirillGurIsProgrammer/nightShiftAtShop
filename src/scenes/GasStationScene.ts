import { Application, Container, FillGradient, Graphics, Rectangle } from 'pixi.js';
import type { EventBus } from '../core/EventBus';
import type { HorrorEventPayload } from '../systems/events/HorrorDirector';

interface FlickerBeat {
  brightness: number;
  durationSeconds: number;
}

const LIGHT_FLICKER: readonly FlickerBeat[] = [
  { brightness: 0.18, durationSeconds: 0.08 },
  { brightness: 0.92, durationSeconds: 0.13 },
  { brightness: 0.08, durationSeconds: 0.06 },
  { brightness: 0.74, durationSeconds: 0.11 },
  { brightness: 0.03, durationSeconds: 0.17 },
  { brightness: 0.86, durationSeconds: 0.09 },
  { brightness: 0.42, durationSeconds: 0.2 },
  { brightness: 1, durationSeconds: 0.18 },
];

const BRIEF_BLACKOUT: readonly FlickerBeat[] = [
  { brightness: 0.04, durationSeconds: 0.12 },
  { brightness: 0.01, durationSeconds: 0.2 },
  { brightness: 0.12, durationSeconds: 0.07 },
  { brightness: 0, durationSeconds: 0.24 },
  { brightness: 0.06, durationSeconds: 0.16 },
  { brightness: 0.82, durationSeconds: 0.08 },
  { brightness: 0.38, durationSeconds: 0.15 },
  { brightness: 1, durationSeconds: 0.2 },
];

export class GasStationScene {
  readonly container = new Container();
  private readonly rain = new Container();
  private readonly fog = new Container();
  private readonly visitor = new Container();
  private readonly windowContents = new Container();
  private readonly windowSashes = new Container();
  private readonly lightningFlash = new Graphics();
  private readonly roomDarkness = new Graphics();
  private readonly powerDip = new Graphics();
  private readonly lighting = new Container();
  private readonly lampGlow = new Graphics();
  private readonly lampCone = new Graphics();
  private readonly monitorGlow = new Graphics();
  private readonly vignette = new Graphics();
  private windowMask!: Graphics;
  private leftWindowSash: Container | null = null;
  private rightWindowSash: Container | null = null;
  private windowOpenProgress = 0;
  private windowOpenTarget = 0;
  private windowState: 'open' | 'closed' = 'closed';
  private visitorPresent = false;
  private visitorScareRemaining = 0;
  private atmosphereTime = 0;
  private lightningTimer = 24 + Math.random() * 32;
  private lightningRemaining = 0;
  private flickerBeats: readonly FlickerBeat[] | null = null;
  private flickerDuration = 0;
  private flickerElapsed = 0;
  private flickerBeatIndex = -1;
  private flickerBeatTimer = 0;
  private lightIntensity = 1;
  private noticeboard!: Graphics;
  private monitor!: Graphics;

  constructor(private readonly app: Application, private readonly events: EventBus) {
    this.buildRoom();
    this.buildWindowBackground();
    this.buildVisitor();
    this.buildWindowForeground();
    this.buildNoticeboard();
    this.buildComputer();
    this.buildCounter();
    this.buildAtmosphere();
    this.app.stage.addChild(this.container);
    this.events.on<HorrorEventPayload>('horror.flickerLights', (payload) => this.startLightFlicker(payload));
  }

  update(deltaSeconds: number): void {
    this.updateAtmosphere(deltaSeconds);
    this.updateWeather(deltaSeconds);
    this.updateLightFlicker(deltaSeconds);
    this.updateVisitorScare(deltaSeconds);

    // NPC position is deliberately not modified here. Only the rain and optional
    // child-local visual details may animate; the character stays at its world-space stand point.
    for (const child of this.rain.children) {
      child.y += 95 * deltaSeconds;
      child.x -= 10 * deltaSeconds;
      if (child.y > 295) {
        child.y = -15;
        child.x = 0;
      }
    }

    if (this.windowOpenProgress !== this.windowOpenTarget) {
      const direction = Math.sign(this.windowOpenTarget - this.windowOpenProgress);
      this.windowOpenProgress = Math.min(
        1,
        Math.max(0, this.windowOpenProgress + direction * deltaSeconds * 1.8),
      );
      this.updateWindowSashes();
      this.rain.alpha = 1 - this.windowOpenProgress * 0.85;

      const fullyOpen = this.windowOpenProgress === 1;
      const fullyClosed = this.windowOpenProgress === 0;
      if (fullyOpen && this.windowState !== 'open') {
        this.windowState = 'open';
        this.events.emit('window.opened', {});
      } else if (fullyClosed && this.windowState !== 'closed') {
        this.windowState = 'closed';
        this.events.emit('window.closed', {});
      }
    }
  }

  setObservationMode(active: boolean): void {
    this.visitor.alpha = active ? 1 : 0.9;
  }

  setVisitorVisible(visible: boolean): void {
    this.visitorPresent = visible;
    if (this.visitorScareRemaining <= 0) this.visitor.visible = visible;
    this.setWindowOpen(visible);
  }

  startFocusTrapScare(): void {
    this.visitorScareRemaining = 1.5;
    this.visitor.visible = true;
    this.visitor.position.set(480, 240);
    this.visitor.scale.set(1.12);
    this.setWindowOpen(false);
  }

  setWindowOpen(open: boolean): void {
    if (open === (this.windowOpenTarget === 1)) return;
    this.windowOpenTarget = open ? 1 : 0;
    this.events.emit(open ? 'window.opening' : 'window.closing', {});
  }

  private updateVisitorScare(deltaSeconds: number): void {
    if (this.visitorScareRemaining <= 0) return;

    this.visitorScareRemaining = Math.max(0, this.visitorScareRemaining - deltaSeconds);
    if (this.visitorScareRemaining > 0) return;

    this.visitor.position.set(480, 240);
    this.visitor.scale.set(0.72);
    this.visitor.visible = this.visitorPresent;
    this.setWindowOpen(this.visitorPresent);
  }

  private buildRoom(): void {
    const wall = new Graphics().rect(0, 0, 960, 540).fill(0x111516);
    wall.rect(0, 62, 960, 265).fill(0x202522);
    wall.rect(0, 327, 960, 213).fill(0x29221c);
    wall.rect(0, 62, 960, 4).fill(0x313530);
    wall.rect(0, 322, 960, 6).fill(0x28251f);
    wall.moveTo(286, 62).lineTo(286, 327).stroke({ width: 1, color: 0x30332e, alpha: 0.32 });
    wall.moveTo(670, 62).lineTo(670, 327).stroke({ width: 1, color: 0x30332e, alpha: 0.32 });
    this.container.addChild(wall);

    const ceilingLamp = new Graphics()
      .circle(480, 55, 66).fill({ color: 0xd2bd79, alpha: 0.035 })
      .rect(438, 24, 84, 12).fill(0x393a32)
      .circle(480, 43, 6).fill(0xc8b77d);
    this.container.addChild(ceilingLamp);

    const wallDetails = new Graphics()
      .circle(690, 34, 15).fill(0x171b18).stroke({ width: 2, color: 0x4a4b40, alpha: 0.8 })
      .circle(690, 34, 2).fill(0x8c8a6c)
      .moveTo(690, 34).lineTo(690, 25).stroke({ width: 1, color: 0x8c8a6c })
      .moveTo(690, 34).lineTo(697, 37).stroke({ width: 1, color: 0x8c8a6c })
      .moveTo(646, 62).lineTo(646, 312).lineTo(653, 312).stroke({ width: 3, color: 0x363a34, alpha: 0.62 })
      .rect(654, 298, 13, 20).fill(0x292d28).stroke({ width: 1, color: 0x4b5048 });
    this.container.addChild(wallDetails);
  }

  private buildWindowBackground(): void {
    const outside = new Graphics()
      .rect(342, 82, 276, 186).fill(0x0c181d)
      .rect(342, 195, 276, 73).fill(0x111b1e)
      .circle(574, 112, 23).fill({ color: 0xc3b987, alpha: 0.035 })
      .circle(574, 112, 12).fill({ color: 0xb9b58e, alpha: 0.58 })
      .circle(578, 108, 11).fill({ color: 0x0e1a1e, alpha: 0.88 });

    const stars = [
      [365, 108], [391, 133], [423, 101], [449, 122], [507, 105],
      [533, 139], [596, 132], [384, 166], [550, 93], [404, 116],
    ] as const;
    for (const [x, y] of stars) {
      outside.circle(x, y, 1).fill({ color: 0xaab5a8, alpha: 0.42 });
    }

    outside
      .moveTo(342, 211).lineTo(388, 181).lineTo(425, 205).lineTo(466, 173)
      .lineTo(507, 211).lineTo(550, 188).lineTo(618, 218).lineTo(618, 268)
      .lineTo(342, 268).closePath().fill(0x172123)
      .moveTo(342, 224).lineTo(383, 208).lineTo(423, 227).lineTo(465, 204)
      .lineTo(504, 226).lineTo(552, 210).lineTo(618, 236).lineTo(618, 268)
      .lineTo(342, 268).closePath().fill(0x11191b)
      .moveTo(466, 218).lineTo(445, 268).lineTo(521, 268).lineTo(493, 218)
      .closePath().fill({ color: 0x20282a, alpha: 0.72 })
      .rect(342, 246, 276, 22).fill({ color: 0x090f11, alpha: 0.22 });

    const distantLights = new Graphics()
      .circle(369, 229, 2).fill({ color: 0xd0aa6c, alpha: 0.68 })
      .circle(579, 234, 2).fill({ color: 0xd0aa6c, alpha: 0.58 })
      .rect(370, 229, 1, 15).fill({ color: 0x51574e, alpha: 0.7 })
      .rect(579, 234, 1, 11).fill({ color: 0x51574e, alpha: 0.7 });

    const fogBank = new Graphics()
      .ellipse(480, 226, 150, 25)
      .fill(new FillGradient({
        type: 'radial',
        center: { x: 0.5, y: 0.5 },
        innerRadius: 0,
        outerCenter: { x: 0.5, y: 0.5 },
        outerRadius: 0.5,
        colorStops: [
          { offset: 0, color: '#91a59d24' },
          { offset: 1, color: '#91a59d00' },
        ],
        textureSpace: 'local',
      }));
    this.fog.addChild(fogBank);

    this.lightningFlash
      .rect(342, 82, 276, 186).fill({ color: 0xb9d1da, alpha: 0.42 })
      .moveTo(535, 83).lineTo(523, 123).lineTo(535, 127).lineTo(518, 159)
      .stroke({ width: 2, color: 0xe2e7dc, alpha: 0.85 });
    this.lightningFlash.alpha = 0;

    this.windowContents.addChild(outside, distantLights, this.lightningFlash, this.fog);
    const mask = new Graphics().rect(342, 82, 276, 186).fill(0xffffff);
    mask.eventMode = 'none';
    this.windowMask = mask;
    this.container.addChild(mask);
    this.windowContents.mask = mask;
    this.container.addChild(this.windowContents);
  }

  private buildNoticeboard(): void {
    this.noticeboard = new Graphics()
      .rect(38, 112, 220, 205)
      .fill(0x4c483b)
      .stroke({ width: 8, color: 0x1b1b17 });
    this.noticeboard.rect(53, 128, 190, 174).fill(0x756d55);

    const papers = [
      { x: 66, y: 142, w: 72, h: 58, c: 0xd1ccb0 },
      { x: 150, y: 137, w: 76, h: 68, c: 0xbac2ad },
      { x: 70, y: 216, w: 68, h: 70, c: 0xc9bda0 },
      { x: 151, y: 223, w: 78, h: 58, c: 0xd6d0b5 },
    ] as const;
    papers.forEach((paper, index) => {
      this.noticeboard.rect(paper.x, paper.y, paper.w, paper.h).fill(paper.c);
      this.noticeboard.circle(paper.x + 9, paper.y + 8, 3).fill(index % 2 ? 0x6f5f43 : 0x7f2f2f);
      for (let line = 0; line < 3; line += 1) {
        this.noticeboard.rect(paper.x + 18, paper.y + 22 + line * 9, paper.w - 30 - line * 5, 2).fill(0x77745f);
      }
    });

    this.noticeboard.eventMode = 'static';
    this.noticeboard.cursor = 'pointer';
    this.noticeboard.on('pointerover', () => this.events.emit('ui.tooltip', { text: 'Доска объявлений', visible: true }));
    this.noticeboard.on('pointerout', () => this.events.emit('ui.tooltip', { text: '', visible: false }));
    this.noticeboard.on('pointertap', () => this.events.emit('attention.mode', { mode: 'noticeboard' }));
    this.container.addChild(this.noticeboard);
  }

  private buildVisitor(): void {
    const STANDING_POINT = { x: 480, groundY: 330 };
    const VISITOR_SCALE = 0.72;
    const SPRITE_BOTTOM_OFFSET = 125;

    // The visitor container's position represents the bottom-center world-space anchor.
    // All visual parts remain local to this container; scaling never changes the anchor.
    this.visitor.position.set(STANDING_POINT.x, STANDING_POINT.groundY - SPRITE_BOTTOM_OFFSET * VISITOR_SCALE);
    this.visitor.scale.set(VISITOR_SCALE);

    const head = new Graphics().ellipse(0, -58, 43, 54).fill(0xb7a48e).stroke({ width: 4, color: 0x2a2a26 });
    head.ellipse(-13, -64, 5, 3).fill(0x3b4140);
    head.ellipse(13, -64, 5, 3).fill(0x3b4140);
    head.rect(-12, -39, 24, 3).fill(0x694f43);
    head.rect(-48, -93, 96, 20).fill(0x4b4f4b);
    head.rect(-44, -105, 88, 21).fill(0x5e625d);
    this.visitor.addChild(head);

    const body = new Graphics()
      .rect(-74, -5, 148, 130).fill(0x4b5552).stroke({ width: 5, color: 0x242827 });
    body.rect(-58, 12, 116, 12).fill(0x68716b);
    body.rect(-52, 54, 104, 9).fill(0x303936);
    body.rect(-16, 8, 32, 56).fill(0x7b6a59);
    body.circle(-55, 84, 18).fill(0x9a8a78);
    body.circle(55, 84, 18).fill(0x9a8a78);
    this.visitor.addChild(body);

    this.visitor.eventMode = 'static';
    this.visitor.hitArea = new Rectangle(-74, -105, 148, 230);
    this.visitor.cursor = 'pointer';
    this.visitor.on('pointerover', () => {
      this.visitor.alpha = 1;
      this.events.emit('ui.tooltip', { text: 'Поговорить с посетителем', visible: true });
    });
    this.visitor.on('pointerout', () => {
      this.visitor.alpha = 0.9;
      this.events.emit('ui.tooltip', { text: '', visible: false });
    });
    this.visitor.on('pointertap', () => this.events.emit('visitor.interact', { npcId: 'active' }));
    this.windowContents.addChild(this.visitor);
    this.visitor.visible = false;
  }

  private buildWindowForeground(): void {
    for (let i = 0; i < 36; i += 1) {
      const x = 346 + ((i * 53) % 268);
      const y = 84 + ((i * 37) % 180);
      const drop = new Graphics()
        .moveTo(x, y)
        .lineTo(x - 3, y + 8)
        .stroke({ width: 1, color: 0x91a5a3, alpha: 0.13 });
      this.rain.addChild(drop);
    }
    this.windowContents.addChild(this.rain);

    const leftSash = new Container();
    leftSash.addChild(
      new Graphics()
        .rect(342, 174, 138, 94).fill({ color: 0x18272a, alpha: 0.62 })
        .rect(342, 174, 138, 94).stroke({ width: 3, color: 0x71817a, alpha: 0.42 })
        .moveTo(354, 185).lineTo(354, 256).stroke({ width: 1, color: 0x9aaba1, alpha: 0.2 })
        .rect(460, 212, 5, 18).fill({ color: 0x90978a, alpha: 0.56 }),
    );
    const rightSash = new Container();
    rightSash.addChild(
      new Graphics()
        .rect(480, 174, 138, 94).fill({ color: 0x18272a, alpha: 0.62 })
        .rect(480, 174, 138, 94).stroke({ width: 3, color: 0x71817a, alpha: 0.42 })
        .moveTo(606, 185).lineTo(606, 256).stroke({ width: 1, color: 0x9aaba1, alpha: 0.2 })
        .rect(493, 212, 5, 18).fill({ color: 0x90978a, alpha: 0.56 }),
    );
    this.windowSashes.addChild(leftSash, rightSash);
    this.leftWindowSash = leftSash;
    this.rightWindowSash = rightSash;
    this.windowSashes.mask = this.windowMask;
    this.container.addChild(this.windowSashes);

    const frame = new Graphics()
      .rect(330, 70, 300, 210).fill({ color: 0x141917, alpha: 0.16 })
      .rect(330, 70, 300, 210).stroke({ width: 10, color: 0x292e2b })
      .rect(342, 82, 276, 186).stroke({ width: 2, color: 0x52605a, alpha: 0.58 })
      .rect(476, 82, 5, 186).fill({ color: 0x343a36, alpha: 0.86 })
      .rect(342, 267, 276, 5).fill({ color: 0x333a35, alpha: 0.88 });
    this.container.addChild(frame);
  }

  private updateWindowSashes(): void {
    const travel = 138 * this.windowOpenProgress;
    if (!this.leftWindowSash || !this.rightWindowSash) return;
    this.leftWindowSash.x = -travel;
    this.rightWindowSash.x = travel;
  }

  private buildComputer(): void {
    this.monitor = new Graphics()
      .rect(718, 145, 210, 145).fill(0x77796f).stroke({ width: 8, color: 0x171916 });
    this.monitor.rect(733, 160, 180, 112).fill(0x091411).stroke({ width: 3, color: 0x26352f });
    this.monitor.rect(806, 290, 34, 14).fill(0x34372f);
    this.monitor.rect(766, 304, 114, 26).fill(0x252923).stroke({ width: 5, color: 0x151712 });
    this.monitor.circle(902, 258, 4).fill(0x91b980);

    this.monitor.eventMode = 'static';
    this.monitor.cursor = 'pointer';
    this.monitor.on('pointerover', () => this.events.emit('ui.tooltip', { text: 'Компьютер оператора', visible: true }));
    this.monitor.on('pointerout', () => this.events.emit('ui.tooltip', { text: '', visible: false }));
    this.monitor.on('pointertap', () => this.events.emit('attention.mode', { mode: 'computer' }));
    this.container.addChild(this.monitor);
  }

  private buildCounter(): void {
    const counter = new Graphics()
      .rect(42, 350, 876, 190).fill(0x403329).stroke({ width: 8, color: 0x1b1713 });
    counter.rect(42, 350, 876, 24).fill(0x574735);
    counter.rect(268, 374, 424, 166).fill(0x302720).stroke({ width: 4, color: 0x1b1713 });
    counter.rect(72, 383, 128, 2).fill({ color: 0x8a7559, alpha: 0.16 });
    counter.rect(710, 386, 168, 2).fill({ color: 0x8a7559, alpha: 0.14 });
    counter.rect(78, 340, 70, 7).fill(0x242623);
    counter.rect(81, 336, 64, 5).fill(0x686657);
    counter.rect(84, 332, 58, 4).fill({ color: 0xb9b49a, alpha: 0.72 });
    counter.rect(764, 337, 32, 12).fill(0x292c28).stroke({ width: 2, color: 0x55564b });
    counter.ellipse(780, 336, 14, 4).fill(0x646353);
    counter.rect(773, 330, 14, 4).fill({ color: 0xb6b295, alpha: 0.45 });
    counter.moveTo(776, 329).lineTo(776, 320).stroke({ width: 1, color: 0xaaa88d, alpha: 0.16 });
    counter.moveTo(784, 329).lineTo(784, 321).stroke({ width: 1, color: 0xaaa88d, alpha: 0.13 });
    this.container.addChild(counter);

    const glassDivider = new Graphics()
      .rect(330, 286, 300, 64).fill({ color: 0x7f9d9a, alpha: 0.055 }).stroke({ width: 4, color: 0x171e1c });
    this.container.addChild(glassDivider);
  }

  private buildAtmosphere(): void {
    this.roomDarkness
      .rect(0, 0, 960, 540)
      .fill({ color: 0x020405, alpha: 0.13 });
    this.container.addChild(this.roomDarkness);

    this.powerDip
      .rect(0, 0, 960, 540)
      .fill(0x020304);
    this.powerDip.alpha = 0;
    this.container.addChild(this.powerDip);

    this.lampCone
      .moveTo(438, 38).lineTo(522, 38).lineTo(636, 324).lineTo(324, 324).closePath()
      .fill(new FillGradient({
        type: 'radial',
        center: { x: 0.5, y: 0.02 },
        innerRadius: 0,
        outerCenter: { x: 0.5, y: 0.02 },
        outerRadius: 0.7,
        scale: 0.72,
        colorStops: [
          { offset: 0, color: '#cabb8245' },
          { offset: 0.45, color: '#cabb821b' },
          { offset: 1, color: '#cabb8200' },
        ],
        textureSpace: 'local',
      }));
    this.lampCone.alpha = 0.62;

    this.lampGlow
      .ellipse(480, 126, 128, 164)
      .fill(new FillGradient({
        type: 'radial',
        center: { x: 0.5, y: 0.2 },
        innerRadius: 0,
        outerCenter: { x: 0.5, y: 0.2 },
        outerRadius: 0.5,
        colorStops: [
          { offset: 0, color: '#c9b97930' },
          { offset: 1, color: '#c9b97900' },
        ],
        textureSpace: 'local',
      }));

    this.monitorGlow
      .ellipse(823, 220, 156, 120)
      .fill(new FillGradient({
        type: 'radial',
        center: { x: 0.5, y: 0.48 },
        innerRadius: 0,
        outerCenter: { x: 0.5, y: 0.48 },
        outerRadius: 0.5,
        colorStops: [
          { offset: 0, color: '#7ab99a42' },
          { offset: 0.56, color: '#7ab99a16' },
          { offset: 1, color: '#7ab99a00' },
        ],
        textureSpace: 'local',
      }));

    this.lighting.blendMode = 'add';
    this.lighting.addChild(this.lampCone, this.lampGlow, this.monitorGlow);
    this.container.addChild(this.lighting);

    this.vignette
      .rect(0, 0, 960, 540)
      .fill(new FillGradient({
        type: 'radial',
        center: { x: 0.5, y: 0.47 },
        innerRadius: 0.18,
        outerCenter: { x: 0.5, y: 0.47 },
        outerRadius: 0.82,
        colorStops: [
          { offset: 0, color: '#02050700' },
          { offset: 0.56, color: '#02050714' },
          { offset: 1, color: '#02050770' },
        ],
        textureSpace: 'local',
      }));
    this.container.addChild(this.vignette);
  }

  private updateAtmosphere(deltaSeconds: number): void {
    this.atmosphereTime += deltaSeconds;
    const lampPulse = 0.9 + Math.sin(this.atmosphereTime * 2.1) * 0.06;
    const monitorPulse = 0.9 + Math.sin(this.atmosphereTime * 1.4 + 0.8) * 0.1;
    this.lampGlow.alpha = lampPulse * this.lightIntensity;
    this.lampCone.alpha = 0.62 * lampPulse * this.lightIntensity;
    this.monitorGlow.alpha = monitorPulse * this.lightIntensity;
  }

  private updateWeather(deltaSeconds: number): void {
    this.fog.x = Math.sin(this.atmosphereTime * 0.12) * 9;
    this.fog.alpha = 0.55 + Math.sin(this.atmosphereTime * 0.24) * 0.12;

    if (this.lightningRemaining > 0) {
      this.lightningRemaining = Math.max(0, this.lightningRemaining - deltaSeconds);
      this.lightningFlash.alpha = this.lightningRemaining > 0.16 ? 0.8 : 0.36;
      if (this.lightningRemaining === 0) this.lightningFlash.alpha = 0;
      return;
    }

    this.lightningTimer -= deltaSeconds;
    if (this.lightningTimer <= 0) {
      this.lightningRemaining = 0.28;
      this.lightningTimer = 28 + Math.random() * 38;
      this.events.emit('weather.lightning', { distance: Math.random() });
    }
  }

  private startLightFlicker(payload: HorrorEventPayload): void {
    this.flickerBeats = payload.variant === 'brief_blackout' ? BRIEF_BLACKOUT : LIGHT_FLICKER;
    this.flickerDuration = Math.max(0.5, payload.durationSeconds);
    this.flickerElapsed = 0;
    this.flickerBeatIndex = -1;
    this.flickerBeatTimer = 0;
  }

  private updateLightFlicker(deltaSeconds: number): void {
    if (!this.flickerBeats) return;

    this.flickerElapsed += deltaSeconds;
    this.flickerBeatTimer -= deltaSeconds;
    while (this.flickerBeatTimer <= 0 && this.flickerElapsed < this.flickerDuration) {
      this.flickerBeatIndex = (this.flickerBeatIndex + 1) % this.flickerBeats.length;
      const beat = this.flickerBeats[this.flickerBeatIndex];
      if (!beat) break;
      this.lightIntensity = beat.brightness;
      this.flickerBeatTimer += beat.durationSeconds;
    }

    if (this.flickerElapsed >= this.flickerDuration) {
      this.flickerBeats = null;
      this.lightIntensity = 1;
    }
    this.powerDip.alpha = (1 - this.lightIntensity) * 0.62;
  }
}
