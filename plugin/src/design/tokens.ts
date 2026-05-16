/**
 * Goldmine design tokens — TypeScript source of truth.
 *
 * Mirrors tokens.css. Use this module from JSX when you need typed
 * access to a token (e.g., `style={{ color: getPalette(theme).inkSoft }}`),
 * or when computing a value in JS (e.g., a canvas pin rendered to the
 * main thread that draws to the SVG layer in Figma).
 *
 * Theme switching is driven by CSS — call `applyTheme(mode)` to set
 * `document.documentElement.dataset.theme` and let CSS variables cascade.
 */

export type ThemeMode = 'light' | 'dark';
export type TagName = 'butter' | 'peach' | 'sage' | 'sky' | 'lilac';

export interface TagColors {
  /** Pastel fill — pin background, chip background, callout background. */
  bg: string;
  /** Darker colored stroke — pin edge, border on active state. */
  edge: string;
  /** Dark text color that sits legibly on the pastel fill. */
  ink: string;
}

export interface ThemePalette {
  // Surfaces
  bg: string;
  bgDeep: string;
  surface: string;
  surfaceSoft: string;

  // Ink
  ink: string;
  inkSoft: string;
  muted: string;
  whisper: string;

  // Lines
  line: string;
  lineSoft: string;

  // Tag system
  tags: Record<TagName, TagColors>;

  // Semantic — danger
  danger: string;
  dangerEdge: string;
  dangerSoft: string;

  // Cursor halo base (overridden per tag at runtime via CSS vars)
  cursorGlow: string;

  // Shadows
  shadows: {
    sm: string;
    md: string;
    lg: string;
  };
}

export const palettes: Record<ThemeMode, ThemePalette> = {
  light: {
    bg:          '#FBF8F3',
    bgDeep:      '#F4EFE5',
    surface:     '#FFFFFF',
    surfaceSoft: '#FBF8F3',
    ink:         '#2E2620',
    inkSoft:     '#5F5648',
    muted:       '#9A8E7E',
    whisper:     '#B5A797',
    line:        '#EDE6DB',
    lineSoft:    '#F4EFE5',
    tags: {
      butter: { bg: '#FFE9A3', edge: '#E8C76A', ink: '#523708' },
      peach:  { bg: '#FFD6A8', edge: '#E0966C', ink: '#522A0C' },
      sage:   { bg: '#C8E2C0', edge: '#7FB373', ink: '#1F3D19' },
      sky:    { bg: '#BFD8F0', edge: '#6F9CC9', ink: '#143352' },
      lilac:  { bg: '#D9CCF0', edge: '#9D85C7', ink: '#361F5C' },
    },
    danger:     '#C8584A',
    dangerEdge: '#F0C3BC',
    dangerSoft: '#FBE4E0',
    cursorGlow: 'rgba(232,199,106,0.35)',
    shadows: {
      sm: '0 1px 2px rgba(80,60,30,0.04), 0 2px 6px rgba(80,60,30,0.04)',
      md: '0 1px 2px rgba(80,60,30,0.04), 0 4px 12px rgba(80,60,30,0.05)',
      lg: '0 4px 8px rgba(80,60,30,0.05), 0 12px 28px rgba(80,60,30,0.08)',
    },
  },
  dark: {
    bg:          '#1F1B17',
    bgDeep:      '#161311',
    surface:     '#2A2520',
    surfaceSoft: '#332D27',
    ink:         '#F2EAD8',
    inkSoft:     '#C9BFA9',
    muted:       '#8A8074',
    whisper:     '#6B6258',
    line:        '#3D362F',
    lineSoft:    '#2F2A24',
    tags: {
      butter: { bg: '#F0CE6F', edge: '#B8932F', ink: '#2A1F08' },
      peach:  { bg: '#F5B584', edge: '#B5754A', ink: '#2A1408' },
      sage:   { bg: '#A8CD9D', edge: '#5E8F52', ink: '#142A0E' },
      sky:    { bg: '#94B5D9', edge: '#4F7BAA', ink: '#0E2944' },
      lilac:  { bg: '#B89FD9', edge: '#7A5FAE', ink: '#28184A' },
    },
    danger:     '#E08577',
    dangerEdge: '#6E2D20',
    dangerSoft: '#4A2018',
    cursorGlow: 'rgba(240,206,111,0.12)',
    shadows: {
      sm: '0 1px 2px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.3)',
      md: '0 1px 2px rgba(0,0,0,0.4), 0 6px 18px rgba(0,0,0,0.4)',
      lg: '0 4px 12px rgba(0,0,0,0.5), 0 16px 36px rgba(0,0,0,0.5)',
    },
  },
};

/** Stable across themes — white text on dark filled buttons. */
export const ON_FILL = '#FFFFFF';

