import { PALETTE, hexToRgb, rgba } from './palette.js';

// シード付き疑似乱数（再現性のある有機的形状生成用）
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 有機的な水彩ポリゴン頂点を生成
function buildOrganicPolygon(cx, cy, radius, points, wobble, rand) {
  const verts = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const jitter = 1 + (rand() - 0.5) * wobble * 2;
    const r = radius * jitter;
    verts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  return verts;
}

// 頂点配列を滑らかなベジェ閉曲線としてパス描画
function traceSmoothClosedPath(ctx, verts) {
  const len = verts.length;
  if (len < 3) return;
  const firstMidX = (verts[len - 1].x + verts[0].x) * 0.5;
  const firstMidY = (verts[len - 1].y + verts[0].y) * 0.5;
  ctx.beginPath();
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < len; i++) {
    const curr = verts[i];
    const next = verts[(i + 1) % len];
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;
    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
  }
  ctx.closePath();
}

// 単一の水彩ブロブをキャンバスに描画（多重ウォッシュ＋乾燥エッジ＋微細飛沫）
export function drawWatercolorBlob(ctx, x, y, radius, color, options = {}) {
  const {
    alpha = 0.72,
    layers = 3,
    wobble = 0.24,
    edgeStrength = 0.42,
    seed = Math.floor(Math.random() * 100000),
    splatters = 0,
    innerLight = 0.35,
  } = options;

  const rand = mulberry32(seed);
  const { r, g, b } = hexToRgb(color);
  // 乾燥エッジ用に少し暗く濃い色を作る
  const edgeR = Math.max(0, Math.round(r * 0.76));
  const edgeG = Math.max(0, Math.round(g * 0.76));
  const edgeB = Math.max(0, Math.round(b * 0.76));

  ctx.save();
  for (let l = 0; l < layers; l++) {
    const ox = (rand() - 0.5) * radius * 0.16;
    const oy = (rand() - 0.5) * radius * 0.16;
    const lr = radius * (0.86 + rand() * 0.22);
    const verts = buildOrganicPolygon(x + ox, y + oy, lr, 11, wobble, rand);

    traceSmoothClosedPath(ctx, verts);

    const grad = ctx.createRadialGradient(
      x + ox - lr * 0.15,
      y + oy - lr * 0.15,
      lr * 0.08,
      x + ox,
      y + oy,
      lr * 1.05
    );
    const layerAlpha = (alpha / layers) * 1.55;
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${layerAlpha * (1 - innerLight * 0.5)})`);
    grad.addColorStop(0.68, `rgba(${r}, ${g}, ${b}, ${layerAlpha * 0.85})`);
    grad.addColorStop(0.93, `rgba(${edgeR}, ${edgeG}, ${edgeB}, ${layerAlpha * (1 + edgeStrength)})`);
    grad.addColorStop(1, `rgba(${edgeR}, ${edgeG}, ${edgeB}, 0)`);

    ctx.fillStyle = grad;
    ctx.fill();

    // 最外層に水彩の「溜まり縁（Cauliflower / Backrun edge）」をごく細く入れる
    if (l === layers - 1 && edgeStrength > 0.1) {
      ctx.strokeStyle = `rgba(${edgeR}, ${edgeG}, ${edgeB}, ${alpha * edgeStrength * 0.55})`;
      ctx.lineWidth = Math.max(0.8, radius * 0.045);
      ctx.stroke();
    }
  }

  // 周囲への絵具の飛沫（スプラッター）
  for (let s = 0; s < splatters; s++) {
    const ang = rand() * Math.PI * 2;
    const dist = radius * (0.95 + rand() * 0.95);
    const sr = Math.max(1.2, radius * (0.04 + rand() * 0.11));
    ctx.beginPath();
    ctx.arc(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, sr, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha * (0.35 + rand() * 0.45)})`;
    ctx.fill();
  }
  ctx.restore();
}

