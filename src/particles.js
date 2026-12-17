export class ParticleSystem {
  constructor(width = 1280, height = 720) {
    this.width = width;
    this.height = height;
    this.particles = [];
    this.ripples = [];
    this.dust = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.hitStopTimer = 0;

    for (let i = 0; i < 22; i++) {
      this.dust.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 10,
        size: 1 + Math.random() * 1.8,
        alpha: 0.15 + Math.random() * 0.25,
      });
    }
  }

  spawnSparks(x, y, count = 12, color = '#3ee6a8') {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 70 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 2.2 + Math.random() * 1.2,
        size: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  spawnRipple(x, y, color = '#7effd4', maxRadius = 64) {
    this.ripples.push({
      x,
      y,
      radius: 12,
      maxRadius,
      life: 1,
      color,
    });
  }

  addShake(intensity = 4, duration = 0.12) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  triggerHitStop(duration = 0.03) {
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  update(dt) {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return false; // Signal caller to pause simulation briefly
    }

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    for (const d of this.dust) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y < 0) d.y = this.height;
      if (d.x < 0) d.x = this.width;
      if (d.x > this.width) d.x = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= p.decay * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 8);
      r.life -= dt * 2.6;
      if (r.life <= 0) this.ripples.splice(i, 1);
    }

    return true;
  }

  getShakeOffset() {
    if (this.shakeTime <= 0) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * 2 * this.shakeIntensity,
      y: (Math.random() - 0.5) * 2 * this.shakeIntensity,
    };
  }

  render(ctx) {
    for (const d of this.dust) {
      ctx.fillStyle = `rgba(200, 235, 220, ${d.alpha})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const r of this.ripples) {
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life * 0.65);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