/** Per-tag cursor halo. Used by note-row::after via CSS attribute selector. */
export const cursorGlowByTag: Record<ThemeMode, Record<TagName, string>> = {
  light: {
    butter: 'rgba(232,199,106,0.35)',
    peach:  'rgba(255,214,168,0.35)',
    sage:   'rgba(200,226,192,0.35)',
    sky:    'rgba(191,216,240,0.35)',
    lilac:  'rgba(217,204,240,0.35)',
  },
  dark: {
    butter: 'rgba(240,206,111,0.12)',
    peach:  'rgba(245,181,132,0.12)',
    sage:   'rgba(168,205,157,0.12)',
    sky:    'rgba(148,181,217,0.12)',
    lilac:  'rgba(184,159,217,0.12)',
  },
};

export const type = {
  family: {
    sans: "'DM Sans', system-ui, -apple-system, sans-serif",
    mono: "'DM Mono', ui-monospace, SFMono-Regular, monospace",
  },
  size: {
    /** 10px — eyebrow / micro caps */
    xs2: '10px',
    /** 11px — chip, meta */
    xs: '11px',
    /** 12px — panel-sub, button text */
    sm: '12px',
    /** 13px — body, note text, primary CTA */
    base: '13px',
    /** 14px — h3, inline pin number */
    md: '14px',
    /** 15px — empty-state title */
    lg: '15px',
    /** 16px — h2, brand wordmark inline */
    xl: '16px',
    /** 18px — onboarding step title */
    xl2: '18px',
    /** 24px — section title */
    xl3: '24px',
    /** 44px — page-level display, brand on hero */
    display: '44px',
  },
  weight: {
    regular: 400,
    medium: 500,
    bold: 600,
  },
  lineHeight: {
    tight: 1.3,
    normal: 1.55,
    relaxed: 1.65,
  },
} as const;

export const space = {
  '1':  '4px',
  '2':  '6px',
  '3':  '8px',
  '4': '10px',
  '5': '12px',
  '6': '14px',
  '7': '16px',
  '8': '20px',
  '9': '24px',
} as const;

export const radius = {
  /** 4px — canvas frame stub, hard-cornered surfaces */
  sm: '4px',
  /** 6px — image inside lightbox */
  md: '6px',
  /** 10px — attach row, image thumb */
  lg: '10px',
  /** 12px — composer, error banner */
  xl: '12px',
  /** 14px — note row, plugin shell */
  '2xl': '14px',
  /** 18px — outer mockup frame, lightbox shell */
  '3xl': '18px',
  /** 999px — buttons, chips, pins */
  pill: '999px',
} as const;

export const motion = {
  /** Durations in milliseconds. */
  duration: {
    /** 80ms — squash-stretch on primary button press. */
    press: 80,
    /** 160ms — hover lift, ghost-pill, action-btn. */
    fast: 160,
    /** 200ms — default transition (opacity, color, border). */
    base: 200,
    /** 260ms — note-row hover, pin peel, spring-based. */
    slow: 260,
    /** 400ms — confetti scatter, image transitions. */
    slower: 400,
    /** 2800ms — empty-state loop, onboarding hero rings. */
    loop: 2800,
  },
  easing: {
    /** Standard ease-out — most transitions. */
    out: 'cubic-bezier(0.4, 0, 0.4, 1)',
    /** Springy overshoot — hover lifts, pin peels. */
    spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    /** Squash-stretch on button press. */
    press: 'cubic-bezier(0.5, 0, 0.5, 2)',
    /** Confetti deceleration after launch. */
    outBack: 'cubic-bezier(0.18, 0.85, 0.32, 1)',
  },
} as const;

/** Cursor-halo shimmer specification.
 *  This is the signature interactive moment. Implementation is a 220×220
 *  SVG turbulence pattern color-shifted to warm cream pixels with
 *  noise-modulated alpha, masked to a 260px radial centered on the cursor.
 */
export const shimmer = {
  glowRadius: 260,
  mask: { fadeStart: '5%', fadeEnd: '55%' },
  noise: {
    baseFrequency: 2.4,
    octaves: 2,
    seed: 8,
    tileSize: 220,
    /** Warm cream RGB — replaces pure white from the v2.4 prototype. */
    pixelColor: { r: 1, g: 0.92, b: 0.78 },
    /** Alpha = noise R × this multiplier. Max alpha 0.35. */
    alphaMultiplier: 0.35,
  },
  blendMode: 'screen',
} as const;

export const pin = {
  /** Inline pin shown inside the plugin panel note rows. */
  inline: {
    size: 32,
    haloWidth: 2,
    numFontSize: 14,
    numWeight: 500,
  },
  /** Canvas pin rendered next to the attached element in the Figma file. */
  canvas: {
    size: 40,
    haloWidth: 3,
    numFontSize: 16,
    numWeight: 600,
  },
} as const;

/** Apply a theme to the document root. Call when Figma color mode changes. */
export function applyTheme(mode: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = mode;
  }
}

/** Convenience accessor — get the active palette for a given theme. */
export function getPalette(mode: ThemeMode): ThemePalette {
  return palettes[mode];
}
