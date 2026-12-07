import type { EventBus } from '../core/EventBus';
import type { AudioManager } from './AudioManager';

/**
 * Звуки случайных событий из EventDirector (событие 'game.event', id события).
 * undefined = подходящего звука в AudioRegistry пока нет.
 */
const EVENT_SFX: Record<string, string | undefined> = {
  light_flicker: 'light-flicker',       // нужен звук: лампа моргает
  camera_noise: 'computer-beep',
  phone_ring: 'phone-ring',          // нужен звук: телефонный звонок
  power_outage: 'power-outage',        // нужен звук: отключение электричества
};

const UI_CLICK_SFX = 'computer-beep';

// Все кнопки компьютера открывают панели — звук computer-beep
/**
 * Звуки света из HorrorDirector (событие 'horror.flickerLights', поле variant).
 * Для любого другого variant играет звук 'flicker'.
 */
const LIGHT_SFX: Record<string, string | undefined> = {
  flicker: 'light-flicker',             // нужен звук: мигание лампы
  brief_blackout: 'brief-blackout',      // нужен звук: короткое отключение света
};

const NIGHT_AMBIENTS = ['rain', 'wind1'];
const CRITICAL_AMBIENT = 'danger';

export class AudioDirector {
  constructor(
    private readonly audio: AudioManager,
    events: EventBus,
  ) {
    // Случайные события из EventDirector
    events.on<{ event: { id: string; category?: string; duration?: number } }>('game.event', ({ event }) => {
      const sfx = EVENT_SFX[event.id];
      if (sfx) this.audio.sfxPlay(sfx);

      // Критические события: на время события включаем тревожный эмбиент
      if (event.category === 'critical') {
        this.audio.startAmbient(CRITICAL_AMBIENT);
        window.setTimeout(() => this.audio.stopAmbient(CRITICAL_AMBIENT), (event.duration ?? 20) * 1000);
      }
    });

    // Мигание света и короткое отключение (HorrorDirector -> GasStationScene)
    events.on<{ variant?: string }>('horror.flickerLights', ({ variant }) => {
      const sfx = LIGHT_SFX[variant === 'brief_blackout' ? 'brief_blackout' : 'flicker'];
      if (sfx) this.audio.sfxPlay(sfx);
    });

    // Молния рисуется в GasStationScene и сообщает о себе событием.
    // Свет быстрее звука, поэтому гром приходит с задержкой.
    events.on<{ distance?: number }>('weather.lightning', ({ distance = 0.5 }) => {
      const delayMs = 300 + distance * 3000;   // 0.3–3.3 секунды
      window.setTimeout(() => this.audio.sfxPlay('loud-thunder'), delayMs);
    });

    // Окно открывается, когда подходит посетитель
    events.on('window.opening', () => this.audio.sfxPlay('knack-window'));

    // Выстрел (событие отправляет игровая логика, см. инструкцию)
    events.on<{ isKiller?: boolean }>('weapon.shot', ({ isKiller }) => {
      this.audio.sfxPlay('shooter');
      // Выстрел в невиновного: через мгновение звук ошибки
      if (isKiller === false) window.setTimeout(() => this.audio.sfxPlay('wrong-decision'), 600);
    });

    // Игрок пропустил плохого клиента (одобрил самозванца)
    events.on('visit.impostorMissed', () => this.audio.sfxPlay('wrong-decision'));

    // Игрок сел за компьютер
    events.on<{ mode: string }>('attention.mode', ({ mode }) => {
      if (mode === 'computer') this.audio.sfxPlay('computer-login');
    });

    // ---------- Проклятие: накопление ошибок ----------
    let wrongCount = 0;
    events.on<{ count?: number }>('wrong-decision', ({ count }) => {
      // Счётчик и AudioManager используют одну шкалу: 0–5 ошибок.
      // Если count не передан, считаем это очередной новой ошибкой.
      wrongCount = Math.max(0, Math.min(5, Math.floor(count ?? wrongCount + 1)));
      this.audio.setCurseLevel(wrongCount);

      // После 2 ошибок ветер меняется на более тревожный wind2.
      if (wrongCount >= 2) {
        this.audio.stopAmbient('wind1');
        this.audio.startAmbient('wind2');
      }

      // С третьей ошибки добавляется постоянный тревожный эмбиент.
      if (wrongCount >= 3) {
        this.audio.stopAmbient('wind2');
        this.audio.startAmbient('danger');
      }
    });
  }

  /**
   * Нажатие любой кнопки интерфейса внутри игры (компьютер, диалоги).
   * Вызывается из обёртки над ui.onAction в main.ts.
   */
  onUiAction(action: string, payload?: string | number): void {
    void payload;
    // Вкладки компьютера — компьютерный звук
    if (action === 'open-panel') {
      this.audio.sfxPlay('computer-beep');
      return;
    }

    // Остальные кнопки интерфейса — обычный клик
    this.audio.sfxPlay('button-click');
  }

  bindUiClicks(root: HTMLElement): void {
    root.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement | null)?.closest('button');
      if (!button || button.disabled) return;
      this.audio.sfxPlay(UI_CLICK_SFX);
    });
  }

  /** Вызывается один раз при входе в игру из меню. */
  startNight(): void {
    this.audio.stopMusic();
    NIGHT_AMBIENTS.forEach((name) => this.audio.startAmbient(name));
  }
}