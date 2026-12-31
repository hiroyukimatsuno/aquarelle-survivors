import { AquarelleAudio } from './audio.js';
import { AquarelleGame } from './engine.js';
import { CHARACTERS, ENEMY_TYPES, PASSIVES, SCHOOLS, STAGES, WEAPONS } from './data.js';
import { ALCHEMY_RECIPES } from './alchemy.js';
import { ATELIER_UPGRADES, MetaProgression, getUpgradeCost } from './meta.js';

const canvas = document.getElementById('game-canvas');
const glCanvas = document.getElementById('gl-canvas');
const titleScreen = document.getElementById('title-screen');
const hud = document.getElementById('hud');
const levelupModal = document.getElementById('levelup-modal');
const schoolModal = document.getElementById('school-modal');
const schoolCardContainer = document.getElementById('school-card-container');
const schoolSubtitle = document.getElementById('school-subtitle');
const chestModal = document.getElementById('chest-modal');
const chestScrollEl = chestModal.querySelector('.chest-scroll');
const pageCompleteModal = document.getElementById('page-complete-modal');
const pageCompleteTitle = document.getElementById('page-complete-title');
const pageArtworkPreview = document.getElementById('page-artwork-preview');
const pageArtworkCaption = document.getElementById('page-artwork-caption');
const pageBonusBanner = document.getElementById('page-bonus-banner');
const btnPageSaveGallery = document.getElementById('btn-page-save-gallery');
const btnPageDownload = document.getElementById('btn-page-download');
const btnPageNext = document.getElementById('btn-page-next');
const pageLabel = document.getElementById('page-label');
const pageFill = document.getElementById('page-fill');
const pagePct = document.getElementById('page-pct');
const pauseModal = document.getElementById('pause-modal');
const gameoverModal = document.getElementById('gameover-modal');
const atelierModal = document.getElementById('atelier-modal');
const galleryModal = document.getElementById('gallery-modal');
const codexModal = document.getElementById('codex-modal');
const guideModal = document.getElementById('guide-modal');
const victoryModal = document.getElementById('victory-modal');

const btnStart = document.getElementById('btn-start');
const btnAtelier = document.getElementById('btn-atelier');
const btnGallery = document.getElementById('btn-gallery');
const btnCodex = document.getElementById('btn-codex');
const btnGuide = document.getElementById('btn-guide');
const btnAtelierClose = document.getElementById('btn-atelier-close');
const btnGalleryClose = document.getElementById('btn-gallery-close');
const btnCodexClose = document.getElementById('btn-codex-close');
const btnGuideClose = document.getElementById('btn-guide-close');
const codexGrid = document.getElementById('codex-grid');
const codexProgress = document.getElementById('codex-progress');
const victoryTitle = document.getElementById('victory-title');
const victorySub = document.getElementById('victory-sub');
const victoryArtworkPreview = document.getElementById('victory-artwork-preview');
const victoryArtworkCaption = document.getElementById('victory-artwork-caption');
const btnVictorySave = document.getElementById('btn-victory-save');
const btnVictoryEndless = document.getElementById('btn-victory-endless');
const btnVictoryTitle = document.getElementById('btn-victory-title');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');
const btnResume = document.getElementById('btn-resume');
const btnPauseGuide = document.getElementById('btn-pause-guide');
const btnPauseTitle = document.getElementById('btn-pause-title');
const pauseSummary = document.getElementById('pause-summary');
const btnChestClose = document.getElementById('btn-chest-close');
const btnRetry = document.getElementById('btn-retry');
const btnToTitle = document.getElementById('btn-to-title');
const btnSaveGallery = document.getElementById('btn-save-gallery');
const btnDownloadArt = document.getElementById('btn-download-art');
const titleGoldInk = document.getElementById('title-gold-ink');
const titleGalleryCount = document.getElementById('title-gallery-count');
const titleCodexCount = document.getElementById('title-codex-count');
const guideNewBadge = document.getElementById('guide-new-badge');
const guideTabs = Array.from(document.querySelectorAll('.guide-tab'));
const guidePanes = Array.from(document.querySelectorAll('.guide-pane'));
const atelierGoldInk = document.getElementById('atelier-gold-ink');
const atelierGrid = document.getElementById('atelier-grid');
const galleryGrid = document.getElementById('gallery-grid');
const artworkCaption = document.getElementById('artwork-caption');
const resultGoldBanner = document.getElementById('result-gold-banner');
const charSelector = document.getElementById('char-selector');
const stageSelector = document.getElementById('stage-selector');
const dashWidget = document.getElementById('dash-widget');
const dashFill = document.getElementById('dash-fill');
const gamepadBadge = document.getElementById('gamepad-badge');

