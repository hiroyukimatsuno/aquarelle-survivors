// Web Audio API による水彩・和モダン風プロシージャル音響 ＋ 動的BGMシーケンサー
export class AquarelleAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.pentatonic = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
    this.gemNoteIndex = 0;
    this.lastGemTime = 0;

    // 動的BGM状態
    this.bgmRunning = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmIntensity = 0; // 0: 平常, 1: 中盤・大群ラッシュ, 2: ボス戦
    this.bgmDucked = false;
    this.bgmStage = 'spring';

    // 季節ごとの音階（和モダン・水彩の世界観）
    this.stageScales = {
      spring: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99], // D陽旋法（春・穏やか）
      summer: [261.63, 329.63, 349.23, 392.0, 493.88, 523.25, 659.25, 783.99], // 琉球・水辺調（夏・涼やか）
      autumn: [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25, 783.99],  // D都節（秋・雅と哀愁）
      winter: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46], // Cmペンタ（冬・静謐）
    };
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  setBgmState(stageId, intensity = 0, ducked = false) {
    if (stageId && this.stageScales[stageId]) {
      this.bgmStage = stageId;
    }
    this.bgmIntensity = intensity;
    this.bgmDucked = ducked;
  }

  startBgm(stageId = 'spring') {
    this.bgmStage = this.stageScales[stageId] ? stageId : 'spring';
    if (this.bgmRunning) return;
    this.bgmRunning = true;
    this.bgmStep = 0;

    const scheduleNext = () => {
      if (!this.bgmRunning) return;
      this._playBgmStep();
      const stepMs = this.bgmIntensity === 2 ? 175 : this.bgmIntensity === 1 ? 215 : 275;
      this.bgmTimer = setTimeout(scheduleNext, stepMs);
    };
    scheduleNext();
  }

  stopBgm() {
    this.bgmRunning = false;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _playBgmStep() {
    if (!this._canPlay()) return;
    const scale = this.stageScales[this.bgmStage] || this.stageScales.spring;
    const step = this.bgmStep % 16;
    const volMul = this.bgmDucked ? 0.28 : 1.0;

    // 1. 柔らかな琴・水彩ピアノのアルペジオ（常時）
    const arpPattern = [0, 2, 4, 5, 4, 2, 3, 1, 0, 4, 6, 5, 4, 3, 2, 1];
    if (step % 2 === 0 || this.bgmIntensity >= 1) {
      const noteIdx = arpPattern[step] % scale.length;
      const freq = scale[noteIdx];
      this.playTone(freq, 0.42, 'triangle', 0.022 * volMul);
    }

    // 2. 淡い水彩パッド（4拍ごと）
    if (step % 8 === 0) {
      const root = scale[step === 0 ? 0 : 3] * 0.5;
      this.playTone(root, 1.4, 'sine', 0.028 * volMul);
      this.playTone(root * 1.5, 1.2, 'sine', 0.015 * volMul);
    }

    // 3. 中盤・大群ラッシュ（Intensity >= 1）：和太鼓と拍子木のリズム
    if (this.bgmIntensity >= 1) {
      if (step % 4 === 0 || (this.bgmIntensity === 2 && step % 4 === 2)) {
        this._playTaiko(0.05 * volMul, step % 8 === 0 ? 84 : 112);
      }
      if (step % 8 === 4) {
        this.playTone(1320, 0.045, 'square', 0.01 * volMul); // 拍子木風アクセント
      }
    }

    // 4. ボス戦（Intensity === 2）：疾走する三味線風高音リード
    if (this.bgmIntensity === 2) {
      const bossLead = [7, 5, 6, 4, 7, 6, 5, 3, 7, 5, 6, 7, 5, 4, 2, 4];
      const f = scale[bossLead[step] % scale.length] * (step % 4 === 0 ? 1 : 0.5);
      this.playTone(f, 0.16, 'sawtooth', 0.016 * volMul);
    }

    this.bgmStep += 1;
  }

  _playTaiko(volume, startFreq = 92) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  _canPlay() {
    return !this.muted && this.ctx && this.ctx.state === 'running';
  }

  playTone(freq, duration = 0.2, type = 'sine', volume = 0.08, delay = 0) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // 筆を振る柔らかな風切り音
  playBrushSlash() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.14);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.14);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  // 花弁発射音
  playPetalShot() {
    this.playTone(680 + Math.random() * 140, 0.09, 'triangle', 0.035);
  }

  // 滲み池ドロップ音
  playBloomDrop() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // 墨雷音
  playInkThunder() {
    this.playTone(185, 0.16, 'sawtooth', 0.04);
    this.playTone(587.33, 0.18, 'triangle', 0.05, 0.03);
  }

  // 波紋チャイム
  playWaveChime() {
    this.playTone(369.99, 0.36, 'sine', 0.06);
    this.playTone(554.37, 0.42, 'sine', 0.04, 0.04);
  }

  // 敵撃破の柔らかな水彩ポップ
  playEnemyPop() {
    this.playTone(210 + Math.random() * 90, 0.09, 'sine', 0.04);
  }

  // 経験値の雫（連続回収で心地よいペンタトニック旋律になる）
  playGemDrop() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastGemTime > 0.65) {
      this.gemNoteIndex = 0;
    } else {
      this.gemNoteIndex = (this.gemNoteIndex + 1) % this.pentatonic.length;
    }
    this.lastGemTime = now;
    this.playTone(this.pentatonic[this.gemNoteIndex], 0.14, 'sine', 0.045);
  }

  playHealChime() {
    this.playTone(440, 0.25, 'sine', 0.06, 0);
    this.playTone(587.33, 0.3, 'sine', 0.06, 0.08);
    this.playTone(880, 0.4, 'sine', 0.05, 0.16);
  }

  playLevelUp() {
    const chord = [293.66, 369.99, 440.0, 587.33, 739.99];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.55, 'triangle', 0.055, idx * 0.065);
    });
  }

  playBossBell() {
    this.playTone(146.83, 1.2, 'sine', 0.09, 0);
    this.playTone(220.0, 0.9, 'triangle', 0.05, 0.05);
  }

  playPlayerHit() {
    this.playTone(130, 0.18, 'sawtooth', 0.07);
  }

  playGameOver() {
    const notes = [440, 369.99, 329.63, 293.66];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.65, 'sine', 0.06, idx * 0.14);
    });
  }

  // 縮地の一筆（インクダッシュの疾走音）
  playDashStroke() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.16);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    this.playBrushSlash();
  }

  // 極意昇華の荘厳な和音ファンファーレ
  playEvolution() {
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.85, 'triangle', 0.065, idx * 0.075);
    });
  }

  // クリティカルヒットの澄んだ金音
  playCritical() {
    this.playTone(1046.5, 0.12, 'sine', 0.04);
  }

  // 混色反応の華やかな和音
  playAlchemyReaction() {
    this.playTone(440.0, 0.32, 'triangle', 0.055, 0);
    this.playTone(587.33, 0.38, 'sine', 0.055, 0.045);
    this.playTone(880.0, 0.45, 'triangle', 0.045, 0.09);
  }

  // 墨蝕を塗り替えた「彩り浄化」チャイム
  playPurifyChime() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.45, 'sine', 0.055, idx * 0.055);
    });
  }

  // 漆塗りの宝箱（宝巻開封）豪華ファンファーレ
  playChestOpen() {
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.65, idx % 2 === 0 ? 'triangle' : 'sine', 0.06, idx * 0.06);
    });
  }

  // ボスの狐火弾幕発射音
  playFoxfireCast() {
    this.playTone(329.63, 0.25, 'sawtooth', 0.04, 0);
    this.playTone(493.88, 0.3, 'triangle', 0.045, 0.06);
  }

  // 全回収の勾玉（一斉吸引の爽快ハープ）
  playGrandMagnet() {
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.55, 'sine', 0.055, idx * 0.045);
    });
  }

  // 宝箱ジャックポットの順次開封チャイム
  playJackpotStep(stepIdx) {
    const f = this.pentatonic[stepIdx % this.pentatonic.length] * (stepIdx >= 4 ? 1.5 : 1);
    this.playTone(f, 0.35, 'triangle', 0.065, 0);
    this.playTone(f * 1.5, 0.28, 'sine', 0.04, 0.04);
  }

  // 流派開眼の荘厳和音
  playSchoolAwaken() {
    this.playTone(220.0, 0.9, 'sine', 0.07, 0);
    this.playTone(329.63, 0.8, 'triangle', 0.06, 0.06);
    this.playTone(440.0, 0.85, 'triangle', 0.06, 0.12);
    this.playTone(659.25, 0.95, 'sine', 0.055, 0.2);
  }

  // 一紙完成（落款）＆ 頁めくりの雅な和音
  playPageComplete() {
    const notes = [293.66, 369.99, 440.0, 587.33, 659.25, 880.0];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.85, 'sine', 0.06, idx * 0.08);
    });
  }
}
