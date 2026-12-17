import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import roh from '../../src/daten/uebungen.json';
import type { MuenzLevel } from '../../src/logic/uebungen/typen';

// No jsdom here. The round is rendered to markup again and again; between two renders its state lives in a small
// store of its own and the handlers are taken from the elements (every props object the JSX runtime gets is kept).
// So a tap is: find the element's onClick, call it, render again. A state is keyed by the function that asks for it
// (from the call stack) and its count there, so a step that mounts other parts does not shift the round's state.
const zustand = vi.hoisted(() => ({ werte: new Map<string, unknown>(), zaehler: new Map<string, number>(), props: [] as Record<string, unknown>[] }));

vi.mock('react', async (original) => {
  const echt = await original<typeof import('react')>();
  return {
    ...echt,
    useState: <T,>(start: T | (() => T)) => {
      const wer = /at (\S+)/.exec(new Error().stack?.split('\n')[2] ?? '')?.[1] ?? '?';
      const n = zustand.zaehler.get(wer) ?? 0;
      zustand.zaehler.set(wer, n + 1);
      const nr = `${wer}#${n}`;
      if (!zustand.werte.has(nr)) zustand.werte.set(nr, typeof start === 'function' ? (start as () => T)() : start);
      const setzen = (neu: T | ((alt: T) => T)) => {
        zustand.werte.set(nr, typeof neu === 'function' ? (neu as (alt: T) => T)(zustand.werte.get(nr) as T) : neu);
      };
      return [zustand.werte.get(nr) as T, setzen];
    },
  };
});
for (const laufzeit of ['react/jsx-runtime', 'react/jsx-dev-runtime']) {
  vi.doMock(laufzeit, async () => {
    const echt = await vi.importActual<Record<string, (...a: unknown[]) => unknown>>(laufzeit);
    const merken =
      (f: ((...a: unknown[]) => unknown) | undefined) =>
      (typ: unknown, props: Record<string, unknown>, ...rest: unknown[]) => {
        zustand.props.push(props);
        return f?.(typ, props, ...rest);
      };
    return { ...echt, jsx: merken(echt.jsx), jsxs: merken(echt.jsxs), jsxDEV: merken(echt.jsxDEV) };
  });
}

function muenzLevels(x: unknown): MuenzLevel[] {
  if (Array.isArray(x)) return x.flatMap(muenzLevels);
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (o.art === 'muenzen') return [o as unknown as MuenzLevel];
    return Object.values(o).flatMap(muenzLevels);
  }
  return [];
}
const levels = muenzLevels(roh);

function text(kinder: unknown): string {
  if (typeof kinder === 'string' || typeof kinder === 'number') return String(kinder);
  if (Array.isArray(kinder)) return kinder.map(text).join('');
  if (kinder && typeof kinder === 'object' && 'props' in kinder) return text((kinder as { props: { children?: ReactNode } }).props.children);
  return '';
}

async function runde(modus: MuenzLevel['modus']) {
  const { MuenzRunde } = await import('../../src/ui/uebungen/MuenzRunde');
  const { StempelKontext } = await import('../../src/ui/uebungen/entprellen');
  const nr = levels.findIndex((l) => l.modus === modus);
  const level = levels[nr];
  if (!level) throw new Error(`no coin level with mode ${modus}`);
  const zeichnen = () => {
    zustand.zaehler = new Map();
    zustand.props = [];
    // A fresh stamp of the step guard for every render: the taps here come faster than any person's, and the guard
    // (ui/uebungen/entprellen.ts, one stamp for the app) is not what this test is about.
    return renderToStaticMarkup(
      createElement(StempelKontext.Provider, { value: { current: { letzte: null } } }, createElement(MuenzRunde, {
        level,
        levelNr: nr,
        levelNamen: levels,
        onLevel: () => undefined,
        namen: ['A', 'B'],
        seed: 1,
        onNamen: () => undefined,
        onNeu: () => undefined,
      })),
    );
  };
  const tippe = (passt: (p: Record<string, unknown>) => boolean) => {
    const p = zustand.props.find((q) => typeof q.onClick === 'function' && !q.disabled && passt(q));
    if (!p) throw new Error('no such button');
    (p.onClick as (e: { detail: number }) => void)({ detail: 0 });
    return zeichnen();
  };
  const level1 = (p: Record<string, unknown>) => /neu anfangen$/.test(String(p['aria-label'] ?? ''));
  return { zeichnen, tippe, level1 };
}

describe('MuenzRunde: the „Level“ button on the first amount', () => {
  beforeEach(() => {
    zustand.werte = new Map();
    vi.stubGlobal('window', {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks „Neu anfangen?“ once a coin lies on the tray (the coins would be lost)', async () => {
    const r = await runde('tippen');
    r.zeichnen();
    expect(r.tippe((p) => text(p.children).includes('Los'))).toContain('1 von');
    const muenze = (p: Record<string, unknown>) => String(p['aria-label'] ?? '').endsWith('Münze');
    expect(r.tippe(muenze)).not.toMatch(/Auf dem Tablett: (?:<!-- -->)?0/);
    const html = r.tippe(r.level1);
    expect(html).toContain('aria-label="Neu anfangen?"');
    expect(html).toContain('1 von');
  });

  it('asks once a number was chosen (Level „zahl“)', async () => {
    const r = await runde('zahl');
    r.zeichnen();
    r.tippe((p) => text(p.children).includes('Los'));
    const zahlen = zustand.props.filter((p) => typeof p.onClick === 'function' && /^[£\d]/.test(text(p.children)));
    expect(zahlen.length).toBeGreaterThan(1);
    // Wrong or right, the step was worked on: either way a reset asks first.
    r.tippe((p) => p === zahlen[0]);
    expect(r.tippe(r.level1)).toContain('aria-label="Neu anfangen?"');
  });

  it('resets at once when nothing was done on the first amount', async () => {
    const r = await runde('tippen');
    r.zeichnen();
    r.tippe((p) => text(p.children).includes('Los'));
    const html = r.tippe(r.level1);
    expect(html).not.toContain('aria-label="Neu anfangen?"');
    expect(html).toContain('Los ▶');
  });
});

describe('MuenzRunde: a wrong number (Level „zahl“)', () => {
  beforeEach(() => {
    zustand.werte = new Map();
    vi.stubGlobal('window', {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is named „<amount>, falsch“ for a screen reader, the others keep the bare amount (R85-U1)', async () => {
    const r = await runde('zahl');
    r.zeichnen();
    r.tippe((p) => text(p.children).includes('Los'));
    const zahl = (p: Record<string, unknown>) => typeof p.onClick === 'function' && /^[£\d]/.test(text(p.children));
    // The right number may be the first one: then start the round again (same seed, same amount) and take the next.
    let falsch: Record<string, unknown> | undefined;
    for (let nr = 0; nr < 3 && !falsch; nr += 1) {
      const ziel = text(zustand.props.filter(zahl)[nr]?.children);
      if (!r.tippe((p) => zahl(p) && text(p.children) === ziel).includes('Richtig!')) {
        falsch = zustand.props.find((p) => zahl(p) && text(p.children) === ziel);
      } else {
        zustand.werte = new Map();
        r.zeichnen();
        r.tippe((p) => text(p.children).includes('Los'));
      }
    }
    expect(falsch, 'a wrong number was tapped').toBeDefined();
    expect(falsch?.disabled).toBe(true);
    expect(falsch?.['aria-label']).toBe(`${text(falsch?.children)}, falsch`);
    for (const p of zustand.props.filter((q) => zahl(q) && !q.disabled)) expect(p['aria-label']).toBeUndefined();
  });
});
