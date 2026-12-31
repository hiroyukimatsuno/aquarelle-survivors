import { PALETTE, rgba } from './palette.js';
import {
  createPaperTexture,
  drawBrushArc,
  drawWatercolorBlob,
  WatercolorStampCache,
  WorldPaintLayer,
} from './watercolor.js';
import { CHARACTERS, ENEMY_TYPES, PASSIVES, SCHOOLS, STAGES, WEAPONS, getWaveConfig } from './data.js';
import { drawPainterPlayer, drawYokaiEnemy } from './characters.js';
import { GamepadController } from './gamepad.js';
import { PigmentAlchemySystem } from './alchemy.js';
import { generateArtworkTitle } from './meta.js';
import { WatercolorPostGL } from './webgl-post.js';
import { CalligraphyCutIn } from './cinematics.js';

const WORLD_SIZE = 2800;

export class AquarelleGame {
  constructor(canvas, audio, callbacks, meta = null, glCanvas = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.glCanvas = glCanvas;
    this.postGL = glCanvas ? new WatercolorPostGL(glCanvas) : null;
    if (this.postGL?.enabled) {
      this.canvas.style.opacity = '0';
      this.glCanvas.style.display = 'block';
    } else if (this.glCanvas) {
      this.glCanvas.style.display = 'none';
    }
    this.cutIn = new CalligraphyCutIn();
    this.audio = audio;
    this.callbacks = callbacks;
    this.meta = meta;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.paperTexture = createPaperTexture(384);
    this.paperPattern = this.ctx.createPattern(this.paperTexture, 'repeat');
    this.stamps = new WatercolorStampCache();
    this.worldPaint = new WorldPaintLayer(WORLD_SIZE, WORLD_SIZE);
    this.alchemy = new PigmentAlchemySystem();

    this.state = 'title'; // 'title' | 'playing' | 'levelup' | 'paused' | 'gameover'
    this.selectedCharacterId = 'traveler';
    this.selectedStageId = 'spring';
    this.keys = new Set();
    this.pointer = { active: false, pointerId: null, startX: 0, startY: 0, x: 0, y: 0 };
    this.gamepad = new GamepadController();
    this.padInput = {
      connected: false,
      moveX: 0,
      moveY: 0,
      dashPressed: false,
      pausePressed: false,
      confirmPressed: false,
      cancelPressed: false,
      navX: 0,
      navY: 0,
    };

    this.lastTime = 0;
    this.rafId = null;

    this.resetState();
    this.handleResize();
    this.bindInputs();
  }

