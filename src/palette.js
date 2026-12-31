// 水彩・日本画・ボタニカルアートに着想を得た伝統顔料パレット
export const PALETTE = {
  // 紙・地色
  paperBase: '#F6F1E4',
  paperWarm: '#EFE7D4',
  paperShadow: '#DFD4BC',
  inkDeep: '#1E2430',
  inkSoft: '#3A4354',
  inkMuted: '#6C7582',

  // 顔料カラー
  ultramarine: '#2D5DA1',   // 群青
  indigo: '#1F3A68',        // 藍
  cerulean: '#4B8BB8',      // 浅葱・セルリアン
  vermilion: '#D84A3A',     // 朱色
  crimson: '#B8334A',       // 臙脂・紅梅
  sakura: '#E994A2',        // 桜色
  ochre: '#D99B38',         // 山吹・黄土
  gold: '#CFA349',          // 金泥
  viridian: '#3F7D63',      // 緑青・深緑
  moss: '#769F6E',          // 若草・苔色
  wisteria: '#7E65A8',      // 藤紫
  plum: '#6B3E62',          // 葡萄・紫紺
  charcoal: '#2E3138',      // 墨
  amber: '#E07A3F',         // 琥珀
};

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function mixHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}
