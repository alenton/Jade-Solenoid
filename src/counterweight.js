export class StoneCounterweight {
  constructor({
    x = 300,
    y = 220,
    width = 64,
    height = 64,
    stressRate = 0.025,
    vx = 0,
    vy = 0,
    bounds = { left: 180, right: 1100, top: 140, bottom: 580 },
  } = {}) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.stressRate = stressRate; // 0..1 per second
    this.vx = vx;
    this.vy = vy;
    this.bounds = bounds;

    this.stress = 0; // 0..1 (1 = 100% shattered)
    this.shattered = false;
    this.dust = [];
    this.dustTimer = 0;
    this.shakeOffset = 0;
  }

  addStress(amount, audio = null) {
    if (this.shattered) return;
    this.stress = Math.min(1, this.stress + amount);
    if (audio && amount >= 0.08) {
      audio.playStoneCrack(Math.min(1, 0.35 + this.stress * 0.65));
    }
    if (this.stress >= 1) {
      this.shattered = true;
    }
  }

  relieveStress(amount) {
    if (this.shattered) return;
    this.stress = Math.max(0, this.stress - amount);
  }

  checkPlayerCollision(player) {
    if (!player) return false;
    const halfW = this.width / 2;
    const halfH = this.height / 2;
    const closestX = Math.max(this.x - halfW, Math.min(player.x, this.x + halfW));
    const closestY = Math.max(this.y - halfH, Math.min(player.y, this.y + halfH));
    const dist = Math.hypot(player.x - closestX, player.y - closestY);
    return dist < player.radius * 0.85;
  }

  update(dt) {
    if (this.shattered) return;

    this.stress = Math.min(1, this.stress + this.stressRate * dt);
    if (this.stress >= 1) {
      this.shattered = true;
      return;
    }

    if (this.vx !== 0 || this.vy !== 0) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.x - this.width / 2 < this.bounds.left || this.x + this.width / 2 > this.bounds.right) {
        this.vx *= -1;
        this.x = Math.max(this.bounds.left + this.width / 2, Math.min(this.bounds.right - this.width / 2, this.x));
      }
      if (this.y - this.height / 2 < this.bounds.top || this.y + this.height / 2 > this.bounds.bottom) {
        this.vy *= -1;
        this.y = Math.max(this.bounds.top + this.height / 2, Math.min(this.bounds.bottom - this.height / 2, this.y));
      }
    }

    this.shakeOffset = this.stress > 0.7 ? (Math.random() - 0.5) * 3 * (this.stress - 0.7) * 3 : 0;

    // Dust shedding
    this.dustTimer += dt;
    if (this.stress > 0.2 && this.dustTimer >= Math.max(0.06, 0.35 - this.stress * 0.28)) {
      this.dustTimer = 0;
      this.dust.push({
        x: this.x + (Math.random() - 0.5) * this.width * 0.8,
        y: this.y + this.height / 2,
        vy: 28 + Math.random() * 24,
        life: 1,
        size: 1.5 + Math.random() * 2,
      });
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.y += d.vy * dt;
      d.life -= dt * 1.8;
      if (d.life <= 0) this.dust.splice(i, 1);
    }
  }

  render(ctx) {
    const cx = this.x + this.shakeOffset;
    const cy = this.y;
    const left = cx - this.width / 2;
    const top = cy - this.height / 2;

    // Drop/slam telegraph ring when near critical stress
    if (this.stress > 0.75 && !this.shattered) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.015);
      ctx.strokeStyle = `rgba(232, 93, 93, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(this.width, this.height) * 0.72 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fillRect(left + 6, top + 12, this.width, this.height);

    // Carved stone block
    ctx.fillStyle = this.shattered ? '#3a2222' : '#2e3d38';
    ctx.strokeStyle = this.stress > 0.75 ? '#e85d5d' : '#c89f54';
    ctx.lineWidth = 2;
    ctx.fillRect(left, top, this.width, this.height);
    ctx.strokeRect(left, top, this.width, this.height);

    // Progressive fracture lines
    const crackStages = Math.floor(this.stress * 5);
    if (crackStages > 0) {
      ctx.strokeStyle = this.stress > 0.75 ? '#ff8a8a' : '#8fd4be';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (crackStages >= 1) {
        ctx.moveTo(cx - 12, top + 6);
        ctx.lineTo(cx - 2, cy - 4);
      }
      if (crackStages >= 2) {
        ctx.lineTo(cx + 10, cy + 8);
      }
      if (crackStages >= 3) {
        ctx.moveTo(cx - 2, cy - 4);
        ctx.lineTo(cx - 16, cy + 14);
      }
      if (crackStages >= 4) {
        ctx.moveTo(cx + 14, top + 10);
        ctx.lineTo(cx + 4, cy + 2);
        ctx.lineTo(cx + 16, top + this.height - 6);
      }
      ctx.stroke();
    }

    // Stress percentage label
    ctx.fillStyle = this.stress > 0.75 ? '#ff8a8a' : '#e8f5ef';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(this.stress * 100)}%`, cx, cy);

    // Falling dust
    for (const d of this.dust) {
      ctx.fillStyle = `rgba(180, 200, 190, ${d.life * 0.5})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
