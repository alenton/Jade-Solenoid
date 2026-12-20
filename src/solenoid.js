export const NODE_GLYPHS = ['circle', 'triangle', 'square', 'diamond', 'pentagon', 'hex'];
export const COLORBLIND_PALETTE = ['#56B4E9', '#E69F00', '#009E73', '#F0E442', '#CC79A7', '#F8FAFC'];

export function drawNodeGlyph(ctx, shape, x, y, r) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else if (shape === 'triangle') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.95, y + r * 0.8);
    ctx.lineTo(x - r * 0.95, y + r * 0.8);
    ctx.closePath();
  } else if (shape === 'square') {
    ctx.rect(x - r * 0.82, y - r * 0.82, r * 1.64, r * 1.64);
  } else if (shape === 'diamond') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  } else if (shape === 'pentagon') {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}

export class SolenoidNode {
  constructor(index, x, y) {
    this.index = index;
    this.x = x;
    this.y = y;
    this.radius = 24;

    // Electromagnetic & mechanical state variables
    this.current = 0;     // I (0..1)
    this.flux = 0;        // Phi (0..1)
    this.plungerPos = 0;  // x (0..1, 1 = fully actuated into pin-lock)
    this.locked = false;
    this.highlight = 0;   // Visual cue glow (0..1)
    this.polarity = 1;    // 1 = North (Jade), -1 = South (Amber)
    this.holdProgress = 0;
  }

  pulse() {
    this.current = 1.0;
    this.flux = Math.min(1.0, this.flux + 0.85);
    this.plungerPos = 1.0;
  }

  update(dt) {
    this.current = Math.max(0, this.current - dt * 3.8);
    this.flux += (this.current * 0.9 - this.flux) * Math.min(1, dt * 8.5);
    if (!this.locked) {
      this.plungerPos = Math.max(0, this.plungerPos - dt * 4.2);
    } else {
      this.plungerPos += (1 - this.plungerPos) * Math.min(1, dt * 12);
    }
    this.highlight = Math.max(0, this.highlight - dt * 2.5);
  }
}

