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
    return { r: 4, g: 10, b: 71 };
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
  return Number.isNaN(parsed) ? 0x040a47 : parsed;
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
    const bg = mixHex('#FFFFFF', aesthetic.wallColor, 0.35);
    const surface = '#FFFFFF';
    const surfaceDeep = '#FCFCFA';
    const accent =
      getRelativeLuminance(aesthetic.accentColor) > 0.45
        ? '#18181B'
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
      accentText: '#FFFFFF',
      secondaryAccent,
      border: 'rgba(20, 20, 24, 0.14)',
      borderSubtle: 'rgba(20, 20, 24, 0.08)',
      text: '#141417',
      mutedText: '#62646D',
      hoverBg: 'rgba(20, 20, 24, 0.045)',
      backdrop: 'rgba(24, 24, 28, 0.36)',
    };
  }

  const surface = mixHex(aesthetic.floorColor, aesthetic.wallColor, 0.36);
  const surfaceDeep = mixHex('#010206', aesthetic.floorColor, 0.72);
  const bg = mixHex('#010105', aesthetic.floorColor, 0.55);

  return {
    isLight: false,
    bg,
    surface,
    surfaceDeep,
    accent: aesthetic.accentColor,
    accentText: '#EDF2FC',
    secondaryAccent: aesthetic.secondaryAccentColor,
    border: hexToRgba(aesthetic.accentColor, 0.34),
    borderSubtle: 'rgba(255, 255, 255, 0.1)',
    text: '#EDF2FC',
    mutedText: mixHex('#8E9BB5', aesthetic.secondaryAccentColor, 0.2),
    hoverBg: 'rgba(255, 255, 255, 0.06)',
    backdrop: 'rgba(0, 0, 0, 0.72)',
  };
}
