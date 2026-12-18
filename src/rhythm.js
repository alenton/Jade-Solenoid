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

  render(ctx, solenoid) {
    // Contracting beat ring on upcoming target node
    for (const step of this.sequence) {
      if (step.hit || step.missed) continue;
      const timeToBeat = step.beatTime - this.elapsed;
      if (timeToBeat > -this.timingWindowSec && timeToBeat <= this.beatInterval * 1.4) {
        const node = solenoid.nodes[step.nodeIndex];
        if (!node) continue;
        const progress = Math.max(0, Math.min(1, timeToBeat / (this.beatInterval * 1.4)));
        const ringRadius = node.radius + 6 + progress * 34;

        ctx.strokeStyle = timeToBeat <= this.timingWindowSec * this.perfectRatio
          ? 'rgba(126, 255, 212, 0.92)'
          : step.polarity < 0
            ? 'rgba(245, 158, 11, 0.85)'
            : 'rgba(200, 159, 84, 0.78)';
        ctx.lineWidth = step.isHold ? 4 : 2.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
    }

    // Sequence progress pips above solenoid
    const pipSpacing = 22;
    const startX = solenoid.x - ((this.sequence.length - 1) * pipSpacing) / 2;
    const pipY = solenoid.y - 76;

    for (let i = 0; i < this.sequence.length; i++) {
      const step = this.sequence[i];
      const px = startX + i * pipSpacing;
      ctx.fillStyle = step.hit
        ? '#3ee6a8'
        : step.missed
          ? '#e85d5d'
          : 'rgba(200, 159, 84, 0.35)';
      ctx.beginPath();
      ctx.arc(px, pipY, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