const hpFill = document.getElementById('hp-fill');
const hpText = document.getElementById('hp-text');
const xpFill = document.getElementById('xp-fill');
const levelText = document.getElementById('level-text');
const timerText = document.getElementById('timer-text');
const killsText = document.getElementById('kills-text');
const reactionsText = document.getElementById('reactions-text');
const loadoutBar = document.getElementById('loadout-bar');
const bannerEl = document.getElementById('chapter-banner');
const onboardingTipEl = document.getElementById('onboarding-tip');
const bossBarWrap = document.getElementById('boss-bar-wrap');
const bossNameEl = document.getElementById('boss-name');
const bossHpFill = document.getElementById('boss-hp-fill');
const chestTitle = document.getElementById('chest-title');
const chestRewardsEl = document.getElementById('chest-rewards');

const levelupSubtitle = document.getElementById('levelup-subtitle');
const cardContainer = document.getElementById('card-container');

const resultTime = document.getElementById('result-time');
const resultKills = document.getElementById('result-kills');
const resultReactions = document.getElementById('result-reactions');
const resultLevel = document.getElementById('result-level');
const artworkPreview = document.getElementById('artwork-preview');

let latestArtworkUrl = '';
let latestResultData = null;
let latestPageData = null;
let latestVictoryData = null;
let uiFocusIndex = 0;
let uiInputUnlockAt = 0;
let selectedCharacterId = 'traveler';
let selectedStageId = 'spring';

const meta = new MetaProgression();

function lockUiConfirmBriefly(ms = 260) {
  uiInputUnlockAt = performance.now() + ms;
}

function getVisibleFocusableButtons() {
  if (!guideModal.classList.contains('hidden')) {
    return [...guideTabs, btnGuideClose];
  }
  if (!codexModal.classList.contains('hidden')) {
    return [btnCodexClose];
  }
  if (!atelierModal.classList.contains('hidden')) {
    return [...Array.from(atelierGrid.querySelectorAll('.atelier-card:not(:disabled)')), btnAtelierClose];
  }
  if (!galleryModal.classList.contains('hidden')) {
    return [btnGalleryClose];
  }
  if (!victoryModal.classList.contains('hidden')) {
    return [btnVictoryEndless, btnVictorySave, btnVictoryTitle].filter((el) => !el.disabled);
  }
  if (!pageCompleteModal.classList.contains('hidden')) {
    return [btnPageNext, btnPageSaveGallery, btnPageDownload].filter((el) => !el.disabled);
  }
  if (!chestModal.classList.contains('hidden')) {
    return [btnChestClose];
  }
  if (!schoolModal.classList.contains('hidden')) {
    return Array.from(schoolCardContainer.querySelectorAll('.school-card'));
  }
  if (!levelupModal.classList.contains('hidden')) {
    return Array.from(cardContainer.querySelectorAll('.upgrade-card'));
  }
  if (!pauseModal.classList.contains('hidden')) {
    return [btnResume, btnPauseGuide, btnPauseTitle];
  }
  if (!gameoverModal.classList.contains('hidden')) {
    return [btnRetry, btnToTitle, btnSaveGallery, btnDownloadArt].filter((el) => !el.disabled);
  }
  if (!titleScreen.classList.contains('hidden')) {
    return [
      ...Array.from(charSelector.querySelectorAll('.char-option')),
      ...Array.from(stageSelector.querySelectorAll('.stage-option')),
      btnStart,
      btnAtelier,
      btnGallery,
      btnCodex,
      btnGuide,
    ];
  }
  return [];
}

function updateGamepadFocusHighlight() {
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  const items = getVisibleFocusableButtons();
  if (items.length === 0) return;
  uiFocusIndex = ((uiFocusIndex % items.length) + items.length) % items.length;
  const target = items[uiFocusIndex];
  target.classList.add('gp-focus');
  target.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
}

