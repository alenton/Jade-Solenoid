export class TrailingShadow {
  constructor(delaySeconds = 3.0, maxSamples = 360) {
    this.delaySeconds = delaySeconds;
    this.maxSamples = maxSamples;
    this.buffer = [];
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.facingAngle = 0;
    this.radius = 15;
    this.elapsed = 0;
    this.trail = [];
  }

  reset() {
    this.buffer = [];
    this.active = false;
    this.elapsed = 0;
    this.trail = [];
  }

  record(player, time) {
    this.buffer.push({
      t: time,
      x: player.x,
      y: player.y,
      angle: player.facingAngle,
    });
    if (this.buffer.length > this.maxSamples) {
      this.buffer.shift();
    }
  }

  update(dt, time, player) {
    this.elapsed = time;
    this.record(player, time);

    const targetTime = time - this.delaySeconds;
    if (targetTime < 0 || this.buffer.length === 0) {
      this.active = false;
      return;
    }

    // Find the latest sample at or before targetTime
    let sample = this.buffer[0];
    for (let i = this.buffer.length - 1; i >= 0; i--) {
      if (this.buffer[i].t <= targetTime) {
        sample = this.buffer[i];
        break;
      }
    }

    this.active = true;
    this.x = sample.x;
    this.y = sample.y;
    this.facingAngle = sample.angle;

    this.trail.push({ x: this.x, y: this.y, life: 1 });
    if (this.trail.length > 16) this.trail.shift();
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt * 2.5;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
  }

  checkPlayerCollision(player) {
    if (!this.active || !player) return false;
    const dist = Math.hypot(player.x - this.x, player.y - this.y);
    return dist < this.radius + player.radius * 0.8;
  }

  render(ctx, spawnX = 640, spawnY = 500) {
    if (!this.active) {
      const remaining = Math.max(0, this.delaySeconds - this.elapsed);
      if (remaining > 0 && this.elapsed > 0) {
        const progress = Math.min(1, this.elapsed / this.delaySeconds);
        ctx.save();
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(spawnX, spawnY, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        ctx.stroke();

        ctx.fillStyle = '#e879f9';
        ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${remaining.toFixed(1)}s`, spawnX, spawnY - 30);
        ctx.restore();
      }
      return;
    }

    // Ink-smoke trail
    for (const pt of this.trail) {
      ctx.fillStyle = `rgba(18, 12, 28, ${pt.life * 0.45})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, this.radius * 0.8 * pt.life, 0, Math.PI * 2);
      ctx.fill();
    }

    // Menacing aura
    const aura = ctx.createRadialGradient(this.x, this.y, 4, this.x, this.y, 38);
    aura.addColorStop(0, 'rgba(130, 40, 160, 0.35)');
    aura.addColorStop(1, 'rgba(15, 10, 22, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 38, 0, Math.PI * 2);
    ctx.fill();

    // Silhouette body
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.facingAngle);
    ctx.fillStyle = '#120c1c';
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing eye/core
    ctx.fillStyle = '#e879f9';
    ctx.beginPath();
    ctx.arc(5, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