  resetState() {
    const charDef = CHARACTERS[this.selectedCharacterId] || CHARACTERS.traveler;
    const stageDef = STAGES[this.selectedStageId] || STAGES.spring;
    const metaBonuses = this.meta ? this.meta.getBonuses() : { hpBonus: 0, regenBonus: 0 };

    this.elapsed = 0;
    this.kills = 0;
    this.spawnTimer = 0;
    this.eliteTimer = 42;
    this.bossTimer = 110;
    this.blightTimer = 20;
    this.formationTimer = 18;
    this.formationIndex = 0;
    this.rushActiveTimer = 0;
    this.magatamaTimer = 36;
    this.bossCount = 0;
    this.playerInBlight = false;
    this.moveMomentum = 0;
    this.pageNumber = 1;
    this.canvasFill = 0;
    this.pageBonusStacks = 0;
    this.pageFlipFlash = 0;
    this.levelUpCooldown = 0;
    this.timeScale = 1.0;
    this.victoryShown = false;
    this.summerPads = [];
    this.inSummerPad = false;
    this.springWindTimer = 0;
    this.springWindActive = false;
    this.autumnGustTimer = 14;
    if (stageDef.id === 'summer') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const d = 220 + (i % 3) * 260;
        this.summerPads.push({
          x: WORLD_SIZE / 2 + Math.cos(a) * d,
          y: WORLD_SIZE / 2 + Math.sin(a) * d,
          radius: 58,
        });
      }
    }
    this.postGL?.setSeasonTint(stageDef.id);
    this.footstepTimer = 0;
    this.slashSwing = 0;
    this.hitStop = 0;
    this.screenShake = 0;
    this.damageFlash = 0;
    this.bannerText = '';
    this.bannerTimer = 0;

    this.player = {
      x: WORLD_SIZE / 2,
      y: WORLD_SIZE / 2,
      vx: 0,
      vy: 0,
      facingX: 1,
      facingY: 0,
      radius: 16,
      hp: charDef.hp + (metaBonuses.hpBonus || 0),
      maxHp: charDef.hp + (metaBonuses.hpBonus || 0),
      regen: 0.35 + (metaBonuses.regenBonus || 0),
      baseSpeed: charDef.speed,
      charDef,
      cloakColor: charDef.cloakColor,
      brushColor: charDef.brushColor,
      hatRimColor: charDef.hatRimColor,
      knotColor: charDef.knotColor,
      invuln: 0,
      level: 1,
      xp: 0,
      xpToNext: 28,
      weapons: {
        [charDef.startWeapon]: 1,
      },
      passives: {},
      evolutions: new Set(),
      schools: new Set(),
      trail: [],
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: 2.8 * (charDef.dashCdMul || 1),
      dashDirX: 1,
      dashDirY: 0,
      dashHitSet: new Set(),
    };

    this.camera = {
      x: this.player.x,
      y: this.player.y,
    };

    this.weaponTimers = {
      brush_slash: 0.2,
      petal_scatter: 0.5,
      watercolor_bloom: 1.0,
      ink_ribbon: 0.8,
      aquarelle_wave: 1.2,
    };
    this.orbAngle = 0;

    this.enemies = [];
    this.projectiles = [];
    this.enemyProjectiles = [];
    this.slashes = [];
    this.dashStrokes = [];
    this.blooms = [];
    this.ribbons = [];
    this.waves = [];
    this.gems = [];
    this.pickups = [];
    this.magatamas = [];
    this.chests = [];
    this.mirages = [];
    this.spreadingBlooms = [];
    this.goldFlakes = [];
    this.particles = [];
    this.floatingTexts = [];
    this.ambientPetals = [];

    // 画面上を舞う季節の環境粒子（桜・蛍・紅葉・淡雪）
    const ambColors = stageDef.ambientColors || [PALETTE.sakura, PALETTE.cerulean, PALETTE.ochre, PALETTE.moss];
    for (let i = 0; i < 24; i++) {
      this.ambientPetals.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: -12 - Math.random() * 18,
        vy: 10 + Math.random() * 16,
        size: 3 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.4,
        color: ambColors[i % ambColors.length],
        alpha: 0.24 + Math.random() * 0.24,
      });
    }

    this.worldPaint.resetLandscape(stageDef);
    this.alchemy.reset();
  }

  setStage(stageId) {
    if (!STAGES[stageId]) return;
    this.selectedStageId = stageId;
    if (this.state === 'title') {
      this.resetState();
    }
  }

  setCharacter(charId) {
    if (!CHARACTERS[charId]) return;
    this.selectedCharacterId = charId;
    if (this.state === 'title') {
      this.resetState();
    }
  }

  startNewGame(charId, stageId) {
    if (charId && CHARACTERS[charId]) this.selectedCharacterId = charId;
    if (stageId && STAGES[stageId]) this.selectedStageId = stageId;
    const stageDef = STAGES[this.selectedStageId] || STAGES.spring;
    this.audio.unlock();
    this.resetState();
    this.state = 'playing';
    this.audio.startBgm(this.selectedStageId);
    this.audio.setBgmState(this.selectedStageId, 0, false);
    this.showBanner(stageDef.chapter);
    this.emitHud();
  }

  setPaused(paused) {
    if (this.state === 'playing' && paused) {
      this.state = 'paused';
      this.callbacks.onPauseChange?.(true);
    } else if (this.state === 'paused' && !paused) {
      this.state = 'playing';
      this.lastTime = performance.now();
      this.callbacks.onPauseChange?.(false);
    }
  }

  showBanner(text) {
    this.bannerText = text;
    this.bannerTimer = 3.2;
  }

  triggerRippleAtWorld(wx, wy, strength = 1.0) {
    if (!this.postGL?.enabled) return;
    const camX = this.camera.x - this.width / 2;
    const camY = this.camera.y - this.height / 2;
    const uvX = (wx - camX) / Math.max(1, this.width);
    const uvY = (wy - camY) / Math.max(1, this.height);
    if (uvX >= -0.2 && uvX <= 1.2 && uvY >= -0.2 && uvY <= 1.2) {
      this.postGL.addRipple(uvX, uvY, strength);
    }
  }

  triggerDramaticBeat(title, subtitle, seal, accentColor, slowMo = false) {
    this.cutIn.trigger(title, subtitle, seal, accentColor);
    if (slowMo) {
      this.timeScale = 0.24;
      this.postGL?.triggerMonochromeFlash(0.95);
      this.triggerRippleAtWorld(this.player.x, this.player.y, 1.4);
    }
  }

  getStats() {
    const p = this.player.passives;
    const sc = this.player.schools || new Set();
    const ch = this.player.charDef || CHARACTERS.traveler;
    const mb = this.meta
      ? this.meta.getBonuses()
      : { damageBonus: 0, cdMul: 1, xpMul: 1, magnetBonus: 0, speedMul: 1 };
    const jadeActive = this.alchemy.jadeBuffTimer > 0;
    const rapidDamage = sc.has('rapid_stroke') ? this.moveMomentum * 0.3 : 0;
    const pageDamage = this.pageBonusStacks * 0.12;
    const damageMul = 1 + (ch.damageBonus || 0) + (mb.damageBonus || 0) + rapidDamage + pageDamage + (p.fine_brush || 0) * 0.18;
    const cooldownMul = Math.max(
      0.3,
      Math.pow(0.89, p.spring_water || 0) *
        (mb.cdMul || 1) *
        (jadeActive ? 0.82 : 1) *
        (this.inSummerPad ? 0.75 : 1) *
        (sc.has('rapid_stroke') ? 0.8 : 1)
    );
    const areaMul = 1 + (ch.areaBonus || 0) + (p.wide_palette || 0) * 0.16;
    const speed =
      this.player.baseSpeed *
      (mb.speedMul || 1) *
      (sc.has('rapid_stroke') ? 1.15 : 1) *
      (this.springWindActive ? 1.25 : 1) *
      (1 + (p.swift_step || 0) * 0.12) *
      (jadeActive ? 1.16 : 1) *
      (this.playerInBlight ? 0.78 : 1);
    const magnet = 105 * (1 + (ch.magnetBonus || 0) + (mb.magnetBonus || 0) + (p.pigment_magnet || 0) * 0.38);
    const xpMul = (mb.xpMul || 1) * (sc.has('gilded_fortune') ? 1.35 : 1);
    const knockbackMul = sc.has('heavy_ink') ? 1.5 : 1;
    return { damageMul, cooldownMul, areaMul, speed, magnet, xpMul, knockbackMul };
  }

  bindInputs() {
    window.addEventListener('resize', () => this.handleResize());
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (k === 'p') {
        if (this.state === 'playing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
        return;
      }
      if ((k === ' ' || k === 'shift') && this.state === 'playing') {
        this.triggerDash();
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.state === 'playing') {
        this.triggerDash();
      }
    });

    const onPointerDown = (e) => {
      if (this.state !== 'playing') return;
      if (e.button === 2) {
        this.triggerDash();
        return;
      }
      if (this.pointer.active) return;
      this.audio.unlock();
      this.pointer.active = true;
      this.pointer.pointerId = e.pointerId;
      this.pointer.startX = e.clientX;
      this.pointer.startY = e.clientY;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
    };
    const onPointerMove = (e) => {
      if (!this.pointer.active || e.pointerId !== this.pointer.pointerId) return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
    };
    const onPointerUp = (e) => {
      if (!this.pointer.active || e.pointerId !== this.pointer.pointerId) return;
      this.pointer.active = false;
      this.pointer.pointerId = null;
    };

    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  handleResize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.postGL?.enabled) {
      this.postGL.resize(this.canvas.width, this.canvas.height);
      this.glCanvas.style.width = `${this.width}px`;
      this.glCanvas.style.height = `${this.height}px`;
    }
  }

  triggerDash() {
    const p = this.player;
    if (this.state !== 'playing' || p.dashCooldown > 0 || p.dashTimer > 0) return;
    const stats = this.getStats();

    this.audio.unlock();
    this.audio.playDashStroke();

    p.dashTimer = 0.22;
    const dashMul = (this.player.charDef?.dashCdMul || 1) * (p.schools.has('mirage_dash') ? 0.65 : 1);
    p.dashMaxCooldown = Math.max(0.85, 2.8 * dashMul * stats.cooldownMul);
    p.dashCooldown = p.dashMaxCooldown;

    // 縮地分身流：ダッシュ開始地点に3秒残る「墨分身」を生成！
    if (p.schools.has('mirage_dash')) {
      this.mirages.push({
        x: p.x,
        y: p.y,
        life: 3.2,
        maxLife: 3.2,
        slashTimer: 0.12,
      });
    }
    p.invuln = Math.max(p.invuln, 0.34);
    p.dashDirX = p.facingX || 1;
    p.dashDirY = p.facingY || 0;
    p.dashHitSet = new Set();

    this.dashStrokes.push({
      points: [{ x: p.x, y: p.y }],
      life: 0.45,
      maxLife: 0.45,
    });
    this.screenShake = Math.max(this.screenShake, 4);
  }

  startLoop() {
    this.lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      this.padInput = this.gamepad.poll(dt);
      this.callbacks.onGamepadStatus?.(this.padInput.connected);

      if (this.padInput.pausePressed) {
        if (this.state === 'playing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
      } else if (this.state !== 'playing') {
        if (
          this.padInput.navX !== 0 ||
          this.padInput.navY !== 0 ||
          this.padInput.confirmPressed ||
          this.padInput.cancelPressed
        ) {
          this.callbacks.onGamepadUI?.(this.padInput);
        }
      }

      this.postGL?.update(dt);
      this.cutIn.update(dt);
      if (this.timeScale < 1.0) {
        this.timeScale = Math.min(1.0, this.timeScale + dt * 1.45);
      }

      if (this.state === 'playing') {
        const hasBoss = this.enemies.some((e) => e.isBoss);
        const bgmIntensity = hasBoss ? 2 : this.rushActiveTimer > 0 || this.elapsed > 55 ? 1 : 0;
        this.audio.setBgmState(this.selectedStageId, bgmIntensity, false);
        if (this.padInput.dashPressed) {
          this.triggerDash();
        }
        if (this.hitStop > 0) {
          this.hitStop -= dt;
        } else {
          this.update(dt * this.timeScale);
        }
      } else {
        if (
          this.state === 'paused' ||
          this.state === 'levelup' ||
          this.state === 'chest' ||
          this.state === 'school' ||
          this.state === 'page_complete' ||
          this.state === 'victory'
        ) {
          this.audio.setBgmState(this.selectedStageId, this.audio.bgmIntensity, true);
        }
        this.updateAmbient(dt);
      }
      this.render();
      if (this.postGL?.enabled) {
        this.postGL.present(this.canvas, this.elapsed);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  updateAmbient(dt) {
    for (const pt of this.ambientPetals) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
      if (pt.x < -20) pt.x = this.width + 20;
      if (pt.y > this.height + 20) pt.y = -20;
    }
  }

  update(dt) {
    this.elapsed += dt;
    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    if (this.rushActiveTimer > 0) this.rushActiveTimer = Math.max(0, this.rushActiveTimer - dt);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    if (this.pageFlipFlash > 0) this.pageFlipFlash = Math.max(0, this.pageFlipFlash - dt * 1.8);
    if (this.slashSwing > 0) this.slashSwing = Math.max(0, this.slashSwing - dt * 5.5);
    if (this.levelUpCooldown > 0) this.levelUpCooldown = Math.max(0, this.levelUpCooldown - dt);

    this.updateAmbient(dt);
    this.updateSeasonGimmick(dt);
    const alchemyState = this.alchemy.update(dt, this);
    this.playerInBlight = alchemyState.playerInBlight;
    this.updatePlayer(dt);
    this.updateMirages(dt);
    this.updateSpawning(dt);
    this.updateWeapons(dt);
    this.updateProjectiles(dt);
    this.updateEnemyProjectiles(dt);
    this.updateBlooms(dt);
    this.updateSlashesAndWaves(dt);
    this.updateEnemies(dt);
    this.updateGemsAndPickups(dt);
    this.updateParticles(dt);

    // カメラの滑らかな追従
    const lerp = 1 - Math.exp(-8 * dt);
    this.camera.x += (this.player.x - this.camera.x) * lerp;
    this.camera.y += (this.player.y - this.camera.y) * lerp;

    // 連続啓示防止クールダウンが明けたら、溜まっているレベルアップを静かに開く
    if (this.state === 'playing' && this.levelUpCooldown <= 0 && this.player.xp >= this.player.xpToNext) {
      this.processPendingLevelUp();
    }

    this.emitHud();
  }

  updatePlayer(dt) {
    const p = this.player;
    const stats = this.getStats();

    let mx = 0;
    let my = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;

    if (mx === 0 && my === 0 && this.padInput.connected) {
      mx = this.padInput.moveX;
      my = this.padInput.moveY;
    }

    if (mx === 0 && my === 0 && this.pointer.active) {
      const dx = this.pointer.x - this.pointer.startX;
      const dy = this.pointer.y - this.pointer.startY;
      const d = Math.hypot(dx, dy);
      const maxStickR = 54;
      if (d > 8) {
        const mag = Math.min(1, d / maxStickR);
        mx = (dx / d) * mag;
        my = (dy / d) * mag;
      }
    }

    const len = Math.hypot(mx, my);
    if (len > 0) {
      const norm = len > 1 ? len : 1;
      mx /= norm;
      my /= norm;
      p.facingX = mx / (len > 1 ? 1 : len);
      p.facingY = my / (len > 1 ? 1 : len);
    }

    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const winterBoost = this.selectedStageId === 'winter' ? 1.35 : 1.0;
      const dashSpeed = stats.speed * 3.45 * winterBoost;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      p.x = Math.max(64, Math.min(WORLD_SIZE - 64, p.x + p.vx * dt));
      p.y = Math.max(64, Math.min(WORLD_SIZE - 64, p.y + p.vy * dt));

      const activeStroke = this.dashStrokes[this.dashStrokes.length - 1];
      if (activeStroke) {
        activeStroke.points.push({ x: p.x, y: p.y });
      }
      this.worldPaint.paintFootstep(p.x, p.y, PALETTE.indigo, 0.14);
      // 縮地の一筆は墨蝕を勢いよく塗り替え、藍の湿った絵具も残す
      this.alchemy.paintOverBlight(p.x, p.y, 48, 22, this);
      if (Math.random() < 0.25) {
        this.alchemy.addWetPigment(p.x, p.y, 44, 'blue', this);
      }

      // すり抜けた敵に一筆ダメージ
      const dashDmg = 28 * stats.damageMul;
      for (const e of this.enemies) {
        if (p.dashHitSet.has(e)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius + 20) {
          p.dashHitSet.add(e);
          this.damageEnemy(e, dashDmg, p.dashDirX * 180, p.dashDirY * 180, PALETTE.ultramarine, false);
        }
      }
    } else {
      p.vx = mx * stats.speed;
      p.vy = my * stats.speed;
      p.x = Math.max(64, Math.min(WORLD_SIZE - 64, p.x + p.vx * dt));
      p.y = Math.max(64, Math.min(WORLD_SIZE - 64, p.y + p.vy * dt));
    }

    if (p.invuln > 0) p.invuln -= dt;

    // 自然回復
    if (p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
    }

    // 筆の軌跡＆足跡＆移動勢い（連筆疾風流用）
    if (len > 0) {
      this.moveMomentum = Math.min(1, this.moveMomentum + dt * 0.45);
      p.trail.push({ x: p.x, y: p.y, life: 0.45, maxLife: 0.45 });
      if (p.trail.length > 26) p.trail.shift();

      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.14;
        this.worldPaint.paintFootstep(p.x, p.y, PALETTE.ultramarine, 0.055);
      }
    } else {
      this.moveMomentum = Math.max(0, this.moveMomentum - dt * 0.9);
    }
    for (let i = p.trail.length - 1; i >= 0; i--) {
      p.trail[i].life -= dt;
      if (p.trail[i].life <= 0) p.trail.splice(i, 1);
    }
  }

  // 季節別の空間ギミック更新
  updateSeasonGimmick(dt) {
    const stageId = this.selectedStageId;
    this.inSummerPad = false;
    this.springWindActive = false;

    if (stageId === 'spring') {
      // 春：桜吹雪の追い風（16秒周期で6秒間追い風）
      this.springWindTimer = (this.springWindTimer + dt) % 16;
      if (this.springWindTimer > 10) {
        this.springWindActive = true;
      }
    } else if (stageId === 'summer') {
      // 夏：清涼の蓮葉パッドの上でクールダウン-25%＆微回復
      for (const pad of this.summerPads) {
        if (Math.hypot(this.player.x - pad.x, this.player.y - pad.y) < pad.radius) {
          this.inSummerPad = true;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2.5 * dt);
          break;
        }
      }
    } else if (stageId === 'autumn') {
      // 秋：紅葉の烈風（14秒ごとに近くの妖へ朱の顔料を付与！）
      this.autumnGustTimer -= dt;
      if (this.autumnGustTimer <= 0) {
        this.autumnGustTimer = 14;
        const targets = this.enemies.slice(0, 4);
        for (const e of targets) {
          this.alchemy.addWetPigment(e.x, e.y, 44, 'red', this);
        }
        this.showBanner('紅葉の烈風 — 紙面に朱色が舞う！');
      }
    }
  }

  // 縮地分身流：墨分身の自動筆閃
  updateMirages(dt) {
    if (this.mirages.length === 0) return;
    const stats = this.getStats();
    for (let i = this.mirages.length - 1; i >= 0; i--) {
      const m = this.mirages[i];
      m.life -= dt;
      m.slashTimer -= dt;
      if (m.slashTimer <= 0) {
        m.slashTimer = 0.72 * stats.cooldownMul;
        const r = 95 * stats.areaMul;
        const a = Math.random() * Math.PI * 2;
        this.slashes.push({
          x: m.x,
          y: m.y,
          angle: a,
          radius: r,
          arcSpan: Math.PI * 1.4,
          life: 0.24,
          maxLife: 0.24,
          color: PALETTE.inkDeep,
          goldTrim: false,
        });
        for (const e of this.enemies) {
          if (Math.hypot(e.x - m.x, e.y - m.y) < r + e.radius) {
            this.damageEnemy(e, 34 * stats.damageMul, 0, 0, PALETTE.ultramarine, false);
          }
        }
      }
      if (m.life <= 0) this.mirages.splice(i, 1);
    }
  }

  // 百鬼の編隊ラッシュ（円陣包囲・横一閃行進・四方鬼火陣）
  spawnFormation(hpScale) {
    const pattern = this.formationIndex % 3;
    this.formationIndex += 1;
    this.rushActiveTimer = 8.5;

    const placeEnemy = (typeId, wx, wy) => {
      const def = ENEMY_TYPES[typeId];
      const maxHp = Math.round(def.hp * hpScale);
      const x = Math.max(70, Math.min(WORLD_SIZE - 70, wx));
      const y = Math.max(70, Math.min(WORLD_SIZE - 70, wy));
      this.enemies.push({
        typeId,
        def,
        x,
        y,
        vx: 0,
        vy: 0,
        radius: def.radius,
        hp: maxHp,
        maxHp,
        speed: def.speed * 1.05,
        damage: def.damage,
        xp: def.xp,
        isElite: false,
        isBoss: false,
        hitFlash: 0,
        slowTimer: 0,
        variant: Math.floor(Math.random() * 4),
        phase: Math.random() * Math.PI * 2,
        bossSkillTimer: 0,
        bossSkillIndex: 0,
        bossWindup: 0,
        bossDashTimer: 0,
        bossDashX: 0,
        bossDashY: 0,
      });
    };

    if (pattern === 0) {
      // 百鬼円陣（24体の360度大包囲網）
      const count = 24;
      const rad = Math.min(this.width, this.height) * 0.45 + 95;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        placeEnemy(i % 2 === 0 ? 'ink_wisp' : 'vermilion_ember', this.player.x + Math.cos(a) * rad, this.player.y + Math.sin(a) * rad);
      }
      this.showBanner('百鬼円陣 — 24体の大包囲網を斬り拓け！');
    } else if (pattern === 1) {
      // 横一閃の百鬼夜行（左右から24体の大波）
      const rows = 8;
      const halfW = this.width * 0.54 + 45;
      for (let i = 0; i < rows; i++) {
        const oy = (i - (rows - 1) / 2) * 56;
        const t = this.elapsed > 45 ? 'crimson_thorn' : 'wisteria_moth';
        placeEnemy(t, this.player.x - halfW, this.player.y + oy);
        placeEnemy(t, this.player.x + halfW, this.player.y + oy);
        if (i % 2 === 0) {
          placeEnemy('ink_wisp', this.player.x - halfW - 44, this.player.y + oy);
          placeEnemy('ink_wisp', this.player.x + halfW + 44, this.player.y + oy);
        }
      }
      this.showBanner('百鬼夜行 — 左右より押し寄せる大群の波！');
    } else {
      // V字突撃隊（前方＆四方から24体の大襲来）
      const dirA = Math.atan2(this.player.facingY || 0, this.player.facingX || 1);
      const baseDist = Math.min(this.width, this.height) * 0.46 + 90;
      for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const rank = Math.floor(i / 2);
        const ang = dirA + side * (0.14 + rank * 0.11);
        const dist = baseDist + rank * 26;
        placeEnemy(
          rank % 3 === 0 ? 'moss_golem' : 'vermilion_ember',
          this.player.x + Math.cos(ang) * dist,
          this.player.y + Math.sin(ang) * dist
        );
      }
      for (let k = 0; k < 8; k++) {
        const a = dirA + Math.PI + (k - 3.5) * 0.25;
        placeEnemy('ink_wisp', this.player.x + Math.cos(a) * baseDist, this.player.y + Math.sin(a) * baseDist);
      }
      this.showBanner('百鬼突撃陣 — 縮地と混色で一掃せよ！');
    }
    this.audio.playBossBell();
  }

  updateSpawning(dt) {
    const wave = getWaveConfig(this.elapsed);
    this.spawnTimer -= dt;

    if (this.spawnTimer <= 0 && this.enemies.length < wave.maxEnemies) {
      this.spawnTimer = wave.spawnInterval;
      const pack = wave.packSize || 2;
      const clusterAngle = Math.random() * Math.PI * 2;
      const clusterDist = Math.hypot(this.width, this.height) * 0.54 + 50;
      const cx = this.player.x + Math.cos(clusterAngle) * clusterDist;
      const cy = this.player.y + Math.sin(clusterAngle) * clusterDist;
      const typeId = this.pickWeighted(wave.pool);

      for (let i = 0; i < pack && this.enemies.length < wave.maxEnemies; i++) {
        const ox = (Math.random() - 0.5) * 95;
        const oy = (Math.random() - 0.5) * 95;
        this.spawnEnemyAt(typeId, wave.hpScale, false, cx + ox, cy + oy);
      }
    }

    // エリート敵
    this.eliteTimer -= dt;
    if (this.eliteTimer <= 0) {
      this.eliteTimer = 44;
      const elitePool = this.elapsed < 65 ? 'moss_golem' : 'crimson_thorn';
      this.spawnEnemy(elitePool, wave.hpScale * 2.6, true);
      this.showBanner('金縁の大妖が現れた');
    }

    // ボス敵（第1幕は金泥の九尾、第2幕以降は各季節の専用最終大ボス！）
    this.bossTimer -= dt;
    if (this.bossTimer <= 0) {
      this.bossCount += 1;
      this.bossTimer = 105;
      const stageDef = STAGES[this.selectedStageId] || STAGES.spring;
      const bossId = this.bossCount === 1 ? 'gilded_monarch' : stageDef.bossId || 'gilded_monarch';
      const bossDef = ENEMY_TYPES[bossId];
      this.spawnEnemy(bossId, 1 + (this.bossCount - 1) * 0.6, false);
      this.triggerDramaticBeat(
        `${bossDef.name}、降臨`,
        `第${this.bossCount}幕 — ${stageDef.name}`,
        '妖',
        bossDef.color,
        false
      );
      this.audio.playBossBell();
    }

    // 墨蝕（紙を黒く蝕む呪い）の定期出現
    this.blightTimer -= dt;
    if (this.blightTimer <= 0) {
      this.blightTimer = Math.max(10, 17 - this.elapsed * 0.025);
      const a = Math.random() * Math.PI * 2;
      const dist = 160 + Math.random() * 190;
      const bx = Math.max(110, Math.min(WORLD_SIZE - 110, this.player.x + Math.cos(a) * dist));
      const by = Math.max(110, Math.min(WORLD_SIZE - 110, this.player.y + Math.sin(a) * dist));
      this.alchemy.spawnBlight(bx, by, 76);
    }

    // 百鬼の編隊ラッシュ（24秒ごと）
    this.formationTimer -= dt;
    if (this.formationTimer <= 0) {
      this.formationTimer = 24;
      this.spawnFormation(wave.hpScale);
    }

    // 全回収の勾玉（Grand Magnet Magatama）定期出現
    this.magatamaTimer -= dt;
    if (this.magatamaTimer <= 0) {
      const hasFortune = this.player.schools.has('gilded_fortune');
      this.magatamaTimer = hasFortune ? 21 : 40;
      const a = Math.random() * Math.PI * 2;
      const dist = 200 + Math.random() * 140;
      const mx = Math.max(100, Math.min(WORLD_SIZE - 100, this.player.x + Math.cos(a) * dist));
      const my = Math.max(100, Math.min(WORLD_SIZE - 100, this.player.y + Math.sin(a) * dist));
      this.magatamas.push({ x: mx, y: my, life: 45 });
    }
  }

  pickWeighted(pool) {
    const total = pool.reduce((sum, item) => sum + item.weight, 0);
    let r = Math.random() * total;
    for (const item of pool) {
      r -= item.weight;
      if (r <= 0) return item.type;
    }
    return pool[0].type;
  }

  spawnEnemy(typeId, hpScale, isElite) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.hypot(this.width, this.height) * 0.56 + 60;
    const x = this.player.x + Math.cos(angle) * dist;
    const y = this.player.y + Math.sin(angle) * dist;
    this.spawnEnemyAt(typeId, hpScale, isElite, x, y);
  }

  spawnEnemyAt(typeId, hpScale, isElite, rawX, rawY) {
    const def = ENEMY_TYPES[typeId];
    this.meta?.recordEnemy?.(typeId);
    const x = Math.max(70, Math.min(WORLD_SIZE - 70, rawX));
    const y = Math.max(70, Math.min(WORLD_SIZE - 70, rawY));

    const maxHp = Math.round(def.hp * hpScale);
    this.enemies.push({
      typeId,
      def,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: def.radius * (isElite ? 1.32 : 1),
      hp: maxHp,
      maxHp,
      speed: def.speed * (isElite ? 1.08 : 1),
      damage: Math.round(def.damage * (isElite ? 1.35 : 1)),
      xp: def.xp * (isElite ? 5 : 1),
      isElite,
      isBoss: !!def.isBoss,
      hitFlash: 0,
      slowTimer: 0,
      variant: Math.floor(Math.random() * 4),
      phase: Math.random() * Math.PI * 2,
      bossSkillTimer: def.isBoss ? 3.2 : 0,
      bossSkillIndex: 0,
      bossWindup: 0,
      bossDashTimer: 0,
      bossDashX: 0,
      bossDashY: 0,
    });
  }

  updateWeapons(dt) {
    const w = this.player.weapons;
    const ev = this.player.evolutions;
    const stats = this.getStats();

    // 1. 筆閃 / 龍墨・天翔筆閃
    if (w.brush_slash) {
      this.weaponTimers.brush_slash -= dt;
      if (this.weaponTimers.brush_slash <= 0) {
        const lv = w.brush_slash;
        const evolved = ev.has('brush_slash');
        const baseCd = evolved ? 0.72 : lv >= 4 ? 0.92 : 1.15;
        this.weaponTimers.brush_slash = baseCd * stats.cooldownMul;
        this.fireBrushSlash(lv, stats, evolved);
      }
    }

    // 2. 彩滴 / 極彩万華鏡 - 常時旋回
    if (w.pigment_orbs) {
      const lv = w.pigment_orbs;
      const evolved = ev.has('pigment_orbs');
      const rotSpeed = evolved ? 4.1 : 2.15 + lv * 0.28;
      this.orbAngle += rotSpeed * dt;
      const count = evolved ? 6 : lv === 1 ? 2 : lv === 2 ? 3 : lv === 3 ? 3 : lv === 4 ? 4 : 5;
      const orbitR = (evolved ? 112 : 76 + (lv >= 3 ? 16 : 0)) * stats.areaMul;
      const orbR = (evolved ? 21 : 13 + (lv >= 3 ? 4 : 0)) * stats.areaMul;
      const dmg = (evolved ? 56 : 14 + lv * 6) * stats.damageMul;

      for (let i = 0; i < count; i++) {
        const a = this.orbAngle + (i / count) * Math.PI * 2;
        const ox = this.player.x + Math.cos(a) * orbitR;
        const oy = this.player.y + Math.sin(a) * orbitR;

        for (const e of this.enemies) {
          if (e.orbCooldown && e.orbCooldown > 0) continue;
          const d = Math.hypot(e.x - ox, e.y - oy);
          if (d < e.radius + orbR) {
            this.damageEnemy(e, dmg, Math.cos(a) * (evolved ? 220 : 140), Math.sin(a) * (evolved ? 220 : 140), PALETTE.wisteria, evolved);
            e.orbCooldown = evolved ? 0.16 : 0.28;
          }
        }
      }
    }

    // 3. 花吹雪 / 百花繚乱・桜嵐
    if (w.petal_scatter) {
      this.weaponTimers.petal_scatter -= dt;
      if (this.weaponTimers.petal_scatter <= 0) {
        const lv = w.petal_scatter;
        const evolved = ev.has('petal_scatter');
        const baseCd = evolved ? 0.42 : lv >= 4 ? 0.62 : 0.85;
        this.weaponTimers.petal_scatter = baseCd * stats.cooldownMul;
        this.firePetalScatter(lv, stats, evolved);
      }
    }

    // 4. 滲みの池 / 極楽蓮華の沼
    if (w.watercolor_bloom) {
      this.weaponTimers.watercolor_bloom -= dt;
      if (this.weaponTimers.watercolor_bloom <= 0) {
        const lv = w.watercolor_bloom;
        const evolved = ev.has('watercolor_bloom');
        this.weaponTimers.watercolor_bloom = (evolved ? 2.1 : 2.6) * stats.cooldownMul;
        this.fireWatercolorBloom(lv, stats, evolved);
      }
    }

    // 5. 墨雷 / 建御雷・金墨閃
    if (w.ink_ribbon) {
      this.weaponTimers.ink_ribbon -= dt;
      if (this.weaponTimers.ink_ribbon <= 0) {
        const lv = w.ink_ribbon;
        const evolved = ev.has('ink_ribbon');
        const baseCd = evolved ? 1.15 : lv >= 3 ? 1.55 : 1.95;
        this.weaponTimers.ink_ribbon = baseCd * stats.cooldownMul;
        this.fireInkRibbon(lv, stats, evolved);
      }
    }

    // 6. 彩風の波紋 / 山水大波紋
    if (w.aquarelle_wave) {
      this.weaponTimers.aquarelle_wave -= dt;
      if (this.weaponTimers.aquarelle_wave <= 0) {
        const lv = w.aquarelle_wave;
        const evolved = ev.has('aquarelle_wave');
        const baseCd = evolved ? 1.65 : lv >= 3 ? 2.1 : 2.7;
        this.weaponTimers.aquarelle_wave = baseCd * stats.cooldownMul;
        this.fireAquarelleWave(lv, stats, evolved);
      }
    }
  }

  fireBrushSlash(lv, stats, evolved = false) {
    const baseAngle = Math.atan2(this.player.facingY, this.player.facingX);
    const radius = (evolved ? 175 : 92 + lv * 12) * stats.areaMul;
    const arcSpan = Math.PI * (evolved ? 1.05 : 0.72 + (lv >= 2 ? 0.14 : 0));
    const dmg = (evolved ? 105 : 28 + lv * 11) * stats.damageMul;
    const directions = evolved || lv >= 3 ? [baseAngle, baseAngle + Math.PI] : [baseAngle];

    this.slashSwing = 1.0;
    this.audio.playBrushSlash();

    for (const dir of directions) {
      const slash = {
        x: this.player.x,
        y: this.player.y,
        angle: dir,
        radius,
        arcSpan,
        life: evolved ? 0.3 : 0.24,
        maxLife: evolved ? 0.3 : 0.24,
        color: evolved || lv >= 5 ? PALETTE.indigo : PALETTE.ultramarine,
        goldTrim: evolved || lv >= 5,
      };
      this.slashes.push(slash);

      // 筆閃の先に藍の湿った絵具を落とし、墨蝕も塗り替える
      const tipX = this.player.x + Math.cos(dir) * radius * 0.72;
      const tipY = this.player.y + Math.sin(dir) * radius * 0.72;
      this.alchemy.addWetPigment(tipX, tipY, 46, 'blue', this);

      for (const e of this.enemies) {
        const dx = e.x - this.player.x;
        const dy = e.y - this.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > radius + e.radius + 14) continue;
        const ea = Math.atan2(dy, dx);
        let diff = ea - dir;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) <= arcSpan * 0.56) {
          const kb = evolved ? 250 : 190;
          const nx = dist > 0.1 ? dx / dist : Math.cos(dir);
          const ny = dist > 0.1 ? dy / dist : Math.sin(dir);
          this.damageEnemy(e, dmg, nx * kb, ny * kb, slash.color, evolved);
        }
      }
    }

    // 極意「龍墨・天翔筆閃」：前方へ貫通する龍墨の斬撃波を追加発射
    if (evolved) {
      this.projectiles.push({
        x: this.player.x + Math.cos(baseAngle) * 24,
        y: this.player.y + Math.sin(baseAngle) * 24,
        vx: Math.cos(baseAngle) * 520,
        vy: Math.sin(baseAngle) * 520,
        radius: 28 * stats.areaMul,
        damage: dmg * 0.85,
        pierce: 99,
        hitIds: new Set(),
        life: 0.9,
        rot: baseAngle,
        color: PALETTE.indigo,
        kind: 'dragon_wave',
        evolved: true,
      });
    }
  }

  firePetalScatter(lv, stats, evolved = false) {
    const count = evolved ? 7 : lv === 1 ? 2 : lv === 2 ? 3 : lv === 3 ? 3 : lv === 4 ? 4 : 5;
    const pierce = evolved ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    const dmg = (evolved ? 52 : 18 + lv * 6) * stats.damageMul;

    const sorted = [...this.enemies].sort(
      (a, b) =>
        Math.hypot(a.x - this.player.x, a.y - this.player.y) -
        Math.hypot(b.x - this.player.x, b.y - this.player.y)
    );

    if (sorted.length === 0) return;
    this.audio.playPetalShot();

    for (let i = 0; i < count; i++) {
      const target = sorted[i % Math.min(sorted.length, count)];
      const baseA = Math.atan2(target.y - this.player.y, target.x - this.player.x);
      const spread = (i - (count - 1) / 2) * (evolved ? 0.16 : 0.14);
      const a = baseA + spread;
      const speed = evolved ? 500 : 430;
      this.projectiles.push({
        x: this.player.x,
        y: this.player.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: (evolved ? 11 : 9) * stats.areaMul,
        damage: dmg,
        pierce,
        hitIds: new Set(),
        life: 1.5,
        rot: a,
        color: evolved && i % 3 === 0 ? PALETTE.gold : i % 2 === 0 ? PALETTE.crimson : PALETTE.sakura,
        kind: 'petal',
        canSplit: evolved,
        evolved,
      });
    }
  }

  fireWatercolorBloom(lv, stats, evolved = false) {
    if (this.enemies.length === 0) return;
    const count = evolved ? 3 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    const radius = (evolved ? 132 : 68 + lv * 10) * stats.areaMul;
    const duration = evolved ? 5.6 : 3.2 + lv * 0.45;
    const tickDmg = (evolved ? 42 : 11 + lv * 5) * stats.damageMul;

    this.audio.playBloomDrop();

    for (let i = 0; i < count; i++) {
      const target = this.enemies[Math.floor(Math.random() * this.enemies.length)];
      const bx = target.x + (Math.random() - 0.5) * 40;
      const by = target.y + (Math.random() - 0.5) * 40;
      const col = evolved ? (i % 2 === 0 ? PALETTE.viridian : PALETTE.sakura) : i % 2 === 0 ? PALETTE.viridian : PALETTE.cerulean;
      this.blooms.push({
        x: bx,
        y: by,
        radius,
        maxRadius: radius,
        life: duration,
        maxLife: duration,
        tickTimer: 0,
        damage: tickDmg,
        color: col,
        seed: Math.floor(Math.random() * 100000),
        evolved,
      });
      this.worldPaint.paintSplash(bx, by, radius * 0.78, col, evolved ? 0.18 : 0.14, evolved ? 4 : 2);
      this.alchemy.addWetPigment(bx, by, Math.min(68, radius * 0.7), 'green', this);
    }
  }

  fireInkRibbon(lv, stats, evolved = false) {
    if (this.enemies.length === 0) return;
    const chains = evolved ? 12 : lv === 1 ? 3 : lv === 2 ? 4 : lv === 3 ? 4 : lv === 4 ? 5 : 7;
    const dmg = (evolved ? 92 : 30 + lv * 11) * stats.damageMul;
    const maxRange = (evolved ? 460 : 360) * stats.areaMul;

    const hitSet = new Set();
    const points = [{ x: this.player.x, y: this.player.y }];
    let currX = this.player.x;
    let currY = this.player.y;

    for (let c = 0; c < chains; c++) {
      let nearest = null;
      let bestDist = maxRange;
      for (const e of this.enemies) {
        if (hitSet.has(e)) continue;
        const d = Math.hypot(e.x - currX, e.y - currY);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (!nearest) break;
      hitSet.add(nearest);
      points.push({ x: nearest.x, y: nearest.y });
      this.damageEnemy(nearest, dmg, 0, 0, PALETTE.gold, evolved);
      this.alchemy.addWetPigment(nearest.x, nearest.y, 44, 'gold', this);

      // 極意「建御雷・金墨閃」：着弾点に雷紋の小範囲爆発
      if (evolved) {
        this.waves.push({
          x: nearest.x,
          y: nearest.y,
          radius: 10,
          maxRadius: 68 * stats.areaMul,
          delay: 0,
          damage: dmg * 0.4,
          knockback: 80,
          hitSet: new Set([nearest]),
          color: PALETTE.gold,
          evolved: true,
        });
      }

      currX = nearest.x;
      currY = nearest.y;
    }

    if (points.length > 1) {
      this.audio.playInkThunder();
      this.ribbons.push({
        points,
        life: evolved ? 0.42 : 0.32,
        maxLife: evolved ? 0.42 : 0.32,
        gold: evolved || lv >= 3,
        evolved,
      });
    }
  }

  fireAquarelleWave(lv, stats, evolved = false) {
    const maxRadius = (evolved ? 285 : 150 + lv * 22) * stats.areaMul;
    const dmg = (evolved ? 70 : 20 + lv * 8) * stats.damageMul;
    const wavesToSpawn = evolved ? 3 : lv >= 5 ? 2 : 1;
    const colors = evolved ? [PALETTE.ultramarine, PALETTE.vermilion, PALETTE.gold] : [PALETTE.ochre, PALETTE.sakura];

    this.audio.playWaveChime();

    for (let i = 0; i < wavesToSpawn; i++) {
      this.waves.push({
        x: this.player.x,
        y: this.player.y,
        radius: 18,
        maxRadius: maxRadius * (1 + i * 0.14),
        delay: i * 0.14,
        damage: dmg,
        knockback: (evolved ? 340 : 220 + lv * 25),
        hitSet: new Set(),
        color: colors[i % colors.length],
        evolved,
      });
    }
    if (evolved) {
      this.worldPaint.paintSplash(this.player.x, this.player.y, 75, PALETTE.gold, 0.12, 4);
    }
    this.alchemy.addWetPigment(this.player.x, this.player.y, 58, 'gold', this);
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.kind !== 'dragon_wave') {
        pr.rot += dt * 7;
      }

      let alive = pr.life > 0;
      if (alive) {
        for (const e of this.enemies) {
          if (pr.hitIds.has(e)) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + pr.radius) {
            pr.hitIds.add(e);
            const sp = Math.hypot(pr.vx, pr.vy) || 1;
            this.damageEnemy(e, pr.damage, (pr.vx / sp) * 90, (pr.vy / sp) * 90, pr.color, !!pr.evolved);
            if (pr.kind === 'petal') {
              this.alchemy.addWetPigment(e.x, e.y, 42, 'red', this);
            } else if (pr.kind === 'dragon_wave') {
              this.alchemy.addWetPigment(e.x, e.y, 52, 'blue', this);
            }

            // 極意「百花繚乱・桜嵐」：命中時に2枚の小花へ分裂
            if (pr.canSplit) {
              pr.canSplit = false;
              for (const offset of [-0.55, 0.55]) {
                const a = Math.atan2(pr.vy, pr.vx) + offset;
                this.projectiles.push({
                  x: pr.x,
                  y: pr.y,
                  vx: Math.cos(a) * 420,
                  vy: Math.sin(a) * 420,
                  radius: pr.radius * 0.72,
                  damage: pr.damage * 0.65,
                  pierce: 2,
                  hitIds: new Set([e]),
                  life: 0.65,
                  rot: a,
                  color: PALETTE.sakura,
                  kind: 'petal',
                  canSplit: false,
                  evolved: true,
                });
              }
            }

            pr.pierce -= 1;
            if (pr.pierce <= 0) {
              alive = false;
              break;
            }
          }
        }
      }
      if (!alive) this.projectiles.splice(i, 1);
    }
  }

  updateBlooms(dt) {
    for (let i = this.blooms.length - 1; i >= 0; i--) {
      const b = this.blooms[i];
      b.life -= dt;
      b.tickTimer -= dt;
      if (b.tickTimer <= 0) {
        b.tickTimer = 0.38;
        for (const e of this.enemies) {
          if (Math.hypot(e.x - b.x, e.y - b.y) < b.radius + e.radius * 0.7) {
            this.damageEnemy(e, b.damage, 0, 0, b.color, !!b.evolved);
            e.slowTimer = b.evolved ? 0.9 : 0.6;
          }
        }
        // 極意「極楽蓮華の沼」：上に立つ絵師を微回復
        if (b.evolved && Math.hypot(this.player.x - b.x, this.player.y - b.y) < b.radius) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1.8);
        }
      }
      if (b.life <= 0) this.blooms.splice(i, 1);
    }
  }

  updateSlashesAndWaves(dt) {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }

    for (let i = this.dashStrokes.length - 1; i >= 0; i--) {
      this.dashStrokes[i].life -= dt;
      if (this.dashStrokes[i].life <= 0) this.dashStrokes.splice(i, 1);
    }

    for (let i = this.ribbons.length - 1; i >= 0; i--) {
      this.ribbons[i].life -= dt;
      if (this.ribbons[i].life <= 0) this.ribbons.splice(i, 1);
    }

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wv = this.waves[i];
      if (wv.delay > 0) {
        wv.delay -= dt;
        continue;
      }
      wv.radius += (wv.evolved ? 560 : 460) * dt;
      for (const e of this.enemies) {
        if (wv.hitSet.has(e)) continue;
        const dx = e.x - wv.x;
        const dy = e.y - wv.y;
        const d = Math.hypot(dx, dy);
        if (Math.abs(d - wv.radius) < e.radius + 20) {
          wv.hitSet.add(e);
          const nx = d > 0.1 ? dx / d : 1;
          const ny = d > 0.1 ? dy / d : 0;
          this.damageEnemy(e, wv.damage, nx * wv.knockback, ny * wv.knockback, wv.color, !!wv.evolved);
        }
      }
      if (wv.radius >= wv.maxRadius) this.waves.splice(i, 1);
    }
  }

  damageEnemy(enemy, amount, kbx, kby, color, isEvolved = false) {
    const sc = this.player.schools || new Set();
    const hasBlossom = sc.has('blossom_crit');
    const critChance = (isEvolved ? 0.24 : 0.12) + (hasBlossom ? 0.22 : 0);
    const critMul = hasBlossom ? 2.4 : 1.75;
    const isCrit = Math.random() < critChance;
    const dmg = Math.max(1, Math.round(amount * (isCrit ? critMul : 1)));
    enemy.hp -= dmg;
    enemy.hitFlash = 0.15;
    enemy.hitSlashAngle = Math.random() * Math.PI;

    const resist = enemy.def.knockbackResist || 0;
    const kbMul = sc.has('heavy_ink') ? 1.5 : 1;
    enemy.vx += kbx * kbMul * (1 - resist);
    enemy.vy += kby * kbMul * (1 - resist);

    if (isCrit) {
      this.hitStop = Math.max(this.hitStop, 0.016);
      this.audio.playCritical();
      this.spawnGoldFlakes(enemy.x, enemy.y, 4);
      // 花鳥風月流：クリティカル発生時に桜の花弁弾が自動飛翔！
      if (hasBlossom && Math.random() < 0.65 && this.projectiles.length < 90) {
        const a = Math.random() * Math.PI * 2;
        this.projectiles.push({
          x: enemy.x,
          y: enemy.y,
          vx: Math.cos(a) * 460,
          vy: Math.sin(a) * 460,
          radius: 9,
          damage: Math.max(16, amount * 0.6),
          pierce: 2,
          hitIds: new Set([enemy]),
          life: 0.75,
          rot: a,
          color: PALETTE.sakura,
          kind: 'petal',
          evolved: false,
        });
      }
    }

    this.floatingTexts.push({
      x: enemy.x + (Math.random() - 0.5) * 14,
      y: enemy.y - enemy.radius * 0.8,
      text: isCrit ? `${dmg}!` : String(dmg),
      color: isCrit ? PALETTE.gold : color || PALETTE.inkDeep,
      isCrit,
      life: isCrit ? 0.72 : 0.55,
      maxLife: isCrit ? 0.72 : 0.55,
    });

    const count = isCrit ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * (isCrit ? 130 : 90);
      this.particles.push({
        x: enemy.x,
        y: enemy.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        radius: 3 + Math.random() * 4,
        color: isCrit && i % 2 === 0 ? PALETTE.gold : enemy.def.color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  updateEnemyProjectiles(dt) {
    const p = this.player;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      ep.life -= dt;

      if (ep.life <= 0) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      if (Math.hypot(ep.x - p.x, ep.y - p.y) < ep.radius + p.radius - 2) {
        if (p.invuln <= 0 && p.dashTimer <= 0) {
          p.hp -= ep.damage;
          p.invuln = 0.55;
          this.screenShake = 8;
          this.damageFlash = 0.65;
          this.audio.playPlayerHit();
          this.enemyProjectiles.splice(i, 1);
          if (p.hp <= 0) {
            p.hp = 0;
            this.triggerGameOver();
            return;
          }
        }
      }
    }
  }

  updateBossBehavior(e, dt, dx, dy, dist) {
    if (e.bossDashTimer > 0) {
      e.bossDashTimer -= dt;
      e.vx = e.bossDashX * 340;
      e.vy = e.bossDashY * 340;
      if (Math.random() < 0.14) {
        this.alchemy.spawnBlight(e.x, e.y, 68);
      }
      return true;
    }

    if (e.bossWindup > 0) {
      e.bossWindup -= dt;
      e.vx *= 0.85;
      e.vy *= 0.85;
      if (e.bossWindup <= 0) {
        const skill = e.bossSkillIndex % 3;
        e.bossSkillIndex += 1;

        if (skill === 0) {
          // 技1：狐火円舞（放射状10発の朱＆金泥狐火弾）
          this.audio.playFoxfireCast();
          const count = 10;
          const baseA = Math.atan2(dy, dx);
          for (let k = 0; k < count; k++) {
            const a = baseA + (k / count) * Math.PI * 2;
            this.enemyProjectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 215,
              vy: Math.sin(a) * 215,
              radius: 9,
              damage: 14,
              color: k % 2 === 0 ? PALETTE.vermilion : PALETTE.gold,
              life: 3.6,
            });
          }
          this.showBanner('金泥の九尾 — 狐火円舞！');
        } else if (skill === 1) {
          // 技2：墨蝕の尾払い（高速突進＋墨蝕散布）
          this.audio.playDashStroke();
          e.bossDashTimer = 0.72;
          e.bossDashX = dist > 0.1 ? dx / dist : 1;
          e.bossDashY = dist > 0.1 ? dy / dist : 0;
          this.showBanner('金泥の九尾 — 墨蝕の尾払い！');
        } else {
          // 技3：百鬼招来（子狐＆提灯を召喚）
          this.audio.playBossBell();
          for (let k = 0; k < 4; k++) {
            const a = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
            const sx = Math.max(80, Math.min(WORLD_SIZE - 80, e.x + Math.cos(a) * 95));
            const sy = Math.max(80, Math.min(WORLD_SIZE - 80, e.y + Math.sin(a) * 95));
            const tId = k % 2 === 0 ? 'ink_wisp' : 'vermilion_ember';
            const def = ENEMY_TYPES[tId];
            this.enemies.push({
              typeId: tId,
              def,
              x: sx,
              y: sy,
              vx: 0,
              vy: 0,
              radius: def.radius,
              hp: Math.round(def.hp * 1.4),
              maxHp: Math.round(def.hp * 1.4),
              speed: def.speed,
              damage: def.damage,
              xp: def.xp,
              isElite: false,
              isBoss: false,
              hitFlash: 0,
              slowTimer: 0,
              variant: k % 4,
              phase: Math.random() * Math.PI * 2,
              bossSkillTimer: 0,
              bossSkillIndex: 0,
              bossWindup: 0,
              bossDashTimer: 0,
              bossDashX: 0,
              bossDashY: 0,
            });
          }
          this.showBanner('金泥の九尾 — 百鬼招来！');
        }
      }
      return true;
    }

    e.bossSkillTimer -= dt;
    if (e.bossSkillTimer <= 0) {
      e.bossSkillTimer = 5.4;
      e.bossWindup = 0.75;
    }
    return false;
  }

  updateEnemies(dt) {
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (e.hp <= 0) {
        this.onEnemyKilled(e);
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.orbCooldown > 0) e.orbCooldown -= dt;

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      let dirX = dx / dist;
      let dirY = dy / dist;

      // 藤の蛾はゆらゆら蛇行
      if (e.def.weave) {
        const perpX = -dirY;
        const perpY = dirX;
        const sway = Math.sin(this.elapsed * 3.8 + e.phase) * 0.55;
        dirX += perpX * sway;
        dirY += perpY * sway;
        const n = Math.hypot(dirX, dirY) || 1;
        dirX /= n;
        dirY /= n;
      }

      const speedMul = e.slowTimer > 0 ? 0.55 : 1;
      let handledByBoss = false;
      if (e.isBoss) {
        handledByBoss = this.updateBossBehavior(e, dt, dx, dy, dist);
      }
      if (!handledByBoss) {
        const targetVx = dirX * e.speed * speedMul;
        const targetVy = dirY * e.speed * speedMul;

        // ノックバック減衰しつつ追尾速度へ補間
        const blend = 1 - Math.exp(-7 * dt);
        e.vx += (targetVx - e.vx) * blend;
        e.vy += (targetVy - e.vy) * blend;
      }

      // 簡易的な敵同士の分離（群れが1点に重ならないように）
      for (let j = Math.max(0, i - 10); j < i; j++) {
        const other = this.enemies[j];
        const sx = e.x - other.x;
        const sy = e.y - other.y;
        const minDist = (e.radius + other.radius) * 0.85;
        const d2 = sx * sx + sy * sy;
        if (d2 > 0.01 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 1.4 * dt;
          const nx = sx / d;
          const ny = sy / d;
          e.x += nx * push;
          e.y += ny * push;
          other.x -= nx * push;
          other.y -= ny * push;
        }
      }

      e.x = Math.max(54, Math.min(WORLD_SIZE - 54, e.x + e.vx * dt));
      e.y = Math.max(54, Math.min(WORLD_SIZE - 54, e.y + e.vy * dt));

      // プレイヤーとの接触ダメージ
      if (dist < e.radius + p.radius - 3 && p.invuln <= 0) {
        p.hp -= e.damage;
        p.invuln = 0.55;
        this.screenShake = 8;
        this.damageFlash = 0.7;
        this.audio.playPlayerHit();

        // 水墨重厚流：被弾時に周囲へ強力な墨波紋カウンター！
        if (p.schools.has('heavy_ink')) {
          const stats = this.getStats();
          this.waves.push({
            x: p.x,
            y: p.y,
            radius: 20,
            maxRadius: 210 * stats.areaMul,
            delay: 0,
            damage: 65 * stats.damageMul,
            knockback: 360,
            hitSet: new Set(),
            color: PALETTE.inkDeep,
            evolved: true,
          });
        }

        if (p.hp <= 0) {
          p.hp = 0;
          this.triggerGameOver();
          return;
        }
      }
    }
  }

  onEnemyKilled(e) {
    this.kills += 1;

    // 水彩の「じわっと滲んで乾く」アニメーション（2分間じっくり描いても濁らない繊細な透明度）
    const splashR = e.isBoss ? 104 : e.isElite ? 50 : e.radius * 1.48;
    const splashAlpha = e.isBoss ? 0.22 : 0.12;
    this.spreadingBlooms.push({
      x: e.x,
      y: e.y,
      targetRadius: splashR,
      color: e.def.color,
      alpha: splashAlpha,
      splatters: e.isBoss ? 7 : 2,
      life: 0.38,
      maxLife: 0.38,
      seed: Math.floor(Math.random() * 10000),
    });
    if (e.isBoss || e.isElite) {
      this.spawnGoldFlakes(e.x, e.y, e.isBoss ? 22 : 9);
      this.worldPaint.paintSplash(e.x + 12, e.y - 10, splashR * 0.6, PALETTE.gold, 0.16, 4);
    }

    this.addCanvasFill(e.isBoss ? 18 : e.isElite ? 3.5 : 0.28);

    // 倒した妖怪の属性顔料が湿った絵具として紙に残る（混色反応の起点！）
    const dropPigment =
      e.isBoss || e.isElite
        ? 'gold'
        : e.typeId === 'vermilion_ember' || e.typeId === 'crimson_thorn'
          ? 'red'
          : e.typeId === 'moss_golem'
            ? 'green'
            : e.typeId === 'wisteria_moth'
              ? 'red'
              : null;
    if (dropPigment) {
      this.alchemy.addWetPigment(e.x, e.y, Math.max(42, e.radius * 2.1), dropPigment, this);
    }

    // 弾ける水彩パーティクル
    const pCount = e.isBoss ? 28 : e.isElite ? 14 : 7;
    for (let i = 0; i < pCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 55 + Math.random() * (e.isBoss ? 230 : 120);
      this.particles.push({
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        radius: 4 + Math.random() * (e.isBoss ? 11 : 6),
        color: i % 3 === 0 ? e.def.accent : e.def.color,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
      });
    }

    // 経験値の雫ドロップ
    this.gems.push({
      x: e.x,
      y: e.y,
      value: e.xp,
      color: e.isBoss ? PALETTE.gold : e.xp >= 6 ? PALETTE.ochre : PALETTE.cerulean,
      radius: e.isBoss ? 11 : e.xp >= 6 ? 8 : 6,
      magnetized: false,
    });

    // エリート・ボス撃破時は「漆塗りの宝箱」をドロップ！
    if (e.isBoss || e.isElite) {
      this.chests.push({
        x: e.x,
        y: e.y,
        isBossChest: !!e.isBoss,
        life: 60,
      });
    } else if (Math.random() < 0.025) {
      this.pickups.push({
        x: e.x + 14,
        y: e.y + 8,
        heal: 22,
        life: 30,
      });
    }

    if (e.isBoss) {
      this.screenShake = 14;
      this.triggerDramaticBeat(`${e.def.name}、封筆！`, '大妖を水彩の彼方へ祓った', '封', PALETTE.gold, true);
      this.audio.playEvolution();
      if (e.def.isSeasonBoss && !this.victoryShown) {
        this.victoryShown = true;
        setTimeout(() => {
          if (this.state === 'playing') {
            this.triggerVictory(e.def.name);
          }
        }, 900);
      }
    } else {
      this.audio.playEnemyPop();
    }
  }

  updateGemsAndPickups(dt) {
    const p = this.player;
    const stats = this.getStats();

    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const d = Math.hypot(dx, dy);

      if (d < stats.magnet) g.magnetized = true;
      if (g.magnetized && d > 0.1) {
        const pullSpeed = g.turboPull ? 820 : 480;
        g.x += (dx / d) * pullSpeed * dt;
        g.y += (dy / d) * pullSpeed * dt;
      }

      if (d < p.radius + g.radius + 8) {
        this.gems.splice(i, 1);
        this.gainXp(g.value);
        this.audio.playGemDrop();
      }
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      const d = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (d < p.radius + 20) {
        p.hp = Math.min(p.maxHp, p.hp + pk.heal);
        this.floatingTexts.push({
          x: p.x,
          y: p.y - 26,
          text: `+${pk.heal}`,
          color: PALETTE.viridian,
          life: 0.85,
          maxLife: 0.85,
        });
        this.audio.playHealChime();
        this.pickups.splice(i, 1);
      } else if (pk.life <= 0) {
        this.pickups.splice(i, 1);
      }
    }

    // 全回収の勾玉の回収判定（マップ上の全経験値を一斉吸引！）
    for (let i = this.magatamas.length - 1; i >= 0; i--) {
      const mg = this.magatamas[i];
      mg.life -= dt;
      if (Math.hypot(p.x - mg.x, p.y - mg.y) < p.radius + 24) {
        this.magatamas.splice(i, 1);
        for (const g of this.gems) {
          g.magnetized = true;
          g.turboPull = true;
        }
        this.audio.playGrandMagnet();
        this.showBanner('全回収の勾玉 — 彩玉が一斉に集う！');
        this.worldPaint.paintSplash(p.x, p.y, 95, PALETTE.gold, 0.22, 6);
        this.waves.push({
          x: p.x,
          y: p.y,
          radius: 16,
          maxRadius: 340,
          delay: 0,
          damage: 0,
          knockback: 0,
          hitSet: new Set(this.enemies),
          color: PALETTE.gold,
          evolved: true,
        });
      } else if (mg.life <= 0) {
        this.magatamas.splice(i, 1);
      }
    }

    // 漆塗りの宝箱の回収判定
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const ch = this.chests[i];
      ch.life -= dt;
      if (Math.hypot(p.x - ch.x, p.y - ch.y) < p.radius + 26) {
        this.chests.splice(i, 1);
        this.openTreasureChest(ch.isBossChest);
        return;
      }
      if (ch.life <= 0) this.chests.splice(i, 1);
    }
  }

  openTreasureChest(isBossChest) {
    const hasFortune = this.player.schools.has('gilded_fortune');
    const roll = Math.random();
    let count = 2;
    let tier = 'normal'; // 'normal' | 'triple' | 'jackpot'
    if (isBossChest) {
      if (roll < (hasFortune ? 0.75 : 0.52)) {
        count = 5;
        tier = 'jackpot';
      } else {
        count = 3;
        tier = 'triple';
      }
    } else {
      if (roll < (hasFortune ? 0.5 : 0.2)) {
        count = 5;
        tier = 'jackpot';
      } else if (roll < (hasFortune ? 0.85 : 0.65)) {
        count = 3;
        tier = 'triple';
      }
    }
    const rewards = [];

    for (let i = 0; i < count; i++) {
      let foundEvo = null;
      for (const w of Object.values(WEAPONS)) {
        const curr = this.player.weapons[w.id] || 0;
        if (
          curr >= w.maxLevel &&
          !this.player.evolutions.has(w.id) &&
          w.evolvesWith &&
          (this.player.passives[w.evolvesWith] || 0) >= 1
        ) {
          foundEvo = w;
          break;
        }
      }
      if (foundEvo) {
        this.player.evolutions.add(foundEvo.id);
        rewards.push({
          kind: 'evolution',
          name: foundEvo.evolution.name,
          icon: foundEvo.evolution.icon,
          color: PALETTE.gold,
          badge: '極意昇華',
          description: foundEvo.evolution.description,
        });
        continue;
      }

      const upgradeable = [];
      for (const [id, lv] of Object.entries(this.player.weapons)) {
        const def = WEAPONS[id];
        if (def && lv < def.maxLevel) upgradeable.push({ kind: 'weapon', def, nextLv: lv + 1 });
      }
      for (const [id, lv] of Object.entries(this.player.passives)) {
        const def = PASSIVES[id];
        if (def && lv < def.maxLevel) upgradeable.push({ kind: 'passive', def, nextLv: lv + 1 });
      }

      if (upgradeable.length > 0) {
        const pick = upgradeable[Math.floor(Math.random() * upgradeable.length)];
        if (pick.kind === 'weapon') {
          this.player.weapons[pick.def.id] = pick.nextLv;
          rewards.push({
            kind: 'weapon',
            name: pick.def.name,
            icon: pick.def.icon,
            color: pick.def.color,
            badge: `Lv.${pick.nextLv}`,
            description: pick.def.levelDescs[pick.nextLv - 1] || pick.def.description,
          });
        } else {
          this.player.passives[pick.def.id] = pick.nextLv;
          if (pick.def.id === 'washi_balm') {
            this.player.maxHp += 25;
            this.player.regen += 0.45;
          }
          rewards.push({
            kind: 'passive',
            name: pick.def.name,
            icon: pick.def.icon,
            color: pick.def.color,
            badge: `Lv.${pick.nextLv}`,
            description: pick.def.description,
          });
        }
      } else {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
        rewards.push({
          kind: 'heal',
          name: '金泥の霊薬',
          icon: '✨',
          color: PALETTE.gold,
          badge: '全回復',
          description: '体力を大きく癒やし、筆勢を整える。',
        });
      }
    }

    this.player.hp = Math.min(this.player.maxHp, this.player.hp + (isBossChest ? 45 : 25));
    this.state = 'chest';
    this.audio.playChestOpen();
    this.worldPaint.paintSplash(this.player.x, this.player.y, 95, PALETTE.gold, 0.22, 6);
    this.callbacks.onChestOpen?.(isBossChest, rewards, tier);
  }

  closeChest() {
    if (this.state !== 'chest') return;
    this.state = 'playing';
    this.lastTime = performance.now();
    this.levelUpCooldown = 10.0;
    this.emitHud();
  }

  addCanvasFill(amount) {
    if (this.state !== 'playing') return;
    // 第2紙以降は敵密度が上がるため、1紙あたり約2分のペースを保つようスケール調整
    const pageScale = 1 + (this.pageNumber - 1) * 0.35;
    this.canvasFill = Math.min(100, this.canvasFill + amount / pageScale);
    if (this.canvasFill >= 100) {
      this.triggerPageComplete();
    }
  }

  triggerPageComplete() {
    this.state = 'page_complete';
    this.audio.playPageComplete();
    const charDef = CHARACTERS[this.selectedCharacterId] || CHARACTERS.traveler;
    const stageDef = STAGES[this.selectedStageId] || STAGES.spring;
    const baseTitle = generateArtworkTitle(stageDef.name, charDef.name, this.alchemy.reactionCount, this.kills);
    const title = `第${this.pageNumber}紙・${baseTitle}`;
    const today = new Date().toLocaleDateString('ja-JP');
    const artwork = this.worldPaint.exportArtworkDataURL(this.player.x, this.player.y, 1100, {
      title,
      sub: `${charDef.name}  /  ${today}`,
    });

    this.callbacks.onPageComplete?.({
      pageNumber: this.pageNumber,
      artworkTitle: title,
      stageName: stageDef.name,
      charName: charDef.name,
      date: today,
      elapsed: this.elapsed,
      kills: this.kills,
      reactions: this.alchemy.reactionCount,
      level: this.player.level,
      artworkUrl: artwork.pngUrl,
      thumbUrl: artwork.thumbUrl,
      nextBonusPct: (this.pageBonusStacks + 1) * 12,
    });
  }

  turnToNextPage() {
    if (this.state !== 'page_complete') return;
    const stageDef = STAGES[this.selectedStageId] || STAGES.spring;
    this.pageNumber += 1;
    this.canvasFill = 0;
    this.pageBonusStacks += 1;
    this.pageFlipFlash = 1.0;

    // まっさらな新しい白紙（和紙）へ頁をめくる！
    this.worldPaint.resetLandscape(stageDef);
    this.alchemy.wetPuddles = [];
    this.alchemy.blights = [];

    // 一紙完成のご褒美：HP 50%回復 ＋ 金泥 +30 ＋ 筆勢バフ
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.5));
    if (this.meta) {
      this.meta.awardGoldInk(30);
    }

    this.state = 'playing';
    this.lastTime = performance.now();
    this.levelUpCooldown = Math.max(this.levelUpCooldown, 2.5);
    this.showBanner(`第${this.pageNumber}紙・新たなる白紙（筆勢 +${this.pageBonusStacks * 12}%）`);
    this.emitHud();
  }

  gainXp(amount) {
    const p = this.player;
    const stats = this.getStats();
    p.xp += amount * (stats.xpMul || 1);
    if (this.state === 'playing' && this.levelUpCooldown <= 0 && p.xp >= p.xpToNext) {
      this.processPendingLevelUp();
    }
  }

  processPendingLevelUp() {
    const p = this.player;
    if (p.xp < p.xpToNext) return;
    p.xp -= p.xpToNext;
    p.level += 1;
    // 黄金リズムの経験値カーブ（序盤12-15秒→以降25-35秒ごとの爽快な無双ペース）
    p.xpToNext = Math.round(28 + p.level * 26 + Math.pow(p.level, 1.95) * 4.5);
    // Lv.4 と Lv.9 の節目で「流派開眼（アルカナ選択）」が発動！
    if ((p.level === 4 || p.level === 9) && p.schools.size < Object.keys(SCHOOLS).length) {
      this.openSchoolChoices();
    } else {
      this.openLevelUpChoices();
    }
  }

  openSchoolChoices() {
    const remaining = Object.values(SCHOOLS).filter((sc) => !this.player.schools.has(sc.id));
    for (let i = remaining.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
    }
    const choices = remaining.slice(0, 3);
    if (choices.length === 0) {
      this.openLevelUpChoices();
      return;
    }
    this.state = 'school';
    this.audio.playSchoolAwaken();
    this.callbacks.onSchoolOpen?.(this.player.level, choices);
  }

  applySchool(school) {
    this.player.schools.add(school.id);
    if (school.id === 'heavy_ink') {
      this.player.maxHp += 45;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 45);
    }
    this.showBanner(`流派開眼 — ${school.name}！`);
    this.worldPaint.paintSplash(this.player.x, this.player.y, 110, school.color, 0.26, 7);
    this.state = 'playing';
    this.lastTime = performance.now();
    this.levelUpCooldown = 10.0;
    this.emitHud();
  }

  openLevelUpChoices() {
    const evolutionCandidates = [];
    const normalCandidates = [];

    for (const w of Object.values(WEAPONS)) {
      const curr = this.player.weapons[w.id] || 0;
      const evolved = this.player.evolutions.has(w.id);

      // 極意昇華条件：武器Lv.5 ＆ 対応パッシブ所持 ＆ 未進化
      if (curr >= w.maxLevel && !evolved && w.evolvesWith && (this.player.passives[w.evolvesWith] || 0) >= 1) {
        evolutionCandidates.push({
          kind: 'evolution',
          id: w.id,
          name: w.evolution.name,
          en: w.evolution.en,
          icon: w.evolution.icon,
          color: PALETTE.gold,
          nextLevel: '極意',
          isNew: false,
          isEvolution: true,
          description: w.evolution.description,
          pairHint: `${w.name} Lv.5 × ${PASSIVES[w.evolvesWith]?.name || ''}`,
        });
        continue;
      }

      if (curr < w.maxLevel) {
        const pairPassive = w.evolvesWith ? PASSIVES[w.evolvesWith] : null;
        const pairOwned = !!(pairPassive && (this.player.passives[pairPassive.id] || 0) > 0);
        normalCandidates.push({
          kind: 'weapon',
          id: w.id,
          name: w.name,
          en: w.en,
          icon: w.icon,
          color: w.color,
          nextLevel: curr + 1,
          isNew: curr === 0,
          isEvolution: false,
          description: w.levelDescs[curr] || w.description,
          pairOwned,
          pairHint: pairPassive ? `極意ペア：${pairPassive.name}${pairOwned ? '（所持中 ★）' : ''}` : '',
        });
      }
    }

    for (const pa of Object.values(PASSIVES)) {
      const curr = this.player.passives[pa.id] || 0;
      if (curr < pa.maxLevel) {
        const pairWeapon = Object.values(WEAPONS).find((w) => w.evolvesWith === pa.id);
        const pairOwned = !!(pairWeapon && (this.player.weapons[pairWeapon.id] || 0) > 0);
        normalCandidates.push({
          kind: 'passive',
          id: pa.id,
          name: pa.name,
          en: pa.en,
          icon: pa.icon,
          color: pa.color,
          nextLevel: curr + 1,
          isNew: curr === 0,
          isEvolution: false,
          description: pa.description,
          pairOwned,
          pairHint: pairWeapon ? `極意ペア：${pairWeapon.name}${pairOwned ? '（所持中 ★）' : ''}` : '',
        });
      }
    }

    for (let i = normalCandidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [normalCandidates[i], normalCandidates[j]] = [normalCandidates[j], normalCandidates[i]];
    }

    // 極意候補を最優先で先頭に配置
    const choices = [...evolutionCandidates.slice(0, 2), ...normalCandidates].slice(0, 3);
    if (choices.length === 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
      return;
    }

    this.state = 'levelup';
    this.audio.playLevelUp();
    this.callbacks.onLevelUp?.(this.player.level, choices);
  }

  applyUpgrade(choice) {
    if (choice.kind === 'evolution') {
      this.player.evolutions.add(choice.id);
      this.audio.playEvolution();
      this.triggerDramaticBeat(choice.name, '極意昇華 — 新たなる奥義', '極', PALETTE.gold, true);
      this.worldPaint.paintSplash(this.player.x, this.player.y, 120, PALETTE.gold, 0.25, 8);
    } else if (choice.kind === 'weapon') {
      this.player.weapons[choice.id] = (this.player.weapons[choice.id] || 0) + 1;
    } else {
      this.player.passives[choice.id] = (this.player.passives[choice.id] || 0) + 1;
      if (choice.id === 'washi_balm') {
        this.player.maxHp += 25;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
        this.player.regen += 0.45;
      }
    }
    this.state = 'playing';
    this.lastTime = performance.now();
    this.levelUpCooldown = 10.0;
    this.emitHud();
  }

  triggerVictory(bossName) {
    this.state = 'victory';
    this.audio.playEvolution();
    const charDef = CHARACTERS[this.selectedCharacterId] || CHARACTERS.traveler;
    const stageDef = STAGES[this.selectedStageId] || STAGES.spring;
    const title = `${stageDef.name}・絵巻完成`;
    const today = new Date().toLocaleDateString('ja-JP');
    const artwork = this.worldPaint.exportArtworkDataURL(this.player.x, this.player.y, 1100, {
      title,
      sub: `${charDef.name}  /  ${today}`,
    });

    if (this.meta) {
      this.meta.recordStageClear(stageDef.id);
      this.meta.awardGoldInk(150);
    }

    this.callbacks.onVictory?.({
      bossName,
      artworkTitle: title,
      stageName: stageDef.name,
      charName: charDef.name,
      date: today,
      elapsed: this.elapsed,
      kills: this.kills,
      reactions: this.alchemy.reactionCount,
      level: this.player.level,
      artworkUrl: artwork.pngUrl,
      thumbUrl: artwork.thumbUrl,
    });
  }

  continueEndless() {
    if (this.state !== 'victory') return;
    this.state = 'playing';
    this.lastTime = performance.now();
    this.showBanner('無限絵巻 — さらなる極彩の境地へ！');
    this.emitHud();
  }

  triggerGameOver() {
    this.state = 'gameover';
    this.audio.stopBgm();
    this.audio.playGameOver();
    const charDef = CHARACTERS[this.selectedCharacterId] || CHARACTERS.traveler;
    const stageDef = STAGES[this.selectedStageId] || STAGES.spring;
    const title = generateArtworkTitle(stageDef.name, charDef.name, this.alchemy.reactionCount, this.kills);
    const today = new Date().toLocaleDateString('ja-JP');
    const artwork = this.worldPaint.exportArtworkDataURL(this.player.x, this.player.y, 1100, {
      title,
      sub: `${charDef.name}  /  ${today}`,
    });

    const earnedGold = this.meta
      ? this.meta.calculateReward({
          elapsed: this.elapsed,
          kills: this.kills,
          level: this.player.level,
          reactions: this.alchemy.reactionCount,
          purifies: this.alchemy.purifyCount,
        })
      : 0;
    if (this.meta) {
      this.meta.awardGoldInk(earnedGold);
    }

    this.callbacks.onGameOver?.({
      elapsed: this.elapsed,
      kills: this.kills,
      level: this.player.level,
      reactions: this.alchemy.reactionCount,
      purifies: this.alchemy.purifyCount,
      earnedGold,
      artworkTitle: title,
      stageName: stageDef.name,
      charName: charDef.name,
      date: today,
      artworkUrl: artwork.pngUrl,
      thumbUrl: artwork.thumbUrl,
    });
  }

  spawnGoldFlakes(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      if (this.goldFlakes.length > 90) break;
      const a = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * 115;
      this.goldFlakes.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        size: 2.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1.0,
      });
    }
  }

  updateParticles(dt) {
    // じわっと広がる水彩滲みの更新＆定着
    for (let i = this.spreadingBlooms.length - 1; i >= 0; i--) {
      const sb = this.spreadingBlooms[i];
      sb.life -= dt;
      if (sb.life <= 0) {
        this.worldPaint.paintSplash(sb.x, sb.y, sb.targetRadius, sb.color, sb.alpha, sb.splatters);
        this.spreadingBlooms.splice(i, 1);
      }
    }

    // 金箔フレーク粒子の更新
    for (let i = this.goldFlakes.length - 1; i >= 0; i--) {
      const gf = this.goldFlakes[i];
      gf.x += gf.vx * dt;
      gf.y += gf.vy * dt;
      gf.vx *= Math.pow(0.18, dt);
      gf.vy = gf.vy * Math.pow(0.25, dt) + 24 * dt;
      gf.rot += gf.vrot * dt;
      gf.life -= dt;
      if (gf.life <= 0) this.goldFlakes.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.08, dt);
      pt.vy *= Math.pow(0.08, dt);
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  emitHud() {
    const activeBoss = this.enemies.find((e) => e.isBoss);
    this.callbacks.onHudUpdate?.({
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      xp: this.player.xp,
      xpToNext: this.player.xpToNext,
      level: this.player.level,
      elapsed: this.elapsed,
      kills: this.kills,
      weapons: this.player.weapons,
      passives: this.player.passives,
      evolutions: Array.from(this.player.evolutions),
      schools: Array.from(this.player.schools),
      dashReadyRatio: 1 - this.player.dashCooldown / this.player.dashMaxCooldown,
      pageNumber: this.pageNumber,
      canvasFill: this.canvasFill,
      pageBonusPct: this.pageBonusStacks * 12,
      reactions: this.alchemy.reactionCount,
      purifies: this.alchemy.purifyCount,
      jadeBuff: this.alchemy.jadeBuffTimer > 0,
      boss: activeBoss ? { name: activeBoss.def.name, hp: activeBoss.hp, maxHp: activeBoss.maxHp } : null,
      bannerText: this.bannerTimer > 0 ? this.bannerText : '',
    });
  }

  // ===================== 描画 =====================
  render() {
    const ctx = this.ctx;
    ctx.save();

    // カメラオフセット＋微小シェイク
    const shakeX = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 ? (Math.random() - 0.5) * this.screenShake : 0;
    const camX = this.camera.x - this.width / 2 + shakeX;
    const camY = this.camera.y - this.height / 2 + shakeY;

    // 1. 季節の紙地色
    ctx.fillStyle = this.worldPaint.paperColor || PALETTE.paperBase;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(-camX, -camY);

    // 2. 永続水彩キャンバス（風景＋これまでの戦闘で描かれた絵具の滲み）
    ctx.drawImage(this.worldPaint.canvas, 0, 0, WORLD_SIZE, WORLD_SIZE);

    // 2.1. 夏ステージ専用ギミック：清涼の蓮葉パッド
    if (this.selectedStageId === 'summer' && this.summerPads.length > 0) {
      for (const pad of this.summerPads) {
        ctx.save();
        ctx.fillStyle = rgba(PALETTE.viridian, 0.24);
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, pad.radius, 0.22, Math.PI * 2 - 0.22);
        ctx.lineTo(pad.x, pad.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = rgba(PALETTE.cerulean, 0.55);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '600 12px "Shippori Mincho", "Hiragino Mincho ProN", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = rgba(PALETTE.viridian, 0.82);
        ctx.fillText('癒', pad.x, pad.y);
        ctx.restore();
      }
    }

    // 2.2. じわっと紙へ滲み広がる過渡水彩ブロブ（Wet Bloom Spreading）
    for (const sb of this.spreadingBlooms) {
      const t = 1 - sb.life / sb.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      const r = sb.targetRadius * (0.32 + 0.72 * eased);
      const stamp = this.stamps.getStamp(sb.color, sb.seed % 4, 48, {
        alpha: 0.78,
        wobble: 0.28,
        edgeStrength: 0.55,
        splatters: 1,
      });
      const sz = r * 4.2;
      ctx.save();
      ctx.globalAlpha = sb.alpha * (1.25 - 0.25 * eased);
      ctx.drawImage(stamp, sb.x - sz / 2, sb.y - sz / 2, sz, sz);
      ctx.restore();
    }

    // 2.5. 水彩の混色反応（湿った顔料溜まり・混色エフェクト）＆ 墨蝕エリア
    this.alchemy.render(ctx, this.stamps, this.elapsed);

    // 3. 滲みの池（Watercolor Blooms / 極楽蓮華の沼）
    for (const b of this.blooms) {
      const t = Math.min(1, (b.maxLife - b.life) / 0.35);
      const fade = Math.min(1, b.life / 0.6);
      const r = b.radius * (0.4 + 0.6 * t);
      const stamp = this.stamps.getStamp(b.color, b.seed % 4, 56, {
        alpha: b.evolved ? 0.55 : 0.45,
        wobble: 0.28,
        edgeStrength: 0.5,
        splatters: 3,
      });
      ctx.save();
      ctx.globalAlpha = fade * 0.75;
      const drawSize = r * 2.2 * 2;
      ctx.drawImage(stamp, b.x - drawSize / 2, b.y - drawSize / 2, drawSize, drawSize);
      if (b.evolved) {
        // 極楽蓮華の金泥蓮輪
        ctx.strokeStyle = rgba(PALETTE.gold, fade * 0.65);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. 彩風の波紋（Aquarelle Waves）
    for (const wv of this.waves) {
      if (wv.delay > 0) continue;
      const progress = wv.radius / wv.maxRadius;
      const alpha = (1 - progress) * 0.72;
      drawBrushArc(ctx, wv.x, wv.y, wv.radius, 0, Math.PI * 2, wv.color, 18 * (1 - progress * 0.5), alpha);
    }

    // 5. 経験値の雫 & 回復の雫
    for (const g of this.gems) {
      if (Math.abs(g.x - this.camera.x) > this.width * 0.6 || Math.abs(g.y - this.camera.y) > this.height * 0.6) {
        continue;
      }
      const pulse = 1 + Math.sin(this.elapsed * 5 + g.x) * 0.1;
      ctx.save();
      ctx.fillStyle = rgba(g.color, 0.26);
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.radius * 1.7 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(g.color, 0.88);
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.radius * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(g.x - g.radius * 0.28, g.y - g.radius * 0.28, g.radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pk of this.pickups) {
      const bob = Math.sin(this.elapsed * 4 + pk.x) * 3;
      drawWatercolorBlob(ctx, pk.x, pk.y + bob, 11, PALETTE.sakura, {
        alpha: 0.85,
        layers: 2,
        wobble: 0.2,
        seed: 77,
      });
      ctx.strokeStyle = PALETTE.paperBase;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pk.x - 4, pk.y + bob);
      ctx.lineTo(pk.x + 4, pk.y + bob);
      ctx.moveTo(pk.x, pk.y + bob - 4);
      ctx.lineTo(pk.x, pk.y + bob + 4);
      ctx.stroke();
    }

    // 全回収の勾玉（翡翠＆金泥の輝く勾玉）
    for (const mg of this.magatamas) {
      const bob = Math.sin(this.elapsed * 4.5 + mg.x) * 4;
      ctx.save();
      ctx.translate(mg.x, mg.y + bob);
      const pulse = 1 + Math.sin(this.elapsed * 6) * 0.1;
      ctx.fillStyle = rgba(PALETTE.gold, 0.3);
      ctx.beginPath();
      ctx.arc(0, 0, 22 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 16 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      // 勾玉フォルム（翡翠色）
      ctx.fillStyle = '#3DA67A';
      ctx.beginPath();
      ctx.arc(0, -3, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(3, 4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.paperBase;
      ctx.beginPath();
      ctx.arc(-1, -4, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 11px "Shippori Mincho", "Hiragino Mincho ProN", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#256B4E';
      ctx.fillText('全回収', 0, 26);
      ctx.restore();
    }

    // 縮地分身流：墨分身
    for (const m of this.mirages) {
      const fade = Math.min(1, m.life / 0.8);
      ctx.save();
      ctx.globalAlpha = fade * 0.62;
      ctx.translate(m.x, m.y);
      ctx.fillStyle = rgba(PALETTE.inkDeep, 0.85);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.ultramarine, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 漆塗りの宝箱（金箔の光背つき）
    for (const ch of this.chests) {
      const bob = Math.sin(this.elapsed * 3.8 + ch.x) * 3;
      ctx.save();
      ctx.translate(ch.x, ch.y + bob);

      const glowR = (ch.isBossChest ? 30 : 22) * (1 + Math.sin(this.elapsed * 5) * 0.08);
      ctx.fillStyle = rgba(PALETTE.gold, 0.28);
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      const bw = ch.isBossChest ? 28 : 22;
      const bh = ch.isBossChest ? 22 : 17;
      ctx.fillStyle = '#2B181A';
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(-bw / 2, -2, bw, 3);
      ctx.fillRect(-3, -5, 6, 8);

      ctx.font = '600 11px "Shippori Mincho", "Hiragino Mincho ProN", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7C5812';
      ctx.fillText('宝箱', 0, bh / 2 + 14);
      ctx.restore();
    }

    // 6. プレイヤーの筆跡トレイル & 縮地の一筆ストローク
    const p = this.player;
    for (const ds of this.dashStrokes) {
      if (ds.points.length < 2) continue;
      const a = ds.life / ds.maxLife;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ds.points[0].x, ds.points[0].y);
      for (let i = 1; i < ds.points.length; i++) {
        ctx.lineTo(ds.points[i].x, ds.points[i].y);
      }
      ctx.strokeStyle = rgba(PALETTE.indigo, a * 0.75);
      ctx.lineWidth = 22 * a + 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.strokeStyle = rgba(PALETTE.gold, a * 0.75);
      ctx.lineWidth = 4 * a;
      ctx.stroke();
      ctx.restore();
    }

    for (const tr of p.trail) {
      const a = (tr.life / tr.maxLife) * 0.28;
      ctx.fillStyle = rgba(PALETTE.cerulean, a);
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, 11 * (tr.life / tr.maxLife), 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. 敵の描画（百鬼彩画の妖怪たち＋ボスの溜め予兆リング）
    for (const e of this.enemies) {
      if (Math.abs(e.x - this.camera.x) > this.width * 0.65 || Math.abs(e.y - this.camera.y) > this.height * 0.65) {
        continue;
      }
      if (e.isBoss && e.bossWindup > 0) {
        ctx.save();
        ctx.strokeStyle = rgba(PALETTE.vermilion, 0.72);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * (1.2 + e.bossWindup * 1.4), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawYokaiEnemy(ctx, e, p, this.stamps, this.elapsed);
    }

    // 8. プレイヤー本体（藍羽織と菅笠の旅の絵師）＋ 足元ミニHP＆縮地チャージ弧
    drawPainterPlayer(ctx, p, this.stamps, this.elapsed, this.slashSwing);
    if (this.state === 'playing') {
      // ダメージを受けているときのみ足元に繊細なミニHPバーを表示
      if (p.hp < p.maxHp) {
        const bw = 36;
        const bh = 4;
        const bx = p.x - bw / 2;
        const by = p.y + p.radius + 10;
        ctx.fillStyle = rgba(PALETTE.inkDeep, 0.26);
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = p.hp / p.maxHp < 0.3 ? PALETTE.vermilion : PALETTE.crimson;
        ctx.fillRect(bx, by, bw * Math.max(0, p.hp / p.maxHp), bh);
      }
      // 縮地クールダウン中のみ繊細なチャージ弧を表示
      if (p.dashCooldown > 0) {
        const ready = 1 - p.dashCooldown / p.dashMaxCooldown;
        ctx.save();
        ctx.strokeStyle = rgba(PALETTE.ultramarine, 0.45);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ready);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 9. 彩滴 / 極彩万華鏡（Pigment Orbs）
    if (p.weapons.pigment_orbs) {
      const lv = p.weapons.pigment_orbs;
      const evolved = p.evolutions.has('pigment_orbs');
      const stats = this.getStats();
      const count = evolved ? 6 : lv === 1 ? 2 : lv === 2 ? 3 : lv === 3 ? 3 : lv === 4 ? 4 : 5;
      const orbitR = (evolved ? 112 : 76 + (lv >= 3 ? 16 : 0)) * stats.areaMul;
      const orbR = (evolved ? 21 : 13 + (lv >= 3 ? 4 : 0)) * stats.areaMul;
      const orbColors = [PALETTE.wisteria, PALETTE.cerulean, PALETTE.sakura, PALETTE.ochre, PALETTE.viridian, PALETTE.gold];

      if (evolved) {
        ctx.save();
        ctx.strokeStyle = rgba(PALETTE.gold, 0.3);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, orbitR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < count; i++) {
        const a = this.orbAngle + (i / count) * Math.PI * 2;
        const ox = p.x + Math.cos(a) * orbitR;
        const oy = p.y + Math.sin(a) * orbitR;
        const col = orbColors[i % orbColors.length];
        const stamp = this.stamps.getStamp(col, i % 3, 28, { alpha: 0.88, splatters: evolved ? 2 : 1 });
        const sz = orbR * 4.2;
        ctx.drawImage(stamp, ox - sz / 2, oy - sz / 2, sz, sz);
      }
    }

    // 10. 筆閃（Brush Slashes）
    for (const sl of this.slashes) {
      const progress = 1 - sl.life / sl.maxLife;
      const alpha = (1 - progress * 0.75) * 0.92;
      const startA = sl.angle - sl.arcSpan * 0.5;
      const endA = startA + sl.arcSpan * Math.min(1, progress * 2.2);
      drawBrushArc(ctx, sl.x, sl.y, sl.radius * 0.86, startA, endA, sl.color, 26, alpha);
      if (sl.goldTrim) {
        drawBrushArc(ctx, sl.x, sl.y, sl.radius * 0.96, startA, endA, PALETTE.gold, 8, alpha * 0.9);
      }
    }

    // 11. 花吹雪プロジェクタイル & 龍墨斬撃波
    for (const pr of this.projectiles) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.rot);
      if (pr.kind === 'dragon_wave') {
        drawBrushArc(ctx, -18, 0, pr.radius * 1.4, -0.95, 0.95, PALETTE.indigo, 16, 0.88);
        drawBrushArc(ctx, -14, 0, pr.radius * 1.5, -0.8, 0.8, PALETTE.gold, 5, 0.9);
      } else {
        ctx.fillStyle = rgba(pr.color, 0.86);
        ctx.beginPath();
        ctx.ellipse(0, 0, pr.radius * 1.35, pr.radius * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(PALETTE.paperBase, 0.65);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 11.5. ボスの狐火弾（Enemy Projectiles）
    for (const ep of this.enemyProjectiles) {
      ctx.save();
      ctx.fillStyle = rgba(ep.color, 0.32);
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.radius * 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(ep.color, 0.92);
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFF7DF';
      ctx.beginPath();
      ctx.arc(ep.x, ep.y, ep.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 12. 墨雷（Ink Ribbons）
    for (const rb of this.ribbons) {
      const alpha = rb.life / rb.maxLife;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(rb.points[0].x, rb.points[0].y);
      for (let i = 1; i < rb.points.length; i++) {
        const prev = rb.points[i - 1];
        const curr = rb.points[i];
        const midX = (prev.x + curr.x) * 0.5 + (Math.random() - 0.5) * 26;
        const midY = (prev.y + curr.y) * 0.5 + (Math.random() - 0.5) * 26;
        ctx.quadraticCurveTo(midX, midY, curr.x, curr.y);
      }
      ctx.strokeStyle = rgba(PALETTE.inkDeep, alpha * 0.9);
      ctx.lineWidth = 5.5 * alpha + 1.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      if (rb.gold) {
        ctx.strokeStyle = rgba(PALETTE.gold, alpha * 0.9);
        ctx.lineWidth = 2.2 * alpha;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 13. パーティクル（水彩の飛沫）＆ 金箔フレーク
    for (const pt of this.particles) {
      const a = (pt.life / pt.maxLife) * 0.78;
      ctx.fillStyle = rgba(pt.color, a);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius * (0.4 + 0.6 * (pt.life / pt.maxLife)), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const gf of this.goldFlakes) {
      const a = Math.min(1, (gf.life / gf.maxLife) * 1.4);
      const shimmer = 0.55 + Math.abs(Math.sin(gf.rot * 2)) * 0.45;
      ctx.save();
      ctx.translate(gf.x, gf.y);
      ctx.rotate(gf.rot);
      ctx.fillStyle = rgba('#E5BC5E', a * shimmer);
      ctx.fillRect(-gf.size, -gf.size * 0.55, gf.size * 2, gf.size * 1.1);
      ctx.restore();
    }

    // 14. ダメージ数値（クリティカルは金泥の強調表示）
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      const a = Math.min(1, ft.life / (ft.maxLife * 0.45));
      ctx.font = ft.isCrit
        ? '700 20px "Shippori Mincho", "Hiragino Mincho ProN", serif'
        : '600 15px "Shippori Mincho", "Hiragino Mincho ProN", serif';
      ctx.fillStyle = rgba(ft.color, a);
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore(); // ワールド座標終了

    // 15. 環境花びら（スクリーン空間）
    for (const pt of this.ambientPetals) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = rgba(pt.color, pt.alpha);
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.size * 1.4, pt.size * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 16. コールドプレス水彩紙テクスチャオーバーレイ（画面全体に紙の質感を乗算合成）
    if (this.paperPattern) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.52;
      ctx.fillStyle = this.paperPattern;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // 16.5. 季節ごとの柔らかな空気光レイヤー（木漏れ日・水面光・夕斜光・月光）
    const lightColors = {
      spring: 'rgba(255, 245, 224, 0.14)',
      summer: 'rgba(210, 248, 242, 0.15)',
      autumn: 'rgba(255, 214, 165, 0.18)',
      winter: 'rgba(215, 232, 255, 0.16)',
    };
    const sunGrad = ctx.createLinearGradient(0, 0, this.width * 0.85, this.height * 0.85);
    sunGrad.addColorStop(0, lightColors[this.selectedStageId] || lightColors.spring);
    sunGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    sunGrad.addColorStop(1, 'rgba(30, 36, 48, 0.04)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // 17. 柔らかな水彩額装ビネット＋被弾時の朱色滲みフラッシュ
    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.34,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.72
    );
    vig.addColorStop(0, 'rgba(246, 241, 228, 0)');
    vig.addColorStop(1, 'rgba(130, 114, 90, 0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);

    if (this.damageFlash > 0) {
      ctx.fillStyle = rgba(PALETTE.vermilion, this.damageFlash * 0.22);
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 頁めくり（新しい白紙へ切り替わる瞬間の柔らかな和紙光フラッシュ）
    if (this.pageFlipFlash > 0) {
      ctx.fillStyle = `rgba(251, 248, 241, ${this.pageFlipFlash * 0.85})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 17.5. 画面外インジケーター（宝箱・全回収の勾玉・ボスへの方向マーカー）
    if (this.state === 'playing') {
      this.renderOffscreenIndicators(ctx, camX, camY);
    }

    // 18. フローティング仮想ジョイスティック（スマホ・タッチ/ドラッグ操作時の視覚ガイド）
    if (this.state === 'playing' && this.pointer.active) {
      const sx = this.pointer.startX;
      const sy = this.pointer.startY;
      const dx = this.pointer.x - sx;
      const dy = this.pointer.y - sy;
      const dist = Math.hypot(dx, dy);
      const maxR = 52;
      const clampedR = Math.min(maxR, dist);
      const kx = dist > 0.1 ? sx + (dx / dist) * clampedR : sx;
      const ky = dist > 0.1 ? sy + (dy / dist) * clampedR : sy;

      ctx.save();
      ctx.strokeStyle = rgba(PALETTE.ultramarine, 0.35);
      ctx.fillStyle = rgba(PALETTE.paperBase, 0.28);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, maxR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = rgba(PALETTE.ultramarine, 0.62);
      ctx.strokeStyle = rgba(PALETTE.gold, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(kx, ky, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 19. 書道カットイン演出（大妖降臨・極意昇華・絵巻完走）
    this.cutIn.render(ctx, this.width, this.height);

    ctx.restore();
  }

  renderOffscreenIndicators(ctx, camX, camY) {
    const targets = [];
    for (const ch of this.chests) {
      targets.push({ x: ch.x, y: ch.y, color: PALETTE.gold, label: '箱' });
    }
    for (const mg of this.magatamas) {
      targets.push({ x: mg.x, y: mg.y, color: '#3DA67A', label: '玉' });
    }
    for (const e of this.enemies) {
      if (e.isBoss) {
        targets.push({ x: e.x, y: e.y, color: PALETTE.crimson, label: '妖' });
      }
    }

    const padX = 28;
    const padTop = 92;
    const padBottom = 34;

    for (const t of targets) {
      const sx = t.x - camX;
      const sy = t.y - camY;
      if (sx >= 16 && sx <= this.width - 16 && sy >= 16 && sy <= this.height - 16) continue;

      const cx = this.width / 2;
      const cy = this.height / 2;
      const angle = Math.atan2(sy - cy, sx - cx);
      const halfW = this.width / 2 - padX;
      const halfH = (this.height - padTop - padBottom) / 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const scale = Math.min(
        Math.abs(cos) > 0.001 ? halfW / Math.abs(cos) : 9999,
        Math.abs(sin) > 0.001 ? halfH / Math.abs(sin) : 9999
      );
      const ix = cx + cos * scale;
      const iy = cy + sin * scale;

      ctx.save();
      ctx.translate(ix, iy);
      ctx.fillStyle = rgba('#FAF6EC', 0.9);
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 方向矢印
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(13, -5);
      ctx.lineTo(13, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = t.color;
      ctx.font = '700 12px "Shippori Mincho", "Hiragino Mincho ProN", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.label, 0, 1);
      ctx.restore();
    }
  }
}
