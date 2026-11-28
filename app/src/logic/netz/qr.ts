// A QR code as an SVG path (qrcode-generator, MIT) — pure: no canvas, no DOM. The quiet zone around
// it (RAND modules) is what camera apps need to find it.
import qrcode from 'qrcode-generator';

export const RAND = 4;

export interface QrBild {
  /** Width and height in modules, quiet zone included. */
  readonly seite: number;
  /** One square per dark module, for <path d>. */
  readonly pfad: string;
  readonly module: number;
}

export function qrBild(text: string, korrektur: 'L' | 'M' = 'M'): QrBild {
  const code = qrcode(0, korrektur);
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  const teile: string[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) if (code.isDark(r, c)) teile.push(`M${c + RAND},${r + RAND}h1v1h-1z`);
  }
  return { seite: n + 2 * RAND, pfad: teile.join(''), module: n };
}
