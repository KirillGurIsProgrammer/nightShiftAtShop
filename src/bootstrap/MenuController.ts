import { SaveManager } from '../persistence/SaveManager';
import type { GameUIState } from '../ui/MenuState';
import type { AccountClient } from '../api/AccountClient';

const SETTINGS_KEY = 'night-shift-settings';

export class MenuController {
  private afterLogin: 'start-infinite' | 'continue-save' | null = null;

  constructor(
    private readonly ui: GameUIState,
    private readonly saves: SaveManager,
    private readonly launchGame: (continueSave: boolean) => Promise<void>,
    private readonly account: AccountClient,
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

    try {
      const user = await this.account.restoreSession();
      this.ui.account.username = user?.username ?? null;
    } catch (error) {
      this.ui.auth.error = this.getErrorMessage(error);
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

    this.ui.onAction = (action, payload) => this.handleAction(action, payload);
  }

  private handleAction(action: string, payload?: string | number): void {
    if (action === 'start-infinite' || action === 'continue-save') {
      if (!this.account.isAuthenticated) {
        this.afterLogin = action;
        this.openAuth('login');
        this.ui.auth.error = 'Войдите или зарегистрируйтесь, чтобы начать игру.';
        return;
      }
      if (action === 'start-infinite' && this.ui.mainMenu.hasSave) {
        this.ui.mainMenu.panel = 'save-confirm';
      } else {
        void this.launchGame(action === 'continue-save');
      }
    } else if (action === 'new-game-confirm') {
      void this.startNewGame();
    } else if (action === 'open-settings') {
      this.ui.mainMenu.panel = 'settings';
    } else if (action === 'open-auth') {
      this.afterLogin = null;
      this.openAuth(payload === 'register' ? 'register' : 'login');
    } else if (action === 'toggle-auth-mode') {
      this.openAuth(this.ui.auth.mode === 'register' ? 'login' : 'register');
    } else if (action === 'auth-submit') {
      void this.submitAuth();
    } else if (action === 'logout') {
      this.account.logout();
      this.ui.account.username = null;
      this.ui.mainMenu.panel = 'main';
    } else if (action === 'open-leaderboard') {
      this.ui.mainMenu.panel = 'leaderboard';
      void this.loadLeaderboard(1);
    } else if (action === 'leaderboard-page') {
      void this.loadLeaderboard(Number(payload));
    } else if (action === 'menu-back') {
      this.afterLogin = null;
      this.ui.auth.error = '';
      this.ui.mainMenu.panel = 'main';
    } else if (action === 'exit-game') {
      const platform = (window as Window & { nightShiftPlatform?: { exit?: () => void } }).nightShiftPlatform;
      if (platform?.exit) platform.exit();
      else window.close();
    }
  }

  private openAuth(mode: 'login' | 'register'): void {
    this.ui.auth.mode = mode;
    this.ui.auth.password = '';
    this.ui.auth.confirmPassword = '';
    this.ui.auth.error = '';
    this.ui.mainMenu.panel = 'auth';
  }

  private async submitAuth(): Promise<void> {
    if (this.ui.auth.busy) return;
    const { username, password, confirmPassword, mode } = this.ui.auth;
    if (mode === 'register' && password !== confirmPassword) {
      this.ui.auth.error = 'Пароли не совпадают.';
      return;
    }

    this.ui.auth.busy = true;
    this.ui.auth.error = '';
    try {
      const user = mode === 'register'
        ? await this.account.register(username, password)
        : await this.account.login(username, password);
      this.ui.account.username = user.username;
      this.ui.auth.password = '';
      this.ui.auth.confirmPassword = '';

      const pendingAction = this.afterLogin;
      this.afterLogin = null;
      if (pendingAction) this.handleAction(pendingAction);
      else this.ui.mainMenu.panel = 'main';
    } catch (error) {
      this.ui.auth.error = this.getErrorMessage(error);
    } finally {
      this.ui.auth.busy = false;
    }
  }

  private async loadLeaderboard(page: number): Promise<void> {
    if (!Number.isInteger(page) || page < 1) return;
    this.ui.leaderboard.loading = true;
    this.ui.leaderboard.error = '';
    try {
      const result = await this.account.getLeaderboard(page);
      this.setLeaderboard(result);
    } catch (error) {
      this.ui.leaderboard.error = this.getErrorMessage(error);
    } finally {
      this.ui.leaderboard.loading = false;
    }
  }

  private setLeaderboard(result: Awaited<ReturnType<AccountClient['getLeaderboard']>>): void {
    this.ui.leaderboard.entries = result.entries;
    this.ui.leaderboard.page = result.page;
    this.ui.leaderboard.pageCount = result.pageCount;
    this.ui.leaderboard.total = result.total;
  }

  private getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Произошла неизвестная ошибка.';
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
