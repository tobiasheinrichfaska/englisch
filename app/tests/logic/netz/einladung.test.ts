import { describe, expect, it } from 'vitest';
import {
  FRAGMENT,
  ID_BYTES,
  MAX_KANDIDATEN,
  MAX_SDP,
  adresseText,
  ausBase64url,
  ausFragment,
  base64url,
  einladungsLink,
  gleicheId,
  kompaktPacken,
  nachrichtLesen,
  sdpBauen,
  sdpKuerzen,
  sdpLesen,
  vollPacken,
  type Beschreibung,
} from '../../../src/logic/netz/einladung';
import { qrBild } from '../../../src/logic/netz/qr';

const FP = Array.from({ length: 32 }, (_, i) => ((i * 7 + 3) % 256).toString(16).padStart(2, '0').toUpperCase()).join(':');
const ID = Uint8Array.from([1, 2, 3, 250, 251, 252]);
// An offer as Chrome writes it for a data channel (address and keys invented).
const ANGEBOT = [
  'v=0',
  'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'a=extmap-allow-mixed',
  'a=msid-semantic: WMS',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:2779146356 1 udp 2113937151 0b9a8f2e-1c7d-4e5f-9a0b-1c2d3e4f5a6b.local 54321 typ host generation 0 network-cost 999',
  'a=candidate:842163049 1 udp 2113939711 192.0.2.23 61234 typ host generation 0 network-cost 999',
  'a=candidate:4233069003 1 tcp 1518214911 192.0.2.23 9 typ host tcptype active generation 0 network-cost 999',
  'a=ice-ufrag:Hu7c',
  'a=ice-pwd:3tH9mKqLz8VbN2xC5yR1wA0e',
  'a=ice-options:trickle',
  `a=fingerprint:sha-256 ${FP}`,
  'a=setup:actpass',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=max-message-size:262144',
  '',
].join('\r\n');
const mitZeile = (alt: string, neu: string) => ANGEBOT.replace(alt, neu);
// An invented page address of a typical length (the QR code size depends on it).
const SEITE = 'https://example-learning-pages.org/apps/english-app-0001/';

