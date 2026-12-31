// ============================================================================
// 画室（永続強化・金泥通貨）＆ My画廊（落款つき水彩作品アーカイブ）
// ============================================================================

const STORAGE_KEY = 'aquarelle_survivors_meta_v1';

export const ATELIER_UPGRADES = [
  {
    id: 'atk',
    name: '硯の研ぎ',
    en: 'Inkstone Polish',
    icon: '🖌',
    maxLevel: 5,
    baseCost: 35,
    costStep: 30,
    desc: 'すべての攻撃威力 +8% / Lv',
  },
  {
    id: 'hp',
    name: '良質の越前和紙',
    en: 'Fine Echizen Washi',
    icon: '📜',
    maxLevel: 5,
    baseCost: 30,
    costStep: 25,
    desc: '最大HP +15・自然回復 +0.15 / Lv',
  },
  {
    id: 'cd',
    name: '名匠の筆さばき',
    en: 'Master Stroke',
    icon: '💧',
    maxLevel: 5,
    baseCost: 45,
    costStep: 35,
    desc: '武器クールダウン -4% / Lv',
  },
  {
    id: 'xp',
    name: '金箔の余韻',
    en: 'Gilded Fortune',
    icon: '✨',
    maxLevel: 5,
    baseCost: 35,
    costStep: 30,
    desc: '獲得経験値 +10%・吸引範囲 +12% / Lv',
  },
  {
    id: 'spd',
    name: '疾風の草履',
    en: 'Wind Sandals',
    icon: '🍃',
    maxLevel: 5,
    baseCost: 30,
    costStep: 25,
    desc: '移動速度 +5% / Lv',
  },
];

export function getUpgradeCost(def, currentLevel) {
  return def.baseCost + currentLevel * def.costStep;
}

export function generateArtworkTitle(stageName, charName, reactions, kills) {
  const seasonPrefix = (stageName || '春・桜霧の野').split('・')[1] || '白紙の野';
  const suffix =
    reactions >= 8
      ? '極彩混色の絵巻'
      : kills >= 80
        ? '百鬼夜行祓いの図'
        : kills >= 30
          ? '彩影乱舞の図'
          : '静謐なる初筆';
  return `${seasonPrefix}・${suffix}`;
}

export class MetaProgression {
  constructor() {
    this.data = this.load();
  }

  defaultData() {
    return {
      goldInk: 0,
      upgrades: { atk: 0, hp: 0, cd: 0, xp: 0, spd: 0 },
      gallery: [], // { id, title, date, stageName, charName, time, kills, reactions, level, thumbUrl }
      codex: { enemies: [], recipes: [], clearedStages: [] },
    };
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.defaultData();
      const parsed = JSON.parse(raw);
      return {
        goldInk: Number(parsed.goldInk) || 0,
        upgrades: { atk: 0, hp: 0, cd: 0, xp: 0, spd: 0, ...(parsed.upgrades || {}) },
        gallery: Array.isArray(parsed.gallery) ? parsed.gallery.slice(0, 6) : [],
        codex: {
          enemies: Array.isArray(parsed.codex?.enemies) ? parsed.codex.enemies : [],
          recipes: Array.isArray(parsed.codex?.recipes) ? parsed.codex.recipes : [],
          clearedStages: Array.isArray(parsed.codex?.clearedStages) ? parsed.codex.clearedStages : [],
        },
      };
    } catch {
      return this.defaultData();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // 容量超過時は古い作品を削って再保存
      if (this.data.gallery.length > 1) {
        this.data.gallery.pop();
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        } catch {
          // ignore
        }
      }
    }
  }

  getBonuses() {
    const u = this.data.upgrades;
    return {
      damageBonus: (u.atk || 0) * 0.08,
      hpBonus: (u.hp || 0) * 15,
      regenBonus: (u.hp || 0) * 0.15,
      cdMul: Math.pow(0.96, u.cd || 0),
      xpMul: 1 + (u.xp || 0) * 0.1,
      magnetBonus: (u.xp || 0) * 0.12,
      speedMul: 1 + (u.spd || 0) * 0.05,
    };
  }

  calculateReward({ elapsed, kills, level, reactions, purifies }) {
    return Math.max(
      10,
      Math.round(kills * 2 + (reactions || 0) * 5 + (purifies || 0) * 8 + elapsed / 3 + level * 6)
    );
  }

  awardGoldInk(amount) {
    this.data.goldInk += amount;
    this.save();
    return this.data.goldInk;
  }

  buyUpgrade(id) {
    const def = ATELIER_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const lv = this.data.upgrades[id] || 0;
    if (lv >= def.maxLevel) return false;
    const cost = getUpgradeCost(def, lv);
    if (this.data.goldInk < cost) return false;
    this.data.goldInk -= cost;
    this.data.upgrades[id] = lv + 1;
    this.save();
    return true;
  }

  saveArtwork(entry) {
    this.data.gallery.unshift({
      id: `art_${Date.now()}`,
      ...entry,
    });
    if (this.data.gallery.length > 6) {
      this.data.gallery = this.data.gallery.slice(0, 6);
    }
    this.save();
  }

  deleteArtwork(id) {
    this.data.gallery = this.data.gallery.filter((item) => item.id !== id);
    this.save();
  }

  recordEnemy(enemyId) {
    if (!enemyId || this.data.codex.enemies.includes(enemyId)) return;
    this.data.codex.enemies.push(enemyId);
    this.save();
  }

  recordRecipe(recipeId) {
    if (!recipeId || this.data.codex.recipes.includes(recipeId)) return;
    this.data.codex.recipes.push(recipeId);
    this.save();
  }

  recordStageClear(stageId) {
    if (!stageId || this.data.codex.clearedStages.includes(stageId)) return;
    this.data.codex.clearedStages.push(stageId);
    this.save();
  }
}
