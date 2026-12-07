import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { faviconSvg, LogoMark } from './Logo';
import { ThemeProvider, useTheme } from './theme';

describe('logo', () => {
  beforeEach(() => localStorage.clear());

  it('draws the full mark at normal sizes and the simple one when small', () => {
    const arches = (size: number) => render(<LogoMark size={size} />).container.querySelector('g')!.children.length;
    expect(arches(40)).toBe(3);
    expect(arches(24)).toBe(2);
  });

  it('colours the mark from theme tokens', () => {
    const svg = render(<LogoMark />).container.querySelector('svg')!;
    expect(svg.querySelector('g')!.getAttribute('stroke')).toBe('rgb(var(--logo-arch))');
    expect(svg.querySelector('circle')!.getAttribute('fill')).toBe('rgb(var(--logo-arch))');
  });

  it('builds a tab icon in the given colours', () => {
    const svg = faviconSvg({ arch: 'rgb(1,2,3)', book: 'rgb(4,5,6)', bud: 'rgb(7,8,9)', tile: 'rgb(10,11,12)' });
    for (const c of ['rgb(1,2,3)', 'rgb(4,5,6)', 'rgb(7,8,9)', 'rgb(10,11,12)']) expect(svg).toContain(c);
  });

  it('saves the palette and applies it to the page', () => {
    let api: ReturnType<typeof useTheme> | undefined;
    function Probe() {
      api = useTheme();
      return null;
    }
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(document.documentElement.dataset.palette).toBe('oat');
    act(() => api!.setPalette('indigo'));
    expect(document.documentElement.dataset.palette).toBe('indigo');
    expect(localStorage.getItem('ledger.palette')).toBe('indigo');
    act(() => api!.setPalette('oat'));
    expect(localStorage.getItem('ledger.palette')).toBeNull();
  });
});
