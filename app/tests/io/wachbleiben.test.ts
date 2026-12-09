import { afterEach, describe, expect, it, vi } from 'vitest';
import { stundeSchuetzen } from '../../src/io/wachbleiben';

afterEach(() => vi.unstubAllGlobals());

describe('stundeSchuetzen', () => {
  it('releases the earlier wake lock before keeping a new one', async () => {
    const gehalten = new Set<number>();
    let n = 0;
    const request = vi.fn(async () => {
      const id = ++n;
      gehalten.add(id);
      return { release: async () => void gehalten.delete(id) };
    });
    let sichtbar: () => void = () => undefined;
    vi.stubGlobal('navigator', { wakeLock: { request } });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: (_: string, f: () => void) => (sichtbar = f),
      removeEventListener: () => undefined,
    });
    vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });
    const ende = stundeSchuetzen();
    await new Promise((r) => setTimeout(r, 0));
    sichtbar(); // asked again on return without a release in between
    await new Promise((r) => setTimeout(r, 0));
    expect(request).toHaveBeenCalledTimes(2);
    expect([...gehalten]).toEqual([2]);
    ende();
    await new Promise((r) => setTimeout(r, 0));
    expect(gehalten.size).toBe(0);
  });

  function umgebung(sichtbarkeit: string, request: () => Promise<{ release: () => Promise<void> }>) {
    const fenster: Record<string, (e: unknown) => void> = {};
    vi.stubGlobal('navigator', { wakeLock: { request } });
    vi.stubGlobal('document', {
      visibilityState: sichtbarkeit,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    });
    vi.stubGlobal('window', {
      addEventListener: (art: string, f: (e: unknown) => void) => (fenster[art] = f),
      removeEventListener: () => undefined,
    });
    return fenster;
  }

  it('releases a lock that is granted only after the lesson ended', async () => {
    let gewaehrt: (s: { release: () => Promise<void> }) => void = () => undefined;
    const release = vi.fn(async () => undefined);
    umgebung('visible', () => new Promise((r) => (gewaehrt = r)));
    const ende = stundeSchuetzen();
    ende();
    gewaehrt({ release });
    await new Promise((r) => setTimeout(r, 0));
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('asks for no lock while the page is hidden', async () => {
    const request = vi.fn(async () => ({ release: async () => undefined }));
    umgebung('hidden', request);
    stundeSchuetzen()();
    await new Promise((r) => setTimeout(r, 0));
    expect(request).not.toHaveBeenCalled();
  });

  it('asks before leaving: preventDefault and an empty returnValue (Safari needs it)', () => {
    const fenster = umgebung('visible', async () => ({ release: async () => undefined }));
    const ende = stundeSchuetzen();
    const e = { preventDefault: vi.fn(), returnValue: undefined as unknown };
    fenster.beforeunload?.(e);
    expect(e.preventDefault).toHaveBeenCalledTimes(1);
    expect(e.returnValue).toBe('');
    ende();
  });
});
