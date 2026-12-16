import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { zugangLesen } from '../../src/logic/netz/identitaet';

const JAHR_MS = 365 * 24 * 60 * 60 * 1000;
const TAG_MS = 24 * 60 * 60 * 1000;

class FalschesZertifikat {
  constructor(readonly expires: number) {}
}

const speicher = new Map<string, string>();
let ablage: Map<string, unknown>;
let geschrieben: unknown[];
let erzeugt: unknown[];
let erzeugen: (art: unknown) => Promise<unknown>;

function datenbank() {
  const anfrage = (wert: () => unknown) => {
    const a: { onsuccess?: () => void; result?: unknown } = {};
    setTimeout(() => {
      a.result = wert();
      a.onsuccess?.();
    }, 0);
    return a;
  };
  return {
    transaction: () => {
      const tx: { oncomplete?: () => void } = {};
      return Object.assign(tx, {
        objectStore: () => ({
          get: (k: string) => anfrage(() => ablage.get(k)),
          put: (v: unknown, k: string) => {
            geschrieben.push(v);
            ablage.set(k, v);
            setTimeout(() => tx.oncomplete?.(), 0);
          },
        }),
      });
    },
    close: () => undefined,
    createObjectStore: () => undefined,
  };
}

function umgebung(mitDatenbank = true): void {
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => speicher.get(k) ?? null,
      setItem: (k: string, v: string) => void speicher.set(k, v),
      removeItem: (k: string) => void speicher.delete(k),
    },
  });
  if (mitDatenbank) {
    vi.stubGlobal('indexedDB', {
      open: () => {
        const db = datenbank();
        const a: { onsuccess?: () => void; onupgradeneeded?: () => void; result: unknown } = { result: db };
        setTimeout(() => {
          a.onupgradeneeded?.();
          a.onsuccess?.();
        }, 0);
        return a;
      },
    });
  }
  vi.stubGlobal('RTCCertificate', FalschesZertifikat);
  vi.stubGlobal(
    'RTCPeerConnection',
    Object.assign(function () {}, {
      generateCertificate: (art: unknown) => {
        erzeugt.push(art);
        return erzeugen(art);
      },
    }),
  );
}

async function laden() {
  const io = await import('../../src/io/identitaet');
  return io.eigeneIdentitaet();
}

beforeEach(() => {
  vi.resetModules();
  speicher.clear();
  ablage = new Map();
  geschrieben = [];
  erzeugt = [];
  erzeugen = async () => new FalschesZertifikat(Date.now() + JAHR_MS);
});
afterEach(() => vi.unstubAllGlobals());

describe('eigeneIdentitaet', () => {
  it('makes a certificate valid for a year, keeps it in IndexedDB and stores the ICE access', async () => {
    umgebung();
    const ich = await laden();
    expect(erzeugt).toEqual([{ name: 'ECDSA', namedCurve: 'P-256', expires: JAHR_MS }]);
    expect(geschrieben).toEqual([ich.zertifikat]);
    expect(ablage.get('zertifikat')).toBe(ich.zertifikat);
    expect(zugangLesen(JSON.parse(speicher.get('englisch-zugang') ?? 'null'))).toEqual(ich.zugang);
  });

  it('reuses a kept certificate that is valid for more than a day', async () => {
    umgebung();
    const alt = new FalschesZertifikat(Date.now() + 2 * TAG_MS);
    ablage.set('zertifikat', alt);
    const ich = await laden();
    expect(ich.zertifikat).toBe(alt);
    expect(erzeugt).toEqual([]);
    expect(geschrieben).toEqual([]);
  });

  it('renews a kept certificate that ends within a day', async () => {
    umgebung();
    const alt = new FalschesZertifikat(Date.now() + TAG_MS / 2);
    ablage.set('zertifikat', alt);
    const ich = await laden();
    expect(ich.zertifikat).not.toBe(alt);
    expect(erzeugt).toHaveLength(1);
    expect(ablage.get('zertifikat')).toBe(ich.zertifikat);
  });

  it('reuses the stored ICE access instead of making a new one on every load', async () => {
    umgebung();
    const zugang = { ufrag: 'abcdefgh', pwd: 'ABCDEFGHIJKLMNOPQRSTUVWX' };
    speicher.set('englisch-zugang', JSON.stringify(zugang));
    const ich = await laden();
    expect(ich.zugang).toEqual(zugang);
    expect(JSON.parse(speicher.get('englisch-zugang') ?? 'null')).toEqual(zugang);
  });

  it('replaces a broken stored ICE access', async () => {
    umgebung();
    speicher.set('englisch-zugang', '{kaputt');
    const ich = await laden();
    expect(zugangLesen(ich.zugang)).toEqual(ich.zugang);
    expect(JSON.parse(speicher.get('englisch-zugang') ?? 'null')).toEqual(ich.zugang);
  });

  it('is loaded once per page: every call gets the same identity', async () => {
    umgebung();
    const io = await import('../../src/io/identitaet');
    const [a, b] = await Promise.all([io.eigeneIdentitaet(), io.eigeneIdentitaet()]);
    const c = await io.eigeneIdentitaet();
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(erzeugt).toHaveLength(1);
  });

  it('writes nothing to IndexedDB when the browser cannot make a certificate', async () => {
    umgebung();
    vi.stubGlobal('RTCPeerConnection', undefined);
    const ich = await laden();
    expect(ich.zertifikat).toBeUndefined();
    expect(geschrieben).toEqual([]);
    expect(ablage.size).toBe(0);
  });

  it('still answers without IndexedDB', async () => {
    umgebung(false);
    const ich = await laden();
    expect(ich.zertifikat).toBeInstanceOf(FalschesZertifikat);
    expect(zugangLesen(ich.zugang)).toEqual(ich.zugang);
  });

  it('tries again once when making the certificate fails, then gives up with the ICE access alone', async () => {
    umgebung();
    let n = 0;
    erzeugen = () => {
      if (++n === 1) throw new Error('kaputt'); // thrown at once, not as a refused promise
      return Promise.resolve(new FalschesZertifikat(Date.now() + JAHR_MS));
    };
    const ich = await laden();
    expect(n).toBe(2);
    expect(ich.zertifikat).toBeInstanceOf(FalschesZertifikat);

    vi.resetModules();
    erzeugen = () => {
      throw new Error('immer kaputt');
    };
    const ohne = await laden();
    expect(ohne.zertifikat).toBeUndefined();
    expect(zugangLesen(ohne.zugang)).toEqual(ohne.zugang);
  });
});