function handleUiCancel() {
  if (!guideModal.classList.contains('hidden')) {
    btnGuideClose.click();
    return true;
  }
  if (!codexModal.classList.contains('hidden')) {
    btnCodexClose.click();
    return true;
  }
  if (!atelierModal.classList.contains('hidden')) {
    btnAtelierClose.click();
    return true;
  }
  if (!galleryModal.classList.contains('hidden')) {
    btnGalleryClose.click();
    return true;
  }
  if (!pauseModal.classList.contains('hidden')) {
    btnResume.click();
    return true;
  }
  if (!chestModal.classList.contains('hidden') && performance.now() >= uiInputUnlockAt) {
    btnChestClose.click();
    return true;
  }
  return false;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const audio = new AquarelleAudio();

const game = new AquarelleGame(
  canvas,
  audio,
  {
    onHudUpdate(data) {
      const hpPct = Math.max(0, Math.min(100, (data.hp / data.maxHp) * 100));
      hpFill.style.width = `${hpPct}%`;
      hpText.textContent = `${Math.ceil(data.hp)} / ${data.maxHp}`;

      const xpPct = Math.max(0, Math.min(100, (data.xp / data.xpToNext) * 100));
      xpFill.style.width = `${xpPct}%`;
      xpFill.classList.toggle('ready-pulse', xpPct >= 99.9);
      levelText.textContent = `Lv.${data.level}`;
      timerText.textContent = formatTime(data.elapsed);
      killsText.textContent = `${data.kills}`;
      reactionsText.textContent = `${data.reactions || 0}`;

      if (data.bannerText) {
        if (bannerEl.textContent !== data.bannerText) {
          bannerEl.textContent = data.bannerText;
        }
        bannerEl.classList.add('visible');
      } else {
        bannerEl.classList.remove('visible');
      }

      if (data.boss) {
        bossBarWrap.classList.remove('hidden');
        bossNameEl.textContent = data.boss.name;
        const bpct = Math.max(0, Math.min(100, (data.boss.hp / data.boss.maxHp) * 100));
        bossHpFill.style.width = `${bpct}%`;
      } else {
        bossBarWrap.classList.add('hidden');
      }

      const dashPct = Math.max(0, Math.min(100, (data.dashReadyRatio ?? 1) * 100));
      dashFill.style.width = `${dashPct}%`;
      dashWidget.classList.toggle('ready', dashPct >= 99.5);

      const fillPct = Math.max(0, Math.min(100, Math.round(data.canvasFill || 0)));
      pageLabel.textContent = `作品${data.pageNumber || 1}`;
      pageFill.style.width = `${fillPct}%`;
      pagePct.textContent = `${fillPct}%`;

      // 開始16秒間の3段階ワンラインガイド（初心者でも迷わない導線）
      let tip = '';
      if (data.elapsed < 5.5) {
        tip = '① 移動だけでOK！攻撃は自動で発動します';
      } else if (data.elapsed < 11) {
        tip = '② 青い雫を拾ってレベルアップ ／ Space・右クリックで無敵ダッシュ';
      } else if (data.elapsed < 16.5) {
        tip = '③ 違う色の絵具が重なると「混色爆発」！上部の作品100%で1枚完成';
      }
      if (tip) {
        if (onboardingTipEl.textContent !== tip) onboardingTipEl.textContent = tip;
        onboardingTipEl.classList.add('visible');
      } else {
        onboardingTipEl.classList.remove('visible');
      }

      renderLoadout(data.weapons, data.passives, data.evolutions || [], data.schools || []);
    },

    onGamepadStatus(connected) {
      gamepadBadge.classList.toggle('hidden', !connected);
    },

    onGamepadUI(pad) {
      if (pad.cancelPressed) {
        if (handleUiCancel()) return;
      }
      const items = getVisibleFocusableButtons();
      if (items.length === 0) return;

      if (pad.navX !== 0 || pad.navY !== 0) {
        const delta = pad.navX !== 0 ? pad.navX : pad.navY;
        uiFocusIndex = (uiFocusIndex + delta + items.length) % items.length;
        updateGamepadFocusHighlight();
      }
      if (pad.confirmPressed && performance.now() >= uiInputUnlockAt) {
        const target = items[Math.max(0, Math.min(uiFocusIndex, items.length - 1))];
        target?.click();
      }
    },

    onLevelUp(level, choices) {
      levelupSubtitle.textContent = `Lv.${level} 到達 — 強化を1つ選ぶ（←→ / 1〜3 / Enter / 🎮A）`;
      cardContainer.innerHTML = '';

      choices.forEach((choice, idx) => {
        const card = document.createElement('button');
        card.className = choice.isEvolution ? 'upgrade-card evolution' : 'upgrade-card';
        card.style.setProperty('--card-accent', choice.color);
        const badgeLabel = choice.isEvolution ? '極意昇華' : choice.isNew ? '新規習得' : `Lv.${choice.nextLevel}`;
        const kindLabel = choice.isEvolution
          ? '★ 極意奥義（進化）'
          : choice.kind === 'weapon'
            ? '自動攻撃（水彩技法）'
            : 'パッシブ強化（画材）';
        card.innerHTML = `
          <div class="card-hotkey">${idx + 1}</div>
          <div class="card-badge">${badgeLabel}</div>
          <div class="card-icon" style="background: color-mix(in srgb, ${choice.color} 18%, transparent); color: ${choice.color};">
            ${choice.icon}
          </div>
          <div class="card-title">${choice.name}</div>
          <div class="card-en">${choice.en}</div>
          <p class="card-desc">${choice.description}</p>
          ${choice.pairHint ? `<div class="card-pair ${choice.pairOwned ? 'owned' : ''}">${choice.pairHint}</div>` : ''}
          <div class="card-kind">${kindLabel}</div>
        `;
        card.addEventListener('mouseenter', () => {
          uiFocusIndex = idx;
          updateGamepadFocusHighlight();
        });
        card.addEventListener('click', () => {
          levelupModal.classList.add('hidden');
          document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
          game.applyUpgrade(choice);
        });
        cardContainer.appendChild(card);
      });

      levelupModal.classList.remove('hidden');
      uiFocusIndex = 0;
      lockUiConfirmBriefly(260);
      updateGamepadFocusHighlight();
    },

    onSchoolOpen(level, choices) {
      schoolSubtitle.textContent = `第 ${level} 筆の境地 — 秘伝の流派を選ぶ（←→ / 1〜3 / Enter / 🎮A）`;
      schoolCardContainer.innerHTML = '';
      choices.forEach((sc, idx) => {
        const card = document.createElement('button');
        card.className = 'school-card';
        card.style.setProperty('--card-accent', sc.color);
        card.innerHTML = `
          <div class="card-hotkey">${idx + 1}</div>
          <div class="school-seal">${sc.seal}</div>
          <div class="card-title">${sc.name}</div>
          <div class="card-en">${sc.en}</div>
          <p class="card-desc">${sc.description}</p>
          <div class="card-kind">✦ 秘伝流派</div>
        `;
        card.addEventListener('mouseenter', () => {
          uiFocusIndex = idx;
          updateGamepadFocusHighlight();
        });
        card.addEventListener('click', () => {
          schoolModal.classList.add('hidden');
          document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
          game.applySchool(sc);
        });
        schoolCardContainer.appendChild(card);
      });
      schoolModal.classList.remove('hidden');
      uiFocusIndex = 0;
      lockUiConfirmBriefly(260);
      updateGamepadFocusHighlight();
    },

    onChestOpen(isBossChest, rewards, tier = 'normal') {
      chestScrollEl.classList.toggle('jackpot', tier === 'jackpot');
      chestTitle.textContent =
        tier === 'jackpot'
          ? '★ 極上大当たり — 五連宝巻 ★'
          : tier === 'triple'
            ? '大当たり — 三連宝巻'
            : isBossChest
              ? '大妖の漆箱 — 彩りの宝巻'
              : '漆箱開封 — 彩りの宝巻';
      chestRewardsEl.innerHTML = '';
      rewards.forEach((rw, idx) => {
        const el = document.createElement('div');
        el.className = 'chest-item';
        el.style.opacity = '0';
        el.style.setProperty('--item-color', rw.color);
        el.innerHTML = `
          <div class="chest-item-badge">${rw.badge}</div>
          <div class="chest-item-icon">${rw.icon}</div>
          <div class="chest-item-name">${rw.name}</div>
          <div class="chest-item-desc">${rw.description}</div>
        `;
        chestRewardsEl.appendChild(el);
        setTimeout(() => {
          el.classList.add('reveal');
          audio.playJackpotStep(idx);
        }, idx * 170);
      });
      chestModal.classList.remove('hidden');
      uiFocusIndex = 0;
      lockUiConfirmBriefly(360);
      updateGamepadFocusHighlight();
    },

    onPageComplete(pageData) {
      latestPageData = pageData;
      pageCompleteTitle.textContent = `第${pageData.pageNumber}紙 完成 — 落款`;
      pageArtworkPreview.src = pageData.artworkUrl;
      pageArtworkCaption.textContent = `${pageData.artworkTitle} — ${pageData.charName} / ${pageData.date}`;
      pageBonusBanner.textContent = `頁めくり特典：HP 50%回復・金泥 +30・筆勢 +${pageData.nextBonusPct}%`;
      btnPageSaveGallery.disabled = false;
      btnPageSaveGallery.textContent = 'My画廊に収蔵';
      pageCompleteModal.classList.remove('hidden');
      uiFocusIndex = 0;
      lockUiConfirmBriefly(360);
      updateGamepadFocusHighlight();
    },

    onPauseChange(paused) {
      pauseModal.classList.toggle('hidden', !paused);
      uiFocusIndex = 0;
      if (paused) {
        renderPauseSummary();
        lockUiConfirmBriefly(180);
        updateGamepadFocusHighlight();
      } else {
        document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
      }
    },

    onVictory(data) {
      latestVictoryData = data;
      victoryTitle.textContent = `大団円 — ${data.stageName} 完走`;
      victorySub.textContent = `大妖「${data.bossName}」を封じ、見事なる百鬼絵巻を完成させた`;
      victoryArtworkPreview.src = data.artworkUrl;
      victoryArtworkCaption.textContent = `${data.artworkTitle} — ${data.charName} / ${data.date}`;
      btnVictorySave.disabled = false;
      btnVictorySave.textContent = 'My画廊に収蔵';
      syncGoldDisplay();
      victoryModal.classList.remove('hidden');
      uiFocusIndex = 0;
      lockUiConfirmBriefly(400);
      updateGamepadFocusHighlight();
    },

    onGameOver(result) {
      hud.classList.add('hidden');
      levelupModal.classList.add('hidden');
      schoolModal.classList.add('hidden');
      chestModal.classList.add('hidden');
      pauseModal.classList.add('hidden');

      resultTime.textContent = formatTime(result.elapsed);
      resultKills.textContent = `${result.kills}`;
      resultReactions.textContent = `${result.reactions || 0}`;
      resultLevel.textContent = `Lv.${result.level}`;
      resultGoldBanner.textContent = `金泥 +${result.earnedGold || 0} 獲得（所持：${meta.data.goldInk}）`;
      artworkCaption.textContent = `${result.artworkTitle || '水彩の残響'} — ${result.charName || ''} / ${result.date || ''}`;
      latestArtworkUrl = result.artworkUrl;
      latestResultData = result;
      artworkPreview.src = result.artworkUrl;
      btnSaveGallery.disabled = false;
      btnSaveGallery.textContent = 'My画廊に飾る';
      syncGoldDisplay();

      gameoverModal.classList.remove('hidden');
      uiFocusIndex = 0;
      lockUiConfirmBriefly(300);
      updateGamepadFocusHighlight();
    },
  },
  meta,
  glCanvas
);

let lastLoadoutSignature = '';
function renderLoadout(weapons, passives, evolutions = [], schools = []) {
  const sig = JSON.stringify([weapons, passives, evolutions, schools]);
  if (sig === lastLoadoutSignature) return;
  lastLoadoutSignature = sig;
  const evSet = new Set(evolutions);

  loadoutBar.innerHTML = '';
  for (const scId of schools) {
    const def = SCHOOLS[scId];
    if (!def) continue;
    const pill = document.createElement('div');
    pill.className = 'loadout-pill school';
    pill.title = `${def.name}：${def.description}`;
    pill.innerHTML = `<span class="pill-icon">${def.seal}</span><span class="pill-lv">流</span>`;
    loadoutBar.appendChild(pill);
  }
  for (const [id, lv] of Object.entries(weapons)) {
    const def = WEAPONS[id];
    if (!def) continue;
    const isEv = evSet.has(id);
    const pill = document.createElement('div');
    pill.className = isEv ? 'loadout-pill evolved' : 'loadout-pill';
    pill.title = isEv ? `${def.evolution.name}（極意）` : `${def.name} Lv.${lv}`;
    pill.style.borderColor = def.color;
    pill.innerHTML = `<span class="pill-icon">${isEv ? def.evolution.icon : def.icon}</span><span class="pill-lv">${isEv ? '極' : lv}</span>`;
    loadoutBar.appendChild(pill);
  }
  for (const [id, lv] of Object.entries(passives)) {
    const def = PASSIVES[id];
    if (!def) continue;
    const pill = document.createElement('div');
    pill.className = 'loadout-pill passive';
    pill.title = `${def.name} Lv.${lv}`;
    pill.style.borderColor = def.color;
    pill.innerHTML = `<span class="pill-icon">${def.icon}</span><span class="pill-lv">${lv}</span>`;
    loadoutBar.appendChild(pill);
  }
}

function syncGoldDisplay() {
  titleGoldInk.textContent = String(meta.data.goldInk);
  atelierGoldInk.textContent = String(meta.data.goldInk);
  const gCount = meta.data.gallery?.length || 0;
  if (titleGalleryCount) titleGalleryCount.textContent = `${gCount}作品`;
  const seenE = meta.data.codex?.enemies?.length || 0;
  const seenR = meta.data.codex?.recipes?.length || 0;
  const totalCodex = Object.keys(ENEMY_TYPES).length + Object.keys(ALCHEMY_RECIPES).length;
  if (titleCodexCount) titleCodexCount.textContent = `${seenE + seenR}/${totalCodex}`;
  if (guideNewBadge) {
    const isFresh = meta.data.goldInk === 0 && seenE === 0;
    guideNewBadge.textContent = isFresh ? '初回おすすめ' : '遊び方';
    guideNewBadge.classList.toggle('highlight', isFresh);
  }
}

function selectGuideTab(tabId) {
  guideTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabId));
  guidePanes.forEach((pane) => pane.classList.toggle('active', pane.dataset.pane === tabId));
}

guideTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectGuideTab(btn.dataset.tab);
  });
});

function renderSelectors() {
  charSelector.innerHTML = '';
  for (const ch of Object.values(CHARACTERS)) {
    const btn = document.createElement('button');
    btn.className = ch.id === selectedCharacterId ? 'char-option selected' : 'char-option';
    btn.style.setProperty('--opt-color', ch.accent);
    btn.innerHTML = `
      <div class="char-opt-name">${ch.name}</div>
      <div class="char-opt-weapon">${ch.weaponLabel}</div>
      <div class="char-opt-trait">${ch.trait}</div>
    `;
    btn.addEventListener('click', () => {
      selectedCharacterId = ch.id;
      game.setCharacter(ch.id);
      renderSelectors();
    });
    charSelector.appendChild(btn);
  }

  stageSelector.innerHTML = '';
  const clearedSet = new Set(meta.data.codex?.clearedStages || []);
  for (const st of Object.values(STAGES)) {
    const btn = document.createElement('button');
    btn.className = st.id === selectedStageId ? 'stage-option selected' : 'stage-option';
    btn.style.setProperty('--opt-color', st.accent);
    btn.title = `${st.gimmickName}：${st.gimmickDesc}`;
    btn.innerHTML = `${st.name}${clearedSet.has(st.id) ? ' ★' : ''}<div style="font-size:10px;font-weight:400;color:var(--ink-soft);margin-top:2px;">${st.gimmickName}</div>`;
    btn.addEventListener('click', () => {
      selectedStageId = st.id;
      game.setStage(st.id);
      renderSelectors();
    });
    stageSelector.appendChild(btn);
  }
}