// 筆致（かすれ・抑揚のある水彩ストローク）を描画
export function drawBrushArc(ctx, x, y, radius, startAngle, endAngle, color, thickness, alpha = 0.85) {
  ctx.save();
  const steps = 18;
  const { r, g, b } = hexToRgb(color);

  // 3本のずれた毛束ストロークを重ねて筆の毛先感を表現
  const strands = [
    { offsetR: 0, widthMul: 1.0, aMul: 0.65 },
    { offsetR: -thickness * 0.24, widthMul: 0.48, aMul: 0.48 },
    { offsetR: thickness * 0.22, widthMul: 0.36, aMul: 0.42 },
  ];

  for (const strand of strands) {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const a0 = startAngle + (endAngle - startAngle) * t0;
      const a1 = startAngle + (endAngle - startAngle) * t1;
      // 入り抜き（先端と終端が細く、中央が太い）
      const taper = Math.sin(t0 * Math.PI);
      const w = Math.max(1, thickness * strand.widthMul * (0.2 + taper * 0.95));
      const rad = radius + strand.offsetR;

      ctx.beginPath();
      ctx.arc(x, y, rad, a0, a1);
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha * strand.aMul * (0.35 + taper * 0.65)})`;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }
  ctx.restore();
}

// コールドプレス水彩紙のシームレステクスチャを生成
export function createPaperTexture(size = 384) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // ベースの暖かい生成り
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  const rand = mulberry32(20261231);

  // 粒状感（水彩紙の凹凸）
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // 粗い波と細かい粒の合成
      const wave =
        Math.sin((x / size) * Math.PI * 14) * Math.cos((y / size) * Math.PI * 14) * 3.5 +
        Math.sin(((x + y) / size) * Math.PI * 8) * 2.5;
      const grain = (rand() - 0.5) * 14;
      const v = Math.max(222, Math.min(255, Math.round(249 + wave + grain)));
      data[idx] = v;
      data[idx + 1] = Math.max(216, v - 3);
      data[idx + 2] = Math.max(205, v - 9);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // 和紙・水彩紙の微細な繊維筋
  ctx.save();
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 26;
    const ang = rand() * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(180, 165, 138, 0.14)' : 'rgba(255, 252, 244, 0.35)';
    ctx.lineWidth = 0.6 + rand() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();

  return canvas;
}

// 事前レンダリングされた水彩スタンプキャッシュ（60fps維持の要）
export class WatercolorStampCache {
  constructor() {
    this.cache = new Map();
  }

  getStamp(color, variant = 0, radius = 48, options = {}) {
    const key = `${color}_${variant}_${radius}_${options.splatters || 0}_${options.wobble || 0.24}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const pad = Math.ceil(radius * 2.2);
    const size = pad * 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    // 決定論的シード
    let hash = variant * 7919;
    for (let i = 0; i < color.length; i++) {
      hash = (hash * 31 + color.charCodeAt(i)) | 0;
    }

    drawWatercolorBlob(ctx, pad, pad, radius, color, {
      alpha: options.alpha ?? 0.82,
      layers: options.layers ?? 3,
      wobble: options.wobble ?? 0.24,
      edgeStrength: options.edgeStrength ?? 0.45,
      splatters: options.splatters ?? 2,
      innerLight: options.innerLight ?? 0.3,
      seed: Math.abs(hash) + 13,
    });

    this.cache.set(key, c);
    return c;
  }
}

