import { JadeSolenoid } from './solenoid.js';
import { LEVELS } from './levels.js';

function hitRect(mx, my, r) {
  return mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h;
}

export class ScreenUI {
  constructor(width = 1280, height = 720) {
    this.width = width;
    this.height = height;
    this.time = 0;

    // Interactive preview solenoid on the main menu
    this.previewSolenoid = new JadeSolenoid({
      id: -1,
      x: width / 2,
      y: 325,
      nodeCount: 3,
      heatPerPulse: 0.12,
      coolRate: 0.3,
    });

    this.selectedLevel = 0;
    this.hoveredLevel = -1;
    this.hoveredButton = null;

    this.levelRects = [];
    const cardW = 92;
    const cardH = 66;
    const gap = 12;
    const totalW = LEVELS.length * cardW + (LEVELS.length - 1) * gap;
    const startX = (width - totalW) / 2;
    const cardY = 474;
    for (let i = 0; i < LEVELS.length; i++) {
      this.levelRects.push({
        x: startX + i * (cardW + gap),
        y: cardY,
        w: cardW,
        h: cardH,
        index: i,
      });
    }

    this.playBtnRect = { x: width / 2 - 125, y: 568, w: 250, h: 48 };
    this.muteBtnRect = { x: width - 118, y: 16, w: 100, h: 30 };
    this.assistBtnRect = { x: 18, y: 16, w: 138, h: 30 };
    this.glyphBtnRect = { x: 166, y: 16, w: 148, h: 30 };
    this.playingMuteRect = { x: width - 238, y: 102, w: 54, h: 24 };
    this.playingMenuRect = { x: width - 178, y: 102, w: 72, h: 24 };
    this.playingRestartRect = { x: width - 100, y: 102, w: 82, h: 24 };
    this.playingHelpRect = { x: width - 238, y: 131, w: 220, h: 22 };
    this.tutorialCloseRect = { x: width / 2 - 140, y: 492, w: 280, h: 46 };

    // Modal button layouts (reused for hit-testing & rendering)
    this.modalButtons = {
      primary: { x: width / 2 - 190, y: 454, w: 180, h: 46 },
      secondary: { x: width / 2 + 10, y: 454, w: 180, h: 46 },
      menu: { x: width / 2 - 90, y: 512, w: 180, h: 34 },
    };
  }

  update(dt, input, state) {
    this.time += dt;
    if (state === 'MENU') {
      this.previewSolenoid.update(dt);
      this.hoveredLevel = -1;
      for (const rect of this.levelRects) {
        if (hitRect(input.mouse.x, input.mouse.y, rect)) {
          this.hoveredLevel = rect.index;
          break;
        }
      }
      this.hoveredButton = hitRect(input.mouse.x, input.mouse.y, this.playBtnRect) ? 'play' : null;
    } else {
      this.hoveredLevel = -1;
      this.hoveredButton = null;
      if (hitRect(input.mouse.x, input.mouse.y, this.modalButtons.primary)) {
        this.hoveredButton = 'primary';
      } else if (hitRect(input.mouse.x, input.mouse.y, this.modalButtons.secondary)) {
        this.hoveredButton = 'secondary';
      } else if (hitRect(input.mouse.x, input.mouse.y, this.modalButtons.menu)) {
        this.hoveredButton = 'menu';
      }
    }
  }

  hitMuteToggle(mx, my) {
    return hitRect(mx, my, this.muteBtnRect);
  }

  hitOptionToggle(mx, my) {
    if (hitRect(mx, my, this.assistBtnRect)) return 'beatAssist';
    if (hitRect(mx, my, this.glyphBtnRect)) return 'colorblindMode';
    return null;
  }

  hitPlayingControls(mx, my) {
    if (hitRect(mx, my, this.playingMuteRect)) return 'mute';
    if (hitRect(mx, my, this.playingRestartRect)) return 'restart';
    if (hitRect(mx, my, this.playingMenuRect)) return 'menu';
    if (hitRect(mx, my, this.playingHelpRect)) return 'help';
    return null;
  }

  hitTutorialClose(mx, my) {
    return hitRect(mx, my, this.tutorialCloseRect);
  }