function renderCodex() {
  const seenEnemies = new Set(meta.data.codex?.enemies || []);
  const seenRecipes = new Set(meta.data.codex?.recipes || []);
  const enemies = Object.values(ENEMY_TYPES);
  const recipes = Object.values(ALCHEMY_RECIPES);
  const total = enemies.length + recipes.length;
  const found = enemies.filter((e) => seenEnemies.has(e.id)).length + recipes.filter((r) => seenRecipes.has(r.id)).length;
  codexProgress.textContent = `${found} / ${total}`;

  codexGrid.innerHTML = '';
  for (const e of enemies) {
    const unlocked = seenEnemies.has(e.id);
    const card = document.createElement('div');
    card.className = unlocked ? 'codex-card' : 'codex-card locked';
    card.style.setProperty('--codex-color', e.color);
    card.innerHTML = `
      <div class="codex-tag">${e.isBoss ? '★ 大妖ボス' : '百鬼妖怪'}</div>
      <div class="codex-name">${unlocked ? e.name : '？？？'}</div>
      <div class="codex-lore">${unlocked ? e.lore : '戦場で出会うと記録されます。'}</div>
    `;
    codexGrid.appendChild(card);
  }
  for (const r of recipes) {
    const unlocked = seenRecipes.has(r.id);
    const card = document.createElement('div');
    card.className = unlocked ? 'codex-card' : 'codex-card locked';
    card.style.setProperty('--codex-color', r.color);
    card.innerHTML = `
      <div class="codex-tag">水彩混色（${r.formula}）</div>
      <div class="codex-name">${unlocked ? r.name : '？？？'}</div>
      <div class="codex-lore">${unlocked ? r.description : '2色の湿った絵具を重ねると解き明かされます。'}</div>
    `;
    codexGrid.appendChild(card);
  }
}

