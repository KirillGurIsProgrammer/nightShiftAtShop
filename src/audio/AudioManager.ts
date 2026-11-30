export class AudioManager {
  private music: HTMLAudioElement;
  private ambient: HTMLAudioElement;
  private sfxCache: Map<string, HTMLAudioElement> = new Map();

  constructor() {
    // Создаем аудио-элементы. 
    // ВАЖНО: файлы должны лежать в папке public/audio/
    this.music = new Audio('/audio/menu.mp3');
    this.music.loop = true;
    
    this.ambient = new Audio('/audio/rain.mp3');
    this.ambient.loop = true;
  }

  // Метод для изменения громкости (вызывается из main.ts)
  public setVolume(key: 'musicVolume' | 'sfxVolume' | 'ambientVolume', percent: number): void {
    const volume = Math.max(0, Math.min(1, percent / 100)); // Переводим 0-100 в 0.0-1.0
    if (key === 'musicVolume') {
      this.music.volume = volume;
    } else if (key === 'ambientVolume') {
      this.ambient.volume = volume;
    } else if (key === 'sfxVolume') {
      // Обновляем громкость для всех уже загруженных звуков
      this.sfxCache.forEach(sfx => { sfx.volume = volume; });
      // Сохраняем громкость для будущих звуков
      this.currentSfxVolume = volume; 
    }
  }
  
  private currentSfxVolume: number = 0.5; // По умолчанию

  // Запуск фоновой музыки (вызывать после клика пользователя!)
  public startMenuMusic(): void {
    this.music.play().catch(err => console.warn('Музыка заблокирована браузером:', err));
    this.ambient.play().catch(err => console.warn('Эмбиент заблокирован браузером:', err));
  }

  public stopMenuMusic(): void {
    this.music.pause();
    this.ambient.pause();
  }

  // Воспроизведение эффектов (например, клик или касса)
  public playSfx(name: string): void {
    let sfx = this.sfxCache.get(name);
    if (!sfx) {
      sfx = new Audio(`/audio/sfx/${name}.mp3`);
      sfx.volume = this.currentSfxVolume;
      this.sfxCache.set(name, sfx);
    }
    sfx.currentTime = 0;
    sfx.play().catch(() => undefined);
  }
}