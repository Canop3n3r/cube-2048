import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import manifestRaw from '../public/manifest.webmanifest?raw';
import viteConfig from '../vite.config.ts?raw';

describe('2048³ brand', () => {
  it('uses Unicode 2048³ in document title and meta (never caret)', () => {
    expect(html).toContain('<title>2048³</title>');
    expect(html).toContain('content="2048³"');
    expect(html).toContain('property="og:title" content="2048³"');
    expect(html).not.toMatch(/2048\^3/);
    expect(html).not.toContain('Cube 2048');
    expect(html).not.toContain('CUBE 2048');
  });

  it('renders HUD brand as 2048 with a real <sup>3</sup>', () => {
    expect(html).toMatch(/class="hud-brand"[^>]*>\s*2048<sup>3<\/sup>/);
  });

  it('updates the web manifest display name to 2048³', () => {
    const manifest = JSON.parse(manifestRaw);
    expect(manifest.name).toBe('2048³');
    expect(manifest.short_name).toBe('2048³');
    expect(manifest.description).toContain('2048³');
    expect(manifestRaw).not.toMatch(/2048\^3/);
  });

  it('keeps the Vite base path /cube-2048/ unchanged', () => {
    expect(viteConfig).toContain("base: '/cube-2048/'");
  });
});
