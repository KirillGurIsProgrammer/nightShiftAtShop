import { createApp, reactive, nextTick } from 'vue';
import './style.css';
import { Application } from 'pixi.js';
import { AssetManager } from './rendering/AssetManager';
import { EventBus } from './core/EventBus';
import { GameLoop } from './core/GameLoop';
import { GameState } from './core/GameState';
import { Game } from './core/Game';
import { GasStationScene } from './scenes/GasStationScene';
import { detectBrowserCapabilities } from './platform/BrowserAdapter';
import { FocusController } from './core/FocusController';
import { SaveManager } from './persistence/SaveManager';
import App from './ui/App.vue';
import { createGameUIState } from './ui/MenuState';
import { AudioManager } from './audio/AudioManager';
import { AudioDirector } from './audio/AudioDirector';

const ui = reactive(createGameUIState());
const audio = new AudioManager();
createApp(App, { ui }).mount('#mount');

const app = new Application();
const events = new EventBus();
const state = new GameState();
const saves = new SaveManager();
let launched = false;

const SETTINGS_KEY = 'night-shift-settings';

function loadSettings(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<typeof ui.settings>;
    ui.settings = { ...ui.settings, ...saved };
  } catch {
    // Используются настройки по умолчанию.
  }
  // Применяем к аудио в любом случае: и сохранённые, и дефолтные значения.
  audio.setMusicVolume(ui.settings.musicVolume);
  audio.setSFXVolume(ui.settings.sfxVolume);
  audio.setAmbientVolume(ui.settings.ambientVolume);
}

function persistSettings(): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(ui.settings));
}

async function prepareMenu(): Promise<void> {
  loadSettings();
  try {
    const save = await saves.loadSave();
    ui.mainMenu.hasSave = Boolean(save);
    ui.mainMenu.saveNight = save?.night ?? 1;
  } catch {
    ui.mainMenu.hasSave = false;
  }

  ui.onSettingsChange = (key, value) => {
    switch (key) {
      case 'musicVolume':
        ui.settings.musicVolume = Number(value);
        audio.setMusicVolume(ui.settings.musicVolume);
        break;
      case 'sfxVolume':
        ui.settings.sfxVolume = Number(value);
        audio.setSFXVolume(ui.settings.sfxVolume);
        break;
      case 'ambientVolume':
        ui.settings.ambientVolume = Number(value);
        audio.setAmbientVolume(ui.settings.ambientVolume);
        break;
      case 'fullscreen':
        ui.settings.fullscreen = Boolean(value);
        if (ui.settings.fullscreen) {
          if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => undefined);
        } else if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        }
        break;
    }
    persistSettings();
  };

  ui.onAction = (action) => {
    // Меню не живёт в EventBus, поэтому клик по кнопке играем здесь.
    audio.sfxPlay('button-click');

    if (action === 'start-infinite') {
      if (ui.mainMenu.hasSave) ui.mainMenu.panel = 'save-confirm';
      else void launchGame(false);
    } else if (action === 'continue-save') {
      void launchGame(true);
    } else if (action === 'new-game-confirm') {
      void launchesNewGame();
    } else if (action === 'open-settings') {
      ui.mainMenu.panel = 'settings';
    } else if (action === 'menu-back') {
      ui.mainMenu.panel = 'main';
    } else if (action === 'exit-game') {
      const platform = (window as Window & { nightShiftPlatform?: { exit?: () => void } }).nightShiftPlatform;
      if (platform?.exit) platform.exit();
      else window.close();
    }
  };
}

async function launchesNewGame(): Promise<void> {
  await saves.deleteSave();
  await launchGame(false);
}

