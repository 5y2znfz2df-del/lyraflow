/**
 * 播放引擎。
 *
 * 设计取舍：MVP 用 HTMLAudioElement 而不是在 Rust 侧自建解码管线。
 *   - 优点：格式覆盖由系统/WebView2 提供（mp3/flac/m4a/wav），开发快，
 *     播放位置、音量、seek 都是原生行为，与 <audio> 的进度天然一致；
 *   - 缺点：无法做无缝衔接、精确的 EBU 音量归一化、DSD。
 *   - 路线：v1.0 后把解码搬到 Rust（symphonia + cpal），前端只保留
 *     「时间轴 + 歌词渲染」，接口保持不变（见 docs/05 的 AudioBackend 抽象）。
 *
 * 「演示模式」：仓库不附带任何音频文件，用虚拟时钟驱动歌词，方便开发与截图。
 */

import type { Track } from '../data/library';

type Listener = () => void;

export class PlaybackEngine {
  private audio: HTMLAudioElement | null = null;
  private demoOffset = 0;
  private demoStartedAt = 0;
  private demoPlaying = false;
  private listeners = new Set<Listener>();

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  duration = 0;
  volume = 0.8;
  onEnded: (() => void) | null = null;
  onMetadata: ((duration: number) => void) | null = null;

  get isPlaying(): boolean {
    return this.audio ? !this.audio.paused : this.demoPlaying;
  }

  get time(): number {
    if (this.audio) return this.audio.currentTime;
    if (!this.demoPlaying) return this.demoOffset;
    return Math.min(this.duration, this.demoOffset + (performance.now() - this.demoStartedAt) / 1000);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  load(track: Track, url?: string): void {
    this.disposeAudio();
    this.duration = track.duration;
    this.demoOffset = 0;
    this.demoPlaying = false;

    if (url) {
      const audio = new Audio();
      audio.src = url;
      audio.volume = this.volume;
      audio.preload = 'metadata';
      audio.addEventListener('ended', () => {
        this.emit();
        this.onEnded?.();
      });
      audio.addEventListener('timeupdate', () => this.emit());
      audio.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(audio.duration)) {
          this.duration = audio.duration;
          this.onMetadata?.(audio.duration);
        }
        this.emit();
      });
      this.audio = audio;
    }
    this.emit();
  }

  play(): void {
    if (this.audio) {
      void this.audio.play().catch(() => undefined);
      this.ensureAnalyser(this.audio);
    } else {
      this.demoStartedAt = performance.now();
      this.demoPlaying = true;
    }
    this.emit();
  }

  pause(): void {
    if (this.audio) this.audio.pause();
    else {
      this.demoOffset = this.time;
      this.demoPlaying = false;
    }
    this.emit();
  }

  toggle(): void {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  seek(seconds: number): void {
    const target = Math.max(0, Math.min(this.duration || 0, seconds));
    if (this.audio) {
      this.audio.currentTime = target;
    } else {
      this.demoOffset = target;
      this.demoStartedAt = performance.now();
    }
    this.emit();
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.audio) this.audio.volume = this.volume;
    this.emit();
  }

  /** 低频能量 0..1：驱动歌词辉光与背景呼吸。 */
  energy(): number {
    if (!this.analyser || !this.freqData) {
      // 演示模式：用节拍合成一个柔和的脉动，避免画面「死」掉
      return 0.22 + 0.16 * Math.sin(this.time * 1.7) + 0.1 * Math.sin(this.time * 4.1);
    }
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const n = Math.min(24, this.freqData.length);
    for (let i = 0; i < n; i += 1) sum += this.freqData[i] ?? 0;
    return Math.min(1, sum / (n * 255) * 1.6);
  }

  private ensureAnalyser(audio: HTMLAudioElement): void {
    if (this.analyser || typeof AudioContext === 'undefined') return;
    try {
      this.audioCtx = new AudioContext();
      this.mediaSource = this.audioCtx.createMediaElementSource(audio);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      this.mediaSource.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      void this.audioCtx.resume();
    } catch {
      this.analyser = null;
    }
  }

  private disposeAudio(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
    this.mediaSource?.disconnect();
    this.mediaSource = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.freqData = null;
    void this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = null;
  }

  dispose(): void {
    this.disposeAudio();
    this.listeners.clear();
  }
}

export const engine = new PlaybackEngine();
