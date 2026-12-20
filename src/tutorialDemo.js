const LOOP_DURATION = 9.0; // 3 chapters × 3.0s each

function hitBox(mx, my, r) {
  return mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
}

export class TutorialDemo {
  constructor(width = 1280, height = 720) {
    this.width = width;
    this.height = height;

    // Modal & motion-video viewport geometry
    this.modal = { x: (width - 760) / 2, y: 100, w: 760, h: 520 };
    this.view = {
      x: this.modal.x + 36,
      y: this.modal.y + 82,
      w: 688,
      h: 212,
    };

    const barY = this.view.y + this.view.h;
    this.controls = {
      playPause: { x: this.view.x, y: barY + 4, w: 68, h: 24 },
      replay: { x: this.view.x + 74, y: barY + 4, w: 62, h: 24 },
      speed: { x: this.view.x + 142, y: barY + 4, w: 50, h: 24 },
      scrubber: { x: this.view.x + 202, y: barY + 6, w: 394, h: 20 },
    };

    this.stepRects = [0, 1, 2].map((i) => ({
      x: this.modal.x + 36,
      y: this.modal.y + 332 + i * 33,
      w: this.modal.w - 72,
      h: 29,
      index: i,
    }));

    this.closeBtn = { x: width / 2 - 148, y: this.modal.y + 456, w: 296, h: 42 };

    // Playback & interactive state
    this.time = 0;
    this.paused = false;
    this.speed = 1.0;
    this.levelConfig = null;
    this.userPulses = []; // [{ index, life }]
    this.sparks = [];     // [{ x, y, vx, vy, life, color }]
    this.ripples = [];    // [{ x, y, r, maxR, life, color }]
    this.practiceHits = 0;
  }

  open(levelConfig) {
    this.levelConfig = levelConfig;
    this.time = 0;
    this.paused = false;
    this.userPulses = [];
    this.sparks = [];
    this.ripples = [];
    this.practiceHits = 0;
  }

  getActiveStep() {
    return Math.min(2, Math.floor((this.time / LOOP_DURATION) * 3));
  }

  update(dt) {
    if (!this.paused) {
      this.time += dt * this.speed;
      if (this.time >= LOOP_DURATION) {
        this.time -= LOOP_DURATION;
      }
    }

    for (let i = this.userPulses.length - 1; i >= 0; i--) {
      this.userPulses[i].life -= dt * 3.0;
      if (this.userPulses[i].life <= 0) this.userPulses.splice(i, 1);
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= dt * 2.4;
      if (p.life <= 0) this.sparks.splice(i, 1);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.r += (r.maxR - r.r) * Math.min(1, dt * 8);
      r.life -= dt * 2.4;
      if (r.life <= 0) this.ripples.splice(i, 1);
    }
  }

  _getDemoNodeLayout(nodeCount) {
    const v = this.view;
    const isDual = this.levelConfig && this.levelConfig.solenoids.length > 1;
    if (isDual) {
      const spacing = 46;
      const nodes = [];
      for (let i = 0; i < 3; i++) {
        nodes.push({ x: v.x + 175 + (i - 1) * spacing, y: v.y + 84, r: 17, index: i, group: 0 });
      }
      for (let i = 0; i < 3; i++) {
        nodes.push({ x: v.x + v.w - 175 + (i - 1) * spacing, y: v.y + 84, r: 17, index: i, group: 1 });
      }
      return nodes;
    }

    const spacing = nodeCount >= 6 ? 66 : nodeCount === 5 ? 74 : 84;
    const startX = v.x + v.w / 2 - ((nodeCount - 1) * spacing) / 2;
    const cy = v.y + 92;
    const nodes = [];
    for (let i = 0; i < nodeCount; i++) {
      nodes.push({ x: startX + i * spacing, y: cy, r: 20, index: i, group: 0 });
    }
    return nodes;
  }