describe('Kompakte Codes', () => {
  it('reads only what a data channel needs: ICE user and password, fingerprint, role, UDP host candidates', () => {
    const b = sdpLesen(ANGEBOT);
    expect(b?.ufrag).toBe('Hu7c');
    expect(b?.pwd).toBe('3tH9mKqLz8VbN2xC5yR1wA0e');
    expect(b?.setup).toBe('actpass');
    expect(b?.fingerabdruck).toHaveLength(32);
    expect(b?.kandidaten.map((k) => [k.adresse.art, adresseText(k.adresse), k.port])).toEqual([
      ['mdns', '0b9a8f2e-1c7d-4e5f-9a0b-1c2d3e4f5a6b.local', 54321],
      ['ipv4', '192.0.2.23', 61234],
    ]); // the TCP candidate is left out
  });

  it('the template gives back the same description; the packed code reads back exactly', () => {
    const b = sdpLesen(ANGEBOT) as Beschreibung;
    expect(sdpLesen(sdpBauen(b))).toEqual(b);
    const n = nachrichtLesen(kompaktPacken('angebot', ID, b));
    expect(n && 'beschreibung' in n && n.art === 'angebot' && gleicheId(n.id, ID) && n.beschreibung).toEqual(b);
    const antwort = { ...b, setup: 'active' as const, kandidaten: [] };
    const a = nachrichtLesen(kompaktPacken('antwort', ID, antwort));
    expect(a && 'beschreibung' in a && a.art === 'antwort' && a.beschreibung).toEqual(antwort);
    expect(sdpBauen(antwort)).toContain('a=setup:active');
  });

  it('the codes are small: invitation 49×49 modules, answer 37×37', () => {
    const b = sdpLesen(ANGEBOT) as Beschreibung;
    const einer = { ...b, kandidaten: b.kandidaten.slice(1) };
    const angebot = kompaktPacken('angebot', ID, einer);
    expect(angebot.length).toBeLessThanOrEqual(80);
    // The iPad's rear camera reads the invitation; the host's (often a webcam) reads the answer — the smaller one.
    expect(qrBild(einladungsLink(SEITE, angebot), 'L').module).toBeLessThanOrEqual(49);
    expect(qrBild(base64url(kompaktPacken('antwort', ID, { ...einer, setup: 'active' })), 'L').module).toBeLessThanOrEqual(37);
    expect(qrBild(einladungsLink(SEITE, kompaktPacken('angebot', ID, b)), 'L').module).toBeLessThanOrEqual(53); // with a .local name too
  });

  it('IPv6 and other names travel too', () => {
    const v6 = sdpLesen(mitZeile('192.0.2.23 61234', '2001:db8::1 61234'));
    expect(v6?.kandidaten[1]?.adresse.art).toBe('ipv6');
    expect(adresseText(v6?.kandidaten[1]?.adresse ?? { art: 'name', text: '' })).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
    const name = sdpLesen(mitZeile('192.0.2.23 61234', 'my-laptop.home.example 61234'));
    expect(name?.kandidaten[1]?.adresse).toEqual({ art: 'name', text: 'my-laptop.home.example' });
    const b = name as Beschreibung;
    const n = nachrichtLesen(kompaktPacken('angebot', ID, b));
    expect(n && 'beschreibung' in n && n.beschreibung).toEqual(b);
    expect(sdpLesen(mitZeile('192.0.2.23 61234', '2001:db8::1::2 61234'))?.kandidaten[1]?.adresse.art).toBe('name');
  });

  it('a description that does not fit the template is left to the whole (packed) format', () => {
    expect(sdpLesen(mitZeile('a=mid:0', 'a=mid:1'))).toBeUndefined();
    expect(sdpLesen(mitZeile(`a=fingerprint:sha-256 ${FP}`, 'a=fingerprint:sha-1 AA:BB'))).toBeUndefined();
    expect(sdpLesen(mitZeile('a=sctp-port:5000', 'a=sctp-port:5001'))).toBeUndefined();
    expect(sdpLesen(mitZeile('a=ice-ufrag:Hu7c\r\n', ''))).toBeUndefined();
    expect(sdpLesen(`${ANGEBOT}m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n`)).toBeUndefined();
    const voll = vollPacken('antwort', ID, Uint8Array.from([1, 9, 9]));
    const n = nachrichtLesen(voll);
    expect(n && 'voll' in n && n.art === 'antwort' && Array.from(n.voll)).toEqual([1, 9, 9]);
  });

  it('at most four candidates travel', () => {
    const viele = Array.from({ length: 6 }, (_, i) => `a=candidate:${i} 1 udp 1 10.0.0.${i + 1} ${5000 + i} typ host`).join('\r\n');
    expect(sdpLesen(mitZeile('a=ice-ufrag:', `${viele}\r\na=ice-ufrag:`))?.kandidaten.length).toBe(MAX_KANDIDATEN);
  });

  /** An offer of a computer with these addresses, in the browser's order; `wlan`: the browser knows it as WLAN. */
  const mitAdressen = (...adressen: readonly { readonly a: string; readonly wlan?: boolean }[]) => {
    const zeilen = adressen.map(({ a, wlan }, i) => `a=candidate:${i} 1 udp ${2122260223 - i} ${a} ${5000 + i} typ host generation 0 network-id ${i + 1}${wlan ? ' network-cost 10' : ''}`);
    const ohne = ANGEBOT.split('\r\n').filter((z) => !z.startsWith('a=candidate:')).join('\r\n');
    return sdpLesen(ohne.replace('a=ice-ufrag:', `${zeilen.join('\r\n')}\r\na=ice-ufrag:`))?.kandidaten.map((k) => adresseText(k.adresse));
  };
  const VIRTUELL = ['192.168.56.1', '192.168.80.1', '192.168.133.1', '172.28.160.1', '172.20.0.1'].map((a) => ({ a }));

  it('the WLAN address travels although adapters of virtual machines stand before it', () => {
    expect(mitAdressen(...VIRTUELL, { a: '192.168.178.23', wlan: true })).toEqual(['192.168.56.1', '192.168.80.1', '192.168.133.1', '192.168.178.23']);
    // Also when it ends in .1 itself (a hotspot of this computer).
    expect(mitAdressen(...VIRTUELL, { a: '192.168.137.1', wlan: true })).toContain('192.168.137.1');
    // The browser does not say which one is the WLAN (Firefox), or the computer is on a cable.
    expect(mitAdressen(...VIRTUELL, { a: '10.20.30.40' })).toContain('10.20.30.40');
  });

  it('WLAN and cable both travel; up to four addresses stay as the browser lists them', () => {
    const v6 = '2001:0db8:0000:0000:0000:0000:0000:0005';
    expect(mitAdressen(...VIRTUELL, { a: '10.20.30.40' }, { a: '192.168.178.23', wlan: true }, { a: v6, wlan: true })).toEqual(['192.168.56.1', '10.20.30.40', '192.168.178.23', v6]);
    expect(mitAdressen(...VIRTUELL.slice(0, 3), { a: '192.168.178.23', wlan: true })).toEqual(['192.168.56.1', '192.168.80.1', '192.168.133.1', '192.168.178.23']);
  });

  it('refuses other codes, cut or padded ones and impossible values', () => {
    const gut = kompaktPacken('angebot', ID, sdpLesen(ANGEBOT) as Beschreibung);
    expect(nachrichtLesen(gut)).toBeDefined();
    expect(nachrichtLesen(gut.slice(0, -1))).toBeUndefined();
    expect(nachrichtLesen(Uint8Array.of(...gut, 0))).toBeUndefined();
    expect(nachrichtLesen(Uint8Array.of(9, ...gut.slice(1)))).toBeUndefined();
    expect(nachrichtLesen(new Uint8Array(3))).toBeUndefined();
    expect(nachrichtLesen(new TextEncoder().encode('https://example.org'))).toBeUndefined();
    const ohnePort = Uint8Array.of(...gut.slice(0, -2), 0, 0);
    expect(nachrichtLesen(ohnePort)).toBeUndefined();
    const b = sdpLesen(ANGEBOT) as Beschreibung;
    expect(() => kompaktPacken('angebot', new Uint8Array(ID_BYTES - 1), b)).toThrow();
    expect(nachrichtLesen(kompaktPacken('angebot', ID, { ...b, ufrag: 'a b!' }))).toBeUndefined();
  });

  it('an answer belongs to exactly one invitation', () => {
    expect(gleicheId(ID, Uint8Array.from(ID))).toBe(true);
    expect(gleicheId(ID, Uint8Array.from([1, 2, 3, 250, 251, 253]))).toBe(false);
    expect(gleicheId(ID, ID.slice(1))).toBe(false);
  });
});

