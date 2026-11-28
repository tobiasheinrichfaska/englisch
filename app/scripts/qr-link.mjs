// A QR code with the link to your hosted copy of the app, to open it on a phone or iPad; the page
// with the code goes to ../.tmp/qr-link.html (gitignored).
//   node scripts/qr-link.mjs https://your-address.example/
import { mkdirSync, writeFileSync } from 'node:fs';
import qrcode from 'qrcode-generator';

const app = new URL('../', import.meta.url);
const link = process.argv[2];
if (!link?.startsWith('https://')) {
  console.error('Aufruf: node scripts/qr-link.mjs https://<Adresse der App>/');
  process.exit(1);
}

const code = qrcode(0, 'M');
code.addData(link);
code.make();
const n = code.getModuleCount();
const RAND = 4;
const felder = [];
for (let r = 0; r < n; r += 1) {
  for (let c = 0; c < n; c += 1) if (code.isDark(r, c)) felder.push(`M${c + RAND},${r + RAND}h1v1h-1z`);
}
const seite = n + 2 * RAND;
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>englisch – QR-Code</title></head>
<body style="margin:0;font-family:system-ui,sans-serif;text-align:center;background:#fff;color:#1d232a">
<h1 style="margin:24px 0 8px">englisch – App öffnen</h1>
<p style="margin:0 0 16px;color:#5b6672">Mit der Kamera des Handys oder iPads scannen.</p>
<svg viewBox="0 0 ${seite} ${seite}" width="420" height="420" shape-rendering="crispEdges" role="img" aria-label="QR-Code">
<rect width="${seite}" height="${seite}" fill="#fff"/><path d="${felder.join('')}" fill="#000"/></svg>
<p style="margin:16px 0 0;font-size:15px;color:#5b6672">${escape(link)}</p>
</body></html>
`;
const ziel = new URL('../.tmp/', app);
mkdirSync(ziel, { recursive: true });
writeFileSync(new URL('qr-link.html', ziel), html);
console.log(`QR-Code geschrieben: .tmp/qr-link.html (${n}×${n} Module, ${link})`);
