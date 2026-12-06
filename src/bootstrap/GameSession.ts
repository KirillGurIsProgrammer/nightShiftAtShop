import { nextTick } from 'vue';
import { Application } from 'pixi.js';
import { AssetManager } from '../rendering/AssetManager';
import { EventBus } from '../core/EventBus';
import { GameLoop } from '../core/GameLoop';
import { GameState } from '../core/GameState';
import { Game } from '../core/Game';
import { GasStationScene } from '../scenes/GasStationScene';
import { detectBrowserCapabilities } from '../platform/BrowserAdapter';
import { FocusController } from '../core/FocusController';
import { GameUIState } from '../ui/MenuState';
import { HorrorAudio } from '../audio/HorrorAudio';
import type { HorrorEventPayload } from '../systems/events/HorrorDirector';
import type { AccountClient } from '../api/AccountClient';

export class GameSession {
  private launched = false;

  constructor(
    private readonly app: Application,
    private readonly events: EventBus,
    private readonly state: GameState,
    private readonly ui: GameUIState,
    private readonly account: AccountClient,
  ) {}

  async launch(continueSave: boolean): Promise<void> {
    if (this.launched) return;
    this.launched = true;

    const root = document.querySelector<HTMLDivElement>('#game-root');
    const canvasContainer = document.querySelector<HTMLDivElement>('#canvas-host');
    if (!root || !canvasContainer) {
      this.ui.fatalError = 'Не найден контейнер игровой сцены.';
      this.launched = false;
      return;
    }

    try {
      await new AssetManager().preload();
      const capabilities = detectBrowserCapabilities();
      if (!capabilities.webgl) {
        this.ui.fatalError = 'Включите аппаратное ускорение и перезапустите игру.';
        this.launched = false;
        return;
      }

      await this.app.init({
        width: 960,
        height: 540,
        background: '#10151d',
        antialias: true,
        preference: 'webgl',
      });

      canvasContainer.appendChild(this.app.canvas);
      this.app.canvas.setAttribute('aria-label', 'Ночная заправка');

      const scene = new GasStationScene(this.app, this.events);
      const game = new Game(this.state, this.events, this.ui, this.account);
      const horrorAudio = new HorrorAudio();
      if (continueSave) await game.load();

      this.ui.screen = 'game';
      this.ui.paused = false;
      this.ui.mainMenu.open = false;
      await nextTick();

      root.dataset.focus = 'world';
      root.classList.remove('computer-focused', 'focus-transitioning');
      this.ui.noticeboardOpen = false;
      game.closeComputer();
      let hudCorruptionTimeout: number | undefined;

      this.events.on<HorrorEventPayload>('horror.hudCorrupt', (payload) => {
        this.ui.horrorHudCorruption.active = true;
        this.ui.horrorHudCorruption.activity = payload.variant === 'clock' ? 'СИГНАЛ ПРЕРВАН' : 'КТО-ТО У ОКНА';
        this.ui.horrorHudCorruption.time = payload.variant === 'clock' ? '03:33' : '';
        if (hudCorruptionTimeout !== undefined) window.clearTimeout(hudCorruptionTimeout);
        hudCorruptionTimeout = window.setTimeout(() => {
          this.ui.horrorHudCorruption.active = false;
          this.ui.horrorHudCorruption.activity = '';
          this.ui.horrorHudCorruption.time = '';
          hudCorruptionTimeout = undefined;
        }, Math.max(1000, payload.durationSeconds * 1000));
      });

      this.events.on<HorrorEventPayload>('horror.focusTrap', (payload) => {
        if (payload.phase === 'armed' && payload.source === 'bulletin-board') {
          this.ui.horrorNoticeboardCorrupted = true;
        } else if (payload.phase === 'triggered' && payload.source === 'computer') {
          scene.startFocusTrapScare();
          horrorAudio.playStinger(this.ui.settings.sfxVolume / 100);
        } else if (payload.phase === 'triggered' && payload.source === 'bulletin-board') {
          this.ui.horrorNoticeboardCorrupted = false;
          horrorAudio.playWindowThud(this.ui.settings.sfxVolume / 100);
        } else if (payload.phase === 'expired' && payload.source === 'bulletin-board') {
          this.ui.horrorNoticeboardCorrupted = false;
        }
      });

      const focusController = new FocusController(root, (mode) => {
        game.setFocusTarget(mode);
        this.ui.noticeboardOpen = mode === 'bulletin-board';
        this.ui.computerFocused = mode === 'computer';
        root.classList.toggle('computer-focused', mode === 'computer');
        if (mode === 'bulletin-board') {
          game.closeComputer();
          this.state.setActivity('Изучение инструкций');
        } else if (mode === 'computer') {
          this.state.setActivity('Работа за компьютером');
          game.openComputer();
        } else {
          game.closeComputer();
          this.state.setActivity('В основной игровой сцене');
        }
      });

      this.events.on<{ mode: 'computer' | 'noticeboard' | 'bulletin-board' | 'visitor' | 'outside' }>('attention.mode', ({ mode }) => {
        if (mode === 'computer' || mode === 'noticeboard' || mode === 'bulletin-board') {
          void horrorAudio.unlock().catch((error: unknown) => {
            console.warn('Не удалось включить звук хоррора.', error);
          });
        }
        if (mode === 'noticeboard' || mode === 'bulletin-board') void focusController.focus('bulletin-board');
        else if (mode === 'computer') void focusController.focus('computer');
        else void focusController.focus('world');
      });

      this.events.on<{ text: string; visible: boolean }>('ui.tooltip', ({ text, visible }) => {
        this.ui.tooltip = text;
        this.ui.tooltipVisible = visible;
      });

      this.events.on<{ event: { name: string } }>('game.event', ({ event }) => {
        this.ui.tooltip = event.name;
        this.ui.tooltipVisible = true;
        window.setTimeout(() => { this.ui.tooltipVisible = false; }, 2200);
      });

      let autoSaveElapsed = 0;
      let visitorArrivalElapsed = 0;
      let visitorArrivalPending = true;
      this.events.on<{ nextVisitor: boolean }>('visitor.departed', ({ nextVisitor }) => {
        scene.setVisitorVisible(false);
        visitorArrivalElapsed = 0;
        visitorArrivalPending = nextVisitor;
      });
      this.events.on('visitor.arrived', () => {
        scene.setVisitorVisible(false);
        visitorArrivalElapsed = 0;
        visitorArrivalPending = true;
      });

      const loop = new GameLoop((deltaSeconds) => {
        this.state.advanceTime(deltaSeconds);
        scene.update(deltaSeconds);
        game.update(deltaSeconds);
        if (visitorArrivalPending) {
          visitorArrivalElapsed += deltaSeconds;
          if (visitorArrivalElapsed >= 8) {
            scene.setVisitorVisible(true);
            game.startVisitTimer();
            visitorArrivalPending = false;
          }
        }
        const hours = Math.floor(this.state.shift.shiftMinutes / 60) % 24;
        const minutes = Math.floor(this.state.shift.shiftMinutes % 60);
        this.ui.hud.night = this.state.shift.night;
        this.ui.hud.money = this.state.shift.money;
        this.ui.hud.time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
        this.ui.hud.activity = this.state.shift.activeActivity;
        autoSaveElapsed += deltaSeconds;
        if (autoSaveElapsed >= 30) {
          autoSaveElapsed = 0;
          void game.save();
        }
      });

      this.ui.onTogglePause = () => {
        this.ui.paused = !this.ui.paused;
        if (this.ui.paused) loop.pause();
        else loop.resume();
      };

      window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.repeat || this.ui.screen !== 'game') return;
        event.preventDefault();
        if (this.ui.paused) {
          this.ui.onTogglePause();
          return;
        }
        if (this.ui.computerOpen || focusController.state.target !== 'world') {
          game.closeComputer();
          void focusController.returnToWorld();
          return;
        }
        this.ui.onTogglePause();
      });
      loop.start();

      this.events.on<{ npcId: string }>('visitor.interact', () => {
        if (focusController.state.target === 'world') game.startDialogue();
      });
    } catch (error) {
      console.error(error);
      this.ui.fatalError = 'Браузер не смог инициализировать графику.';
      this.launched = false;
    }
  }
}
