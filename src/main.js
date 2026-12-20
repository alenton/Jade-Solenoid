import { GAME_STATES, GameStateMachine } from './state.js';
import { InputManager } from './input.js';
import { EnvironmentRenderer } from './environment.js';
import { Player } from './player.js';
import { AudioEngine } from './audio.js';
import { JadeSolenoid } from './solenoid.js';
import { RhythmEngine } from './rhythm.js';
import { SolenoidTelemetry } from './telemetry.js';
import { ParticleSystem } from './particles.js';
import { StoneCounterweight } from './counterweight.js';
import { TrailingShadow } from './shadow.js';
import { getLevelConfig } from './levels.js';
import { HUD } from './hud.js';
import { ScreenUI } from './ui.js';
import { ProgressStorage } from './storage.js';
import { TutorialDemo } from './tutorialDemo.js';

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;
const MAX_DT = 0.05;
const PLAYER_SPAWN = Object.freeze({ x: LOGICAL_WIDTH / 2, y: 425 });

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = LOGICAL_WIDTH;
canvas.height = LOGICAL_HEIGHT;

const gameState = new GameStateMachine(GAME_STATES.MENU);
const input = new InputManager(canvas, LOGICAL_WIDTH, LOGICAL_HEIGHT);
const environment = new EnvironmentRenderer(LOGICAL_WIDTH, LOGICAL_HEIGHT);
const player = new Player(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
const audio = new AudioEngine();
const telemetry = new SolenoidTelemetry();
const particles = new ParticleSystem(LOGICAL_WIDTH, LOGICAL_HEIGHT);
const hud = new HUD(LOGICAL_WIDTH, LOGICAL_HEIGHT);
const screenUI = new ScreenUI(LOGICAL_WIDTH, LOGICAL_HEIGHT);
const tutorialDemo = new TutorialDemo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
const storage = new ProgressStorage();
audio.setMuted(storage.data.options.muted);

let solenoids = [];
let activeSolenoid = null;
let activeRhythm = null;
let activeLevelConfig = null;
let counterweights = [];
let trailingShadow = null;
let shadowAwakened = false;
let stageTime = 0;
let feedbackText = '';
let feedbackTimer = 0;
let reliefText = '';
let reliefTimer = 0;
let failReason = '';
let perfectHits = 0;
let goodHits = 0;
let totalAttempts = 0;
let lastStageStats = null;
const clearedLevels = storage.getClearedSet();
const seenTutorials = new Set();
let tutorialOpen = false;
let tutorialIsResume = false;
let campaignScore = 0;
let campaignPerfects = 0;
let campaignTime = 0;

function initStage(levelIndex) {
  const cfg = getLevelConfig(levelIndex);
  activeLevelConfig = cfg;

  player.reset(PLAYER_SPAWN.x, PLAYER_SPAWN.y);
  solenoids = cfg.solenoids.map(
    (s, idx) =>
      new JadeSolenoid({
        id: idx,
        x: s.x,
        y: s.y,
        nodeCount: s.nodeCount,
        heatPerPulse: cfg.heatPerPulse,
        coolRate: cfg.coolRate,
      })
  );
  activeSolenoid = solenoids[0];
  activeRhythm = new RhythmEngine({
    nodeCount: activeSolenoid.nodeCount,
    sequenceLength: cfg.sequenceLength,
    beatInterval: cfg.beatInterval,
    timingWindowMs: cfg.timingWindowMs,
    perfectRatio: cfg.perfectRatio,
    allowPolarity: cfg.allowPolarity,
    allowHold: cfg.allowHold,
  });

  counterweights = cfg.counterweights.map((cw) => new StoneCounterweight(cw));
  activeRhythm.onMiss = () => {
    for (const cw of counterweights) {
      cw.addStress(cfg.missStressSpike ?? 0.14, audio);
    }
  };
  activeRhythm.onHit = (result) => {
    if (result.quality === 'Perfect' && counterweights.length > 0 && cfg.perfectStressRelief > 0) {
      const chainScale = result.perfectStreak >= 2
        ? 1 + Math.min(3, result.perfectStreak - 2) * 0.35
        : 0.5;
      const relief = Math.min(0.22, cfg.perfectStressRelief * chainScale);
      let relievedAny = false;
      for (const cw of counterweights) {
        if (cw.stress > 0 && !cw.shattered) {
          cw.relieveStress(relief);
          particles.spawnRipple(cw.x, cw.y, '#3ee6a8', 60);
          relievedAny = true;
        }
      }
      if (relievedAny) {
        const label = result.perfectStreak >= 2 ? `CHAIN x${result.perfectStreak} ` : '';
        reliefText = `${label}-${Math.round(relief * 100)}% STRESS`;
        reliefTimer = 0.85;
      }
    }
  };

  particles.hitStopTimer = 0;
  particles.shakeTime = 0;
  particles.shakeIntensity = 0;
  shadowAwakened = false;
  stageTime = 0;
  trailingShadow = cfg.shadowEnabled ? new TrailingShadow(3.0) : null;
  feedbackText = '';
  feedbackTimer = 0;
  reliefText = '';
  reliefTimer = 0;
  failReason = '';
  perfectHits = 0;
  goodHits = 0;
  totalAttempts = 0;

  // Show each level's interactive motion tutorial automatically the first time it is entered
  if (!seenTutorials.has(levelIndex)) {
    seenTutorials.add(levelIndex);
    tutorialOpen = true;
    tutorialIsResume = false;
    tutorialDemo.open(cfg);
  } else {
    tutorialOpen = false;
    tutorialIsResume = false;
  }
}

function buildStageStats(extra = {}) {
  const cfg = activeLevelConfig || getLevelConfig(gameState.levelIndex);
  const pinsLocked = activeRhythm ? activeRhythm.sequence.filter((s) => s.hit).length : 0;
  const totalPins = activeRhythm ? activeRhythm.sequence.length : cfg.sequenceLength;
  const accuracy = totalAttempts > 0 ? Math.round(((perfectHits + goodHits) / totalAttempts) * 100) : 0;
  return {
    levelId: cfg.id,
    levelName: cfg.name,
    score: activeRhythm ? activeRhythm.score : 0,
    bestCombo: activeRhythm ? activeRhythm.bestCombo : 0,
    perfects: perfectHits,
    goods: goodHits,
    accuracy,
    pinsLocked,
    totalPins,
    stageTime,
    failReason,
    campaignScore,
    campaignPerfects,
    campaignTime,
    levelsCleared: clearedLevels.size,
    isNewBestScore: Boolean(extra.isNewBestScore),
    isNewBestAcc: Boolean(extra.isNewBestAcc),
  };
}

function resetCampaignStats() {
  campaignScore = 0;
  campaignPerfects = 0;
  campaignTime = 0;
}

function triggerInstantRestart() {
  gameState.transition(GAME_STATES.PLAYING, { levelIndex: gameState.levelIndex });
}

gameState.onChange((next, _prev, meta) => {
  if (next === GAME_STATES.PLAYING) {
    initStage(typeof meta.levelIndex === 'number' ? meta.levelIndex : gameState.levelIndex);
  } else if (next === GAME_STATES.LEVEL_COMPLETE) {
    clearedLevels.add(gameState.levelIndex);
    const stageScore = activeRhythm ? activeRhythm.score : 0;
    const accuracy = totalAttempts > 0 ? Math.round(((perfectHits + goodHits) / totalAttempts) * 100) : 0;
    const saved = storage.recordLevelClear(gameState.levelIndex, stageScore, accuracy);
    campaignScore += stageScore;
    campaignPerfects += perfectHits;
    campaignTime += stageTime;
    lastStageStats = buildStageStats(saved);
  } else if (next === GAME_STATES.VICTORY) {
    const isNewHigh = storage.recordCampaignScore(campaignScore);
    lastStageStats = buildStageStats({ isNewBestScore: isNewHigh });
  } else if (next === GAME_STATES.GAME_OVER) {
    lastStageStats = buildStageStats();
  }
});

let lastTime = performance.now();

function handleStateInput() {
  if (input.mouse.justPressed || input.keysJustPressed.size > 0) {
    audio.unlock();
  }

  if (input.wasKeyPressed('KeyB')) {
    const on = storage.toggleBeatAssist();
    if (gameState.is(GAME_STATES.PLAYING)) {
      feedbackText = on ? 'BEAT ASSIST ON' : 'BEAT ASSIST OFF';
      feedbackTimer = 0.7;
    }
    return;
  }
  if (input.wasKeyPressed('KeyC')) {
    const on = storage.toggleColorblindMode();
    if (gameState.is(GAME_STATES.PLAYING)) {
      feedbackText = on ? 'CB GLYPHS ON' : 'CB GLYPHS OFF';
      feedbackTimer = 0.7;
    }
    return;
  }

  if (!gameState.is(GAME_STATES.PLAYING) && input.mouse.justPressed) {
    if (screenUI.hitMuteToggle(input.mouse.x, input.mouse.y)) {
      const nextMute = !audio.muted;
      audio.setMuted(nextMute);
      storage.setMuted(nextMute);
      return;
    }
    const opt = screenUI.hitOptionToggle(input.mouse.x, input.mouse.y);
    if (opt === 'beatAssist') {
      storage.toggleBeatAssist();
      return;
    }
    if (opt === 'colorblindMode') {
      storage.toggleColorblindMode();
      return;
    }
  }

  if (gameState.is(GAME_STATES.PLAYING)) {
    if (input.wasKeyPressed('KeyH')) {
      tutorialOpen = !tutorialOpen;
      tutorialIsResume = tutorialOpen;
      if (tutorialOpen && activeLevelConfig) tutorialDemo.open(activeLevelConfig);
      return;
    }
    if (input.wasKeyPressed('KeyR')) {
      tutorialOpen = false;
      triggerInstantRestart();
      return;
    }
    if (input.wasKeyPressed('KeyM') || input.wasKeyPressed('Escape')) {
      if (tutorialOpen && input.wasKeyPressed('Escape')) {
        tutorialOpen = false;
        return;
      }
      tutorialOpen = false;
      screenUI.selectedLevel = gameState.levelIndex;
      gameState.transition(GAME_STATES.MENU, { levelIndex: gameState.levelIndex });
      return;
    }
    if (input.mouse.justPressed) {
      const action = screenUI.hitPlayingControls(input.mouse.x, input.mouse.y);
      if (action === 'mute') {
        const nextMute = !audio.muted;
        audio.setMuted(nextMute);
        storage.setMuted(nextMute);
        return;
      }
      if (action === 'restart') {
        tutorialOpen = false;
        triggerInstantRestart();
        return;
      }
      if (action === 'menu') {
        tutorialOpen = false;
        screenUI.selectedLevel = gameState.levelIndex;
        gameState.transition(GAME_STATES.MENU, { levelIndex: gameState.levelIndex });
        return;
      }
      if (action === 'help') {
        tutorialOpen = !tutorialOpen;
        tutorialIsResume = tutorialOpen;
        if (tutorialOpen && activeLevelConfig) tutorialDemo.open(activeLevelConfig);
        return;
      }
    }
    return;
  }

  if (gameState.is(GAME_STATES.MENU)) {
    const cmd = screenUI.handleMenuInput(input, audio, particles, storage);
    if (cmd && cmd.action === 'start') {
      if (cmd.levelIndex === 0) resetCampaignStats();
      gameState.transition(GAME_STATES.PLAYING, { levelIndex: cmd.levelIndex });
    }
    return;
  }

  const cmd = screenUI.handleModalInput(input, gameState.current, gameState.stateTime);
  if (!cmd) return;

  if (cmd.action === 'restart') {
    triggerInstantRestart();
  } else if (cmd.action === 'menu') {
    screenUI.selectedLevel = gameState.levelIndex;
    gameState.transition(GAME_STATES.MENU, { levelIndex: gameState.levelIndex });
  } else if (cmd.action === 'next') {
    if (gameState.levelIndex + 1 < gameState.totalLevels) {
      gameState.transition(GAME_STATES.PLAYING, { levelIndex: gameState.levelIndex + 1 });
    } else {
      gameState.transition(GAME_STATES.VICTORY);
    }
  } else if (cmd.action === 'playAgain') {
    resetCampaignStats();
    gameState.transition(GAME_STATES.PLAYING, { levelIndex: 0 });
  }
}

function update(dt) {
  gameState.update(dt);
  environment.update(dt);
  screenUI.update(dt, input, gameState.current);

  if (gameState.is(GAME_STATES.MENU)) {
    particles.update(dt);
    handleStateInput();
    input.endFrame();
    return;
  }

  if (gameState.is(GAME_STATES.PLAYING) && activeSolenoid && activeRhythm) {
    // Pause stage simulation while the interactive motion tutorial is open
    if (tutorialOpen) {
      tutorialDemo.update(dt);
      if (input.mouse.justPressed || input.keysJustPressed.size > 0) {
        audio.unlock();
      }
      if (input.wasKeyPressed('KeyB')) storage.toggleBeatAssist();
      if (input.wasKeyPressed('KeyC')) storage.toggleColorblindMode();
      if (input.wasKeyPressed('KeyR')) {
        tutorialOpen = false;
        triggerInstantRestart();
        input.endFrame();
        return;
      }
      if (input.wasKeyPressed('KeyM')) {
        tutorialOpen = false;
        screenUI.selectedLevel = gameState.levelIndex;
        gameState.transition(GAME_STATES.MENU, { levelIndex: gameState.levelIndex });
        input.endFrame();
        return;
      }
      const action = tutorialDemo.handleInput(input, audio);
      if (action === 'close') {
        tutorialOpen = false;
      }
      input.endFrame();
      return;
    }

    // Allow zero-latency R restart even during hit-stop
    if (input.wasKeyPressed('KeyR')) {
      audio.unlock();
      triggerInstantRestart();
      input.endFrame();
      return;
    }

    const simActive = particles.update(dt);
    if (!simActive) {
      input.endFrame();
      return;
    }
    stageTime += dt;
    player.update(dt, input);

    // Select nearest solenoid when multiple assemblies exist
    if (solenoids.length > 1) {
      let nearest = solenoids[0];
      let bestDist = Infinity;
      for (const s of solenoids) {
        const d = Math.hypot(player.x - s.x, player.y - s.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = s;
        }
      }
      activeSolenoid = nearest;
    }

    for (const s of solenoids) {
      s.update(dt);
    }
    activeRhythm.update(dt, activeSolenoid, audio);
    telemetry.update(dt, activeSolenoid);
    hud.update(dt);

    if (trailingShadow) {
      trailingShadow.update(dt, stageTime, player);
      if (trailingShadow.active && !shadowAwakened) {
        shadowAwakened = true;
        audio.playShadowHum();
      }
      if (trailingShadow.checkPlayerCollision(player)) {
        failReason = 'Contacted the 3.0s Trailing Shadow';
        audio.playShadowHum();
        gameState.transition(GAME_STATES.GAME_OVER);
        input.endFrame();
        return;
      }
    }

    for (const cw of counterweights) {
      cw.update(dt);
      if (cw.shattered) {
        failReason = 'Stone counterweight shattered at 100% stress';
        audio.playStoneCrack(1.0);
        gameState.transition(GAME_STATES.GAME_OVER);
        input.endFrame();
        return;
      }
      if (cw.checkPlayerCollision(player)) {
        failReason = 'Crushed by a moving stone counterweight';
        audio.playStoneCrack(1.0);
        gameState.transition(GAME_STATES.GAME_OVER);
        input.endFrame();
        return;
      }
    }

    if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
    if (reliefTimer > 0) reliefTimer = Math.max(0, reliefTimer - dt);

    let pressedNode = input.getPressedNodeIndex();
    if (pressedNode === -1 && input.mouse.justPressed) {
      const hitControl = screenUI.hitPlayingControls(input.mouse.x, input.mouse.y) !== null;
      if (!hitControl) {
        pressedNode = activeSolenoid.hitTestNode(input.mouse.x, input.mouse.y);
      }
    }

    if (pressedNode >= 0 && pressedNode < activeSolenoid.nodeCount) {
      const pulsed = activeSolenoid.pulseNode(pressedNode, audio);
      if (pulsed) {
        const node = activeSolenoid.nodes[pressedNode];
        const quality = activeRhythm.evaluateHit(pressedNode, activeSolenoid, audio);
        if (quality) {
          totalAttempts += 1;
          if (quality === 'Perfect') perfectHits += 1;
          else if (quality === 'Good') goodHits += 1;
        }
        if (node) {
          const color = quality === 'Miss' ? '#e85d5d' : '#7effd4';
          particles.spawnSparks(node.x, node.y, quality === 'Perfect' ? 14 : 8, color);
          particles.spawnRipple(node.x, node.y, color, quality === 'Perfect' ? 72 : 52);
          if (quality === 'Perfect') {
            particles.addShake(3.5, 0.1);
            particles.triggerHitStop(0.025);
          }
        }
        if (quality) {
          const mult = activeRhythm.getMultiplier();
          feedbackText = quality === 'Miss'
            ? 'MISS'
            : mult > 1
              ? `${quality.toUpperCase()}  ${mult.toFixed(1)}x`
              : quality.toUpperCase();
          feedbackTimer = 0.7;
        }
      }
    }

    if (activeRhythm.completed) {
      const allHit = activeRhythm.sequence.every((s) => s.hit);
      if (allHit) {
        gameState.transition(GAME_STATES.LEVEL_COMPLETE);
        input.endFrame();
        return;
      } else {
        // Retry sequence if any beat was missed
        for (const n of activeSolenoid.nodes) n.locked = false;
        activeRhythm.generateSequence();
        feedbackText = 'SEQUENCE RESET';
        feedbackTimer = 0.9;
      }
    }
  }

  handleStateInput();
  input.endFrame();
}

function render() {
  const shake = particles.getShakeOffset();
  const camOffset = {
    x: (LOGICAL_WIDTH / 2 - player.x) * 0.08 + shake.x,
    y: (LOGICAL_HEIGHT / 2 - player.y) * 0.08 + shake.y,
  };
  ctx.save();
  ctx.translate(shake.x, shake.y);
  environment.render(ctx, camOffset);

  if (gameState.is(GAME_STATES.PLAYING) && activeSolenoid && activeRhythm) {
    const opts = storage.data.options;
    for (const s of solenoids) {
      s.render(ctx, { colorblindMode: opts.colorblindMode });
    }
    activeRhythm.render(ctx, activeSolenoid, {
      beatAssist: opts.beatAssist,
      colorblindMode: opts.colorblindMode,
    });
    for (const cw of counterweights) {
      cw.render(ctx);
    }
    if (trailingShadow) {
      trailingShadow.render(ctx, PLAYER_SPAWN.x, PLAYER_SPAWN.y);
    }
    player.render(ctx);
    particles.render(ctx);
    hud.render(ctx, {
      levelIndex: gameState.levelIndex,
      totalLevels: gameState.totalLevels,
      levelConfig: activeLevelConfig,
      solenoid: activeSolenoid,
      rhythm: activeRhythm,
      telemetry,
      counterweights,
      trailingShadow,
      feedbackText,
      feedbackTimer,
      reliefText,
      reliefTimer,
    });
    screenUI.renderPlayingControls(ctx, audio.muted);
    if (tutorialOpen && activeLevelConfig) {
      tutorialDemo.render(ctx, gameState.totalLevels, tutorialIsResume);
    }
    ctx.restore();
    return;
  }
  ctx.restore();

  if (gameState.is(GAME_STATES.MENU)) {
    screenUI.renderMenu(ctx, clearedLevels, audio.muted, storage, storage.data.options);
    particles.render(ctx);
    return;
  }

  const stats = lastStageStats || buildStageStats();
  screenUI.renderModal(ctx, gameState.current, stats, gameState.totalLevels, audio.muted, storage.data.options);
}

function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), MAX_DT);

  update(dt);
  render();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
