// Content-Security-Policy of the single HTML file: the browser itself
// refuses every network connection, every foreign script and eval — whatever the code does. The
// inlined script and style are allowed by their SHA-256 hashes, computed after the single-file step.
// Beyond that the page may load from its own folder only the MP3 files it plays and what installing
// it needs (APP_CSP).
import { createHash } from 'node:crypto';

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;
const STYLE = /<style\b([^>]*)>([\s\S]*?)<\/style>/g;

export interface CspOptions {
  /** Origins the page may connect to; empty = none. */
  readonly connect: readonly string[];
  /** A service worker from the page's own origin (public/sw.js, makes the app installable). */
  readonly serviceWorker: boolean;
  /** A web app manifest and its icons from the page's own origin. */
  readonly manifest: boolean;
}

/**
 * The app, installable (iPad home screen, Android): still no connection at all, but
 * the web app manifest, its icons and the service worker (public/sw.js) from the page's own folder.
 */
export const APP_CSP: CspOptions = { connect: [], serviceWorker: true, manifest: true };

function hashOf(text: string): string {
  return `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

/** The policy for these inline script and style hashes. */
export function cspFor(
  scriptHashes: readonly string[],
  styleHashes: readonly string[],
  options: CspOptions = APP_CSP,
): string {
  return [
    "default-src 'none'",
    `script-src ${scriptHashes.join(' ')}`,
    // Styles come only through the CSSOM (React's style props); no <style> → nothing inline at all.
    `style-src ${styleHashes.length > 0 ? styleHashes.join(' ') : "'none'"}`,
    options.manifest ? "img-src 'self' data: blob:" : 'img-src data: blob:',
    'font-src data:',
    // The MP3 files lie next to the page (vorlesen/) and are loaded on a tap.
    "media-src 'self'",
    `connect-src ${options.connect.length > 0 ? options.connect.join(' ') : "'none'"}`,
    `worker-src ${options.serviceWorker ? "'self'" : "'none'"}`,
    ...(options.manifest ? ["manifest-src 'self'"] : []),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/**
 * Inserts the policy as the first element after `<meta charset>`. Refuses a page that loads a
 * script or stylesheet from outside or already carries a policy — the single file must not.
 */
export function withCsp(html: string, options: CspOptions = APP_CSP): string {
  if (/<meta[^>]+http-equiv=["']?Content-Security-Policy/i.test(html)) {
    throw new Error('The page already has a Content-Security-Policy');
  }
  if (/<link\b[^>]*rel=["']?stylesheet/i.test(html)) {
    throw new Error('The page loads a stylesheet from outside');
  }
  const scripts = [...html.matchAll(SCRIPT)];
  if (scripts.some((match) => /\bsrc\s*=/i.test(match[1] ?? ''))) {
    throw new Error('The page loads a script from outside');
  }
  if (scripts.length === 0) throw new Error('The page has no inline script');
  const styles = [...html.matchAll(STYLE)];
  const policy = cspFor(
    scripts.map((match) => hashOf(match[2] ?? '')),
    styles.map((match) => hashOf(match[2] ?? '')),
    options,
  );
  const charset = /<meta charset="UTF-8" \/>|<meta charset="utf-8">/i.exec(html);
  if (!charset) throw new Error('The page has no <meta charset>');
  const at = charset.index + charset[0].length;
  return `${html.slice(0, at)}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />${html.slice(at)}`;
}
