import { PALETTE, rgba } from './palette.js';

// ============================================================================
// 水彩の混色反応（Pigment Alchemy）＆ 墨蝕（Ink Blight）システム
// 4原色（藍・朱・緑・金）の湿った絵具が重なると6通りの混色反応が発動！
// 強敵や時間経過で広がる「墨蝕」を鮮やかな筆致で塗り替えると「彩り浄化」ボーナス！
// ============================================================================

export const PIGMENT_COLORS = {
  blue: { id: 'blue', name: '藍', hex: PALETTE.ultramarine },
  red: { id: 'red', name: '朱', hex: PALETTE.vermilion },
  green: { id: 'green', name: '緑', hex: PALETTE.viridian },
  gold: { id: 'gold', name: '金', hex: PALETTE.gold },
};

// 6通りの混色レシピ（アルファベット順キー）
export const ALCHEMY_RECIPES = {
  'blue+red': {
    id: 'violet_storm',
    name: '紫電の滲み',
    formula: '藍 × 朱',
    color: PALETTE.wisteria,
    accent: PALETTE.plum,
    radius: 145,
    description: '藤紫の衝撃が周囲の妖を吹き飛ばし痺れさせる',
  },
  'blue+green': {
    id: 'teal_current',
    name: '碧流の渦',
    formula: '藍 × 緑',
    color: '#2F8F8B',
    accent: PALETTE.cerulean,
    radius: 155,
    description: '澄んだ水流の渦が妖を中央へ吸い寄せ削る',
  },
  'gold+red': {
    id: 'vermilion_sunburst',
    name: '紅蓮の花火',
    formula: '朱 × 金',
    color: PALETTE.vermilion,
    accent: PALETTE.gold,
    radius: 130,
    description: '大輪の火花が弾け、全方位へ8枚の灼熱花弁を放つ',
  },
  'gold+green': {
    id: 'jade_sanctuary',
    name: '翡翠の癒やし',
    formula: '緑 × 金',
    color: '#4AA878',
    accent: PALETTE.gold,
    radius: 135,
    description: '翡翠の花輪が絵師の体力を癒やし、筆勢を高める',
  },
  'blue+gold': {
    id: 'azure_starlight',
    name: '群青の星屑',
    formula: '藍 × 金',
    color: PALETTE.cerulean,
    accent: PALETTE.gold,
    radius: 165,
    description: '星屑の波紋が広範囲の妖を大きく押し流す',
  },
  'green+red': {
    id: 'amber_mist',
    name: '琥珀の薫風',
    formula: '朱 × 緑',
    color: PALETTE.amber,
    accent: PALETTE.ochre,
    radius: 140,
    description: '琥珀色の薫風が広がり、範囲内の妖を溶かし続ける',
  },
};

export function getRecipe(pigmentA, pigmentB) {
  if (!pigmentA || !pigmentB || pigmentA === pigmentB) return null;
  const key = [pigmentA, pigmentB].sort().join('+');
  return ALCHEMY_RECIPES[key] || null;
}

