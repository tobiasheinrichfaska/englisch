import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { build } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

// The app runs on school iPads, some of which cannot go beyond iPadOS 15. The floor is Safari 15.4 (iPadOS 15.4).
// A single regex literal with a lookbehind, which Safari parses only from 16.4, would leave the page blank (a
// SyntaxError while the bundle is parsed, no error boundary can catch it). So the whole built bundle is
// scanned here, with the TypeScript parser, for syntax and APIs newer than the floor.

/** Property and global names that exist only after Safari 15.4, with the Safari version that brought them. */
const ZU_NEU = new Map(Object.entries({
  toSorted: '16.0', toReversed: '16.0', toSpliced: '16.0', with: '16.0',
  isWellFormed: '16.4', toWellFormed: '16.4',
  groupBy: '17.4', withResolvers: '17.4', fromAsync: '18.4',
  union: '17.0', intersection: '17.0', difference: '17.0', symmetricDifference: '17.0', isSubsetOf: '17.0', isSupersetOf: '17.0', isDisjointFrom: '17.0',
}));
const ZU_NEUE_GLOBALE = new Map(Object.entries({
  CompressionStream: '16.4', DecompressionStream: '16.4', Iterator: '18.4', Temporal: '99',
}));
/** Used on purpose, but only behind a `typeof … === 'undefined'` check (io/netz.ts); a packed code from a newer iPad is then refused. */
const MIT_PRUEFUNG = new Set(['CompressionStream', 'DecompressionStream']);

/** Problems of one script: lookbehind or the v flag in a regex, and names newer than the floor. */
export function befunde(js: string): string[] {
  const quelle = ts.createSourceFile('bundle.js', js, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
  const gefunden: string[] = [];
  const regexPruefen = (muster: string, flags: string, ort: string) => {
    if (/\(\?<[=!]/.test(muster)) gefunden.push(`lookbehind (Safari 16.4) in regex ${ort}: ${muster.slice(0, 80)}`);
    if (flags.includes('v')) gefunden.push(`regex flag v (Safari 17) ${ort}`);
    if (/\(\?[imsx-]+:/.test(muster)) gefunden.push(`regex modifiers (Safari 18.2) ${ort}: ${muster.slice(0, 80)}`);
  };
  const besuch = (n: ts.Node): void => {
    if (ts.isRegularExpressionLiteral(n)) {
      const m = /^\/([\s\S]*)\/([a-z]*)$/.exec(n.text);
      regexPruefen(m?.[1] ?? n.text, m?.[2] ?? '', n.text.slice(0, 60));
    } else if ((ts.isNewExpression(n) || ts.isCallExpression(n)) && ts.isIdentifier(n.expression) && n.expression.text === 'RegExp') {
      const [muster, flags] = n.arguments ?? [];
      if (muster && ts.isStringLiteralLike(muster)) regexPruefen(muster.text, flags && ts.isStringLiteralLike(flags) ? flags.text : '', muster.text.slice(0, 60));
    } else if (ts.isPropertyAccessExpression(n) && ZU_NEU.has(n.name.text)) {
      gefunden.push(`.${n.name.text} needs Safari ${ZU_NEU.get(n.name.text)}`);
    } else if (ts.isIdentifier(n) && ZU_NEUE_GLOBALE.has(n.text) && !MIT_PRUEFUNG.has(n.text)) {
      gefunden.push(`${n.text} needs Safari ${ZU_NEUE_GLOBALE.get(n.text)}`);
    } else if (ts.isClassStaticBlockDeclaration(n)) {
      gefunden.push('class static block (Safari 16.4)');
    } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.InKeyword && ts.isPrivateIdentifier(n.left)) {
      gefunden.push('#private in obj (Safari 16.4)');
    }
    ts.forEachChild(n, besuch);
  };
  besuch(quelle);
  return [...new Set(gefunden)];
}

describe('browser floor: Safari / iPadOS 15.4', () => {
  let js = '';
  beforeAll(async () => {
    const ergebnis = await build({
      configFile: fileURLToPath(new URL('../../vite.config.ts', import.meta.url)),
      root: fileURLToPath(new URL('../..', import.meta.url)),
      logLevel: 'silent',
      build: { write: false },
    });
    const ausgaben = (Array.isArray(ergebnis) ? ergebnis : [ergebnis]).flatMap((e) => ('output' in e ? e.output : []));
    const html = ausgaben.find((o) => o.type === 'asset' && o.fileName.endsWith('.html'));
    const quelle = html?.type === 'asset' && typeof html.source === 'string' ? html.source : '';
    js = [...quelle.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  }, 120_000);

  it('finds the bundle', () => {
    expect(js.length).toBeGreaterThan(100_000);
  });

  it('the built bundle has no lookbehind and nothing newer than Safari 15.4', () => {
    expect(befunde(js), 'Newer than the browser floor (CLAUDE.md, README.md): change the code or raise the floor on purpose').toEqual([]);
  });

  it('the scan itself finds what it is made for', () => {
    expect(befunde('const a = /(?<!x)y/u;')).toHaveLength(1);
    expect(befunde('const a = new RegExp("(?<=x)y", "u");')).toHaveLength(1);
    expect(befunde('const a = RegExp(`(?<![a-z])y`, "u");')).toHaveLength(1); // how the build writes a regex it must downlevel
    expect(befunde('const a = /x/v;')).toHaveLength(1);
    expect(befunde('[1].toSorted(); Object.groupBy(a, f);')).toHaveLength(2);
    expect(befunde('class A { static { x(); } }')).toHaveLength(1);
    expect(befunde('const a = /(?:x)(?=y)/u; [1].at(-1); Object.hasOwn(a, "b");')).toEqual([]);
  });
});