  handleMenuInput(input, audio, particles, storage = null) {
    const canPick = (idx) => !storage || storage.isLevelUnlocked(idx);

    // Keyboard level navigation (skips locked levels or clamps to unlocked)
    if (input.wasKeyPressed('ArrowLeft') || input.wasKeyPressed('KeyA')) {
      let next = this.selectedLevel;
      for (let i = 1; i <= LEVELS.length; i++) {
        const cand = (this.selectedLevel + LEVELS.length - i) % LEVELS.length;
        if (canPick(cand)) { next = cand; break; }
      }
      if (next !== this.selectedLevel) {
        this.selectedLevel = next;
        if (audio) audio.playMetronomeTick(false);
      }
    } else if (input.wasKeyPressed('ArrowRight') || input.wasKeyPressed('KeyD')) {
      let next = this.selectedLevel;
      for (let i = 1; i <= LEVELS.length; i++) {
        const cand = (this.selectedLevel + i) % LEVELS.length;
        if (canPick(cand)) { next = cand; break; }
      }
      if (next !== this.selectedLevel) {
        this.selectedLevel = next;
        if (audio) audio.playMetronomeTick(true);
      }
    }

    // Pulse preview solenoid via 1–3 keys
    const pressedNode = input.getPressedNodeIndex();
    if (pressedNode >= 0 && pressedNode < this.previewSolenoid.nodeCount) {
      if (this.previewSolenoid.pulseNode(pressedNode, audio)) {
        const node = this.previewSolenoid.nodes[pressedNode];
        if (audio) audio.playJadeChime(pressedNode, 'Perfect');
        if (particles && node) {
          particles.spawnSparks(node.x, node.y, 12, '#7effd4');
          particles.spawnRipple(node.x, node.y, '#3ee6a8', 68);
        }
      }
    }

    if (input.mouse.justPressed) {
      const mx = input.mouse.x;
      const my = input.mouse.y;

      // Preview solenoid click interaction
      const hitNode = this.previewSolenoid.hitTestNode(mx, my);
      if (hitNode !== -1) {
        if (this.previewSolenoid.pulseNode(hitNode, audio)) {
          const node = this.previewSolenoid.nodes[hitNode];
          if (audio) audio.playJadeChime(hitNode, 'Perfect');
          if (particles && node) {
            particles.spawnSparks(node.x, node.y, 12, '#7effd4');
            particles.spawnRipple(node.x, node.y, '#3ee6a8', 68);
          }
        }
        return null;
      }

      // Level card selection (only unlocked levels are selectable; clicking selected launches it)
      for (const rect of this.levelRects) {
        if (hitRect(mx, my, rect)) {
          if (!canPick(rect.index)) {
            if (audio) audio.playJadeChime(0, 'Miss');
            return null;
          }
          if (this.selectedLevel === rect.index) {
            return { action: 'start', levelIndex: rect.index };
          }
          this.selectedLevel = rect.index;
          if (audio) audio.playMetronomeTick(true);
          return null;
        }
      }

      if (hitRect(mx, my, this.playBtnRect) && canPick(this.selectedLevel)) {
        return { action: 'start', levelIndex: this.selectedLevel };
      }
    }

    if ((input.wasKeyPressed('Space') || input.wasKeyPressed('Enter')) && canPick(this.selectedLevel)) {
      return { action: 'start', levelIndex: this.selectedLevel };
    }

    return null;
  }

  handleModalInput(input, state, stateTime) {
    // R is always zero-latency instant restart
    if (input.wasKeyPressed('KeyR')) {
      return { action: 'restart' };
    }
    if (input.wasKeyPressed('KeyM') || input.wasKeyPressed('Escape')) {
      return { action: 'menu' };
    }

    // Brief input guard prevents frame-accurate carryover clicks from skipping breakdown modal
    if (stateTime < 0.25) return null;

    if (input.wasKeyPressed('Space') || input.wasKeyPressed('Enter')) {
      if (state === 'LEVEL_COMPLETE') return { action: 'next' };
      if (state === 'GAME_OVER') return { action: 'restart' };
      if (state === 'VICTORY') return { action: 'playAgain' };
    }

    if (input.mouse.justPressed) {
      const mx = input.mouse.x;
      const my = input.mouse.y;
      if (hitRect(mx, my, this.modalButtons.primary)) {
        if (state === 'LEVEL_COMPLETE') return { action: 'next' };
        if (state === 'GAME_OVER') return { action: 'restart' };
        if (state === 'VICTORY') return { action: 'playAgain' };
      }
      if (hitRect(mx, my, this.modalButtons.secondary)) {
        if (state === 'VICTORY') return { action: 'menu' };
        return { action: 'restart' };
      }
      if (state !== 'VICTORY' && hitRect(mx, my, this.modalButtons.menu)) {
        return { action: 'menu' };
      }
    }

    return null;
  }

