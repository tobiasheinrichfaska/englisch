import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import type { Plugin } from 'vite';
import { withCsp } from './src/build/csp.ts';
import { lizenzHinweise, mitLizenzen } from './src/build/lizenzen.ts';

/**
 * The Content-Security-Policy with the hashes of what the single-file step inlined — applied to the
 * written file, because that step inlines during generateBundle after the other plugins. The page
 * opens no connection (connect-src 'none'); its MP3 files load as media from its own folder.
 * The same step appends the licence notices of the built-in libraries to the page.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    writeBundle: (output, bundle) => {
      const hinweise = lizenzHinweise(fileURLToPath(new URL('.', import.meta.url)));
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.fileName.endsWith('.html') || !output.dir) continue;
        const path = join(output.dir, file.fileName);
        writeFileSync(path, mitLizenzen(withCsp(readFileSync(path, 'utf8')), hinweise));
      }
    },
  };
}

export default defineConfig({
  base: './',
  // public/vorlesen/*.mp3 (tools/vorlesen.py) is copied next to the page as dist/vorlesen/.
  publicDir: 'public',
  plugins: [react(), viteSingleFile(), contentSecurityPolicy()],
  build: {
    target: 'safari15.4',
    outDir: 'dist',
    // The preload polyfill uses fetch(), which the CSP forbids — everything is inlined anyway
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 5000,
  },
  server: { port: 5178, strictPort: true },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    pool: 'forks',
    globals: true,
    // the MP3 guard stats thousands of files and the random-run test is long; 5 s can be too short
    testTimeout: 60_000,
  },
});
