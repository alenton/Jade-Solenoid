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

let activeSolenoid = null;
let activeRhythm = null;
let counterweights = [];
let trailingShadow = null;
let shadowEnabled = false;
let shadowAwakened = false;
let stageTime = 0;
let feedbackText = '';
let feedbackTimer = 0;

function initStage(levelIndex) {
  const nodeCount = Math.min(6, 2 + Math.floor(levelIndex * 0.7));
  const seqLength = 3 + levelIndex;
  const timingMs = Math.max(130, 250 - levelIndex * 20);
  const beatInterval = Math.max(0.45, 0.85 - levelIndex * 0.06);

  player.reset(LOGICAL_WIDTH / 2, 500);
  activeSolenoid = new JadeSolenoid({
    id: 0,
    x: LOGICAL_WIDTH / 2,
    y: 280,
    nodeCount,
  });
  activeRhythm = new RhythmEngine({
    nodeCount,
    sequenceLength: seqLength,
    beatInterval,
    timingWindowMs: timingMs,
  });

  counterweights = [];
  if (levelIndex >= 1) {
    const cwCount = Math.min(3, levelIndex);
    for (let i = 0; i < cwCount; i++) {
      const moving = levelIndex >= 4;
      counterweights.push(
        new StoneCounterweight({
          x: 280 + i * 340,
          y: i % 2 === 0 ? 480 : 210,
          stressRate: 0.015 + levelIndex * 0.004,
          vx: moving ? (i % 2 === 0 ? 85 : -85) : 0,
          vy: moving ? 40 : 0,
        })
      );
    }
  }
  activeRhythm.onMiss = () => {
    for (const cw of counterweights) {
      cw.addStress(0.14, audio);
    }
  };

  shadowEnabled = levelIndex >= 3;
  shadowAwakened = false;
  stageTime = 0;
  trailingShadow = shadowEnabled ? new TrailingShadow(3.0) : null;
  feedbackText = '';
  feedbackTimer = 0;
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
    activeSolenoid.update(dt);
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
          feedbackText = quality.toUpperCase();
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
    activeSolenoid.render(ctx);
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

    if (feedbackTimer > 0 && feedbackText) {
      ctx.save();
      ctx.fillStyle = feedbackText === 'MISS' || feedbackText === 'SEQUENCE RESET' ? '#ff8a8a' : '#7effd4';
      ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(feedbackText, LOGICAL_WIDTH / 2, 165);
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