export class JadeSolenoid {
  constructor({ id = 0, x = 640, y = 300, nodeCount = 2, heatPerPulse = 0.16, coolRate = 0.22 } = {}) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.nodeCount = Math.max(2, Math.min(6, nodeCount));
    this.heatPerPulse = heatPerPulse;
    this.coolRate = coolRate;
    this.coilTemp = 0; // 0..1 thermal saturation
    this.overheated = false;
    this.nodes = [];
    this._gradCtx = null;
    this._tabletGrad = null;
    this._buildNodes();
  }

  _buildNodes() {
    this.nodes = [];
    const spacing = 74;
    const totalW = (this.nodeCount - 1) * spacing;
    const startX = this.x - totalW / 2;
    for (let i = 0; i < this.nodeCount; i++) {
      this.nodes.push(new SolenoidNode(i, startX + i * spacing, this.y));
    }
  }

  getAggregatePhysics() {
    let sumI = 0;
    let sumPhi = 0;
    let sumX = 0;
    for (const n of this.nodes) {
      sumI += n.current;
      sumPhi += n.flux;
      sumX += n.plungerPos;
    }
    const count = this.nodes.length || 1;
    return {
      current: sumI / count,
      flux: sumPhi / count,
      plungerPos: sumX / count,
      coilTemp: this.coilTemp,
      overheated: this.overheated,
    };
  }

  pulseNode(nodeIndex, audio = null) {
    if (this.overheated) return false;
    const node = this.nodes[nodeIndex];
    if (!node) return false;

    node.pulse();
    this.coilTemp = Math.min(1, this.coilTemp + this.heatPerPulse);
    if (this.coilTemp >= 1) {
      this.overheated = true;
    }
    if (audio) {
      audio.playPlungerClick();
    }
    return true;
  }

  hitTestNode(mx, my) {
    for (const node of this.nodes) {
      if (Math.hypot(mx - node.x, my - node.y) <= node.radius + 8) {
        return node.index;
      }
    }
    return -1;
  }

  update(dt) {
    const coolRate = this.overheated ? this.coolRate + 0.06 : this.coolRate;
    this.coilTemp = Math.max(0, this.coilTemp - dt * coolRate);
    if (this.overheated && this.coilTemp <= 0.25) {
      this.overheated = false;
    }

    for (const node of this.nodes) {
      node.update(dt);
    }
  }

  render(ctx, options = {}) {
    const colorblindMode = Boolean(options.colorblindMode);
    const tabletW = Math.max(190, this.nodeCount * 74 + 44);
    const tabletH = 112;
    const left = this.x - tabletW / 2;
    const top = this.y - tabletH / 2;

    // Carved jade tablet base & bevel
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(left + 6, top + 8, tabletW, tabletH);

    if (this._gradCtx !== ctx || !this._tabletGrad) {
      this._gradCtx = ctx;
      const grad = ctx.createLinearGradient(left, top, left, top + tabletH);
      grad.addColorStop(0, '#144234');
      grad.addColorStop(1, '#0b261e');
      this._tabletGrad = grad;
    }
    ctx.fillStyle = this._tabletGrad;
    ctx.strokeStyle = this.overheated ? '#e85d5d' : '#c89f54';
    ctx.lineWidth = 2.5;
    ctx.fillRect(left, top, tabletW, tabletH);
    ctx.strokeRect(left, top, tabletW, tabletH);

    // Inner jade bevel & corner brass rivets
    ctx.strokeStyle = 'rgba(62, 230, 168, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 5, top + 5, tabletW - 10, tabletH - 10);
    const rivets = [
      [left + 10, top + 10],
      [left + tabletW - 10, top + 10],
      [left + 10, top + tabletH - 10],
      [left + tabletW - 10, top + tabletH - 10],
    ];
    ctx.fillStyle = '#c89f54';
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const node of this.nodes) {
      const glyph = NODE_GLYPHS[node.index % NODE_GLYPHS.length];
      const cbColor = COLORBLIND_PALETTE[node.index % COLORBLIND_PALETTE.length];

      // Magnetic flux halo
      if (node.flux > 0.05 || node.highlight > 0.05) {
        const glowAlpha = Math.max(node.flux * 0.45, node.highlight * 0.65);
        ctx.fillStyle = colorblindMode
          ? cbColor
          : `rgba(62, 230, 168, ${glowAlpha})`;
        if (colorblindMode) ctx.globalAlpha = glowAlpha * 0.7;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 13, 0, Math.PI * 2);
        ctx.fill();
        if (colorblindMode) ctx.globalAlpha = 1;
      }

      // Jade node socket (distinct shape in colorblind mode)
      ctx.fillStyle = node.locked ? '#1c664e' : '#081d17';
      ctx.strokeStyle = colorblindMode
        ? cbColor
        : node.highlight > 0.1
          ? '#7effd4'
          : node.polarity < 0
            ? '#f59e0b'
            : '#3ee6a8';
      ctx.lineWidth = colorblindMode ? 3 : 2;
      if (colorblindMode) {
        drawNodeGlyph(ctx, glyph, node.x, node.y, node.radius + 2);
      } else {
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      // Multi-turn glowing copper coil windings
      const coilGlow = 0.4 + node.current * 0.6;
      ctx.strokeStyle = `rgba(224, 146, 72, ${coilGlow})`;
      ctx.lineWidth = 2;
      for (let t = -1; t <= 1; t++) {
        ctx.beginPath();
        ctx.ellipse(node.x, node.y + t * 5, node.radius - 5, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Mechanical pin-lock tumbler above node
      const tumblerSnap = node.locked ? 0 : 5;
      ctx.fillStyle = node.locked ? '#3ee6a8' : '#4a6b60';
      ctx.fillRect(node.x - 8, node.y - node.radius - 8 + tumblerSnap, 16, 6);

      // Spring-loaded magnetic plunger shaft & cap
      const plungerLift = node.plungerPos * 10;
      ctx.fillStyle = '#9db5ad';
      ctx.fillRect(node.x - 3, node.y - 6 - plungerLift, 6, 14);
      ctx.fillStyle = node.locked ? '#ffd584' : '#c89f54';
      ctx.beginPath();
      ctx.arc(node.x, node.y - plungerLift, 7, 0, Math.PI * 2);
      ctx.fill();

      // Key label + optional colorblind glyph & polarity indicator
      ctx.fillStyle = colorblindMode ? cbColor : '#e8f5ef';
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(node.index + 1), node.x + (colorblindMode ? 6 : 0), node.y + 38);
      if (colorblindMode) {
        ctx.strokeStyle = cbColor;
        ctx.lineWidth = 1.6;
        drawNodeGlyph(ctx, glyph, node.x - 8, node.y + 38, 5);
        ctx.stroke();
        ctx.fillStyle = node.polarity < 0 ? '#f59e0b' : '#7effd4';
        ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(node.polarity < 0 ? 'S-' : 'N+', node.x + node.radius + 11, node.y - node.radius + 4);
      }
    }
  }
}