export class PigmentAlchemySystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.wetPuddles = [];      // 湿った顔料溜まり { x, y, radius, pigment, life, maxLife, seed }
    this.activeEffects = [];   // 発動中の混色エフェクト（渦・薫風・爆発リング）
    this.blights = [];         // 墨蝕エリア { x, y, radius, hp, maxHp, life, maxLife, seed }
    this.reactionCount = 0;
    this.purifyCount = 0;
    this.jadeBuffTimer = 0;    // 翡翠の癒やしバフ残り時間
  }

  // 湿った顔料を紙に落とす（他色と重なれば即座に混色反応を返す）
  addWetPigment(x, y, radius, pigment, game) {
    if (!PIGMENT_COLORS[pigment]) return null;

    // まず墨蝕エリアと重なっていれば浄化を進める
    this.paintOverBlight(x, y, radius, 26, game);

    // 既存の別色の湿った溜まりと重なるかチェック
    for (let i = this.wetPuddles.length - 1; i >= 0; i--) {
      const other = this.wetPuddles[i];
      if (other.pigment === pigment) continue;
      const d = Math.hypot(other.x - x, other.y - y);
      if (d < (other.radius + radius) * 0.85) {
        const recipe = getRecipe(other.pigment, pigment);
        if (recipe) {
          const rx = (other.x + x) * 0.5;
          const ry = (other.y + y) * 0.5;
          this.wetPuddles.splice(i, 1);
          this.triggerReaction(recipe, rx, ry, game);
          return recipe;
        }
      }
    }

    // 同じ色がすぐ近くにあれば統合してリフレッシュ
    for (const p of this.wetPuddles) {
      if (p.pigment === pigment && Math.hypot(p.x - x, p.y - y) < p.radius * 0.75) {
        p.life = Math.max(p.life, 5.5);
        p.radius = Math.min(82, Math.max(p.radius, radius));
        return null;
      }
    }

    this.wetPuddles.push({
      x,
      y,
      radius: Math.min(76, radius),
      pigment,
      life: 6.2,
      maxLife: 6.2,
      seed: Math.floor(Math.random() * 100000),
    });

    if (this.wetPuddles.length > 26) {
      this.wetPuddles.shift();
    }
    return null;
  }

  // 墨蝕（紙を黒く蝕む呪いエリア）を出現させる
  spawnBlight(x, y, radius = 78) {
    if (this.blights.length >= 8) {
      this.blights.shift();
    }
    this.blights.push({
      x,
      y,
      radius,
      progress: 0,
      maxProgress: 100,
      life: 24,
      maxLife: 24,
      seed: Math.floor(Math.random() * 100000),
    });
  }

  // 攻撃や顔料で墨蝕を塗り替える
  paintOverBlight(x, y, radius, power, game) {
    for (let i = this.blights.length - 1; i >= 0; i--) {
      const b = this.blights[i];
      if (Math.hypot(b.x - x, b.y - y) < b.radius + radius * 0.8) {
        b.progress += power;
        if (b.progress >= b.maxProgress) {
          this.blights.splice(i, 1);
          this.onBlightPurified(b, game);
        }
      }
    }
  }

  onBlightPurified(blight, game) {
    this.purifyCount += 1;
    const stats = game.getStats();

    // 永続キャンバスに鮮やかな金泥と桜の花紋を刻む
    game.worldPaint.paintSplash(blight.x, blight.y, blight.radius * 1.15, PALETTE.sakura, 0.34, 8);
    game.worldPaint.paintSplash(blight.x, blight.y, blight.radius * 0.72, PALETTE.gold, 0.3, 6);

    // 周囲の敵に浄化ダメージ
    const dmg = 65 * stats.damageMul;
    for (const e of game.enemies) {
      const d = Math.hypot(e.x - blight.x, e.y - blight.y);
      if (d < blight.radius * 1.6 + e.radius) {
        const nx = d > 0.1 ? (e.x - blight.x) / d : 1;
        const ny = d > 0.1 ? (e.y - blight.y) / d : 0;
        game.damageEnemy(e, dmg, nx * 240, ny * 240, PALETTE.gold, true);
      }
    }

    // 経験値の彩玉を複数ドロップ
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 16 + Math.random() * 28;
      game.gems.push({
        x: blight.x + Math.cos(a) * dist,
        y: blight.y + Math.sin(a) * dist,
        value: 5,
        color: PALETTE.gold,
        radius: 8,
        magnetized: false,
      });
    }

    this.activeEffects.push({
      kind: 'burst',
      x: blight.x,
      y: blight.y,
      radius: blight.radius * 1.45,
      color: PALETTE.gold,
      accent: PALETTE.sakura,
      life: 0.65,
      maxLife: 0.65,
    });

    game.floatingTexts.push({
      x: blight.x,
      y: blight.y - 16,
      text: '✦ 彩り浄化！',
      color: PALETTE.gold,
      isCrit: true,
      life: 1.15,
      maxLife: 1.15,
    });

    game.audio.playPurifyChime();
    game.screenShake = Math.max(game.screenShake, 5);
    game.spawnGoldFlakes?.(blight.x, blight.y, 12);
    game.addCanvasFill?.(2.2);
  }

  // 混色反応の発動！
  triggerReaction(recipe, x, y, game) {
    this.reactionCount += 1;
    const stats = game.getStats();
    const hasAlchemist = game.player.schools?.has('alchemy_master');
    const dmgMul = stats.damageMul * (hasAlchemist ? 1.65 : 1);
    const r = recipe.radius * stats.areaMul * (hasAlchemist ? 1.35 : 1);

    // 永続キャンバスへ美しい混色の滲みを描き込む（2分間戦っても濁らない繊細な透明度）
    game.worldPaint.paintSplash(x, y, r * 0.62, recipe.color, 0.15, 4);
    game.worldPaint.paintSplash(x + 8, y - 6, r * 0.36, recipe.accent, 0.12, 3);
    game.spawnGoldFlakes?.(x, y, 8);
    game.triggerRippleAtWorld?.(x, y, 0.95);
    game.meta?.recordRecipe?.(recipe.id);
    game.audio.playHarmonicHit?.(this.reactionCount);
    game.addCanvasFill?.(1.1);

    // 近くの墨蝕も一気に浄化！
    this.paintOverBlight(x, y, r, 75, game);

    game.audio.playAlchemyReaction();

    game.floatingTexts.push({
      x,
      y: y - 24,
      text: `${recipe.formula}・${recipe.name}`,
      color: recipe.color,
      isCrit: true,
      life: 1.25,
      maxLife: 1.25,
    });

    // 混色極意流：混色反応のたびに周囲の妖3体へ紫電追撃！
    if (hasAlchemist && game.enemies.length > 0) {
      const near = [...game.enemies]
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
        .slice(0, 3);
      const pts = [{ x, y }];
      for (const target of near) {
        if (Math.hypot(target.x - x, target.y - y) < 280) {
          pts.push({ x: target.x, y: target.y });
          game.damageEnemy(target, 48 * stats.damageMul, 0, 0, PALETTE.wisteria, true);
        }
      }
      if (pts.length > 1) {
        game.ribbons.push({ points: pts, life: 0.34, maxLife: 0.34, gold: true, evolved: true });
      }
    }

    if (recipe.id === 'violet_storm') {
      // 藍×朱：藤紫の大爆発＋短時間スタン
      const dmg = 78 * dmgMul;
      for (const e of game.enemies) {
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < r + e.radius) {
          const nx = d > 0.1 ? (e.x - x) / d : 1;
          const ny = d > 0.1 ? (e.y - y) / d : 0;
          game.damageEnemy(e, dmg, nx * 210, ny * 210, recipe.color, true);
          e.slowTimer = Math.max(e.slowTimer, 1.8);
        }
      }
      this.activeEffects.push({
        kind: 'burst',
        x,
        y,
        radius: r,
        color: recipe.color,
        accent: recipe.accent,
        life: 0.55,
        maxLife: 0.55,
      });
      game.screenShake = Math.max(game.screenShake, 6);
    } else if (recipe.id === 'teal_current') {
      // 藍×緑：敵を吸い寄せる水流渦（3.4秒持続）
      this.activeEffects.push({
        kind: 'vortex',
        x,
        y,
        radius: r,
        color: recipe.color,
        accent: recipe.accent,
        life: 3.4,
        maxLife: 3.4,
        tickTimer: 0,
        damage: 24 * stats.damageMul,
      });
    } else if (recipe.id === 'vermilion_sunburst') {
      // 朱×金：全方位8枚の灼熱花弁弾
      const dmg = 52 * stats.damageMul;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        game.projectiles.push({
          x,
          y,
          vx: Math.cos(a) * 470,
          vy: Math.sin(a) * 470,
          radius: 12 * stats.areaMul,
          damage: dmg,
          pierce: 3,
          hitIds: new Set(),
          life: 1.0,
          rot: a,
          color: i % 2 === 0 ? PALETTE.vermilion : PALETTE.gold,
          kind: 'petal',
          evolved: true,
        });
      }
      this.activeEffects.push({
        kind: 'burst',
        x,
        y,
        radius: r * 0.85,
        color: recipe.color,
        accent: recipe.accent,
        life: 0.5,
        maxLife: 0.5,
      });
    } else if (recipe.id === 'jade_sanctuary') {
      // 緑×金：HP回復＋5秒間バフ
      game.player.hp = Math.min(game.player.maxHp, game.player.hp + 9);
      this.jadeBuffTimer = 5.0;
      this.activeEffects.push({
        kind: 'burst',
        x,
        y,
        radius: r,
        color: recipe.color,
        accent: recipe.accent,
        life: 0.7,
        maxLife: 0.7,
      });
    } else if (recipe.id === 'azure_starlight') {
      // 藍×金：広範囲ノックバック星屑波紋
      const dmg = 64 * stats.damageMul;
      for (const e of game.enemies) {
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < r + e.radius) {
          const nx = d > 0.1 ? (e.x - x) / d : 1;
          const ny = d > 0.1 ? (e.y - y) / d : 0;
          game.damageEnemy(e, dmg, nx * 320, ny * 320, recipe.color, true);
        }
      }
      this.activeEffects.push({
        kind: 'burst',
        x,
        y,
        radius: r,
        color: recipe.color,
        accent: recipe.accent,
        life: 0.6,
        maxLife: 0.6,
      });
    } else if (recipe.id === 'amber_mist') {
      // 朱×緑：持続スリップダメージの琥珀薫風（3.8秒持続）
      this.activeEffects.push({
        kind: 'mist',
        x,
        y,
        radius: r,
        color: recipe.color,
        accent: recipe.accent,
        life: 3.8,
        maxLife: 3.8,
        tickTimer: 0,
        damage: 28 * stats.damageMul,
      });
    }
  }

  update(dt, game) {
    if (this.jadeBuffTimer > 0) {
      this.jadeBuffTimer = Math.max(0, this.jadeBuffTimer - dt);
    }

    // 湿った顔料の自然乾燥
    for (let i = this.wetPuddles.length - 1; i >= 0; i--) {
      this.wetPuddles[i].life -= dt;
      if (this.wetPuddles[i].life <= 0) this.wetPuddles.splice(i, 1);
    }

    // 墨蝕エリアの更新＆プレイヤー・敵への影響
    const p = game.player;
    let playerInBlight = false;
    for (let i = this.blights.length - 1; i >= 0; i--) {
      const b = this.blights[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.blights.splice(i, 1);
        continue;
      }

      if (Math.hypot(p.x - b.x, p.y - b.y) < b.radius) {
        playerInBlight = true;
      }
    }

    if (playerInBlight && p.dashTimer <= 0 && p.invuln <= 0) {
      // 墨蝕のじわじわとした重圧（毎秒4ダメージ）
      p.hp = Math.max(1, p.hp - 4 * dt);
    }

    // 発動中の混色持続エフェクト
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const ef = this.activeEffects[i];
      ef.life -= dt;
      if (ef.life <= 0) {
        this.activeEffects.splice(i, 1);
        continue;
      }

      if (ef.kind === 'vortex') {
        // 敵を渦の中心へ引き寄せる
        for (const e of game.enemies) {
          const dx = ef.x - e.x;
          const dy = ef.y - e.y;
          const d = Math.hypot(dx, dy);
          if (d > 8 && d < ef.radius + e.radius) {
            const pull = (1 - (e.def.knockbackResist || 0) * 0.7) * 145 * dt;
            e.x += (dx / d) * pull;
            e.y += (dy / d) * pull;
            e.slowTimer = Math.max(e.slowTimer, 0.3);
          }
        }
        ef.tickTimer -= dt;
        if (ef.tickTimer <= 0) {
          ef.tickTimer = 0.42;
          for (const e of game.enemies) {
            if (Math.hypot(e.x - ef.x, e.y - ef.y) < ef.radius + e.radius) {
              game.damageEnemy(e, ef.damage, 0, 0, ef.color, false);
            }
          }
        }
      } else if (ef.kind === 'mist') {
        ef.tickTimer -= dt;
        if (ef.tickTimer <= 0) {
          ef.tickTimer = 0.36;
          for (const e of game.enemies) {
            if (Math.hypot(e.x - ef.x, e.y - ef.y) < ef.radius + e.radius) {
              game.damageEnemy(e, ef.damage, 0, 0, ef.color, false);
            }
          }
        }
      }
    }

    return { playerInBlight };
  }

  render(ctx, stamps, elapsed) {
    // 1. 墨蝕エリア（黒く蠢く不穏な墨の呪い＋浄化進捗リング）
    for (const b of this.blights) {
      const fade = Math.min(1, b.life / 1.5);
      const pulse = 1 + Math.sin(elapsed * 3.5 + b.seed) * 0.04;
      const r = b.radius * pulse;
      const stamp = stamps.getStamp('#191B22', b.seed % 4, 52, {
        alpha: 0.62,
        wobble: 0.3,
        edgeStrength: 0.65,
        splatters: 3,
      });
      const sz = r * 4.3;

      ctx.save();
      ctx.globalAlpha = fade * 0.78;
      ctx.drawImage(stamp, b.x - sz / 2, b.y - sz / 2, sz, sz);

      // 不穏な朱色の警告点滅縁取り（危険な床＆塗り替え対象と一目で分かる）
      const warnPulse = 0.45 + Math.abs(Math.sin(elapsed * 4.5 + b.seed)) * 0.45;
      ctx.strokeStyle = rgba(PALETTE.vermilion, warnPulse * fade);
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();

      // 中央に小さな「呪」ラベル（塗り替えて浄化できるサイン）
      ctx.setLineDash([]);
      ctx.font = '700 13px "Shippori Mincho", "Hiragino Mincho ProN", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba('#FFE6DE', 0.85 * fade);
      ctx.fillText('呪', b.x, b.y);

      // 浄化が進んでいるときは金泥の進捗アークを表示
      if (b.progress > 0) {
        const pct = Math.min(1, b.progress / b.maxProgress);
        ctx.setLineDash([]);
        ctx.strokeStyle = rgba(PALETTE.gold, 0.92);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.92, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 湿った顔料溜まり（Wet Puddles）— ほのかにツヤと波紋がある
    for (const wp of this.wetPuddles) {
      const col = PIGMENT_COLORS[wp.pigment]?.hex || PALETTE.ultramarine;
      const fade = Math.min(1, wp.life / 1.4);
      const stamp = stamps.getStamp(col, wp.seed % 4, 42, {
        alpha: 0.42,
        wobble: 0.28,
        edgeStrength: 0.45,
        splatters: 1,
      });
      const sz = wp.radius * 4.1;
      ctx.save();
      ctx.globalAlpha = fade * 0.62;
      ctx.drawImage(stamp, wp.x - sz / 2, wp.y - sz / 2, sz, sz);

      // 湿った絵具の微かな光沢リング
      ctx.strokeStyle = rgba(col, fade * 0.42);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, wp.radius * (0.85 + Math.sin(elapsed * 3 + wp.seed) * 0.05), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 発動中の混色エフェクト
    for (const ef of this.activeEffects) {
      const t = 1 - ef.life / ef.maxLife;
      const fade = Math.min(1, ef.life / 0.45);
      ctx.save();

      if (ef.kind === 'burst') {
        const curR = ef.radius * (0.25 + 0.85 * Math.sqrt(t));
        ctx.strokeStyle = rgba(ef.color, (1 - t) * 0.88);
        ctx.lineWidth = 16 * (1 - t) + 2;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, curR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = rgba(ef.accent, (1 - t) * 0.9);
        ctx.lineWidth = 4 * (1 - t) + 1;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, curR * 0.78, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ef.kind === 'vortex') {
        ctx.translate(ef.x, ef.y);
        ctx.rotate(elapsed * 3.4);
        for (let arm = 0; arm < 3; arm++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.strokeStyle = rgba(ef.color, fade * 0.65);
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * 0.45, 0, Math.PI * 1.15);
          ctx.stroke();

          ctx.strokeStyle = rgba(ef.accent, fade * 0.45);
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, ef.radius * 0.78, 0.3, Math.PI * 1.1);
          ctx.stroke();
        }
      } else if (ef.kind === 'mist') {
        const stamp = stamps.getStamp(ef.color, 1, 56, {
          alpha: 0.46,
          wobble: 0.32,
          edgeStrength: 0.4,
          splatters: 3,
        });
        const sz = ef.radius * 4.3;
        ctx.globalAlpha = fade * 0.68;
        ctx.drawImage(stamp, ef.x - sz / 2, ef.y - sz / 2, sz, sz);
      }

      ctx.restore();
    }
  }
}