async function launchGame(continueSave: boolean): Promise<void> {
  if (launched) return;
  launched = true;

  const root = document.querySelector<HTMLDivElement>('#game-root');
  const canvasContainer = document.querySelector<HTMLDivElement>('#canvas-host');
  if (!root || !canvasContainer) {
    ui.fatalError = 'Не найден контейнер игровой сцены.';
    launched = false;
    return;
  }

  try {
    await new AssetManager().preload();
    const capabilities = detectBrowserCapabilities();
    if (!capabilities.webgl) {
      ui.fatalError = 'Включите аппаратное ускорение и перезапустите игру.';
      launched = false;
      return;
    }

    await app.init({
      width: 960,
      height: 540,
      background: '#10151d',
      antialias: true,
      preference: 'webgl',
    });

    canvasContainer.appendChild(app.canvas);
    app.canvas.setAttribute('aria-label', 'Ночная заправка');

    const scene = new GasStationScene(app, events);
    const game = new Game(state, events, ui);
    if (continueSave) await game.load();

    ui.screen = 'game';
    ui.mainMenu.open = false;
    await nextTick();

    // Весь игровой звук живёт в AudioDirector: подписки на события, эмбиент, гром.
    const audioDirector = new AudioDirector(audio, events);
    audioDirector.startNight();

    // Game в конструкторе заменяет ui.onAction своим обработчиком.
    // Оборачиваем его, чтобы каждое нажатие в компьютере и диалогах озвучивалось.
    const gameOnAction = ui.onAction;
    ui.onAction = (action, payload) => {
      audioDirector.onUiAction(action, payload);
      gameOnAction(action, payload);
    };

    root.dataset.focus = 'world';
    root.classList.remove('computer-focused', 'focus-transitioning');
    ui.noticeboardOpen = false;
    game.closeComputer();

    const focusController = new FocusController(root, (mode) => {
      ui.noticeboardOpen = mode === 'bulletin-board';
      ui.computerFocused = mode === 'computer';
      root.classList.toggle('computer-focused', mode === 'computer');
      if (mode === 'bulletin-board') {
        game.closeComputer();
        state.setActivity('Изучение инструкций');
      } else if (mode === 'computer') {
        state.setActivity('Работа за компьютером');
        game.openComputer();
      } else {
        game.closeComputer();
        state.setActivity('В основной игровой сцене');
      }
    });

    events.on<{ mode: 'computer' | 'noticeboard' | 'bulletin-board' | 'visitor' | 'outside' }>('attention.mode', ({ mode }) => {
      if (mode === 'noticeboard' || mode === 'bulletin-board') void focusController.focus('bulletin-board');
      else if (mode === 'computer') void focusController.focus('computer');
      else void focusController.focus('world');
    });

    events.on<{ text: string; visible: boolean }>('ui.tooltip', ({ text, visible }) => {
      ui.tooltip = text;
      ui.tooltipVisible = visible;
    });

    events.on<{ event: { name: string } }>('game.event', ({ event }) => {
      ui.tooltip = event.name;
      ui.tooltipVisible = true;
      window.setTimeout(() => { ui.tooltipVisible = false; }, 2200);
    });

    let autoSaveElapsed = 0;
    let visitorArrivalElapsed = 0;
    let visitorArrivalPending = true;
    events.on<{ nextVisitor: boolean }>('visitor.departed', ({ nextVisitor }) => {
      scene.setVisitorVisible(false);
      visitorArrivalElapsed = 0;
      visitorArrivalPending = nextVisitor;
    });

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        game.closeComputer();
        void focusController.returnToWorld();
      }
    });

    const loop = new GameLoop((deltaSeconds) => {
      state.advanceTime(deltaSeconds);
      scene.update(deltaSeconds);
      game.update(deltaSeconds);
      if (visitorArrivalPending) {
        visitorArrivalElapsed += deltaSeconds;
        if (visitorArrivalElapsed >= 8) {
          scene.setVisitorVisible(true);
          visitorArrivalPending = false;
        }
      }
      const hours = Math.floor(state.shift.shiftMinutes / 60) % 24;
      const minutes = Math.floor(state.shift.shiftMinutes % 60);
      ui.hud.night = state.shift.night;
      ui.hud.money = state.shift.money;
      ui.hud.time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      ui.hud.activity = state.shift.activeActivity;
      autoSaveElapsed += deltaSeconds;
      if (autoSaveElapsed >= 30) {
        autoSaveElapsed = 0;
        void game.save();
      }
    });
    loop.start();

    events.on<{ npcId: string }>('visitor.interact', () => {
      if (focusController.state.target === 'world') game.startDialogue();
    });
  } catch (error) {
    console.error(error);
    ui.fatalError = 'Браузер не смог инициализировать графику.';
    launched = false;
  }
}

void prepareMenu();

// Браузер блокирует звук до первого действия пользователя,
// поэтому музыку меню запускаем по первому клику.
document.addEventListener('pointerdown', () => {
  audio.startMusic('menu-theme');
}, { once: true });