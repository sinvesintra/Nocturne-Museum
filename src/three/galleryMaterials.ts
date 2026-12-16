import * as THREE from 'three';
import {
  ArtistRoom,
  Artwork,
  RoomAesthetic,
  SurfaceImageFit,
  WingInfo,
} from '../types/museum';
import { ROOM_AESTHETIC_PRESETS } from '../data/defaultExhibition';
import { hexToRgba, isLightAesthetic, isLightHex, mixHex } from '../utils/theme';

const FALLBACK_AESTHETIC = ROOM_AESTHETIC_PRESETS[0].aesthetic;

/**
 * Generates customized procedural plaster/wall textures driven by the active ArtistRoom's aesthetic.
 */
export function createPlasterTextures(
  aesthetic: RoomAesthetic = FALLBACK_AESTHETIC,
  maxAnisotropy = 4
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const baseWall = aesthetic.wallColor;
  const lightModeWall = isLightHex(baseWall);
  const darkTint = lightModeWall
    ? mixHex(baseWall, '#B8B3A8', 0.36)
    : mixHex('#010105', baseWall, 0.45);
  const brightTint = lightModeWall
    ? mixHex(baseWall, '#FAF9F5', 0.32)
    : mixHex(baseWall, aesthetic.accentColor, 0.24);
  const metalTint = lightModeWall
    ? mixHex('#8A877F', aesthetic.secondaryAccentColor, 0.35)
    : mixHex(aesthetic.accentColor, aesthetic.secondaryAccentColor, 0.55);

  cCtx.fillStyle = baseWall;
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = lightModeWall ? '#efefef' : '#dedede';
  rCtx.fillRect(0, 0, size, size);

  const mottleCount = aesthetic.wallPattern === 'plain-matte' ? 50 : 130;
  const mottleDarkAlpha = aesthetic.wallPattern === 'plain-matte' ? 0.025 : lightModeWall ? 0.04 : 0.085;
  const mottleLightAlpha = aesthetic.wallPattern === 'plain-matte' ? 0.025 : lightModeWall ? 0.04 : 0.075;

  // Subtle surface mottling in plaster/stone walls
  for (let i = 0; i < mottleCount; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 22 + Math.random() * 52;
    cCtx.fillStyle =
      i % 2 === 0
        ? hexToRgba(brightTint, mottleLightAlpha)
        : hexToRgba(darkTint, mottleDarkAlpha);
    cCtx.beginPath();
    cCtx.ellipse(x, y, r, r * 0.65, Math.random() * Math.PI, 0, Math.PI * 2);
    cCtx.fill();

    const rv = 212 + Math.floor(Math.random() * 35);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.08)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Room-customizable decorative wall finish
  if (aesthetic.wallPattern === 'sacred-geometry') {
    cCtx.strokeStyle = hexToRgba(darkTint, 0.55);
    cCtx.lineWidth = 1.4;
    for (let radius = 44; radius <= 520; radius += 28) {
      cCtx.beginPath();
      cCtx.arc(size / 2, size * 0.65, radius, Math.PI * 0.9, Math.PI * 2.1);
      cCtx.stroke();
    }
    cCtx.fillStyle = hexToRgba(darkTint, 0.45);
    for (let gx = 8; gx < size; gx += 16) {
      for (let gy = size * 0.55; gy < size; gy += 16) {
        const dist = Math.hypot(gx - size / 2, gy - size * 0.8);
        if (dist > 70 && dist < 240) {
          cCtx.beginPath();
          cCtx.arc(gx, gy, 1.5, 0, Math.PI * 2);
          cCtx.fill();
        }
      }
    }
  } else if (aesthetic.wallPattern === 'vertical-fluting') {
    for (let x = 0; x < size; x += 24) {
      cCtx.fillStyle = hexToRgba(darkTint, 0.36);
      cCtx.fillRect(x, 0, 8, size);
      cCtx.fillStyle = hexToRgba(brightTint, 0.14);
      cCtx.fillRect(x + 8, 0, 4, size);

      rCtx.fillStyle = 'rgba(130,130,130,0.45)';
      rCtx.fillRect(x, 0, 8, size);
    }
  } else if (aesthetic.wallPattern === 'halftone-grid') {
    cCtx.fillStyle = hexToRgba(darkTint, 0.5);
    for (let x = 10; x < size; x += 20) {
      for (let y = 10; y < size; y += 20) {
        cCtx.beginPath();
        cCtx.arc(x, y, 2.2, 0, Math.PI * 2);
        cCtx.fill();
      }
    }
    cCtx.strokeStyle = hexToRgba(brightTint, 0.18);
    cCtx.lineWidth = 1;
    cCtx.strokeRect(2, 2, size - 4, size - 4);
  } else if (aesthetic.wallPattern === 'gothic-tracery') {
    // Ashlar cut limestone courses + pointed Gothic lancet arches
    const courseH = 64;
    const blockW = 128;
    for (let row = 0; row < size / courseH; row++) {
      const y = row * courseH;
      const offsetX = row % 2 === 0 ? 0 : blockW / 2;

      cCtx.strokeStyle = hexToRgba(darkTint, 0.72);
      cCtx.lineWidth = 2;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();

      rCtx.strokeStyle = 'rgba(235, 235, 235, 0.55)';
      rCtx.lineWidth = 2.5;
      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.lineTo(size, y);
      rCtx.stroke();

      for (let col = -1; col <= size / blockW + 1; col++) {
        const bx = col * blockW + offsetX;
        const shade = ((row * 3 + col * 5) % 5) * 0.03;
        cCtx.fillStyle =
          (row + col) % 2 === 0
            ? hexToRgba(darkTint, 0.14 + shade)
            : hexToRgba(brightTint, 0.06 + shade);
        cCtx.fillRect(bx + 1, y + 1, blockW - 2, courseH - 2);

        cCtx.strokeStyle = hexToRgba(darkTint, 0.65);
        cCtx.beginPath();
        cCtx.moveTo(bx, y);
        cCtx.lineTo(bx, y + courseH);
        cCtx.stroke();
      }
    }

    // Pointed Gothic lancet & trefoil arches carved along wall elevation
    const archCount = 2;
    const archSpan = size / archCount;
    for (let a = 0; a < archCount; a++) {
      const cx = a * archSpan + archSpan / 2;
      const topY = 58;
      const springY = 188;
      const halfA = archSpan * 0.42;

      cCtx.strokeStyle = hexToRgba(darkTint, 0.78);
      cCtx.lineWidth = 5;
      cCtx.beginPath();
      cCtx.moveTo(cx - halfA, size);
      cCtx.lineTo(cx - halfA, springY);
      cCtx.quadraticCurveTo(cx - halfA * 0.75, topY + 28, cx, topY);
      cCtx.quadraticCurveTo(cx + halfA * 0.75, topY + 28, cx + halfA, springY);
      cCtx.lineTo(cx + halfA, size);
      cCtx.stroke();

      // Subtle inner rib highlight
      cCtx.strokeStyle = hexToRgba(brightTint, 0.25);
      cCtx.lineWidth = 1.6;
      cCtx.beginPath();
      cCtx.arc(cx, topY + 62, 24, 0, Math.PI * 2);
      cCtx.stroke();
    }
  } else if (aesthetic.wallPattern === 'vampire-damask') {
    // Rich flocked velvet damask on dark silk backing
    rCtx.fillStyle = '#929292';
    rCtx.fillRect(0, 0, size, size);

    // Subtle vertical woven silk striations
    for (let x = 0; x < size; x += 6) {
      cCtx.fillStyle =
        x % 12 === 0 ? hexToRgba(darkTint, 0.22) : hexToRgba(brightTint, 0.06);
      cCtx.fillRect(x, 0, 3, size);
    }

    // Repeating Baroque/Vampire damask medallions (matte velvet flock vs silk ground)
    const step = 128;
    for (let gx = 0; gx <= size; gx += step) {
      for (let gy = 0; gy <= size; gy += step) {
        const cx = gx + (Math.floor(gy / step) % 2 === 0 ? 0 : step / 2);
        const cy = gy;

        const drawDamask = (ctx: CanvasRenderingContext2D, fill: string, stroke: string) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.fillStyle = fill;
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 2.4;

          // Ornate Gothic ogee diamond motif
          ctx.beginPath();
          ctx.moveTo(0, -46);
          ctx.bezierCurveTo(22, -26, 36, -12, 34, 0);
          ctx.bezierCurveTo(36, 12, 22, 26, 0, 46);
          ctx.bezierCurveTo(-22, 26, -36, 12, -34, 0);
          ctx.bezierCurveTo(-36, -12, -22, -26, 0, -46);
          ctx.fill();
          ctx.stroke();

          // Inner fleur-de-lis / thorn crown
          ctx.beginPath();
          ctx.moveTo(0, -24);
          ctx.quadraticCurveTo(14, -6, 0, 24);
          ctx.quadraticCurveTo(-14, -6, 0, -24);
          ctx.stroke();

          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(side * 16, 0, 7, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        };

        drawDamask(cCtx, hexToRgba(darkTint, 0.52), hexToRgba(brightTint, 0.24));
        // Velvet flock appears much more matte (#f0f0f0) than the surrounding silk (#929292)
        drawDamask(rCtx, 'rgba(236, 236, 236, 0.78)', 'rgba(248, 248, 248, 0.85)');
      }
    }
  } else if (aesthetic.wallPattern === 'renaissance-fresco') {
    // Coffered Florentine fresco plaster panels + fine aged craquelure
    cCtx.strokeStyle = hexToRgba(darkTint, 0.26);
    cCtx.lineWidth = 0.8;
    for (let i = 0; i < 65; i++) {
      let px = Math.random() * size;
      let py = Math.random() * size;
      cCtx.beginPath();
      cCtx.moveTo(px, py);
      for (let s = 0; s < 5; s++) {
        px += (Math.random() - 0.5) * 44;
        py += (Math.random() - 0.5) * 44;
        cCtx.lineTo(px, py);
      }
      cCtx.stroke();
    }

    // Classical wainscot & recessed rectangular panel molding
    const drawFrame = (x: number, y: number, w: number, h: number) => {
      cCtx.strokeStyle = hexToRgba(darkTint, 0.78);
      cCtx.lineWidth = 6;
      cCtx.strokeRect(x, y, w, h);

      cCtx.strokeStyle = hexToRgba(metalTint, 0.42);
      cCtx.lineWidth = 1.6;
      cCtx.strokeRect(x + 8, y + 8, w - 16, h - 16);

      rCtx.strokeStyle = 'rgba(90, 90, 90, 0.7)';
      rCtx.lineWidth = 4;
      rCtx.strokeRect(x + 8, y + 8, w - 16, h - 16);
    };

    drawFrame(24, 24, size / 2 - 36, size * 0.62);
    drawFrame(size / 2 + 12, 24, size / 2 - 36, size * 0.62);
    drawFrame(24, size * 0.62 + 44, size - 48, size * 0.38 - 68);
  } else if (aesthetic.wallPattern === 'baroque-boiserie') {
    // Ornate layered Baroque paneling with curved medallions & gilded filigree
    rCtx.fillStyle = '#bababa';
    rCtx.fillRect(0, 0, size, size);

    const panels = [
      { x: 26, y: 26, w: size / 2 - 38, h: size - 52 },
      { x: size / 2 + 12, y: 26, w: size / 2 - 38, h: size - 52 },
    ];

    panels.forEach((p) => {
      cCtx.fillStyle = hexToRgba(darkTint, 0.24);
      cCtx.fillRect(p.x, p.y, p.w, p.h);

      cCtx.strokeStyle = hexToRgba(darkTint, 0.82);
      cCtx.lineWidth = 7;
      cCtx.strokeRect(p.x, p.y, p.w, p.h);

      // Gilded inner molding
      cCtx.strokeStyle = hexToRgba(metalTint, 0.56);
      cCtx.lineWidth = 2.2;
      cCtx.strokeRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);

      rCtx.strokeStyle = 'rgba(55, 55, 55, 0.9)';
      rCtx.lineWidth = 4;
      rCtx.strokeRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);

      // Ornate corner rosette scrolls
      const corners: [number, number][] = [
        [p.x + 22, p.y + 22],
        [p.x + p.w - 22, p.y + 22],
        [p.x + 22, p.y + p.h - 22],
        [p.x + p.w - 22, p.y + p.h - 22],
      ];
      corners.forEach(([cx, cy]) => {
        cCtx.strokeStyle = hexToRgba(metalTint, 0.45);
        cCtx.lineWidth = 1.6;
        cCtx.beginPath();
        cCtx.arc(cx, cy, 10, 0, Math.PI * 2);
        cCtx.stroke();
      });

      // Central Baroque oval wreath outline
      cCtx.strokeStyle = hexToRgba(metalTint, 0.34);
      cCtx.lineWidth = 1.8;
      cCtx.beginPath();
      cCtx.ellipse(p.x + p.w / 2, p.y + p.h / 2, p.w * 0.28, p.h * 0.24, 0, 0, Math.PI * 2);
      cCtx.stroke();
    });
  } else if (aesthetic.wallPattern === 'raw-brutalist') {
    // Board-formed cast concrete with plank impressions & tie-rod cone holes
    rCtx.fillStyle = '#e0e0e0';
    rCtx.fillRect(0, 0, size, size);

    const plankH = 64;
    for (let y = 0; y < size; y += plankH) {
      cCtx.fillStyle =
        (y / plankH) % 2 === 0
          ? hexToRgba(darkTint, 0.14)
          : hexToRgba(brightTint, 0.05);
      cCtx.fillRect(0, y, size, plankH);

      // Subtle timber wood-grain transfer lines
      for (let g = 0; g < 12; g++) {
        const gy = y + Math.random() * plankH;
        cCtx.strokeStyle = hexToRgba(darkTint, 0.18);
        cCtx.lineWidth = 1;
        cCtx.beginPath();
        cCtx.moveTo(0, gy);
        cCtx.lineTo(size, gy + (Math.random() - 0.5) * 4);
        cCtx.stroke();
      }

      // Formwork seam
      cCtx.strokeStyle = hexToRgba(darkTint, 0.65);
      cCtx.lineWidth = 2;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.lineTo(size, y);
      cCtx.stroke();
    }

    // Brutalist architectural tie-rod holes
    const tieCoords: [number, number][] = [
      [128, 96],
      [384, 96],
      [128, 352],
      [384, 352],
    ];
    tieCoords.forEach(([tx, ty]) => {
      cCtx.fillStyle = hexToRgba(darkTint, 0.85);
      cCtx.beginPath();
      cCtx.arc(tx, ty, 6.5, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.strokeStyle = hexToRgba(brightTint, 0.2);
      cCtx.lineWidth = 1.4;
      cCtx.stroke();
    });
  } else if (aesthetic.wallPattern === 'shou-sugi-ban') {
    // Carbonized Japanese cedar vertical boards with charred grain striations
    rCtx.fillStyle = '#a8a8a8';
    rCtx.fillRect(0, 0, size, size);

    const boardW = 64;
    for (let bx = 0; bx < size; bx += boardW) {
      cCtx.fillStyle =
        (bx / boardW) % 2 === 0
          ? hexToRgba(darkTint, 0.3)
          : hexToRgba(brightTint, 0.08);
      cCtx.fillRect(bx, 0, boardW, size);

      for (let gx = bx + 3; gx < bx + boardW - 2; gx += 3) {
        const wave = Math.sin(gx * 0.25) * 0.15;
        cCtx.strokeStyle = hexToRgba(darkTint, 0.35 + wave);
        cCtx.lineWidth = 1.2;
        cCtx.beginPath();
        cCtx.moveTo(gx, 0);
        cCtx.bezierCurveTo(gx + 3, size * 0.33, gx - 3, size * 0.66, gx, size);
        cCtx.stroke();

        if (gx % 6 === 0) {
          rCtx.strokeStyle = 'rgba(72, 72, 72, 0.35)';
          rCtx.lineWidth = 1;
          rCtx.beginPath();
          rCtx.moveTo(gx, 0);
          rCtx.lineTo(gx, size);
          rCtx.stroke();
        }
      }

      // Shadow gap between vertical timber planks
      cCtx.strokeStyle = hexToRgba('#000000', 0.78);
      cCtx.lineWidth = 2.5;
      cCtx.beginPath();
      cCtx.moveTo(bx, 0);
      cCtx.lineTo(bx, size);
      cCtx.stroke();
    }
  } else if (aesthetic.wallPattern === 'plain-matte') {
    // Plain white gallery plaster / museum drywall — ultra-quiet matte surface
    rCtx.fillStyle = '#f2f2f2';
    rCtx.fillRect(0, 0, size, size);
  } else {
    // 'venetian-plaster' — smooth layered trowel veins
    cCtx.strokeStyle = hexToRgba(lightModeWall ? darkTint : brightTint, lightModeWall ? 0.12 : 0.16);
    cCtx.lineWidth = 2.0;
    for (let i = 0; i < 20; i++) {
      const y = (i / 20) * size;
      cCtx.beginPath();
      cCtx.moveTo(0, y);
      cCtx.bezierCurveTo(
        size * 0.33,
        y + (Math.random() - 0.5) * 40,
        size * 0.66,
        y + (Math.random() - 0.5) * 40,
        size,
        y
      );
      cCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

/**
 * Generates customized museum floor textures across Gothic, Vampire, Renaissance, Baroque, Brutalist, and Modern finishes.
 */
export function createSlateFloorTextures(
  aesthetic: RoomAesthetic = FALLBACK_AESTHETIC,
  maxAnisotropy = 4
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const baseFloor = aesthetic.floorColor;
  const lightModeFloor = isLightHex(baseFloor);
  const darkFloor = lightModeFloor
    ? mixHex(baseFloor, '#9E998E', 0.38)
    : mixHex('#000002', baseFloor, 0.52);
  const accentMix = lightModeFloor
    ? mixHex(baseFloor, '#C4C0B5', 0.34)
    : mixHex(baseFloor, aesthetic.accentColor, 0.14);
  const lightFloor = lightModeFloor
    ? mixHex(baseFloor, '#ECEAE3', 0.35)
    : mixHex(baseFloor, aesthetic.secondaryAccentColor, 0.24);

  cCtx.fillStyle = baseFloor;
  cCtx.fillRect(0, 0, size, size);

  const finish = aesthetic.floorFinish;

  if (finish === 'matte-gallery-concrete') {
    // Smooth matte pale architectural concrete / honed limestone (no shine, minimal quiet seams)
    rCtx.fillStyle = '#e8e8e8';
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 80; i++) {
      const cx = Math.random() * size;
      const cy = Math.random() * size;
      const rad = 28 + Math.random() * 62;
      cCtx.fillStyle =
        i % 2 === 0 ? hexToRgba(lightFloor, 0.055) : hexToRgba(darkFloor, 0.06);
      cCtx.beginPath();
      cCtx.ellipse(cx, cy, rad, rad * 0.72, Math.random() * Math.PI, 0, Math.PI * 2);
      cCtx.fill();

      const rv = 220 + Math.floor(Math.random() * 24);
      rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.12)`;
      rCtx.beginPath();
      rCtx.arc(cx, cy, rad * 0.6, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Subtle control expansion joint
    cCtx.strokeStyle = hexToRgba(darkFloor, 0.28);
    cCtx.lineWidth = 1.2;
    cCtx.strokeRect(0.5, 0.5, size - 1, size - 1);
  } else if (finish === 'pale-gallery-oak') {
    // Classic bright museum wide-plank brushed pale oak (matte natural timber)
    const oakBase = lightModeFloor ? baseFloor : mixHex(baseFloor, '#C9BCA8', 0.55);
    const oakShade = mixHex(oakBase, '#9E907C', 0.28);
    const oakLight = mixHex(oakBase, '#EFECE5', 0.38);

    cCtx.fillStyle = oakBase;
    cCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#dadada';
    rCtx.fillRect(0, 0, size, size);

    const plankW = 64;
    for (let px = 0; px < size; px += plankW) {
      const idx = px / plankW;
      cCtx.fillStyle =
        idx % 3 === 0
          ? hexToRgba(oakShade, 0.16)
          : idx % 2 === 0
          ? hexToRgba(oakLight, 0.16)
          : hexToRgba(oakBase, 0.1);
      cCtx.fillRect(px, 0, plankW, size);

      // Gentle longitudinal wood grain
      for (let g = 0; g < 10; g++) {
        const gx = px + 4 + ((g * 5.7) % (plankW - 8));
        cCtx.strokeStyle = hexToRgba(oakShade, 0.14);
        cCtx.lineWidth = 1;
        cCtx.beginPath();
        cCtx.moveTo(gx, 0);
        cCtx.bezierCurveTo(
          gx + (g % 2 === 0 ? 2.5 : -2.5),
          size * 0.35,
          gx + (g % 2 === 0 ? -2 : 2),
          size * 0.7,
          gx,
          size
        );
        cCtx.stroke();
      }

      // Staggered plank cross-joint
      const jointY = ((idx * 173) % 380) + 64;
      cCtx.strokeStyle = hexToRgba(oakShade, 0.42);
      cCtx.lineWidth = 1.2;
      cCtx.beginPath();
      cCtx.moveTo(px, 0);
      cCtx.lineTo(px, size);
      cCtx.moveTo(px, jointY);
      cCtx.lineTo(px + plankW, jointY);
      cCtx.stroke();
    }
  } else if (finish === 'gothic-flagstone') {
    // Staggered cathedral flagstones with calm matte stone texture
    rCtx.fillStyle = '#dcdcdc';
    rCtx.fillRect(0, 0, size, size);

    const rows = [
      { y: 0, h: 128, splits: [0, 180, 350, 512] },
      { y: 128, h: 112, splits: [0, 120, 290, 420, 512] },
      { y: 240, h: 144, splits: [0, 210, 380, 512] },
      { y: 384, h: 128, splits: [0, 145, 320, 512] },
    ];

    rows.forEach((row, rIdx) => {
      for (let i = 0; i < row.splits.length - 1; i++) {
        const x1 = row.splits[i];
        const x2 = row.splits[i + 1];
        const tone = (rIdx + i) % 3 === 0 ? darkFloor : (rIdx + i) % 2 === 0 ? baseFloor : accentMix;
        cCtx.fillStyle = hexToRgba(tone, 0.32);
        cCtx.fillRect(x1 + 2, row.y + 2, x2 - x1 - 4, row.h - 4);
      }
    });

    // Subtle limestone clouding
    for (let i = 0; i < 85; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const rad = 14 + Math.random() * 28;
      cCtx.fillStyle =
        i % 2 === 0 ? hexToRgba(darkFloor, 0.08) : hexToRgba(lightFloor, 0.06);
      cCtx.beginPath();
      cCtx.arc(px, py, rad, 0, Math.PI * 2);
      cCtx.fill();
    }

    // Fine mortar seams
    cCtx.strokeStyle = hexToRgba(darkFloor, 0.65);
    cCtx.lineWidth = 2.4;
    rCtx.strokeStyle = 'rgba(242, 242, 242, 0.9)';
    rCtx.lineWidth = 2.6;
    rows.forEach((row) => {
      cCtx.beginPath();
      cCtx.moveTo(0, row.y);
      cCtx.lineTo(size, row.y);
      cCtx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(0, row.y);
      rCtx.lineTo(size, row.y);
      rCtx.stroke();
      row.splits.forEach((sx) => {
        cCtx.beginPath();
        cCtx.moveTo(sx, row.y);
        cCtx.lineTo(sx, row.y + row.h);
        cCtx.stroke();
      });
    });
  } else if (finish === 'vampire-crimson-carpet') {
    // Rich woven plush carpet (deep velvet matte, fast tiled weave pattern)
    const carpetBase = mixHex(baseFloor, aesthetic.accentColor, 0.16);
    cCtx.fillStyle = carpetBase;
    cCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#f4f4f4';
    rCtx.fillRect(0, 0, size, size);

    const tile = document.createElement('canvas');
    tile.width = 64;
    tile.height = 64;
    const tCtx = tile.getContext('2d')!;
    for (let i = 0; i < 90; i++) {
      tCtx.fillStyle =
        i % 2 === 0 ? hexToRgba(darkFloor, 0.16) : hexToRgba(accentMix, 0.1);
      tCtx.fillRect(Math.random() * 64, Math.random() * 64, 2, 2);
    }
    const pattern = cCtx.createPattern(tile, 'repeat');
    if (pattern) {
      cCtx.fillStyle = pattern;
      cCtx.fillRect(0, 0, size, size);
    }

    const cell = 64;
    cCtx.strokeStyle = hexToRgba(aesthetic.accentColor, 0.22);
    cCtx.lineWidth = 1.4;
    for (let x = 0; x <= size; x += cell) {
      for (let y = 0; y <= size; y += cell) {
        cCtx.beginPath();
        cCtx.moveTo(x + cell / 2, y + 6);
        cCtx.lineTo(x + cell - 6, y + cell / 2);
        cCtx.lineTo(x + cell / 2, y + cell - 6);
        cCtx.lineTo(x + 6, y + cell / 2);
        cCtx.closePath();
        cCtx.stroke();
      }
    }
  } else if (finish === 'renaissance-checkered') {
    // Classical Florentine satin-honed marble chessboard
    rCtx.fillStyle = '#a8a8a8';
    rCtx.fillRect(0, 0, size, size);

    const tile = size / 4;
    const paleMarble = mixHex(baseFloor, aesthetic.secondaryAccentColor, 0.56);
    const darkMarble = mixHex('#07070b', baseFloor, 0.72);

    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const isPale = (row + col) % 2 === 0;
        const tx = col * tile;
        const ty = row * tile;
        cCtx.fillStyle = isPale ? paleMarble : darkMarble;
        cCtx.fillRect(tx, ty, tile, tile);

        cCtx.strokeStyle = isPale
          ? hexToRgba(darkMarble, 0.16)
          : hexToRgba(paleMarble, 0.14);
        cCtx.lineWidth = 1.2;
        for (let v = 0; v < 2; v++) {
          const sx = tx + Math.random() * tile;
          cCtx.beginPath();
          cCtx.moveTo(sx, ty);
          cCtx.bezierCurveTo(
            tx + Math.random() * tile,
            ty + tile * 0.35,
            tx + Math.random() * tile,
            ty + tile * 0.7,
            tx + Math.random() * tile,
            ty + tile
          );
          cCtx.stroke();
        }
      }
    }

    cCtx.strokeStyle = hexToRgba(darkFloor, 0.48);
    cCtx.lineWidth = 1.8;
    for (let i = 0; i <= 4; i++) {
      const p = i * tile;
      cCtx.beginPath();
      cCtx.moveTo(p, 0);
      cCtx.lineTo(p, size);
      cCtx.moveTo(0, p);
      cCtx.lineTo(size, p);
      cCtx.stroke();
    }
  } else if (finish === 'versailles-parquet') {
    // Palace oak parquetry with natural satin-matte timber sheen
    const woodBase = mixHex(baseFloor, '#3a2414', 0.45);
    const woodDark = mixHex('#080402', woodBase, 0.55);
    const woodHighlight = mixHex(woodBase, aesthetic.secondaryAccentColor, 0.22);

    cCtx.fillStyle = woodBase;
    cCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#c4c4c4';
    rCtx.fillRect(0, 0, size, size);

    const panel = size / 2;
    for (let py = 0; py < 2; py++) {
      for (let px = 0; px < 2; px++) {
        const ox = px * panel;
        const oy = py * panel;
        const slats = 6;
        const slatW = panel / slats;

        for (let s = 0; s < slats; s++) {
          const isHoriz = (px + py) % 2 === 0;
          cCtx.fillStyle =
            s % 2 === 0 ? hexToRgba(woodDark, 0.22) : hexToRgba(woodHighlight, 0.12);
          if (isHoriz) {
            cCtx.fillRect(ox, oy + s * slatW, panel, slatW);
          } else {
            cCtx.fillRect(ox + s * slatW, oy, slatW, panel);
          }
        }

        cCtx.strokeStyle = hexToRgba(woodDark, 0.65);
        cCtx.lineWidth = 2;
        cCtx.strokeRect(ox, oy, panel, panel);
      }
    }
  } else if (finish === 'nero-marquina') {
    // Honed dark marble slabs with calm calcite veins (satin stone, zero blinding glare)
    rCtx.fillStyle = '#9c9c9c';
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 80; i++) {
      cCtx.fillStyle =
        i % 2 === 0 ? hexToRgba(darkFloor, 0.12) : hexToRgba(accentMix, 0.08);
      cCtx.beginPath();
      cCtx.arc(Math.random() * size, Math.random() * size, 14 + Math.random() * 32, 0, Math.PI * 2);
      cCtx.fill();
    }

    for (let v = 0; v < 8; v++) {
      let vx = Math.random() * size;
      let vy = Math.random() * size;
      cCtx.strokeStyle = hexToRgba(lightFloor, 0.32);
      cCtx.lineWidth = v % 3 === 0 ? 1.8 : 0.9;
      cCtx.beginPath();
      cCtx.moveTo(vx, vy);
      for (let seg = 0; seg < 4; seg++) {
        vx += 34 + (Math.random() - 0.3) * 36;
        vy += 28 + (Math.random() - 0.4) * 34;
        cCtx.lineTo(vx, vy);
      }
      cCtx.stroke();
    }

    cCtx.strokeStyle = hexToRgba(darkFloor, 0.55);
    cCtx.lineWidth = 1.5;
    cCtx.strokeRect(0, 0, size, size);
  } else if (finish === 'brutalist-concrete') {
    // Poured architectural concrete with soft mottled aggregate and quiet joints
    rCtx.fillStyle = '#e0e0e0';
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 85; i++) {
      const px = Math.random() * size;
      const py = Math.random() * size;
      const rad = 18 + Math.random() * 48;
      cCtx.fillStyle =
        i % 2 === 0 ? hexToRgba(darkFloor, 0.075) : hexToRgba(lightFloor, 0.06);
      cCtx.beginPath();
      cCtx.arc(px, py, rad, 0, Math.PI * 2);
      cCtx.fill();
    }

    cCtx.strokeStyle = hexToRgba(darkFloor, 0.42);
    cCtx.lineWidth = 1.5;
    cCtx.strokeRect(0.5, 0.5, size - 1, size - 1);
  } else {
    // Refined 'honed-slate', 'mirror-obsidian', 'terrazzo-fleck' — calm, glare-free architectural surfaces
    const baseRough =
      finish === 'mirror-obsidian'
        ? '#7a7a7a'
        : finish === 'terrazzo-fleck'
        ? '#c8c8c8'
        : '#c0c0c0';

    rCtx.fillStyle = baseRough;
    rCtx.fillRect(0, 0, size, size);

    // Broad organic stone clouding instead of noisy rectangular speckles
    for (let i = 0; i < 85; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rad = 20 + Math.random() * 52;
      cCtx.fillStyle =
        i % 2 === 0 ? hexToRgba(darkFloor, 0.08) : hexToRgba(accentMix, 0.075);
      cCtx.beginPath();
      cCtx.ellipse(x, y, rad, rad * 0.7, Math.random() * Math.PI, 0, Math.PI * 2);
      cCtx.fill();
    }

    if (finish === 'terrazzo-fleck') {
      const secondaryFleck = mixHex(baseFloor, aesthetic.secondaryAccentColor, 0.35);
      for (let i = 0; i < 180; i++) {
        const x = Math.random() * size;
        const y = Math.random() * size;
        const rad = 1.4 + Math.random() * 3.4;
        cCtx.fillStyle =
          i % 4 === 0 ? hexToRgba(secondaryFleck, 0.24) : hexToRgba(darkFloor, 0.18);
        cCtx.beginPath();
        cCtx.arc(x, y, rad, 0, Math.PI * 2);
        cCtx.fill();
      }
    }

    // Ultra-subtle architectural slab seam
    const seamColor = mixHex(darkFloor, baseFloor, 0.45);
    cCtx.strokeStyle = hexToRgba(seamColor, 0.38);
    cCtx.lineWidth = 1.2;
    rCtx.strokeStyle = 'rgba(215, 215, 215, 0.55)';
    rCtx.lineWidth = 1.4;

    cCtx.beginPath();
    cCtx.moveTo(0, 0);
    cCtx.lineTo(size, 0);
    cCtx.moveTo(0, 0);
    cCtx.lineTo(0, size);
    cCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(0, 0);
    rCtx.lineTo(size, 0);
    rCtx.moveTo(0, 0);
    rCtx.lineTo(0, size);
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

/**
 * Generates customized ceiling surface textures (plain plaster, coffered caissons, gothic rib vault, starlight fresco, timber beams, baroque stucco).
 */
export function createCeilingTextures(
  aesthetic: RoomAesthetic = FALLBACK_AESTHETIC,
  maxAnisotropy = 4
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const lightMode = isLightAesthetic(aesthetic);
  const baseCeiling =
    aesthetic.ceilingColor ||
    (lightMode
      ? mixHex('#E4E0D8', aesthetic.wallColor, 0.45)
      : mixHex('#060810', aesthetic.wallColor, 0.55));
  const isLightCeil = isLightHex(baseCeiling);

  const darkTint = isLightCeil
    ? mixHex(baseCeiling, '#A8A296', 0.44)
    : mixHex('#020306', baseCeiling, 0.52);
  const brightTint = isLightCeil
    ? mixHex(baseCeiling, '#FAF8F4', 0.35)
    : mixHex(baseCeiling, aesthetic.accentColor, 0.2);
  const metalTint = isLightCeil
    ? mixHex('#857D6D', aesthetic.accentColor, 0.4)
    : mixHex(aesthetic.accentColor, aesthetic.secondaryAccentColor, 0.5);

  const pattern = aesthetic.ceilingPattern ?? 'coffered-caissons';

  cCtx.fillStyle = baseCeiling;
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#ebebeb';
  rCtx.fillRect(0, 0, size, size);

  if (pattern === 'plain-plaster') {
    for (let i = 0; i < 45; i++) {
      cCtx.fillStyle =
        i % 2 === 0 ? hexToRgba(brightTint, 0.03) : hexToRgba(darkTint, 0.03);
      cCtx.beginPath();
      cCtx.arc(Math.random() * size, Math.random() * size, 24 + Math.random() * 48, 0, Math.PI * 2);
      cCtx.fill();
    }
  } else if (pattern === 'coffered-caissons') {
    const cell = size / 2;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const x = col * cell;
        const y = row * cell;
        // Outer beam frame
        cCtx.strokeStyle = hexToRgba(darkTint, 0.72);
        cCtx.lineWidth = 14;
        cCtx.strokeRect(x + 7, y + 7, cell - 14, cell - 14);

        // Stepped inner recess shadow
        cCtx.fillStyle = hexToRgba(darkTint, 0.24);
        cCtx.fillRect(x + 28, y + 28, cell - 56, cell - 56);

        cCtx.strokeStyle = hexToRgba(metalTint, 0.36);
        cCtx.lineWidth = 2.5;
        cCtx.strokeRect(x + 34, y + 34, cell - 68, cell - 68);

        // Inner medallion boss
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        cCtx.strokeStyle = hexToRgba(metalTint, 0.32);
        cCtx.lineWidth = 2;
        cCtx.beginPath();
        cCtx.arc(cx, cy, 26, 0, Math.PI * 2);
        cCtx.stroke();
        cCtx.beginPath();
        cCtx.arc(cx, cy, 8, 0, Math.PI * 2);
        cCtx.fillStyle = hexToRgba(metalTint, 0.28);
        cCtx.fill();

        rCtx.strokeStyle = 'rgba(135,135,135,0.65)';
        rCtx.lineWidth = 3;
        rCtx.strokeRect(x + 34, y + 34, cell - 68, cell - 68);
      }
    }
  } else if (pattern === 'gothic-rib-vault') {
    // Diagonal crossed limestone vaulting ribs + central boss
    const cells = 2;
    const step = size / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const x = c * step;
        const y = r * step;
        cCtx.fillStyle = hexToRgba(darkTint, 0.2);
        cCtx.fillRect(x + 6, y + 6, step - 12, step - 12);

        // Stone courses
        cCtx.strokeStyle = hexToRgba(darkTint, 0.35);
        cCtx.lineWidth = 1.4;
        for (let k = 1; k < 4; k++) {
          cCtx.beginPath();
          cCtx.moveTo(x, y + (step / 4) * k);
          cCtx.lineTo(x + step, y + (step / 4) * k);
          cCtx.stroke();
        }

        // Rib groin diagonals
        cCtx.strokeStyle = hexToRgba(darkTint, 0.85);
        cCtx.lineWidth = 9;
        cCtx.beginPath();
        cCtx.moveTo(x, y);
        cCtx.lineTo(x + step, y + step);
        cCtx.moveTo(x + step, y);
        cCtx.lineTo(x, y + step);
        cCtx.stroke();

        // Highlight stone bevel on ribs
        cCtx.strokeStyle = hexToRgba(brightTint, 0.26);
        cCtx.lineWidth = 2;
        cCtx.beginPath();
        cCtx.moveTo(x, y);
        cCtx.lineTo(x + step, y + step);
        cCtx.moveTo(x + step, y);
        cCtx.lineTo(x, y + step);
        cCtx.stroke();

        // Boss keystone
        cCtx.fillStyle = hexToRgba(metalTint, 0.45);
        cCtx.beginPath();
        cCtx.arc(x + step / 2, y + step / 2, 16, 0, Math.PI * 2);
        cCtx.fill();
      }
    }
    cCtx.strokeStyle = hexToRgba(darkTint, 0.85);
    cCtx.lineWidth = 10;
    cCtx.strokeRect(0, 0, size, size);
    cCtx.beginPath();
    cCtx.moveTo(size / 2, 0);
    cCtx.lineTo(size / 2, size);
    cCtx.moveTo(0, size / 2);
    cCtx.lineTo(size, size / 2);
    cCtx.stroke();
  } else if (pattern === 'starlight-fresco') {
    // Deep celestial fresco with geometric meridian arcs and understated gilt stars
    for (let i = 0; i < 65; i++) {
      cCtx.fillStyle = hexToRgba(brightTint, 0.055);
      cCtx.beginPath();
      cCtx.arc(Math.random() * size, Math.random() * size, 28 + Math.random() * 52, 0, Math.PI * 2);
      cCtx.fill();
    }
    cCtx.strokeStyle = hexToRgba(metalTint, 0.24);
    cCtx.lineWidth = 1.5;
    for (let rad = 52; rad <= 260; rad += 52) {
      cCtx.beginPath();
      cCtx.arc(size / 2, size / 2, rad, 0, Math.PI * 2);
      cCtx.stroke();
    }
    for (let i = 0; i < 72; i++) {
      const sx = ((i * 197 + 43) % (size - 24)) + 12;
      const sy = ((i * 283 + 71) % (size - 24)) + 12;
      const r = i % 7 === 0 ? 2.4 : 1.3;
      cCtx.fillStyle = hexToRgba(aesthetic.secondaryAccentColor, i % 5 === 0 ? 0.65 : 0.35);
      cCtx.beginPath();
      cCtx.arc(sx, sy, r, 0, Math.PI * 2);
      cCtx.fill();
    }
  } else if (pattern === 'timber-beams') {
    // Architectural oak beams over warm plaster ceiling bays
    const beamStep = 128;
    const beamColor = isLightCeil
      ? mixHex(baseCeiling, '#5C4432', 0.62)
      : mixHex('#140D08', baseCeiling, 0.35);
    const beamDark = mixHex('#080503', beamColor, 0.45);

    for (let y = 0; y < size; y += beamStep) {
      // Beam shadow on plaster
      cCtx.fillStyle = hexToRgba(darkTint, 0.25);
      cCtx.fillRect(0, y + 36, size, 12);

      // Timber beam face
      cCtx.fillStyle = beamColor;
      cCtx.fillRect(0, y, size, 36);

      // Wood grain lines
      cCtx.strokeStyle = hexToRgba(beamDark, 0.45);
      cCtx.lineWidth = 1.2;
      for (let g = 6; g < 34; g += 6) {
        cCtx.beginPath();
        cCtx.moveTo(0, y + g);
        cCtx.lineTo(size, y + g);
        cCtx.stroke();
      }
    }
    // Cross purlin
    cCtx.fillStyle = beamColor;
    cCtx.fillRect(size / 2 - 22, 0, 44, size);
    cCtx.strokeStyle = hexToRgba(beamDark, 0.55);
    cCtx.strokeRect(size / 2 - 22, 0, 44, size);
  } else {
    // 'baroque-stucco': ornate framed stucco ovals & filigree
    const pad = 26;
    cCtx.strokeStyle = hexToRgba(darkTint, 0.6);
    cCtx.lineWidth = 6;
    cCtx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

    cCtx.strokeStyle = hexToRgba(metalTint, 0.45);
    cCtx.lineWidth = 2.4;
    cCtx.strokeRect(pad + 14, pad + 14, size - (pad + 14) * 2, size - (pad + 14) * 2);

    cCtx.beginPath();
    cCtx.ellipse(size / 2, size / 2, size * 0.32, size * 0.24, 0, 0, Math.PI * 2);
    cCtx.stroke();

    cCtx.beginPath();
    cCtx.ellipse(size / 2, size / 2, size * 0.18, size * 0.12, 0, 0, Math.PI * 2);
    cCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

const surfaceImageCache = new Map<string, HTMLImageElement>();
const MAX_SURFACE_IMAGE_CACHE = 9;

export function loadCachedSurfaceImage(
  url: string,
  onLoad: (img: HTMLImageElement) => void,
  onError?: () => void
): void {
  const cached = surfaceImageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    onLoad(cached);
    return;
  }

  const img = new Image();
  if (!url.startsWith('data:') && !url.startsWith('blob:')) {
    img.crossOrigin = 'anonymous';
  }
  img.onload = () => {
    if (surfaceImageCache.size >= MAX_SURFACE_IMAGE_CACHE) {
      const oldestKey = surfaceImageCache.keys().next().value;
      if (oldestKey) surfaceImageCache.delete(oldestKey);
    }
    surfaceImageCache.set(url, img);
    onLoad(img);
  };
  img.onerror = () => {
    onError?.();
  };
  img.src = url;
}

export function createSurfaceImageTexture(
  img: HTMLImageElement,
  surfaceWidth: number,
  surfaceHeight: number,
  fitMode: SurfaceImageFit = 'cover',
  maxAnisotropy = 4,
  tileMeters = 4.5
): THREE.Texture {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;

  const iw = Math.max(1, img.naturalWidth || img.width || 1);
  const ih = Math.max(1, img.naturalHeight || img.height || 1);
  const imgAspect = iw / ih;
  const surfAspect = Math.max(0.05, surfaceWidth / Math.max(0.1, surfaceHeight));

  if (fitMode === 'tile') {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    const repY = Math.max(1, surfaceHeight / tileMeters);
    const repX = Math.max(1, surfaceWidth / (tileMeters * imgAspect));
    tex.repeat.set(repX, repY);
    tex.offset.set(0, 0);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (imgAspect > surfAspect) {
      const rx = surfAspect / imgAspect;
      tex.repeat.set(rx, 1);
      tex.offset.set((1 - rx) / 2, 0);
    } else {
      const ry = imgAspect / surfAspect;
      tex.repeat.set(1, ry);
      tex.offset.set(0, (1 - ry) / 2);
    }
  }

  tex.needsUpdate = true;
  return tex;
}

export function createCharredWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#241014';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 2) {
    const v = 14 + Math.floor(Math.sin(x * 0.22) * 5 + Math.random() * 8);
    ctx.fillStyle = `rgb(${v + 12}, ${v + 4}, ${v + 6})`;
    ctx.fillRect(x, 0, 2, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWallSpotlightWashTexture(
  accentColor = '#E297A3',
  secondaryColor = '#F5E4E7'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 100, 10, 128, 172, 175);
  grad.addColorStop(0, hexToRgba(secondaryColor, 0.34));
  grad.addColorStop(0.36, hexToRgba(accentColor, 0.26));
  grad.addColorStop(0.7, hexToRgba(accentColor, 0.08));
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLightBeamConeTexture(
  accentColor = '#E297A3',
  secondaryColor = '#F5E4E7'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, hexToRgba(secondaryColor, 0.28));
  grad.addColorStop(0.45, hexToRgba(accentColor, 0.11));
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 1, 8, 0.88)');
  grad.addColorStop(0.55, 'rgba(0, 1, 8, 0.40)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Physical wall-mounted museum wing / room placard signage.
 */
export function createWingSignTexture(
  wing: WingInfo,
  pieceCount: number,
  maxAnisotropy: number,
  room?: ArtistRoom
): THREE.CanvasTexture {
  const aesthetic = room?.aesthetic ?? FALLBACK_AESTHETIC;
  const lightMode = isLightAesthetic(aesthetic);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 480;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(0.75, 0.75);

  const bg = lightMode
    ? '#F7F5F0'
    : mixHex('#02030A', aesthetic.floorColor, 0.88);
  ctx.fillStyle = hexToRgba(bg, 0.98);
  ctx.fillRect(0, 0, 1024, 640);

  ctx.strokeStyle = lightMode
    ? 'rgba(20, 20, 24, 0.16)'
    : hexToRgba(aesthetic.secondaryAccentColor, 0.36);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 1024 - 40, 640 - 40);

  ctx.fillStyle = lightMode ? '#52525B' : aesthetic.secondaryAccentColor;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  const headerLabel = room
    ? `${room.artistName.toUpperCase()} · ${wing.wall.toUpperCase()} ELEVATION`
    : `${wing.wall.toUpperCase()} ELEVATION · WING ${wing.romanNumeral.toUpperCase()}`;
  ctx.fillText(headerLabel, 76, 120);

  ctx.fillStyle = lightMode ? '#141417' : '#EDF2FC';
  ctx.font = '500 66px "Cormorant Garamond", Georgia, serif';
  const titleLabel = wing.wall === 'North' && room ? room.roomTitle : wing.name;
  ctx.fillText(titleLabel, 76, 224);

  ctx.strokeStyle = lightMode
    ? 'rgba(20, 20, 24, 0.14)'
    : 'rgba(237, 242, 252, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(76, 276);
  ctx.lineTo(948, 276);
  ctx.stroke();

  ctx.fillStyle = lightMode ? '#52525B' : '#A8B6CE';
  ctx.font = '400 26px "Plus Jakarta Sans", sans-serif';
  const subtitleLabel = wing.wall === 'North' && room ? room.subtitle : wing.subtitle;
  const words = subtitleLabel.split(' ');
  let line = '';
  let y = 348;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 860) {
      ctx.fillText(line, 76, y);
      line = word;
      y += 42;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 76, y);

  ctx.fillStyle = lightMode ? '#3F3F46' : aesthetic.secondaryAccentColor;
  ctx.font = '500 21px "JetBrains Mono", monospace';
  ctx.fillText(
    `${pieceCount} ${pieceCount === 1 ? 'CATALOGUED WORK' : 'CATALOGUED WORKS'}`,
    76,
    556
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Physical museum placard beside each wall piece or mounted on front of 3D sculpture pedestals.
 */
export function createArtworkPlacardTexture(
  artwork: Artwork,
  maxAnisotropy: number,
  aesthetic: RoomAesthetic = FALLBACK_AESTHETIC
): THREE.CanvasTexture {
  const lightMode = isLightAesthetic(aesthetic);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(0.8, 0.8);

  const bg = lightMode
    ? '#F7F5F0'
    : mixHex('#020308', aesthetic.floorColor, 0.88);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 360);

  ctx.strokeStyle = lightMode
    ? 'rgba(20, 20, 24, 0.16)'
    : hexToRgba(aesthetic.secondaryAccentColor, 0.34);
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, 640 - 12, 360 - 12);

  const kindLabel =
    artwork.kind === 'video'
      ? 'TIME-BASED'
      : artwork.kind === 'sculpture-3d'
      ? 'SCULPTURE'
      : artwork.kind === 'installation'
      ? 'INSTALLATION'
      : artwork.kind === 'book'
      ? 'CODEX FOLIO'
      : '';

  ctx.fillStyle = lightMode ? '#6B7280' : '#8EA0BE';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText(
    kindLabel ? `${artwork.accessionNumber} · ${kindLabel}` : artwork.accessionNumber,
    36,
    56
  );

  const yearWidth = ctx.measureText(artwork.year).width;
  ctx.fillText(artwork.year, 640 - 36 - yearWidth, 56);

  ctx.fillStyle = lightMode ? '#141417' : '#EDF2FC';
  ctx.font = '500 44px "Cormorant Garamond", Georgia, serif';
  let titleText = artwork.title;
  while (ctx.measureText(titleText).width > 640 - 72 && titleText.length > 4) {
    titleText = `${titleText.slice(0, -2)}…`;
  }
  ctx.fillText(titleText, 36, 128);

  ctx.fillStyle = lightMode ? '#3F3F46' : aesthetic.secondaryAccentColor;
  ctx.font = 'italic 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(artwork.artist, 36, 182);

  ctx.fillStyle = lightMode ? '#52525B' : '#A8B6CE';
  ctx.font = '400 21px "Plus Jakarta Sans", sans-serif';
  const words = artwork.medium.split(' ');
  let line = '';
  let y = 242;
  let lineCount = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 640 - 72) {
      ctx.fillText(line, 36, y);
      line = word;
      y += 30;
      lineCount += 1;
      if (lineCount >= 2) break;
    } else {
      line = test;
    }
  }
  if (line && lineCount < 2) ctx.fillText(line, 36, y);

  ctx.fillStyle = lightMode ? '#71717A' : '#7E90B0';
  ctx.font = '400 18px "JetBrains Mono", monospace';
  ctx.fillText(artwork.dimensions, 36, 326);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
