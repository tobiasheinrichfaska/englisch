import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_CSP, cspFor, withCsp } from '../../src/build/csp';

const index = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

describe('Content-Security-Policy of the single file', () => {
  it('no style attribute in the page (regression: <body style> was refused by the CSP)', () => {
    expect(index).not.toMatch(/\sstyle\s*=/i);
  });

  it("without inline <style> the policy says 'none', never an empty list", () => {
    expect(cspFor(["'sha256-x'"], [])).toContain("style-src 'none'");
    expect(cspFor(["'sha256-x'"], ["'sha256-y'"])).toContain("style-src 'sha256-y'");
  });

  // Installable: from its own folder exactly what installing needs, nothing more.
  it('the app: no network; sound, manifest, icons and the service worker only from its own place', () => {
    expect(APP_CSP).toEqual({ connect: [], serviceWorker: true, manifest: true });
    // The whole policy, so that any widening fails here.
    expect(cspFor(["'sha256-x'"], [])).toBe(
      [
        "default-src 'none'",
        "script-src 'sha256-x'",
        "style-src 'none'",
        "img-src 'self' data: blob:",
        'font-src data:',
        "media-src 'self'",
        "connect-src 'none'",
        "worker-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; '),
    );
  });

  it('worker, manifest and own images stay closed for a build that does not ask for them', () => {
    const policy = cspFor(["'sha256-x'"], [], { connect: [], serviceWorker: false, manifest: false });
    expect(policy).toContain("worker-src 'none'");
    expect(policy).toContain('img-src data: blob:;');
    expect(policy).not.toContain('manifest-src');
  });

  it('the policy stands before the manifest and icon links (a meta policy covers what follows it)', () => {
    const seite = index.replace(
      /<script type="module" src="[^"]*"><\/script>/,
      '<script type="module">1</script>',
    );
    const gebaut = withCsp(seite);
    const policy = gebaut.indexOf('http-equiv="Content-Security-Policy"');
    expect(policy).toBeGreaterThan(0);
    expect(policy).toBeLessThan(gebaut.indexOf('rel="manifest"'));
    expect(policy).toBeLessThan(gebaut.indexOf('rel="apple-touch-icon"'));
    expect(gebaut).toContain("manifest-src 'self'");
  });

  it('the script hash in the policy is the SHA-256 (base64) of the inline script, computed independently', () => {
    const skript = 'console.log("x");';
    const html = `<html><head><meta charset="UTF-8" /></head><body><script>${skript}</script></body></html>`;
    const erwartet = createHash('sha256').update(skript, 'utf8').digest('base64');
    expect(withCsp(html)).toContain(`script-src 'sha256-${erwartet}'`);
  });

  it('refuses a page loading a script from outside', () => {
    const html = '<html><head><meta charset="UTF-8" /></head><body><script src="https://x/y.js"></script></body></html>';
    expect(() => withCsp(html)).toThrow('loads a script from outside');
  });

  describe('refuses a page it must not wrap', () => {
    const kopf = '<meta charset="UTF-8" />';
    const seite = (extra = '', skript = '<script type="module">1</script>', zeichen = kopf) =>
      `<html><head>${zeichen}${extra}</head><body>${skript}</body></html>`;

    it('accepts the plain page (so the refusals below are not just a broken fixture)', () => {
      expect(withCsp(seite())).toContain('http-equiv="Content-Security-Policy"');
    });

    it('a stylesheet link', () => {
      expect(() => withCsp(seite('<link rel="stylesheet" href="a.css">'))).toThrow('stylesheet from outside');
    });

    it('a policy that is already there', () => {
      const schon = '<meta http-equiv="Content-Security-Policy" content="default-src *">';
      expect(() => withCsp(seite(schon))).toThrow('already has a Content-Security-Policy');
    });

    it('no inline script', () => {
      expect(() => withCsp(seite('', ''))).toThrow('no inline script');
    });

    it('no <meta charset>', () => {
      expect(() => withCsp(seite('', undefined, ''))).toThrow('no <meta charset>');
    });
  });

  describe('index.html (source of the built page)', () => {
    it('fills the whole screen, refers to nobody, requests no favicon, says German', () => {
      expect(index).toContain('<html lang="de">');
      expect(index).toMatch(/<meta name="viewport"[^>]*viewport-fit=cover/);
      expect(index).toMatch(/<meta name="referrer" content="no-referrer"/);
      expect(index).toMatch(/<link rel="icon" href="data:,"/);
    });
  });
});
