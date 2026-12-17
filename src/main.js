import { GAME_STATES, GameStateMachine } from './state.js';
import { InputManager } from './input.js';

const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;
const MAX_DT = 0.05;

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = LOGICAL_WIDTH;
canvas.height = LOGICAL_HEIGHT;

const gameState = new GameStateMachine(GAME_STATES.MENU);
const input = new InputManager(canvas, LOGICAL_WIDTH, LOGICAL_HEIGHT);

let elapsed = 0;
let lastTime = performance.now();

function handleStateInput() {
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
  handleStateInput();
  input.endFrame();
}

function render() {
  const grad = ctx.createRadialGradient(
    LOGICAL_WIDTH * 0.5,
    LOGICAL_HEIGHT * 0.45,
    80,
    LOGICAL_WIDTH * 0.5,
    LOGICAL_HEIGHT * 0.5,
    LOGICAL_WIDTH * 0.7
  );
  grad.addColorStop(0, '#0f2b22');
  grad.addColorStop(1, '#06120e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.strokeStyle = 'rgba(62, 230, 168, 0.06)';
  ctx.lineWidth = 1;
  const gridSize = 64;
  for (let x = 0; x <= LOGICAL_WIDTH; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, LOGICAL_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= LOGICAL_HEIGHT; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(LOGICAL_WIDTH, y);
    ctx.stroke();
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
