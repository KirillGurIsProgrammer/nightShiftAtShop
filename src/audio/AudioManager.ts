import { Howl, Howler } from "howler";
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

  // ---------- Проклятие (curse) ----------
  // Ровно пять ступеней: одна ошибка = одна ступень.
  private curseLevel = 0;

  // Общая цепочка, через которую проходят ВСЕ звуки Howler.
  private lowPass?: Tone.Filter;
  private autoFilter?: Tone.AutoFilter;
  private delay?: Tone.FeedbackDelay;
  private reverb?: Tone.Reverb;
  private vibrato?: Tone.Vibrato;
  private tremolo?: Tone.Tremolo;
  private chorus?: Tone.Chorus;
  private bitcrusher?: Tone.BitCrusher;
  private distortion?: Tone.Distortion;

  // Дополнительные слои проклятия.
  private drone?: Tone.PolySynth;
  private staticNoise?: Tone.Noise;
  private droneStage = -1;

  private toneEffectsReady = false;
  private howlerRoutedThroughTone = false;

  public async init(): Promise<void> {
    if (this.initialized) return;

    // Tone и Howler обязаны работать в одном AudioContext,
    // иначе Web Audio не позволит соединить их узлы.
    if (Howler.usingWebAudio && Howler.ctx) {
      if (Tone.getContext().rawContext !== Howler.ctx) {
        Tone.setContext(Howler.ctx);
      }

      // Howler не должен усыплять общий контекст, пока играет дрон Tone.
      Howler.autoSuspend = false;
    } else {
      console.warn(
        "Web Audio недоступен: Tone-эффекты не смогут обрабатывать звуки Howler."
      );
    }

    await Tone.start();
    await this.initToneEffects();
    this.initialized = true;
  }

  private async initToneEffects(): Promise<void> {
    if (this.toneEffectsReady) return;

    // При нулевом проклятии цепочка практически прозрачна.
    // С ростом проклятия фильтр постепенно глушит верхние частоты.
    this.lowPass = new Tone.Filter(22000, "lowpass", -24);

    this.autoFilter = new Tone.AutoFilter(0.08, 120, 4);
    this.autoFilter.wet.value = 0;
    this.autoFilter.start();

    this.delay = new Tone.FeedbackDelay(0.18, 0.15);
    this.delay.wet.value = 0;

    this.reverb = new Tone.Reverb({ decay: 4, wet: 0 });
    await this.reverb.ready;

    this.vibrato = new Tone.Vibrato(5, 0);
    this.vibrato.wet.value = 0;

    this.tremolo = new Tone.Tremolo(5, 0);
    this.tremolo.wet.value = 0;
    this.tremolo.start();

    this.chorus = new Tone.Chorus(2.5, 2.5, 0);
    this.chorus.wet.value = 0;
    this.chorus.start();

    this.bitcrusher = new Tone.BitCrusher(16);
    this.bitcrusher.wet.value = 0;

    this.distortion = new Tone.Distortion(0);
    this.distortion.wet.value = 0;

    // Полный маршрут: Howler -> фильтр -> модуляции -> эхо -> искажения -> выход.
    this.lowPass.connect(this.autoFilter);
    this.autoFilter.connect(this.delay);
    this.delay.connect(this.reverb);
    this.reverb.connect(this.vibrato);
    this.vibrato.connect(this.tremolo);
    this.tremolo.connect(this.chorus);
    this.chorus.connect(this.bitcrusher);
    this.bitcrusher.connect(this.distortion);
    this.distortion.toDestination();

    // Низкий диссонансный гул. Он становится слышен со второй ошибки.
    this.drone = new Tone.PolySynth(Tone.Synth);
    this.drone.set({
      oscillator: { type: "sawtooth" },
      envelope: {
        attack: 2.5,
        decay: 1,
        sustain: 0.8,
        release: 3.5,
      },
    });
    this.drone.volume.value = -60;
    this.drone.connect(this.lowPass);

    // Тихий розовый шум постепенно превращается в статические помехи.
    this.staticNoise = new Tone.Noise("pink");
    this.staticNoise.volume.value = -80;
    this.staticNoise.connect(this.lowPass);
    this.staticNoise.start();

    this.toneEffectsReady = true;
    this.connectHowlerToTone();
    this.applyCurse();
  }

  /** Подключает глобальный выход Howler к входу общей Tone-цепочки. */
  private connectHowlerToTone(): void {
    if (this.howlerRoutedThroughTone || !this.lowPass) return;

    if (!Howler.usingWebAudio || !Howler.ctx || !Howler.masterGain) {
      console.warn("Не удалось подключить Howler к Tone: Web Audio output недоступен.");
      return;
    }

    if (Tone.getContext().rawContext !== Howler.ctx) {
      console.warn(
        "Howler и Tone используют разные AudioContext; общая обработка звука отключена."
      );
      return;
    }

    const input = this.lowPass.input;
    const inputNode = Array.isArray(input) ? input[0] : input;

    if (!inputNode) {
      console.warn("Не найден вход Tone Filter для маршрутизации Howler.");
      return;
    }

    // Убираем прямое соединение Howler -> speakers и вставляем Tone-цепочку.
    Howler.masterGain.disconnect();
    Howler.masterGain.connect(inputNode as AudioNode);
    this.howlerRoutedThroughTone = true;
  }

  /** Каждое неверное решение добавляет одну ступень проклятия. Максимум — 5. */
  public addWrongDecision(): void {
    this.setCurseLevel(this.curseLevel + 1);
  }

  /** Позволяет AudioDirector синхронизировать уровень с игровым счётчиком ошибок. */
  public setCurseLevel(level: number): void {
    const safeLevel = Number.isFinite(level) ? Math.floor(level) : this.curseLevel;
    this.curseLevel = Math.max(0, Math.min(5, safeLevel));
    this.applyCurse();
  }

  public getCurseLevel(): number {
    return this.curseLevel;
  }

  public resetCurse(): void {
    this.setCurseLevel(0);
  }

  private applyCurse(): void {
    if (!this.toneEffectsReady) return;

    // Таблица делает первые ошибки почти незаметными, а последние — резкими.
    const intensityByStage = [0, 0.07, 0.20, 0.43, 0.72, 1];
    const intensity = intensityByStage[this.curseLevel] ?? 0;

    // 1. Звук постепенно становится глухим и будто теряет частоты.
    this.lowPass?.frequency.rampTo(22000 - intensity * 19500, 1.8);

    // 2. Медленное плавание тембра и нестабильная частота.
    if (this.autoFilter) {
      this.autoFilter.frequency.value = 0.08 + intensity * 0.65;
      this.autoFilter.depth.value = intensity * 0.9;
      this.autoFilter.wet.rampTo(intensity * 0.65, 1.5);
    }

    // 3. Эхо постепенно становится длиннее и заметнее.
    if (this.delay) {
      this.delay.delayTime.rampTo(0.18 + intensity * 0.28, 1.5);
      this.delay.feedback.rampTo(0.15 + intensity * 0.42, 1.5);
      this.delay.wet.rampTo(intensity * 0.48, 1.5);
    }

    if (this.reverb) {
      this.reverb.wet.rampTo(intensity * 0.62, 2);
    }

    // 4. Голоса и обычные звуки начинают дрожать и расщепляться.
    if (this.vibrato) {
      this.vibrato.depth.value = intensity * 0.22;
      this.vibrato.wet.rampTo(intensity * 0.55, 1.5);
    }

    if (this.tremolo) {
      this.tremolo.frequency.value = 4 + intensity * 7;
      this.tremolo.depth.value = intensity * 0.7;
      this.tremolo.wet.rampTo(intensity * 0.5, 1.5);
    }

    if (this.chorus) {
      this.chorus.depth = 0.1 + intensity * 0.75;
      this.chorus.wet.rampTo(intensity * 0.55, 1.5);
    }

    // 5. Цифровой распад и перегрузка сигнала.
    if (this.bitcrusher) {
      const bits = Math.max(3, Math.round(16 - intensity * 13));
      this.bitcrusher.bits.value = bits;
      this.bitcrusher.wet.rampTo(intensity * 0.8, 1.5);
    }

    if (this.distortion) {
      this.distortion.distortion = intensity * 0.9;
      this.distortion.wet.rampTo(intensity * 0.9, 1.5);
    }

    this.updateCurseLayers(intensity);
  }

  private updateCurseLayers(intensity: number): void {
    if (this.drone && this.droneStage !== this.curseLevel) {
      const notesByStage: string[][] = [
        [],
        [],
        ["C1"],
        ["C1", "Gb1"],
        ["C1", "Db2", "Gb1"],
        ["C1", "Db2", "Gb1", "A1"],
      ];

      this.drone.releaseAll();
      this.drone.volume.rampTo(
        this.curseLevel < 2 ? -60 : -34 + intensity * 16,
        2.5
      );

      const notes = notesByStage[this.curseLevel] ?? [];
      if (notes.length > 0) {
        this.drone.triggerAttack(notes);
      }

      this.droneStage = this.curseLevel;
    }

    if (this.staticNoise) {
      const noiseVolume =
        this.curseLevel < 3 ? -80 : -48 + intensity * 21;
      this.staticNoise.volume.rampTo(noiseVolume, 2.5);
    }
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
      html5: false,
    });
    this.music.play();
  }

  public stopMusic(): void {
    this.music?.stop();
  }

  public setMusicVolume(percent: number): void {
    this.musicVolume = this.toVolume(percent);
    this.music?.volume(this.musicVolume);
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
        html5: false,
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
      sfx = new Howl({
        src: [src],
        volume: this.sfxVolume,
        html5: false,
      });
      this.sfxCache.set(name, sfx);
    }

    // Без проклятия скорость исходная. На максимуме звук немного замедляется.
    const intensity = [0, 0.07, 0.20, 0.43, 0.72, 1][this.curseLevel] ?? 0;
    sfx.volume(this.sfxVolume);
    sfx.rate(1 - intensity * 0.16);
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

if (Howler.ctx && Howler.ctx.state === 'suspended') {
  Howler.ctx.resume();
}