function renderAtelier() {
  syncGoldDisplay();
  atelierGrid.innerHTML = '';
  for (const def of ATELIER_UPGRADES) {
    const lv = meta.data.upgrades[def.id] || 0;
    const isMax = lv >= def.maxLevel;
    const cost = getUpgradeCost(def, lv);
    const canAfford = !isMax && meta.data.goldInk >= cost;

    const btn = document.createElement('button');
    btn.className = 'atelier-card';
    btn.disabled = !canAfford;
    btn.innerHTML = `
      <div class="atelier-icon">${def.icon}</div>
      <div class="atelier-name">${def.name}</div>
      <div class="atelier-lv">Lv.${lv} / ${def.maxLevel}</div>
      <div class="atelier-desc">${def.desc}</div>
      <div class="atelier-cost">${isMax ? '極め済み' : `金泥 ${cost}`}</div>
    `;
    btn.addEventListener('click', () => {
      if (meta.buyUpgrade(def.id)) {
        audio.unlock();
        audio.playHealChime();
        renderAtelier();
      }
    });
    atelierGrid.appendChild(btn);
  }
}

function renderGallery() {
  galleryGrid.innerHTML = '';
  if (meta.data.gallery.length === 0) {
    galleryGrid.innerHTML =
      '<div class="gallery-empty">まだ飾られた作品がありません。終筆後に「My画廊に飾る」で落款つきの水彩画を収蔵できます。</div>';
    return;
  }

  for (const item of meta.data.gallery) {
    const card = document.createElement('div');
    card.className = 'gallery-card';
    card.innerHTML = `
      <img src="${item.thumbUrl}" alt="${item.title}" />
      <div class="gallery-title">${item.title}</div>
      <div class="gallery-meta">${item.date} / ${item.charName} / ${item.time} / 妖${item.kills}・混色${item.reactions}</div>
      <div class="gallery-card-actions">
        <button class="gallery-mini-btn btn-dl">保存</button>
        <button class="gallery-mini-btn btn-del">外す</button>
      </div>
    `;
    card.querySelector('.btn-dl').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = item.thumbUrl;
      a.download = `${item.title}.jpg`;
      a.click();
    });
    card.querySelector('.btn-del').addEventListener('click', () => {
      meta.deleteArtwork(item.id);
      renderGallery();
    });
    galleryGrid.appendChild(card);
  }
}

syncGoldDisplay();
renderSelectors();
uiFocusIndex = getVisibleFocusableButtons().indexOf(btnStart);
if (uiFocusIndex >= 0) updateGamepadFocusHighlight();

function renderPauseSummary() {
  const p = game.player;
  const rows = [];
  rows.push(
    `<div class="pause-summary-row"><span>画帖・筆勢</span><strong>第${game.pageNumber}紙 (${Math.round(game.canvasFill)}%) / 筆勢 +${game.pageBonusStacks * 12}%</strong></div>`
  );

  for (const [id, lv] of Object.entries(p.weapons)) {
    const w = WEAPONS[id];
    if (!w) continue;
    const evolved = p.evolutions.has(id);
    const pair = w.evolvesWith ? PASSIVES[w.evolvesWith] : null;
    const pairHas = pair && (p.passives[pair.id] || 0) > 0;
    const status = evolved
      ? `★ 極意：${w.evolution.name}`
      : `Lv.${lv}${pair ? `（ペア：${pair.name}${pairHas ? ' ✓' : ''}）` : ''}`;
    rows.push(`<div class="pause-summary-row"><span>${w.icon} ${w.name}</span><strong>${status}</strong></div>`);
  }

  if (p.schools.size > 0) {
    const names = Array.from(p.schools)
      .map((id) => SCHOOLS[id]?.name)
      .filter(Boolean)
      .join(' / ');
    rows.push(`<div class="pause-summary-row"><span>✦ 習得流派</span><strong>${names}</strong></div>`);
  }

  pauseSummary.innerHTML = rows.join('');
}

