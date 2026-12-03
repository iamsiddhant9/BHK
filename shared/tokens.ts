/**
 * BHK Design Tokens — Orange, Navy Blue & White Theme.
 */
export const bhkTokens = {
  colors: {
    canvas: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceCard: '#F5F7FA',
    surfaceMuted: '#EDF1F7',
    chipWarm: '#FFF0E8',
    calloutMatch: '#EEF3FA',
    primary: '#E65A24',
    primaryHover: '#CC4A19',
    primarySoft: '#FFF1EB',
    textPrimary: '#0F2442',
    textSecondary: '#4A5B75',
    textMuted: '#6E7D94',
    border: '#D8E0EC',
    borderSubtle: '#EBF0F7',
    verifiedBg: '#E6F4EA',
    verifiedText: '#137333',
    dangerBg: '#FCE8E6',
    dangerText: '#B3261E',
  },
  radii: {
    sm: 6,
    md: 8,
    lg: 12,
    xl: 14,
    xxl: 16,
    pill: 6,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  typography: {
    fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  },
} as const;
