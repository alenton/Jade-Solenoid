import { NODE_GLYPHS, COLORBLIND_PALETTE, drawNodeGlyph } from './solenoid.js';

export class RhythmEngine {
  constructor({
    nodeCount = 2,
    sequenceLength = 3,
    beatInterval = 0.85,
    timingWindowMs = 250,
    perfectRatio = 0.45,
    allowPolarity = false,
    allowHold = false,
  } = {}) {
    this.nodeCount = nodeCount;
    this.sequenceLength = sequenceLength;
    this.beatInterval = beatInterval;
    this.timingWindowMs = timingWindowMs;
    this.timingWindowSec = timingWindowMs / 1000;
    this.perfectRatio = perfectRatio;
    this.allowPolarity = allowPolarity;
    this.allowHold = allowHold;

    this.elapsed = 0;
    this.lastTickBeat = -1;
    this.sequence = [];
    this.completed = false;
    this.combo = 0;
    this.bestCombo = 0;
    this.perfectStreak = 0;
    this.score = 0;
    this.lastResult = null;
    this.onMiss = null;
    this.onHit = null;

    this.generateSequence();
  }

  getMultiplier() {
    return Math.min(4.0, 1.0 + Math.floor(this.combo / 2) * 0.5);
  }

  _registerMiss(step, audio, nodeIndex) {
    this.combo = 0;
    this.perfectStreak = 0;
    this.lastResult = {
      quality: 'Miss',
      points: 0,
      multiplier: this.getMultiplier(),
      combo: 0,
      perfectStreak: 0,
      deltaMs: null,
    };
    if (audio) audio.playJadeChime(nodeIndex, 'Miss');
    if (step && this.onMiss) this.onMiss(step);
  }

  generateSequence() {
    this.sequence = [];
    this.elapsed = 0;
    this.lastTickBeat = -1;
    this.completed = false;

    const leadIn = 0.9;
    for (let i = 0; i < this.sequenceLength; i++) {
      this.sequence.push({
        nodeIndex: Math.floor(Math.random() * this.nodeCount),
        beatTime: leadIn + i * this.beatInterval,
        polarity: this.allowPolarity && i % 2 === 1 ? -1 : 1,
        isHold: this.allowHold && i % 3 === 2,
        hit: false,
        missed: false,
        quality: null,
      });
    }
  }

  update(dt, solenoid, audio = null) {
    if (this.completed) return;
    this.elapsed += dt;

    const currentBeat = Math.floor(this.elapsed / this.beatInterval);
    if (currentBeat > this.lastTickBeat) {
      this.lastTickBeat = currentBeat;
      if (audio) audio.playMetronomeTick(currentBeat % 2 === 0);
    }

    let allResolved = true;
    for (const step of this.sequence) {
      if (step.hit || step.missed) continue;
      allResolved = false;

      const delta = step.beatTime - this.elapsed;
      if (delta <= 0.25 && delta >= -this.timingWindowSec) {
        const node = solenoid.nodes[step.nodeIndex];
        if (node) {
          node.highlight = Math.max(node.highlight, 0.85);
          node.polarity = step.polarity;
        }
      }

      if (this.elapsed - step.beatTime > this.timingWindowSec) {
        step.missed = true;
        step.quality = 'Miss';
        this._registerMiss(step, audio, step.nodeIndex);
      }
    }

    if (allResolved && this.sequence.length > 0) {
      this.completed = true;
    }
  }

  evaluateHit(nodeIndex, solenoid, audio = null) {
    if (this.completed) return null;

    let target = null;
    let bestAbs = Infinity;
    for (const step of this.sequence) {
      if (step.hit || step.missed) continue;
      const absDelta = Math.abs(step.beatTime - this.elapsed);
      if (absDelta <= this.timingWindowSec && absDelta < bestAbs) {
        bestAbs = absDelta;
        target = step;
      }
    }

    if (!target) {
      this._registerMiss(null, audio, nodeIndex);
      return 'Miss';
    }

    if (target.nodeIndex !== nodeIndex) {
      target.missed = true;
      target.quality = 'Miss';
      this._registerMiss(target, audio, nodeIndex);
      return 'Miss';
    }

    const perfectWindow = this.timingWindowSec * this.perfectRatio;
    const quality = bestAbs <= perfectWindow ? 'Perfect' : 'Good';
    target.hit = true;
    target.quality = quality;

    this.combo += 1;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    if (quality === 'Perfect') {
      this.perfectStreak += 1;
    } else {
      this.perfectStreak = 0;
    }

    const multiplier = this.getMultiplier();
    const basePoints = quality === 'Perfect' ? 100 : 50;
    const chainBonus = quality === 'Perfect' && this.perfectStreak >= 2
      ? (this.perfectStreak - 1) * 25
      : 0;
    const points = Math.round((basePoints + chainBonus) * multiplier);
    this.score += points;

    const result = {
      quality,
      points,
      multiplier,
      combo: this.combo,
      perfectStreak: this.perfectStreak,
      deltaMs: Math.round(bestAbs * 1000),
    };
    this.lastResult = result;

    const node = solenoid.nodes[nodeIndex];
    if (node) node.locked = true;
    if (audio) audio.playJadeChime(nodeIndex, quality);
    if (this.onHit) this.onHit(result);
    return quality;
  }