// ワールド全体に広がる「永続水彩キャンバス」
// 初期風景＋戦闘中の敵の滲み・筆跡がそのまま1枚の絵画として蓄積される
export class WorldPaintLayer {
  constructor(worldWidth, worldHeight) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    // 解像度スケール（0.5にするとメモリ効率と柔らかな滲み感が両立）
    this.scale = 0.5;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(worldWidth * this.scale);
    this.canvas.height = Math.round(worldHeight * this.scale);
    this.ctx = this.canvas.getContext('2d');
    this.resetLandscape();
  }

  resetLandscape(stageConfig = null) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const rand = mulberry32(Date.now() & 0xfffffff);

    this.paperColor = stageConfig?.paperBase || PALETTE.paperBase;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = this.paperColor;
    ctx.fillRect(0, 0, w, h);

    // 1. 季節ごとの大きな淡い風景ウォッシュ
    const landscapeColors = stageConfig?.washes || [
      { color: '#C9DFC5', alpha: 0.20, count: 16, minR: 120, maxR: 260 },
      { color: '#C6DCEB', alpha: 0.18, count: 12, minR: 110, maxR: 240 },
      { color: '#EED6D9', alpha: 0.16, count: 10, minR: 90, maxR: 190 },
      { color: '#EAE0C4', alpha: 0.22, count: 14, minR: 100, maxR: 220 },
      { color: '#D7CFE6', alpha: 0.13, count: 8, minR: 90, maxR: 180 },
    ];

    for (const group of landscapeColors) {
      for (let i = 0; i < group.count; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = group.minR + rand() * (group.maxR - group.minR);
        drawWatercolorBlob(ctx, x, y, r, group.color, {
          alpha: group.alpha,
          layers: 2,
          wobble: 0.3,
          edgeStrength: 0.18,
          splatters: 0,
          innerLight: 0.2,
          seed: Math.floor(rand() * 100000),
        });
      }
    }

    // 2. 繊細な季節ボタニカル・水彩風景のアクセント
    const flora = stageConfig?.floraColors || [PALETTE.moss, PALETTE.sakura, PALETTE.ochre];
    ctx.save();
    for (let i = 0; i < 85; i++) {
      const x = 60 + rand() * (w - 120);
      const y = 60 + rand() * (h - 120);
      const kind = rand();
      if (kind < 0.45) {
        ctx.strokeStyle = rgba(flora[0], 0.22);
        ctx.lineWidth = 1.2;
        for (let b = 0; b < 3; b++) {
          const lean = (rand() - 0.5) * 14;
          const bh = 8 + rand() * 14;
          ctx.beginPath();
          ctx.moveTo(x + (b - 1) * 4, y);
          ctx.quadraticCurveTo(x + lean * 0.5, y - bh * 0.6, x + lean, y - bh);
          ctx.stroke();
        }
      } else if (kind < 0.75) {
        const flowerCol = rand() > 0.5 ? flora[1] : flora[2];
        drawWatercolorBlob(ctx, x, y, 4 + rand() * 5, flowerCol, {
          alpha: 0.34,
          layers: 2,
          wobble: 0.28,
          edgeStrength: 0.2,
          seed: Math.floor(rand() * 100000),
        });
      } else {
        ctx.strokeStyle = rgba(PALETTE.cerulean, 0.16);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x, y, 8 + rand() * 14, 5 + rand() * 8, rand() * Math.PI, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 2.5. 季節別の日本画モチーフ（初回生成のみなので60fps負荷ゼロ）
    const stageId = stageConfig?.id || 'spring';
    ctx.save();
    if (stageId === 'spring') {
      // 淡墨の桜枝と花房
      for (let i = 0; i < 14; i++) {
        const bx = 90 + rand() * (w - 180);
        const by = 90 + rand() * (h - 180);
        const ang = rand() * Math.PI * 2;
        const len = 45 + rand() * 55;
        const ex = bx + Math.cos(ang) * len;
        const ey = by + Math.sin(ang) * len;
        ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.16);
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo((bx + ex) / 2 + 12, (by + ey) / 2 - 12, ex, ey);
        ctx.stroke();
        for (let b = 0; b < 4; b++) {
          const t = 0.35 + b * 0.2;
          const fx = bx + (ex - bx) * t + (rand() - 0.5) * 14;
          const fy = by + (ey - by) * t + (rand() - 0.5) * 14;
          drawWatercolorBlob(ctx, fx, fy, 7 + rand() * 6, PALETTE.sakura, {
            alpha: 0.26,
            layers: 2,
            wobble: 0.26,
            edgeStrength: 0.22,
            seed: Math.floor(rand() * 100000),
          });
        }
      }
    } else if (stageId === 'summer') {
      // 浮かぶ蓮の葉と涼やかな二重水紋
      for (let i = 0; i < 18; i++) {
        const lx = 90 + rand() * (w - 180);
        const ly = 90 + rand() * (h - 180);
        const lr = 16 + rand() * 18;
        ctx.strokeStyle = rgba(PALETTE.cerulean, 0.16);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(lx, ly, lr * 1.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = rgba(PALETTE.viridian, 0.16);
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0.3, Math.PI * 2 - 0.3);
        ctx.lineTo(lx, ly);
        ctx.closePath();
        ctx.fill();
      }
    } else if (stageId === 'autumn') {
      // 淡墨の紅葉枝と朱・山吹の葉
      for (let i = 0; i < 15; i++) {
        const bx = 90 + rand() * (w - 180);
        const by = 90 + rand() * (h - 180);
        const ang = rand() * Math.PI * 2;
        const len = 40 + rand() * 50;
        const ex = bx + Math.cos(ang) * len;
        const ey = by + Math.sin(ang) * len;
        ctx.strokeStyle = rgba('#5C4332', 0.16);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        for (let b = 0; b < 4; b++) {
          const t = 0.3 + b * 0.22;
          const col = b % 2 === 0 ? PALETTE.vermilion : PALETTE.ochre;
          drawWatercolorBlob(ctx, bx + (ex - bx) * t, by + (ey - by) * t, 6 + rand() * 5, col, {
            alpha: 0.24,
            layers: 2,
            wobble: 0.3,
            seed: Math.floor(rand() * 100000),
          });
        }
      }
    } else if (stageId === 'winter') {
      // 淡墨の鳥居影と凛とした雪輪
      for (let i = 0; i < 14; i++) {
        const sx = 100 + rand() * (w - 200);
        const sy = 100 + rand() * (h - 200);
        const sr = 14 + rand() * 20;
        ctx.strokeStyle = rgba(PALETTE.ultramarine, 0.14);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = rgba(PALETTE.gold, 0.18);
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 遠景の淡い朱鳥居シルエット
      for (let t = 0; t < 4; t++) {
        const tx = 180 + rand() * (w - 360);
        const ty = 180 + rand() * (h - 360);
        ctx.fillStyle = rgba(PALETTE.vermilion, 0.11);
        ctx.fillRect(tx - 24, ty - 28, 48, 5);
        ctx.fillRect(tx - 18, ty - 18, 36, 3.5);
        ctx.fillRect(tx - 15, ty - 26, 4.5, 36);
        ctx.fillRect(tx + 10.5, ty - 26, 4.5, 36);
      }
    }
    ctx.restore();

    // 3. キャンバスの外周に淡い額装ガイドライン（世界の端を美しく示す）
    const margin = 42 * this.scale;
    ctx.strokeStyle = rgba(PALETTE.inkSoft, 0.18);
    ctx.lineWidth = 2;
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.25);
    ctx.lineWidth = 1;
    ctx.strokeRect(margin + 6, margin + 6, w - (margin + 6) * 2, h - (margin + 6) * 2);
    ctx.restore();
  }

  // 敵撃破時やスキル発動時に絵具の滲みを永続キャンバスへ描き込む
  paintSplash(worldX, worldY, radius, color, alpha = 0.28, splatters = 3) {
    const cx = worldX * this.scale;
    const cy = worldY * this.scale;
    const r = radius * this.scale;
    drawWatercolorBlob(this.ctx, cx, cy, r, color, {
      alpha,
      layers: 2,
      wobble: 0.32,
      edgeStrength: 0.38,
      splatters,
      innerLight: 0.35,
      seed: Math.floor(Math.random() * 1000000),
    });
  }

  // プレイヤーの歩いた跡にごく淡い筆跡を残す
  paintFootstep(worldX, worldY, color = PALETTE.ultramarine, alpha = 0.05) {
    const cx = worldX * this.scale;
    const cy = worldY * this.scale;
    this.ctx.save();
    this.ctx.fillStyle = rgba(color, alpha);
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  }

  // リザルト画面用：プレイヤーが戦ったエリアを切り出し、画題と朱印の落款を押して出力
  exportArtworkDataURL(centerX, centerY, cropSize = 900, meta = {}) {
    const out = document.createElement('canvas');
    out.width = 900;
    out.height = 600;
    const octx = out.getContext('2d');

    octx.fillStyle = this.paperColor || PALETTE.paperBase;
    octx.fillRect(0, 0, out.width, out.height);

    const cw = Math.min(this.canvas.width, cropSize * this.scale * 1.3);
    const ch = cw * (out.height / out.width);
    const sx = Math.max(0, Math.min(this.canvas.width - cw, centerX * this.scale - cw / 2));
    const sy = Math.max(0, Math.min(this.canvas.height - ch, centerY * this.scale - ch / 2));

    octx.drawImage(this.canvas, sx, sy, cw, ch, 0, 0, out.width, out.height);

    // 美術館風マット枠（二重金墨線）
    octx.strokeStyle = rgba(PALETTE.inkSoft, 0.32);
    octx.lineWidth = 2;
    octx.strokeRect(18, 18, out.width - 36, out.height - 36);
    octx.strokeStyle = rgba(PALETTE.gold, 0.4);
    octx.lineWidth = 1;
    octx.strokeRect(24, 24, out.width - 48, out.height - 48);

    // 右下に日本画風の題字と朱印の落款を押印
    const title = meta.title || '水彩の残響';
    const sub = meta.sub || '';
    octx.save();
    octx.fillStyle = rgba(PALETTE.paperBase, 0.72);
    octx.fillRect(out.width - 320, out.height - 86, 282, 54);

    octx.font = '600 18px "Shippori Mincho", "Hiragino Mincho ProN", serif';
    octx.fillStyle = PALETTE.inkDeep;
    octx.textAlign = 'right';
    octx.fillText(title, out.width - 90, out.height - 58);

    if (sub) {
      octx.font = '400 12px "Shippori Mincho", "Hiragino Mincho ProN", serif';
      octx.fillStyle = PALETTE.inkSoft;
      octx.fillText(sub, out.width - 90, out.height - 40);
    }

    // 朱印の落款スタンプ（「彩」）
    const sealX = out.width - 78;
    const sealY = out.height - 76;
    const sealSize = 34;
    octx.fillStyle = rgba(PALETTE.vermilion, 0.88);
    octx.fillRect(sealX, sealY, sealSize, sealSize);
    octx.strokeStyle = PALETTE.paperBase;
    octx.lineWidth = 1.6;
    octx.strokeRect(sealX + 3, sealY + 3, sealSize - 6, sealSize - 6);
    octx.font = '700 19px "Shippori Mincho", "Hiragino Mincho ProN", serif';
    octx.fillStyle = PALETTE.paperBase;
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    octx.fillText('彩', sealX + sealSize / 2, sealY + sealSize / 2 + 1);
    octx.restore();

    return {
      pngUrl: out.toDataURL('image/png'),
      thumbUrl: out.toDataURL('image/jpeg', 0.8),
    };
  }
}
