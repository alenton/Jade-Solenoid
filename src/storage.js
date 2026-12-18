const STORAGE_KEY = 'jade_solenoid_g0892_v1';
const TOTAL_LEVELS = 7;

function createDefaultData() {
  return {
    unlockedLevel: 0,
    clearedLevels: [],
    bestScores: {},
    bestAccuracy: {},
    campaignHighScore: 0,
    options: {
      beatAssist: false,
      colorblindMode: false,
      muted: false,
    },
  };
}

export class ProgressStorage {
  constructor(storageOverride = null) {
    this.storage = storageOverride !== null
      ? storageOverride
      : typeof window !== 'undefined' && window.localStorage
        ? window.localStorage
        : null;
    this.data = this.load();
  }

  load() {
    const fallback = createDefaultData();
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel:
          typeof parsed.unlockedLevel === 'number'
            ? Math.max(0, Math.min(TOTAL_LEVELS - 1, Math.floor(parsed.unlockedLevel)))
            : 0,
        clearedLevels: Array.isArray(parsed.clearedLevels)
          ? [...new Set(parsed.clearedLevels.filter((n) => Number.isInteger(n) && n >= 0 && n < TOTAL_LEVELS))]
          : [],
        bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? { ...parsed.bestScores } : {},
        bestAccuracy: parsed.bestAccuracy && typeof parsed.bestAccuracy === 'object' ? { ...parsed.bestAccuracy } : {},
        campaignHighScore: typeof parsed.campaignHighScore === 'number' ? parsed.campaignHighScore : 0,
        options: {
          beatAssist: Boolean(parsed.options && parsed.options.beatAssist),
          colorblindMode: Boolean(parsed.options && parsed.options.colorblindMode),
          muted: Boolean(parsed.options && parsed.options.muted),
        },
      };
    } catch {
      return fallback;
    }
  }

  save() {
    if (!this.storage) return false;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  isLevelUnlocked(levelIndex) {
    return levelIndex >= 0 && levelIndex <= this.data.unlockedLevel;
  }

  getClearedSet() {
    return new Set(this.data.clearedLevels);
  }

  getBestScore(levelIndex) {
    return this.data.bestScores[String(levelIndex)] ?? 0;
  }

  getBestAccuracy(levelIndex) {
    return this.data.bestAccuracy[String(levelIndex)] ?? 0;
  }

  recordLevelClear(levelIndex, score = 0, accuracy = 0) {
    if (!this.data.clearedLevels.includes(levelIndex)) {
      this.data.clearedLevels.push(levelIndex);
      this.data.clearedLevels.sort((a, b) => a - b);
    }
    const nextUnlock = Math.min(TOTAL_LEVELS - 1, levelIndex + 1);
    if (nextUnlock > this.data.unlockedLevel) {
      this.data.unlockedLevel = nextUnlock;
    }

    const key = String(levelIndex);
    const prevScore = this.data.bestScores[key] ?? 0;
    const isNewBestScore = score > prevScore;
    if (isNewBestScore) this.data.bestScores[key] = score;

    const prevAcc = this.data.bestAccuracy[key] ?? 0;
    const isNewBestAcc = accuracy > prevAcc;
    if (isNewBestAcc) this.data.bestAccuracy[key] = accuracy;

    this.save();
    return { isNewBestScore, isNewBestAcc };
  }

  recordCampaignScore(score = 0) {
    const isNewHigh = score > this.data.campaignHighScore;
    if (isNewHigh) {
      this.data.campaignHighScore = score;
      this.save();
    }
    return isNewHigh;
  }

  toggleBeatAssist() {
    this.data.options.beatAssist = !this.data.options.beatAssist;
    this.save();
    return this.data.options.beatAssist;
  }

  toggleColorblindMode() {
    this.data.options.colorblindMode = !this.data.options.colorblindMode;
    this.save();
    return this.data.options.colorblindMode;
  }

  setMuted(muted) {
    this.data.options.muted = Boolean(muted);
    this.save();
  }
}
