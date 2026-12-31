import { PALETTE, rgba } from './palette.js';

// ============================================================================
// 書道カットイン演出（大妖降臨・極意昇華・流派開眼・絵巻完走）
// 和紙の帯を毛筆がリアルタイムに横切り、右端に朱印が「ドンッ！」と押される
// ============================================================================

export class CalligraphyCutIn {
  constructor() {
    this.active = null;
  }

  trigger(title, subtitle = '', seal = '極', accentColor = PALETTE.vermilion) {
    this.active = {
      title,
      subtitle,
      seal,
      accentColor,
      time: 0,
      duration: 1.75,
    };
  }

  update(dt) {
    if (!this.active) return;
    this.active.time += dt;
    if (this.active.time >= this.active.duration) {
      this.active = null;
    }
  }

  render(ctx, width, height) {
    if (!this.active) return;
    const c = this.active;
    const t = c.time / c.duration;

    // 入り(0..0.18) → 静止(0.18..0.76) → 抜け(0.76..1)
    const enter = Math.min(1, t / 0.18);
    const exit = t > 0.76 ? 1 - (t - 0.76) / 0.24 : 1;
    const alpha = Math.min(enter, exit);
    const bandH = Math.min(116, height * 0.18);
    const cy = height * 0.34;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. 和紙の帯が左から右へ筆致のように走る
    const sweepW = width * Math.min(1, enter * 1.15);
    ctx.fillStyle = rgba('#FAF6EC', 0.88);
    ctx.fillRect(0, cy - bandH / 2, sweepW, bandH);

    // 上下の力強い墨線と金泥線
    ctx.fillStyle = rgba(PALETTE.inkDeep, 0.85);
    ctx.fillRect(0, cy - bandH / 2, sweepW, 3);
    ctx.fillRect(0, cy + bandH / 2 - 3, sweepW, 3);

    ctx.fillStyle = rgba(PALETTE.gold, 0.78);
    ctx.fillRect(0, cy - bandH / 2 + 6, sweepW, 1.5);
    ctx.fillRect(0, cy + bandH / 2 - 7.5, sweepW, 1.5);

    // 2. 背後の豪快な毛筆ストローク
    ctx.strokeStyle = rgba(c.accentColor, 0.16);
    ctx.lineWidth = bandH * 0.44;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(width * 0.12, cy + 4);
    ctx.lineTo(width * 0.12 + width * 0.76 * Math.min(1, enter * 1.2), cy - 4);
    ctx.stroke();

    // 3. 筆文字タイトル＆サブタイトル
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.min(34, Math.max(20, width * 0.042));
    ctx.font = `700 ${fontSize}px "Shippori Mincho", "Hiragino Mincho ProN", serif`;
    ctx.fillStyle = PALETTE.inkDeep;
    ctx.fillText(c.title, width * 0.5, cy - (c.subtitle ? 10 : 0));

    if (c.subtitle) {
      ctx.font = `500 ${Math.max(12, fontSize * 0.42)}px "Shippori Mincho", "Hiragino Mincho ProN", serif`;
      ctx.fillStyle = PALETTE.inkSoft;
      ctx.fillText(c.subtitle, width * 0.5, cy + fontSize * 0.65);
    }

    // 4. 朱印の落款スタンプ（t >= 0.22 でドンッ！と拡大から着地）
    if (t >= 0.2) {
      const st = Math.min(1, (t - 0.2) / 0.12);
      const scale = 1.9 - 0.9 * (1 - Math.pow(1 - st, 3));
      const sx = Math.min(width - 54, width * 0.5 + Math.min(260, width * 0.34));
      const sy = cy;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);
      ctx.rotate(-0.08);

      const sz = 44;
      ctx.fillStyle = rgba(PALETTE.vermilion, 0.92);
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.strokeStyle = PALETTE.paperBase;
      ctx.lineWidth = 2;
      ctx.strokeRect(-sz / 2 + 4, -sz / 2 + 4, sz - 8, sz - 8);

      ctx.fillStyle = PALETTE.paperBase;
      ctx.font = '700 24px "Shippori Mincho", "Hiragino Mincho ProN", serif';
      ctx.fillText(c.seal, 0, 2);
      ctx.restore();
    }

    ctx.restore();
  }
}
