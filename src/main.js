const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;
const MAX_DT = 0.05;

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = LOGICAL_WIDTH;
canvas.height = LOGICAL_HEIGHT;

const state = {
  elapsed: 0,
  fps: 0,
  lastTime: performance.now(),
};

function update(dt) {
  state.elapsed += dt;
  if (dt > 0) {
    state.fps = Math.round(1 / dt);
  }
}

function render() {
  // Deep imperial jade backdrop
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

  // Subtle carved terrace grid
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

  // Center emblem pulse
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2.2);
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
  ctx.fillText('JADE SOLENOID', 0, -10);

  ctx.fillStyle = '#c89f54';
  ctx.font = '500 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('G0892 // IMPERIAL TERRACE BOOTSTRAP', 0, 22);
  ctx.restore();
}

function loop(now) {
  const rawDt = (now - state.lastTime) / 1000;
  state.lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), MAX_DT);

  update(dt);
  render();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
