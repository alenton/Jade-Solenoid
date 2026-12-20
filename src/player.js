export class Player {
  constructor(x = 640, y = 360, bounds = { left: 164, right: 1116, top: 116, bottom: 604 }) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = 16;
    this.speed = 270;
    this.bounds = bounds;

    this.facingAngle = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.dashDir = { x: 0, y: 0 };

    this.trail = [];
    this.trailTimer = 0;
  }

  reset(x = 640, y = 360) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.trail = [];
  }

  update(dt, input) {
    const move = input.getMoveVector();

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const dashSpeed = 680;
      this.vx = this.dashDir.x * dashSpeed;
      this.vy = this.dashDir.y * dashSpeed;
    } else {
      const targetVx = move.dx * this.speed;
      const targetVy = move.dy * this.speed;
      const accel = 16;
      this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
      this.vy += (targetVy - this.vy) * Math.min(1, accel * dt);

      if (
        (move.dx !== 0 || move.dy !== 0) &&
        (input.wasKeyPressed('ShiftLeft') || input.wasKeyPressed('ShiftRight')) &&
        this.dashCooldown === 0
      ) {
        this.dashDir = { x: move.dx, y: move.dy };
        this.dashTimer = 0.14;
        this.dashCooldown = 0.55;
      }
    }

    if (Math.hypot(this.vx, this.vy) > 12) {
      this.facingAngle = Math.atan2(this.vy, this.vx);
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Terrace boundary collision
    this.x = Math.max(this.bounds.left, Math.min(this.bounds.right, this.x));
    this.y = Math.max(this.bounds.top, Math.min(this.bounds.bottom, this.y));

    // Lantern-glow trail
    this.trailTimer += dt;
    if (this.trailTimer >= 0.03) {
      this.trailTimer = 0;
      this.trail.push({ x: this.x, y: this.y, life: 1 });
      if (this.trail.length > 14) this.trail.shift();
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt * 2.8;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
  }

  render(ctx) {
    // Trail
    for (const pt of this.trail) {
      ctx.fillStyle = `rgba(62, 230, 168, ${pt.life * 0.22})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, this.radius * 0.65 * pt.life, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft lantern aura
    const aura = ctx.createRadialGradient(this.x, this.y, 4, this.x, this.y, 44);
    aura.addColorStop(0, 'rgba(62, 230, 168, 0.28)');
    aura.addColorStop(1, 'rgba(62, 230, 168, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 44, 0, Math.PI * 2);
    ctx.fill();

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(this.x, this.y + 10, this.radius * 0.9, this.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Avatar body
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.facingAngle);

    ctx.fillStyle = '#1d5e49';
    ctx.strokeStyle = '#c89f54';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Jade core & direction indicator
    ctx.fillStyle = '#3ee6a8';
    ctx.beginPath();
    ctx.arc(5, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
