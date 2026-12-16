import { RoomAesthetic } from '../types/museum';

function parseHex(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) {
    return { r: 140, g: 53, b: 68 };
  }
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g)
    .toString(16)
    .padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function isLightHex(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.48;
}

export function isLightAesthetic(aesthetic: RoomAesthetic): boolean {
  return (
    getRelativeLuminance(aesthetic.wallColor) > 0.5 ||
    getRelativeLuminance(aesthetic.floorColor) > 0.55
  );
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const k = Math.max(0, Math.min(1, t));
  return toHex(a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k);
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function hexToNumber(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const parsed = parseInt(clean, 16);
  return Number.isNaN(parsed) ? 0x8c3544 : parsed;
}

export interface RoomThemePalette {
  isLight: boolean;
  bg: string;
  surface: string;
  surfaceDeep: string;
  accent: string;
  accentText: string;
  secondaryAccent: string;
  border: string;
  borderSubtle: string;
  text: string;
  mutedText: string;
  hoverBg: string;
  backdrop: string;
}

export function deriveRoomThemePalette(aesthetic: RoomAesthetic): RoomThemePalette {
  const light = isLightAesthetic(aesthetic);

  if (light) {
    const bg = mixHex('#ECE9E2', aesthetic.wallColor, 0.5);
    const surface = '#FAF9F5';
    const surfaceDeep = '#F2EFE8';
    const accent =
      getRelativeLuminance(aesthetic.accentColor) > 0.45
        ? '#27272A'
        : aesthetic.accentColor;
    const secondaryAccent =
      getRelativeLuminance(aesthetic.secondaryAccentColor) > 0.42
        ? '#52525B'
        : aesthetic.secondaryAccentColor;

    return {
      isLight: true,
      bg,
      surface,
      surfaceDeep,
      accent,
      accentText: '#FAF9F5',
      secondaryAccent,
      border: 'rgba(24, 24, 28, 0.14)',
      borderSubtle: 'rgba(24, 24, 28, 0.08)',
      text: '#18181B',
      mutedText: '#5A5C64',
      hoverBg: 'rgba(24, 24, 28, 0.055)',
      backdrop: 'rgba(24, 24, 28, 0.38)',
    };
  }

  const surface = mixHex('#0E1016', mixHex(aesthetic.floorColor, aesthetic.wallColor, 0.42), 0.72);
  const surfaceDeep = mixHex('#07080C', aesthetic.floorColor, 0.58);
  const bg = mixHex('#050609', aesthetic.floorColor, 0.48);
  const accent =
    getRelativeLuminance(aesthetic.accentColor) < 0.14
      ? mixHex(aesthetic.accentColor, '#C8D0E0', 0.45)
      : aesthetic.accentColor;

  return {
    isLight: false,
    bg,
    surface,
    surfaceDeep,
    accent,
    accentText: getRelativeLuminance(accent) > 0.46 ? '#141518' : '#F4F5F8',
    secondaryAccent: aesthetic.secondaryAccentColor,
    border: hexToRgba(accent, 0.3),
    borderSubtle: 'rgba(255, 255, 255, 0.09)',
    text: '#F0F1F5',
    mutedText: mixHex('#9AA2B2', aesthetic.secondaryAccentColor, 0.2),
    hoverBg: 'rgba(255, 255, 255, 0.055)',
    backdrop: 'rgba(4, 5, 8, 0.74)',
  };
}
