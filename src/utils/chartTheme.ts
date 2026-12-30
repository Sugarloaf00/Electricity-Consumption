export interface ChartAccents {
  /** kWh usage bars/area & Value Used comparison bars */
  usage: string;
  /** R usage bars/area, recorded meter balance & Monthly Paid bars */
  paid: string;
  /** Projected run-out line & Cost per kWh by Purchase line */
  rate: string;
}

export interface ResolvedChartColors {
  grid: string;
  axisTick: string;
  cursorFill: string;
  usage: string;
  usageText: string;
  paid: string;
  paidText: string;
  balance: string;
  forecast: string;
  rate: string;
  rateText: string;
  avgLine: string;
}

export interface ChartAccentPreset {
  id: string;
  name: string;
  description: string;
  accents: ChartAccents;
}

export const DEFAULT_CHART_ACCENTS: ChartAccents = {
  usage: '#0284C7',
  paid: '#059669',
  rate: '#D97706',
};

export const CHART_ACCENT_PRESETS: ReadonlyArray<ChartAccentPreset> = [
  {
    id: 'default',
    name: 'Classic',
    description: 'Sky, emerald & amber',
    accents: { ...DEFAULT_CHART_ACCENTS },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Cobalt, teal & terracotta',
    accents: {
      usage: '#2563EB',
      paid: '#0F766E',
      rate: '#C2410C',
    },
  },
  {
    id: 'botanical',
    name: 'Botanical',
    description: 'Teal, pine & ochre',
    accents: {
      usage: '#0D9488',
      paid: '#15803D',
      rate: '#A16207',
    },
  },
  {
    id: 'plum',
    name: 'Plum & Slate',
    description: 'Violet, ocean & crimson',
    accents: {
      usage: '#7C3AED',
      paid: '#0369A1',
      rate: '#BE123C',
    },
  },
  {
    id: 'colorblind-safe',
    name: 'High Contrast',
    description: 'Colorblind-friendly palette',
    accents: {
      usage: '#0072B2',
      paid: '#009E73',
      rate: '#D55E00',
    },
  },
];

export const ACCENT_SWATCHES: Record<keyof ChartAccents, ReadonlyArray<string>> = {
  usage: ['#0284C7', '#2563EB', '#0072B2', '#0D9488', '#7C3AED', '#4F46E5'],
  paid: ['#059669', '#0F766E', '#15803D', '#009E73', '#0369A1', '#16A34A'],
  rate: ['#D97706', '#C2410C', '#D55E00', '#BE123C', '#9333EA', '#A16207'],
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return fallback;
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function sanitizeChartAccents(input: unknown): ChartAccents {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_CHART_ACCENTS };
  }
  const obj = input as Partial<Record<keyof ChartAccents, unknown>>;
  return {
    usage: normalizeHexColor(obj.usage, DEFAULT_CHART_ACCENTS.usage),
    paid: normalizeHexColor(obj.paid, DEFAULT_CHART_ACCENTS.paid),
    rate: normalizeHexColor(obj.rate, DEFAULT_CHART_ACCENTS.rate),
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex, '#0284C7').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** Relative WCAG luminance in [0, 1] */
export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Ensures text rendered on white/cream surfaces remains readable (~4.5:1+ contrast)
 * even if the user picks a bright custom color via the color picker.
 */
export function deriveReadableTextColor(hex: string): string {
  const normalized = normalizeHexColor(hex, '#0284C7');
  let [r, g, b] = hexToRgb(normalized);
  // Darken gently until luminance <= 0.22 (strong contrast on #FFFFFF / #F6F6F3)
  let guard = 0;
  while (getRelativeLuminance(rgbToHex(r, g, b)) > 0.22 && guard < 12) {
    r *= 0.84;
    g *= 0.84;
    b *= 0.84;
    guard += 1;
  }
  return rgbToHex(r, g, b);
}

export function resolveChartColors(accents?: Partial<ChartAccents>): ResolvedChartColors {
  const safe = sanitizeChartAccents(accents);
  return {
    grid: 'rgba(17, 19, 21, 0.08)',
    axisTick: '#5B616A',
    cursorFill: 'rgba(17, 19, 21, 0.04)',
    usage: safe.usage,
    usageText: deriveReadableTextColor(safe.usage),
    paid: safe.paid,
    paidText: deriveReadableTextColor(safe.paid),
    balance: safe.paid,
    forecast: safe.rate,
    rate: safe.rate,
    rateText: deriveReadableTextColor(safe.rate),
    avgLine: '#64748B',
  };
}

export function matchAccentPresetId(accents: ChartAccents): string | null {
  const safe = sanitizeChartAccents(accents);
  const found = CHART_ACCENT_PRESETS.find(
    (p) =>
      p.accents.usage.toUpperCase() === safe.usage &&
      p.accents.paid.toUpperCase() === safe.paid &&
      p.accents.rate.toUpperCase() === safe.rate
  );
  return found ? found.id : null;
}

export function isDefaultChartAccents(accents: ChartAccents): boolean {
  return matchAccentPresetId(accents) === 'default';
}
