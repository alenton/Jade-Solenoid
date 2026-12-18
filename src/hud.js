export class HUD {
  constructor(width = 1280, height = 720) {
    this.width = width;
    this.height = height;
    this.time = 0;
  }

  update(dt) {
    this.time += dt;
  }

  _getEducationalCallout(levelConfig, solenoid, rhythm, counterweights, trailingShadow) {
    const phys = solenoid ? solenoid.getAggregatePhysics() : null;
    if (phys && phys.overheated) {
      return {
        tag: 'THERMAL SATURATION',
        text: 'Rapid off-beat pulses heat the coil (P = I²R). Pause briefly or pulse on-beat to restore flux.',
        accent: '#ff8a8a',
      };
    }

    let maxStress = 0;
    for (const cw of counterweights) {
      if (cw.stress > maxStress) maxStress = cw.stress;
    }
    if (maxStress >= 0.7) {
      return {
        tag: 'CRITICAL STRESS',
        text: 'Stone counterweight is fracturing! Chain Perfect beats to damp vibration and relieve stress.',
        accent: '#ff8a8a',
      };
    }

    if (rhythm) {
      const nextStep = rhythm.sequence.find((s) => !s.hit && !s.missed);
      if (nextStep && (nextStep.polarity < 0 || nextStep.isHold)) {
        return {
          tag: nextStep.polarity < 0 ? 'POLARITY INVERSION' : 'HOLD-PULSE',
          text:
            nextStep.polarity < 0
              ? 'Amber ring reverses coil current direction, flipping magnetic field polarity (B = μ₀·n·I).'
              : 'Thick ring marks a sustained hold-pulse to keep flux Φ latched on the tumbler.',
          accent: '#f59e0b',
        };
      }
    }

    if (trailingShadow) {
      if (!trailingShadow.active) {
        const rem = Math.max(0, trailingShadow.delaySeconds - trailingShadow.elapsed);
        return {
          tag: 'SHADOW ARMING',
          text: `A phase-delayed ink echo spawns in ${rem.toFixed(1)}s and replays your exact path from 3.0s ago.`,
          accent: '#c084fc',
        };
      }
      return {
        tag: '3.0s PHASE ECHO',
        text: 'Keep carving wide loops across the terrace — stopping invites the 3.0s Trailing Shadow.',
        accent: '#e879f9',
      };
    }

    if (levelConfig && levelConfig.solenoids && levelConfig.solenoids.length > 1) {
      return {
        tag: 'COUPLED COILS',
        text: 'Move between dual jade tablets with WASD/Arrows; the nearest solenoid couples to your pulse.',
        accent: '#ffd584',
      };
    }

    if (counterweights.length > 0) {
      return {
        tag: 'LOAD & HARMONICS',
        text: 'Missed beats spike counterweight stress. Chain Perfect strikes to relieve structural load.',
        accent: '#7effd4',
      };
    }

    return {
      tag: "SOLENOID PRINCIPLE",
      text: 'Press 1–6 or click nodes on-beat to drive current I, build flux Φ = L·I, and lock the pin tumbler.',
      accent: '#3ee6a8',
    };
  }

  render(
    ctx,
    {
      levelIndex = 0,
      totalLevels = 7,
      levelConfig = null,
      solenoid = null,
      rhythm = null,
      telemetry = null,
      counterweights = [],
      trailingShadow = null,
      feedbackText = '',
      feedbackTimer = 0,
      reliefText = '',
      reliefTimer = 0,
    } = {}
  ) {
    if (telemetry && solenoid) {
      telemetry.render(ctx, solenoid, 18, 14);
    }

    this._renderTopCenter(ctx, levelIndex, totalLevels, levelConfig, rhythm);
    this._renderScorePanel(ctx, levelConfig, rhythm);
    this._renderHazardDock(ctx, counterweights, trailingShadow);
    this._renderPrincipleCallout(
      ctx,
      this._getEducationalCallout(levelConfig, solenoid, rhythm, counterweights, trailingShadow)
    );

    if (feedbackTimer > 0 && feedbackText) {
      ctx.save();
      ctx.fillStyle =
        feedbackText === 'MISS' || feedbackText === 'SEQUENCE RESET' ? '#ff8a8a' : '#7effd4';
      ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(feedbackText, this.width / 2, 162);
      ctx.restore();
    }

    if (reliefTimer > 0 && reliefText) {
      ctx.save();
      ctx.fillStyle = '#ffd584';
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(reliefText, this.width / 2, 186);
      ctx.restore();
    }
  }

  _renderTopCenter(ctx, levelIndex, totalLevels, levelConfig, rhythm) {
    const w = 440;
    const h = 64;
    const x = (this.width - w) / 2;
    const y = 14;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 18, 14, 0.86)';
    ctx.strokeStyle = 'rgba(200, 159, 84, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    const name = levelConfig ? levelConfig.name.toUpperCase() : 'TERRACE';
    const sub = levelConfig ? levelConfig.subtitle : '';
    const windowMs = levelConfig ? levelConfig.timingWindowMs : 250;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`LEVEL ${levelIndex + 1}/${totalLevels}  ·  ${name}`, this.width / 2, y + 8);

    ctx.fillStyle = 'rgba(200, 159, 84, 0.9)';
    ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${sub}  ·  Window ±${windowMs}ms`, this.width / 2, y + 25);

    // Pin-lock progress bar
    const totalPins = rhythm ? rhythm.sequence.length : 0;
    const lockedPins = rhythm ? rhythm.sequence.filter((s) => s.hit).length : 0;
    const ratio = totalPins > 0 ? lockedPins / totalPins : 0;

    const barX = x + 16;
    const barW = w - 118;
    const barY = y + 46;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(barX, barY, barW, 8);
    ctx.fillStyle = '#3ee6a8';
    ctx.fillRect(barX, barY, barW * ratio, 8);
    ctx.strokeStyle = 'rgba(62, 230, 168, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, 8);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7effd4';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`PINS ${lockedPins}/${totalPins}`, x + w - 14, barY + 4);
    ctx.restore();
  }

  _renderScorePanel(ctx, levelConfig, rhythm) {
    const panelW = 220;
    const panelH = 82;
    const panelX = this.width - panelW - 18;
    const panelY = 14;
    const score = rhythm ? rhythm.score : 0;
    const combo = rhythm ? rhythm.combo : 0;
    const streak = rhythm ? rhythm.perfectStreak : 0;
    const mult = rhythm ? rhythm.getMultiplier() : 1.0;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 18, 14, 0.86)';
    ctx.strokeStyle = streak >= 2 ? '#7effd4' : 'rgba(200, 159, 84, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#c89f54';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SCORE & COMBO', panelX + 12, panelY + 8);

    ctx.fillStyle = '#e8f5ef';
    ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(score), panelX + 12, panelY + 25);

    ctx.textAlign = 'right';
    ctx.fillStyle = combo > 0 ? '#3ee6a8' : 'rgba(232, 245, 239, 0.55)';
    ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${mult.toFixed(1)}x`, panelX + panelW - 12, panelY + 27);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(232, 245, 239, 0.74)';
    ctx.font = '500 10px "Segoe UI", system-ui, sans-serif';
    const windowMs = levelConfig ? levelConfig.timingWindowMs : 250;
    ctx.fillText(`COMBO ${combo}  |  ±${windowMs}ms`, panelX + 12, panelY + 52);

    if (streak >= 2) {
      ctx.fillStyle = '#7effd4';
      ctx.fillText(`PERFECT CHAIN: ${streak}`, panelX + 12, panelY + 66);
    } else {
      ctx.fillStyle = 'rgba(200, 159, 84, 0.65)';
      ctx.fillText('R: Restart  |  1–6 / Click: Pulse', panelX + 12, panelY + 66);
    }
    ctx.restore();
  }

  _renderHazardDock(ctx, counterweights, trailingShadow) {
    const x = 18;
    const y = this.height - 78;
    const w = 390;
    const h = 64;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 18, 14, 0.86)';
    ctx.strokeStyle = 'rgba(200, 159, 84, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // Counterweight crack meter (left half)
    const cwCount = counterweights.length;
    let maxStress = 0;
    for (const cw of counterweights) {
      if (cw.stress > maxStress) maxStress = cw.stress;
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#c89f54';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`COUNTERWEIGHT CRACK (${cwCount})`, x + 12, y + 10);

    const barX = x + 12;
    const barY = y + 28;
    const barW = 176;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(barX, barY, barW, 10);
    if (cwCount > 0) {
      ctx.fillStyle = maxStress >= 0.75 ? '#e85d5d' : maxStress >= 0.45 ? '#f59e0b' : '#3ee6a8';
      ctx.fillRect(barX, barY, barW * Math.min(1, maxStress), 10);
    }

    ctx.fillStyle = cwCount === 0 ? 'rgba(232, 245, 239, 0.55)' : maxStress >= 0.75 ? '#ff8a8a' : '#e8f5ef';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      cwCount === 0 ? 'NONE — STABLE' : `PEAK STRESS ${Math.round(maxStress * 100)}%`,
      barX,
      y + 44
    );

    // Divider
    ctx.strokeStyle = 'rgba(200, 159, 84, 0.25)';
    ctx.beginPath();
    ctx.moveTo(x + 206, y + 10);
    ctx.lineTo(x + 206, y + h - 10);
    ctx.stroke();

    // Shadow timer (right half)
    const sx = x + 220;
    ctx.fillStyle = '#c89f54';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('TRAILING SHADOW (3.0s)', sx, y + 10);

    const sBarY = y + 28;
    const sBarW = 154;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(sx, sBarY, sBarW, 10);

    if (!trailingShadow) {
      ctx.fillStyle = 'rgba(232, 245, 239, 0.55)';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('DORMANT (L4+)', sx, y + 44);
    } else if (!trailingShadow.active) {
      const progress = Math.max(0, Math.min(1, trailingShadow.elapsed / trailingShadow.delaySeconds));
      const remaining = Math.max(0, trailingShadow.delaySeconds - trailingShadow.elapsed);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(sx, sBarY, sBarW * progress, 10);
      ctx.fillStyle = '#e879f9';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`ARMING ${remaining.toFixed(1)}s`, sx, y + 44);
    } else {
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 6);
      ctx.fillStyle = `rgba(232, 121, 249, ${pulse})`;
      ctx.fillRect(sx, sBarY, sBarW, 10);
      ctx.fillStyle = '#f0abfc';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('ACTIVE · RETRACING PATH', sx, y + 44);
    }
    ctx.restore();
  }

  _renderPrincipleCallout(ctx, callout) {
    const x = 424;
    const y = this.height - 78;
    const w = this.width - x - 18;
    const h = 64;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 18, 14, 0.86)';
    ctx.strokeStyle = callout.accent;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = callout.accent;
    ctx.fillRect(x, y, 4, h);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = callout.accent;
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(callout.tag, x + 14, y + 11);

    ctx.fillStyle = 'rgba(232, 245, 239, 0.88)';
    ctx.font = '400 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(callout.text, x + 14, y + 30);
    ctx.restore();
  }
}