describe('Link und Text', () => {
  it('base64url both ways, refusing other characters', () => {
    const bytes = Uint8Array.from([0, 250, 251, 252, 253, 254, 255, 62, 63]);
    expect(ausBase64url(base64url(bytes))).toEqual(bytes);
    expect(base64url(bytes)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(ausBase64url('a+b/')).toBeUndefined();
  });

  it('the invitation link keeps the page address and replaces an old fragment; the scan reads it back', () => {
    const gepackt = Uint8Array.from([1, 2, 3]);
    const link = einladungsLink('https://seite.example/app/#alt', gepackt);
    expect(link).toBe(`https://seite.example/app/#${FRAGMENT}AQID`);
    expect(ausFragment(new URL(link).hash)).toEqual(gepackt); // opened by the camera app
    expect(ausFragment(link)).toEqual(gepackt); // scanned in the app
  });

  it('no invitation in an ordinary address or a broken fragment', () => {
    expect(ausFragment('')).toBeUndefined();
    expect(ausFragment('#lesen/zoo')).toBeUndefined();
    expect(ausFragment(`#${FRAGMENT}`)).toBeUndefined();
    expect(ausFragment(`#${FRAGMENT}%%%`)).toBeUndefined();
    expect(ausFragment(`#${FRAGMENT}${'A'.repeat(2 * MAX_SDP + 1)}`)).toBeUndefined();
    expect(ausFragment('https://seite.example/')).toBeUndefined();
  });

  it('a whole description shrinks: TCP candidates and lines a data channel does not need go', () => {
    expect(sdpKuerzen(ANGEBOT)).not.toMatch(/tcp|extmap-allow-mixed|msid-semantic|ice-options/);
    expect(sdpKuerzen(ANGEBOT)).toContain('a=candidate:842163049 1 udp');
    expect(sdpKuerzen(ANGEBOT).endsWith('\r\n')).toBe(true);
  });
});
