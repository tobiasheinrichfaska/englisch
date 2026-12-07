import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// A loop without a bound of its own can be driven forever by one hostile message (it hung the host once:
// freierName). Every such loop in logic/, io/ and ui/ must be named here with the reason it ends.
const ERLAUBT: Record<string, string> = {
  'io/netz.ts': 'reads a finite stream and stops at MAX_AUSGEPACKT',
  'logic/stunde/abfragen.ts': 'finds the first free task id; the task list is finite',
  'build/veroeffentlichen.ts': 'mitWiederholung retries at most VERSUCHE times, then throws',
};

function dateien(ordner: string): string[] {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? dateien(join(ordner, e.name)) : /\.tsx?$/.test(e.name) ? [join(ordner, e.name)] : [],
  );
}

/** True when the expression is a constant that is always truthy (`true`, `1`, `!0`, `x || true`, `(true)` ...). */
function immerWahr(e: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e)) return immerWahr(e.expression);
  if (e.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (ts.isNumericLiteral(e)) return Number(e.text) !== 0;
  if (ts.isStringLiteralLike(e)) return e.text !== '';
  if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.ExclamationToken) return immerFalsch(e.operand);
  if (ts.isBinaryExpression(e)) {
    const op = e.operatorToken.kind;
    if (op === ts.SyntaxKind.BarBarToken) return immerWahr(e.left) || immerWahr(e.right);
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return immerWahr(e.left) && immerWahr(e.right);
    if (op === ts.SyntaxKind.CommaToken) return immerWahr(e.right);
  }
  return false;
}

function immerFalsch(e: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e)) return immerFalsch(e.expression);
  if (e.kind === ts.SyntaxKind.FalseKeyword || e.kind === ts.SyntaxKind.NullKeyword) return true;
  if (ts.isNumericLiteral(e)) return Number(e.text) === 0;
  if (ts.isStringLiteralLike(e)) return e.text === '';
  if (ts.isIdentifier(e)) return e.text === 'undefined';
  if (ts.isPrefixUnaryExpression(e) && e.operator === ts.SyntaxKind.ExclamationToken) return immerWahr(e.operand);
  return false;
}

/** Positions (line numbers) of loops whose condition is missing or constant-true. */
export function unbegrenzteSchleifen(quelle: string): number[] {
  const sf = ts.createSourceFile('x.tsx', quelle, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const zeilen: number[] = [];
  const besuche = (n: ts.Node): void => {
    const unbegrenzt =
      (ts.isForStatement(n) && (!n.condition || immerWahr(n.condition))) ||
      ((ts.isWhileStatement(n) || ts.isDoStatement(n)) && immerWahr(n.expression));
    if (unbegrenzt) zeilen.push(sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1);
    ts.forEachChild(n, besuche);
  };
  besuche(sf);
  return zeilen;
}

describe('loops without a bound', () => {
  it('appear only where they are known to end', () => {
    const wurzel = join(__dirname, '../../src');
    const funde: string[] = [];
    for (const ordner of ['logic', 'io', 'ui', 'build']) {
      for (const datei of dateien(join(wurzel, ordner))) {
        const rel = datei.slice(wurzel.length + 1).replace(/\\/g, '/');
        if (unbegrenzteSchleifen(readFileSync(datei, 'utf8')).length > 0 && !(rel in ERLAUBT)) funde.push(rel);
      }
    }
    expect(funde).toEqual([]);
  });

  it('keeps no entry whose loop is gone', () => {
    const wurzel = join(__dirname, '../../src');
    const veraltet = Object.keys(ERLAUBT).filter((rel) => unbegrenzteSchleifen(readFileSync(join(wurzel, rel), 'utf8')).length === 0);
    expect(veraltet).toEqual([]);
  });

  it('flags the shapes a text search missed', () => {
    const faelle = [
      'for (;;) {}',
      'for (let n = f(1); ; n += 1) {}',
      'for (let n = 0; true; n += 1) {}',
      'for (let n = 0; n < 5 || true; n += 1) {}',
      'while (true) {}',
      'while (1) {}',
      'while (!0) {}',
      'while ((true)) {}',
      'do { x(); } while (!false);',
      'do { x(); } while (1);',
    ];
    for (const f of faelle) expect(unbegrenzteSchleifen(f), f).toHaveLength(1);
  });

  it('leaves bounded loops alone', () => {
    const faelle = [
      'for (let i = 0; i < n; i += 1) {}',
      'for (const x of xs) {}',
      'while (i < 5) {}',
      'while (!fertig) {}',
      'for (let n = f(1); n < 5 && true; n += 1) {}',
      'do { x(); } while (n < 3);',
      'while (false) {}',
    ];
    for (const f of faelle) expect(unbegrenzteSchleifen(f), f).toHaveLength(0);
  });
});
