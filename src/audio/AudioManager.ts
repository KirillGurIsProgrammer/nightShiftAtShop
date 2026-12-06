import { Howl } from "howler";
import * as Tone from "tone";
import { SFX_LIST, MUSIC_LIST, AMBIENT_LIST } from "./AudioReigistry";

export class AudioManager {
  private music?: Howl;
  private sfxCache: Map<string, Howl> = new Map();
  private ambientMap: Map<string, Howl> = new Map();
  private ambientVolume = 0.5;
  private sfxVolume = 0.5;
  private musicVolume = 0.5;
  private initialized = false;

  public async init(): Promise<void> {
    if (this.initialized) return;
    await Tone.start();
    this.initialized = true;
  }

  // ---------- Music ----------
  public startMusic(name: string): void {
    const src = MUSIC_LIST[name];
    if (!src) {
      console.warn(`Музыка "${name}" не найдена`);
      return;
    }
    this.music?.stop();
    this.music?.unload();

    this.music = new Howl({ 
      src: [src], 
      loop: true, 
      volume: this.musicVolume, 
    });
    this.music.play();
  }

  public stopMusic(): void {
    this.music?.stop();
  }

  public setMusicVolume(percent: number): void {
    this.music?.volume(this.toVolume(percent));
  }

  // ---------- Ambient ----------
  public startAmbient(name: string): void {
    const src = AMBIENT_LIST[name];
    if (!src) {
      console.warn(`Эмбиент "${name}" не найден`);
      return;
    }

    let ambient = this.ambientMap.get(name);
    if (!ambient) {
      ambient = new Howl({
        src: [src],
        loop: true,
        volume: this.ambientVolume,
      });
      this.ambientMap.set(name, ambient);
    }

    if (!ambient.playing()) {
      ambient.play();
    }
  }

  public stopAmbient(name?: string): void {
    if (name) {
      this.ambientMap.get(name)?.stop();
    } else {
      this.ambientMap.forEach((ambient) => ambient.stop());
    }
  }

  public setAmbientVolume(percent: number): void {
    this.ambientVolume = this.toVolume(percent);
    this.ambientMap.forEach((ambient) => ambient.volume(this.ambientVolume));
  }

  // ---------- SFX ----------
  public sfxPlay(name: string): void {
    const src = SFX_LIST[name];
    if (!src) {
      console.warn(`SFX "${name}" не найден`);
      return;
    }

    let sfx = this.sfxCache.get(name);
    if (!sfx) {
      sfx = new Howl({ src: [src] });
      this.sfxCache.set(name, sfx);
    }
    sfx.play();
  }

  public setSFXVolume(percent: number): void {
    this.sfxVolume = this.toVolume(percent);
    this.sfxCache.forEach((sfx) => sfx.volume(this.sfxVolume));
  }

  // ---------- Helpers ----------
  private toVolume(percent: number): number {
    return Math.max(0, Math.min(1, percent / 100));
  }
}