// 全UI共通のキーボードナビゲーション（矢印・WASD・Enter・Space・1〜3・Esc）
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();

  // Escapeキーを一元管理（サブモーダル優先 → ポーズトグル）
  if (k === 'escape') {
    if (handleUiCancel()) {
      e.preventDefault();
      return;
    }
    if (game.state === 'playing') {
      e.preventDefault();
      game.setPaused(true);
      return;
    }
    return;
  }

  const modalActive =
    game.state !== 'playing' ||
    !guideModal.classList.contains('hidden') ||
    !codexModal.classList.contains('hidden') ||
    !atelierModal.classList.contains('hidden') ||
    !galleryModal.classList.contains('hidden');
  if (!modalActive) return;

  const items = getVisibleFocusableButtons();
  if (items.length === 0) return;

  // 1・2・3キーで「彩りの啓示」や「流派開眼」をダイレクト選択
  if (
    (k === '1' || k === '2' || k === '3') &&
    (!levelupModal.classList.contains('hidden') || !schoolModal.classList.contains('hidden'))
  ) {
    const idx = Number(k) - 1;
    if (items[idx] && performance.now() >= uiInputUnlockAt) {
      e.preventDefault();
      items[idx].click();
    }
    return;
  }

  if (k === 'arrowleft' || k === 'arrowup' || k === 'a' || k === 'w') {
    e.preventDefault();
    uiFocusIndex = (uiFocusIndex - 1 + items.length) % items.length;
    updateGamepadFocusHighlight();
    return;
  }

  if (k === 'arrowright' || k === 'arrowdown' || k === 'd' || k === 's') {
    e.preventDefault();
    uiFocusIndex = (uiFocusIndex + 1) % items.length;
    updateGamepadFocusHighlight();
    return;
  }

  if (k === 'enter' || k === ' ') {
    e.preventDefault();
    if (performance.now() >= uiInputUnlockAt) {
      const target = items[Math.max(0, Math.min(uiFocusIndex, items.length - 1))];
      target?.click();
    }
  }
});

// 縮地ボタン：タッチでも即座に反応（仮想スティックと同時押し可能）
dashWidget.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  game.triggerDash();
});

btnChestClose.addEventListener('click', () => {
  chestModal.classList.add('hidden');
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  game.closeChest();
});

btnPageSaveGallery.addEventListener('click', () => {
  if (!latestPageData) return;
  meta.saveArtwork({
    title: latestPageData.artworkTitle,
    date: latestPageData.date,
    stageName: latestPageData.stageName,
    charName: latestPageData.charName,
    time: formatTime(latestPageData.elapsed || 0),
    kills: latestPageData.kills || 0,
    reactions: latestPageData.reactions || 0,
    level: latestPageData.level || 1,
    thumbUrl: latestPageData.thumbUrl || latestPageData.artworkUrl,
  });
  btnPageSaveGallery.disabled = true;
  btnPageSaveGallery.textContent = 'My画廊に収蔵しました ✓';
  uiFocusIndex = 0;
  updateGamepadFocusHighlight();
});

btnPageDownload.addEventListener('click', () => {
  if (!latestPageData?.artworkUrl) return;
  const a = document.createElement('a');
  a.href = latestPageData.artworkUrl;
  a.download = `${latestPageData.artworkTitle || 'aquarelle-page'}.png`;
  a.click();
});

btnPageNext.addEventListener('click', () => {
  pageCompleteModal.classList.add('hidden');
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  syncGoldDisplay();
  game.turnToNextPage();
});

btnAtelier.addEventListener('click', () => {
  renderAtelier();
  atelierModal.classList.remove('hidden');
  uiFocusIndex = 0;
  lockUiConfirmBriefly(180);
  updateGamepadFocusHighlight();
});

btnAtelierClose.addEventListener('click', () => {
  atelierModal.classList.add('hidden');
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  uiFocusIndex = getVisibleFocusableButtons().indexOf(btnStart);
  if (uiFocusIndex < 0) uiFocusIndex = 0;
  updateGamepadFocusHighlight();
});

btnGallery.addEventListener('click', () => {
  renderGallery();
  galleryModal.classList.remove('hidden');
  uiFocusIndex = 0;
  lockUiConfirmBriefly(180);
  updateGamepadFocusHighlight();
});

btnGalleryClose.addEventListener('click', () => {
  galleryModal.classList.add('hidden');
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  uiFocusIndex = getVisibleFocusableButtons().indexOf(btnStart);
  if (uiFocusIndex < 0) uiFocusIndex = 0;
  updateGamepadFocusHighlight();
});

