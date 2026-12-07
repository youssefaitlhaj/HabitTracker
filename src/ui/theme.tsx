import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Light / dark / system mode plus a colour palette, both remembered per device. They are written to
 * <html data-theme> and <html data-palette>, which switch every colour token in index.css.
 * (index.html repeats the first lines of this logic inline so the first paint has no flash.)
 */

export type ThemeChoice = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export const PALETTES = ['oat', 'graphite', 'sage', 'indigo'] as const;
export type Palette = (typeof PALETTES)[number];

/** Name and preview colours (page, accent) of each palette in each mode, for the picker in Settings. */
export const PALETTE_INFO: Record<Palette, { label: string; preview: Record<ResolvedTheme, [string, string]> }> = {
  oat: { label: 'Oat', preview: { light: ['#F4EEE2', '#A0521D'], dark: ['#17100B', '#E0973F'] } },
  graphite: { label: 'Graphite', preview: { light: ['#F4F4F5', '#B45309'], dark: ['#0F1012', '#F2A25C'] } },
  sage: { label: 'Sage', preview: { light: ['#F1F4EE', '#2E6A4E'], dark: ['#0E1411', '#7CCB9E'] } },
  indigo: { label: 'Indigo', preview: { light: ['#F3F4FB', '#4F5BD5'], dark: ['#0D0F1C', '#8E9BFF'] } },
};

const STORAGE_KEY = 'ledger.theme';
const PALETTE_KEY = 'ledger.palette';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function readThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
  return choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;
}

export function readPalette(): Palette {
  try {
    const saved = localStorage.getItem(PALETTE_KEY);
    return PALETTES.find((p) => p === saved) ?? 'oat';
  } catch {
    return 'oat';
  }
}

function remember(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage unavailable: the choice still applies until the page reloads
  }
}

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

function apply(theme: ResolvedTheme, palette: Palette): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.palette = palette;
  const paper = readToken('paper');
  if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
}

/** A token's current value as a CSS colour (comma form, so SVG files accept it too); '' if styles aren't loaded. */
export function readToken(name: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  return raw ? `rgb(${raw.split(/\s+/).join(',')})` : '';
}

/** CSS colour for a token, for SVG attributes that can't take a class. */
export const tokenColor = (name: string): string => `rgb(var(--${name}))`;

interface ThemeApi {
  choice: ThemeChoice;
  resolved: ResolvedTheme;
  setChoice: (choice: ThemeChoice) => void;
  palette: Palette;
  setPalette: (palette: Palette) => void;
}

const ThemeContext = createContext<ThemeApi | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(readThemeChoice);
  const [palette, setPaletteState] = useState<Palette>(readPalette);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(DARK_QUERY);
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const resolved = resolveTheme(choice, systemDark);
  // Layout effect: the attributes are set before any passive effect (ThemedFavicon) reads the tokens.
  useLayoutEffect(() => apply(resolved, palette), [resolved, palette]);

  const setChoice = useCallback((next: ThemeChoice) => {
    remember(STORAGE_KEY, next === 'system' ? null : next);
    setChoiceState(next);
  }, []);

  const setPalette = useCallback((next: Palette) => {
    remember(PALETTE_KEY, next === 'oat' ? null : next);
    setPaletteState(next);
  }, []);

  const api = useMemo(() => ({ choice, resolved, setChoice, palette, setPalette }), [choice, resolved, setChoice, palette, setPalette]);
  return <ThemeContext.Provider value={api}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeApi {
  const api = useContext(ThemeContext);
  if (!api) throw new Error('useTheme must be used inside <ThemeProvider>');
  return api;
}
