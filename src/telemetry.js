export class SolenoidTelemetry {
  constructor(maxSamples = 80) {
    this.maxSamples = maxSamples;
    this.fluxHistory = new Array(maxSamples).fill(0);
    this.sampleTimer = 0;
  }

  update(dt, solenoid) {
    if (!solenoid) return;
    this.sampleTimer += dt;
    if (this.sampleTimer >= 0.03) {
      this.sampleTimer = 0;
      const phys = solenoid.getAggregatePhysics();
      this.fluxHistory.push(phys.flux);
      if (this.fluxHistory.length > this.maxSamples) {
        this.fluxHistory.shift();
      }
    }
  }

  render(ctx, solenoid, x = 24, y = 24) {
    if (!solenoid) return;
    const phys = solenoid.getAggregatePhysics();
    const w = 236;
    const h = 136;

    // Panel background
    ctx.fillStyle = 'rgba(6, 18, 14, 0.82)';
    ctx.strokeStyle = phys.overheated ? '#e85d5d' : 'rgba(200, 159, 84, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#c89f54';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('SOLENOID TELEMETRY', x + 10, y + 8);

    // Bars: I, Phi, x, Temp
    this._drawBar(ctx, x + 10, y + 28, 100, 'I (Current)', phys.current, '#3ee6a8');
    this._drawBar(ctx, x + 10, y + 48, 100, 'Φ (Flux)', phys.flux, '#7effd4');
    this._drawBar(ctx, x + 10, y + 68, 100, 'x (Plunger)', phys.plungerPos, '#ffd584');
    this._drawBar(
      ctx,
      x + 10,
      y + 88,
      100,
      'Coil Temp',
      phys.coilTemp,
      phys.overheated ? '#e85d5d' : '#e89b54'
    );

    // Rolling Phi(t) waveform
    const graphX = x + 122;
    const graphY = y + 30;
    const graphW = 102;
    const graphH = 68;
    ctx.fillStyle = 'rgba(10, 32, 25, 0.9)';
    ctx.fillRect(graphX, graphY, graphW, graphH);
    ctx.strokeStyle = 'rgba(62, 230, 168, 0.2)';
    ctx.strokeRect(graphX, graphY, graphW, graphH);

    ctx.strokeStyle = '#3ee6a8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < this.fluxHistory.length; i++) {
      const px = graphX + (i / (this.maxSamples - 1)) * graphW;
      const py = graphY + graphH - this.fluxHistory[i] * (graphH - 8) - 4;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Educational overheat tooltip
    ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
    if (phys.overheated) {
      ctx.fillStyle = '#ff8a8a';
      ctx.fillText('OVERHEAT: Pace pulses on-beat to cool coil!', x + 10, y + 114);
    } else {
      ctx.fillStyle = 'rgba(232, 245, 239, 0.65)';
      ctx.fillText('Pulse on-beat: Φ = L·I  |  Avoid thermal saturation', x + 10, y + 114);
    }
  }

  _drawBar(ctx, x, y, w, label, value, color) {
    ctx.fillStyle = 'rgba(232, 245, 239, 0.78)';
    ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(label, x, y);

    const barY = y + 11;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x, barY, w, 5);
    ctx.fillStyle = color;
    ctx.fillRect(x, barY, w * Math.max(0, Math.min(1, value)), 5);
  }
}