  _spawnBurst(x, y, color = '#7effd4', count = 10) {
    this.ripples.push({ x, y, r: 10, maxR: 48, life: 1, color });
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const spd = 45 + Math.random() * 65;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 1,
        color,
      });
    }
  }

  triggerPracticeNode(nodeIndex, audio = null) {
    if (!this.levelConfig) return false;
    const count = this.levelConfig.solenoids[0].nodeCount;
    if (nodeIndex < 0 || nodeIndex >= count) return false;

    const nodes = this._getDemoNodeLayout(count);
    const matching = nodes.filter((n) => n.index === nodeIndex);
    for (const n of matching) {
      this._spawnBurst(n.x, n.y, '#7effd4', 10);
    }
    this.userPulses.push({ index: nodeIndex, life: 1 });
    this.practiceHits += 1;
    if (audio) {
      audio.playPlungerClick();
      audio.playJadeChime(nodeIndex, 'Perfect');
    }
    return true;
  }

  handleInput(input, audio = null) {
    if (!this.levelConfig) return null;

    // Close / start level
    if (
      input.wasKeyPressed('Space') ||
      input.wasKeyPressed('Enter') ||
      input.wasKeyPressed('KeyH') ||
      input.wasKeyPressed('Escape')
    ) {
      return 'close';
    }

    // Toggle play/pause with P
    if (input.wasKeyPressed('KeyP')) {
      this.paused = !this.paused;
      return null;
    }

    // Interactive practice: keys 1..N fire nodes live inside the motion demo!
    const pressedNode = input.getPressedNodeIndex();
    if (pressedNode >= 0 && pressedNode < this.levelConfig.solenoids[0].nodeCount) {
      this.triggerPracticeNode(pressedNode, audio);
      return null;
    }

    if (input.mouse.justPressed) {
      const mx = input.mouse.x;
      const my = input.mouse.y;

      if (hitBox(mx, my, this.closeBtn)) return 'close';

      if (hitBox(mx, my, this.controls.playPause)) {
        this.paused = !this.paused;
        return null;
      }
      if (hitBox(mx, my, this.controls.replay)) {
        this.time = 0;
        this.paused = false;
        return null;
      }
      if (hitBox(mx, my, this.controls.speed)) {
        this.speed = this.speed === 1.0 ? 0.5 : 1.0;
        return null;
      }
      if (hitBox(mx, my, this.controls.scrubber)) {
        const ratio = Math.max(0, Math.min(1, (mx - this.controls.scrubber.x) / this.controls.scrubber.w));
        this.time = ratio * LOOP_DURATION;
        return null;
      }

      // Click any instruction chapter row to jump video directly to that chapter
      for (const rect of this.stepRects) {
        if (hitBox(mx, my, rect)) {
          this.time = rect.index * (LOOP_DURATION / 3) + 0.05;
          this.paused = false;
          return null;
        }
      }

      // Click directly on any animated node inside the demo viewport to practice!
      if (hitBox(mx, my, this.view)) {
        const nodes = this._getDemoNodeLayout(this.levelConfig.solenoids[0].nodeCount);
        for (const n of nodes) {
          if (Math.hypot(mx - n.x, my - n.y) <= n.r + 8) {
            this.triggerPracticeNode(n.index, audio);
            return null;
          }
        }
      }
    }

    return null;
  }

  _drawKeycap(ctx, x, y, label, pressed = false) {
    const w = Math.max(24, label.length * 8 + 12);
    const h = 22;
    ctx.save();
    ctx.fillStyle = pressed ? '#3ee6a8' : 'rgba(10, 30, 24, 0.92)';
    ctx.strokeStyle = pressed ? '#e8f5ef' : '#c89f54';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x - w / 2, y - h / 2 + (pressed ? 2 : 0), w, h);
    ctx.strokeRect(x - w / 2, y - h / 2 + (pressed ? 2 : 0), w, h);

    ctx.fillStyle = pressed ? '#06120e' : '#e8f5ef';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + (pressed ? 2.5 : 0.5));
    ctx.restore();
  }

  _drawDemoNode(ctx, node, opts = {}) {
    const {
      ringProgress = null,
      ringColor = '#c89f54',
      dashed = false,
      thick = false,
      locked = false,
      activePulse = 0,
      labelOverride = null,
    } = opts;

    const userPulse = this.userPulses.find((p) => p.index === node.index);
    const pulseAmt = Math.max(activePulse, userPulse ? userPulse.life : 0);

    if (pulseAmt > 0.05) {
      ctx.fillStyle = `rgba(62, 230, 168, ${pulseAmt * 0.45})`;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r + 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Contracting beat ring
    if (ringProgress !== null && ringProgress >= 0 && ringProgress <= 1) {
      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = thick ? 4 : 2.5;
      if (dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.r + 3 + ringProgress * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Socket
    ctx.fillStyle = locked ? '#1e6e54' : '#081d17';
    ctx.strokeStyle = pulseAmt > 0.15 ? '#7effd4' : '#3ee6a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Copper coil rings
    ctx.strokeStyle = `rgba(224, 146, 72, ${0.4 + pulseAmt * 0.6})`;
    ctx.lineWidth = 1.5;
    for (let t = -1; t <= 1; t++) {
      ctx.beginPath();
      ctx.ellipse(node.x, node.y + t * 4, node.r - 5, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Plunger cap
    const lift = pulseAmt * 6;
    ctx.fillStyle = locked ? '#ffd584' : '#c89f54';
    ctx.beginPath();
    ctx.arc(node.x, node.y - lift, 6, 0, Math.PI * 2);
    ctx.fill();

    // Pin-lock bar
    ctx.fillStyle = locked ? '#3ee6a8' : '#4a6b60';
    ctx.fillRect(node.x - 7, node.y - node.r - 7 + (locked ? 0 : 4), 14, 5);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelOverride ?? String(node.index + 1), node.x, node.y + node.r + 12);
  }

  _renderScene(ctx) {
    const v = this.view;
    const cfg = this.levelConfig;
    const levelId = cfg.id;
    const nodeCount = cfg.solenoids[0].nodeCount;
    const nodes = this._getDemoNodeLayout(nodeCount);
    const t = this.time;
    const step = this.getActiveStep();
    const localT = (t % 3.0) / 3.0; // 0..1 within current 3.0s chapter

    // Background mini terrace
    ctx.fillStyle = '#0a2019';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.strokeStyle = 'rgba(62, 230, 168, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = v.x; gx <= v.x + v.w; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, v.y);
      ctx.lineTo(gx, v.y + v.h);
      ctx.stroke();
    }
    for (let gy = v.y; gy <= v.y + v.h; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(v.x, gy);
      ctx.lineTo(v.x + v.w, gy);
      ctx.stroke();
    }

    // Mini caption pill top-left inside video
    ctx.fillStyle = 'rgba(4, 14, 11, 0.85)';
    ctx.fillRect(v.x + 10, v.y + 8, 224, 20);
    ctx.fillStyle = '#ffd584';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`● MOTION DEMO  ·  CHAPTER ${step + 1}/3`, v.x + 18, v.y + 18);

    // Interactive try-it badge top-right inside video
    const tryText =
      this.practiceHits > 0
        ? `PRACTICED: ${this.practiceHits} HIT${this.practiceHits > 1 ? 'S' : ''}!`
        : `TRY IT: PRESS 1–${nodeCount} OR CLICK`;
    ctx.fillStyle = this.practiceHits > 0 ? 'rgba(24, 77, 59, 0.9)' : 'rgba(4, 14, 11, 0.85)';
    ctx.fillRect(v.x + v.w - 208, v.y + 8, 198, 20);
    ctx.fillStyle = this.practiceHits > 0 ? '#7effd4' : '#3ee6a8';
    ctx.textAlign = 'right';
    ctx.fillText(tryText, v.x + v.w - 18, v.y + 18);

    // Draw jade tablet strip behind single solenoid (or dual strips)
    if (levelId === 3) {
      ctx.fillStyle = '#10352a';
      ctx.strokeStyle = '#c89f54';
      ctx.lineWidth = 1.5;
      ctx.fillRect(v.x + 92, v.y + 48, 166, 72);
      ctx.strokeRect(v.x + 92, v.y + 48, 166, 72);
      ctx.fillRect(v.x + v.w - 258, v.y + 48, 166, 72);
      ctx.strokeRect(v.x + v.w - 258, v.y + 48, 166, 72);
    } else {
      const tw = (nodeCount - 1) * (nodeCount >= 6 ? 66 : nodeCount === 5 ? 74 : 84) + 92;
      ctx.fillStyle = '#10352a';
      ctx.strokeStyle = levelId === 6 && step === 0 && localT > 0.65 ? '#e85d5d' : '#c89f54';
      ctx.lineWidth = 1.5;
      ctx.fillRect(v.x + v.w / 2 - tw / 2, v.y + 52, tw, 80);
      ctx.strokeRect(v.x + v.w / 2 - tw / 2, v.y + 52, tw, 80);
    }

    // Level-specific live motion choreography
    let caption = '';
    if (levelId === 1) {
      const targetIdx = step === 1 ? 1 : 0;
      const ring = step < 2 ? Math.max(0, 1 - localT * 1.35) : 0;
      const pressed = step < 2 && localT > 0.68 && localT < 0.9;
      nodes.forEach((n) => {
        const isT = n.index === targetIdx;
        this._drawDemoNode(ctx, n, {
          ringProgress: isT && step < 2 ? ring : null,
          ringColor: ring < 0.25 ? '#7effd4' : '#c89f54',
          locked: step === 2 || (isT && localT > 0.72),
          activePulse: pressed && isT ? 1 : step === 2 ? 0.45 : 0,
        });
      });
      this._drawKeycap(ctx, v.x + v.w / 2, v.y + 178, `KEY ${targetIdx + 1}`, pressed);
      caption = step === 0
        ? 'Ring shrinks toward node 1 → tap [1] right on contact!'
        : step === 1
          ? 'Now tap [2] right as the ring locks in!'
          : 'All 3 pins locked → Stage Clear!';
    } else if (levelId === 2) {
      const isMissDemo = step === 1;
      const isReliefDemo = step === 2;
      const stress = isMissDemo ? Math.min(0.85, 0.3 + localT * 0.55) : isReliefDemo ? Math.max(0.2, 0.72 - localT * 0.45) : 0.25;
      const targetIdx = step;
      const pressed = localT > 0.66 && localT < 0.9 && !isMissDemo;
      nodes.forEach((n) => {
        this._drawDemoNode(ctx, n, {
          ringProgress: n.index === targetIdx ? Math.max(0, 1 - localT * 1.35) : null,
          ringColor: isMissDemo && localT > 0.7 ? '#e85d5d' : '#7effd4',
          locked: n.index < step || (pressed && n.index === targetIdx),
          activePulse: pressed && n.index === targetIdx ? 1 : 0,
        });
      });
      // Counterweight block on left
      const cwX = v.x + 88;
      const cwY = v.y + 148;
      ctx.fillStyle = '#2e3d38';
      ctx.strokeStyle = stress > 0.7 ? '#e85d5d' : '#c89f54';
      ctx.lineWidth = 2;
      ctx.fillRect(cwX - 24, cwY - 22, 48, 44);
      ctx.strokeRect(cwX - 24, cwY - 22, 48, 44);
      ctx.fillStyle = stress > 0.7 ? '#ff8a8a' : '#7effd4';
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(stress * 100)}%`, cwX, cwY);
      this._drawKeycap(ctx, v.x + v.w / 2, v.y + 178, isMissDemo ? 'MISS +10%' : isReliefDemo ? 'PERFECT -8%' : 'KEY 1–3', pressed);
      caption = isMissDemo
        ? 'Missing a beat spikes counterweight stress!'
        : isReliefDemo
          ? 'Perfect chains actively relieve counterweight cracks!'
          : 'Lock all 4 beats across nodes 1–3.';
    } else if (levelId === 3) {
      const moveProgress = step === 0 ? 0 : step === 1 ? Math.min(1, localT * 1.3) : 1;
      const px = v.x + 175 + moveProgress * (v.w - 350);
      const py = v.y + 162;
      const activeGroup = moveProgress < 0.5 ? 0 : 1;
      nodes.forEach((n) => {
        const isActive = n.group === activeGroup;
        const isT = isActive && n.index === (step % 3);
        this._drawDemoNode(ctx, n, {
          ringProgress: isT ? Math.max(0, 1 - localT * 1.2) : null,
          ringColor: '#7effd4',
          locked: isActive && n.index < (step % 3),
          activePulse: isT && localT > 0.7 ? 1 : 0,
        });
      });
      // Player avatar moving between coils
      ctx.fillStyle = '#1d5e49';
      ctx.strokeStyle = '#ffd584';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this._drawKeycap(ctx, v.x + v.w / 2, v.y + 178, step === 1 ? 'WASD + SHIFT DASH' : `ACTIVE: ${activeGroup === 0 ? 'LEFT' : 'RIGHT'} COIL`, step === 1);
      caption = step === 0
        ? 'Stand near the LEFT solenoid to couple to it.'
        : step === 1
          ? 'Dash with WASD + Shift to switch to the RIGHT solenoid!'
          : 'Pulse 1–3 on whichever coil is nearest to you.';
    } else if (levelId === 4) {
      const targetIdx = (step + 1) % nodeCount;
      nodes.forEach((n) => {
        this._drawDemoNode(ctx, n, {
          ringProgress: n.index === targetIdx ? Math.max(0, 1 - localT * 1.3) : null,
          ringColor: '#7effd4',
          locked: n.index < step,
          activePulse: n.index === targetIdx && localT > 0.72 ? 1 : 0,
        });
      });
      // Looping player & 3.0s delayed shadow
      const pathX = (tt) => v.x + v.w / 2 + Math.sin(tt * 1.5) * 190;
      const pathY = (tt) => v.y + 165 + Math.sin(tt * 3.0) * 12;
      const px = pathX(t);
      const py = pathY(t);
      // Player trail
      ctx.strokeStyle = 'rgba(62, 230, 168, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const st = t - 2.6 + (i / 20) * 2.6;
        if (i === 0) ctx.moveTo(pathX(st), pathY(st));
        else ctx.lineTo(pathX(st), pathY(st));
      }
      ctx.stroke();
      // Player
      ctx.fillStyle = '#3ee6a8';
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
      ctx.fill();

      if (t < 3.0) {
        const sx = pathX(0);
        const sy = pathY(0);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 16, -Math.PI / 2, -Math.PI / 2 + (t / 3.0) * Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#e879f9';
        ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${(3.0 - t).toFixed(1)}s`, sx, sy - 22);
      } else {
        const sx = pathX(t - 2.4);
        const sy = pathY(t - 2.4);
        ctx.fillStyle = '#120c1c';
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e879f9';
        ctx.beginPath();
        ctx.arc(sx + 3, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      caption = step === 0
        ? 'Spawn tether charges for 3.0s — move away immediately!'
        : step === 1
          ? 'The Shadow retraces your EXACT path 3.0s later!'
          : 'Keep flowing in wide loops while tapping 1–4 on-beat.';
    } else if (levelId === 5) {
      const targetIdx = step % nodeCount;
      const isPolarity = step === 1;
      const isHold = step === 2;
      nodes.forEach((n) => {
        this._drawDemoNode(ctx, n, {
          ringProgress: n.index === targetIdx ? Math.max(0, 1 - localT * 1.3) : null,
          ringColor: isPolarity ? '#f59e0b' : '#7effd4',
          dashed: isPolarity,
          thick: isHold,
          locked: n.index < step,
          activePulse: n.index === targetIdx && localT > 0.7 ? 1 : 0,
        });
      });
      // Two moving horizontal counterweights
      const cw1x = v.x + 120 + Math.sin(t * 2.0) * 65;
      const cw2x = v.x + v.w - 120 - Math.sin(t * 2.0) * 65;
      for (const cx of [cw1x, cw2x]) {
        ctx.fillStyle = '#2e3d38';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.fillRect(cx - 20, v.y + 148, 40, 28);
        ctx.strokeRect(cx - 20, v.y + 148, 40, 28);
      }
      this._drawKeycap(ctx, v.x + v.w / 2, v.y + 178, isPolarity ? 'AMBER DASH = REVERSE' : isHold ? 'THICK = HOLD-PULSE' : 'DODGE MOVING LANES', localT > 0.7);
      caption = isPolarity
        ? 'Dashed AMBER rings reverse magnetic polarity.'
        : isHold
          ? 'Thick rings mark hold-pulse beats — keep steady!'
          : 'Weave between moving blocks while tapping 1–4.';
    } else if (levelId === 6) {
      const spamDemo = step === 0;
      const temp = spamDemo ? Math.min(1, localT * 1.45) : 0.35 + 0.25 * Math.sin(t * 3);
      const overheated = spamDemo && temp >= 0.99;
      const targetIdx = Math.floor(t * 2.5) % nodeCount;
      nodes.forEach((n) => {
        this._drawDemoNode(ctx, n, {
          ringProgress: n.index === targetIdx ? (1 - ((t * 2.5) % 1)) : null,
          ringColor: overheated ? '#e85d5d' : n.index % 2 === 1 ? '#f59e0b' : '#7effd4',
          dashed: n.index % 2 === 1,
          activePulse: spamDemo && Math.floor(t * 8) % 2 === 0 && n.index === 0 ? 1 : !spamDemo && n.index === targetIdx ? 0.6 : 0,
        });
      });
      // Mini Coil Temp bar
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(v.x + 18, v.y + 150, 150, 18);
      ctx.fillStyle = overheated ? '#e85d5d' : temp > 0.7 ? '#f59e0b' : '#3ee6a8';
      ctx.fillRect(v.x + 20, v.y + 152, 146 * temp, 14);
      ctx.fillStyle = '#e8f5ef';
      ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(overheated ? 'OVERHEAT LOCKOUT!' : `COIL TEMP ${Math.round(temp * 100)}%`, v.x + 93, v.y + 159);
      // 3 moving blocks preview
      for (let i = 0; i < 3; i++) {
        const bx = v.x + 290 + i * 130 + Math.sin(t * 2 + i) * 32;
        ctx.fillStyle = '#2e3d38';
        ctx.strokeStyle = '#c89f54';
        ctx.fillRect(bx - 14, v.y + 150, 28, 22);
        ctx.strokeRect(bx - 14, v.y + 150, 28, 22);
      }
      caption = spamDemo
        ? 'Off-beat spamming hits 100% heat and locks your coil!'
        : step === 1
          ? 'On-beat pulses (±145ms) keep coil temperature safe.'
          : 'Circle smoothly to evade all 3 blocks + Shadow.';
    } else {
      // Level 7 Grand Finale
      const beatIdx = Math.floor(t * 2.2) % nodeCount;
      nodes.forEach((n) => {
        this._drawDemoNode(ctx, n, {
          ringProgress: n.index === beatIdx ? 1 - ((t * 2.2) % 1) : null,
          ringColor: n.index % 2 === 1 ? '#f59e0b' : '#7effd4',
          dashed: n.index % 2 === 1,
          thick: n.index % 3 === 2,
          locked: step === 2 && n.index <= beatIdx,
          activePulse: n.index === beatIdx ? 0.85 : 0,
        });
      });
      // Mini Beat-Assist timeline bar at bottom
      const bx = v.x + v.w / 2 - 140;
      const by = v.y + 152;
      ctx.fillStyle = 'rgba(4, 15, 11, 0.9)';
      ctx.strokeStyle = '#3ee6a8';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx, by, 280, 22);
      ctx.strokeRect(bx, by, 280, 22);
      ctx.strokeStyle = '#7effd4';
      ctx.beginPath();
      ctx.moveTo(bx + 46, by - 2);
      ctx.lineTo(bx + 46, by + 24);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const mx = bx + 46 + (((i * 0.25 - (t * 0.55) % 1) + 1) % 1) * 224;
        ctx.fillStyle = i % 2 === 1 ? '#f59e0b' : '#ffd584';
        ctx.beginPath();
        ctx.arc(mx, by + 11, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#06120e';
        ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(((beatIdx + i) % 6) + 1), mx, by + 11.5);
      }
      caption = step === 0
        ? 'Press [B] for the Beat Assist scrolling bar on ±130ms timing!'
        : step === 1
          ? 'Diagonal moving counterweights + 3.0s Shadow chase together.'
          : 'Zero extra taps keeps heat ~80% — lock all 7 beats for Victory!';
    }

    // Practice sparks & ripples
    for (const r of this.ripples) {
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.life * 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.sparks) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5 * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Caption bar inside bottom edge of viewport
    ctx.fillStyle = 'rgba(4, 12, 10, 0.88)';
    ctx.fillRect(v.x, v.y + v.h - 24, v.w, 24);
    ctx.fillStyle = '#7effd4';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, v.x + v.w / 2, v.y + v.h - 12);
  }

  render(ctx, totalLevels = 7, isResume = false) {
    if (!this.levelConfig) return;
    const cfg = this.levelConfig;
    const tut = cfg.tutorial;
    const m = this.modal;
    const v = this.view;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 10, 0.78)';
    ctx.fillRect(0, 0, this.width, this.height);

    // Outer imperial card
    ctx.fillStyle = 'rgba(9, 27, 21, 0.98)';
    ctx.strokeStyle = '#ffd584';
    ctx.lineWidth = 2.5;
    ctx.fillRect(m.x, m.y, m.w, m.h);
    ctx.strokeRect(m.x, m.y, m.w, m.h);

    ctx.strokeStyle = 'rgba(62, 230, 168, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(m.x + 6, m.y + 6, m.w - 12, m.h - 12);

    // Header
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd584';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `INTERACTIVE MOTION TUTORIAL  ·  LEVEL ${cfg.id}/${totalLevels}  ·  ±${cfg.timingWindowMs}ms WINDOW`,
      this.width / 2,
      m.y + 26
    );

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(cfg.name.toUpperCase(), this.width / 2, m.y + 46);

    ctx.fillStyle = '#7effd4';
    ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(tut.goal, this.width / 2, m.y + 67);

    // Motion video viewport
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();
    this._renderScene(ctx);
    ctx.restore();
    ctx.strokeStyle = 'rgba(200, 159, 84, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(v.x, v.y, v.w, v.h);

    // Video playback controls bar
    const c = this.controls;
    const btns = [
      { r: c.playPause, label: this.paused ? '▶ PLAY' : '⏸ PAUSE' },
      { r: c.replay, label: '↺ REPLAY' },
      { r: c.speed, label: `${this.speed}×` },
    ];
    for (const b of btns) {
      ctx.fillStyle = 'rgba(14, 42, 33, 0.95)';
      ctx.strokeStyle = 'rgba(200, 159, 84, 0.55)';
      ctx.lineWidth = 1;
      ctx.fillRect(b.r.x, b.r.y, b.r.w, b.r.h);
      ctx.strokeRect(b.r.x, b.r.y, b.r.w, b.r.h);
      ctx.fillStyle = '#e8f5ef';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.r.x + b.r.w / 2, b.r.y + b.r.h / 2 + 0.5);
    }

    // Timeline scrubber
    const sc = c.scrubber;
    const progress = this.time / LOOP_DURATION;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(sc.x, sc.y + 6, sc.w, 8);
    ctx.fillStyle = '#3ee6a8';
    ctx.fillRect(sc.x, sc.y + 6, sc.w * progress, 8);
    // Chapter tick marks
    for (let i = 1; i <= 2; i++) {
      const tx = sc.x + (i / 3) * sc.w;
      ctx.fillStyle = '#ffd584';
      ctx.fillRect(tx - 1, sc.y + 4, 2, 12);
    }
    // Playhead knob
    const kx = sc.x + sc.w * progress;
    ctx.fillStyle = '#e8f5ef';
    ctx.beginPath();
    ctx.arc(kx, sc.y + 10, 6, 0, Math.PI * 2);
    ctx.fill();

    // Time readout
    ctx.fillStyle = 'rgba(232, 245, 239, 0.78)';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(
      `${this.time.toFixed(1)}s / ${LOOP_DURATION.toFixed(1)}s`,
      v.x + v.w,
      c.playPause.y + c.playPause.h / 2 + 0.5
    );

    // 3 clickable chapter instruction rows synced with playback
    const activeStep = this.getActiveStep();
    for (const r of this.stepRects) {
      const active = r.index === activeStep;
      ctx.fillStyle = active ? 'rgba(24, 77, 59, 0.75)' : 'rgba(6, 20, 15, 0.65)';
      ctx.strokeStyle = active ? '#7effd4' : 'rgba(200, 159, 84, 0.25)';
      ctx.lineWidth = active ? 1.5 : 1;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      ctx.fillStyle = active ? '#7effd4' : '#c89f54';
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(r.index + 1), r.x + 18, r.y + r.h / 2 + 0.5);

      ctx.fillStyle = active ? '#e8f5ef' : 'rgba(232, 245, 239, 0.72)';
      ctx.font = active ? '600 12px "Segoe UI", system-ui, sans-serif' : '400 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(tut.steps[r.index], r.x + 36, r.y + r.h / 2 + 0.5);
    }

    // Pro tip
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 213, 132, 0.9)';
    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`TIP: ${tut.tip}   ·   Click any step above to jump the video.`, this.width / 2, m.y + 440);

    // Begin / Resume CTA button
    const b = this.closeBtn;
    ctx.fillStyle = '#1e664e';
    ctx.strokeStyle = '#7effd4';
    ctx.lineWidth = 2;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      isResume ? 'RESUME LEVEL  (SPACE / H)' : `BEGIN LEVEL ${cfg.id}  (SPACE)`,
      b.x + b.w / 2,
      b.y + b.h / 2
    );

    ctx.restore();
  }
}