function openGuideModal() {
  selectGuideTab('basics');
  guideModal.classList.remove('hidden');
  guideModal.querySelector('.meta-panel').scrollTop = 0;
  uiFocusIndex = guideTabs.length; // 「秘伝書を閉じる」に初期フォーカス（矢印でタブ切替可能）
  lockUiConfirmBriefly(180);
  updateGamepadFocusHighlight();
}

btnGuide.addEventListener('click', openGuideModal);
btnPauseGuide.addEventListener('click', openGuideModal);

btnGuideClose.addEventListener('click', () => {
  guideModal.classList.add('hidden');
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  uiFocusIndex = 0;
  updateGamepadFocusHighlight();
});

btnCodex.addEventListener('click', () => {
  renderCodex();
  codexModal.classList.remove('hidden');
  codexModal.querySelector('.meta-panel').scrollTop = 0;
  uiFocusIndex = 0;
  lockUiConfirmBriefly(180);
});

btnCodexClose.addEventListener('click', () => {
  codexModal.classList.add('hidden');
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  uiFocusIndex = getVisibleFocusableButtons().indexOf(btnStart);
  if (uiFocusIndex < 0) uiFocusIndex = 0;
  updateGamepadFocusHighlight();
});

btnVictorySave.addEventListener('click', () => {
  if (!latestVictoryData) return;
  meta.saveArtwork({
    title: latestVictoryData.artworkTitle,
    date: latestVictoryData.date,
    stageName: latestVictoryData.stageName,
    charName: latestVictoryData.charName,
    time: formatTime(latestVictoryData.elapsed || 0),
    kills: latestVictoryData.kills || 0,
    reactions: latestVictoryData.reactions || 0,
    level: latestVictoryData.level || 1,
    thumbUrl: latestVictoryData.thumbUrl || latestVictoryData.artworkUrl,
  });
  btnVictorySave.disabled = true;
  btnVictorySave.textContent = 'My画廊に収蔵しました ✓';
});

btnVictoryEndless.addEventListener('click', () => {
  victoryModal.classList.add('hidden');
  document.querySelectorAll('.gp-focus').forEach((el) => el.classList.remove('gp-focus'));
  game.continueEndless();
});

btnVictoryTitle.addEventListener('click', () => {
  victoryModal.classList.add('hidden');
  hud.classList.add('hidden');
  audio.stopBgm();
  game.state = 'title';
  game.resetState();
  titleScreen.classList.remove('hidden');
  syncGoldDisplay();
  renderSelectors();
  uiFocusIndex = getVisibleFocusableButtons().indexOf(btnStart);
  if (uiFocusIndex >= 0) updateGamepadFocusHighlight();
});

btnPauseTitle.addEventListener('click', () => {
  pauseModal.classList.add('hidden');
  hud.classList.add('hidden');
  audio.stopBgm();
  game.state = 'title';
  game.resetState();
  titleScreen.classList.remove('hidden');
  syncGoldDisplay();
  renderSelectors();
  uiFocusIndex = getVisibleFocusableButtons().indexOf(btnStart);
  if (uiFocusIndex >= 0) updateGamepadFocusHighlight();
});

btnSaveGallery.addEventListener('click', () => {
  if (!latestResultData) return;
  meta.saveArtwork({
    title: latestResultData.artworkTitle || '水彩の残響',
    date: latestResultData.date || '',
    stageName: latestResultData.stageName || '',
    charName: latestResultData.charName || '',
    time: formatTime(latestResultData.elapsed || 0),
    kills: latestResultData.kills || 0,
    reactions: latestResultData.reactions || 0,
    level: latestResultData.level || 1,
    thumbUrl: latestResultData.thumbUrl || latestArtworkUrl,
  });
  btnSaveGallery.disabled = true;
  btnSaveGallery.textContent = 'My画廊に収蔵しました ✓';
});

btnStart.addEventListener('click', () => {
  titleScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  lastLoadoutSignature = '';
  game.startNewGame(selectedCharacterId, selectedStageId);
});

btnRetry.addEventListener('click', () => {
  gameoverModal.classList.add('hidden');
  hud.classList.remove('hidden');
  lastLoadoutSignature = '';
  game.startNewGame(selectedCharacterId, selectedStageId);
});

btnToTitle.addEventListener('click', () => {
  gameoverModal.classList.add('hidden');
  hud.classList.add('hidden');
  audio.stopBgm();
  game.state = 'title';
  game.resetState();
  titleScreen.classList.remove('hidden');
  syncGoldDisplay();
  renderSelectors();
});

btnPause.addEventListener('click', () => {
  game.setPaused(game.state !== 'paused');
});

btnResume.addEventListener('click', () => {
  game.setPaused(false);
});

btnMute.addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
  btnMute.title = muted ? '音を鳴らす' : '音を消す';
});

btnDownloadArt.addEventListener('click', () => {
  if (!latestArtworkUrl) return;
  const a = document.createElement('a');
  a.href = latestArtworkUrl;
  a.download = `${latestResultData?.artworkTitle || 'aquarelle-survivors'}.png`;
  a.click();
});

game.startLoop();
