export class RhythmEngine {
  constructor({
    nodeCount = 2,
    sequenceLength = 3,
    beatInterval = 0.85,
    timingWindowMs = 250,
    allowPolarity = false,
    allowHold = false,
  } = {}) {
    this.nodeCount = nodeCount;
    this.sequenceLength = sequenceLength;
    this.beatInterval = beatInterval;
    this.timingWindowSec = timingWindowMs / 1000;
    this.allowPolarity = allowPolarity;
    this.allowHold = allowHold;

    this.elapsed = 0;
    this.lastTickBeat = -1;
    this.sequence = [];
    this.completed = false;
    this.onMiss = null;

    this.generateSequence();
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
        if (audio) audio.playJadeChime(step.nodeIndex, 'Miss');
        if (this.onMiss) this.onMiss(step);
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
      if (audio) audio.playJadeChime(nodeIndex, 'Miss');
      return 'Miss';
    }

    if (target.nodeIndex !== nodeIndex) {
      target.missed = true;
      target.quality = 'Miss';
      if (audio) audio.playJadeChime(nodeIndex, 'Miss');
      if (this.onMiss) this.onMiss(target);
      return 'Miss';
    }

    const perfectWindow = this.timingWindowSec * 0.45;
    const quality = bestAbs <= perfectWindow ? 'Perfect' : 'Good';
    target.hit = true;
    target.quality = quality;

    const node = solenoid.nodes[nodeIndex];
    if (node) node.locked = true;
    if (audio) audio.playJadeChime(nodeIndex, quality);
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

        ctx.strokeStyle = timeToBeat <= this.timingWindowSec * 0.45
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
