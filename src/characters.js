import { PALETTE, rgba } from './palette.js';

// ============================================================================
// 和の妖・百鬼彩画（日本画・妖怪絵巻風）キャラクターレンダラー
// 味方：旅の絵師（藍羽織・菅笠・大筆）
// 敵　：墨子狐 / 提灯鬼火 / 蓮葉河童 / 藤夜蝶 / 紅傘お化け / 金泥の九尾
// ============================================================================

// 味方：プレイアブル絵師（藍羽織の旅絵師 / 紅梅の巫女絵師 / 金泥の宮廷絵師）
export function drawPainterPlayer(ctx, p, stamps, elapsed, slashSwing = 0) {
  const facingA = Math.atan2(p.facingY, p.facingX);
  const speed = Math.hypot(p.vx, p.vy);
  const isMoving = speed > 10;
  const walkSway = isMoving ? Math.sin(elapsed * 11) * 0.1 : Math.sin(elapsed * 3) * 0.03;
  const r = p.radius;
  const cloakCol = p.cloakColor || PALETTE.indigo;
  const brushCol = p.brushColor || PALETTE.ultramarine;
  const rimCol = p.hatRimColor || PALETTE.ultramarine;
  const knotCol = p.knotColor || PALETTE.vermilion;

  ctx.save();
  ctx.translate(p.x, p.y);

  // 0. 柔らかな水彩の接地影（立体感と紙面への馴染み）
  ctx.fillStyle = rgba(PALETTE.inkDeep, 0.14);
  ctx.beginPath();
  ctx.ellipse(2, r * 0.72, r * 1.05, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  // 1. 足元の淡いオーラ（水彩の滲み）
  const aura = stamps.getStamp(brushCol, 0, 32, {
    alpha: 0.32,
    wobble: 0.22,
    edgeStrength: 0.3,
    splatters: 0,
  });
  const auraSize = r * 4.6 * (1 + Math.sin(elapsed * 3.5) * 0.04);
  ctx.drawImage(aura, -auraSize / 2, -auraSize / 2, auraSize, auraSize);

  if (p.invuln > 0 && Math.floor(elapsed * 18) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  // 2. たなびく羽織・袖（進行方向の後ろへ揺れる）
  ctx.save();
  ctx.rotate(facingA + Math.PI);
  const cloakFlutter = Math.sin(elapsed * (isMoving ? 12 : 4)) * (isMoving ? 5 : 2);
  const cloakLen = r * (isMoving ? 1.85 : 1.35);

  ctx.fillStyle = rgba(cloakCol, 0.86);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.68);
  ctx.quadraticCurveTo(cloakLen * 0.6, -r * 0.95 + cloakFlutter * 0.5, cloakLen, -r * 0.4 + cloakFlutter);
  ctx.quadraticCurveTo(cloakLen * 0.85, cloakFlutter * 0.6, cloakLen * 0.95, r * 0.45 + cloakFlutter * 0.7);
  ctx.quadraticCurveTo(cloakLen * 0.55, r * 0.92 + cloakFlutter * 0.3, 0, r * 0.68);
  ctx.closePath();
  ctx.fill();

  // 羽織の裾の金泥縁取り
  ctx.strokeStyle = rgba(PALETTE.gold, 0.65);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cloakLen * 0.96, -r * 0.38 + cloakFlutter);
  ctx.quadraticCurveTo(cloakLen * 0.84, cloakFlutter * 0.6, cloakLen * 0.93, r * 0.43 + cloakFlutter * 0.7);
  ctx.stroke();
  ctx.restore();

  // 3. 携えた大筆（進行方向側に構え、攻撃時にスッと振るう）
  ctx.save();
  const brushAngle = facingA + 0.45 + slashSwing * 1.4;
  ctx.rotate(brushAngle);
  // 筆の軸（竹・漆色）
  ctx.strokeStyle = '#6B4C35';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, r * 0.55);
  ctx.lineTo(r * 1.35, r * 0.55);
  ctx.stroke();
  // 金の口金
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(r * 1.12, r * 0.55);
  ctx.lineTo(r * 1.32, r * 0.55);
  ctx.stroke();
  // 顔料を含んだ穂先
  ctx.fillStyle = brushCol;
  ctx.beginPath();
  ctx.moveTo(r * 1.3, r * 0.55 - 3.6);
  ctx.quadraticCurveTo(r * 1.85, r * 0.55 - 2.2, r * 2.1, r * 0.55);
  ctx.quadraticCurveTo(r * 1.85, r * 0.55 + 2.2, r * 1.3, r * 0.55 + 3.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 4. 菅笠（すげがさ）：生成りの水彩グラデ＋墨の輪郭＋放射状の竹骨＋朱の結び紐
  ctx.save();
  ctx.rotate(walkSway);

  // 笠の影
  ctx.fillStyle = rgba(PALETTE.inkDeep, 0.18);
  ctx.beginPath();
  ctx.arc(2, 3, r * 0.98, 0, Math.PI * 2);
  ctx.fill();

  // 笠本体
  const hatGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r * 1.02);
  hatGrad.addColorStop(0, '#FDFBF4');
  hatGrad.addColorStop(0.65, '#ECE0C2');
  hatGrad.addColorStop(1, '#CDB98E');
  ctx.fillStyle = hatGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  ctx.fill();

  // 繊細な放射状の編み目
  ctx.strokeStyle = rgba('#8F7A53', 0.32);
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
    ctx.stroke();
  }

  // 笠の外周の墨線＆金泥の細輪
  ctx.strokeStyle = rgba(PALETTE.inkDeep, 0.72);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = rgba(rimCol, 0.6);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.stroke();

  // 笠の頂点（結び玉）
  ctx.fillStyle = knotCol;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
  ctx.restore();
}