  renderMuteButton(ctx, muted) {
    const r = this.muteBtnRect;
    ctx.save();
    ctx.fillStyle = 'rgba(6, 18, 14, 0.84)';
    ctx.strokeStyle = muted ? 'rgba(232, 93, 93, 0.65)' : 'rgba(200, 159, 84, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    ctx.fillStyle = muted ? '#ff8a8a' : '#7effd4';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(muted ? 'SFX: OFF' : 'SFX: ON', r.x + r.w / 2, r.y + r.h / 2);
    ctx.restore();
  }

  renderPlayingControls(ctx, muted = false) {
    const items = [
      {
        rect: this.playingMuteRect,
        label: muted ? 'MUTE' : 'SFX',
        border: muted ? 'rgba(232, 93, 93, 0.65)' : 'rgba(200, 159, 84, 0.55)',
        color: muted ? '#ff8a8a' : '#ffd584',
      },
      { rect: this.playingMenuRect, label: 'MENU (M)', border: 'rgba(200, 159, 84, 0.55)', color: '#e8f5ef' },
      { rect: this.playingRestartRect, label: 'RETRY (R)', border: 'rgba(62, 230, 168, 0.55)', color: '#7effd4' },
      { rect: this.playingHelpRect, label: '? HOW TO PLAY THIS LEVEL (H)', border: 'rgba(255, 213, 132, 0.55)', color: '#ffd584' },
    ];
    ctx.save();
    for (const it of items) {
      ctx.fillStyle = 'rgba(6, 18, 14, 0.84)';
      ctx.strokeStyle = it.border;
      ctx.lineWidth = 1.25;
      ctx.fillRect(it.rect.x, it.rect.y, it.rect.w, it.rect.h);
      ctx.strokeRect(it.rect.x, it.rect.y, it.rect.w, it.rect.h);
      ctx.fillStyle = it.color;
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.label, it.rect.x + it.rect.w / 2, it.rect.y + it.rect.h / 2);
    }
    ctx.restore();
  }

  renderOptionButtons(ctx, options = {}) {
    const assistOn = Boolean(options.beatAssist);
    const cbOn = Boolean(options.colorblindMode);
    const chips = [
      { rect: this.assistBtnRect, label: assistOn ? 'BEAT ASSIST: ON (B)' : 'BEAT ASSIST: OFF (B)', active: assistOn },
      { rect: this.glyphBtnRect, label: cbOn ? 'CB GLYPHS: ON (C)' : 'CB GLYPHS: OFF (C)', active: cbOn },
    ];
    ctx.save();
    for (const c of chips) {
      ctx.fillStyle = c.active ? 'rgba(24, 77, 59, 0.92)' : 'rgba(6, 18, 14, 0.84)';
      ctx.strokeStyle = c.active ? '#7effd4' : 'rgba(200, 159, 84, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(c.rect.x, c.rect.y, c.rect.w, c.rect.h);
      ctx.strokeRect(c.rect.x, c.rect.y, c.rect.w, c.rect.h);

      ctx.fillStyle = c.active ? '#7effd4' : 'rgba(232, 245, 239, 0.78)';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.label, c.rect.x + c.rect.w / 2, c.rect.y + c.rect.h / 2);
    }
    ctx.restore();
  }

  renderTutorialOverlay(ctx, levelConfig, totalLevels = 7, isResume = false) {
    if (!levelConfig || !levelConfig.tutorial) return;
    const tut = levelConfig.tutorial;
    const mw = 640;
    const mh = 420;
    const mx = (this.width - mw) / 2;
    const my = 152;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 10, 0.72)';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.fillStyle = 'rgba(9, 27, 21, 0.97)';
    ctx.strokeStyle = '#ffd584';
    ctx.lineWidth = 2.5;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeRect(mx, my, mw, mh);

    ctx.strokeStyle = 'rgba(62, 230, 168, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 7, my + 7, mw - 14, mh - 14);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#ffd584';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `HOW TO PLAY  ·  LEVEL ${levelConfig.id}/${totalLevels}  ·  ±${levelConfig.timingWindowMs}ms WINDOW`,
      this.width / 2,
      my + 34
    );

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(levelConfig.name.toUpperCase(), this.width / 2, my + 68);

    // Goal box
    ctx.fillStyle = 'rgba(24, 77, 59, 0.55)';
    ctx.strokeStyle = 'rgba(62, 230, 168, 0.45)';
    ctx.lineWidth = 1;
    ctx.fillRect(mx + 34, my + 98, mw - 68, 44);
    ctx.strokeRect(mx + 34, my + 98, mw - 68, 44);

    ctx.fillStyle = '#7effd4';
    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`GOAL: ${tut.goal}`, this.width / 2, my + 120);

    // 3 numbered steps
    ctx.textAlign = 'left';
    for (let i = 0; i < tut.steps.length; i++) {
      const sy = my + 178 + i * 44;
      ctx.fillStyle = '#1b5743';
      ctx.strokeStyle = '#c89f54';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx + 56, sy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd584';
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), mx + 56, sy + 0.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e8f5ef';
      ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(tut.steps[i], mx + 82, sy + 0.5);
    }

    // Pro tip line
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 213, 132, 0.9)';
    ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`TIP: ${tut.tip}`, this.width / 2, my + 314);

    // Action button
    const b = this.tutorialCloseRect;
    ctx.fillStyle = '#1e664e';
    ctx.strokeStyle = '#7effd4';
    ctx.lineWidth = 2;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      isResume ? 'RESUME  (SPACE / H)' : `BEGIN LEVEL ${levelConfig.id}  (SPACE)`,
      b.x + b.w / 2,
      b.y + b.h / 2
    );

    ctx.fillStyle = 'rgba(232, 245, 239, 0.58)';
    ctx.font = '400 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Paused while reading  ·  Press H anytime to reopen this guide', this.width / 2, my + 403);
    ctx.restore();
  }

  renderMenu(ctx, clearedLevels, muted, storage = null, options = {}) {
    // Soft scrim over terrace for crisp typography
    ctx.save();
    ctx.fillStyle = 'rgba(4, 14, 11, 0.52)';
    ctx.fillRect(0, 0, this.width, this.height);

    // Title header
    const glow = 0.5 + 0.5 * Math.sin(this.time * 2.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#c89f54';
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('G0892  ·  IMPERIAL TERRACE RHYTHM-PUZZLE', this.width / 2, 134);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 54px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('JADE SOLENOID', this.width / 2, 184);

    ctx.fillStyle = `rgba(62, 230, 168, ${0.65 + glow * 0.25})`;
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Click the copper-inlaid nodes below (or press 1–3) to test the solenoid', this.width / 2, 232);

    // Interactive Solenoid Preview
    this.previewSolenoid.render(ctx, { colorblindMode: options.colorblindMode });

    // Previewed level descriptor
    const previewIdx = this.hoveredLevel >= 0 ? this.hoveredLevel : this.selectedLevel;
    const cfg = LEVELS[previewIdx] || LEVELS[0];
    const previewUnlocked = !storage || storage.isLevelUnlocked(previewIdx);
    const bestScore = storage ? storage.getBestScore(previewIdx) : 0;
    const bestAcc = storage ? storage.getBestAccuracy(previewIdx) : 0;
    ctx.fillStyle = previewUnlocked ? '#ffd584' : 'rgba(232, 245, 239, 0.55)';
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      `LEVEL ${cfg.id}  ·  ${cfg.name.toUpperCase()}${previewUnlocked ? '' : '  [LOCKED]'}`,
      this.width / 2,
      422
    );

    const tags = [
      `${cfg.solenoids.length > 1 ? `${cfg.solenoids.length}× ` : ''}${cfg.solenoids[0].nodeCount}-Node`,
      `${cfg.sequenceLength}-Beat`,
      `±${cfg.timingWindowMs}ms`,
    ];
    if (cfg.counterweights.length > 0) tags.push(`${cfg.counterweights.length} Counterweight${cfg.counterweights.length > 1 ? 's' : ''}`);
    if (cfg.shadowEnabled) tags.push('3.0s Shadow');
    if (cfg.allowPolarity) tags.push('Polarity');
    if (bestScore > 0) tags.push(`BEST ${bestScore} (${bestAcc}%)`);

    ctx.fillStyle = previewUnlocked ? 'rgba(232, 245, 239, 0.78)' : 'rgba(255, 160, 160, 0.8)';
    ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      previewUnlocked
        ? `${cfg.subtitle}  —  ${tags.join('  ·  ')}`
        : `Clear Level ${previewIdx} to unlock this terrace`,
      this.width / 2,
      446
    );

    // 7-Level Selector cards
    for (const rect of this.levelRects) {
      const lvl = LEVELS[rect.index];
      const unlocked = !storage || storage.isLevelUnlocked(rect.index);
      const selected = rect.index === this.selectedLevel;
      const hovered = rect.index === this.hoveredLevel;
      const cleared = clearedLevels && clearedLevels.has(rect.index);

      ctx.fillStyle = !unlocked
        ? 'rgba(8, 14, 12, 0.65)'
        : selected
          ? '#184d3b'
          : hovered
            ? '#12392c'
            : 'rgba(6, 20, 15, 0.9)';
      ctx.strokeStyle = !unlocked
        ? 'rgba(140, 160, 150, 0.25)'
        : selected
          ? '#7effd4'
          : cleared
            ? '#3ee6a8'
            : hovered
              ? '#ffd584'
              : 'rgba(200, 159, 84, 0.45)';
      ctx.lineWidth = selected ? 2.5 : 1.5;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

      ctx.fillStyle = !unlocked ? 'rgba(180, 195, 190, 0.4)' : selected ? '#7effd4' : '#e8f5ef';
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(unlocked ? `${lvl.id}` : '🔒', rect.x + rect.w / 2, rect.y + 22);

      ctx.fillStyle = unlocked ? 'rgba(200, 159, 84, 0.9)' : 'rgba(160, 175, 170, 0.4)';
      ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`${lvl.solenoids[0].nodeCount}N · ±${lvl.timingWindowMs}`, rect.x + rect.w / 2, rect.y + 42);

      // Micro hazard dots: gold = counterweight, violet = 3.0s shadow, green = cleared
      const dots = [];
      if (lvl.counterweights.length > 0) dots.push('#f59e0b');
      if (lvl.shadowEnabled) dots.push('#c084fc');
      if (cleared) dots.push('#3ee6a8');
      const dotGap = 10;
      const dotStart = rect.x + rect.w / 2 - ((dots.length - 1) * dotGap) / 2;
      for (let d = 0; d < dots.length; d++) {
        ctx.fillStyle = unlocked ? dots[d] : 'rgba(140, 155, 150, 0.25)';
        ctx.beginPath();
        ctx.arc(dotStart + d * dotGap, rect.y + 55, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Play Button
    const pb = this.playBtnRect;
    const hoverPlay = this.hoveredButton === 'play';
    ctx.fillStyle = hoverPlay ? '#26755a' : '#1b5743';
    ctx.strokeStyle = hoverPlay ? '#7effd4' : '#c89f54';
    ctx.lineWidth = 2;
    ctx.fillRect(pb.x, pb.y, pb.w, pb.h);
    ctx.strokeRect(pb.x, pb.y, pb.w, pb.h);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`ENTER LEVEL ${this.selectedLevel + 1}`, pb.x + pb.w / 2, pb.y + pb.h / 2);

    // Compact legend
    ctx.fillStyle = 'rgba(232, 245, 239, 0.56)';
    ctx.font = '400 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('WASD/Arrows: Move  ·  Shift: Dash  ·  1–6/Click: Pulse  ·  B: Beat Assist  ·  C: CB Glyphs  ·  R: Restart', this.width / 2, 650);
    ctx.restore();

    this.renderOptionButtons(ctx, options);
    this.renderMuteButton(ctx, muted);
  }

  renderModal(ctx, state, stats, totalLevels, muted, options = {}) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 10, 0.72)';
    ctx.fillRect(0, 0, this.width, this.height);

    const mw = 540;
    const mh = 398;
    const mx = (this.width - mw) / 2;
    const my = 166;

    const isWin = state === 'LEVEL_COMPLETE' || state === 'VICTORY';
    const accent = state === 'VICTORY' ? '#ffd584' : isWin ? '#3ee6a8' : '#e85d5d';

    ctx.fillStyle = 'rgba(9, 27, 21, 0.96)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeRect(mx, my, mw, mh);

    ctx.strokeStyle = 'rgba(200, 159, 84, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 6, my + 6, mw - 12, mh - 12);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let kicker = '';
    let title = '';
    let sub = '';
    if (state === 'LEVEL_COMPLETE') {
      kicker = `STAGE ${stats.levelId}/${totalLevels} COMPLETE`;
      title = stats.levelName.toUpperCase();
      sub = 'All pin-locks engaged · Terrace gate unlocked';
    } else if (state === 'GAME_OVER') {
      kicker = `STAGE ${stats.levelId}/${totalLevels} FAILED`;
      title = 'MECHANISM OVERWHELMED';
      sub = stats.failReason || 'Structural failure on the terrace';
    } else {
      kicker = 'GRAND FINALE CONQUERED';
      title = 'IMPERIAL VICTORY';
      const rank =
        stats.campaignPerfects >= 18
          ? 'IMPERIAL MASTER'
          : stats.campaignPerfects >= 10
            ? 'JADE ARTISAN'
            : 'COIL INITIATE';
      sub = `All 7 Jade Solenoids harmonized  ·  Rank: ${rank}`;
    }

    ctx.fillStyle = accent;
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(kicker, this.width / 2, my + 40);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(title, this.width / 2, my + 76);

    ctx.fillStyle = state === 'GAME_OVER' ? '#ff9b9b' : 'rgba(232, 245, 239, 0.78)';
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(sub, this.width / 2, my + 108);

    if (stats.isNewBestScore && state !== 'GAME_OVER') {
      ctx.fillStyle = '#ffd584';
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('★ NEW HIGH SCORE SAVED', this.width / 2, my + 127);
    }

    // Stats Grid (2x2)
    const cells = state === 'VICTORY'
      ? [
          ['CAMPAIGN SCORE', String(stats.campaignScore)],
          ['LEVELS CLEARED', `${stats.levelsCleared}/${totalLevels}`],
          ['TOTAL PERFECTS', String(stats.campaignPerfects)],
          ['TOTAL TIME', `${stats.campaignTime.toFixed(1)}s`],
        ]
      : [
          ['STAGE SCORE', String(stats.score)],
          ['BEST COMBO', `${stats.bestCombo}x`],
          ['ACCURACY', `${stats.accuracy}% (${stats.perfects}P / ${stats.goods}G)`],
          [
            state === 'GAME_OVER' ? 'PINS LOCKED' : 'CLEAR TIME',
            state === 'GAME_OVER' ? `${stats.pinsLocked}/${stats.totalPins}` : `${stats.stageTime.toFixed(1)}s`,
          ],
        ];

    const gridX = mx + 44;
    const gridY = my + 142;
    const cellW = 216;
    const cellH = 58;
    const cellGapX = 20;
    const cellGapY = 14;

    for (let i = 0; i < cells.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = gridX + col * (cellW + cellGapX);
      const cy = gridY + row * (cellH + cellGapY);

      ctx.fillStyle = 'rgba(4, 15, 11, 0.75)';
      ctx.strokeStyle = 'rgba(200, 159, 84, 0.35)';
      ctx.lineWidth = 1;
      ctx.fillRect(cx, cy, cellW, cellH);
      ctx.strokeRect(cx, cy, cellW, cellH);

      ctx.fillStyle = '#c89f54';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(cells[i][0], cx + cellW / 2, cy + 18);

      ctx.fillStyle = '#e8f5ef';
      ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(cells[i][1], cx + cellW / 2, cy + 40);
    }

    // Action Buttons
    const primaryLabel =
      state === 'LEVEL_COMPLETE'
        ? stats.levelId < totalLevels
          ? `NEXT LEVEL (${stats.levelId + 1})`
          : 'CLAIM VICTORY'
        : state === 'GAME_OVER'
          ? 'RETRY (R)'
          : 'PLAY AGAIN';

    const secondaryLabel = state === 'VICTORY' ? 'LEVEL SELECT' : 'RETRY (R)';

    this._drawModalButton(ctx, this.modalButtons.primary, primaryLabel, accent, true, this.hoveredButton === 'primary');
    this._drawModalButton(ctx, this.modalButtons.secondary, secondaryLabel, '#c89f54', false, this.hoveredButton === 'secondary');

    if (state !== 'VICTORY') {
      this._drawModalButton(ctx, this.modalButtons.menu, 'LEVEL SELECT (M)', 'rgba(200, 159, 84, 0.6)', false, this.hoveredButton === 'menu');
    }

    ctx.restore();
    this.renderOptionButtons(ctx, options);
    this.renderMuteButton(ctx, muted);
  }

  _drawModalButton(ctx, r, label, borderColor, primary, hovered) {
    ctx.fillStyle = primary
      ? hovered
        ? '#26755a'
        : '#1b5743'
      : hovered
        ? 'rgba(28, 56, 46, 0.95)'
        : 'rgba(10, 26, 20, 0.9)';
    ctx.strokeStyle = hovered ? '#e8f5ef' : borderColor;
    ctx.lineWidth = primary ? 2 : 1.5;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = primary ? '700 13px "Segoe UI", system-ui, sans-serif' : '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2);
  }
}
