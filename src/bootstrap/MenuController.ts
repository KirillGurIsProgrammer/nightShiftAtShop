import { SaveManager } from '../persistence/SaveManager';
import type { GameUIState } from '../ui/MenuState';

const SETTINGS_KEY = 'night-shift-settings';

export class MenuController {
  constructor(
    private readonly ui: GameUIState,
    private readonly saves: SaveManager,
    private readonly launchGame: (continueSave: boolean) => Promise<void>,
  ) {}

  async prepare(): Promise<void> {
    this.loadSettings();
    try {
      const save = await this.saves.loadSave();
      this.ui.mainMenu.hasSave = Boolean(save);
      this.ui.mainMenu.saveNight = save?.night ?? 1;
    } catch {
      this.ui.mainMenu.hasSave = false;
    }

    this.ui.onSettingsChange = (key, value) => {
      if (key === 'fullscreen') {
        this.ui.settings.fullscreen = Boolean(value);
        if (this.ui.settings.fullscreen) {
          if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => undefined);
        } else if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        }
      } else {
        this.ui.settings[key] = Number(value);
      }
      this.persistSettings();
    };

    this.ui.onAction = (action) => {
      if (action === 'start-infinite') {
        if (this.ui.mainMenu.hasSave) this.ui.mainMenu.panel = 'save-confirm';
        else void this.launchGame(false);
      } else if (action === 'continue-save') {
        void this.launchGame(true);
      } else if (action === 'new-game-confirm') {
        void this.startNewGame();
      } else if (action === 'open-settings') {
        this.ui.mainMenu.panel = 'settings';
      } else if (action === 'menu-back') {
        this.ui.mainMenu.panel = 'main';
      } else if (action === 'exit-game') {
        const platform = (window as Window & { nightShiftPlatform?: { exit?: () => void } }).nightShiftPlatform;
        if (platform?.exit) platform.exit();
        else window.close();
      }
    };
  }

  private async startNewGame(): Promise<void> {
    await this.saves.deleteSave();
    await this.launchGame(false);
  }

  private loadSettings(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<typeof this.ui.settings>;
      this.ui.settings = { ...this.ui.settings, ...saved };
    } catch {
      // Keep the default settings when local storage contains invalid data.
    }
  }

  private persistSettings(): void {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.ui.settings));
  }
}