  render(ctx, solenoid, options = {}) {
    const beatAssist = Boolean(options.beatAssist);
    const colorblindMode = Boolean(options.colorblindMode);

    // Contracting beat ring on upcoming target node
    for (const step of this.sequence) {
      if (step.hit || step.missed) continue;
      const timeToBeat = step.beatTime - this.elapsed;
      if (timeToBeat > -this.timingWindowSec && timeToBeat <= this.beatInterval * 1.4) {
        const node = solenoid.nodes[step.nodeIndex];
        if (!node) continue;
        const progress = Math.max(0, Math.min(1, timeToBeat / (this.beatInterval * 1.4)));
        const ringRadius = node.radius + 6 + progress * 34;
        const inPerfect = Math.abs(timeToBeat) <= this.timingWindowSec * this.perfectRatio;
        const glyph = NODE_GLYPHS[step.nodeIndex % NODE_GLYPHS.length];
        const cbColor = COLORBLIND_PALETTE[step.nodeIndex % COLORBLIND_PALETTE.length];

        ctx.save();
        ctx.strokeStyle = inPerfect
          ? '#7effd4'
          : colorblindMode
            ? cbColor
            : step.polarity < 0
              ? 'rgba(245, 158, 11, 0.85)'
              : 'rgba(200, 159, 84, 0.78)';
        ctx.lineWidth = step.isHold ? 4 : inPerfect ? 3.5 : 2.5;
        if (step.polarity < 0) ctx.setLineDash([7, 4]);
        if (colorblindMode) {
          drawNodeGlyph(ctx, glyph, node.x, node.y, ringRadius);
        } else {
          ctx.beginPath();
          ctx.arc(node.x, node.y, ringRadius, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.restore();
        break;
      }
    }

    // Sequence progress pips above solenoid
    const pipSpacing = 24;
    const startX = solenoid.x - ((this.sequence.length - 1) * pipSpacing) / 2;
    const pipY = solenoid.y - 76;

    for (let i = 0; i < this.sequence.length; i++) {
      const step = this.sequence[i];
      const px = startX + i * pipSpacing;
      const glyph = NODE_GLYPHS[step.nodeIndex % NODE_GLYPHS.length];
      const cbColor = COLORBLIND_PALETTE[step.nodeIndex % COLORBLIND_PALETTE.length];

      ctx.fillStyle = step.hit
        ? '#3ee6a8'
        : step.missed
          ? '#e85d5d'
          : colorblindMode
            ? cbColor
            : 'rgba(200, 159, 84, 0.35)';
      if (colorblindMode) {
        ctx.globalAlpha = step.hit || step.missed ? 1 : 0.72;
        drawNodeGlyph(ctx, glyph, px, pipY, 7);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (step.hit || step.missed) {
          ctx.fillStyle = '#06120e';
          ctx.font = '700 8px "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(step.hit ? '✓' : '✕', px, pipY + 0.5);
        }
      } else {
        ctx.beginPath();
        ctx.arc(px, pipY, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Visual beat-assist scrolling timeline bar beneath the solenoid
    if (beatAssist) {
      const barW = Math.max(240, solenoid.nodeCount * 68);
      const barH = 24;
      const barX = solenoid.x - barW / 2;
      const barY = solenoid.y + 68;
      const hitX = barX + 54;
      const spanSec = this.beatInterval * 2.4;

      ctx.save();
      ctx.fillStyle = 'rgba(6, 18, 14, 0.88)';
      ctx.strokeStyle = 'rgba(62, 230, 168, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(barX, barY, barW, barH);
      ctx.strokeRect(barX, barY, barW, barH);

      // Perfect timing zone highlight
      const zoneW = Math.max(10, (this.timingWindowSec * 2 / spanSec) * (barW - 64));
      ctx.fillStyle = 'rgba(62, 230, 168, 0.18)';
      ctx.fillRect(hitX - zoneW / 2, barY + 2, zoneW, barH - 4);
      ctx.strokeStyle = '#7effd4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hitX, barY - 2);
      ctx.lineTo(hitX, barY + barH + 2);
      ctx.stroke();

      for (const step of this.sequence) {
        if (step.hit || step.missed) continue;
        const dt = step.beatTime - this.elapsed;
        if (dt < -this.timingWindowSec || dt > spanSec) continue;
        const mx = hitX + (dt / spanSec) * (barW - 64);
        const cbColor = COLORBLIND_PALETTE[step.nodeIndex % COLORBLIND_PALETTE.length];
        ctx.fillStyle = colorblindMode ? cbColor : step.polarity < 0 ? '#f59e0b' : '#ffd584';
        ctx.beginPath();
        ctx.arc(mx, barY + barH / 2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#06120e';
        ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(step.nodeIndex + 1), mx, barY + barH / 2 + 0.5);
      }
      ctx.restore();
    }
  }
}
