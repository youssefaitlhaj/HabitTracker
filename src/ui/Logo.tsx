import { useEffect } from 'react';
import { APP_NAME } from '@/app/config';
import { cx } from './cx';
import { readToken, tokenColor, useTheme } from './theme';

/**
 * The Ledger mark (docs/brand/ledger-mark*.svg): arches, open book and sprout. Every colour is a theme
 * token, so the mark follows the palette and light / dark mode. At 32 px and below it switches to a
 * simpler drawing (two arches, two book lines, heavier strokes) that stays crisp.
 */

interface Shape {
  arches: string[];
  book: string[];
  archWidth: number;
  bookWidth: number;
  head: number;
}

const BUD = 'M32 46.5 C26.8 43.5 25.6 38.8 26.2 35.2 C28.9 36 31 37.8 32 40.2 C33 37.8 35.1 36 37.8 35.2 C38.4 38.8 37.2 43.5 32 46.5 Z';

const FULL: Shape = {
  arches: ['M5 40 A27 27 0 0 1 59 40', 'M11 40 A21 21 0 0 1 53 40', 'M17 40 A15 15 0 0 1 47 40'],
  book: [
    'M29.5 46.5 C22 42.8 14.5 42 8 43',
    'M30 50.5 C22 46.6 13.5 45.8 6 47.2',
    'M31 54.8 C23 50.8 13 50 4.5 51.6',
    'M34.5 46.5 C42 42.8 49.5 42 56 43',
    'M34 50.5 C42 46.6 50.5 45.8 58 47.2',
    'M33 54.8 C41 50.8 51 50 59.5 51.6',
  ],
  archWidth: 3.2,
  bookWidth: 3,
  head: 2.7,
};

const SMALL: Shape = {
  arches: ['M6 40 A26 26 0 0 1 58 40', 'M17 40 A15 15 0 0 1 47 40'],
  book: ['M29.5 46.5 C22 42.8 14.5 42 7 43.2', 'M31 54 C23 50 13 49.2 4.5 50.8', 'M34.5 46.5 C42 42.8 49.5 42 57 43.2', 'M33 54 C41 50 51 49.2 59.5 50.8'],
  archWidth: 5,
  bookWidth: 4.6,
  head: 3.4,
};

const shapeFor = (size: number): Shape => (size <= 32 ? SMALL : FULL);

interface Colors {
  arch: string;
  book: string;
  bud: string;
}

/** `auto` sits on the page; `dark` sits on the always-dark brand panel (bg-cask). Both follow the palette. */
const TOKENS: Record<'auto' | 'dark', Record<keyof Colors, string>> = {
  auto: { arch: 'logo-arch', book: 'logo-book', bud: 'logo-bud' },
  dark: { arch: 'amber', book: 'on-cask', bud: 'amber-deep' },
};

interface LogoProps {
  size?: number;
  tone?: keyof typeof TOKENS;
  decorative?: boolean;
}

export function LogoMark({ size = 40, tone = 'auto', decorative = true }: LogoProps) {
  const t = TOKENS[tone];
  const shape = shapeFor(size);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : `${APP_NAME} logo`}
    >
      <g fill="none" stroke={tokenColor(t.arch)} strokeWidth={shape.archWidth} strokeLinecap="round">
        {shape.arches.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g fill="none" stroke={tokenColor(t.book)} strokeWidth={shape.bookWidth} strokeLinecap="round">
        {shape.book.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path d={BUD} fill={tokenColor(t.bud)} />
      <circle cx="32" cy="30.8" r={shape.head} fill={tokenColor(t.arch)} />
    </svg>
  );
}

export function Wordmark({ tone = 'auto', size = 40, className }: Omit<LogoProps, 'decorative'> & { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} tone={tone} />
      <span className={cx('font-display text-2xl font-semibold tracking-tight', tone === 'dark' ? 'text-on-cask' : 'text-ink')}>
        {APP_NAME}
      </span>
    </span>
  );
}

/** The small mark on a rounded tile, as a standalone SVG file (browser-tab icon). */
export function faviconSvg(c: Colors & { tile: string }): string {
  const s = SMALL;
  const strokes = (paths: string[], color: string, width: number) =>
    `<g fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round">${paths.map((d) => `<path d="${d}"/>`).join('')}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${c.tile}"/>` +
    `<g transform="translate(4 2) scale(.875)">${strokes(s.arches, c.arch, s.archWidth)}${strokes(s.book, c.book, s.bookWidth)}` +
    `<path d="${BUD}" fill="${c.bud}"/><circle cx="32" cy="30.8" r="${s.head}" fill="${c.arch}"/></g></svg>`
  );
}

/** Keeps the browser-tab icon in the current palette and mode. Renders nothing. */
export function ThemedFavicon() {
  const { palette, resolved } = useTheme();
  useEffect(() => {
    const colors = { arch: readToken('logo-arch'), book: readToken('logo-book'), bud: readToken('logo-bud'), tile: readToken('surface') };
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
    if (!link || !colors.arch) return; // styles not loaded (tests): keep the static icon
    link.href = `data:image/svg+xml,${encodeURIComponent(faviconSvg(colors))}`;
  }, [palette, resolved]);
  return null;
}
