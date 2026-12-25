/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import {
  WIN_TILE,
  WIN_TILE_FORMATTED,
  WIN_TARGET_TOOLTIP,
  formatTileLabel,
  formatWithCommas,
  tileLabelFontSize,
} from '../src/engine/win';
import { styleForValue } from '../src/render/colors';
import { bindWinTooltip } from '../src/ui/winTooltip';
import html from '../index.html?raw';

describe('win target 2048³', () => {
  it('equals 8,589,934,592 (2^33)', () => {
    expect(WIN_TILE).toBe(2048 ** 3);
    expect(WIN_TILE).toBe(2 ** 33);
    expect(WIN_TILE).toBe(8_589_934_592);
    expect(WIN_TILE_FORMATTED).toBe('8,589,934,592');
    expect(WIN_TARGET_TOOLTIP).toBe('Win target: 8,589,934,592');
    expect(WIN_TARGET_TOOLTIP).not.toMatch(/\^/);
  });

  it('formats tile labels crisply through 2^12 … 2^33', () => {
    expect(formatTileLabel(2048)).toBe('2048');
    expect(formatTileLabel(4096)).toBe('4096');
    expect(formatTileLabel(65536)).toBe('65536');
    expect(formatTileLabel(1_048_576)).toBe('1.05M');
    expect(formatTileLabel(WIN_TILE)).toBe('8.59B');
    expect(formatWithCommas(WIN_TILE)).toBe('8,589,934,592');

    for (let exp = 12; exp <= 33; exp++) {
      const v = 2 ** exp;
      const label = formatTileLabel(v);
      expect(label.length).toBeGreaterThan(0);
      expect(label).not.toMatch(/NaN|undefined|Infinity/i);
      expect(tileLabelFontSize(label)).toBeGreaterThanOrEqual(34);
      expect(tileLabelFontSize(label)).toBeLessThanOrEqual(118);
    }
  });

  it('provides distinct non-NaN styles for every power from 2^12 to 2^33', () => {
    const seen = new Set<number>();
    for (let exp = 12; exp <= 33; exp++) {
      const style = styleForValue(2 ** exp);
      expect(Number.isFinite(style.color)).toBe(true);
      expect(Number.isFinite(style.emissive)).toBe(true);
      expect(Number.isFinite(style.emissiveIntensity)).toBe(true);
      expect(style.opacity).toBeGreaterThan(0);
      seen.add(style.color);
    }
    // Win tile and mid tiers should not all collapse to one color.
    expect(seen.size).toBeGreaterThan(4);
  });
});

describe('title win tooltip', () => {
  it('HTML ships the tooltip with the formatted win target', () => {
    expect(html).toContain('id="win-tooltip"');
    expect(html).toContain('8,589,934,592');
    expect(html).toContain('id="hud-brand"');
    expect(html).not.toMatch(/2048\^3/);
  });

  it('reveals 8,589,934,592 on show / tap toggle', () => {
    document.body.innerHTML = `
      <button id="hud-brand" aria-expanded="false">2048<sup>3</sup></button>
      <div id="win-tooltip" role="tooltip" hidden>…</div>
    `;
    const brand = document.querySelector<HTMLElement>('#hud-brand')!;
    const tip = document.querySelector<HTMLElement>('#win-tooltip')!;
    const ctl = bindWinTooltip(brand, tip, { coarsePointer: () => true });

    expect(tip.hidden).toBe(true);
    ctl.toggle();
    expect(ctl.isOpen()).toBe(true);
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toBe('Win target: 8,589,934,592');
    expect(brand.getAttribute('aria-expanded')).toBe('true');

    ctl.toggle();
    expect(ctl.isOpen()).toBe(false);
    expect(tip.hidden).toBe(true);
    ctl.dispose();
  });
});
