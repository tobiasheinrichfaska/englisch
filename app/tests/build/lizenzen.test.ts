import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import config from '../../vite.config';
import { mitLizenzen } from '../../src/build/lizenzen.ts';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const TMP = fileURLToPath(new URL('../../../.tmp/', import.meta.url));
const paket = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')) as { dependencies: Record<string, string> };

/** What the build leaves on disk for this page (the last step of vite.config.ts). */
function gebaut(html: string): string {
  const plugin = (config.plugins ?? [])
    .flat()
    .find((p) => (p as Plugin | undefined)?.name === 'content-security-policy') as Plugin;
  mkdirSync(TMP, { recursive: true });
  const dir = mkdtempSync(join(TMP, 'lizenzen-'));
  try {
    writeFileSync(join(dir, 'index.html'), html);
    const schreiben = plugin.writeBundle as unknown as (output: { dir: string }, bundle: object) => void;
    schreiben({ dir }, { 'index.html': { type: 'asset', fileName: 'index.html' } });
    return readFileSync(join(dir, 'index.html'), 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The minifier drops all licence comments; the published page is the only copy people get.
describe('licence notices in the built page', () => {
  const seite = '<!doctype html>\n<html><head><meta charset="UTF-8" /></head><body><script>1</script></body></html>\n';
  const html = gebaut(seite);
  const hinweise = html.slice(html.indexOf('<!--'));

  it('names every built-in library, the dependencies of the dependencies too', () => {
    for (const name of [...Object.keys(paket.dependencies), 'scheduler']) {
      expect(hinweise).toMatch(new RegExp(`^${name} \\d+\\.\\d+\\.\\d+`, 'm'));
    }
  });

  it('carries the copyright lines and the licence texts', () => {
    expect(hinweise).toContain('Copyright (c) Meta Platforms, Inc. and affiliates.');
    expect(hinweise).toContain('Copyright (c) 2009 Kazuhiko Arase');
    expect(hinweise).toContain('Permission is hereby granted, free of charge');
    expect(hinweise).toContain('Apache License');
    expect(hinweise).toContain('END OF TERMS AND CONDITIONS');
  });

  it('stands in one comment after the page, which stays as it was', () => {
    expect(html.indexOf('<!--')).toBeGreaterThan(html.indexOf('</html>'));
    expect(hinweise.indexOf('-->')).toBe(hinweise.trimEnd().length - 3);
    expect(html).toContain('<script>1</script></body></html>');
  });
});

describe('the comment guard of mitLizenzen', () => {
  it.each(['text --> more', 'text --!> more'])('refuses a licence text that would end the comment: %s', (text) => {
    expect(() => mitLizenzen('<html></html>', text)).toThrow('would end the HTML comment');
  });

  it('accepts a text with dashes that do not end a comment', () => {
    expect(mitLizenzen('<html></html>', 'a -- b - c')).toContain('a -- b - c');
  });
});
