import { GAME_STATES, GameStateMachine } from './state.js';
import { InputManager } from './input.js';
import { EnvironmentRenderer } from './environment.js';
import { Player } from './player.js';
import { AudioEngine } from './audio.js';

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

gameState.onChange((next) => {
  if (next === GAME_STATES.PLAYING) {
    player.reset(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2);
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
  if (gameState.is(GAME_STATES.PLAYING)) {
    player.update(dt, input);
  }
  handleStateInput();
  input.endFrame();
}

function render() {
  const camOffset = {
    x: (LOGICAL_WIDTH / 2 - player.x) * 0.08,
    y: (LOGICAL_HEIGHT / 2 - player.y) * 0.08,
  };
  environment.render(ctx, camOffset);
  if (gameState.is(GAME_STATES.PLAYING)) {
    player.render(ctx);
  }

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
