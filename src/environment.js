export class EnvironmentRenderer {
  constructor(width = 1280, height = 720) {
    this.width = width;
    this.height = height;
    this.time = 0;

    this.lanterns = [
      { x: 110, y: 110, phase: 0.2 },
      { x: 1170, y: 110, phase: 1.7 },
      { x: 110, y: 610, phase: 3.1 },
      { x: 1170, y: 610, phase: 4.5 },
    ];

    this.koi = [
      { x: 200, y: 200, angle: 0.4, speed: 22, color: '#e87a54', size: 12 },
      { x: 1080, y: 520, angle: 2.6, speed: 18, color: '#f2c166', size: 10 },
      { x: 1020, y: 180, angle: 3.9, speed: 20, color: '#f4f7f5', size: 11 },
    ];

    // Cached static gradients (eliminates per-frame allocations at 60 FPS)
    this._gradCtx = null;
    this._waterGrad = null;
    this._tileGrad = null;
    this._vignetteGrad = null;
  }

  _ensureGradients(ctx) {
    if (this._gradCtx === ctx && this._waterGrad) return;
    this._gradCtx = ctx;

    const water = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.45,
      80,
      this.width * 0.5,
      this.height * 0.5,
      this.width * 0.75
    );
    water.addColorStop(0, '#0d2b24');
    water.addColorStop(0.6, '#081b16');
    water.addColorStop(1, '#040d0a');
    this._waterGrad = water;

    const padY = 92;
    const h = this.height - padY * 2;
    const tile = ctx.createLinearGradient(0, padY, 0, padY + h);
    tile.addColorStop(0, '#133027');
    tile.addColorStop(1, '#0c211b');
    this._tileGrad = tile;

    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      this.height * 0.35,
      this.width / 2,
      this.height / 2,
      this.width * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(2, 8, 6, 0.55)');
    this._vignetteGrad = vig;
  }

  update(dt) {
    this.time += dt;
    for (const fish of this.koi) {
      fish.x += Math.cos(fish.angle) * fish.speed * dt;
      fish.y += Math.sin(fish.angle) * fish.speed * dt;
      fish.angle += Math.sin(this.time * 0.7 + fish.size) * 0.25 * dt;

      if (fish.x < 40 || fish.x > this.width - 40) fish.angle = Math.PI - fish.angle;
      if (fish.y < 40 || fish.y > this.height - 40) fish.angle = -fish.angle;
    }
  }

  render(ctx, cameraOffset = { x: 0, y: 0 }) {
    this._ensureGradients(ctx);
    this._drawWaterBackdrop(ctx, cameraOffset);
    this._drawKoiAndRipples(ctx, cameraOffset);
    this._drawTerracePlatform(ctx);
    this._drawStoneLanterns(ctx);
    this._drawParallaxVignette(ctx);
  }

  _drawWaterBackdrop(ctx, offset) {
    ctx.fillStyle = '#040d0a';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.translate(offset.x * 0.15, offset.y * 0.15);
    ctx.fillStyle = this._waterGrad;
    ctx.fillRect(-40, -40, this.width + 80, this.height + 80);
    ctx.restore();
  }

  _drawKoiAndRipples(ctx, offset) {
    ctx.save();
    ctx.translate(offset.x * 0.2, offset.y * 0.2);

    for (const fish of this.koi) {
      ctx.save();
      ctx.translate(fish.x, fish.y);
      ctx.rotate(fish.angle);
      ctx.fillStyle = fish.color;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.ellipse(0, 0, fish.size, fish.size * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle water ripples
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const r = ((this.time * 18 + i * 45) % 160) + 12;
      const alpha = Math.max(0, 1 - r / 172) * 0.14;
      ctx.strokeStyle = `rgba(110, 231, 195, ${alpha})`;
      ctx.beginPath();
      ctx.arc(160 + i * 310, 120 + (i % 2) * 460, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawTerracePlatform(ctx) {
    const padX = 140;
    const padY = 92;
    const w = this.width - padX * 2;
    const h = this.height - padY * 2;

    // Outer stone shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(padX + 8, padY + 10, w, h);

    // Terrace base (cached gradient)
    ctx.fillStyle = this._tileGrad;
    ctx.fillRect(padX, padY, w, h);

    // Procedural carved stone tiles
    const tileSize = 64;
    ctx.strokeStyle = 'rgba(62, 230, 168, 0.07)';
    ctx.lineWidth = 1;
    for (let x = padX; x <= padX + w; x += tileSize) {
      ctx.beginPath();
      ctx.moveTo(x, padY);
      ctx.lineTo(x, padY + h);
      ctx.stroke();
    }
    for (let y = padY; y <= padY + h; y += tileSize) {
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(padX + w, y);
      ctx.stroke();
    }

    // Carved jade & brass border
    ctx.strokeStyle = 'rgba(200, 159, 84, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(padX, padY, w, h);

    ctx.strokeStyle = 'rgba(62, 230, 168, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX + 8, padY + 8, w - 16, h - 16);
  }

  _drawStoneLanterns(ctx) {
    for (const lantern of this.lanterns) {
      const flicker = 0.85 + 0.15 * Math.sin(this.time * 5.2 + lantern.phase);
      const glow = ctx.createRadialGradient(
        lantern.x,
        lantern.y,
        4,
        lantern.x,
        lantern.y,
        95 * flicker
      );
      glow.addColorStop(0, 'rgba(255, 198, 105, 0.36)');
      glow.addColorStop(0.5, 'rgba(200, 159, 84, 0.12)');
      glow.addColorStop(1, 'rgba(200, 159, 84, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lantern.x, lantern.y, 95 * flicker, 0, Math.PI * 2);
      ctx.fill();

      // Lantern stone pedestal
      ctx.fillStyle = '#253b34';
      ctx.fillRect(lantern.x - 10, lantern.y - 10, 20, 20);
      ctx.strokeStyle = '#c89f54';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(lantern.x - 10, lantern.y - 10, 20, 20);

      // Warm core
      ctx.fillStyle = '#ffd584';
      ctx.beginPath();
      ctx.arc(lantern.x, lantern.y, 4 * flicker, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawParallaxVignette(ctx) {
    ctx.fillStyle = this._vignetteGrad;
    ctx.fillRect(0, 0, this.width, this.height);
  }
}
