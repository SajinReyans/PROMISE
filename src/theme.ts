// Tokens lifted from reference.html (PROMISE). One palette, one type face, square corners.
export const colors = {
  void: '#09090D',
  charcoal: '#17151D',
  plum: '#281322',
  rose: '#E83E85',
  magenta: '#B81760',
  silver: '#E8E5EC',
  muted: '#96909F',
  aura: '#FF75B5',
  statusGreen: '#5A7365',
  statusAmber: '#9E7448',
  hairline: 'rgba(232, 229, 236, 0.09)',
  pressed: 'rgba(232, 229, 236, 0.04)',
  overlay: 'rgba(9, 9, 13, 0.8)',
} as const;

export const fonts = {
  display: 'BebasNeue',
} as const;

// Bebas Neue is caps-only and narrow, so sizes run larger than a normal UI face.
export const type = {
  micro: { fontSize: 12, letterSpacing: 1.4, lineHeight: 15 },
  caption: { fontSize: 14, letterSpacing: 1.1, lineHeight: 18 },
  body: { fontSize: 17, letterSpacing: 0.9, lineHeight: 21 },
  bodyLg: { fontSize: 20, letterSpacing: 1, lineHeight: 24 },
  title: { fontSize: 24, letterSpacing: 1.4, lineHeight: 27 },
  h1: { fontSize: 36, letterSpacing: 1.8, lineHeight: 38 },
  hero: { fontSize: 60, letterSpacing: 1, lineHeight: 60 },
} as const;

export type TypeVariant = keyof typeof type;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const hit = 44; // minimum touch target
export const radius = 0; // the reference uses square corners everywhere
