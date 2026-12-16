// Licence notices of the libraries built into the single HTML file. The minifier drops their comments
// and only a fixed set of files is published, so the page itself carries them (MIT, Apache-2.0 §4a).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

/** For packages that ship no LICENSE file. */
const OHNE_DATEI: Readonly<Record<string, string>> = {
  'qrcode-generator': `MIT License\n\nCopyright (c) 2009 Kazuhiko Arase\n\n${MIT}`,
};

interface Paket {
  readonly version: string;
  readonly license?: string;
  readonly dependencies?: Readonly<Record<string, string>>;
}

const paketIn = (ordner: string) => JSON.parse(readFileSync(join(ordner, 'package.json'), 'utf8')) as Paket;

function lizenzText(name: string, ordner: string): string {
  const fest = OHNE_DATEI[name];
  if (fest) return fest;
  try {
    return readFileSync(join(ordner, 'LICENSE'), 'utf8').replaceAll('\r\n', '\n').trimEnd();
  } catch (fehler) {
    throw new Error(`No licence text for ${name}`, { cause: fehler });
  }
}

/** Every dependency of the app in `wurzel` and theirs, with name, version and licence text. */
export function lizenzHinweise(wurzel: string): string {
  const offen = Object.keys(paketIn(wurzel).dependencies ?? {});
  const gesehen = new Map<string, string>();
  for (let name = offen.shift(); name !== undefined; name = offen.shift()) {
    if (gesehen.has(name)) continue;
    const ordner = join(wurzel, 'node_modules', name);
    const paket = paketIn(ordner);
    gesehen.set(name, `${name} ${paket.version} (${paket.license})\n\n${lizenzText(name, ordner)}`);
    offen.push(...Object.keys(paket.dependencies ?? {}));
  }
  return [...gesehen.values()].join('\n\n----------\n\n');
}

/** Appends the notices as one comment after the page: no inlined script or style changes. */
export function mitLizenzen(html: string, hinweise: string): string {
  if (/--!?>/.test(hinweise)) throw new Error('A licence text would end the HTML comment');
  return `${html}\n<!--\nThird-party libraries in this page\n\n${hinweise}\n-->\n`;
}