// ============================================================================
// 敵：百鬼彩画の妖怪たち
// ============================================================================
export function drawYokaiEnemy(ctx, e, player, stamps, elapsed) {
  const lookA = Math.atan2(player.y - e.y, player.x - e.x);
  const breathe = 1 + Math.sin(elapsed * 4.5 + e.phase) * 0.055;
  const r = e.radius * breathe;

  ctx.save();
  ctx.translate(e.x, e.y);

  // 0. 淡い水彩の接地影
  ctx.fillStyle = rgba(PALETTE.inkDeep, e.isBoss ? 0.2 : 0.13);
  ctx.beginPath();
  ctx.ellipse(2, r * 0.78, r * 0.96, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // エリート・ボスの金泥光背
  if (e.isElite || e.isBoss) {
    ctx.save();
    ctx.rotate(elapsed * (e.isBoss ? 0.45 : 0.8));
    ctx.strokeStyle = rgba(PALETTE.gold, e.isBoss ? 0.78 : 0.65);
    ctx.lineWidth = e.isBoss ? 3 : 2;
    ctx.setLineDash(e.isBoss ? [12, 6] : [6, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (e.hitFlash > 0) {
    ctx.globalAlpha = 0.52;
  }

  switch (e.typeId) {
    case 'ink_wisp':
      drawInkFox(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'vermilion_ember':
      drawLanternWisp(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'moss_golem':
      drawLotusKappa(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'wisteria_moth':
      drawWisteriaButterfly(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'crimson_thorn':
      drawCrimsonUmbrella(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'gilded_monarch':
      drawGildedNineTails(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'sakura_dragon':
      drawSakuraDragon(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'lotus_umibozu':
      drawLotusUmibozu(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'maple_tengu':
      drawMapleTengu(ctx, r, lookA, e, stamps, elapsed);
      break;
    case 'snow_empress':
      drawSnowEmpress(ctx, r, lookA, e, stamps, elapsed);
      break;
    default:
      drawInkFox(ctx, r, lookA, e, stamps, elapsed);
      break;
  }

  // 被弾時の一瞬の朱色筆傷フラッシュ（斬撃の手応え演出）
  if (e.hitFlash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, e.hitFlash * 7);
    ctx.rotate(e.hitSlashAngle || 0.4);
    ctx.strokeStyle = PALETTE.paperBase;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, 0);
    ctx.lineTo(r * 0.9, 0);
    ctx.stroke();

    ctx.strokeStyle = rgba(PALETTE.vermilion, 0.85);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -1.5);
    ctx.lineTo(r * 0.75, 1.5);
    ctx.stroke();
    ctx.restore();
  }

  // ボス・エリートのHPバー
  if ((e.isBoss || e.isElite) && e.hp < e.maxHp) {
    const bw = e.isBoss ? 96 : 46;
    const bh = e.isBoss ? 6 : 4;
    const by = -r - 18;
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgba(PALETTE.inkDeep, 0.24);
    ctx.fillRect(-bw / 2, by, bw, bh);
    ctx.fillStyle = e.isBoss ? PALETTE.crimson : PALETTE.gold;
    ctx.fillRect(-bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), bh);
    ctx.strokeStyle = rgba(PALETTE.inkDeep, 0.35);
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-bw / 2, by, bw, bh);
  }

  ctx.restore();
}

// 1. 墨子狐 (Ink Fox)
function drawInkFox(ctx, r, lookA, e, stamps, elapsed) {
  const wag = Math.sin(elapsed * 8 + e.phase) * 0.42;

  ctx.save();
  ctx.rotate(lookA);

  // ふさふさの墨尻尾（後ろ側）
  ctx.save();
  ctx.rotate(Math.PI + wag);
  ctx.fillStyle = rgba(PALETTE.charcoal, 0.84);
  ctx.beginPath();
  ctx.moveTo(r * 0.4, 0);
  ctx.quadraticCurveTo(r * 1.15, -r * 0.55, r * 1.75, -r * 0.08);
  ctx.quadraticCurveTo(r * 1.15, r * 0.55, r * 0.4, 0);
  ctx.fill();
  // 尻尾の先端の白抜き（水彩らしさ）
  ctx.fillStyle = rgba(PALETTE.paperBase, 0.78);
  ctx.beginPath();
  ctx.ellipse(r * 1.5, -r * 0.04, r * 0.26, r * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 水彩の胴体スタンプ
  const stamp = stamps.getStamp(PALETTE.charcoal, e.variant, 36, {
    alpha: 0.88,
    wobble: 0.2,
    edgeStrength: 0.48,
    splatters: 1,
  });
  const sz = r * 3.8;
  ctx.drawImage(stamp, -sz / 2, -sz / 2, sz, sz);

  // ピンと立った狐耳（左右）
  for (const side of [-1, 1]) {
    ctx.fillStyle = rgba(PALETTE.inkDeep, 0.92);
    ctx.beginPath();
    ctx.moveTo(-r * 0.15, side * r * 0.42);
    ctx.lineTo(-r * 0.65, side * r * 1.15);
    ctx.lineTo(r * 0.42, side * r * 0.62);
    ctx.closePath();
    ctx.fill();
    // 耳の内側の淡い桜色
    ctx.fillStyle = rgba(PALETTE.sakura, 0.62);
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, side * r * 0.55);
    ctx.lineTo(-r * 0.48, side * r * 0.98);
    ctx.lineTo(r * 0.24, side * r * 0.64);
    ctx.closePath();
    ctx.fill();
  }

  // 狐の細く光る白い目＋朱の隈取り点
  for (const side of [-1, 1]) {
    ctx.fillStyle = PALETTE.paperBase;
    ctx.beginPath();
    ctx.ellipse(r * 0.34, side * r * 0.28, r * 0.19, r * 0.09, side * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// 2. 提灯鬼火 (Lantern Wisp)
function drawLanternWisp(ctx, r, lookA, e, stamps, elapsed) {
  const hopY = -Math.abs(Math.sin(elapsed * 7.5 + e.phase)) * 5;
  const sway = Math.sin(elapsed * 5 + e.phase) * 0.12;

  ctx.save();
  ctx.translate(0, hopY);
  ctx.rotate(sway);

  // 淡い朱色の発光滲み
  const glow = stamps.getStamp(PALETTE.amber, e.variant, 32, {
    alpha: 0.4,
    wobble: 0.25,
    splatters: 0,
  });
  const gsz = r * 4.6;
  ctx.drawImage(glow, -gsz / 2, -gsz / 2, gsz, gsz);

  // 上から揺らめく鬼火の炎
  const flameH = r * (0.85 + Math.sin(elapsed * 14 + e.phase) * 0.2);
  ctx.fillStyle = rgba(PALETTE.vermilion, 0.85);
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 0.75);
  ctx.quadraticCurveTo(0, -r * 0.75 - flameH, r * 0.35, -r * 0.75);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rgba(PALETTE.ochre, 0.9);
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, -r * 0.78);
  ctx.quadraticCurveTo(0, -r * 0.78 - flameH * 0.65, r * 0.18, -r * 0.78);
  ctx.closePath();
  ctx.fill();

  // 提灯の和紙胴体
  const bodyGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 1.1);
  bodyGrad.addColorStop(0, '#FFF1D0');
  bodyGrad.addColorStop(0.55, '#E8734A');
  bodyGrad.addColorStop(1, '#B8332A');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.92, r * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();

  // 竹ひごの横縞
  ctx.strokeStyle = rgba(PALETTE.inkDeep, 0.28);
  ctx.lineWidth = 0.9;
  for (const frac of [-0.4, 0, 0.4]) {
    ctx.beginPath();
    ctx.ellipse(0, r * frac, r * (0.9 - Math.abs(frac) * 0.25), r * 0.12, 0, 0, Math.PI);
    ctx.stroke();
  }

  // 上下の黒漆枠
  ctx.fillStyle = PALETTE.inkDeep;
  ctx.fillRect(-r * 0.44, -r * 0.92, r * 0.88, r * 0.2);
  ctx.fillRect(-r * 0.4, r * 0.74, r * 0.8, r * 0.18);

  // 妖怪らしい大きな一つ目
  const ex = Math.cos(lookA) * r * 0.16;
  const ey = Math.sin(lookA) * r * 0.1;
  ctx.fillStyle = PALETTE.paperBase;
  ctx.beginPath();
  ctx.ellipse(ex, ey - r * 0.06, r * 0.36, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.inkDeep;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = PALETTE.inkDeep;
  ctx.beginPath();
  ctx.arc(ex + Math.cos(lookA) * r * 0.09, ey - r * 0.06 + Math.sin(lookA) * r * 0.06, r * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// 3. 蓮葉河童 (Lotus Kappa)
function drawLotusKappa(ctx, r, lookA, e, stamps, elapsed) {
  const wobble = Math.sin(elapsed * 3.5 + e.phase) * 0.07;

  ctx.save();
  ctx.rotate(wobble);

  // どっしりした緑青の体（水彩スタンプ）
  const body = stamps.getStamp(PALETTE.viridian, e.variant, 44, {
    alpha: 0.88,
    wobble: 0.22,
    edgeStrength: 0.5,
    splatters: 1,
  });
  const bsz = r * 4.1;
  ctx.drawImage(body, -bsz / 2, -bsz / 2, bsz, bsz);

  // 頭上に被った大きな水彩の蓮の葉
  ctx.save();
  ctx.rotate(lookA + Math.PI * 0.25);
  ctx.fillStyle = rgba(PALETTE.moss, 0.9);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0.22, Math.PI * 2 - 0.22);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = rgba('#295440', 0.6);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 放射状の葉脈
  ctx.strokeStyle = rgba('#DCEAD2', 0.55);
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    const a = 0.5 + (i / 6) * (Math.PI * 2 - 1.0);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
    ctx.stroke();
  }

  // 葉の上の澄んだ水滴（河童の皿の代わり）
  ctx.fillStyle = rgba(PALETTE.cerulean, 0.75);
  ctx.beginPath();
  ctx.arc(-r * 0.12, -r * 0.1, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(-r * 0.17, -r * 0.15, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 葉の縁からのぞく丸い白い目と小さな嘴
  const fx = Math.cos(lookA) * r * 0.58;
  const fy = Math.sin(lookA) * r * 0.58;
  const perpX = -Math.sin(lookA) * r * 0.24;
  const perpY = Math.cos(lookA) * r * 0.24;

  ctx.fillStyle = PALETTE.ochre;
  ctx.beginPath();
  ctx.arc(fx * 1.15, fy * 1.15, r * 0.16, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.paperBase;
  ctx.beginPath();
  ctx.arc(fx + perpX, fy + perpY, r * 0.14, 0, Math.PI * 2);
  ctx.arc(fx - perpX, fy - perpY, r * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// 4. 藤夜蝶 (Wisteria Butterfly)
function drawWisteriaButterfly(ctx, r, lookA, e, stamps, elapsed) {
  const flap = 0.42 + Math.abs(Math.sin(elapsed * 9.5 + e.phase)) * 0.65;

  ctx.save();
  ctx.rotate(lookA);

  // 左右に羽ばたく水彩のアゲハ羽
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side * flap);

    // 上翅（大きな藤紫の羽）
    ctx.fillStyle = rgba(PALETTE.wisteria, 0.78);
    ctx.beginPath();
    ctx.moveTo(r * 0.15, 0);
    ctx.bezierCurveTo(r * 0.9, r * 0.6, r * 0.65, r * 1.7, -r * 0.15, r * 1.45);
    ctx.bezierCurveTo(-r * 0.45, r * 1.15, -r * 0.2, r * 0.4, 0, 0);
    ctx.fill();

    // 下翅（葡萄色の優美な尾状突起つき）
    ctx.fillStyle = rgba(PALETTE.plum, 0.74);
    ctx.beginPath();
    ctx.moveTo(-r * 0.05, r * 0.1);
    ctx.bezierCurveTo(-r * 0.2, r * 1.1, -r * 1.05, r * 1.35, -r * 1.25, r * 0.72);
    ctx.bezierCurveTo(-r * 0.95, r * 0.35, -r * 0.55, r * 0.2, -r * 0.2, 0);
    ctx.fill();

    // 金泥の斑点模様
    ctx.fillStyle = rgba(PALETTE.gold, 0.82);
    ctx.beginPath();
    ctx.arc(r * 0.22, r * 0.98, r * 0.16, 0, Math.PI * 2);
    ctx.arc(-r * 0.62, r * 0.78, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // 繊細な翅脈
    ctx.strokeStyle = rgba(PALETTE.inkDeep, 0.32);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.28, r * 1.15);
    ctx.moveTo(0, 0);
    ctx.lineTo(-r * 0.72, r * 0.82);
    ctx.stroke();

    ctx.restore();
  }

  // 細身の墨色の胴体と触角
  ctx.fillStyle = PALETTE.inkDeep;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.65, r * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rgba(PALETTE.inkDeep, 0.7);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(r * 0.55, -1);
  ctx.quadraticCurveTo(r * 0.95, -r * 0.35, r * 1.1, -r * 0.42);
  ctx.moveTo(r * 0.55, 1);
  ctx.quadraticCurveTo(r * 0.95, r * 0.35, r * 1.1, r * 0.42);
  ctx.stroke();

  ctx.restore();
}

// 5. 紅傘お化け (Crimson Umbrella / 唐傘妖怪)
function drawCrimsonUmbrella(ctx, r, lookA, e, stamps, elapsed) {
  const spin = elapsed * 2.6 + e.phase;

  // 背景に淡い紅梅の滲み
  const aura = stamps.getStamp(PALETTE.crimson, e.variant, 36, {
    alpha: 0.34,
    wobble: 0.22,
    splatters: 1,
  });
  const asz = r * 4.2;
  ctx.drawImage(aura, -asz / 2, -asz / 2, asz, asz);

  // 回転する和傘本体
  ctx.save();
  ctx.rotate(spin);

  const petals = 12;
  ctx.fillStyle = rgba(PALETTE.crimson, 0.88);
  ctx.beginPath();
  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const aMid = ((i + 0.5) / petals) * Math.PI * 2;
    const a1 = ((i + 1) / petals) * Math.PI * 2;
    const x0 = Math.cos(a0) * r * 1.05;
    const y0 = Math.sin(a0) * r * 1.05;
    const xm = Math.cos(aMid) * r * 0.94;
    const ym = Math.sin(aMid) * r * 0.94;
    const x1 = Math.cos(a1) * r * 1.05;
    const y1 = Math.sin(a1) * r * 1.05;
    if (i === 0) ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(xm, ym, x1, y1);
  }
  ctx.closePath();
  ctx.fill();

  // 内側の生成り蛇の目模様
  ctx.strokeStyle = rgba(PALETTE.paperBase, 0.78);
  ctx.lineWidth = r * 0.22;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // 放射状の竹骨
  ctx.strokeStyle = rgba(PALETTE.inkDeep, 0.42);
  ctx.lineWidth = 0.9;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 1.04, Math.sin(a) * r * 1.04);
    ctx.stroke();
  }

  // 傘の中央のろくろ
  ctx.fillStyle = PALETTE.inkDeep;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 進行方向を見据える鋭い妖怪の一つ目（回転せずプレイヤーを見る）
  const ex = Math.cos(lookA) * r * 0.44;
  const ey = Math.sin(lookA) * r * 0.44;
  ctx.fillStyle = PALETTE.paperBase;
  ctx.beginPath();
  ctx.ellipse(ex, ey, r * 0.3, r * 0.2, lookA, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.inkDeep;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = PALETTE.inkDeep;
  ctx.beginPath();
  ctx.arc(ex + Math.cos(lookA) * r * 0.06, ey + Math.sin(lookA) * r * 0.06, r * 0.11, 0, Math.PI * 2);
  ctx.fill();
}

// 6. ボス：金泥の九尾 (Gilded Nine-Tails)
function drawGildedNineTails(ctx, r, lookA, e, stamps, elapsed) {
  ctx.save();
  ctx.rotate(lookA);

  // 9本の壮麗な水彩の尾（背後に扇状に広がり波打つ）
  const tailCount = 9;
  for (let i = 0; i < tailCount; i++) {
    const frac = (i / (tailCount - 1)) * 2 - 1; // -1 .. 1
    const baseAngle = Math.PI + frac * 1.32;
    const wave = Math.sin(elapsed * 3.8 + i * 0.85) * 0.24;
    const tailLen = r * (1.85 + (1 - Math.abs(frac)) * 0.45);

    ctx.save();
    ctx.rotate(baseAngle + wave);

    const grad = ctx.createLinearGradient(0, 0, tailLen, 0);
    grad.addColorStop(0, rgba(PALETTE.plum, 0.86));
    grad.addColorStop(0.55, rgba(PALETTE.crimson, 0.78));
    grad.addColorStop(1, rgba(PALETTE.gold, 0.92));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(r * 0.2, 0);
    ctx.quadraticCurveTo(tailLen * 0.55, -r * 0.34, tailLen, 0);
    ctx.quadraticCurveTo(tailLen * 0.55, r * 0.34, r * 0.2, 0);
    ctx.fill();

    // 尾の中央に走る金泥の筋
    ctx.strokeStyle = rgba(PALETTE.paperBase, 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(r * 0.4, 0);
    ctx.lineTo(tailLen * 0.85, 0);
    ctx.stroke();

    ctx.restore();
  }

  // 本体の水彩ブロブ（紫紺〜紅梅の重なり）
  const body = stamps.getStamp(PALETTE.plum, 2, 56, {
    alpha: 0.92,
    wobble: 0.18,
    edgeStrength: 0.55,
    splatters: 4,
  });
  const bsz = r * 3.8;
  ctx.drawImage(body, -bsz / 2, -bsz / 2, bsz, bsz);

  // 大きな気高い狐耳（金泥縁取り）
  for (const side of [-1, 1]) {
    ctx.fillStyle = rgba(PALETTE.inkDeep, 0.9);
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, side * r * 0.46);
    ctx.lineTo(-r * 0.62, side * r * 1.26);
    ctx.lineTo(r * 0.5, side * r * 0.65);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = rgba(PALETTE.crimson, 0.78);
    ctx.beginPath();
    ctx.moveTo(-r * 0.08, side * r * 0.58);
    ctx.lineTo(-r * 0.46, side * r * 1.06);
    ctx.lineTo(r * 0.32, side * r * 0.68);
    ctx.closePath();
    ctx.fill();
  }

  // 額の朱色の狐紋（宝珠印）
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(r * 0.68, 0);
  ctx.lineTo(r * 0.42, -r * 0.14);
  ctx.lineTo(r * 0.22, 0);
  ctx.lineTo(r * 0.42, r * 0.14);
  ctx.closePath();
  ctx.fill();

  // 妖しく輝く金眼と朱の隈取り
  for (const side of [-1, 1]) {
    ctx.fillStyle = rgba(PALETTE.crimson, 0.8);
    ctx.beginPath();
    ctx.ellipse(r * 0.35, side * r * 0.32, r * 0.24, r * 0.12, side * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF5CC';
    ctx.beginPath();
    ctx.ellipse(r * 0.38, side * r * 0.3, r * 0.18, r * 0.075, side * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// 7. 春の大ボス：桜龍・花嵐 (Sakura Dragon)
function drawSakuraDragon(ctx, r, lookA, e, stamps, elapsed) {
  ctx.save();
  ctx.rotate(lookA);
  for (let s = 4; s >= 1; s--) {
    const sx = -s * r * 0.56;
    const sy = Math.sin(elapsed * 5.2 - s * 0.85) * r * 0.34;
    const sr = r * (0.72 - s * 0.09);
    ctx.fillStyle = rgba(s % 2 === 0 ? PALETTE.sakura : PALETTE.crimson, 0.84);
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.gold, 0.72);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  const head = stamps.getStamp(PALETTE.sakura, 1, 52, { alpha: 0.92, wobble: 0.16, splatters: 3 });
  const hsz = r * 3.5;
  ctx.drawImage(head, -hsz / 2, -hsz / 2, hsz, hsz);

  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, side * r * 0.45);
    ctx.quadraticCurveTo(-r * 0.6, side * r * 1.15, -r * 1.05, side * r * 0.95);
    ctx.stroke();
    ctx.fillStyle = '#FFF7D6';
    ctx.beginPath();
    ctx.ellipse(r * 0.36, side * r * 0.3, r * 0.18, r * 0.09, side * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 8. 夏の大ボス：蓮海の海坊主 (Lotus Umibozu)
function drawLotusUmibozu(ctx, r, lookA, e, stamps, elapsed) {
  const wave = Math.sin(elapsed * 3.2) * 0.08;
  ctx.save();
  ctx.strokeStyle = rgba(PALETTE.cerulean, 0.55);
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * (1.12 + wave), 0, Math.PI * 2);
  ctx.stroke();

  const body = stamps.getStamp(PALETTE.indigo, 3, 56, { alpha: 0.94, wobble: 0.22, splatters: 4 });
  const bsz = r * 4.0;
  ctx.drawImage(body, -bsz / 2, -bsz / 2, bsz, bsz);

  const ex = Math.cos(lookA) * r * 0.24;
  const ey = Math.sin(lookA) * r * 0.24;
  const px = -Math.sin(lookA) * r * 0.3;
  const py = Math.cos(lookA) * r * 0.3;
  ctx.fillStyle = '#FFF3B8';
  ctx.beginPath();
  ctx.arc(ex + px, ey + py, r * 0.16, 0, Math.PI * 2);
  ctx.arc(ex - px, ey - py, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 9. 秋の大ボス：紅葉大天狗 (Maple Tengu)
function drawMapleTengu(ctx, r, lookA, e, stamps, elapsed) {
  const flap = 0.72 + Math.sin(elapsed * 7) * 0.25;
  ctx.save();
  ctx.rotate(lookA);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side * flap);
    ctx.fillStyle = rgba(PALETTE.vermilion, 0.85);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.2);
    ctx.quadraticCurveTo(-r * 0.3, r * 1.65, -r * 1.35, r * 1.2);
    ctx.quadraticCurveTo(-r * 0.7, r * 0.5, 0, r * 0.2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
  const body = stamps.getStamp(PALETTE.crimson, 0, 50, { alpha: 0.92, wobble: 0.18, splatters: 3 });
  const bsz = r * 3.5;
  ctx.drawImage(body, -bsz / 2, -bsz / 2, bsz, bsz);

  ctx.fillStyle = PALETTE.inkDeep;
  ctx.fillRect(-r * 0.28, -r * 0.22, r * 0.4, r * 0.44);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(-r * 0.28, -r * 0.22, r * 0.4, r * 0.44);

  ctx.fillStyle = '#FFF5CC';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(r * 0.35, side * r * 0.28, r * 0.17, r * 0.08, side * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 10. 冬の大ボス：墨雪の雪女帝 (Snow Empress)
function drawSnowEmpress(ctx, r, lookA, e, stamps, elapsed) {
  ctx.save();
  ctx.save();
  ctx.rotate(elapsed * 0.75);
  ctx.strokeStyle = rgba(PALETTE.cerulean, 0.75);
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 1.45, Math.sin(a) * r * 1.45);
    ctx.stroke();
  }
  ctx.restore();

  const body = stamps.getStamp('#DCE8F4', 2, 54, { alpha: 0.94, wobble: 0.18, splatters: 3 });
  const bsz = r * 3.8;
  ctx.drawImage(body, -bsz / 2, -bsz / 2, bsz, bsz);

  ctx.strokeStyle = rgba(PALETTE.ultramarine, 0.75);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  const ex = Math.cos(lookA) * r * 0.25;
  const ey = Math.sin(lookA) * r * 0.25;
  const px = -Math.sin(lookA) * r * 0.24;
  const py = Math.cos(lookA) * r * 0.24;
  ctx.fillStyle = PALETTE.indigo;
  ctx.beginPath();
  ctx.arc(ex + px, ey + py, r * 0.11, 0, Math.PI * 2);
  ctx.arc(ex - px, ey - py, r * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
