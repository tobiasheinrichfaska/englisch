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
});
