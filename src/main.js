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

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;
const MAX_DT = 0.05;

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

let solenoids = [];
let activeSolenoid = null;
let activeRhythm = null;
let activeLevelConfig = null;
let counterweights = [];
let trailingShadow = null;
let shadowEnabled = false;
let shadowAwakened = false;
let stageTime = 0;
let feedbackText = '';
let feedbackTimer = 0;
let reliefText = '';
let reliefTimer = 0;

function initStage(levelIndex) {
  const cfg = getLevelConfig(levelIndex);
  activeLevelConfig = cfg;

  player.reset(LOGICAL_WIDTH / 2, 500);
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

  shadowEnabled = cfg.shadowEnabled;
  shadowAwakened = false;
  stageTime = 0;
  trailingShadow = shadowEnabled ? new TrailingShadow(3.0) : null;
  feedbackText = '';
  feedbackTimer = 0;
  reliefText = '';
  reliefTimer = 0;
}

gameState.onChange((next, _prev, meta) => {
  if (next === GAME_STATES.PLAYING) {
    initStage(typeof meta.levelIndex === 'number' ? meta.levelIndex : gameState.levelIndex);
  }
});

let elapsed = 0;
let lastTime = performance.now();

function handleStateInput() {
  if (input.mouse.justPressed || input.keysJustPressed.size > 0) {
    audio.unlock();
  }

  if (input.wasKeyPressed('KeyR') && !gameState.is(GAME_STATES.MENU)) {
    gameState.transition(GAME_STATES.PLAYING, { levelIndex: gameState.levelIndex });
    return;
  }

  if (gameState.is(GAME_STATES.MENU)) {
    if (input.wasKeyPressed('Space') || input.mouse.justPressed) {
      gameState.transition(GAME_STATES.PLAYING, { levelIndex: 0 });
    }
  } else if (gameState.is(GAME_STATES.LEVEL_COMPLETE)) {
    if (input.wasKeyPressed('Space') || input.mouse.justPressed) {
      if (gameState.levelIndex + 1 < gameState.totalLevels) {
        gameState.transition(GAME_STATES.PLAYING, { levelIndex: gameState.levelIndex + 1 });
      } else {
        gameState.transition(GAME_STATES.VICTORY);
      }
    }
  } else if (gameState.is(GAME_STATES.GAME_OVER) || gameState.is(GAME_STATES.VICTORY)) {
    if (input.wasKeyPressed('Space') || input.mouse.justPressed) {
      gameState.transition(GAME_STATES.MENU, { levelIndex: 0 });
    }
  }
}

function update(dt) {
  elapsed += dt;
  gameState.update(dt);
  environment.update(dt);

  if (gameState.is(GAME_STATES.PLAYING) && activeSolenoid && activeRhythm) {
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

    if (trailingShadow) {
      trailingShadow.update(dt, stageTime, player);
      if (trailingShadow.active && !shadowAwakened) {
        shadowAwakened = true;
        audio.playShadowHum();
      }
      if (trailingShadow.checkPlayerCollision(player)) {
        gameState.transition(GAME_STATES.GAME_OVER);
        return;
      }
    }

    for (const cw of counterweights) {
      cw.update(dt);
      if (cw.shattered || cw.checkPlayerCollision(player)) {
        gameState.transition(GAME_STATES.GAME_OVER);
        return;
      }
    }

    if (feedbackTimer > 0) feedbackTimer = Math.max(0, feedbackTimer - dt);
    if (reliefTimer > 0) reliefTimer = Math.max(0, reliefTimer - dt);

    let pressedNode = input.getPressedNodeIndex();
    if (pressedNode === -1 && input.mouse.justPressed) {
      pressedNode = activeSolenoid.hitTestNode(input.mouse.x, input.mouse.y);
    }

    if (pressedNode >= 0 && pressedNode < activeSolenoid.nodeCount) {
      const pulsed = activeSolenoid.pulseNode(pressedNode, audio);
      if (pulsed) {
        const node = activeSolenoid.nodes[pressedNode];
        const quality = activeRhythm.evaluateHit(pressedNode, activeSolenoid, audio);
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
    for (const s of solenoids) {
      s.render(ctx);
    }
    activeRhythm.render(ctx, activeSolenoid);
    for (const cw of counterweights) {
      cw.render(ctx);
    }
    if (trailingShadow) {
      trailingShadow.render(ctx, LOGICAL_WIDTH / 2, 500);
    }
    player.render(ctx);
    particles.render(ctx);
    telemetry.render(ctx, activeSolenoid, 24, 24);

    // Compact score & combo multiplier readout
    const panelW = 200;
    const panelX = LOGICAL_WIDTH - panelW - 24;
    const panelY = 24;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 18, 14, 0.82)';
    ctx.strokeStyle = activeRhythm.perfectStreak >= 2 ? '#7effd4' : 'rgba(200, 159, 84, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(panelX, panelY, panelW, 82);
    ctx.strokeRect(panelX, panelY, panelW, 82);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#c89f54';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`SCORE`, panelX + 10, panelY + 8);
    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(activeRhythm.score), panelX + 10, panelY + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = activeRhythm.combo > 0 ? '#3ee6a8' : 'rgba(232, 245, 239, 0.55)';
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${activeRhythm.getMultiplier().toFixed(1)}x`, panelX + panelW - 10, panelY + 25);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(232, 245, 239, 0.72)';
    ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `COMBO ${activeRhythm.combo}  |  ±${activeLevelConfig ? activeLevelConfig.timingWindowMs : 250}ms`,
      panelX + 10,
      panelY + 52
    );
    if (activeRhythm.perfectStreak >= 2) {
      ctx.fillStyle = '#7effd4';
      ctx.fillText(`PERFECT CHAIN: ${activeRhythm.perfectStreak}`, panelX + 10, panelY + 66);
    }
    ctx.restore();

    if (feedbackTimer > 0 && feedbackText) {
      ctx.save();
      ctx.fillStyle = feedbackText === 'MISS' || feedbackText === 'SEQUENCE RESET' ? '#ff8a8a' : '#7effd4';
      ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(feedbackText, LOGICAL_WIDTH / 2, 165);
      ctx.restore();
    }
    if (reliefTimer > 0 && reliefText) {
      ctx.save();
      ctx.fillStyle = '#ffd584';
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(reliefText, LOGICAL_WIDTH / 2, 190);
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  ctx.restore();

  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.2);
  ctx.save();
  ctx.translate(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
  ctx.strokeStyle = `rgba(200, 159, 84, ${0.35 + pulse * 0.35})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 72 + pulse * 6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#e8f5ef';
  ctx.font = '600 32px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JADE SOLENOID', 0, -16);

  ctx.fillStyle = '#c89f54';
  ctx.font = '500 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`STATE: ${gameState.current} | LEVEL ${gameState.levelIndex + 1}`, 0, 18);

  if (gameState.is(GAME_STATES.MENU)) {
    ctx.fillStyle = 'rgba(232, 245, 239, 0.72)';
    ctx.font = '400 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Press SPACE or Click to Enter', 0, 44);
  }
  ctx.restore();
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
