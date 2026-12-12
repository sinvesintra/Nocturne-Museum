import { ProceduralVideoPreset } from '../types/museum';
import { hexToRgba } from '../utils/theme';

/**
 * Draws a rich procedural looping generative artwork frame onto any 2D canvas.
 * Shared between 3D gallery monitor Video/CanvasTextures and the InspectionModal player.
 */
export function drawProceduralVideoFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: ProceduralVideoPreset,
  elapsed: number,
  accentColor = '#2D4BFF',
  secondaryColor = '#A8C9B8'
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;

  if (preset === 'nocturne-scanlines') {
    // Analog cathode transit telemetry & glowing oscilloscope waves
    ctx.fillStyle = '#07080D';
    ctx.fillRect(0, 0, w, h);

    // Subtle CRT grid
    ctx.strokeStyle = hexToRgba(accentColor, 0.14);
    ctx.lineWidth = 1;
    const step = Math.round(w / 12);
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Layered oscilloscope waveforms
    for (let wave = 0; wave < 3; wave++) {
      ctx.beginPath();
      ctx.strokeStyle =
        wave === 0
          ? hexToRgba(secondaryColor, 0.92)
          : wave === 1
          ? hexToRgba(accentColor, 0.72)
          : hexToRgba(accentColor, 0.35);
      ctx.lineWidth = wave === 0 ? 2.5 : 1.5;

      for (let x = 0; x <= w; x += 6) {
        const nx = x / w;
        const env = Math.sin(nx * Math.PI);
        const y =
          cy +
          Math.sin(nx * (9 + wave * 3) + elapsed * (1.8 + wave * 0.45)) *
            (h * 0.24 * env) +
          Math.cos(nx * 19 - elapsed * 2.6 + wave) * (h * 0.06 * env);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Traveling transit pulse bar
    const sweepX = ((elapsed * 0.28) % 1) * w;
    const sweepGrad = ctx.createLinearGradient(sweepX - 50, 0, sweepX + 12, 0);
    sweepGrad.addColorStop(0, 'rgba(0,0,0,0)');
    sweepGrad.addColorStop(1, hexToRgba(secondaryColor, 0.22));
    ctx.fillStyle = sweepGrad;
    ctx.fillRect(sweepX - 50, 0, 62, h);

    // Subtle horizontal scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1.5);
    }
    return;
  }

  if (preset === 'botanical-waves') {
    // Bioluminescent tidal spores & layered botanical ellipses
    ctx.fillStyle = '#04120F';
    ctx.fillRect(0, 0, w, h);

    const bgGrad = ctx.createRadialGradient(
      cx + Math.sin(elapsed * 0.5) * w * 0.1,
      cy,
      10,
      cx,
      cy,
      w * 0.65
    );
    bgGrad.addColorStop(0, hexToRgba(accentColor, 0.26));
    bgGrad.addColorStop(0.55, hexToRgba(secondaryColor, 0.08));
    bgGrad.addColorStop(1, 'rgba(2, 8, 6, 0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Flowing organic filaments
    for (let i = 0; i < 8; i++) {
      const phase = elapsed * 0.65 + i * 0.78;
      ctx.strokeStyle =
        i % 2 === 0 ? hexToRgba(accentColor, 0.42) : hexToRgba(secondaryColor, 0.28);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(
        cx + Math.sin(phase * 0.7) * w * 0.05,
        cy + Math.cos(phase * 0.5) * h * 0.05,
        w * (0.14 + i * 0.042 + Math.sin(phase) * 0.015),
        h * (0.18 + i * 0.036 + Math.cos(phase) * 0.018),
        phase * 0.18,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    // Drifting luminous spore particles
    for (let p = 0; p < 22; p++) {
      const px =
        cx + Math.sin(elapsed * (0.35 + (p % 5) * 0.08) + p * 1.9) * w * 0.42;
      const py =
        cy + Math.cos(elapsed * (0.28 + (p % 4) * 0.09) + p * 2.3) * h * 0.38;
      const r = 1.5 + (p % 3) * 1.1;
      ctx.fillStyle =
        p % 3 === 0 ? hexToRgba(secondaryColor, 0.78) : hexToRgba(accentColor, 0.68);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // Default: 'cobalt-pulse' — Klein ultramarine vesica portal & radial interference
  ctx.fillStyle = '#02062B';
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.55);
  glow.addColorStop(0, hexToRgba(accentColor, 0.45));
  glow.addColorStop(0.45, 'rgba(6, 18, 120, 0.35)');
  glow.addColorStop(1, 'rgba(2, 4, 24, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Intersecting vesica piscis rings pulsing cleanly
  const offset = w * (0.11 + Math.sin(elapsed * 0.85) * 0.025);
  const ringR = Math.min(w, h) * 0.34;
  ctx.lineWidth = 1.8;

  for (let i = 0; i < 6; i++) {
    const r = ringR - i * (ringR * 0.11);
    const alpha = 0.65 - i * 0.08;
    ctx.strokeStyle = i % 2 === 0 ? hexToRgba(accentColor, alpha) : hexToRgba(secondaryColor, alpha * 0.8);

    ctx.beginPath();
    ctx.arc(cx - offset, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx + offset, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Central vertical filament shimmer
  ctx.strokeStyle = hexToRgba(secondaryColor, 0.75);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let y = h * 0.14; y <= h * 0.86; y += 6) {
    const t = (y - h * 0.14) / (h * 0.72);
    const taper = Math.sin(t * Math.PI);
    const x =
      cx +
      Math.sin(y * 0.055 + elapsed * 2.2) * 10 * taper +
      Math.cos(y * 0.11 - elapsed * 1.5) * 5 * taper;
    if (y === h * 0.14) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}
