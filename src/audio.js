// ============================================================================
// Web Audio API による水彩・和モダン空間音響システム
// ・プロシージャル畳み込みリバーブ（美術館・静かな和室の響き）
// ・マスターコンプレッサー（大群一掃でも音割れゼロ）
// ・琴（Koto）/ 篠笛風パッド / 二層和太鼓 / 生々しい水滴音
// ・32ステップ Aメロ→Bメロ展開の動的BGM（季節別音階 × 3段階インテンシティ）
// ============================================================================

export class AquarelleAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryGain = null;
    this.reverbSend = null;
    this.reverbNode = null;
    this.noiseBuffer = null;
    this.pluckCache = new Map();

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
        this._setupAudioGraph();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _setupAudioGraph() {
    const ctx = this.ctx;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.92;
    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 0.84;
    this.dryGain.connect(this.masterGain);

    // 柔らかな和室・美術館ホールのステレオ・インパルス応答（1.55秒）
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this._createImpulseResponse(1.55, 2.8);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.34;
    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.masterGain);

    // 使い回し用ノイズバッファ（0.5秒）
    const len = Math.floor(ctx.sampleRate * 0.5);
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
  }

  _createImpulseResponse(duration, decay) {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = impulse.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        const white = Math.random() * 2 - 1;
        // 緩やかなローパスで温かく紙・木に吸音される残響に
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  _route(node, wetAmount = 0.45) {
    node.connect(this.dryGain);
    if (wetAmount > 0 && this.reverbSend) {
      const send = this.ctx.createGain();
      send.gain.value = wetAmount;
      node.connect(send);
      send.connect(this.reverbSend);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _canPlay() {
    return !this.muted && this.ctx && this.ctx.state === 'running' && this.dryGain;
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
      const stepMs = this.bgmIntensity === 2 ? 172 : this.bgmIntensity === 1 ? 210 : 270;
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
    const step32 = this.bgmStep % 32;
    const step = step32 % 16;
    const isBSection = step32 >= 16;
    const volMul = this.bgmDucked ? 0.28 : 1.0;

    // 1. Karplus-Strong 物理モデリング琴のアルペジオ（Aメロ / Bメロで旋律が変化）
    const patternA = [0, 2, 4, 5, 4, 2, 3, 1, 0, 4, 6, 5, 4, 3, 2, 1];
    const patternB = [4, 5, 7, 6, 5, 4, 2, 4, 5, 7, 6, 5, 4, 2, 1, 0];
    const arp = isBSection ? patternB : patternA;
    if (step % 2 === 0 || this.bgmIntensity >= 1) {
      const freq = scale[arp[step] % scale.length];
      this._playKarplusPluck(freq, 0.7, 0.055 * volMul, isBSection && step % 4 === 0 ? 0.994 : 0.99);
    }

    // 2. 篠笛・尺八風の柔らかな空気パッド（8拍ごと）＋ Bメロでビブラート尺八主旋律
    if (step % 8 === 0) {
      const rootIdx = isBSection ? (step === 0 ? 3 : 4) : step === 0 ? 0 : 2;
      const root = scale[rootIdx] * 0.5;
      this._playFlutePad(root, 1.85, 0.026 * volMul);
      this._playFlutePad(root * 1.5, 1.6, 0.013 * volMul);
    }
    if (isBSection && (step === 0 || step === 4 || step === 8 || step === 12)) {
      const melodyMap = { 0: 4, 4: 6, 8: 5, 12: 2 };
      this._playShakuhachi(scale[melodyMap[step] % scale.length], 0.95, 0.03 * volMul);
    }

    // 3. 中盤・大群ラッシュ（Intensity >= 1）：二層和太鼓と拍子木
    if (this.bgmIntensity >= 1) {
      if (step % 4 === 0 || (this.bgmIntensity === 2 && step % 4 === 2)) {
        this._playTaiko(0.068 * volMul, step % 8 === 0 ? 88 : 114);
      }
      if (step % 8 === 4 || (isBSection && step === 14)) {
        this._playHyoshigi(0.016 * volMul);
      }
    }

    // 4. 大妖ボス戦（Intensity === 2）：疾走する物理三味線リード
    if (this.bgmIntensity === 2) {
      const bossLead = isBSection
        ? [7, 7, 5, 6, 7, 5, 4, 6, 7, 6, 5, 4, 2, 4, 5, 7]
        : [7, 5, 6, 4, 7, 6, 5, 3, 7, 5, 6, 7, 5, 4, 2, 4];
      const f = scale[bossLead[step] % scale.length] * (step % 4 === 0 ? 1 : 0.5);
      this._playKarplusPluck(f, 0.34, 0.065 * volMul, 0.985);
    }

    this.bgmStep += 1;
  }

  // Karplus-Strong 物理モデリング弦楽器（本物の琴・三味線の弦振動を物理合成）
  _playKarplusPluck(freq, duration = 0.7, volume = 0.055, damping = 0.992) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const key = `${Math.round(freq * 10)}_${Math.round(damping * 1000)}`;
    let buffer = this.pluckCache.get(key);
    if (!buffer) {
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * Math.min(1.1, duration));
      const period = Math.max(16, Math.round(sr / freq));
      buffer = ctx.createBuffer(1, len, sr);
      const out = buffer.getChannelData(0);
      const ring = new Float32Array(period);
      for (let i = 0; i < period; i++) {
        ring[i] = Math.random() * 2 - 1;
      }
      let idx = 0;
      for (let i = 0; i < len; i++) {
        const next = (idx + 1) % period;
        const val = 0.5 * (ring[idx] + ring[next]) * damping;
        ring[idx] = val;
        out[i] = val;
        idx = next;
      }
      if (this.pluckCache.size > 48) {
        const firstKey = this.pluckCache.keys().next().value;
        this.pluckCache.delete(firstKey);
      }
      this.pluckCache.set(key, buffer);
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(gain);
    this._route(gain, 0.65);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  // ビブラート＆息ノイズ付き尺八リード
  _playShakuhachi(freq, duration = 0.9, volume = 0.032) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    // 尺八特有のしゃくり立ち上がり
    osc.frequency.setValueAtTime(freq * 0.96, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.09);

    // 自然なビブラート LFO (5.2Hz)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.2;
    lfoGain.gain.value = freq * 0.011;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    this._route(gain, 0.82);

    // ごく薄い息のノイズ（ブレス感）
    if (this.noiseBuffer) {
      const breath = ctx.createBufferSource();
      breath.buffer = this.noiseBuffer;
      breath.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2.1;
      bp.Q.value = 4.5;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(volume * 0.22, now + 0.12);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.85);
      breath.connect(bp);
      bp.connect(bg);
      this._route(bg, 0.75);
      breath.start(now);
      breath.stop(now + duration);
    }

    osc.start(now);
    lfo.start(now);
    osc.stop(now + duration + 0.04);
    lfo.stop(now + duration + 0.04);
  }

  // インタラクティブ和音（季節スケールに調和する響き）
  playHarmonicHit(degree = 0) {
    if (!this._canPlay()) return;
    const scale = this.stageScales[this.bgmStage] || this.stageScales.spring;
    const f = scale[Math.abs(degree) % scale.length] * 2;
    this._playKarplusPluck(f, 0.4, 0.045, 0.99);
  }

  // 琴（Koto）：爪のアタック＋倍音減衰＋微かな押し手ピッチ揺らぎ
  _playKoto(freq, duration = 0.55, volume = 0.04, accent = false) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq * (accent ? 1.008 : 1.003), now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.055);
    osc2.frequency.setValueAtTime(freq * 2, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(accent ? 3600 : 2400, now);
    filter.frequency.exponentialRampToValueAtTime(650, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const g2 = ctx.createGain();
    g2.gain.value = 0.28;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    this._route(gain, 0.65);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.03);
    osc2.stop(now + duration + 0.03);
  }

  // 篠笛・尺八風の柔らかな息混じりパッド
  _playFlutePad(freq, duration = 1.6, volume = 0.025) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    this._route(gain, 0.8);

    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  // 二層和太鼓（皮のアタックノイズ＋胴の深い低音共鳴）
  _playTaiko(volume, startFreq = 92) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 胴の低音
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.2);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(gain);
    this._route(gain, 0.35);
    osc.start(now);
    osc.stop(now + 0.3);

    // 皮の張りアタック
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(volume * 0.45, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      noise.connect(bp);
      bp.connect(ng);
      this._route(ng, 0.25);
      noise.start(now);
      noise.stop(now + 0.05);
    }
  }

  // 拍子木（乾いた木の響き）
  _playHyoshigi(volume) {
    if (!this._canPlay()) return;
    this.playTone(1480, 0.055, 'triangle', volume, 0, 0.5);
    this.playTone(2210, 0.04, 'sine', volume * 0.6, 0.004, 0.5);
  }

  playTone(freq, duration = 0.2, type = 'sine', volume = 0.08, delay = 0, wet = 0.45) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    this._route(gain, wet);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // 筆を振る柔らかな風切り音
  playBrushSlash() {
    if (!this._canPlay() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.14);
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);

    noise.connect(filter);
    filter.connect(gain);
    this._route(gain, 0.3);
    noise.start(now);
    noise.stop(now + 0.16);
  }

  // 花弁発射音
  playPetalShot() {
    this.playTone(720 + Math.random() * 140, 0.1, 'triangle', 0.032, 0, 0.55);
  }

  // 滲み池ドロップ音（生々しい水滴の「ぽちゃん」）
  playBloomDrop() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = ctxGain(this.ctx, 0.075, 0.18, now);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.11);
    osc.connect(gain);
    this._route(gain, 0.7);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  // 墨雷音
  playInkThunder() {
    this.playTone(185, 0.16, 'sawtooth', 0.038, 0, 0.35);
    this._playKoto(587.33, 0.28, 0.055, true);
  }

  // 波紋チャイム
  playWaveChime() {
    this.playTone(369.99, 0.42, 'sine', 0.055, 0, 0.75);
    this.playTone(554.37, 0.48, 'sine', 0.04, 0.04, 0.75);
  }

  // 敵撃破の柔らかな水彩ポップ
  playEnemyPop() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = ctxGain(this.ctx, 0.04, 0.1, now);
    osc.type = 'sine';
    const base = 220 + Math.random() * 90;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.08);
    osc.connect(gain);
    this._route(gain, 0.5);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  // 経験値の雫（連続回収で心地よい水滴ペンタトニック旋律）
  playGemDrop() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastGemTime > 0.65) {
      this.gemNoteIndex = 0;
    } else {
      this.gemNoteIndex = (this.gemNoteIndex + 1) % this.pentatonic.length;
    }
    this.lastGemTime = now;
    const f = this.pentatonic[this.gemNoteIndex];
    const osc = this.ctx.createOscillator();
    const gain = ctxGain(this.ctx, 0.045, 0.16, now);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * 0.94, now);
    osc.frequency.exponentialRampToValueAtTime(f, now + 0.035);
    osc.connect(gain);
    this._route(gain, 0.68);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playHealChime() {
    this._playKoto(440, 0.35, 0.055, false);
    this.playTone(587.33, 0.38, 'sine', 0.055, 0.08, 0.75);
    this.playTone(880, 0.5, 'sine', 0.05, 0.16, 0.8);
  }

  playLevelUp() {
    const chord = [293.66, 369.99, 440.0, 587.33, 739.99];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.65, 'triangle', 0.052, idx * 0.06, 0.78);
    });
  }

  playBossBell() {
    this._playTaiko(0.09, 76);
    this.playTone(146.83, 1.4, 'sine', 0.08, 0, 0.85);
    this.playTone(220.0, 1.1, 'triangle', 0.045, 0.05, 0.85);
  }

  playPlayerHit() {
    this._playTaiko(0.08, 120);
    this.playTone(130, 0.18, 'sawtooth', 0.055, 0, 0.25);
  }

  playGameOver() {
    const notes = [440, 369.99, 329.63, 293.66];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.85, 'sine', 0.06, idx * 0.16, 0.85);
    });
  }

  playDashStroke() {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = ctxGain(this.ctx, 0.07, 0.18, now);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.15);
    osc.connect(gain);
    this._route(gain, 0.5);
    osc.start(now);
    osc.stop(now + 0.2);
    this.playBrushSlash();
  }

  playEvolution() {
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.95, 'triangle', 0.06, idx * 0.075, 0.85);
    });
  }

  playCritical() {
    this.playTone(1046.5, 0.16, 'sine', 0.042, 0, 0.7);
  }

  playAlchemyReaction() {
    this._playKoto(440.0, 0.4, 0.055, true);
    this.playTone(587.33, 0.45, 'sine', 0.052, 0.045, 0.8);
    this.playTone(880.0, 0.55, 'triangle', 0.045, 0.09, 0.85);
  }

  playPurifyChime() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.55, 'sine', 0.055, idx * 0.055, 0.85);
    });
  }

  playChestOpen() {
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.75, idx % 2 === 0 ? 'triangle' : 'sine', 0.058, idx * 0.06, 0.82);
    });
  }

  playFoxfireCast() {
    this.playTone(329.63, 0.28, 'sawtooth', 0.036, 0, 0.5);
    this.playTone(493.88, 0.34, 'triangle', 0.042, 0.06, 0.65);
  }

  playGrandMagnet() {
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.65, 'sine', 0.055, idx * 0.045, 0.85);
    });
  }

  playJackpotStep(stepIdx) {
    const f = this.pentatonic[stepIdx % this.pentatonic.length] * (stepIdx >= 4 ? 1.5 : 1);
    this._playKoto(f, 0.42, 0.06, true);
    this.playTone(f * 1.5, 0.35, 'sine', 0.04, 0.04, 0.75);
  }

  playSchoolAwaken() {
    this._playTaiko(0.075, 82);
    this.playTone(220.0, 1.0, 'sine', 0.065, 0, 0.85);
    this.playTone(329.63, 0.9, 'triangle', 0.055, 0.06, 0.85);
    this.playTone(440.0, 0.95, 'triangle', 0.055, 0.12, 0.85);
    this.playTone(659.25, 1.1, 'sine', 0.05, 0.2, 0.9);
  }

  playPageComplete() {
    const notes = [293.66, 369.99, 440.0, 587.33, 659.25, 880.0];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.95, 'sine', 0.058, idx * 0.08, 0.88);
    });
  }
}

function ctxGain(ctx, peak, duration, now) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(peak, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  return g;
}
