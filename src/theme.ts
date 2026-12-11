// Colors and type taken from the Paper Trail lo-fi prototype.
// Every text/background pair here meets WCAG AA contrast (4.5:1).

export const colors = {
  bg: '#F3F5F8',
  surface: '#FFFFFF',
  ink: '#14213D',
  muted: '#3D4A5C',
  border: '#CBD2DC',
  borderStrong: '#5B6B80',
  primary: '#1F4FA8',
  primarySoft: '#E6ECF6',
  onPrimary: '#FFFFFF',
  warnBg: '#FFF4E5',
  warnBorder: '#C26100',
  warnText: '#8A3B00',
  okBg: '#E8F5EC',
  ok: '#1E6B3A',
  dark: '#0F1626',
  darkPanel: '#26324A',
  darkSurface: '#1E2638',
  highlight: '#FFD25E',
  paper: '#F4F1EA',
} as const;

export const fonts = {
  regular: 'AtkinsonHyperlegible_400Regular',
  bold: 'AtkinsonHyperlegible_700Bold',
} as const;

// Base sizes for the "Standard" text setting. The text-size setting multiplies these,
// and the phone's own accessibility text size applies on top.
export const typeScale = {
  h1: 28,
  h2: 21,
  h3: 18,
  body: 18,
  small: 16,
  caption: 15,
} as const;

export type TextVariant = keyof typeof typeScale;

export const textSizeOptions = [
  { id: 'standard', label: 'Standard', scale: 1 },
  { id: 'large', label: 'Large', scale: 1.17 },
  { id: 'xlarge', label: 'Extra large', scale: 1.33 },
] as const;

export type TextSizeId = (typeof textSizeOptions)[number]['id'];

// Minimum touch target, in points. Matches requirement R9 (>= 44 pt).
export const minTouch = 48;
