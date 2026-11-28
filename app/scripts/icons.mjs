// Writes the app's PNG icons into public/ (Vite copies them next to the page): a white „E“ on the
// app's green. Run once after a design change: npm run icons. Edges are smoothed (PROBEN × PROBEN
// samples per pixel). Opaque RGB on purpose: iOS fills transparent corners of a touch icon with black.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const GRUEN = [0x1a, 0x7f, 0x37];
const WEISS = [0xff, 0xff, 0xff];
const PROBEN = 4;

// The mark in a 100 × 100 grid: a bold „E“, strokes 10 wide, 44 high, centred.
const BALKEN = [
  [37, 28, 47, 72], // stem
  [37, 28, 63, 38], // top
  [37, 45, 60, 55], // middle
  [37, 62, 63, 72], // bottom
];

function imZeichen(x, y) {
  return BALKEN.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
}

/** Share of the pixel covered by the mark, the mark scaled by `massstab` around the centre. */
function deckung(px, py, groesse, massstab) {
  let treffer = 0;
  for (let i = 0; i < PROBEN; i += 1) {
    for (let j = 0; j < PROBEN; j += 1) {
      const x = ((px + (i + 0.5) / PROBEN) / groesse) * 100;
      const y = ((py + (j + 0.5) / PROBEN) / groesse) * 100;
      if (imZeichen((x - 50) / massstab + 50, (y - 50) / massstab + 50)) treffer += 1;
    }
  }
  return treffer / (PROBEN * PROBEN);
}

const CRC_TABELLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABELLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function abschnitt(typ, daten) {
  const out = Buffer.alloc(12 + daten.length);
  out.writeUInt32BE(daten.length, 0);
  out.write(typ, 4, 'ascii');
  daten.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + daten.length)), 8 + daten.length);
  return out;
}

function png(groesse, massstab) {
  const zeile = 1 + groesse * 3; // filter byte 0, then RGB
  const roh = Buffer.alloc(groesse * zeile);
  for (let y = 0; y < groesse; y += 1) {
    for (let x = 0; x < groesse; x += 1) {
      const anteil = deckung(x, y, groesse, massstab);
      for (let k = 0; k < 3; k += 1) {
        roh[y * zeile + 1 + x * 3 + k] = Math.round(GRUEN[k] + (WEISS[k] - GRUEN[k]) * anteil);
      }
    }
  }
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(groesse, 0);
  kopf.writeUInt32BE(groesse, 4);
  kopf[8] = 8; // bits per channel
  kopf[9] = 2; // colour type RGB, no alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    abschnitt('IHDR', kopf),
    abschnitt('IDAT', deflateSync(roh, { level: 9 })),
    abschnitt('IEND', Buffer.alloc(0)),
  ]);
}

// Maskable: Android cuts the icon to a circle or squircle and keeps only the circle of radius 0.40
// (of the size) around the middle for sure, so the mark is smaller there (corners within 0.30).
const SYMBOLE = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['icon-maskable-512.png', 512, 0.8],
  ['apple-touch-icon.png', 180, 1],
];

const ziel = new URL('../public/', import.meta.url);
for (const [name, groesse, massstab] of SYMBOLE) {
  writeFileSync(new URL(name, ziel), png(groesse, massstab));
}
console.log(
  `Symbole geschrieben (public/): ${SYMBOLE.map(([n, g]) => `${n} ${g}×${g}`).join(', ')}`,
);
