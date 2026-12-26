import { ElectricityEntry } from '../types/energy';

const KEYS = {
  ENTRIES: 'kragverbruik_entries_v1',
  THEME: 'kragverbruik_theme',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadEntries(): ElectricityEntry[] {
  const parsed = safeReadJson<unknown>(KEYS.ENTRIES, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object'
    )
    .map((item) => {
      const entryType = item.type === 'reading' ? ('reading' as const) : ('purchase' as const);
      const rawMeter =
        typeof item.meterReading === 'number' && Number.isFinite(item.meterReading)
          ? item.meterReading
          : undefined;
      return {
        id: String(item.id || `entry-${Date.now()}`),
        type: entryType,
        date: String(item.date || ''),
        kwh: Number(item.kwh) || 0,
        cost: Number(item.cost) || 0,
        meterReading: entryType === 'reading' ? Math.max(0, rawMeter ?? 0) : undefined,
        createdAt: String(item.createdAt || new Date().toISOString()),
        updatedAt: String(item.updatedAt || new Date().toISOString()),
      };
    })
    .filter(
      (e) =>
        /^\d{4}-\d{2}-\d{2}$/.test(e.date) &&
        ((e.type === 'reading' && (e.meterReading ?? 0) >= 0) || (e.kwh > 0 && e.cost >= 0))
    );
}

export function saveEntries(entries: ElectricityEntry[]): void {
  try {
    window.localStorage.setItem(KEYS.ENTRIES, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(KEYS.THEME);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore
  }
  return 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(KEYS.THEME, theme);
  } catch {
    // Ignore
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
