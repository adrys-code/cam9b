// Palette A "Bosc". Change the brand colours here only.
export const colors = {
  primary: '#1f3a2e',
  bg: '#eef2ee',
  surface: '#ffffff',
  accent: '#e07a2e',
  onAccent: '#1b1b1b',
  accentText: '#9a4a12',
  onPrimary: '#eef2ee',
  mutedOnPrimary: '#b9cfc1',
  tint: '#dfe8e1',
  border: '#d3ded6',
  body: '#18261e',
  sub: '#45574d',
  danger: '#b42318',
  success: '#1f7a45',
} as const;

export const fonts = {
  heading: 'SpaceGrotesk_700Bold',
  headingMedium: 'SpaceGrotesk_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
} as const;

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const tokens = { colors, fonts, radius, space };
export type Tokens = typeof tokens;
