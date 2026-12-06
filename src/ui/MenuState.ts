import type { DialogueChoice } from '../systems/dialogue/DialogueManager';
import type { LeaderboardEntry } from '../api/AccountClient';

export interface MenuAction {
  label: string;
  action: string;
  payload?: string | number;
  disabled?: boolean;
  disabledReason?: string;
  danger?: boolean;
}

export interface MenuCard {
  title: string;
  details: string[];
}

export interface MenuEntry {
  id: string;
  title: string;
  detail: string;
  disabled?: boolean;
  selected?: boolean;
}

export interface MenuDocument {
  title: string;
  ownerName: string;
  plate: string;
  vehicleModel: string;
  expiryDate: string;
  details?: string[];
}

export interface MenuPump {
  id: number;
  fuelType: string;
  stock: number;
}

export interface MenuContent {
  page: string;
  title: string;
  message?: string;
  cards?: MenuCard[];
  rows?: Array<{ label: string; value: string | number }>;
  entries?: MenuEntry[];
  entryAction?: string;
  documents?: MenuDocument[];
  pumps?: MenuPump[];
  actions?: MenuAction[];
}

export interface GameUIState {
  screen: 'menu' | 'game';
  paused: boolean;
  menu: MenuContent | null;
  mainMenu: {
    open: boolean;
    panel: 'main' | 'settings' | 'save-confirm' | 'auth' | 'leaderboard';
    hasSave: boolean;
    saveNight: number;
  };
  account: {
    username: string | null;
  };
  auth: {
    mode: 'login' | 'register';
    username: string;
    password: string;
    confirmPassword: string;
    busy: boolean;
    error: string;
  };
  leaderboard: {
    entries: LeaderboardEntry[];
    page: number;
    pageCount: number;
    total: number;
    loading: boolean;
    error: string;
  };
  settings: {
    musicVolume: number;
    sfxVolume: number;
    ambientVolume: number;
    fullscreen: boolean;
  };
  hud: {
    night: number;
    money: number;
    score: number;
    ammo: number;
    time: string;
    activity: string;
  };
  computerBalance: number;
  computerOpen: boolean;
  computerFocused: boolean;
  dialogue: {
    open: boolean;
    name: string;
    text: string;
    history: string[];
    choices: DialogueChoice[];
  };
  noticeboardOpen: boolean;
  horrorNoticeboardCorrupted: boolean;
  horrorHudCorruption: {
    active: boolean;
    activity: string;
    time: string;
  };
  notices: Array<{ title: string; text: string }>;
  tooltip: string;
  tooltipVisible: boolean;
  saveLabel: string;
  fatalError: string;
  onTogglePause: () => void;
  onAction: (action: string, payload?: string | number) => void;
  onDialogueChoice: (choice: DialogueChoice) => void;
  onSettingsChange: (key: 'musicVolume' | 'sfxVolume' | 'ambientVolume' | 'fullscreen', value: number | boolean) => void;
}

export function createGameUIState(): GameUIState {
  return {
    screen: 'menu',
    paused: false,
    mainMenu: { open: true, panel: 'main', hasSave: false, saveNight: 1 },
    account: { username: null },
    auth: { mode: 'login', username: '', password: '', confirmPassword: '', busy: false, error: '' },
    leaderboard: { entries: [], page: 1, pageCount: 0, total: 0, loading: false, error: '' },
    settings: { musicVolume: 35, sfxVolume: 50, ambientVolume: 45, fullscreen: false },
    menu: null,
    hud: { night: 1, money: 0, score: 0, ammo: 2, time: '22:00', activity: 'Ожидание посетителя' },
    computerBalance: 0,
    computerOpen: false,
    computerFocused: false,
    dialogue: { open: false, name: '', text: '', history: [], choices: [] },
    noticeboardOpen: false,
    horrorNoticeboardCorrupted: false,
    horrorHudCorruption: { active: false, activity: '', time: '' },
    notices: [
      { title: 'ИНСТРУКЦИЯ №1', text: 'Сверяйте регистрационный номер с документами и данными базы.' },
      { title: 'ИНСТРУКЦИЯ №2', text: 'Несовпадающие данные требуют дополнительного опроса.' },
    ],
    tooltip: '',
    tooltipVisible: false,
    saveLabel: 'Сохранить',
    fatalError: '',
    onTogglePause: () => undefined,
    onAction: () => undefined,
    onDialogueChoice: () => undefined,
    onSettingsChange: () => undefined,
  };
}
