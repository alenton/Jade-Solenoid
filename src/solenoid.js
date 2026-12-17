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
  constructor({ id = 0, x = 640, y = 300, nodeCount = 2 } = {}) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.nodeCount = Math.max(2, Math.min(6, nodeCount));
    this.coilTemp = 0; // 0..1 thermal saturation
    this.overheated = false;
    this.nodes = [];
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
    this.coilTemp = Math.min(1, this.coilTemp + 0.16);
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
    const coolRate = this.overheated ? 0.28 : 0.22;
    this.coilTemp = Math.max(0, this.coilTemp - dt * coolRate);
    if (this.overheated && this.coilTemp <= 0.25) {
      this.overheated = false;
    }

    for (const node of this.nodes) {
      node.update(dt);
    }
  }

  render(ctx) {
    const tabletW = Math.max(190, this.nodeCount * 74 + 44);
    const tabletH = 112;
    const left = this.x - tabletW / 2;
    const top = this.y - tabletH / 2;

    // Carved jade tablet base
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fillRect(left + 5, top + 6, tabletW, tabletH);

    ctx.fillStyle = '#10352a';
    ctx.strokeStyle = this.overheated ? '#e85d5d' : '#c89f54';
    ctx.lineWidth = 2.5;
    ctx.fillRect(left, top, tabletW, tabletH);
    ctx.strokeRect(left, top, tabletW, tabletH);

    for (const node of this.nodes) {
      // Copper coil windings
      ctx.strokeStyle = `rgba(214, 140, 74, ${0.45 + node.current * 0.55})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius + 5, 0, Math.PI * 2);
      ctx.stroke();

      // Magnetic flux halo
      if (node.flux > 0.05 || node.highlight > 0.05) {
        const glowAlpha = Math.max(node.flux * 0.45, node.highlight * 0.65);
        ctx.fillStyle = `rgba(62, 230, 168, ${glowAlpha})`;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 12, 0, Math.PI * 2);
        ctx.fill();
      }

      // Jade node socket
      ctx.fillStyle = node.locked ? '#1e6e54' : '#0a221b';
      ctx.strokeStyle = node.highlight > 0.1 ? '#7effd4' : '#3ee6a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Plunger & pin-lock indicator
      const plungerOffset = -node.plungerPos * 8;
      ctx.fillStyle = node.locked ? '#ffd584' : '#c89f54';
      ctx.beginPath();
      ctx.arc(node.x, node.y + plungerOffset, 8, 0, Math.PI * 2);
      ctx.fill();

      // Key label
      ctx.fillStyle = '#e8f5ef';
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(node.index + 1), node.x, node.y + 38);
    }
  }
}
